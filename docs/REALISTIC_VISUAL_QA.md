# MOBEEN DRIVE: OPEN WORLD v1.2.0 — Realistic Visual & Gameplay QA Report

**Official Branding:** `CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS`  
**QA Date:** 2026-12-27  
**Test Harness:** `tests/realistic_visual_qa.py` (Headless Chromium WebGL 2 via ANGLE SwiftShader, `1280×720`)

---

## 1. Visual Inspection Summary

Every major scene — Main Lobby 3D Showroom, 28-Vehicle Garage, Open-World Free Drive (with live physics acceleration & steering), Cockpit Camera, and Game Library 4K HD Packs — was rendered live in WebGL and visually inspected pixel-by-pixel.

### Verified Visual Evidence Screenshots
| # | Screenshot | Scene Verified | Result |
|---|---|---|---|
| 1 | `docs/screenshots/v12_01_lobby_realistic_car.png` | Main Lobby 3D Showroom displaying starter **Mobeen Apex RS Hot Hatch** (`18,816 tris` CC0 PBR GLB) with metallic clearcoat paint, reflections, and dark multi-spoke alloys. Zero toy Kenney geometry. | **PASS** |
| 2 | `docs/screenshots/v12_02_garage_hellcat.png` | 28-Vehicle Garage rendering **Dominator Hellcat SRT V8** widebody muscle coupe with red brake calipers, realistic silhouette, and 8-category tuning UI. | **PASS** |
| 3 | `docs/screenshots/v12_02b_garage_mercedes_300sl.png` | 28-Vehicle Garage rendering **Mercedes-Benz 300 SL Gullwing** (`14.8 MB` CC BY 4.0) with transparent glass, visible red leather interior, chrome vents, and articulated wheels. | **PASS** |
| 4 | `docs/screenshots/v12_03_open_world_driving.png` | Live Open-World Driving in **Mobeen Metropolis** at **44–48 FPS** (even under software SwiftShader WebGL) on Poly Haven PBR asphalt/concrete, real Poly Haven cloudy HDRI sky reflecting on the car's rear windshield, surrounded by real 3D skyscrapers, apartment towers, garages, and suspension bridges. | **PASS** |
| 5 | `docs/screenshots/v12_04_cockpit_camera.png` | Live Cockpit Camera mode looking cleanly out over the hood onto the highway with working HUD telemetry (`13 KMH`, Gear `1`, N2O, touch controls). | **PASS** |
| 6 | `docs/screenshots/v12_05_library_hd_packs.png` | Game Library → Asset Packs showing `181.5 MiB` Core Offline Content + `496.2 MiB` 3 real Downloadable 4K HD Packs (`677.7 MiB` combined) + real device storage quota (`10,240 MiB` free). | **PASS** |

---

## 2. Visual & Performance Defects Caught & Fixed During QA

1. **Raw Photogrammetry Tree Size Overflow (Caught & Fixed):**
   - *Finding:* Poly Haven raw `pine_tree_01.bin` (`905 MB`) and `jacaranda_tree.bin` (`199 MB`) were un-decimated film-grade meshes unsuitable for real-time WebGL/Android.
   - *Fix:* Replaced with game-ready realistic CC0 GLB trees (`tree_spruce.glb`, `tree_palm.glb`, `tree_oak.glb`, `~3.4–4.0 MB` each, GPU-instanced).
2. **Meshopt GLB Decoding for BMW M4 Competition (Caught & Fixed):**
   - *Finding:* `bmw_m4_comp.glb` requires `EXT_meshopt_compression` and `KHR_mesh_quantization`.
   - *Fix:* Registered `MeshoptDecoder` from `three/examples/jsm/libs/meshopt_decoder.module.js` in `src/engine/AssetManager.ts`.
3. **Protruding Rectangular Headlight/Indicator Blocks (Caught Visually in v1.2 Pass 1 & Fixed):**
   - *Finding:* External rectangular light boxes protruded past curved bumpers in showroom shots (`v12_01`, `v12_02b`).
   - *Fix:* Replaced with flush additive LED glow planes hidden when off and native PBR lens materials, verified clean in Pass 2 screenshots.
4. **Open-World Software WebGL Frame Budget (Caught in Pass 1 & Fixed):**
   - *Finding:* Instancing 28× 19k-tri trees × 25 chunks caused a 30s frame stall in software WebGL.
   - *Fix:* Balanced per-chunk building/tree/boulder budgets and `MEDIUM` `chunkRadius = 1` (`750 m × 750 m` live window). Result: **44–48 FPS** live Open-World driving in software WebGL.
5. **Cockpit Camera Helmet Occlusion (Caught Visually in Pass 2 & Fixed):**
   - *Finding:* Driver helmet sphere sat directly in front of the cockpit camera eye anchor.
   - *Fix:* Adjusted `cockpitAnchor` forward and positioned seated driver back against headrest; verified clear view in `v12_04_cockpit_camera.png`.
6. **Flat Skybox Replaced with Real Poly Haven HDRI Sky (Improved in Pass 3):**
   - *Fix:* Bound Poly Haven `day_puresky_1k.hdr` / `sunset_puresky_1k.hdr` / `night_city_1k.hdr` / `storm_overcast_1k.hdr` directly to `worldScene.background` and `worldScene.environment`.

---

## 3. Runtime Telemetry Assertions

- **Unique 3D / PBR / HDRI / Audio Assets Loaded During QA Session:** `50` (`78` total requests)
- **Failed Asset / Missing Texture HTTP Responses:** **`0`**
- **Uncaught Console / Page Errors:** **`0`**
- **Unit Test Suite (`tests/game-core.test.ts`):** **7 / 7 PASS** (asserts all 28 realistic vehicle GLBs exist, valid `glTF` headers, `> 1 MB` each, zero Kenney paths, 120 missions, 6 championships, cannon-es physics, coin economy)
- **SQLite WAL + Auth + 2–6P Multiplayer Suite (`tests/multiplayer-integration.mjs`):** **8 / 8 PASS**
