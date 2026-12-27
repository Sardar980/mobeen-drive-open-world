import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createProceduralTextureSet, ProceduralTextureSet } from './ProceduralTextures';

export interface AssetLoadProgress {
  loaded: number;
  total: number;
  percent: number;
  stage: string;
}

export interface PBRMaterialMaps {
  map: THREE.Texture | null;
  normalMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
}

const PBR_BIOME_IDS = [
  'asphalt_02',
  'asphalt_pit_lane',
  'asphalt_snow',
  'aerial_grass_rock',
  'aerial_rocks_02',
  'aerial_sand',
  'aerial_mud_1',
  'brick_pavement',
  'concrete_floor_02',
  'snow_02',
] as const;

export type PBRBiomeTexId = (typeof PBR_BIOME_IDS)[number];

export class AssetManager {
  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader;
  private ktx2Loader: KTX2Loader;
  private rgbeLoader: RGBELoader;
  private textureLoader: THREE.TextureLoader;
  private pmrem: THREE.PMREMGenerator;
  private anisotropy: number;

  private gltfCache = new Map<string, GLTF>();
  private inFlight = new Map<string, Promise<GLTF | null>>();
  private textureCache = new Map<string, THREE.Texture>();
  public pbrSets = new Map<string, PBRMaterialMaps>();
  public envMap: THREE.Texture | null = null;
  public envMaps = new Map<string, THREE.Texture>();
  public proceduralTextures: ProceduralTextureSet;

  public runtimeLoadLog: Array<{ path: string; ok: boolean; note?: string }> = [];

  constructor(renderer: THREE.WebGLRenderer, anisotropy = 4) {
    this.anisotropy = Math.min(anisotropy, renderer.capabilities.getMaxAnisotropy());

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('./libs/draco/gltf/');
    this.dracoLoader.setDecoderConfig({ type: 'wasm' });

    this.ktx2Loader = new KTX2Loader();
    this.ktx2Loader.setTranscoderPath('./libs/basis/');
    this.ktx2Loader.detectSupport(renderer);

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
    this.gltfLoader.setKTX2Loader(this.ktx2Loader);
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);

    this.rgbeLoader = new RGBELoader();
    this.textureLoader = new THREE.TextureLoader();
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();

    this.proceduralTextures = createProceduralTextureSet(this.anisotropy);
  }

  /**
   * Real asynchronous preload of Poly Haven HDRIs, Poly Haven PBR biome textures,
   * 3 realistic starter GLB vehicles, flagship showcase GLBs, realistic 3D architectural
   * landmarks & trees, and driver character models. Secondary vehicles stream lazily on demand.
   */
  public async preloadCoreAssets(onProgress?: (p: AssetLoadProgress) => void): Promise<void> {
    await this.detectBundled4KAssets();
    const tasks: Array<{ label: string; run: () => Promise<void> }> = [
      {
        label: 'Compiling Poly Haven HDRI Sky & Studio Reflections',
        run: async () => {
          await Promise.all([
            this.loadEnvMap('sunset', './assets/env/sunset_puresky_1k.hdr'),
            this.loadEnvMap('day', './assets/env/day_puresky_1k.hdr'),
          ]);
          this.envMap = this.envMaps.get('sunset') ?? this.envMaps.get('day') ?? null;
          // Background-warm secondary atmospheric HDRIs
          void this.loadEnvMap('night', './assets/env/night_city_1k.hdr');
          void this.loadEnvMap('mountain', './assets/env/alpine_forest_1k.hdr');
          void this.loadEnvMap('storm', './assets/env/storm_overcast_1k.hdr');
        },
      },
      {
        label: 'Loading Poly Haven CC0 PBR Road, Terrain & Water Maps',
        run: async () => {
          const devMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
          const prefer4K = devMem >= 6 && (this.bundled4KIndex?.size ?? 0) > 0;
          await Promise.all([
            this.loadTexture('./assets/textures/waternormals.jpg', false, 6, 6),
            this.loadTexture('./assets/textures/ferrari_ao.png', false, 1, 1),
            this.loadPBRSet('asphalt_02', 4, 24, prefer4K),
            this.loadPBRSet('aerial_grass_rock', 8, 8, prefer4K),
            this.loadPBRSet('aerial_rocks_02', 6, 6, prefer4K),
            this.loadPBRSet('aerial_sand', 8, 8, prefer4K),
            this.loadPBRSet('snow_02', 8, 8, prefer4K),
          ]);
          // Background-warm secondary biome PBR sets
          void this.loadPBRSet('asphalt_pit_lane', 4, 24);
          void this.loadPBRSet('asphalt_snow', 4, 24);
          void this.loadPBRSet('aerial_mud_1', 6, 6);
          void this.loadPBRSet('brick_pavement', 6, 6);
          void this.loadPBRSet('concrete_floor_02', 6, 6);
        },
      },
      {
        label: 'Loading 3 Realistic Starter GLB Vehicles (Hot Hatch, Fastback, 4x4 SUV)',
        run: async () => {
          await Promise.all([
            this.loadGLB('./assets/models/vehicles/mobeen_hot_hatch.glb'),
            this.loadGLB('./assets/models/vehicles/sovereign_fastback_sedan.glb'),
            this.loadGLB('./assets/models/vehicles/khyber_trail_suv.glb'),
          ]);
        },
      },
      {
        label: 'Decoding Flagship Supercar & AI Fleet GLBs (Draco + Meshopt)',
        run: async () => {
          await Promise.all([
            this.loadGLB('./assets/models/ferrari.glb'),
            this.loadGLB('./assets/models/vehicles/dominator_hellcat_muscle.glb'),
            this.loadGLB('./assets/models/vehicles/huracan_v10_supercar.glb'),
            this.loadGLB('./assets/models/vehicles/alpine_wrc_rally.glb'),
          ]);
        },
      },
      {
        label: 'Loading Realistic 3D City Buildings, Petrol Stations, Trees & Drivers',
        run: async () => {
          await Promise.all([
            this.loadGLB('./assets/models/env/modern_gas_station.glb'),
            this.loadGLB('./assets/models/env/auto_repair_garage.glb'),
            this.loadGLB('./assets/models/env/glass_office_building.glb'),
            this.loadGLB('./assets/models/env/apartment_tower_block.glb'),
            this.loadGLB('./assets/models/env/kanal_modern_house.glb'),
            this.loadGLB('./assets/models/env/tree_spruce.glb'),
            this.loadGLB('./assets/models/env/tree_palm.glb'),
            this.loadGLB('./assets/models/env/street_lamp.glb'),
            this.loadGLB('./assets/models/driver_male.glb'),
            this.loadGLB('./assets/models/driver_female.glb'),
          ]);
          // Background-warm secondary landmark GLBs
          void this.loadGLB('./assets/models/env/art_deco_skyscraper.glb');
          void this.loadGLB('./assets/models/env/heritage_villa.glb');
          void this.loadGLB('./assets/models/env/shophouse_row.glb');
          void this.loadGLB('./assets/models/env/traffic_light.glb');
          void this.loadGLB('./assets/models/env/tree_oak.glb');
          void this.loadGLB('./assets/models/nature/boulder_01/boulder_01_1k.gltf');
        },
      },
    ];

    const total = tasks.length;
    for (let i = 0; i < total; i++) {
      onProgress?.({ loaded: i, total, percent: Math.round((i / total) * 100), stage: tasks[i].label });
      await tasks[i].run();
    }
    onProgress?.({ loaded: total, total, percent: 100, stage: 'AAA Realistic 56-Vehicle & Open-World Pipeline Ready' });
  }

  private bundled4KIndex: Set<string> | null = null;

  public async detectBundled4KAssets(): Promise<void> {
    if (this.bundled4KIndex !== null) return;
    this.bundled4KIndex = new Set<string>();
    try {
      const resp = await fetch('./assets/hd-packs/bundled-index.json');
      if (resp.ok) {
        const idx = (await resp.json()) as { packs?: Record<string, Array<{ localPath: string }>> };
        for (const entries of Object.values(idx.packs ?? {})) {
          for (const e of entries) this.bundled4KIndex.add(e.localPath);
        }
      }
    } catch {
      // Optional 4K local pack bundle only present in full offline APK
    }
  }

  public async loadPBRSet(id: string, repX = 6, repY = 6, prefer4K = false): Promise<PBRMaterialMaps> {
    const cacheKey = prefer4K ? `${id}:4k` : id;
    if (this.pbrSets.has(cacheKey)) return this.pbrSets.get(cacheKey)!;

    const hdBase = `./assets/hd-packs/pack-4k-biome-pbr/${id}`;
    const has4K =
      prefer4K &&
      this.bundled4KIndex?.has(`${hdBase}_diff_4k.jpg`) &&
      this.bundled4KIndex?.has(`${hdBase}_nor_gl_4k.jpg`) &&
      this.bundled4KIndex?.has(`${hdBase}_rough_4k.jpg`);

    const base = `./assets/textures/pbr/${id}`;
    const [map, normalMap, roughnessMap] = await Promise.all([
      this.loadTexture(has4K ? `${hdBase}_diff_4k.jpg` : `${base}/diff.jpg`, true, repX, repY),
      this.loadTexture(has4K ? `${hdBase}_nor_gl_4k.jpg` : `${base}/nor.jpg`, false, repX, repY),
      this.loadTexture(has4K ? `${hdBase}_rough_4k.jpg` : `${base}/rough.jpg`, false, repX, repY),
    ]);
    const set: PBRMaterialMaps = { map, normalMap, roughnessMap };
    this.pbrSets.set(cacheKey, set);
    if (!this.pbrSets.has(id)) this.pbrSets.set(id, set);
    return set;
  }

  public getPBRSet(id: string): PBRMaterialMaps | null {
    return this.pbrSets.get(`${id}:4k`) ?? this.pbrSets.get(id) ?? null;
  }

  public async loadEnvMap(key: string, path: string): Promise<THREE.Texture | null> {
    if (this.envMaps.has(key)) return this.envMaps.get(key)!;
    try {
      const hdr = await this.rgbeLoader.loadAsync(path);
      const rt = this.pmrem.fromEquirectangular(hdr);
      this.envMaps.set(key, rt.texture);
      hdr.dispose();
      this.runtimeLoadLog.push({ path, ok: true });
      return rt.texture;
    } catch (err) {
      this.runtimeLoadLog.push({ path, ok: false, note: String(err) });
      return null;
    }
  }

  public async loadGLB(path: string): Promise<GLTF | null> {
    if (this.gltfCache.has(path)) return this.gltfCache.get(path)!;
    if (this.inFlight.has(path)) return this.inFlight.get(path)!;
    const promise = this.gltfLoader
      .loadAsync(path)
      .then((gltf) => {
        this.gltfCache.set(path, gltf);
        this.inFlight.delete(path);
        this.runtimeLoadLog.push({ path, ok: true });
        return gltf;
      })
      .catch((err) => {
        this.inFlight.delete(path);
        this.runtimeLoadLog.push({ path, ok: false, note: String(err) });
        return null;
      });
    this.inFlight.set(path, promise);
    return promise;
  }

  public getCachedGLB(path: string): GLTF | null {
    return this.gltfCache.get(path) ?? null;
  }

  public async loadTexture(path: string, srgb = true, repX = 1, repY = 1): Promise<THREE.Texture | null> {
    if (this.textureCache.has(path)) return this.textureCache.get(path)!;
    try {
      const tex = await this.textureLoader.loadAsync(path);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repX, repY);
      tex.anisotropy = this.anisotropy;
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      this.textureCache.set(path, tex);
      this.runtimeLoadLog.push({ path, ok: true });
      return tex;
    } catch (err) {
      this.runtimeLoadLog.push({ path, ok: false, note: String(err) });
      return null;
    }
  }

  public getTexture(path: string): THREE.Texture | null {
    return this.textureCache.get(path) ?? null;
  }

  public dispose(): void {
    this.proceduralTextures.dispose();
    this.textureCache.forEach((t) => t.dispose());
    this.textureCache.clear();
    this.pbrSets.clear();
    this.envMaps.forEach((e) => e.dispose());
    this.envMaps.clear();
    this.pmrem.dispose();
    this.dracoLoader.dispose();
    this.ktx2Loader.dispose();
  }
}
