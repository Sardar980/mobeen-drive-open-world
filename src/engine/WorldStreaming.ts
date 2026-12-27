import * as THREE from 'three';
import {
  CHUNK_SIZE,
  getRoadFactor,
  getZoneAtPosition,
  sampleTerrainHeight,
  WORLD_HALF_SIZE,
} from '../data/biomes';
import { AssetManager } from './AssetManager';
import { GraphicsConfig } from './GraphicsProfile';

interface LoadedChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

// Deterministic pseudo-random per chunk/object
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
    float spec = pow(max(dot(normal, halfVec), 0.0), 96.0) * 1.35;
    vec3 baseCol = mix(uDeepColor, uSkyColor, clamp(fresnel * 0.78 + 0.15, 0.0, 1.0));
    baseCol += vec3(0.95, 0.98, 1.0) * spec;
    baseCol += vec3(0.10, 0.18, 0.22) * smoothstep(0.14, 0.28, vWave);
    gl_FragColor = vec4(baseCol, 0.90);
  }
`;

export class WorldStreamingManager {
  public worldRoot = new THREE.Group();
  private chunks = new Map<string, LoadedChunk>();
  private lastChunkX = 99999;
  private lastChunkZ = 99999;

  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];

  // Shared instanced geometries & materials
  private pineTrunkGeo: THREE.CylinderGeometry;
  private pineFoliage1Geo: THREE.ConeGeometry;
  private pineFoliage2Geo: THREE.ConeGeometry;
  private rockGeo: THREE.DodecahedronGeometry;
  private lampPoleGeo: THREE.CylinderGeometry;
  private lampHeadGeo: THREE.BoxGeometry;
  private fencePostGeo: THREE.BoxGeometry;

  private trunkMat: THREE.MeshStandardMaterial;
  private pineMat: THREE.MeshStandardMaterial;
  private snowPineMat: THREE.MeshStandardMaterial;
  private rockMat: THREE.MeshStandardMaterial;
  private poleMat: THREE.MeshStandardMaterial;
  private lampGlowMat: THREE.MeshStandardMaterial;
  private buildingMat: THREE.MeshStandardMaterial;
  private villageWallMat: THREE.MeshStandardMaterial;
  private villageRoofMat: THREE.MeshStandardMaterial;
  private roadMat: THREE.MeshStandardMaterial;
  private curbMat: THREE.MeshStandardMaterial;
  private billboardMat: THREE.MeshStandardMaterial;
  private rampMat: THREE.MeshStandardMaterial;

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

  constructor(assets: AssetManager, config: GraphicsConfig) {
    this.assets = assets;
    this.config = config;

    // Shared geometries for InstancedMesh props
    this.pineTrunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 3.6, 6);
    this.pineFoliage1Geo = new THREE.ConeGeometry(2.6, 5.2, 7);
    this.pineFoliage2Geo = new THREE.ConeGeometry(1.9, 4.4, 7);
    this.rockGeo = new THREE.DodecahedronGeometry(1.6, 1);
    this.lampPoleGeo = new THREE.CylinderGeometry(0.11, 0.16, 7.2, 6);
    this.lampHeadGeo = new THREE.BoxGeometry(1.1, 0.18, 0.42);
    this.fencePostGeo = new THREE.BoxGeometry(0.18, 1.3, 3.2);

    this.sharedGeos.push(
      this.pineTrunkGeo,
      this.pineFoliage1Geo,
      this.pineFoliage2Geo,
      this.rockGeo,
      this.lampPoleGeo,
      this.lampHeadGeo,
      this.fencePostGeo
    );

    const pt = assets.proceduralTextures;
    const brickDiff = assets.getTexture('./assets/textures/brick_diffuse.jpg');
    const brickBump = assets.getTexture('./assets/textures/brick_bump.jpg');
    const waterNorm = assets.getTexture('./assets/textures/waternormals.jpg');

    this.trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.92 });
    this.pineMat = new THREE.MeshStandardMaterial({ color: 0x1e4620, roughness: 0.85 });
    this.snowPineMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78 });
    this.rockMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.9, flatShading: true });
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
      emissiveIntensity: 0.12,
      metalness: 0.48,
      roughness: 0.28,
    });
    this.villageWallMat = new THREE.MeshStandardMaterial({
      color: 0xe7dfd5,
      map: brickDiff ?? undefined,
      bumpMap: brickBump ?? undefined,
      bumpScale: 0.12,
      roughness: 0.85,
    });
    this.villageRoofMat = new THREE.MeshStandardMaterial({
      map: pt.roofTileMap,
      roughness: 0.78,
    });
    this.roadMat = new THREE.MeshStandardMaterial({
      map: pt.asphaltMap,
      roughnessMap: pt.asphaltRoughness,
      roughness: 0.82,
      metalness: 0.08,
    });
    this.curbMat = new THREE.MeshStandardMaterial({ map: pt.curbMap, roughness: 0.75 });
    this.billboardMat = new THREE.MeshStandardMaterial({
      map: pt.billboardMap,
      emissiveMap: pt.billboardMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    this.rampMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.4, roughness: 0.45 });

    this.sharedMats.push(
      this.trunkMat,
      this.pineMat,
      this.snowPineMat,
      this.rockMat,
      this.poleMat,
      this.lampGlowMat,
      this.buildingMat,
      this.villageWallMat,
      this.villageRoofMat,
      this.roadMat,
      this.curbMat,
      this.billboardMat,
      this.rampMat
    );

    // Reflective animated ocean + river water surface plane at Y = -1.1m
    this.waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4) },
      uSkyColor: { value: new THREE.Color(0x60a5fa) },
      uDeepColor: { value: new THREE.Color(0x0c3452) },
      uNormalMap: { value: waterNorm },
    };
    const waterGeo = new THREE.PlaneGeometry(4600, 4600, 64, 64);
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

    // Persistent Landmark Structures (Airport Stunt Ramps, GP Grandstands, Suspension Bridges)
    this.buildGlobalLandmarks();
  }

  public setGraphicsConfig(config: GraphicsConfig): void {
    this.config = config;
    this.lastChunkX = 99999; // Trigger re-stream radius update
  }

  public setNightAndWetness(nightFactor: number, wetness: number, skyColor: THREE.Color, sunDir: THREE.Vector3): void {
    this.buildingMat.emissiveIntensity = 0.08 + nightFactor * 1.15;
    this.lampGlowMat.emissiveIntensity = 0.25 + nightFactor * 2.2;
    this.roadMat.roughness = Math.max(0.18, 0.84 - wetness * 0.62);
    this.roadMat.metalness = 0.08 + wetness * 0.35;
    this.waterUniforms.uSkyColor.value.copy(skyColor);
    this.waterUniforms.uSunDir.value.copy(sunDir);
  }

  public update(playerX: number, playerZ: number, dt: number): number {
    this.waterUniforms.uTime.value += dt;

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

    // Unload & dispose distant chunks to keep RAM footprint lean on budget Android phones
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

    // 1. Suspension Arch Bridges over the winding river on major arterials (x = 0, 600, 1200)
    const bridgeSteel = new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.65, roughness: 0.35 });
    const bridgeDeckMat = new THREE.MeshStandardMaterial({ map: this.assets.proceduralTextures.asphaltMap, roughness: 0.78 });
    this.sharedMats.push(bridgeSteel, bridgeDeckMat);

    for (const bx of [-600, 0, 600, 1200]) {
      const bz = 820 + Math.sin(bx * 0.0028) * 160;
      const bridge = new THREE.Group();
      bridge.position.set(bx, 0.4, bz);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(20, 1.2, 82), bridgeDeckMat);
      deck.receiveShadow = true;
      bridge.add(deck);

      // Twin suspension towers & cables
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

    // Tiered Grandstand overlooking GP start straight
    for (let step = 0; step < 5; step++) {
      const tier = new THREE.Mesh(
        new THREE.BoxGeometry(78, 1.8, 3.6),
        step % 2 === 0 ? this.curbMat : this.poleMat
      );
      tier.position.set(320, 1 + step * 1.8, 1142 - step * 3.4);
      landmarkGroup.add(tier);
    }

    // 4. Illuminated Petrol Stations along Major Highways (Mobeen Energy Fuel Canopy + Shop + Pumps)
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.65, roughness: 0.3 });
    const brandTrimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.9 });
    const pumpMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.3 });
    this.sharedMats.push(canopyMat, brandTrimMat, pumpMat);

    const petrolLocations: Array<[number, number]> = [
      [34, -220],
      [634, 180],
      [-566, 220],
      [34, -955],
    ];
    for (const [px, pz] of petrolLocations) {
      const py = sampleTerrainHeight(px, pz);
      const station = new THREE.Group();
      station.position.set(px, py, pz);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(22, 1.1, 14), canopyMat);
      roof.position.y = 6.2;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.35, 14.4), brandTrimMat);
      trim.position.y = 6.6;
      const shop = new THREE.Mesh(new THREE.BoxGeometry(12, 4.4, 7), this.buildingMat);
      shop.position.set(14, 2.2, 0);
      station.add(roof, trim, shop);
      for (const cx of [-8, 8]) {
        for (const cz of [-4, 4]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 6, 8), this.poleMat);
          col.position.set(cx, 3, cz);
          station.add(col);
        }
      }
      for (const fx of [-4, 0, 4]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.7, 0.6), pumpMat);
        pump.position.set(fx, 0.85, 0);
        station.add(pump);
      }
      landmarkGroup.add(station);
    }

    // 5. Mountain Highway Arched Concrete Tunnels along Karakoram Pass & Express Ringway
    const tunnelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88, side: THREE.DoubleSide });
    this.sharedMats.push(tunnelMat);
    const tunnelCoords: Array<[number, number, number]> = [
      [-1200, -900, 0],
      [-600, -1200, Math.PI / 2],
      [1200, -920, 0],
    ];
    for (const [tx, tz, rotY] of tunnelCoords) {
      const ty = sampleTerrainHeight(tx, tz);
      const archGeo = new THREE.CylinderGeometry(11.5, 11.5, 64, 16, 1, true, 0, Math.PI);
      archGeo.rotateZ(Math.PI / 2);
      archGeo.rotateY(Math.PI / 2);
      const tunnel = new THREE.Mesh(archGeo, tunnelMat);
      tunnel.position.set(tx, ty + 0.2, tz);
      tunnel.rotation.y = rotY;
      landmarkGroup.add(tunnel);
      this.sharedGeos.push(archGeo);
    }

    // 6. Real Licensed VirtualCity GLB Architectural Plaza Landmark in Mobeen Metropolis
    const vCity = this.assets.getCachedGLB('./assets/models/world/virtual_city.glb');
    if (vCity) {
      const plaza = vCity.scene.clone(true);
      plaza.scale.setScalar(0.55);
      plaza.position.set(110, sampleTerrainHeight(110, -110) + 0.1, -110);
      landmarkGroup.add(plaza);
    }

    this.worldRoot.add(landmarkGroup);
  }

  private createChunk(cx: number, cz: number): LoadedChunk {
    const group = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];

    const worldX0 = cx * CHUNK_SIZE;
    const worldZ0 = cz * CHUNK_SIZE;
    const centerX = worldX0 + CHUNK_SIZE * 0.5;
    const centerZ = worldZ0 + CHUNK_SIZE * 0.5;
    const zone = getZoneAtPosition(centerX, centerZ);

    // 1. Displaced Multi-Biome Heightmap Terrain Mesh with Vertex Color Splatting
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
        tmpCol.setHex(0x272a30); // Dark paved asphalt
      } else if (y < -0.5) {
        tmpCol.setHex(0xb89c72); // Underwater / riverbank sand
      } else if (y > 21) {
        tmpCol.setHex(0xeaf1f8); // High alpine snow
      } else if (y > 12) {
        tmpCol.setHex(0x69707a); // Exposed alpine granite rock
      } else {
        const lzZone = getZoneAtPosition(wx, wz);
        if (lzZone.id === 'desert_highway' || lzZone.id === 'offroad_basin') {
          tmpCol.setHex(lzZone.id === 'desert_highway' ? 0xc89a64 : 0x9c623d);
        } else if (lzZone.id === 'modern_city' || lzZone.id === 'downtown' || lzZone.id === 'commercial' || lzZone.id === 'industrial_port') {
          tmpCol.setHex(0x47505d); // Urban concrete sidewalks
        } else if (lzZone.id === 'coastal_road') {
          tmpCol.setHex(0xd6be8a); // Coastal sand & boulevard
        } else {
          tmpCol.setHex(0x3f6e33); // Lush grass countryside / forest
        }
      }

      // Subtle micro-variation
      const jitter = (hash2(wx * 0.13, wz * 0.13) - 0.5) * 0.06;
      colors[i * 3] = Math.max(0, Math.min(1, tmpCol.r + jitter));
      colors[i * 3 + 1] = Math.max(0, Math.min(1, tmpCol.g + jitter));
      colors[i * 3 + 2] = Math.max(0, Math.min(1, tmpCol.b + jitter));
    }

    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();
    disposables.push(terrainGeo);

    const grassTex = this.assets.getTexture('./assets/textures/grass_albedo.jpg');
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: grassTex ?? undefined,
      roughness: 0.90,
      metalness: 0.04,
    });
    disposables.push(terrainMat);

    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.position.set(centerX, 0, centerZ);
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);

    // 2. Crisp Asphalt Road Deck Overlay Strips along Major Arterials & City Grid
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

    // 3. Biome-Specific Detailed Architecture & Instanced Props
    const isUrban =
      zone.id === 'modern_city' ||
      zone.id === 'downtown' ||
      zone.id === 'commercial' ||
      zone.id === 'residential' ||
      zone.id === 'industrial_port';
    const isVillage = zone.id === 'village' || zone.id === 'countryside';
    const isSnow = zone.id === 'snow_summit';

    const dummy = new THREE.Object3D();
    const treeTransforms: Array<{ x: number; y: number; z: number; s: number }> = [];
    const rockTransforms: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];
    const lampTransforms: Array<{ x: number; y: number; z: number; ry: number }> = [];
    const fenceTransforms: Array<{ x: number; y: number; z: number; ry: number }> = [];

    if (isUrban) {
      // Multi-story stepped towers with podiums, setbacks, rooftop spires & billboards
      const slots = this.config.tier === 'LOW' ? 5 : 9;
      for (let i = 0; i < slots; i++) {
        const rx = worldX0 + 22 + hash2(cx * 31 + i, cz * 17) * (CHUNK_SIZE - 44);
        const rz = worldZ0 + 22 + hash2(cx * 19, cz * 29 + i) * (CHUNK_SIZE - 44);
        if (getRoadFactor(rx, rz) > 0.12) continue;
        const y = sampleTerrainHeight(rx, rz);
        if (y < 0) continue;

        const w = 16 + hash2(i, cx) * 14;
        const d = 16 + hash2(cz, i) * 14;
        const isTower = zone.id === 'downtown' || zone.id === 'modern_city';
        const h = isTower ? 28 + hash2(rx, rz) * 68 : zone.id === 'residential' ? 10 + hash2(rx, rz) * 12 : 14 + hash2(rx, rz) * 24;

        // Podium base
        const podiumGeo = new THREE.BoxGeometry(w * 1.12, 5.2, d * 1.12);
        const podium = new THREE.Mesh(podiumGeo, this.poleMat);
        podium.position.set(rx, y + 2.6, rz);
        podium.castShadow = this.config.shadowsEnabled;
        podium.receiveShadow = true;
        group.add(podium);
        disposables.push(podiumGeo);

        // Main glass & steel shaft with emissive windows
        const shaftGeo = new THREE.BoxGeometry(w, h, d);
        const shaft = new THREE.Mesh(shaftGeo, this.buildingMat);
        shaft.position.set(rx, y + 5.2 + h * 0.5, rz);
        shaft.castShadow = this.config.shadowsEnabled;
        shaft.receiveShadow = true;
        group.add(shaft);
        disposables.push(shaftGeo);

        // Architectural setback crown & spire on high-rises
        if (h > 36) {
          const crownGeo = new THREE.BoxGeometry(w * 0.65, h * 0.22, d * 0.65);
          const crown = new THREE.Mesh(crownGeo, this.buildingMat);
          crown.position.set(rx, y + 5.2 + h + h * 0.11, rz);
          group.add(crown);
          disposables.push(crownGeo);

          const spireGeo = new THREE.CylinderGeometry(0.18, 0.55, 11, 6);
          const spire = new THREE.Mesh(spireGeo, this.poleMat);
          spire.position.set(rx, y + 5.2 + h * 1.22 + 5.5, rz);
          group.add(spire);
          disposables.push(spireGeo);
        }

        // Occasional Mobeen Drive billboard
        if (i === 0 && (zone.id === 'commercial' || zone.id === 'modern_city')) {
          const bbGeo = new THREE.BoxGeometry(12, 6, 0.6);
          const bb = new THREE.Mesh(bbGeo, this.billboardMat);
          bb.position.set(rx, y + 11, rz + d * 0.56);
          group.add(bb);
          disposables.push(bbGeo);
        }
      }

      // Streetlights lining major urban corridors
      for (let step = 20; step < CHUNK_SIZE; step += 42) {
        const lx = worldX0 + step;
        const lz = worldZ0 + 14;
        if (getRoadFactor(lx, lz) < 0.75 && getRoadFactor(lx, lz + 12) > 0.6) {
          lampTransforms.push({ x: lx, y: sampleTerrainHeight(lx, lz), z: lz, ry: 0 });
        }
      }
    } else if (isVillage) {
      // Proper pitched-roof cottages with brick walls, gable roofs, chimneys & wooden fences
      const houseCount = this.config.tier === 'LOW' ? 4 : 7;
      for (let i = 0; i < houseCount; i++) {
        const hx = worldX0 + 26 + hash2(cx * 23 + i, cz * 13) * (CHUNK_SIZE - 52);
        const hz = worldZ0 + 26 + hash2(cx * 11, cz * 41 + i) * (CHUNK_SIZE - 52);
        if (getRoadFactor(hx, hz) > 0.15) continue;
        const hy = sampleTerrainHeight(hx, hz);
        if (hy < 0) continue;

        const cottage = new THREE.Group();
        cottage.position.set(hx, hy, hz);
        cottage.rotation.y = hash2(hx, hz) * Math.PI * 2;

        const cw = 9 + hash2(i, hx) * 4;
        const cd = 7.5 + hash2(hz, i) * 3;
        const ch = 4.4;

        const wallsGeo = new THREE.BoxGeometry(cw, ch, cd);
        const walls = new THREE.Mesh(wallsGeo, this.villageWallMat);
        walls.position.y = ch * 0.5;
        walls.castShadow = this.config.shadowsEnabled;
        walls.receiveShadow = true;
        cottage.add(walls);

        // Pitched prism roof (4-sided pyramid/cone rotated)
        const roofGeo = new THREE.ConeGeometry(Math.max(cw, cd) * 0.78, 3.6, 4);
        roofGeo.rotateY(Math.PI / 4);
        const roof = new THREE.Mesh(roofGeo, this.villageRoofMat);
        roof.position.y = ch + 1.8;
        roof.castShadow = this.config.shadowsEnabled;
        cottage.add(roof);

        // Brick chimney
        const chimGeo = new THREE.BoxGeometry(0.9, 2.8, 0.9);
        const chim = new THREE.Mesh(chimGeo, this.villageWallMat);
        chim.position.set(cw * 0.22, ch + 2.2, cd * 0.15);
        cottage.add(chim);

        // Warm lit cottage window
        const winGeo = new THREE.PlaneGeometry(1.8, 1.4);
        const win = new THREE.Mesh(winGeo, this.lampGlowMat);
        win.position.set(0, 2.3, cd * 0.5 + 0.04);
        cottage.add(win);

        group.add(cottage);
        disposables.push(wallsGeo, roofGeo, chimGeo, winGeo);

        fenceTransforms.push({ x: hx + cw * 0.72, y: hy, z: hz, ry: 0 });
        fenceTransforms.push({ x: hx - cw * 0.72, y: hy, z: hz, ry: 0 });
      }
    }

    // Instanced Trees (Forest, Mountains, Countryside, Suburbs, Snow)
    if (zone.id !== 'desert_highway' && zone.id !== 'airport_runway' && zone.id !== 'downtown') {
      const baseTrees =
        zone.id === 'pine_forest'
          ? 42
          : zone.id === 'mountain_pass' || zone.id === 'countryside'
            ? 26
            : zone.id === 'snow_summit'
              ? 18
              : 10;
      const count = Math.round(baseTrees * this.config.vegetationScale);
      for (let i = 0; i < count; i++) {
        const tx = worldX0 + hash2(cx * 53 + i, cz * 71) * CHUNK_SIZE;
        const tz = worldZ0 + hash2(cx * 37, cz * 83 + i) * CHUNK_SIZE;
        if (getRoadFactor(tx, tz) > 0.08) continue;
        const ty = sampleTerrainHeight(tx, tz);
        if (ty < 0.2) continue;
        treeTransforms.push({ x: tx, y: ty, z: tz, s: 0.75 + hash2(tx, tz) * 0.75 });
      }
    }

    // Instanced Rocks / Boulders (Mountains, Desert, Off-Road, Coast)
    const baseRocks =
      zone.id === 'offroad_basin' || zone.id === 'mountain_pass' || zone.id === 'desert_highway' ? 20 : 6;
    const rockCount = Math.round(baseRocks * this.config.vegetationScale);
    for (let i = 0; i < rockCount; i++) {
      const rx = worldX0 + hash2(cx * 61 + i, cz * 19) * CHUNK_SIZE;
      const rz = worldZ0 + hash2(cx * 29, cz * 97 + i) * CHUNK_SIZE;
      if (getRoadFactor(rx, rz) > 0.08) continue;
      const ry = sampleTerrainHeight(rx, rz);
      if (ry < -0.5) continue;
      rockTransforms.push({ x: rx, y: ry, z: rz, s: 0.6 + hash2(rx, rz) * 2.1, ry: hash2(rz, rx) * Math.PI });
    }

    // Build InstancedMesh batches (minimal draw calls!)
    if (treeTransforms.length > 0) {
      const trunks = new THREE.InstancedMesh(this.pineTrunkGeo, this.trunkMat, treeTransforms.length);
      const foliageMat = isSnow ? this.snowPineMat : this.pineMat;
      const cone1 = new THREE.InstancedMesh(this.pineFoliage1Geo, foliageMat, treeTransforms.length);
      const cone2 = new THREE.InstancedMesh(this.pineFoliage2Geo, foliageMat, treeTransforms.length);

      treeTransforms.forEach((t, idx) => {
        dummy.rotation.set(0, (idx * 1.7) % Math.PI, 0);
        dummy.scale.setScalar(t.s);
        dummy.position.set(t.x, t.y + 1.8 * t.s, t.z);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 4.8 * t.s, t.z);
        dummy.updateMatrix();
        cone1.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 7.6 * t.s, t.z);
        dummy.updateMatrix();
        cone2.setMatrixAt(idx, dummy.matrix);
      });
      cone1.castShadow = this.config.shadowsEnabled;
      group.add(trunks, cone1, cone2);
    }

    if (rockTransforms.length > 0) {
      const rocks = new THREE.InstancedMesh(this.rockGeo, this.rockMat, rockTransforms.length);
      rockTransforms.forEach((r, idx) => {
        dummy.position.set(r.x, r.y + r.s * 0.55, r.z);
        dummy.rotation.set(r.ry * 0.4, r.ry, 0);
        dummy.scale.set(r.s * 1.2, r.s * 0.75, r.s);
        dummy.updateMatrix();
        rocks.setMatrixAt(idx, dummy.matrix);
      });
      group.add(rocks);
    }

    if (lampTransforms.length > 0) {
      const poles = new THREE.InstancedMesh(this.lampPoleGeo, this.poleMat, lampTransforms.length);
      const heads = new THREE.InstancedMesh(this.lampHeadGeo, this.lampGlowMat, lampTransforms.length);
      lampTransforms.forEach((l, idx) => {
        dummy.rotation.set(0, l.ry, 0);
        dummy.scale.setScalar(1);
        dummy.position.set(l.x, l.y + 3.6, l.z);
        dummy.updateMatrix();
        poles.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(l.x, l.y + 7.1, l.z + 0.5);
        dummy.updateMatrix();
        heads.setMatrixAt(idx, dummy.matrix);
      });
      group.add(poles, heads);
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
