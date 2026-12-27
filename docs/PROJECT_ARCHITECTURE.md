# MOBEEN DRIVE: OPEN WORLD — Project Architecture

**Official Branding:** `CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS`

## 1. Engine Selection & Justification

Prior to implementation, the target Linux development environment (`Ubuntu 24.04 x86_64`, 4 vCPUs, 15 GiB RAM, 84 GiB free disk, headless VM without discrete GPU) was inspected:

| Engine / SDK | Availability in Environment | Decision |
|---|---|---|
| Unity Editor | Not installed | Unavailable |
| Unreal Engine 4/5 | Not installed | Unavailable |
| Godot 4 | Not installed | Unavailable |
| Node.js 22 + Three.js + cannon-es + Capacitor 7 + Android SDK (API 34/35/36) + OpenJDK 21 + Gradle 8.8 | Fully installed & operational | **Selected** |

### Selected Technology Stack
- **3D Rendering Engine:** `Three.js v0.174.0` (WebGL2, `ACESFilmicToneMapping`, `PMREMGenerator` HDRI IBL, `PCFSoftShadowMap`, `MeshPhysicalMaterial` clearcoat car paint, custom GLSL reflective water shader, `InstancedMesh` foliage/props).
- **Vehicle Physics Engine:** `cannon-es v0.20.0` (`RaycastVehicle` with 4 physical wheels, spring/damper suspension, 6-speed auto/manual transmission, surface & weather friction multipliers, handbrake drift physics, nitro thrust, collision impact damage).
- **3D Asset Pipeline:** `GLTFLoader` + local offline `DRACOLoader` (`public/libs/draco/gltf/`) + local offline `KTX2Loader` (`public/libs/basis/`) + `RGBELoader` HDRI environment map.
- **UI Framework:** React 19 + TypeScript 5.7 + Vite 6 (zero-overhead overlay separated from the 60 FPS imperative 3D/physics loop; telemetry pushed at ~15 Hz).
- **Networking Backend:** Custom Node.js HTTP REST + WebSocket (`ws v8.18.1`) authoritative server (`server/index.mjs`) supporting 2–6 concurrent human players per room, configurable AI opponents (0–18, up to 20 total vehicles), authentication, friends, cloud saves, and server-side economy validation.
- **Android Packaging:** Capacitor 7 (`@capacitor/android`, `@capacitor/share`, `@capacitor/haptics`, `@capacitor/status-bar`, `@capacitor/screen-orientation`, `@capacitor/app`) compiled via Gradle 8.8 + Android SDK 35 into a signed release APK (`com.mobeendigitalsolutions.mobeendrive`, Android 12–16 / API 31–35+).

> **Honest Engine Disclosure:** Because Unity, Unreal Engine, and Godot are not present in this VM environment, this build uses a Three.js + cannon-es WebGL2 hybrid engine wrapped in Capacitor Android WebView rather than a native C++/C# AAA engine. It delivers genuine 3D PBR rendering, real physics, offline bundled assets, and a signed Android APK, while acknowledging WebView GPU/memory ceilings compared to native Vulkan/C++ engines.

## 2. Modular System Map

```
src/
├── types/game.ts                 # Shared domain models across engine, UI, storage, and networking
├── data/
│   ├── vehicles.ts               # 16 distinct vehicles (3 starters + 13 unlockable) + 7-category tuning math
│   ├── biomes.ts                 # 16 open-world biomes (4000m x 4000m), heightmap, road/circuit/river masks
│   ├── missions.ts               # 120 distinct playable career missions across 12 categories & 6 tiers
│   └── drivers.ts                # 8 selectable male/female drivers + outfits & helmets
├── engine/
│   ├── AssetManager.ts           # Offline GLB/Draco/KTX2/HDRI loader with real progress callbacks & disposal
│   ├── ProceduralTextures.ts     # PBR canvas textures (asphalt, emissive facades, carbon weave, liveries, cobble)
│   ├── GraphicsProfile.ts        # Hardware detection & LOW/MEDIUM/HIGH/ULTRA adaptive settings
│   ├── VehicleBuilder.ts         # GLB vehicle loader (Ferrari 458, Delivery Truck) + sculpted multi-part PBR rigs
│   ├── VehiclePhysics.ts         # Real cannon-es RaycastVehicle controller + surface/weather/upgrade physics
│   ├── WorldStreaming.ts         # 250m x 250m spatial chunk streaming + InstancedMesh props + GLSL water
│   ├── WeatherSystem.ts          # 8 weather states + 4 times of day + GPU particles + dynamic lighting/fog
│   ├── CameraSystem.ts           # 6 camera modes (Chase, Close Chase, Cockpit, Hood, Cinematic, Free)
│   ├── AudioEngine.ts            # 7-profile Web Audio synthesizer + 4 independent volume sliders
│   ├── AIOpponentManager.ts      # Configurable 0–18 AI drivers with pathfinding, braking, overtaking & [AI] tags
│   ├── RaceMissionManager.ts     # Grid, countdown, anti-shortcut checkpoints, laps, drift/stunt/cargo rules & payouts
│   ├── IntroRenderer.ts          # 65s 3D cinematic intro with metallic shield emblem & supercar track scenes
│   └── GameEngine.ts             # Master loop uniting Intro, Live Showroom, Open World, Multiplayer & Controls
├── services/
│   ├── StorageService.ts         # Local persistence, wallet, anti-duplicate claim tokens, daily login streak
│   ├── MultiplayerClient.ts      # Real WebSocket + REST client (rooms, sync, auth, friends, cloud save)
│   └── NativeBridge.ts           # Capacitor native Android Share (WhatsApp/System), Haptics & Orientation
└── components/                   # Intro, Auth, MainLobby, Garage, WorldMap, Missions, Multiplayer, Store, Profile, Settings, HUD
server/
└── index.mjs                     # Real authoritative Node.js HTTP REST + WebSocket multiplayer/auth server
```
