# MOBEEN DRIVE: OPEN WORLD v1.3.0 — VISUAL & GAMEPLAY QA REPORT

**Project:** MOBEEN DRIVE: OPEN WORLD (`v1.3.0`)  
**Branding:** `CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS`  
**QA Evidence:** 21 automated Playwright screenshots visually inspected pixel-by-pixel across desktop (`1280×720`) and Android landscape (`854×393`, `800×360`), plus live production verification on `https://mobeen-drive-open-world.vercel.app`.

---

## 1. Visual Verification Matrix (All Screenshots Inspected)

| # | Screenshot File | Scenario Verified | Result | Key Observations |
| :-: | :--- | :--- | :---: | :--- |
| 1 | `docs/screenshots/v13_01_intro_emblem.png` | Cinematic Intro + 3D Metallic Emblem + Real Loading Bar | **PASS** | Original metallic shield emblem centered cleanly, `CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS`, real preload status `AAA Realistic 56-Vehicle & Open-World Pipeline Ready (5/5)`, prominent `SKIP INTRO` button. |
| 2 | `docs/screenshots/v13_02_lobby_showroom_1280x720.png` | Main Lobby & 3D Dealership Showroom (`1280×720`) | **PASS** | Zero overlaps across topbar, left nav, center 360° bar, and right vehicle card. Enclosed dealership hall with reflective tiled floor, `MOBEEN DRIVE` feature wall, LED pillars, and illuminated titanium turntable. |
| 3 | `docs/screenshots/v13_02b_lobby_android_854x393.png` | Android Landscape Lobby (`854×393`) | **PASS** | Zero overlaps (`overlaps: []`), all buttons readable & touch-friendly, coins + XP/level + settings + logout cleanly aligned. |
| 4 | `docs/screenshots/v13_02c_lobby_android_800x360.png` | Ultra-Compact Android Landscape Lobby (`800×360`) | **PASS** | Zero overlaps (`overlaps: []`), all 9 left-sidebar cards (`PLAY RACE`, `OPEN WORLD`, `MISSIONS`, `CHAMPIONSHIPS`, `MULTIPLAYER`, `GARAGE (56)`, `STORE`, `WORLD MAP`, `LIBRARY`) and `LVL 1 • 0/500 XP` fit 100% unclipped. |
| 5 | `docs/screenshots/v13_03_garage_56_cars_ferrari.png` | 56-Car Garage Browser (`Ferrari 458 Italia GT`, #49/56) | **PASS** | Real 3D Ferrari GLB renders on turntable, large `<`/`>` arrows, 14 category filter pills, `ALL CARS (56)` tab, `UNLOCK FOR 185,000 COINS`. |
| 6 | `docs/screenshots/v13_03b_garage_f1_racer.png` | 56-Car Garage (`Mobeen F1 Grand Prix Car`, #56/56) | **PASS** | New CC0 GLB streams cleanly on demand and renders with glossy metallic PBR reflections (`450,000 COINS`). |
| 7 | `docs/screenshots/v13_04_vehicle_customization.png` | Live 3D Vehicle Customization | **PASS** | Real-time 3D GT Wing, forged carbon-fiber widebody fender arches, carbon rear diffuser with fins, and cyan neon underglow visibly mounted on chassis. |
| 8 | `docs/screenshots/v13_05_store_3d_preview.png` | Dealership Store Live 3D Preview + Insufficient Coins | **PASS** | Clicking `Huracan Evo V10 Supercar` loads its actual 3D GLB on the turntable; clicking `BUY FOR 158,000 COINS` displays accurate insufficient-coins validation notice. |
| 9 | `docs/screenshots/v13_05b_store_coin_unlock_history.png` | Coin-Based Vehicle Unlock & Purchase History | **PASS** | Purchasing `Volt Compact EV-RS` (`-8,500 C`) deducts coins (`12,000 -> 3,500`), decrements locked dealership count (`53 -> 52`), logs transaction in `PURCHASE HISTORY (1)`, and equips the unlocked blue EV in Showroom & Open World. |
| 10 | `docs/screenshots/v13_06_driving_forward_city.png` | Live Forward Driving (`+Z`) down Mobeen Metropolis | **PASS** | Pressing `GAS` accelerates strictly forward (`+Z`) in Gear 1 with all 4 wheels grounded; customized car drives down boulevard past glass skyscrapers, petrol station, palm trees, street lamps, and oncoming traffic. |
| 11 | `docs/screenshots/v13_07_hud_steering_wheel_mode.png` | Steering Mode A: On-Screen Steering Wheel | **PASS** | Interactive touch steering wheel (`MD` hub + red top marker) visible bottom-left with zero HUD overlap; HDRI cloud sky intact. |
| 12 | `docs/screenshots/v13_07b_hud_tilt_gyro_mode.png` | Steering Mode B: Tilt / Gyroscope + Calibration | **PASS** | `GYRO TILT ACTIVE` + `CALIBRATE CENTER` panel active bottom-left with zero overlap and full WebGL rendering intact. |
| 13 | `docs/screenshots/v13_08_cockpit_straight_hands_gauges.png` | True 3D Cockpit Interior (Straight Driving) | **PASS** | Both 3D driver arms & gloved hands firmly grip the 3D sport steering wheel; live RPM tachometer needle, Gear `1`, Nitro bar, and angled `MOBEEN DRIVE NAV` GPS display are 100% readable; clear windshield onto Metropolis Boulevard; zero ground/roof/dashboard/seat clipping. |
| 14 | `docs/screenshots/v13_08b_cockpit_steering_turn.png` | Cockpit Steering Rotation & IK Hand Sync | **PASS** | Steering left visibly rotates the 3D steering wheel ~90° counter-clockwise while both 2-bone IK arms and gloved hands dynamically follow the wheel rim. |
| 15 | `docs/screenshots/v13_08c_cockpit_freelook_right.png` | Cockpit Free-Look Right | **PASS** | Smooth cabin-bounded look right shows angled GPS screen, passenger bucket seat with red bolsters, passenger door panel, side mirror, and city buildings outside. |
| 16 | `docs/screenshots/v13_08d_cockpit_freelook_rearseats.png` | Cockpit Free-Look Rear Seats | **PASS** | Unobstructed view of passenger seat, B/C pillars, full rear bench seat, both rear headrests, rear parcel shelf, and palm trees through rear glass with zero headrest/mesh clipping. |
| 17 | `docs/screenshots/v13_08e_hood_camera.png` | Hood Camera Mode | **PASS** | Glossy hood with real HDRI cloud reflections and clear forward highway sightline. |
| 18 | `docs/screenshots/v13_08f_cockpit_second_vehicle_suv.png` | Cockpit Interior — Second Vehicle (`Khyber Trail 4x4 SUV`) | **PASS** | Taller/wider SUV cabin, paint-matched red hood & wing mirrors, gloved hands on wheel, live gauges & GPS, zero clipping — confirming multi-vehicle cockpit alignment. |
| 19 | `docs/screenshots/v13_09_mountain_switchback_road.png` | Karakoram Mountain Switchbacks Gameplay | **PASS** | Winding uphill mountain switchback road with steel cliffside guardrails, yellow hairpin chevron sign, alpine spruce pine forest, rocky Poly Haven PBR slopes, and newly unlocked blue EV at 44 FPS. |
| 20 | `docs/screenshots/v13_10_android_driving_hud_854x393.png` | Android Landscape Driving HUD (`854×393`) | **PASS** | Zero overlaps across steering buttons, Gear/Speed/N2O cluster, `GAS`, `BRAKE`, `REV`, `DRIFT`, `N2O`, and top quick bar. |
| 21 | `docs/screenshots/live_v13_lobby.png` | Live Vercel Production Deployment (`mobeen-drive-open-world.vercel.app`) | **PASS** | 0 console/page errors, 0 failed network requests, 56 vehicles in Garage, 120 progressive missions (only Mission 1 initially unlocked). |

---

## 2. Critical & Major Issues Caught & Fixed During Visual QA

1. **GAS-Moves-Backward & High-Speed Flip Physics Bugs (`VehiclePhysics.ts`):** Negated `RaycastVehicle` engine force (`fForce = -driveForce`) for `+Z` forward axis, added dedicated `reverse` pedal & Gear `R`, replaced finite ground box with infinite slope-aligned `CANNON.Plane()`, and fixed `applyForce(force, new CANNON.Vec3(0, 0, 0))` center-of-mass lever-arm torque.
2. **Settings Modal WebGL Context Loss (`GameEngine.ts`):** `applySettings()` previously resized the WebGL drawing buffer and rebuilt chunks even when only switching steering modes. Guarded heavy GPU reconfiguration behind actual `graphics`/`resolutionScale` diffs so steering toggles preserve HDRI sky and WebGL context cleanly.
3. **Open World Draw-Call & Frame-Time Bottleneck (`WorldStreaming.ts`):** Converted 124 individually cloned trees/streetlamps to 3 frustum-culled `InstancedMesh` batches (`computeBoundingSphere()`) and cached O(1) GLB bounding metrics (`glbMetricsCache`), cutting scene triangles from 1.2M+ down to mobile-friendly budgets and lifting Karakoram Switchbacks to 44 FPS.
4. **Cockpit Framing, Gauge Occlusion & Rear-Seat Headrest Clearance (`CockpitInteriorBuilder.ts`, `CameraSystem.ts`):** Pulled `cockpitSocket` to ergonomic driver eye position (`pitch = -0.14`, `FOV = 78°`, `near = 0.05`), mounted live gauges and GPS cleanly forward of the binnacle, docked `.cockpit-look-bar` below the top header, and cleared the driver's headrest so rear-seat free-look is 100% unobstructed.
5. **Returning-Player Preload Race (`App.tsx`):** Guarded `engine.setSceneMode('showroom')` after asset preload so it never overwrites an active `'driving'` session.
6. **Mountain Fast-Travel Alignment (`biomes.ts`, `GameEngine.ts`):** Aligned `mountain_pass.spawnPoint` directly onto the Karakoram Switchbacks road centerline (`[-1078.5, -920, 2.27]`) and snapped the chase camera + HDRI sky immediately on `fastTravelToZone()`.
7. **800×360 Compact Android Sidebar Fit (`styles.css`):** Tightened compact landscape padding and restored the `LVL 1 • 0/500 XP` chip so every lobby control fits unclipped at `800×360`.
