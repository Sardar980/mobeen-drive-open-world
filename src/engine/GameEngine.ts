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
  private showroomOrbitPitch = 0.24;
  private showroomOrbitDist = 6.2;
  private showroomInspectInterior = false;
  private showroomAutoRotate = true;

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
  private touchInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
  private tiltSteer = 0;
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
    // Upgrade intro cars with newly decoded Ferrari GLB
    this.introRenderer.spawnCinematicCars(this.assets);
  }

  private setupShowroomEnvironment(): void {
    const hemi = new THREE.HemisphereLight(0xcbd5e1, 0x0f172a, 0.9);
    const key = new THREE.SpotLight(0xffffff, 55, 45, Math.PI / 4, 0.5, 1.2);
    key.position.set(7, 10, 8);
    key.castShadow = this.graphics.shadowsEnabled;
    const fill = new THREE.SpotLight(0x38bdf8, 28, 35, Math.PI / 3, 0.6, 1.3);
    fill.position.set(-8, 6, -6);
    const accent = new THREE.PointLight(0xf59e0b, 14, 24);
    accent.position.set(0, 6.5, 0);
    this.showroomScene.add(hemi, key, fill, accent);

    // Glossy polished showroom floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(28, 48),
      new THREE.MeshPhysicalMaterial({
        color: 0x0c111d,
        metalness: 0.72,
        roughness: 0.16,
        clearcoat: 1.0,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.showroomScene.add(floor);

    // Metallic rotating turntable pedestal with illuminated gold trim ring
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.9, 0.22, 48),
      new THREE.MeshStandardMaterial({ color: 0x161c2a, metalness: 0.85, roughness: 0.22 })
    );
    pedestal.position.y = 0.11;
    pedestal.receiveShadow = true;
    this.showroomTurntable.add(pedestal);

    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.65, 0.055, 10, 64),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.5 })
    );
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.23;
    this.showroomTurntable.add(goldRing);

    // Overhead studio light ring
    const overhead = new THREE.Mesh(
      new THREE.TorusGeometry(4.8, 0.08, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
    );
    overhead.rotation.x = Math.PI / 2;
    overhead.position.y = 5.4;
    this.showroomScene.add(overhead);

    // Curved futuristic garage backdrop pillars
    const pillarGeo = new THREE.BoxGeometry(0.6, 7, 0.6);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(Math.cos(a) * 14, 3.5, Math.sin(a) * 14);
      this.showroomScene.add(p);
    }

    this.showroomScene.add(this.showroomTurntable);
  }

  public setSceneMode(mode: EngineSceneMode): void {
    this.mode = mode;
    this.paused = false;
    if (mode === 'intro') {
      this.introRenderer.elapsed = 0;
    }
    if (mode !== 'driving') {
      this.audio.updateDrivingAudio(0, 0, false, 0, 'clear', false);
    }
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (p) this.audio.updateDrivingAudio(0, 0, false, 0, this.weatherSystem.weather, false);
  }

  public applySettings(settings: GameSettings): void {
    this.settings = settings;
    this.graphics = GRAPHICS_CONFIGS[settings.graphics];
    const dpr = Math.min(window.devicePixelRatio || 1, this.graphics.pixelRatioCap) * (settings.resolutionScale || 1.0);
    this.renderer.setPixelRatio(Math.max(0.5, Math.min(2.2, dpr)));
    this.renderer.shadowMap.enabled = this.graphics.shadowsEnabled;
    this.camera.far = this.graphics.drawDistance;
    this.camera.updateProjectionMatrix();
    this.worldStreaming.setGraphicsConfig(this.graphics);
    this.weatherSystem.setConfig(this.graphics);
    this.audio.applySettings(settings);
    this.cameraSystem.setMode(settings.cameraMode);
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
      rig.root.position.set(0, spec.dimensions.groundClearance + 0.42, 0);
      rig.setLightsState(true, false, false, false);
      this.showroomTurntable.add(rig.root);
      this.showroomRig = rig;
    };

    if (this.assets.getCachedGLB(spec.glbPath)) {
      mountRig();
    } else {
      mountRig(); // Mount immediate preview while streaming GLB from local bundle
      void this.assets.loadGLB(spec.glbPath).then(() => mountRig());
    }
  }

  public setShowroomInspectInterior(inspect: boolean): void {
    this.showroomInspectInterior = inspect;
    this.showroomAutoRotate = !inspect;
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
    this.weatherSystem.setWeather(z.defaultWeather);
    this.worldStreaming.update(x, zCoord, 0);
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
    let steer = this.touchInput.steer;
    let handbrake = this.touchInput.handbrake;
    let nitro = this.touchInput.nitro;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) brake = 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
    if (this.keys.has('Space')) handbrake = true;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyN')) nitro = true;

    if (this.settings.controlScheme === 'tilt' && Math.abs(this.tiltSteer) > 0.04) {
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
        this.showroomOrbitYaw += dt * 0.28;
      }
      if (this.showroomInspectInterior && this.showroomRig) {
        const target = new THREE.Vector3(0, 1.15, 0.15);
        this.camera.position.lerp(new THREE.Vector3(-0.35, 1.38, -0.35), Math.min(1, dt * 6));
        this.camera.lookAt(target.x, target.y, target.z + 2.5);
      } else {
        const horiz = Math.cos(this.showroomOrbitPitch) * this.showroomOrbitDist;
        const desired = new THREE.Vector3(
          Math.sin(this.showroomOrbitYaw) * horiz,
          Math.sin(this.showroomOrbitPitch) * this.showroomOrbitDist + 0.9,
          Math.cos(this.showroomOrbitYaw) * horiz
        );
        this.camera.position.lerp(desired, Math.min(1, dt * 8));
        this.camera.lookAt(0, 0.95, 0);
      }
      this.renderer.render(this.showroomScene, this.camera);
      return;
    }

    if (!this.physics || !this.playerRig) return;

    if (!this.paused) {
      const canDrive = !this.raceManager.state.active || this.raceManager.state.phase === 'racing';
      const input: VehicleInput = canDrive
        ? this.sampleInput()
        : { throttle: 0, brake: 1, steer: 0, handbrake: true, nitro: false };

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

      if (this.playerRig.steeringWheel) {
        this.playerRig.steeringWheel.rotation.z = snap.steeringAngle * 2.4;
      }

      const nightFactor = this.weatherSystem.getNightFactor();
      const headlightsOn = nightFactor > 0.3 || this.weatherSystem.weather === 'fog' || this.weatherSystem.weather === 'storm';
      this.playerRig.setLightsState(headlightsOn, snap.braking, snap.reversing, snap.nitroActive, input.steer);
      this.playerRig.setDamageVisual(snap.damagePercent, dt);

      if (snap.gear !== this.lastGear && snap.gear > 0) this.audio.playGearShift();
      this.lastGear = snap.gear;
      if (snap.lastImpactImpulse > 5) this.audio.playCollision(snap.lastImpactImpulse);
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
        const zone = getZoneAtPosition(carPos.x, carPos.z);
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
          zoneName: zone.name,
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
    window.addEventListener('deviceorientation', this.onDeviceOrientation);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
  }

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
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onDeviceOrientation = (e: DeviceOrientationEvent): void => {
    if (this.settings.controlScheme !== 'tilt') return;
    const gamma = e.gamma ?? 0;
    this.tiltSteer = Math.max(-1, Math.min(1, -gamma / 32));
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
      this.showroomOrbitYaw -= dx * 0.008;
      this.showroomOrbitPitch = Math.max(0.06, Math.min(1.05, this.showroomOrbitPitch + dy * 0.005));
    } else if (this.mode === 'driving' && this.cameraSystem.mode === 'free') {
      this.cameraSystem.adjustFreeOrbit(dx, dy);
    }
  };

  private onPointerUp = (): void => {
    this.pointerDown = false;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.mode === 'showroom' && !this.showroomInspectInterior) {
      this.showroomOrbitDist = Math.max(3.6, Math.min(11.5, this.showroomOrbitDist + e.deltaY * 0.004));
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
