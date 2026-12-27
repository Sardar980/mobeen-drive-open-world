# MOBEEN DRIVE: OPEN WORLD — Android 12–16 Compatibility & Optimization

**Official Branding:** `CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS`

## 1. Android SDK & Packaging Specification

- **Package ID:** `com.mobeendigitalsolutions.mobeendrive`
- **App Name:** `Mobeen Drive: Open World`
- **Version:** `1.0.0` (`versionCode: 1`)
- **Minimum SDK:** `31` (Android 12)
- **Compile & Target SDK:** `35` (Android 15 — forward-compatible on Android 16 / API 36)
- **Wrapper & Native Plugins:** Capacitor 7 (`@capacitor/android`, `@capacitor/app`, `@capacitor/haptics`, `@capacitor/screen-orientation`, `@capacitor/share`, `@capacitor/status-bar`)
- **Manifest Optimizations:** `android:hardwareAccelerated="true"`, `android:largeHeap="true"`, `android:screenOrientation="sensorLandscape"`.

## 2. Adaptive Graphics Profiles & Budget Device Strategy

Hardware capabilities (`navigator.deviceMemory`, `hardwareConcurrency`, WebGL `MAX_TEXTURE_SIZE`, GPU renderer string) are inspected automatically at launch (`src/engine/GraphicsProfile.ts`):

| Profile | Target Devices | DPR Cap | Shadows | Chunk Radius | Max AI | Weather Particles | Draw Distance |
|---|---|---:|---|---:|---:|---:|---:|
| **LOW** | Infinix Smart 7/8/9, Tecno Spark/Pop, Vivo Y-series, Oppo A-series (2–3 GB RAM, Mali-G52 / PowerVR / Adreno 5xx-61x) | 1.0x | Off | 1 (3×3 chunks) | 6 | 240 | 460 m |
| **MEDIUM** | Mid-range 4–6 GB RAM Android 12–16 devices | 1.35x | 1024px | 2 (5×5 chunks) | 10 | 650 | 720 m |
| **HIGH** | Flagship Android (8+ GB RAM) & Desktop GPUs | 1.75x | 2048px | 2 (5×5 chunks) | 14 | 1,300 | 1,050 m |
| **ULTRA** | High-end Desktop / Flagship GPUs only (disabled automatically on low-RAM / budget GPUs) | 2.0x | 2048px | 3 (7×7 chunks) | 18 | 2,200 | 1,400 m |

## 3. Memory, Draw-Call & Thermal Optimization

1. **Chunk-Based World Streaming (`WorldStreaming.ts`):** Only loads `3×3` to `7×7` chunks (250m × 250m) around the player vehicle and disposes distant terrain geometries/materials immediately to prevent memory leaks on 2–3 GB RAM phones.
2. **GPU Instancing (`THREE.InstancedMesh`):** Pine trees, boulders, street lamps, and village fences are batched per chunk into instanced draw calls rather than individual meshes.
3. **Adaptive AI Limits:** Automatically caps AI opponents to `6` on LOW profile (even if a lobby requests 18) and switches heavy remote GLB cars to lean procedural meshes on LOW profile.
4. **Offline Bundled Decoders:** Draco WASM and Basis Universal transcoders are bundled inside `android/app/src/main/assets/public/libs/`, eliminating runtime CDN fetches.

## 4. Honest Device Compatibility Note

- Physical on-device installation and live frame-rate benchmarking on physical Infinix Smart 7/8/9, Tecno, Vivo, and Oppo handsets could not be executed inside this headless Linux VM because no physical Android USB device or hardware-accelerated Android emulator is attached (`NOT TESTED` on physical phones; Gradle APK build and cryptographic signing are verified `PASS`).
- On 2 GB RAM devices running Android 12 Go Edition, WebGL2 memory pressure with the 358k-triangle `ferrari.glb` can be higher than with procedural cars; players on 2 GB devices should use `LOW` graphics profile.
