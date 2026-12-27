import * as THREE from 'three';
import { getDefaultCustomization, getVehicleById } from '../data/vehicles';
import { AssetManager } from './AssetManager';
import { buildVehicleRig, BuiltVehicleRig } from './VehicleBuilder';

export const INTRO_DURATION_SEC = 65;

export class IntroRenderer {
  public scene: THREE.Scene;
  public elapsed = 0;

  private emblemGroup = new THREE.Group();
  private trackGroup = new THREE.Group();
  private cars: BuiltVehicleRig[] = [];
  private pillars: THREE.InstancedMesh;
  private keyLight: THREE.SpotLight;

  constructor(assets: AssetManager) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040711);
    this.scene.fog = new THREE.FogExp2(0x050914, 0.012);
    if (assets.envMap) {
      this.scene.environment = assets.envMap;
    }

    // Dramatic studio + track lighting
    const hemi = new THREE.HemisphereLight(0x60a5fa, 0x0f172a, 0.85);
    this.keyLight = new THREE.SpotLight(0xfef3c7, 65, 90, Math.PI / 4, 0.45, 1.2);
    this.keyLight.position.set(10, 14, 14);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.8);
    rimLight.position.set(-14, 10, -10);
    const goldRim = new THREE.PointLight(0xf59e0b, 14, 30);
    goldRim.position.set(4, 3, 6);
    this.scene.add(hemi, this.keyLight, rimLight, goldRim);

    // 1. Metallic 3D Automotive Shield Emblem ("MOBEEN DRIVE")
    this.buildMetallicEmblem();
    this.emblemGroup.position.set(0, 2.4, 0);
    this.scene.add(this.emblemGroup);

    // 2. Floodlit Wet Asphalt Cinematic Track
    const roadMat = new THREE.MeshStandardMaterial({
      map: assets.proceduralTextures.asphaltMap,
      roughness: 0.24,
      metalness: 0.45,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(24, 280), roadMat);
    road.rotation.x = -Math.PI / 2;
    this.trackGroup.add(road);

    // Light arches / pylons along the cinematic strip
    const pylonGeo = new THREE.BoxGeometry(0.45, 7.5, 0.45);
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.2,
      metalness: 0.8,
      roughness: 0.2,
    });
    this.pillars = new THREE.InstancedMesh(pylonGeo, pylonMat, 40);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 20; i++) {
      const z = -120 + i * 14;
      dummy.position.set(-11, 3.75, z);
      dummy.updateMatrix();
      this.pillars.setMatrixAt(i * 2, dummy.matrix);
      dummy.position.set(11, 3.75, z);
      dummy.updateMatrix();
      this.pillars.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    this.trackGroup.add(this.pillars);
    this.scene.add(this.trackGroup);

    // 3. Hero Supercars & Hypercars racing down the strip
    this.spawnCinematicCars(assets);
  }

  public spawnCinematicCars(assets: AssetManager): void {
    for (const c of this.cars) {
      this.trackGroup.remove(c.root);
      c.dispose();
    }
    this.cars = [];

    const heroIds = ['ferrari-458-italia', 'mobeen-zenith-hyper', 'huracan-v10-spyder'];
    heroIds.forEach((id, idx) => {
      const spec = getVehicleById(id);
      const cust = getDefaultCustomization(spec);
      cust.neon = idx === 0 ? '#ff2a55' : idx === 1 ? '#00e5ff' : '#ffb800';
      const rig = buildVehicleRig(spec, cust, assets, undefined, idx === 0);
      rig.setLightsState(true, false, false, true);
      rig.root.position.set((idx - 1) * 4.4, 0.52, idx * -8.5);
      this.trackGroup.add(rig.root);
      this.cars.push(rig);
    });
  }

  private buildMetallicEmblem(): void {
    // Automotive shield silhouette
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(0, 2.2);
    shieldShape.lineTo(1.75, 1.55);
    shieldShape.lineTo(1.52, -0.55);
    shieldShape.lineTo(0, -2.15);
    shieldShape.lineTo(-1.52, -0.55);
    shieldShape.lineTo(-1.75, 1.55);
    shieldShape.closePath();

    const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.10,
      bevelSegments: 4,
    });
    shieldGeo.center();

    const chromeOuterMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      metalness: 0.96,
      roughness: 0.08,
      clearcoat: 1.0,
    });
    const shieldBase = new THREE.Mesh(shieldGeo, chromeOuterMat);
    this.emblemGroup.add(shieldBase);

    // Recessed obsidian carbon core
    const innerGeo = shieldGeo.clone();
    innerGeo.scale(0.84, 0.84, 1.06);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a0f1c,
      metalness: 0.72,
      roughness: 0.24,
      clearcoat: 1.0,
    });
    const core = new THREE.Mesh(innerGeo, coreMat);
    core.position.z = 0.04;
    this.emblemGroup.add(core);

    // Sculpted Gold "M" Racing Wing Emblem inside Shield
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      emissive: 0x92400e,
      emissiveIntensity: 0.35,
      metalness: 0.94,
      roughness: 0.14,
      clearcoat: 1.0,
    });
    const mParts: Array<[number, number, number, number, number, number]> = [
      [-0.75, 0.0, 0.26, 0.22, 1.65, 0],
      [0.75, 0.0, 0.26, 0.22, 1.65, 0],
      [-0.36, 0.26, 0.26, 0.20, 1.05, 0.58],
      [0.36, 0.26, 0.26, 0.20, 1.05, -0.58],
    ];
    for (const [x, y, z, w, h, rz] of mParts) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), goldMat);
      bar.position.set(x, y, z);
      bar.rotation.z = rz;
      this.emblemGroup.add(bar);
    }

    // Halo speed ring around shield
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.55, 0.05, 10, 48),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.9,
        metalness: 0.9,
        roughness: 0.1,
      })
    );
    this.emblemGroup.add(ring);
  }

  public update(dt: number, camera: THREE.PerspectiveCamera): { finished: boolean; actTitle: string; actSubtitle: string } {
    this.elapsed += dt;
    const t = this.elapsed;

    // Spin wheels & animate cars speeding through tunnel
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const sway = Math.sin(t * 1.1 + i * 2.1) * 1.1;
      c.root.position.x = (i - 1) * 4.4 + sway;
      c.root.position.z = Math.sin(t * 0.7 + i) * 3.5 - i * 4.5;
      c.root.rotation.y = Math.cos(t * 1.1 + i * 2.1) * 0.06;
      for (const w of c.wheels) w.rotation.x += dt * 36;
    }

    // Move light pylons rapidly backward for 300 km/h speed sensation
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 20; i++) {
      let z = ((-120 + i * 14 - t * 65) % 280 + 280) % 280 - 140;
      dummy.position.set(-11, 3.75, z);
      dummy.updateMatrix();
      this.pillars.setMatrixAt(i * 2, dummy.matrix);
      dummy.position.set(11, 3.75, z);
      dummy.updateMatrix();
      this.pillars.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    this.pillars.instanceMatrix.needsUpdate = true;

    // 5 Choreographed Cinematic Acts (65 seconds total)
    let actTitle = 'MOBEEN DIGITAL SOLUTIONS PRESENTS';
    let actSubtitle = 'CREATED BY SARDAR MOBEEN';

    if (t < 14) {
      // Act 1: Metallic 3D Emblem Hero Reveal
      this.emblemGroup.visible = true;
      this.trackGroup.visible = false;
      this.emblemGroup.rotation.y = Math.sin(t * 0.45) * 0.55;
      this.emblemGroup.rotation.x = Math.cos(t * 0.35) * 0.12;
      camera.position.set(Math.sin(t * 0.25) * 3.2, 2.6, 8.8 - t * 0.15);
      camera.lookAt(0, 2.3, 0);
      actTitle = 'MOBEEN DIGITAL SOLUTIONS';
      actSubtitle = 'CREATED BY SARDAR MOBEEN';
    } else if (t < 28) {
      // Act 2: Low-angle front-three-quarter supercar sprint
      this.emblemGroup.visible = false;
      this.trackGroup.visible = true;
      const p = (t - 14) / 14;
      camera.position.set(-6.5 + p * 12, 1.35 + Math.sin(p * Math.PI) * 1.2, 8.2 - p * 3.0);
      camera.lookAt(0, 0.9, -2);
      actTitle = '16 AUTHENTIC VEHICLES';
      actSubtitle = 'SUPERCAR • HYPERCAR • RALLY • OFF-ROAD 4x4';
    } else if (t < 42) {
      // Act 3: Sweeping helicopter track shot
      this.emblemGroup.visible = false;
      this.trackGroup.visible = true;
      const p = (t - 28) / 14;
      const ang = p * Math.PI * 1.2;
      camera.position.set(Math.sin(ang) * 12, 5.2 - p * 2.4, Math.cos(ang) * 12);
      camera.lookAt(0, 0.8, -3);
      actTitle = '16 OPEN-WORLD BIOMES';
      actSubtitle = 'MODERN METROPOLIS • ALPINE SNOW • DESERT • COAST';
    } else if (t < 56) {
      // Act 4: Tight rear-exhaust nitro chase cam
      this.emblemGroup.visible = false;
      this.trackGroup.visible = true;
      const p = (t - 42) / 14;
      camera.position.set(Math.sin(p * 4) * 3.8, 1.65, -13.5 + p * 4.5);
      camera.lookAt(0, 1.0, 6);
      actTitle = 'REAL ONLINE MULTIPLAYER';
      actSubtitle = '2–6 HUMAN PLAYERS + UP TO 18 AI OPPONENTS';
    } else {
      // Act 5: Final Emblem & Title Lockup
      this.emblemGroup.visible = true;
      this.trackGroup.visible = true;
      this.emblemGroup.position.set(0, 3.8, 3);
      this.emblemGroup.rotation.y = (t - 56) * 0.4;
      camera.position.set(0, 3.6, 11.5);
      camera.lookAt(0, 2.6, 0);
      actTitle = 'MOBEEN DRIVE: OPEN WORLD';
      actSubtitle = 'CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS';
    }

    return { finished: t >= INTRO_DURATION_SEC, actTitle, actSubtitle };
  }

  public dispose(): void {
    for (const c of this.cars) c.dispose();
  }
}
