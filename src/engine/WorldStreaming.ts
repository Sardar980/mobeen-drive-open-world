import * as THREE from 'three';
import {
  CHUNK_SIZE,
  getMountainSwitchbackX,
  getRoadFactor,
  getZoneAtPosition,
  sampleTerrainHeight,
  WORLD_HALF_SIZE,
} from '../data/biomes';
import { AssetManager, PBRMaterialMaps } from './AssetManager';
import { GraphicsConfig } from './GraphicsProfile';

interface LoadedChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

interface TrafficCar {
  mesh: THREE.Object3D;
  laneX: number;
  z: number;
  speedMs: number;
  dir: 1 | -1;
}

interface ExtractedInstancedAsset {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  baseScale: number;
  yOffset: number;
}

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const WATER_VERTEX_SHADER = `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vWave;
  void main() {
    vUv = uv;
    vec3 pos = position;
    float w1 = sin(pos.x * 0.06 + uTime * 1.4) * 0.16;
    float w2 = cos(pos.y * 0.08 - uTime * 1.1) * 0.12;
    pos.z += w1 + w2;
    vWave = w1 + w2;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSkyColor;
  uniform vec3 uDeepColor;
  uniform sampler2D uNormalMap;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vWave;
  void main() {
    vec2 uv1 = vWorldPos.xz * 0.018 + vec2(uTime * 0.025, uTime * 0.018);
    vec2 uv2 = vWorldPos.xz * 0.031 - vec2(uTime * 0.020, -uTime * 0.015);
    vec3 n1 = texture2D(uNormalMap, uv1).rgb * 2.0 - 1.0;
    vec3 n2 = texture2D(uNormalMap, uv2).rgb * 2.0 - 1.0;
    vec3 normal = normalize(vec3((n1.x + n2.x) * 0.35, 1.0, (n1.y + n2.y) * 0.35));
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.0);
    vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
    float spec = pow(max(dot(normal, halfVec), 0.0), 96.0) * 1.45;
    vec3 baseCol = mix(uDeepColor, uSkyColor, clamp(fresnel * 0.80 + 0.16, 0.0, 1.0));
    baseCol += vec3(0.95, 0.98, 1.0) * spec;
    baseCol += vec3(0.10, 0.18, 0.22) * smoothstep(0.14, 0.28, vWave);
    gl_FragColor = vec4(baseCol, 0.92);
  }
`;

export class WorldStreamingManager {
  public worldRoot = new THREE.Group();
  private chunks = new Map<string, LoadedChunk>();
  private lastChunkX = 99999;
  private lastChunkZ = 99999;

  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];

  // Fallback lightweight instanced geometries if a GLB hasn't warmed yet
  private rockFallbackGeo: THREE.DodecahedronGeometry;
  private fencePostGeo: THREE.BoxGeometry;

  private trunkMat: THREE.MeshStandardMaterial;
  private rockMat: THREE.MeshStandardMaterial;
  private poleMat: THREE.MeshStandardMaterial;
  private lampGlowMat: THREE.MeshStandardMaterial;
  private buildingMat: THREE.MeshStandardMaterial;
  private roadMat: THREE.MeshStandardMaterial;
  private curbMat: THREE.MeshStandardMaterial;
  private billboardMat: THREE.MeshStandardMaterial;
  private rampMat: THREE.MeshStandardMaterial;

  // Extracted GPU-instanced realistic CC0 GLB props & cached bounding-box metrics
  private instancedCache = new Map<string, ExtractedInstancedAsset>();
  private glbMetricsCache = new Map<string, { rawHeight: number; center: THREE.Vector3; minY: number }>();

  // Animated water shader mesh
  private waterMesh: THREE.Mesh;
  private waterUniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSkyColor: { value: THREE.Color };
    uDeepColor: { value: THREE.Color };
    uNormalMap: { value: THREE.Texture | null };
  };

  private assets: AssetManager;
  private config: GraphicsConfig;
  private landmarkGroup: THREE.Group | null = null;
  private trafficCars: TrafficCar[] = [];

  constructor(assets: AssetManager, config: GraphicsConfig) {
    this.assets = assets;
    this.config = config;

    this.rockFallbackGeo = new THREE.DodecahedronGeometry(1.6, 1);
    this.fencePostGeo = new THREE.BoxGeometry(0.18, 1.3, 3.2);
    this.sharedGeos.push(this.rockFallbackGeo, this.fencePostGeo);

    const pt = assets.proceduralTextures;
    const waterNorm = assets.getTexture('./assets/textures/waternormals.jpg');
    const asphaltPbr = assets.getPBRSet('asphalt_02');
    const rockPbr = assets.getPBRSet('aerial_rocks_02');

    this.trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.92 });
    this.rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rockPbr?.map ?? undefined,
      normalMap: rockPbr?.normalMap ?? undefined,
      roughnessMap: rockPbr?.roughnessMap ?? undefined,
      roughness: 0.92,
    });
    this.poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.35 });
    this.lampGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.5,
    });
    this.buildingMat = new THREE.MeshStandardMaterial({
      map: pt.buildingFacadeDay,
      emissiveMap: pt.buildingEmissiveNight,
      emissive: new THREE.Color(0xffedd5),
      emissiveIntensity: 0.14,
      metalness: 0.52,
      roughness: 0.26,
    });

    // Real Poly Haven CC0 Asphalt PBR material blended with crisp highway markings
    this.roadMat = new THREE.MeshStandardMaterial({
      map: pt.asphaltMap,
      normalMap: asphaltPbr?.normalMap ?? undefined,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: asphaltPbr?.roughnessMap ?? pt.asphaltRoughness,
      roughness: 0.82,
      metalness: 0.08,
    });
    this.curbMat = new THREE.MeshStandardMaterial({ map: pt.curbMap, roughness: 0.75 });
    this.billboardMat = new THREE.MeshStandardMaterial({
      map: pt.billboardMap,
      emissiveMap: pt.billboardMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.38,
      roughness: 0.35,
    });
    this.rampMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.4, roughness: 0.45 });

    this.sharedMats.push(
      this.trunkMat,
      this.rockMat,
      this.poleMat,
      this.lampGlowMat,
      this.buildingMat,
      this.roadMat,
      this.curbMat,
      this.billboardMat,
      this.rampMat
    );

    // Reflective animated ocean + river water surface plane at Y = -1.05m
    this.waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4) },
      uSkyColor: { value: new THREE.Color(0x60a5fa) },
      uDeepColor: { value: new THREE.Color(0x0c3452) },
      uNormalMap: { value: waterNorm },
    };
    const waterGeo = new THREE.PlaneGeometry(4600, 4600, 28, 28);
    const waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERTEX_SHADER,
      fragmentShader: WATER_FRAGMENT_SHADER,
      uniforms: this.waterUniforms,
      transparent: true,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = -1.05;
    this.worldRoot.add(this.waterMesh);
    this.sharedGeos.push(waterGeo);
    this.sharedMats.push(waterMat);

    this.buildGlobalLandmarks();
  }

  /**
   * Extracts a normalized geometry & material from a cached realistic CC0 GLB/glTF
   * so thousands of trees, lamps, and photogrammetry boulders render via GPU InstancedMesh.
   */
  private getInstancedAsset(glbPath: string, targetHeight: number): ExtractedInstancedAsset | null {
    const key = `${glbPath}:${targetHeight}`;
    if (this.instancedCache.has(key)) return this.instancedCache.get(key)!;
    const gltf = this.assets.getCachedGLB(glbPath);
    if (!gltf) return null;

    let mesh: THREE.Mesh | null = null;
    gltf.scene.traverse((obj) => {
      if (!mesh && (obj as THREE.Mesh).isMesh) mesh = obj as THREE.Mesh;
    });
    if (!mesh) return null;

    const m = mesh as THREE.Mesh;
    m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox;
    const rawH = bb ? Math.max(0.01, bb.max.y - bb.min.y) : 1;
    const baseScale = targetHeight / rawH;
    const yOffset = bb ? -bb.min.y * baseScale : 0;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;

    const extracted: ExtractedInstancedAsset = {
      geometry: m.geometry,
      material: mat,
      baseScale,
      yOffset,
    };
    this.instancedCache.set(key, extracted);
    return extracted;
  }

  /**
   * Clones and normalizes a realistic CC0 architectural GLB (skyscraper, villa, petrol station, garage)
   * grounded cleanly onto terrain height `y` using O(1) cached bounding-box metrics.
   */
  private cloneGroundedGLB(
    glbPath: string,
    targetHeight: number,
    x: number,
    y: number,
    z: number,
    rotY = 0,
    castShadow = false
  ): THREE.Object3D | null {
    const gltf = this.assets.getCachedGLB(glbPath);
    if (!gltf) return null;

    let metrics = this.glbMetricsCache.get(glbPath);
    if (!metrics) {
      gltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      metrics = { rawHeight: Math.max(size.y, 0.01), center, minY: box.min.y };
      this.glbMetricsCache.set(glbPath, metrics);
    }

    const clone = gltf.scene.clone(true);
    const scale = targetHeight / metrics.rawHeight;
    clone.scale.multiplyScalar(scale);

    const wrapper = new THREE.Group();
    clone.position.set(-metrics.center.x * scale, -metrics.minY * scale, -metrics.center.z * scale);
    clone.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = castShadow && this.config.shadowsEnabled;
        o.receiveShadow = true;
      }
    });
    wrapper.add(clone);
    wrapper.position.set(x, y - 0.08, z);
    wrapper.rotation.y = rotY;
    return wrapper;
  }

  public setGraphicsConfig(config: GraphicsConfig): void {
    this.config = config;
    this.lastChunkX = 99999;
  }

  public setNightAndWetness(nightFactor: number, wetness: number, skyColor: THREE.Color, sunDir: THREE.Vector3): void {
    this.buildingMat.emissiveIntensity = 0.08 + nightFactor * 1.15;
    this.lampGlowMat.emissiveIntensity = 0.25 + nightFactor * 2.2;
    this.roadMat.roughness = Math.max(0.16, 0.84 - wetness * 0.64);
    this.roadMat.metalness = 0.08 + wetness * 0.36;
    this.waterUniforms.uSkyColor.value.copy(skyColor);
    this.waterUniforms.uSunDir.value.copy(sunDir);
  }

  public rebuildLandmarks(): void {
    if (this.landmarkGroup) {
      this.worldRoot.remove(this.landmarkGroup);
      this.landmarkGroup = null;
    }
    this.trafficCars = [];
    this.buildGlobalLandmarks();
    // Force chunk reload so newly cached GLB trees/lamps/boulders & PBR maps hydrate immediately
    for (const chunk of this.chunks.values()) {
      this.worldRoot.remove(chunk.group);
      for (const d of chunk.disposables) d.dispose();
    }
    this.chunks.clear();
    this.instancedCache.clear();
    this.lastChunkX = 99999;
    this.lastChunkZ = 99999;
  }

  public update(playerX: number, playerZ: number, dt: number): number {
    this.waterUniforms.uTime.value += dt;

    // Animate ambient open-world traffic cars along main boulevards
    for (const tc of this.trafficCars) {
      tc.z += tc.dir * tc.speedMs * dt;
      if (tc.z > 540) tc.z = -540;
      if (tc.z < -540) tc.z = 540;
      tc.mesh.position.set(tc.laneX, sampleTerrainHeight(tc.laneX, tc.z) + 0.08, tc.z);
    }

    const cx = Math.floor(playerX / CHUNK_SIZE);
    const cz = Math.floor(playerZ / CHUNK_SIZE);
    if (cx === this.lastChunkX && cz === this.lastChunkZ) {
      return this.chunks.size;
    }
    this.lastChunkX = cx;
    this.lastChunkZ = cz;

    const radius = this.config.chunkRadius;
    const desired = new Set<string>();
    const maxIdx = Math.floor(WORLD_HALF_SIZE / CHUNK_SIZE);

    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const tx = cx + dx;
        const tz = cz + dz;
        if (Math.abs(tx) > maxIdx || Math.abs(tz) > maxIdx) continue;
        const key = `${tx},${tz}`;
        desired.add(key);
        if (!this.chunks.has(key)) {
          const chunk = this.createChunk(tx, tz);
          this.chunks.set(key, chunk);
          this.worldRoot.add(chunk.group);
        }
      }
    }

    for (const [key, chunk] of this.chunks.entries()) {
      if (!desired.has(key)) {
        this.worldRoot.remove(chunk.group);
        for (const d of chunk.disposables) d.dispose();
        this.chunks.delete(key);
      }
    }

    return this.chunks.size;
  }

  private buildGlobalLandmarks(): void {
    const landmarkGroup = new THREE.Group();
    this.landmarkGroup = landmarkGroup;

    // 1. Suspension Arch Bridges over the winding river on major arterials
    const bridgeSteel = new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.68, roughness: 0.32 });
    const bridgeDeckMat = this.roadMat;
    this.sharedMats.push(bridgeSteel);

    for (const bx of [-600, 0, 600, 1200]) {
      const bz = 820 + Math.sin(bx * 0.0028) * 160;
      const bridge = new THREE.Group();
      bridge.position.set(bx, 0.4, bz);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(20, 1.2, 82), bridgeDeckMat);
      deck.receiveShadow = true;
      bridge.add(deck);

      for (const sx of [-9.5, 9.5]) {
        for (const tz of [-24, 24]) {
          const tower = new THREE.Mesh(new THREE.BoxGeometry(1.4, 22, 1.8), bridgeSteel);
          tower.position.set(sx, 11, tz);
          tower.castShadow = true;
          bridge.add(tower);
        }
        const arch = new THREE.Mesh(new THREE.TorusGeometry(24, 0.55, 6, 18, Math.PI), bridgeSteel);
        arch.rotation.y = Math.PI / 2;
        arch.position.set(sx, 0.8, 0);
        bridge.add(arch);
      }
      landmarkGroup.add(bridge);
    }

    // 2. Airport Runway Stunt Ramps & Control Tower at Horizon Airfield (-160, 1520)
    for (const rx of [-320, -100, 110]) {
      const rampGeo = new THREE.BoxGeometry(14, 1.2, 26);
      const ramp = new THREE.Mesh(rampGeo, this.rampMat);
      ramp.position.set(rx, 1.6, 1520);
      ramp.rotation.x = -0.18;
      ramp.receiveShadow = true;
      landmarkGroup.add(ramp);
      this.sharedGeos.push(rampGeo);
    }
    const controlTower = new THREE.Group();
    controlTower.position.set(-160, 0, 1465);
    const towerStem = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 26, 8), this.poleMat);
    towerStem.position.y = 13;
    const towerCab = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 5.0, 5.2, 10), this.buildingMat);
    towerCab.position.y = 27;
    controlTower.add(towerStem, towerCab);
    landmarkGroup.add(controlTower);

    // 3. Mobeen International GP Circuit Start/Finish Gantry & Grandstands (320, 1180)
    const gantry = new THREE.Group();
    gantry.position.set(320, 0, 1180);
    for (const gx of [-12, 12]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 11, 1.5), this.poleMat);
      pillar.position.set(gx, 5.5, 0);
      gantry.add(pillar);
    }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(26, 3.6, 1.2), this.billboardMat);
    banner.position.set(0, 10.5, 0);
    gantry.add(banner);
    landmarkGroup.add(gantry);

    for (let step = 0; step < 5; step++) {
      const tier = new THREE.Mesh(
        new THREE.BoxGeometry(78, 1.8, 3.6),
        step % 2 === 0 ? this.curbMat : this.poleMat
      );
      tier.position.set(320, 1 + step * 1.8, 1142 - step * 3.4);
      landmarkGroup.add(tier);
    }

    // 4. REAL 3D Modern Petrol Stations & Auto Repair Garages along Major Highways
    const petrolLocations: Array<[number, number, number]> = [
      [34, -220, 0],
      [634, 180, Math.PI / 2],
      [-566, 220, -Math.PI / 2],
      [34, -955, Math.PI],
      [1180, -1100, 0],
      [-1060, -640, Math.PI / 2],
    ];
    for (const [px, pz, rot] of petrolLocations) {
      const py = sampleTerrainHeight(px, pz);
      const glbStation = this.cloneGroundedGLB('./assets/models/env/modern_gas_station.glb', 7.4, px, py, pz, rot);
      if (glbStation) landmarkGroup.add(glbStation);

      const glbGarage = this.cloneGroundedGLB('./assets/models/env/auto_repair_garage.glb', 6.2, px + 26, py, pz + 6, rot);
      if (glbGarage) landmarkGroup.add(glbGarage);
    }

    // 5. Mountain Highway Arched Concrete Tunnels (with real Poly Haven concrete PBR!)
    const concretePbr = this.assets.getPBRSet('concrete_floor_02');
    const tunnelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      map: concretePbr?.map ?? undefined,
      normalMap: concretePbr?.normalMap ?? undefined,
      roughnessMap: concretePbr?.roughnessMap ?? undefined,
      roughness: 0.88,
      side: THREE.DoubleSide,
    });
    this.sharedMats.push(tunnelMat);
    const tunnelCoords: Array<[number, number, number]> = [
      [-1200, -900, 0],
      [-600, -1200, Math.PI / 2],
      [1200, -920, 0],
    ];
    for (const [tx, tz, rotY] of tunnelCoords) {
      const ty = sampleTerrainHeight(tx, tz);
      const archGeo = new THREE.CylinderGeometry(11.5, 11.5, 64, 18, 1, true, 0, Math.PI);
      archGeo.rotateZ(Math.PI / 2);
      archGeo.rotateY(Math.PI / 2);
      const tunnel = new THREE.Mesh(archGeo, tunnelMat);
      tunnel.position.set(tx, ty + 0.2, tz);
      tunnel.rotation.y = rotY;
      landmarkGroup.add(tunnel);
      this.sharedGeos.push(archGeo);
    }

    // 6. WINDING KARAKORAM MOUNTAIN SWITCHBACK HIGHWAY + CLIFFSIDE GUARDRAILS + CHEVRON HAIRPIN SIGNS
    const guardMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.82, roughness: 0.28 });
    const chevronMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.35, roughness: 0.4 });
    this.sharedMats.push(guardMat, chevronMat);

    const swStep = 14;
    const swPts: Array<{ x: number; y: number; z: number; tx: number; tz: number }> = [];
    for (let z = -600; z >= -1740; z -= swStep) {
      const x = getMountainSwitchbackX(z);
      const xNext = getMountainSwitchbackX(z - swStep);
      const y = sampleTerrainHeight(x, z);
      const dx = xNext - x;
      const dz = -swStep;
      const len = Math.hypot(dx, dz);
      swPts.push({ x, y, z, tx: dx / len, tz: dz / len });
    }

    // Continuous asphalt road ribbon climbing the Karakoram Switchbacks
    const swVerts: number[] = [];
    const swUvs: number[] = [];
    const swIdx: number[] = [];
    const halfW = 8.4;
    for (let i = 0; i < swPts.length; i++) {
      const p = swPts[i];
      const nx = -p.tz;
      const nz = p.tx;
      const lx = p.x + nx * halfW;
      const lz = p.z + nz * halfW;
      const rx = p.x - nx * halfW;
      const rz = p.z - nz * halfW;
      const ly = sampleTerrainHeight(lx, lz);
      const ry = sampleTerrainHeight(rx, rz);
      const cy = Math.max(p.y, ly, ry) + 0.42;
      swVerts.push(lx, cy, lz, rx, cy, rz);
      swUvs.push(0, i * 0.45, 1, i * 0.45);
      if (i < swPts.length - 1) {
        const base = i * 2;
        swIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }
    const swGeo = new THREE.BufferGeometry();
    swGeo.setAttribute('position', new THREE.Float32BufferAttribute(swVerts, 3));
    swGeo.setAttribute('uv', new THREE.Float32BufferAttribute(swUvs, 2));
    swGeo.setIndex(swIdx);
    swGeo.computeVertexNormals();
    const swRibbon = new THREE.Mesh(swGeo, this.roadMat);
    swRibbon.receiveShadow = true;
    landmarkGroup.add(swRibbon);
    this.sharedGeos.push(swGeo);

    // Instanced Steel Cliffside Guardrails + Hairpin Chevron Signs flanking the mountain pass!
    const railGeo = new THREE.BoxGeometry(0.24, 0.72, swStep + 0.8);
    const chevronGeo = new THREE.BoxGeometry(0.14, 1.45, 0.95);
    this.sharedGeos.push(railGeo, chevronGeo);
    const railInst = new THREE.InstancedMesh(railGeo, guardMat, swPts.length * 2);
    const signTransforms: Array<{ x: number; y: number; z: number; yaw: number }> = [];
    const dummy = new THREE.Object3D();
    let railIdx = 0;
    for (let i = 0; i < swPts.length; i++) {
      const p = swPts[i];
      const nx = -p.tz;
      const nz = p.tx;
      const yaw = Math.atan2(p.tx, p.tz);
      for (const side of [-1, 1]) {
        const gx = p.x + nx * side * (halfW + 0.55);
        const gz = p.z + nz * side * (halfW + 0.55);
        const gy = p.y + 0.55;
        dummy.position.set(gx, gy, gz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        railInst.setMatrixAt(railIdx++, dummy.matrix);
      }
      if (i % 5 === 0) {
        const outerSide = p.tx >= 0 ? -1 : 1;
        signTransforms.push({
          x: p.x + nx * outerSide * (halfW + 1.5),
          y: p.y + 1.15,
          z: p.z + nz * outerSide * (halfW + 1.5),
          yaw,
        });
      }
    }
    railInst.instanceMatrix.needsUpdate = true;
    railInst.computeBoundingSphere();
    landmarkGroup.add(railInst);
    if (signTransforms.length > 0) {
      const signInst = new THREE.InstancedMesh(chevronGeo, chevronMat, signTransforms.length);
      signTransforms.forEach((s, idx) => {
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, s.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        signInst.setMatrixAt(idx, dummy.matrix);
      });
      signInst.instanceMatrix.needsUpdate = true;
      signInst.computeBoundingSphere();
      landmarkGroup.add(signInst);
    }

    // GPU-Instanced Pine trees hugging the Karakoram mountain pass cliffs (frustum-culled cleanly!)
    const spruceInst = this.getInstancedAsset('./assets/models/env/tree_spruce.glb', 12.5);
    if (spruceInst) {
      const treeTransforms: Array<{ x: number; y: number; z: number; s: number; yaw: number }> = [];
      for (let i = 0; i < swPts.length; i += 4) {
        const p = swPts[i];
        const nx = -p.tz;
        const nz = p.tx;
        for (const side of [-1, 1]) {
          const dist = halfW + 9 + ((i * 7) % 14);
          const tx = p.x + nx * side * dist;
          const tz = p.z + nz * side * dist;
          const ty = sampleTerrainHeight(tx, tz);
          treeTransforms.push({ x: tx, y: ty, z: tz, s: 0.85 + (i % 5) * 0.12, yaw: i * 0.9 });
        }
      }
      const inst = new THREE.InstancedMesh(spruceInst.geometry, spruceInst.material, treeTransforms.length);
      treeTransforms.forEach((t, idx) => {
        const sc = spruceInst.baseScale * t.s;
        dummy.position.set(t.x, t.y + spruceInst.yOffset * t.s, t.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      landmarkGroup.add(inst);
    }

    // 7. Rich Metropolis Boulevard Skyline (real licensed architectural GLBs, zero shadow-pass bottleneck)
    const boulevardSkyline: Array<[string, number, number, number, number]> = [
      ['./assets/models/env/glass_office_building.glb', 52, -32, 85, Math.PI / 2],
      ['./assets/models/env/art_deco_skyscraper.glb', 76, 36, 115, -Math.PI / 2],
      ['./assets/models/env/shophouse_row.glb', 15, 28, 62, -Math.PI / 2],
      ['./assets/models/env/modern_gas_station.glb', 7.8, -28, 128, Math.PI / 2],
      ['./assets/models/env/apartment_tower_block.glb', 46, -34, 175, Math.PI / 2],
      ['./assets/models/env/glass_office_building.glb', 60, 34, 185, -Math.PI / 2],
      ['./assets/models/env/art_deco_skyscraper.glb', 82, -36, 240, Math.PI / 2],
      ['./assets/models/env/apartment_tower_block.glb', 44, 34, 255, -Math.PI / 2],
      ['./assets/models/env/auto_repair_garage.glb', 7.2, 30, 310, -Math.PI / 2],
      ['./assets/models/env/kanal_modern_house.glb', 10, -34, 310, Math.PI / 2],
      ['./assets/models/env/traffic_light.glb', 6.4, 11.5, 160, Math.PI],
      ['./assets/models/env/traffic_light.glb', 6.4, -11.5, 0, 0],
    ];
    for (const [path, h, bx, bz, rot] of boulevardSkyline) {
      const by = sampleTerrainHeight(bx, bz);
      const obj = this.cloneGroundedGLB(path, h, bx, by, bz, rot, false);
      if (obj) landmarkGroup.add(obj);
    }

    // GPU-Instanced Palm Trees & Double-Arm Street Lamps lining Metropolis Boulevard (frustum-culled!)
    const palmInstAsset = this.getInstancedAsset('./assets/models/env/tree_palm.glb', 11.2);
    if (palmInstAsset) {
      const palms: Array<{ x: number; z: number; yaw: number }> = [];
      for (let z = -80; z <= 320; z += 72) {
        palms.push({ x: -13.8, z, yaw: z * 0.2 }, { x: 13.8, z: z + 24, yaw: z * 0.3 });
      }
      const pMesh = new THREE.InstancedMesh(palmInstAsset.geometry, palmInstAsset.material, palms.length);
      palms.forEach((pt, idx) => {
        dummy.position.set(pt.x, sampleTerrainHeight(pt.x, pt.z) + palmInstAsset.yOffset, pt.z);
        dummy.rotation.set(0, pt.yaw, 0);
        dummy.scale.setScalar(palmInstAsset.baseScale);
        dummy.updateMatrix();
        pMesh.setMatrixAt(idx, dummy.matrix);
      });
      pMesh.instanceMatrix.needsUpdate = true;
      pMesh.computeBoundingSphere();
      landmarkGroup.add(pMesh);
    }

    const lampInstAsset = this.getInstancedAsset('./assets/models/env/street_lamp.glb', 8.5);
    if (lampInstAsset) {
      const lamps: Array<{ x: number; z: number; yaw: number }> = [];
      for (let z = -60; z <= 300; z += 110) {
        lamps.push({ x: -11.2, z, yaw: Math.PI / 2 }, { x: 11.2, z, yaw: -Math.PI / 2 });
      }
      const lMesh = new THREE.InstancedMesh(lampInstAsset.geometry, lampInstAsset.material, lamps.length);
      lamps.forEach((lp, idx) => {
        dummy.position.set(lp.x, sampleTerrainHeight(lp.x, lp.z) + lampInstAsset.yOffset, lp.z);
        dummy.rotation.set(0, lp.yaw, 0);
        dummy.scale.setScalar(lampInstAsset.baseScale);
        dummy.updateMatrix();
        lMesh.setMatrixAt(idx, dummy.matrix);
      });
      lMesh.instanceMatrix.needsUpdate = true;
      lMesh.computeBoundingSphere();
      landmarkGroup.add(lMesh);
    }

    // Sidewalk curbs & overhead Mobeen Drive welcome gantry on main boulevard
    const welcomeGantry = new THREE.Group();
    welcomeGantry.position.set(0, 0, 155);
    for (const gx of [-11.5, 11.5]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.2, 10.5, 1.2), this.poleMat);
      col.position.set(gx, 5.25, 0);
      welcomeGantry.add(col);
    }
    const wBoard = new THREE.Mesh(new THREE.BoxGeometry(24, 3.2, 0.9), this.billboardMat);
    wBoard.position.set(0, 9.8, 0);
    welcomeGantry.add(wBoard);
    landmarkGroup.add(welcomeGantry);

    // 8. Ambient Moving Open-World Traffic Cars along Main Boulevard
    const trafficModels = [
      './assets/models/vehicles/sovereign_fastback_sedan.glb',
      './assets/models/vehicles/khyber_trail_suv.glb',
      './assets/models/vehicles/mobeen_hot_hatch.glb',
      './assets/models/vehicles/dominator_hellcat_muscle.glb',
    ];
    const trafficCount = this.config.tier === 'LOW' ? 3 : 6;
    for (let i = 0; i < trafficCount; i++) {
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneX = dir === 1 ? -4.2 : 4.2;
      const startZ = -280 + i * 115;
      const glb = this.cloneGroundedGLB(trafficModels[i % trafficModels.length], 1.55, laneX, 0, startZ, dir === 1 ? 0 : Math.PI);
      if (glb) {
        landmarkGroup.add(glb);
        this.trafficCars.push({
          mesh: glb,
          laneX,
          z: startZ,
          speedMs: 13 + (i % 3) * 4,
          dir,
        });
      }
    }

    this.worldRoot.add(landmarkGroup);
  }

  private getBiomePBRSet(zoneId: string): PBRMaterialMaps | null {
    if (zoneId === 'snow_summit') return this.assets.getPBRSet('snow_02');
    if (zoneId === 'desert_highway' || zoneId === 'coastal_road') return this.assets.getPBRSet('aerial_sand');
    if (zoneId === 'offroad_basin') return this.assets.getPBRSet('aerial_mud_1') ?? this.assets.getPBRSet('aerial_rocks_02');
    if (zoneId === 'mountain_pass') return this.assets.getPBRSet('aerial_rocks_02');
    if (zoneId === 'village') return this.assets.getPBRSet('brick_pavement') ?? this.assets.getPBRSet('aerial_grass_rock');
    if (zoneId === 'modern_city' || zoneId === 'downtown' || zoneId === 'commercial' || zoneId === 'industrial_port') {
      return this.assets.getPBRSet('concrete_floor_02') ?? this.assets.getPBRSet('asphalt_02');
    }
    return this.assets.getPBRSet('aerial_grass_rock');
  }

  private createChunk(cx: number, cz: number): LoadedChunk {
    const group = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];

    const worldX0 = cx * CHUNK_SIZE;
    const worldZ0 = cz * CHUNK_SIZE;
    const centerX = worldX0 + CHUNK_SIZE * 0.5;
    const centerZ = worldZ0 + CHUNK_SIZE * 0.5;
    const zone = getZoneAtPosition(centerX, centerZ);

    // 1. Displaced Multi-Biome Heightmap Terrain Mesh with Real Poly Haven PBR Diffuse + Normal + Roughness
    const segs = this.config.tier === 'LOW' ? 14 : 24;
    const terrainGeo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const lx = posAttr.getX(i);
      const lz = posAttr.getZ(i);
      const wx = centerX + lx;
      const wz = centerZ + lz;
      const y = sampleTerrainHeight(wx, wz);
      posAttr.setY(i, y);

      const road = getRoadFactor(wx, wz);
      if (road > 0.72) {
        tmpCol.setHex(0x3a3f4a);
      } else if (y < -0.5) {
        tmpCol.setHex(0xd4be94);
      } else if (y > 21) {
        tmpCol.setHex(0xf1f5f9);
      } else if (y > 12) {
        tmpCol.setHex(0x8b939e);
      } else {
        const lzZone = getZoneAtPosition(wx, wz);
        if (lzZone.id === 'desert_highway' || lzZone.id === 'offroad_basin') {
          tmpCol.setHex(lzZone.id === 'desert_highway' ? 0xe6c89e : 0xb88966);
        } else if (
          lzZone.id === 'modern_city' ||
          lzZone.id === 'downtown' ||
          lzZone.id === 'commercial' ||
          lzZone.id === 'industrial_port'
        ) {
          tmpCol.setHex(0x94a3b8);
        } else if (lzZone.id === 'coastal_road') {
          tmpCol.setHex(0xe8d9b5);
        } else {
          tmpCol.setHex(0xa8c698);
        }
      }

      const jitter = (hash2(wx * 0.13, wz * 0.13) - 0.5) * 0.05;
      colors[i * 3] = Math.max(0, Math.min(1, tmpCol.r + jitter));
      colors[i * 3 + 1] = Math.max(0, Math.min(1, tmpCol.g + jitter));
      colors[i * 3 + 2] = Math.max(0, Math.min(1, tmpCol.b + jitter));
    }

    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();
    disposables.push(terrainGeo);

    const biomePbr = this.getBiomePBRSet(zone.id);
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: biomePbr?.map ?? undefined,
      normalMap: biomePbr?.normalMap ?? undefined,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: biomePbr?.roughnessMap ?? undefined,
      roughness: 0.9,
      metalness: 0.04,
    });
    disposables.push(terrainMat);

    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.position.set(centerX, 0, centerZ);
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);

    // 2. Crisp Poly Haven PBR Asphalt Road Deck Strips along Major Arterials
    const majorCoords = [-1200, -600, 0, 600, 1200];
    for (const mc of majorCoords) {
      if (mc >= worldX0 - 10 && mc <= worldX0 + CHUNK_SIZE + 10) {
        const yAvg = sampleTerrainHeight(mc, centerZ) + 0.07;
        const stripGeo = new THREE.PlaneGeometry(17.5, CHUNK_SIZE);
        stripGeo.rotateX(-Math.PI / 2);
        const strip = new THREE.Mesh(stripGeo, this.roadMat);
        strip.position.set(mc, yAvg, centerZ);
        strip.receiveShadow = true;
        group.add(strip);
        disposables.push(stripGeo);
      }
      if (mc >= worldZ0 - 10 && mc <= worldZ0 + CHUNK_SIZE + 10) {
        const yAvg = sampleTerrainHeight(centerX, mc) + 0.08;
        const stripGeo = new THREE.PlaneGeometry(CHUNK_SIZE, 17.5);
        stripGeo.rotateX(-Math.PI / 2);
        const strip = new THREE.Mesh(stripGeo, this.roadMat);
        strip.position.set(centerX, yAvg, mc);
        strip.receiveShadow = true;
        group.add(strip);
        disposables.push(stripGeo);
      }
    }

    // 3. REAL 3D Architectural GLBs per Biome (Zero primitive boxes!)
    const isUrban =
      zone.id === 'modern_city' ||
      zone.id === 'downtown' ||
      zone.id === 'commercial' ||
      zone.id === 'industrial_port';
    const isSuburbs = zone.id === 'residential';
    const isVillage = zone.id === 'village' || zone.id === 'countryside';

    const dummy = new THREE.Object3D();
    const treeTransforms: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];
    const rockTransforms: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];
    const lampTransforms: Array<{ x: number; y: number; z: number; ry: number }> = [];
    const fenceTransforms: Array<{ x: number; y: number; z: number; ry: number }> = [];

    if (isUrban) {
      const urbanModels = [
        { path: './assets/models/env/glass_office_building.glb', hMin: 34, hMax: 58 },
        { path: './assets/models/env/apartment_tower_block.glb', hMin: 28, hMax: 48 },
        { path: './assets/models/env/art_deco_skyscraper.glb', hMin: 48, hMax: 84 },
        { path: './assets/models/env/shophouse_row.glb', hMin: 12, hMax: 16 },
        { path: './assets/models/env/auto_repair_garage.glb', hMin: 6.5, hMax: 8.5 },
      ];
      const slots = this.config.tier === 'LOW' ? 1 : this.config.tier === 'MEDIUM' ? 2 : 3;
      for (let i = 0; i < slots; i++) {
        const rx = worldX0 + 24 + hash2(cx * 31 + i, cz * 17) * (CHUNK_SIZE - 48);
        const rz = worldZ0 + 24 + hash2(cx * 19, cz * 29 + i) * (CHUNK_SIZE - 48);
        if (getRoadFactor(rx, rz) > 0.14) continue;
        if (Math.abs(rx) < 52 && rz > -90 && rz < 340) continue; // Avoid crowding Metropolis Boulevard skyline
        const y = sampleTerrainHeight(rx, rz);
        if (y < 0) continue;

        const pick = urbanModels[(Math.abs(cx * 7 + cz * 13 + i) % urbanModels.length)];
        const h = pick.hMin + hash2(rx, rz) * (pick.hMax - pick.hMin);
        const rotY = Math.floor(hash2(rz, rx) * 4) * (Math.PI / 2);
        const bld =
          this.cloneGroundedGLB(pick.path, h, rx, y, rz, rotY) ??
          this.cloneGroundedGLB('./assets/models/env/glass_office_building.glb', h, rx, y, rz, rotY);
        if (bld) group.add(bld);
      }

      // Real 3D Double-Arm Street Lamps lining urban corridors
      for (let step = 45; step < CHUNK_SIZE; step += 110) {
        const lx = worldX0 + step;
        const lz = worldZ0 + 14;
        if (getRoadFactor(lx, lz) < 0.72 && getRoadFactor(lx, lz + 12) > 0.55) {
          lampTransforms.push({ x: lx, y: sampleTerrainHeight(lx, lz), z: lz, ry: 0 });
        }
      }
    } else if (isSuburbs || isVillage) {
      const houseCount = this.config.tier === 'LOW' ? 1 : 2;
      for (let i = 0; i < houseCount; i++) {
        const hx = worldX0 + 26 + hash2(cx * 23 + i, cz * 13) * (CHUNK_SIZE - 52);
        const hz = worldZ0 + 26 + hash2(cx * 11, cz * 41 + i) * (CHUNK_SIZE - 52);
        if (getRoadFactor(hx, hz) > 0.16) continue;
        const hy = sampleTerrainHeight(hx, hz);
        if (hy < 0) continue;

        const rotY = Math.floor(hash2(hx, hz) * 4) * (Math.PI / 2);
        const housePath =
          isSuburbs || i % 2 === 0
            ? './assets/models/env/kanal_modern_house.glb'
            : './assets/models/env/heritage_villa.glb';
        const house =
          this.cloneGroundedGLB(housePath, 8.2 + hash2(i, hx) * 2.4, hx, hy, hz, rotY) ??
          this.cloneGroundedGLB('./assets/models/env/kanal_modern_house.glb', 8.5, hx, hy, hz, rotY);
        if (house) group.add(house);

        fenceTransforms.push({ x: hx + 9.5, y: hy, z: hz, ry: 0 });
      }
    }

    // 4. GPU-Instanced Realistic 3D Trees (balanced triangle budget for mobile 60 FPS)
    if (zone.id !== 'desert_highway' && zone.id !== 'airport_runway' && zone.id !== 'downtown') {
      const baseTrees =
        zone.id === 'pine_forest'
          ? 6
          : zone.id === 'mountain_pass' || zone.id === 'countryside'
            ? 5
            : zone.id === 'coastal_road'
              ? 4
              : 2;
      const count = Math.max(1, Math.round(baseTrees * this.config.vegetationScale));
      for (let i = 0; i < count; i++) {
        const tx = worldX0 + hash2(cx * 53 + i, cz * 71) * CHUNK_SIZE;
        const tz = worldZ0 + hash2(cx * 37, cz * 83 + i) * CHUNK_SIZE;
        if (getRoadFactor(tx, tz) > 0.10) continue;
        const ty = sampleTerrainHeight(tx, tz);
        if (ty < 0.2) continue;
        treeTransforms.push({
          x: tx,
          y: ty,
          z: tz,
          s: 0.85 + hash2(tx, tz) * 0.65,
          ry: hash2(tz, tx) * Math.PI * 2,
        });
      }
    }

    // 5. GPU-Instanced Poly Haven Photogrammetry Boulders
    const baseRocks =
      zone.id === 'offroad_basin' || zone.id === 'mountain_pass' || zone.id === 'desert_highway' ? 4 : 2;
    const rockCount = Math.round(baseRocks * this.config.vegetationScale);
    for (let i = 0; i < rockCount; i++) {
      const rx = worldX0 + hash2(cx * 61 + i, cz * 19) * CHUNK_SIZE;
      const rz = worldZ0 + hash2(cx * 29, cz * 97 + i) * CHUNK_SIZE;
      if (getRoadFactor(rx, rz) > 0.10) continue;
      const ry = sampleTerrainHeight(rx, rz);
      if (ry < -0.5) continue;
      rockTransforms.push({ x: rx, y: ry, z: rz, s: 0.65 + hash2(rx, rz) * 1.9, ry: hash2(rz, rx) * Math.PI });
    }

    // Emit GPU InstancedMesh batches using real CC0 3D models
    if (treeTransforms.length > 0) {
      const treePath =
        zone.id === 'coastal_road' || zone.id === 'modern_city' || zone.id === 'commercial'
          ? './assets/models/env/tree_palm.glb'
          : zone.id === 'countryside' || zone.id === 'village' || zone.id === 'residential'
            ? './assets/models/env/tree_oak.glb'
            : './assets/models/env/tree_spruce.glb';
      const treeAsset =
        this.getInstancedAsset(treePath, 10.5) ??
        this.getInstancedAsset('./assets/models/env/tree_spruce.glb', 10.5);
      if (treeAsset) {
        const inst = new THREE.InstancedMesh(treeAsset.geometry, treeAsset.material, treeTransforms.length);
        treeTransforms.forEach((t, idx) => {
          const s = treeAsset.baseScale * t.s;
          dummy.position.set(t.x, t.y + treeAsset.yOffset * t.s - 0.15, t.z);
          dummy.rotation.set(0, t.ry, 0);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);
        });
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        inst.castShadow = false;
        inst.receiveShadow = true;
        group.add(inst);
      }
    }

    if (rockTransforms.length > 0) {
      const boulderAsset = this.getInstancedAsset('./assets/models/nature/boulder_01/boulder_01_1k.gltf', 2.4);
      const rocks = new THREE.InstancedMesh(
        boulderAsset ? boulderAsset.geometry : this.rockFallbackGeo,
        boulderAsset ? boulderAsset.material : this.rockMat,
        rockTransforms.length
      );
      rockTransforms.forEach((r, idx) => {
        const s = (boulderAsset ? boulderAsset.baseScale : 1) * r.s;
        dummy.position.set(r.x, r.y + (boulderAsset ? boulderAsset.yOffset * r.s * 0.4 : r.s * 0.4), r.z);
        dummy.rotation.set(0, r.ry, 0);
        dummy.scale.set(s * 1.15, s * 0.85, s);
        dummy.updateMatrix();
        rocks.setMatrixAt(idx, dummy.matrix);
      });
      rocks.instanceMatrix.needsUpdate = true;
      rocks.computeBoundingSphere();
      rocks.receiveShadow = true;
      group.add(rocks);
    }

    if (lampTransforms.length > 0) {
      const lampAsset = this.getInstancedAsset('./assets/models/env/street_lamp.glb', 8.4);
      if (lampAsset) {
        const lamps = new THREE.InstancedMesh(lampAsset.geometry, lampAsset.material, lampTransforms.length);
        lampTransforms.forEach((l, idx) => {
          dummy.position.set(l.x, l.y + lampAsset.yOffset, l.z);
          dummy.rotation.set(0, l.ry, 0);
          dummy.scale.setScalar(lampAsset.baseScale);
          dummy.updateMatrix();
          lamps.setMatrixAt(idx, dummy.matrix);
        });
        lamps.instanceMatrix.needsUpdate = true;
        lamps.computeBoundingSphere();
        group.add(lamps);
      }
    }

    if (fenceTransforms.length > 0) {
      const fences = new THREE.InstancedMesh(this.fencePostGeo, this.trunkMat, fenceTransforms.length);
      fenceTransforms.forEach((f, idx) => {
        dummy.position.set(f.x, f.y + 0.65, f.z);
        dummy.rotation.set(0, f.ry, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        fences.setMatrixAt(idx, dummy.matrix);
      });
      group.add(fences);
    }

    return { key: `${cx},${cz}`, cx, cz, group, disposables };
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      this.worldRoot.remove(chunk.group);
      for (const d of chunk.disposables) d.dispose();
    }
    this.chunks.clear();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
