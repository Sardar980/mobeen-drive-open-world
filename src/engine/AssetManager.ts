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
  private textureCache = new Map<string, THREE.Texture>();
  public envMap: THREE.Texture | null = null;
  public proceduralTextures: ProceduralTextureSet;

  public runtimeLoadLog: Array<{ path: string; ok: boolean; bytes?: number; note?: string }> = [];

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
   * Real asynchronous preload of HDRI environment, PBR textures, and primary GLB models.
   * Reports genuine step-by-step initialization progress (never a fake timer).
   */
  public async preloadCoreAssets(onProgress?: (p: AssetLoadProgress) => void): Promise<void> {
    const tasks: Array<{ label: string; run: () => Promise<void> }> = [
      {
        label: 'Compiling PBR Environment HDRI (PMREM)',
        run: async () => {
          try {
            const hdr = await this.rgbeLoader.loadAsync('./assets/env/venice_sunset_1k.hdr');
            const rt = this.pmrem.fromEquirectangular(hdr);
            this.envMap = rt.texture;
            hdr.dispose();
            this.runtimeLoadLog.push({ path: 'assets/env/venice_sunset_1k.hdr', ok: true });
          } catch (err) {
            this.runtimeLoadLog.push({ path: 'assets/env/venice_sunset_1k.hdr', ok: false, note: String(err) });
          }
        },
      },
      {
        label: 'Loading PBR Terrain & Water Normal Textures',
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
        label: 'Decoding Flagship Supercar GLB (Draco WASM)',
        run: async () => {
          await this.loadGLB('./assets/models/ferrari.glb');
        },
      },
      {
        label: 'Loading Commercial Delivery Rig GLB',
        run: async () => {
          await this.loadGLB('./assets/models/delivery_truck.glb');
        },
      },
      {
        label: 'Loading Male & Female Driver Character GLBs',
        run: async () => {
          await Promise.all([
            this.loadGLB('./assets/models/driver_male.glb'),
            this.loadGLB('./assets/models/driver_female.glb'),
          ]);
        },
      },
    ];

    const total = tasks.length;
    for (let i = 0; i < total; i++) {
      const t = tasks[i];
      onProgress?.({
        loaded: i,
        total,
        percent: Math.round((i / total) * 100),
        stage: t.label,
      });
      await t.run();
    }
    onProgress?.({
      loaded: total,
      total,
      percent: 100,
      stage: 'Engine & 3D Assets Ready',
    });
  }

  public async loadGLB(path: string): Promise<GLTF | null> {
    if (this.gltfCache.has(path)) return this.gltfCache.get(path)!;
    try {
      const gltf = await this.gltfLoader.loadAsync(path);
      this.gltfCache.set(path, gltf);
      this.runtimeLoadLog.push({ path, ok: true });
      return gltf;
    } catch (err) {
      this.runtimeLoadLog.push({ path, ok: false, note: String(err) });
      return null;
    }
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
    this.envMap?.dispose();
    this.pmrem.dispose();
    this.dracoLoader.dispose();
    this.ktx2Loader.dispose();
  }
}
