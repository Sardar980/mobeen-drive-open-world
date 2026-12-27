# MOBEEN DRIVE: OPEN WORLD — Known Limitations & Blocked Items

**Official Branding:** `CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS`

In accordance with engineering honesty requirements, all limitations, environmental constraints, and unverified areas are documented transparently below:

## 1. Engine & Rendering Limitations
- **WebGL2 / Three.js + Capacitor Hybrid vs Native AAA Engine:** Unity, Unreal Engine, and Godot are not installed in this Linux devbox. The game is built with `Three.js` + `cannon-es` wrapped in `Capacitor 7` for Android. While it delivers genuine 3D PBR rendering, real 4-wheel raycast physics, chunk streaming, and a verified signed Android APK, it is not a native C++/Vulkan AAA engine.
- **GLB vs Procedural Vehicle Mix:** Two vehicles (`Scuderia 458 Italia GT` via `ferrari.glb` and `Nomad Classic Delivery Van` via `delivery_truck.glb`) use external open-licensed GLB meshes; the other 14 vehicles use sculpted multi-part procedural PBR automotive geometry (`ExtrudeGeometry` side profiles, interiors, steering wheels, mirrors, lights, rims, spoilers, body kits) to guarantee 100% clean licensing and distinct silhouettes without unverified third-party copyrighted car models.
- **Driver Character Integration:** Both `driver_male.glb` and `driver_female.glb` are bundled and verified loading via `GLTFLoader`, while the in-cockpit seated figure uses a lightweight synchronized driver rig matching the chosen driver's suit color and helmet style so framerate stays smooth across all 16 vehicles and mobile GPUs.

## 2. Backend & Authentication Limitations
- **Google Sign-In OAuth (`BLOCKED` in local offline environment):** Real Google Sign-In requires a Google Cloud OAuth 2.0 Client ID & Secret (`GOOGLE_OAUTH_CLIENT_ID`) configured on a hosted backend with verified redirect URIs. Because no Google OAuth credentials are provisioned, clicking `CONTINUE WITH GOOGLE` honestly informs the user instead of faking authentication. Email Sign-Up, Login, Password Recovery, Guest Play, and Guest-to-Account Linking work end-to-end against `server/index.mjs`.
- **Hosted Public Multiplayer URL:** The real Node.js WebSocket + REST server (`server/index.mjs`) runs and passes 2-player and 6-player integration tests locally; deploying it to a public cloud host (e.g., Render, Railway, Fly.io, or Cloud Run) is required for cross-network internet play between separate mobile phones, and the Multiplayer screen provides a configurable Server URL field for connecting to any hosted instance.

## 3. Physical Hardware & Emulator Testing
- **Physical Android Handset Testing (`NOT TESTED`):** No physical Android phones (Infinix Smart 7/8/9, Tecno, Vivo, Oppo) or hardware-accelerated Android emulators are attached to this Linux VM. The release APK is built, signed, and cryptographically verified via `apksigner`, while on-device thermal/battery/touchscreen testing remains for physical hardware QA.
- **Audio Hardware Verification:** Web Audio API synthesis is implemented and executes cleanly without errors in headless Chromium, though subjective acoustic tuning should be audited on physical phone speakers/headphones.

## 4. Package Size
- Packaged APK size reflects genuine bundled code, GLB models, HDRI, PBR textures, and offline Draco/Basis decoders (~15–20 MB), intentionally avoiding any dummy padding or inflated files per Part 20.
