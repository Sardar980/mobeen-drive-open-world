import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { createProceduralTextureSet, ProceduralTextureSet } from './ProceduralTextures';

export interface AssetLoadProgress {
  loaded: number;
  total: number;
  percent: number;
  stage: string;
}

export class AssetManager {
  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader;
  private ktx2Loader: KTX2Loader;
  private rgbeLoader: RGBELoader;
  private textureLoader: THREE.TextureLoader;
  private pmrem: THREE.PMREMGenerator;

  private gltfCache = new Map<string, GLTF>();
  private inFlight = new Map<string, Promise<GLTF | null>>();
  private textureCache = new Map<string, THREE.Texture>();
  public envMap: THREE.Texture | null = null;
  public envMaps = new Map<string, THREE.Texture>();
  public proceduralTextures: ProceduralTextureSet;

  public runtimeLoadLog: Array<{ path: string; ok: boolean; note?: string }> = [];

  constructor(renderer: THREE.WebGLRenderer, anisotropy = 4) {
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('./libs/draco/gltf/');
    this.dracoLoader.setDecoderConfig({ type: 'wasm' });

    this.ktx2Loader = new KTX2Loader();
    this.ktx2Loader.setTranscoderPath('./libs/basis/');
    this.ktx2Loader.detectSupport(renderer);

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
    this.gltfLoader.setKTX2Loader(this.ktx2Loader);

    this.rgbeLoader = new RGBELoader();
    this.textureLoader = new THREE.TextureLoader();
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();

    this.proceduralTextures = createProceduralTextureSet(anisotropy);
  }

  /**
   * Real asynchronous preload of HDRIs, PBR textures, starter GLBs, flagship Ferrari GLB,
   * city architectural GLB, and driver models. Heavy secondary GLBs load lazily on demand
   * with full caching to keep startup fast on 2–4 GB Android phones.
   */
  public async preloadCoreAssets(onProgress?: (p: AssetLoadProgress) => void): Promise<void> {
    const tasks: Array<{ label: string; run: () => Promise<void> }> = [
      {
        label: 'Compiling HDRI Reflections (Sunset / City / Alpine)',
        run: async () => {
          await this.loadEnvMap('sunset', './assets/env/venice_sunset_1k.hdr');
          this.envMap = this.envMaps.get('sunset') ?? null;
          void this.loadEnvMap('city', './assets/env/pedestrian_overpass_1k.hdr');
          void this.loadEnvMap('mountain', './assets/env/quarry_01_1k.hdr');
        },
      },
      {
        label: 'Loading PBR Terrain, Brick & Water Normal Maps',
        run: async () => {
          await Promise.all([
            this.loadTexture('./assets/textures/waternormals.jpg', false, 6, 6),
            this.loadTexture('./assets/textures/grass_albedo.jpg', true, 16, 16),
            this.loadTexture('./assets/textures/brick_diffuse.jpg', true, 2, 2),
            this.loadTexture('./assets/textures/brick_bump.jpg', false, 2, 2),
            this.loadTexture('./assets/textures/ferrari_ao.png', false, 1, 1),
          ]);
        },
      },
      {
        label: 'Loading 3 Starter GLB Vehicles (Hatchback, Sport Sedan, SUV)',
        run: async () => {
          await Promise.all([
            this.loadGLB('./assets/models/vehicles/hatchbackSports.glb'),
            this.loadGLB('./assets/models/vehicles/sedanSports.glb'),
            this.loadGLB('./assets/models/vehicles/suv.glb'),
          ]);
        },
      },
      {
        label: 'Decoding Flagship Supercar & Utility GLBs (Draco WASM)',
        run: async () => {
          await Promise.all([
            this.loadGLB('./assets/models/ferrari.glb'),
            this.loadGLB('./assets/models/delivery_truck.glb'),
            this.loadGLB('./assets/models/vehicles/police.glb'),
            this.loadGLB('./assets/models/vehicles/race.glb'),
          ]);
        },
      },
      {
        label: 'Loading City Landmark & Driver Character GLBs',
        run: async () => {
          await Promise.all([
            this.loadGLB('./assets/models/world/virtual_city.glb'),
            this.loadGLB('./assets/models/driver_male.glb'),
            this.loadGLB('./assets/models/driver_female.glb'),
          ]);
        },
      },
    ];

    const total = tasks.length;
    for (let i = 0; i < total; i++) {
      onProgress?.({ loaded: i, total, percent: Math.round((i / total) * 100), stage: tasks[i].label });
      await tasks[i].run();
    }
    onProgress?.({ loaded: total, total, percent: 100, stage: 'Engine & 21-Vehicle GLB Pipeline Ready' });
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
    this.envMaps.forEach((e) => e.dispose());
    this.envMaps.clear();
    this.pmrem.dispose();
    this.dracoLoader.dispose();
    this.ktx2Loader.dispose();
  }
}
