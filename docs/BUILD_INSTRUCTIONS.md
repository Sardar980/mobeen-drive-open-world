# MOBEEN DRIVE: OPEN WORLD — Build & Run Instructions

**Official Branding:** `CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS`

## 1. Prerequisites

- **Node.js 22+** and `npm`
- **For Android APK builds:** OpenJDK 21 (`JAVA_HOME`), Android SDK API 35 (`ANDROID_HOME=/opt/android-sdk`), Gradle 8.8 (bundled via `android/gradlew`)

## 2. Install Dependencies & Sync Local Decoders

```bash
npm install
npm run sync:libs
```

`sync:libs` copies offline Draco (`public/libs/draco/`) and Basis Universal (`public/libs/basis/`) decoders from `three` into `public/libs/`.

## 3. Run Locally (Game Client + Real Multiplayer/Auth Server)

Terminal 1 — Start the real Node.js WebSocket + REST Multiplayer/Auth Server:
```bash
npm run server
# Listening on http://0.0.0.0:8787 (WebSocket at ws://0.0.0.0:8787/ws)
```

Terminal 2 — Start the Web/Desktop Game Client:
```bash
npm run dev
# Opens Vite dev server on http://localhost:5173 (automatically proxies /api and /ws to port 8787)
```

## 4. Production Web Build

```bash
npm run build
npm run preview
```

## 5. Run Automated Tests

```bash
# Core physics, 16 vehicles, 16 biomes, 120 missions & coin economy unit tests
npm test

# Real 2-player & 6-player WebSocket room sync + Auth + Economy server integration tests
npm run test:multiplayer

# End-to-end headless Chromium WebGL2 asset load, driving & UI QA test
python3 tests/e2e_browser_qa.py
```

## 6. Build Signed Android Release APK (Android 12–16)

1. Generate your own release keystore (do NOT commit `.jks` or `keystore.properties` to Git):
   ```bash
   keytool -genkeypair -v -keystore builds/mobeen-drive-release.jks -alias mobeendrive -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Create `android/keystore.properties`:
   ```properties
   storeFile=/absolute/path/to/builds/mobeen-drive-release.jks
   storePassword=YOUR_STORE_PASSWORD
   keyAlias=mobeendrive
   keyPassword=YOUR_KEY_PASSWORD
   ```
3. Build, sync, and assemble the signed release APK:
   ```bash
   npm run build
   npx cap sync android
   cd android && ./gradlew assembleRelease
   ```
4. Verify APK signature:
   ```bash
   $ANDROID_HOME/build-tools/35.0.0/apksigner verify --verbose android/app/build/outputs/apk/release/app-release.apk
   ```
