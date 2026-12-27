import * as THREE from 'three';
import { getDriverById } from '../data/drivers';
import { getZoneAtPosition, getZoneById, sampleTerrainHeight } from '../data/biomes';
import { getDefaultCustomization, getVehicleById } from '../data/vehicles';
import {
  ActiveRaceState,
  BiomeId,
  CameraMode,
  GameSettings,
  MissionDef,
  PlayerProfile,
  RemoteVehiclePacket,
  ShowroomCameraPreset,
  TelemetryData,
  TimeOfDay,
  VehicleCustomization,
  VehicleUpgrades,
  WeatherType,
} from '../types/game';
import { AIOpponentManager } from './AIOpponentManager';
import { AssetLoadProgress, AssetManager } from './AssetManager';
import { AudioEngine } from './AudioEngine';
import { CameraSystem } from './CameraSystem';
import { GRAPHICS_CONFIGS, GraphicsConfig } from './GraphicsProfile';
import { IntroRenderer } from './IntroRenderer';
import { RaceMissionManager } from './RaceMissionManager';
import { buildVehicleRig, BuiltVehicleRig } from './VehicleBuilder';
import { VehicleInput, VehiclePhysicsController } from './VehiclePhysics';
import { WeatherSystem } from './WeatherSystem';
import { WorldStreamingManager } from './WorldStreaming';

export type EngineSceneMode = 'intro' | 'showroom' | 'driving';

interface RemoteCarEntry {
  rig: BuiltVehicleRig;
  badge: THREE.Sprite;
  targetPos: THREE.Vector3;
  targetQuat: THREE.Quaternion;
  lastPacket: RemoteVehiclePacket;
}

function createPlayerNameSprite(name: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(2, 132, 199, 0.90)';
  ctx.roundRect(8, 8, 240, 48, 12);
  ctx.fill();
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(3.8, 0.95, 1);
  sp.position.set(0, 2.35, 0);
  return sp;
}

export class GameEngine {
  public renderer: THREE.WebGLRenderer;
  public camera: THREE.PerspectiveCamera;
  public assets: AssetManager;
  public audio: AudioEngine;
  public cameraSystem: CameraSystem;

  private container: HTMLElement;
  private mode: EngineSceneMode = 'intro';
  private graphics: GraphicsConfig;
  private settings: GameSettings;
  private paused = false;

  // Sub-scenes
  private introRenderer: IntroRenderer;
  private showroomScene: THREE.Scene;
  private showroomTurntable = new THREE.Group();
  private showroomRig: BuiltVehicleRig | null = null;
  private showroomOrbitYaw = 0.65;
  private showroomOrbitPitch = 0.22;
  private showroomOrbitDist = 5.8;
  private showroomPreset: ShowroomCameraPreset = 'orbit';
  private showroomInspectInterior = false;
  private showroomAutoRotate = true;
  private showroomLoading = false;
  public onShowroomLoadingChange?: (loading: boolean, vehicleName: string) => void;

  // Driving Open-World Scene
  private worldScene: THREE.Scene;
  private worldStreaming: WorldStreamingManager;
  private weatherSystem: WeatherSystem;
  private aiManager: AIOpponentManager;
  private raceManager: RaceMissionManager;
  private playerRig: BuiltVehicleRig | null = null;
  private physics: VehiclePhysicsController | null = null;
  private remoteCars = new Map<string, RemoteCarEntry>();

  // Input State (Keyboard + Touch + Tilt + Gamepad)
  private keys = new Set<string>();
  private touchInput = { throttle: 0, brake: 0, reverse: 0, steer: 0, handbrake: false, nitro: false };
  private tiltSteer = 0;
  private lastRawGamma = 0;
  private pendingShiftUp = false;
  private pendingShiftDown = false;
  private lastGear = 1;
  private pointerDown = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Loop & Telemetry
  private rafId = 0;
  private lastTime = performance.now();
  private fpsSamples = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private telemetryTimer = 0;
  private netBroadcastTimer = 0;
  private distanceAccumKm = 0;

  // Callbacks to React UI
  public onTelemetry?: (data: TelemetryData) => void;
  public onRaceUpdate?: (state: ActiveRaceState) => void;
  public onRaceComplete?: (state: ActiveRaceState) => void;
  public onIntroUpdate?: (elapsed: number, actTitle: string, actSubtitle: string, finished: boolean) => void;
  public onNetworkPacketOut?: (pkt: Omit<RemoteVehiclePacket, 'playerId' | 'username' | 'ts'>) => void;

  private activeProfileName = 'Guest Driver';
  private activeVehicleId = 'mobeen-gt-hatch';
  private activeVehicleColor = '#e11d48';

  constructor(container: HTMLElement, settings: GameSettings) {
    this.container = container;
    this.settings = settings;
    this.graphics = GRAPHICS_CONFIGS[settings.graphics];

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.graphics.antialias,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // Enables real runtime screenshots during QA verification
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.graphics.pixelRatioCap));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = this.graphics.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(
      60,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.15,
      this.graphics.drawDistance
    );

    this.assets = new AssetManager(this.renderer, this.graphics.textureAnisotropy);
    this.audio = new AudioEngine();
    this.audio.applySettings(settings);
    this.cameraSystem = new CameraSystem();
    this.cameraSystem.setMode(settings.cameraMode);

    // 1. Intro Scene
    this.introRenderer = new IntroRenderer(this.assets);

    // 2. Premium 3D Showroom / Garage Scene
    this.showroomScene = new THREE.Scene();
    this.showroomScene.background = new THREE.Color(0x070b14);
    this.showroomScene.fog = new THREE.FogExp2(0x070b14, 0.025);
    this.setupShowroomEnvironment();

    // 3. Open-World Driving Scene
    this.worldScene = new THREE.Scene();
    this.worldStreaming = new WorldStreamingManager(this.assets, this.graphics);
    this.worldScene.add(this.worldStreaming.worldRoot);
    this.weatherSystem = new WeatherSystem(this.worldScene, this.graphics);
    this.aiManager = new AIOpponentManager(this.worldScene);
    this.raceManager = new RaceMissionManager(this.worldScene);

    this.bindEvents();
    this.animate();
  }

  public async preloadAssets(onProgress: (p: AssetLoadProgress) => void): Promise<void> {
    await this.assets.preloadCoreAssets(onProgress);
    if (this.assets.envMap) {
      this.showroomScene.environment = this.assets.envMap;
      this.worldScene.environment = this.assets.envMap;
      this.introRenderer.scene.environment = this.assets.envMap;
    }
    // Hydrate all realistic city skyline, mountain switchbacks, petrol stations & ambient traffic now that GLBs are cached!
    this.worldStreaming.rebuildLandmarks();
    // Upgrade intro cars with newly decoded Ferrari GLB
    this.introRenderer.spawnCinematicCars(this.assets);
  }

  private createShowroomFloorTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#101726';
    ctx.fillRect(0, 0, 512, 512);
    // Polished dark porcelain showroom tiles with subtle specular variation
    const tile = 64;
    for (let y = 0; y < 512; y += tile) {
      for (let x = 0; x < 512; x += tile) {
        const shade = ((x / tile + y / tile) % 2 === 0) ? '#151e30' : '#111827';
        ctx.fillStyle = shade;
        ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      }
    }
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += tile) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 9);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createShowroomBrandWallTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 384;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 1024, 384);
    grad.addColorStop(0, '#0a1120');
    grad.addColorStop(0.5, '#131d33');
    grad.addColorStop(1, '#090f1d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 384);

    // Architectural accent stripes
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 1024, 8);
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(0, 376, 1024, 8);

    // Subtle carbon diagonal grid
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 2;
    for (let i = -384; i < 1400; i += 28) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 384, 384); ctx.stroke();
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 70px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MOBEEN DRIVE', 512, 162);
    ctx.fillStyle = '#f59e0b';
    ctx.font = '800 30px sans-serif';
    ctx.fillText('OPEN WORLD  •  LUXURY PERFORMANCE SHOWROOM', 512, 224);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 20px sans-serif';
    ctx.fillText('CREATED BY SARDAR MOBEEN  •  MOBEEN DIGITAL SOLUTIONS', 512, 294);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private setupShowroomEnvironment(): void {
    this.showroomScene.background = new THREE.Color(0x090f1d);
    this.showroomScene.fog = new THREE.FogExp2(0x090f1d, 0.016);

    // Studio Dealership Multi-Point Lighting (crisp reflections, warm key, cool rim, overhead softboxes)
    const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 1.05);
    const key = new THREE.SpotLight(0xfff7ed, 85, 55, Math.PI / 3.6, 0.45, 1.1);
    key.position.set(7.5, 9.5, 8.5);
    key.castShadow = this.graphics.shadowsEnabled;
    key.shadow.mapSize.set(1024, 1024);

    const rimLeft = new THREE.SpotLight(0x38bdf8, 52, 42, Math.PI / 3, 0.55, 1.2);
    rimLeft.position.set(-9.5, 6.5, -7.5);
    const rimRight = new THREE.SpotLight(0xf59e0b, 38, 42, Math.PI / 3, 0.55, 1.2);
    rimRight.position.set(9.5, 5.5, -6.5);
    const topLight = new THREE.PointLight(0xffffff, 26, 26);
    topLight.position.set(0, 6.8, 0.5);
    this.showroomScene.add(hemi, key, rimLeft, rimRight, topLight);

    // 1. Reflective Polished Porcelain-Tiled Showroom Floor
    const floorTex = this.createShowroomFloorTexture();
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(24, 64),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: floorTex,
        metalness: 0.55,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.4,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.showroomScene.add(floor);

    // 2. Enclosed Modern Dealership Architecture (Curved Hall Walls + Glass Bays + Ceiling Truss)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x111929, metalness: 0.55, roughness: 0.42, side: THREE.BackSide });
    const wallDrum = new THREE.Mesh(new THREE.CylinderGeometry(19.5, 19.5, 9.2, 36, 1, true), wallMat);
    wallDrum.position.y = 4.6;
    this.showroomScene.add(wallDrum);

    // Ceiling dark architectural roof deck with skylight beams
    const ceiling = new THREE.Mesh(
      new THREE.CircleGeometry(19.6, 36),
      new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.75, metalness: 0.35 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 9.0;
    this.showroomScene.add(ceiling);

    // Illuminated Brand Feature Wall behind the vehicle
    const brandWall = new THREE.Mesh(
      new THREE.PlaneGeometry(13.5, 5.0),
      new THREE.MeshBasicMaterial({ map: this.createShowroomBrandWallTexture() })
    );
    brandWall.position.set(0, 3.3, -13.2);
    this.showroomScene.add(brandWall);

    // Secondary Side Architectural Glass Windows & Glowing Vertical Light Columns
    const pillarGeo = new THREE.BoxGeometry(0.65, 9.0, 0.75);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.28 });
    const stripMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const warmStripMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const px = Math.cos(a) * 15.8;
      const pz = Math.sin(a) * 15.8;
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(px, 4.5, pz);
      p.lookAt(0, 4.5, 0);
      this.showroomScene.add(p);

      // Vertical LED light strip inset on each column
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 7.6, 0.12), i % 2 === 0 ? stripMat : warmStripMat);
      led.position.set(Math.cos(a) * 15.35, 4.5, Math.sin(a) * 15.35);
      this.showroomScene.add(led);
    }

    // 3. Overhead Suspended Automotive Studio LED Softboxes (gives photorealistic paint highlights!)
    const softboxMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.22 });
    const softboxPositions: Array<[number, number, number, number]> = [
      [0, 6.2, 0, 0],
      [-4.2, 5.9, 1.5, 0.15],
      [4.2, 5.9, -1.5, -0.15],
    ];
    for (const [sx, sy, sz, rz] of softboxPositions) {
      const boxGroup = new THREE.Group();
      boxGroup.position.set(sx, sy, sz);
      boxGroup.rotation.z = rz;
      const housing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 6.8), frameMat);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 6.5), softboxMat);
      panel.rotation.x = Math.PI / 2;
      panel.position.y = -0.075;
      boxGroup.add(housing, panel);
      this.showroomScene.add(boxGroup);
    }

    // 4. Multi-Tier Illuminated Titanium Rotating Turntable Display Platform
    const basePlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(4.15, 4.45, 0.14, 64),
      new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.82, roughness: 0.25 })
    );
    basePlinth.position.y = 0.07;
    basePlinth.receiveShadow = true;
    this.showroomTurntable.add(basePlinth);

    const topDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(3.65, 3.85, 0.14, 64),
      new THREE.MeshPhysicalMaterial({ color: 0x1e293b, metalness: 0.86, roughness: 0.18, clearcoat: 0.9 })
    );
    topDeck.position.y = 0.20;
    topDeck.receiveShadow = true;
    this.showroomTurntable.add(topDeck);

    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.72, 0.048, 12, 72),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.8 })
    );
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.27;
    this.showroomTurntable.add(goldRing);

    const cyanOuterRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.32, 0.032, 10, 72),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x06b6d4, emissiveIntensity: 1.4 })
    );
    cyanOuterRing.rotation.x = Math.PI / 2;
    cyanOuterRing.position.y = 0.06;
    this.showroomTurntable.add(cyanOuterRing);

    // 5. Dealership Perimeter Bollard Stanchions & Display Platforms
    const stanchionMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.16 });
    const postGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.92, 10);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.35;
      const post = new THREE.Mesh(postGeo, stanchionMat);
      post.position.set(Math.cos(a) * 5.6, 0.46, Math.sin(a) * 5.6);
      this.showroomScene.add(post);
    }

    this.showroomScene.add(this.showroomTurntable);
  }

  public getSceneMode(): EngineSceneMode {
    return this.mode;
  }

  public clearAllInputs(): void {
    this.keys.clear();
    this.touchInput = { throttle: 0, brake: 0, reverse: 0, steer: 0, handbrake: false, nitro: false };
    this.tiltSteer = 0;
    this.pendingShiftUp = false;
    this.pendingShiftDown = false;
  }

  public setSceneMode(mode: EngineSceneMode): void {
    this.mode = mode;
    this.paused = false;
    this.clearAllInputs();
    if (mode === 'intro') {
      this.introRenderer.elapsed = 0;
    }
    if (mode === 'showroom') {
      this.camera.near = this.showroomInspectInterior ? 0.05 : 0.15;
      this.camera.updateProjectionMatrix();
    }
    if (mode !== 'driving') {
      this.audio.setCockpitAcoustics(false);
      this.audio.updateDrivingAudio(0, 0, false, 0, 'clear', false);
    }
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (p) {
      this.clearAllInputs();
      this.audio.updateDrivingAudio(0, 0, false, 0, this.weatherSystem.weather, false);
    }
  }

  public applySettings(settings: GameSettings): void {
    const prev = this.settings;
    const graphicsChanged =
      !prev ||
      prev.graphics !== settings.graphics ||
      Math.abs((prev.resolutionScale || 1) - (settings.resolutionScale || 1)) > 0.001;
    const cameraModeChanged = !prev || prev.cameraMode !== settings.cameraMode;

    this.settings = settings;
    this.audio.applySettings(settings);

    if (graphicsChanged) {
      this.graphics = GRAPHICS_CONFIGS[settings.graphics];
      const dpr = Math.min(window.devicePixelRatio || 1, this.graphics.pixelRatioCap) * (settings.resolutionScale || 1.0);
      this.renderer.setPixelRatio(Math.max(0.5, Math.min(2.2, dpr)));
      this.renderer.shadowMap.enabled = this.graphics.shadowsEnabled;
      this.camera.far = this.graphics.drawDistance;
      this.camera.updateProjectionMatrix();
      this.worldStreaming.setGraphicsConfig(this.graphics);
      this.weatherSystem.setConfig(this.graphics);
      this.setWeatherAndTime(this.weatherSystem.weather, this.weatherSystem.timeOfDay);
    }

    if (cameraModeChanged) {
      this.cameraSystem.setMode(settings.cameraMode);
    }
  }

  public async switchDrivingVehicle(vehicleId: string): Promise<void> {
    if (this.mode !== 'driving' || !this.physics) return;
    const spec = getVehicleById(vehicleId);
    if (!this.assets.getCachedGLB(spec.glbPath)) {
      await this.assets.loadGLB(spec.glbPath);
    }
    const cust = getDefaultCustomization(spec);
    const driver = getDriverById('sardar_mobeen');
    if (this.playerRig) {
      this.worldScene.remove(this.playerRig.root);
      this.playerRig.dispose();
    }
    this.activeVehicleId = spec.id;
    this.activeVehicleColor = cust.color;
    this.playerRig = buildVehicleRig(spec, cust, this.assets, driver, true);
    this.playerRig.setCockpitMode(this.cameraSystem.mode === 'cockpit');
    this.worldScene.add(this.playerRig.root);
  }

  private showroomRequestSeq = 0;

  public updateShowroomVehicle(vehicleId: string, customization: VehicleCustomization, driverId: string): void {
    const reqId = ++this.showroomRequestSeq;
    const spec = getVehicleById(vehicleId);
    const driver = getDriverById(driverId);
    this.audio.setEngineType(spec.engineSound);

    const mountRig = () => {
      if (reqId !== this.showroomRequestSeq) return;
      if (this.showroomRig) {
        this.showroomTurntable.remove(this.showroomRig.root);
        this.showroomRig.dispose();
      }
      const rig = buildVehicleRig(spec, customization, this.assets, driver, true);
      rig.root.position.set(0, spec.dimensions.groundClearance + 0.44, 0);
      rig.setLightsState(true, false, false, false);
      rig.setCockpitMode(this.showroomInspectInterior);
      this.showroomTurntable.add(rig.root);
      this.showroomRig = rig;
    };

    if (this.assets.getCachedGLB(spec.glbPath)) {
      this.showroomLoading = false;
      this.onShowroomLoadingChange?.(false, spec.name);
      mountRig();
    } else {
      this.showroomLoading = true;
      this.onShowroomLoadingChange?.(true, spec.name);
      void this.assets.loadGLB(spec.glbPath).then(() => {
        if (reqId !== this.showroomRequestSeq) return;
        this.showroomLoading = false;
        this.onShowroomLoadingChange?.(false, spec.name);
        mountRig();
      });
    }
  }

  public setShowroomCameraPreset(preset: ShowroomCameraPreset): void {
    this.showroomPreset = preset;
    const isInterior = preset === 'interior';
    this.showroomInspectInterior = isInterior;
    this.showroomAutoRotate = preset === 'orbit';
    this.showroomRig?.setCockpitMode(isInterior);
    this.camera.near = isInterior ? 0.05 : 0.15;
    this.camera.updateProjectionMatrix();

    if (preset === 'front') {
      this.showroomOrbitYaw = 0.25;
      this.showroomOrbitPitch = 0.16;
      this.showroomOrbitDist = 5.2;
    } else if (preset === 'rear') {
      this.showroomOrbitYaw = Math.PI + 0.28;
      this.showroomOrbitPitch = 0.18;
      this.showroomOrbitDist = 5.4;
    } else if (preset === 'side') {
      this.showroomOrbitYaw = Math.PI / 2;
      this.showroomOrbitPitch = 0.12;
      this.showroomOrbitDist = 5.8;
    } else if (preset === 'orbit') {
      this.showroomOrbitPitch = 0.22;
      this.showroomOrbitDist = 5.8;
    }
  }

  public zoomShowroom(delta: number): void {
    if (this.showroomInspectInterior) return;
    this.showroomOrbitDist = Math.max(3.5, Math.min(10.5, this.showroomOrbitDist + delta));
  }

  public setShowroomInspectInterior(inspect: boolean): void {
    this.setShowroomCameraPreset(inspect ? 'interior' : 'orbit');
  }

  public calibrateTilt(): number {
    return this.lastRawGamma;
  }

  public revShowroomEngine(): void {
    this.audio.playRevBurst();
    if (this.showroomRig) {
      this.showroomRig.setLightsState(true, false, false, true);
      setTimeout(() => this.showroomRig?.setLightsState(true, false, false, false), 950);
    }
  }

  public startDrivingSession(opts: {
    profile: PlayerProfile;
    mode: 'free_drive' | 'mission' | 'quick_race' | 'multiplayer';
    zoneId: BiomeId;
    weather: WeatherType;
    timeOfDay: TimeOfDay;
    mission?: MissionDef;
    aiCount?: number;
    laps?: number;
    waypoints?: Array<[number, number]>;
    startPos?: [number, number, number];
  }): void {
    const spec = getVehicleById(opts.profile.selectedVehicleId);
    const cust = opts.profile.customizations[spec.id] ?? getDefaultCustomization(spec);
    const upgrades: VehicleUpgrades = Object.assign(
      { engine: 0, acceleration: 0, brakes: 0, handling: 0, suspension: 0, tires: 0, transmission: 0, nitro: 0 },
      opts.profile.upgrades[spec.id] ?? {}
    );
    const driver = getDriverById(opts.profile.selectedDriverId);

    this.activeProfileName = opts.profile.username;
    this.activeVehicleId = spec.id;
    this.activeVehicleColor = cust.color;
    this.distanceAccumKm = 0;

    if (this.playerRig) {
      this.worldScene.remove(this.playerRig.root);
      this.playerRig.dispose();
    }
    this.aiManager.clear();
    this.clearRemotePlayers();

    this.setWeatherAndTime(opts.weather, opts.timeOfDay);
    this.audio.setEngineType(spec.engineSound);

    const zone = getZoneById(opts.zoneId);
    const [sx, sz, heading] = opts.startPos ?? opts.mission?.startPos ?? zone.spawnPoint;

    this.playerRig = buildVehicleRig(spec, cust, this.assets, driver, true);
    this.worldScene.add(this.playerRig.root);
    // Ensure lazy-loaded GLB swaps in cleanly if not preloaded
    if (!this.assets.getCachedGLB(spec.glbPath)) {
      void this.assets.loadGLB(spec.glbPath).then(() => {
        if (this.mode !== 'driving' || !this.physics) return;
        if (this.playerRig) {
          this.worldScene.remove(this.playerRig.root);
          this.playerRig.dispose();
        }
        this.playerRig = buildVehicleRig(spec, cust, this.assets, driver, true);
        this.worldScene.add(this.playerRig.root);
      });
    }

    this.physics = new VehiclePhysicsController(spec, upgrades, sx, sz, heading);
    this.worldStreaming.update(sx, sz, 0);

    const startPos3 = new THREE.Vector3(sx, sampleTerrainHeight(sx, sz) + 0.8, sz);
    const startQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, heading, 0));
    this.cameraSystem.snapToVehicle(this.camera, startPos3, startQuat);

    if (opts.mode === 'free_drive') {
      this.raceManager.startFreeDrive();
    } else {
      const waypoints = opts.waypoints ?? opts.mission?.waypoints ?? this.buildDefaultZoneLoop(opts.zoneId);
      const laps = opts.laps ?? opts.mission?.laps ?? 3;
      const requestedAI = opts.aiCount ?? opts.mission?.aiCount ?? 6;
      const diff = (opts.mission?.aiDifficulty ?? 0.85) * (this.settings.aiDifficultyMultiplier || 1.0);
      this.aiManager.spawnRacers(
        requestedAI,
        waypoints,
        laps,
        diff,
        this.assets,
        this.graphics.maxAI,
        opts.mission?.bossName
      );
      this.raceManager.startEvent(
        opts.mode,
        opts.mission?.title ?? `${zone.name} Grand Race (${laps}L)`,
        waypoints,
        laps,
        1 + this.aiManager.racers.length,
        opts.mission
      );
    }

    this.setSceneMode('driving');
    this.onRaceUpdate?.({ ...this.raceManager.state });
  }

  private buildDefaultZoneLoop(zoneId: BiomeId): Array<[number, number]> {
    const z = getZoneById(zoneId);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      pts.push([Math.round(z.center[0] + Math.cos(a) * 280), Math.round(z.center[1] + Math.sin(a) * 220)]);
    }
    return pts;
  }

  public fastTravelToZone(zoneId: BiomeId): void {
    if (!this.physics) return;
    const z = getZoneById(zoneId);
    const [x, zCoord, h] = z.spawnPoint;
    this.physics.resetAt(x, zCoord, h);
    this.setWeatherAndTime(z.defaultWeather, this.weatherSystem.timeOfDay);
    this.worldStreaming.update(x, zCoord, 0);
    const bp = this.physics.chassisBody.position;
    const bq = this.physics.chassisBody.quaternion;
    const pos = new THREE.Vector3(bp.x, bp.y, bp.z);
    const quat = new THREE.Quaternion(bq.x, bq.y, bq.z, bq.w);
    if (this.playerRig) {
      this.playerRig.chassisVisual.position.copy(pos);
      this.playerRig.chassisVisual.quaternion.copy(quat);
    }
    this.cameraSystem.snapToVehicle(this.camera, pos, quat);
  }

  public resetVehicle(): void {
    if (!this.physics) return;
    const rec = this.raceManager.state.active ? this.raceManager.getRecoveryPose() : null;
    if (rec) {
      this.physics.resetAt(rec[0], rec[1], rec[2]);
    } else {
      const p = this.physics.chassisBody.position;
      this.physics.resetAt(p.x, p.z, 0);
    }
  }

  public setWeatherAndTime(weather: WeatherType, timeOfDay: TimeOfDay): void {
    this.weatherSystem.setWeather(weather, timeOfDay);
    const key =
      weather === 'storm' || weather === 'heavy_rain' || weather === 'fog'
        ? 'storm'
        : timeOfDay === 'night'
          ? 'night'
          : timeOfDay === 'sunset' || timeOfDay === 'sunrise'
            ? 'sunset'
            : 'day';
    const env = this.assets.envMaps.get(key) ?? this.assets.envMap;
    if (env) {
      this.worldScene.environment = env;
      this.worldScene.background = env;
      this.worldScene.backgroundBlurriness = weather === 'fog' || weather === 'storm' ? 0.18 : 0.02;
    }
  }

  public cycleCamera(): CameraMode {
    return this.cameraSystem.cycleMode();
  }

  public setTouchControls(patch: Partial<typeof this.touchInput>): void {
    Object.assign(this.touchInput, patch);
  }

  public triggerShift(dir: 'up' | 'down'): void {
    if (dir === 'up') this.pendingShiftUp = true;
    else this.pendingShiftDown = true;
  }

  public triggerHorn(): void {
    this.audio.playHorn();
  }

  public consumeDistanceKm(): number {
    const d = this.distanceAccumKm;
    this.distanceAccumKm = 0;
    return d;
  }

  // === REAL ONLINE MULTIPLAYER REMOTE VEHICLE SYNC ===
  public updateRemotePlayerPacket(pkt: RemoteVehiclePacket): void {
    if (this.mode !== 'driving') return;
    let entry = this.remoteCars.get(pkt.playerId);
    if (!entry) {
      const spec = getVehicleById(pkt.vehicleId);
      const cust = getDefaultCustomization(spec);
      cust.color = pkt.color || cust.color;
      const safeSpec = spec.modelType === 'glb_ferrari' && this.graphics.tier === 'LOW' ? getVehicleById('alpine-wrc-rally') : spec;
      const rig = buildVehicleRig(safeSpec, cust, this.assets, undefined, false);
      const badge = createPlayerNameSprite(pkt.username);
      rig.root.add(badge);
      rig.root.position.set(...pkt.pos);
      rig.root.quaternion.set(...pkt.quat);
      this.worldScene.add(rig.root);
      entry = {
        rig,
        badge,
        targetPos: new THREE.Vector3(...pkt.pos),
        targetQuat: new THREE.Quaternion(...pkt.quat),
        lastPacket: pkt,
      };
      this.remoteCars.set(pkt.playerId, entry);
    } else {
      entry.targetPos.set(...pkt.pos);
      entry.targetQuat.set(...pkt.quat);
      entry.lastPacket = pkt;
    }
  }

  public removeRemotePlayer(playerId: string): void {
    const entry = this.remoteCars.get(playerId);
    if (!entry) return;
    this.worldScene.remove(entry.rig.root);
    entry.rig.dispose();
    (entry.badge.material as THREE.SpriteMaterial).map?.dispose();
    (entry.badge.material as THREE.SpriteMaterial).dispose();
    this.remoteCars.delete(playerId);
  }

  public clearRemotePlayers(): void {
    for (const id of Array.from(this.remoteCars.keys())) {
      this.removeRemotePlayer(id);
    }
  }

  private sampleInput(): VehicleInput {
    let throttle = this.touchInput.throttle;
    let brake = this.touchInput.brake;
    let reverse = this.touchInput.reverse;
    let steer = this.touchInput.steer;
    let handbrake = this.touchInput.handbrake;
    let nitro = this.touchInput.nitro;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) brake = 1;
    if (this.keys.has('KeyX')) reverse = 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
    if (this.keys.has('Space')) handbrake = true;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyN')) nitro = true;

    if (this.settings.controlScheme === 'tilt' && Math.abs(this.tiltSteer) > 0.03) {
      steer += this.tiltSteer;
    }

    if (typeof navigator !== 'undefined' && navigator.getGamepads) {
      const gp = navigator.getGamepads()[0];
      if (gp) {
        if (Math.abs(gp.axes[0]) > 0.1) steer -= gp.axes[0];
        if (gp.buttons[7]?.value > 0.05) throttle = Math.max(throttle, gp.buttons[7].value);
        if (gp.buttons[6]?.value > 0.05) brake = Math.max(brake, gp.buttons[6].value);
        if (gp.buttons[0]?.pressed) handbrake = true;
        if (gp.buttons[2]?.pressed) nitro = true;
      }
    }

    const shiftUp = this.pendingShiftUp;
    const shiftDown = this.pendingShiftDown;
    this.pendingShiftUp = false;
    this.pendingShiftDown = false;

    return {
      throttle: Math.max(0, Math.min(1, throttle)),
      brake: Math.max(0, Math.min(1, brake)),
      reverse: Math.max(0, Math.min(1, reverse)),
      steer: Math.max(-1, Math.min(1, steer * this.settings.steeringSensitivity)),
      handbrake,
      nitro,
      shiftUp,
      shiftDown,
    };
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const minFrameMs = this.settings.targetFps ? 1000 / this.settings.targetFps : 16;
    if (now - this.lastTime < minFrameMs * 0.85) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.fpsSamples++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsSamples / this.fpsAccum);
      this.fpsSamples = 0;
      this.fpsAccum = 0;
    }

    if (this.mode === 'intro') {
      const info = this.introRenderer.update(dt, this.camera);
      this.renderer.render(this.introRenderer.scene, this.camera);
      this.onIntroUpdate?.(this.introRenderer.elapsed, info.actTitle, info.actSubtitle, info.finished);
      return;
    }

    if (this.mode === 'showroom') {
      if (this.showroomAutoRotate && !this.pointerDown) {
        this.showroomOrbitYaw += dt * 0.24;
      }
      if (this.showroomInspectInterior && this.showroomRig) {
        this.showroomRig.setCockpitMode(true);
        this.showroomRig.updateCockpit(0, 950, 8000, 0, 100, Math.sin(now * 0.0012) * 0.14, 'Luxury Showroom', this.settings.unit);
        this.showroomRig.root.updateMatrixWorld(true);
        const eye = new THREE.Vector3();
        this.showroomRig.cockpitSocket.getWorldPosition(eye);
        this.camera.position.lerp(eye, Math.min(1, dt * 8));
        this.camera.lookAt(eye.x - 0.15, eye.y - 0.12, eye.z + 2.5);
      } else {
        if (this.showroomRig) this.showroomRig.setCockpitMode(false);
        const horiz = Math.cos(this.showroomOrbitPitch) * this.showroomOrbitDist;
        const desired = new THREE.Vector3(
          Math.sin(this.showroomOrbitYaw) * horiz,
          Math.sin(this.showroomOrbitPitch) * this.showroomOrbitDist + 0.95,
          Math.cos(this.showroomOrbitYaw) * horiz
        );
        this.camera.position.lerp(desired, Math.min(1, dt * 8));
        this.camera.lookAt(0, 0.92, 0);
      }
      this.renderer.render(this.showroomScene, this.camera);
      return;
    }

    if (!this.physics || !this.playerRig) return;

    if (!this.paused) {
      const canDrive = !this.raceManager.state.active || this.raceManager.state.phase === 'racing';
      const input: VehicleInput = canDrive
        ? this.sampleInput()
        : { throttle: 0, brake: 1, reverse: 0, steer: 0, handbrake: true, nitro: false };

      const snap = this.physics.step(dt, input, this.weatherSystem.weather, this.settings.transmission);

      const bp = this.physics.chassisBody.position;
      const bq = this.physics.chassisBody.quaternion;
      const carPos = new THREE.Vector3(bp.x, bp.y, bp.z);
      const carQuat = new THREE.Quaternion(bq.x, bq.y, bq.z, bq.w);
      const carForward = new THREE.Vector3(0, 0, 1).applyQuaternion(carQuat);

      this.playerRig.chassisVisual.position.copy(carPos);
      this.playerRig.chassisVisual.quaternion.copy(carQuat);

      if (this.playerRig.wheels.length === 4) {
        for (let i = 0; i < 4; i++) {
          this.playerRig.wheels[i].rotation.x += snap.wheelSpinDelta;
          if (i < 2) this.playerRig.wheels[i].rotation.y = snap.steeringAngle;
        }
      }

      const zoneNow = getZoneAtPosition(carPos.x, carPos.z);
      // Animate 3D steering wheel, IK driver arms/hands gripping wheel, and live RPM/Speed/Gear/GPS gauges
      this.playerRig.updateCockpit(
        snap.speedKmh,
        snap.rpm,
        snap.maxRpm,
        snap.gear,
        snap.nitro,
        snap.steeringAngle,
        zoneNow.name,
        this.settings.unit
      );

      const nightFactor = this.weatherSystem.getNightFactor();
      const headlightsOn = nightFactor > 0.3 || this.weatherSystem.weather === 'fog' || this.weatherSystem.weather === 'storm';
      this.playerRig.setLightsState(headlightsOn, snap.braking, snap.reversing, snap.nitroActive, input.steer);
      this.playerRig.setDamageVisual(snap.damagePercent, dt);

      if (snap.gear !== this.lastGear && snap.gear > 0) this.audio.playGearShift();
      this.lastGear = snap.gear;
      if (snap.lastImpactImpulse > 5) this.audio.playCollision(snap.lastImpactImpulse);
      this.audio.setCockpitAcoustics(this.cameraSystem.mode === 'cockpit');
      this.audio.setSteeringPan(input.steer);
      this.audio.updateDrivingAudio(
        snap.rpm / snap.maxRpm,
        input.throttle,
        snap.isDrifting,
        snap.speedKmh,
        this.weatherSystem.weather,
        true
      );

      const activeChunks = this.worldStreaming.update(carPos.x, carPos.z, dt);
      this.weatherSystem.update(dt, carPos);
      this.worldStreaming.setNightAndWetness(
        nightFactor,
        this.weatherSystem.getWetness(),
        this.weatherSystem.skyColor,
        this.weatherSystem.sunDirection
      );

      this.aiManager.update(
        dt,
        this.raceManager.state.active && this.raceManager.state.phase === 'racing',
        this.raceManager.state.elapsedSec,
        carPos,
        headlightsOn
      );

      const remotePackets: RemoteVehiclePacket[] = [];
      for (const entry of this.remoteCars.values()) {
        entry.rig.root.position.lerp(entry.targetPos, Math.min(1, dt * 12));
        entry.rig.root.quaternion.slerp(entry.targetQuat, Math.min(1, dt * 12));
        entry.rig.setLightsState(headlightsOn, entry.lastPacket.braking, Boolean(entry.lastPacket.reversing), entry.lastPacket.nitroActive);
        for (const w of entry.rig.wheels) w.rotation.x += (entry.lastPacket.speedKmh / 3.6) * dt * 2.4;
        remotePackets.push(entry.lastPacket);
      }

      const raceStep = this.raceManager.update(
        dt,
        carPos,
        carForward,
        snap,
        this.aiManager,
        remotePackets,
        this.activeProfileName,
        this.physics.spec.name,
        (isGo) => this.audio.playCountdownBeep(isGo)
      );

      if (raceStep.finishedJustNow || raceStep.failedJustNow) {
        this.onRaceComplete?.({ ...this.raceManager.state });
      }

      this.cameraSystem.update(this.camera, carPos, carQuat, snap.speedKmh, this.playerRig, dt);

      this.distanceAccumKm += (Math.abs(snap.forwardSpeedMs) * dt) / 1000;

      this.netBroadcastTimer += dt;
      if (this.onNetworkPacketOut && this.netBroadcastTimer >= 0.05) {
        this.netBroadcastTimer = 0;
        const vel = this.physics.chassisBody.velocity;
        this.onNetworkPacketOut({
          vehicleId: this.activeVehicleId,
          color: this.activeVehicleColor,
          pos: [carPos.x, carPos.y, carPos.z],
          quat: [carQuat.x, carQuat.y, carQuat.z, carQuat.w],
          vel: [vel.x, vel.y, vel.z],
          speedKmh: Math.round(snap.speedKmh),
          steer: snap.steeringAngle,
          gear: snap.gear,
          nitroActive: snap.nitroActive,
          braking: snap.braking,
          reversing: snap.reversing,
          checkpoint: this.raceManager.state.checkpointIndex,
          lap: this.raceManager.state.lap,
          finished: this.raceManager.state.phase === 'finished',
          finishTimeSec: this.raceManager.state.phase === 'finished' ? this.raceManager.state.elapsedSec : undefined,
        });
      }

      this.telemetryTimer += dt;
      if (this.telemetryTimer >= 0.066) {
        this.telemetryTimer = 0;
        const headingRad = Math.atan2(carForward.x, carForward.z);
        this.onTelemetry?.({
          speedKmh: Math.round(snap.speedKmh),
          rpm: snap.rpm,
          maxRpm: snap.maxRpm,
          gear: snap.gear,
          nitro: Math.round(snap.nitro),
          isDrifting: snap.isDrifting,
          driftScoreCurrent: snap.driftRatePerSec,
          driftScoreTotal: this.raceManager.state.driftScoreTotal,
          damagePercent: Math.round(snap.damagePercent),
          surface: snap.surface,
          zoneName: zoneNow.name,
          position: [carPos.x, carPos.y, carPos.z],
          headingRad,
          fps: this.currentFps,
          cameraMode: this.cameraSystem.mode,
          activeChunks,
          drawCalls: this.renderer.info.render.calls,
          wrongWay: this.raceManager.state.wrongWay,
        });
        if (this.raceManager.state.active) {
          this.onRaceUpdate?.({ ...this.raceManager.state });
        }
      }
    }

    this.renderer.render(this.worldScene, this.camera);
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onWindowBlur);
    window.addEventListener('deviceorientation', this.onDeviceOrientation);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private onWindowBlur = (): void => {
    this.clearAllInputs();
  };

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.audio.unlock();
    this.keys.add(e.code);
    if (e.code === 'KeyC' && this.mode === 'driving') this.cycleCamera();
    if (e.code === 'KeyH' && this.mode === 'driving') this.triggerHorn();
    if (e.code === 'KeyR' && this.mode === 'driving') this.resetVehicle();
    if (e.code === 'KeyE' && this.mode === 'driving') this.pendingShiftUp = true;
    if (e.code === 'KeyQ' && this.mode === 'driving') this.pendingShiftDown = true;
    if (e.code === 'KeyV' && this.mode === 'driving' && this.cameraSystem.mode === 'cockpit') {
      this.cameraSystem.resetCockpitLook();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onDeviceOrientation = (e: DeviceOrientationEvent): void => {
    // Support Android landscape orientation (beta is left/right tilt in landscape, gamma in portrait)
    const isLandscape = window.innerWidth > window.innerHeight;
    const rawTilt = isLandscape ? (e.beta ?? 0) : (e.gamma ?? 0);
    this.lastRawGamma = rawTilt;
    if (this.settings.controlScheme !== 'tilt') return;
    const adjusted = rawTilt - (this.settings.tiltCalibrationOffset || 0);
    const sens = this.settings.tiltSensitivity || 1.0;
    this.tiltSteer = Math.max(-1, Math.min(1, (-adjusted / 30) * sens));
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    this.pointerDown = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (this.mode === 'showroom' && !this.showroomInspectInterior) {
      this.showroomAutoRotate = false;
      this.showroomOrbitYaw -= dx * 0.008;
      this.showroomOrbitPitch = Math.max(0.06, Math.min(1.05, this.showroomOrbitPitch + dy * 0.005));
    } else if (this.mode === 'driving' && this.cameraSystem.mode === 'cockpit') {
      this.cameraSystem.adjustCockpitLook(dx, dy, this.settings.cameraSensitivity || 1.0);
    } else if (this.mode === 'driving' && this.cameraSystem.mode === 'free') {
      this.cameraSystem.adjustFreeOrbit(dx, dy);
    }
  };

  private onPointerUp = (): void => {
    this.pointerDown = false;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.mode === 'showroom' && !this.showroomInspectInterior) {
      this.showroomOrbitDist = Math.max(3.5, Math.min(10.5, this.showroomOrbitDist + e.deltaY * 0.004));
    } else if (this.mode === 'driving' && this.cameraSystem.mode === 'free') {
      this.cameraSystem.adjustFreeOrbit(0, 0, e.deltaY);
    }
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('deviceorientation', this.onDeviceOrientation);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    this.introRenderer.dispose();
    this.worldStreaming.dispose();
    this.weatherSystem.dispose();
    this.aiManager.clear();
    this.clearRemotePlayers();
    this.showroomRig?.dispose();
    this.playerRig?.dispose();
    this.audio.dispose();
    this.assets.dispose();
    this.renderer.dispose();
  }
}
