# MOBEEN DRIVE: OPEN WORLD

**Official Branding:** `CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS`

A playable, realistic 3D open-world driving & racing game featuring genuine `cannon-es` 4-wheel suspension physics, a 16-biome chunk-streamed open world (16 km²), 16 distinct vehicles (including Draco-decoded GLB supercar & commercial rig plus sculpted multi-part PBR vehicles), 120 distinct playable career missions, a live 3D garage with full visual customization and 7-category performance tuning, dynamic weather/time, 6 camera modes, procedural racing audio, real 2–6 human online multiplayer (+ up to 18 configurable AI opponents), and an Android 12–16 Capacitor build.

---

## Core Features

- **Real-Time 3D Cinematic Intro & Metallic Shield Emblem:** 65-second 5-act racing intro with metallic 3D shield emblem, real asset-loading progress bar, `SKIP INTRO`, and Settings replay option.
- **16 Distinct Vehicles (3 Unlocked Starters + 13 Unlockable):** Hatchbacks, Sedans, Classic Sports, Modern Sports, Supercars (`ferrari.glb` 358k-triangle Draco GLB), Hypercars, Luxury GT, SUVs, Off-Road 4x4, Pickup Truck, Rally, Muscle, Electric Performance, and Commercial Delivery Van (`delivery_truck.glb`).
- **Genuine `cannon-es` Vehicle Physics:** 4-wheel `RaycastVehicle` suspension, 6-speed auto/manual transmission, FWD/RWD/AWD drivetrains, dynamic surface & weather traction (asphalt, cobble, dirt, sand, snow × 8 weather states), drifting, nitro boost, and collision damage.
- **16-Biome Open World & Spatial Streaming (`4,000m × 4,000m`):** Modern City & Downtown emissive skyscrapers, Suburbs, Commercial Strip, Karakoram Mountain Switchbacks, Snow Summit, Sirocco Desert Highway, Pine Forest, Countryside & Pitched-Roof Village Cottages, Coastal Highway & Animated GLSL Reflective Water, Grand Ringway, Off-Road Basin, Mobeen International GP Circuit, Industrial Docks, and Horizon Airfield Stunt Strip.
- **Interactive World Map:** Zoom, pan, search, 16 biome markers, route plotting, and Fast Travel.
- **120 Playable Career Missions:** 12 categories (Street Racing, Circuit, Mountain, Off-Road, Rally, Delivery, Time Trial, Speed Trap, Drift, Stunt, Checkpoint, Rival Boss Duels) across 6 progression tiers with 1–3 Star ratings and balanced Coins + XP rewards.
- **3D Garage, Visual Customization & 7-Category Performance Tuning:** Paint colors, Metallic/Matte/Chrome/Carbon finishes, Racing Liveries, 5 Rim styles, Spoilers, Widebody Kits, Window Tint, Headlights, Neon Underglow, interior inspection camera, 8 selectable Male/Female human drivers, and 7 physics-linked upgrades (Engine, Turbo, Transmission, Brakes, Suspension, Tires, Nitro).
- **Real Online Multiplayer (2–6 Humans + Configurable 0–18 AI = Up to 20 Vehicles):** Authoritative Node.js WebSocket + REST backend (`server/index.mjs`) with Private 6-char Room Codes, Public Matchmaking, Native Android/WhatsApp Invite Sharing, Host Controls, 20 Hz vehicle synchronization, Email Auth, Password Recovery, Guest-to-Account Linking, Friends, and Server-Side Economy Validation.
- **Adaptive Android 12–16 Optimization:** Automatic hardware detection across `LOW`, `MEDIUM`, `HIGH`, and `ULTRA` profiles tailored for budget 2–4 GB RAM Android phones (Infinix Smart 7/8/9, Tecno, Vivo, Oppo) up to desktop GPUs.

---

## Documentation Index

- [`docs/PROJECT_ARCHITECTURE.md`](docs/PROJECT_ARCHITECTURE.md) — Engine selection, honest WebGL2/Capacitor disclosure, and modular system map
- [`docs/ASSET_INVENTORY.md`](docs/ASSET_INVENTORY.md) — Complete external GLB/HDRI/texture licensing, sizes, polygon counts & verification
- [`docs/MULTIPLAYER_ARCHITECTURE.md`](docs/MULTIPLAYER_ARCHITECTURE.md) — Real WebSocket protocol, Auth/Friends API & native WhatsApp sharing
- [`docs/ANDROID_COMPATIBILITY.md`](docs/ANDROID_COMPATIBILITY.md) — Android 12–16 (API 31–35) & budget phone optimization profiles
- [`docs/BUILD_INSTRUCTIONS.md`](docs/BUILD_INSTRUCTIONS.md) — Local dev, server, tests, and signed Android APK build guide
- [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md) — Actual executed test logs, APK details & PASS/FAIL/NOT TESTED/BLOCKED status matrix
- [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) — Honest engineering limitations and blocked external credentials

---

## Quick Start

```bash
npm install
npm run sync:libs
# Terminal 1: Start authoritative multiplayer & auth server
npm run server
# Terminal 2: Start client
npm run dev
```

*CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS*
