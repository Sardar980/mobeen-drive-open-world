# MOBEEN DRIVE: OPEN WORLD v1.1.0 — Verified Asset Inventory & Delivery Strategy

**Official Branding:** `CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS`

Every single one of our **21 selectable vehicles** uses its own individual, verified, openly licensed `.glb` 3D model on disk (`public/assets/models/`), verified by `tests/game-core.test.ts` and runtime-loaded by `AssetManager.ts`. Zero primitive boxes or unlicensed assets are used, and zero vehicles are `BLOCKED`.

---

## 1. Individual 21-Vehicle GLB Model Inventory

| # | Vehicle ID | Display Name | Category | File Path | Source | License | File Size (B) | Status |
|---|---|---|---|---|---|---|---:|---|
| 1 | `mobeen-gt-hatch` | Mobeen Apex RS Hatchback | Hatchback | `assets/models/vehicles/hatchbackSports.glb` | Kenney Car Kit (`kidscancode/3d_car_sphere`) | CC0 1.0 | 151,168 | Integrated & Verified |
| 2 | `valkyrie-78-classic` | Valkyrie Sport Sedan GT | Modern Sports | `assets/models/vehicles/sedanSports.glb` | Kenney Car Kit | CC0 1.0 | 153,184 | Integrated & Verified |
| 3 | `khyber-trail-suv` | Khyber Trail 4x4 SUV | SUV | `assets/models/vehicles/suv.glb` | Kenney Car Kit | CC0 1.0 | 176,952 | Integrated & Verified |
| 4 | `sovereign-s5-sedan` | Sovereign S5 Executive | Sedan | `assets/models/vehicles/sedan.glb` | Kenney Car Kit | CC0 1.0 | 148,440 | Integrated & Verified |
| 5 | `metro-taxi-turbo` | Metropolis Express Taxi Turbo | Sedan | `assets/models/vehicles/taxi.glb` | Kenney Car Kit | CC0 1.0 | 124,484 | Integrated & Verified |
| 6 | `nomad-van-express` | Nomad Utility Touring Van | Utility | `assets/models/vehicles/van.glb` | Kenney Car Kit | CC0 1.0 | 148,960 | Integrated & Verified |
| 7 | `nomad-cargo-rig` | Cesium Classic Delivery Truck | Utility | `assets/models/delivery_truck.glb` | Khronos `CesiumMilkTruck` | Apache-2.0 | 369,980 | Integrated & Verified |
| 8 | `titan-raptor-pickup` | Titan Ridge V8 Pickup | Pickup Truck | `assets/models/vehicles/truck.glb` | Kenney Car Kit | CC0 1.0 | 149,920 | Integrated & Verified |
| 9 | `desert-flatbed-4x4` | Sirocco Flatbed Expedition | Off-Road 4x4 | `assets/models/vehicles/truckFlat.glb` | Kenney Car Kit | CC0 1.0 | 182,772 | Integrated & Verified |
| 10 | `cargo-express-box` | Horizon Freight Box Truck | Utility | `assets/models/vehicles/delivery.glb` | Kenney Car Kit | CC0 1.0 | 179,764 | Integrated & Verified |
| 11 | `cargo-flat-hauler` | Atlas Recovery Flatbed | Pickup Truck | `assets/models/vehicles/deliveryFlat.glb` | Kenney Car Kit | CC0 1.0 | 179,424 | Integrated & Verified |
| 12 | `atlas-defender-4x4` | Glacier Crawler 4x4 Tractor | Off-Road 4x4 | `assets/models/vehicles/tractor.glb` | Kenney Car Kit | CC0 1.0 | 130,412 | Integrated & Verified |
| 13 | `rapid-response-ems` | Vanguard Rapid-Response EMS | Utility | `assets/models/vehicles/ambulance.glb` | Kenney Car Kit | CC0 1.0 | 195,020 | Integrated & Verified |
| 14 | `titan-fire-engine` | Blaze Heavy Fire-Rescue Rig | Utility | `assets/models/vehicles/firetruck.glb` | Kenney Car Kit | CC0 1.0 | 194,816 | Integrated & Verified |
| 15 | `dominator-v8-muscle` | Interceptor V8 Pursuit Muscle | Muscle | `assets/models/vehicles/police.glb` | Kenney Car Kit | CC0 1.0 | 140,704 | Integrated & Verified |
| 16 | `monarch-w12-luxury` | Monarch Sovereign W12 Luxury SUV | Luxury | `assets/models/vehicles/suvLuxury.glb` | Kenney Car Kit | CC0 1.0 | 144,496 | Integrated & Verified |
| 17 | `heritage-gt-roadster` | Heritage Classic Roadster GT | Classic Sports | `assets/models/vehicles/classic_roadster.glb` | Khronos `ToyCar` (108,936 tris) | CC-BY-4.0 | 5,422,412 | Integrated & Verified |
| 18 | `alpine-wrc-rally` | Mobeen GP Open-Wheel Formula | Rally | `assets/models/vehicles/race.glb` | Kenney Car Kit | CC0 1.0 | 112,936 | Integrated & Verified |
| 19 | `volt-apex-ev` | Volt Apex Future Quad-EV | Electric Performance | `assets/models/vehicles/raceFuture.glb` | Kenney Car Kit | CC0 1.0 | 117,952 | Integrated & Verified |
| 20 | `ferrari-458-italia` | Scuderia 458 Italia GT | Supercar | `assets/models/ferrari.glb` | Three.js `ferrari.glb` (358,788 tris, Draco) | MIT | 1,681,572 | Integrated & Verified |
| 21 | `mobeen-zenith-hyper` | Mobeen Zenith Concept Hypercar | Hypercar | `assets/models/vehicles/car_concept.glb` | Khronos `CarConcept` (213,347 tris) | CC-BY-4.0 | 11,778,688 | Integrated & Verified |

---

## 2. World Landmarks, Driver Characters, HDRIs, PBR Textures & Licensed Audio

| Asset | Category | Source | License | Size |
|---|---|---|---|---:|
| `assets/models/world/virtual_city.glb` | 3D Architectural City Plaza Landmark (8,383 tris) | Khronos `VirtualCity` | Free / Khronos Sample | 3.09 MB |
| `assets/models/driver_male.glb` | Rigged Male Driver Character (11,376 tris) | Three.js `Soldier.glb` | MIT | 2.16 MB |
| `assets/models/driver_female.glb` | Rigged Female Driver Character (28,106 tris) | Three.js `Michelle.glb` | MIT | 3.28 MB |
| `assets/models/driver_helmet.glb` | PBR Racing Helmet Showcase | Khronos `DamagedHelmet` | CC-BY-NC / Khronos Sample | 3.77 MB |
| `assets/env/venice_sunset_1k.hdr` | Sunset Studio/Open-World HDRI | Poly Haven / Three.js | CC0 | 1.43 MB |
| `assets/env/pedestrian_overpass_1k.hdr` | Urban City Overpass HDRI | Poly Haven / Three.js | CC0 | 1.62 MB |
| `assets/env/quarry_01_1k.hdr` | Alpine Mountain & Quarry HDRI | Poly Haven / Three.js | CC0 | 1.56 MB |
| `assets/textures/{grass_albedo,brick_diffuse,brick_bump,waternormals,ferrari_ao}` | PBR Terrain, Masonry, Water & Contact AO Maps | Three.js Examples | MIT | 4.75 MB |
| `assets/audio/{music_racing_main,music_lobby_ambient,music_victory,ui_press,ui_release}.ogg` | Racing Music & UI SFX | Three.js Examples | CC / MIT | 6.73 MB |
| `libs/draco/*` & `libs/basis/*` | Local Offline Draco WASM & Basis Universal Transcoders | Three.js `v0.174.0` | MIT / Apache-2.0 | 2.55 MB |

**Total Genuine Uncompressed Bundled Game Assets (`public/assets` + `public/libs`):** **~50.5 MB**  
**Signed Android APK v1.1.0 Size:** **`48,107,667 bytes` (`45.88 MiB`)** (100% genuine assets; zero artificial padding).

---

## 3. Delivery Strategy Comparison: Full Offline Package vs Compact APK + Asset Packs

| Metric | Approach A: Full Offline Package (500–700 MB Target) | Approach B: Compact Core APK + Downloadable Packs (Implemented Core + DLC Ready) |
|---|---|---|
| **Initial APK Size** | 500–700 MB (exceeds Google Play 200 MB APK limit without Play Asset Delivery / OBB) | **45.88 MiB** signed APK containing all 21 GLB cars, 16 biomes, 120 missions, audio & decoders 100% offline |
| **Budget Android (2–4 GB RAM / 32 GB Storage)** | High install failure rate on Infinix Smart 7/8/9 & Tecno phones with low free storage | Installs rapidly & runs offline immediately; optional 520 MB 4K HD Pack downloadable on Wi-Fi |
| **Hosting Cost & Integrity** | Single giant binary | Core game works 100% offline; optional HD packs served via CDN (`LibraryScreen.tsx` tracks installed vs downloadable status) |
| **Recommendation** | Only via Google Play Asset Delivery (`AAB` + install-time/on-demand asset packs) | **Selected & Recommended:** Zero artificial padding; genuine 45.88 MiB offline core + modular DLC pack architecture ready for 4K environment expansion |
