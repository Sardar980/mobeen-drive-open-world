# MOBEEN DRIVE: OPEN WORLD — Multiplayer & Authentication Architecture

**Official Branding:** `CREATED BY SARDAR MOBEEN • MOBEEN DIGITAL SOLUTIONS`

## 1. Clear Separation of Offline vs Online Systems

- **Offline Mode (No Server Required):** Full 3D engine, local Draco/Basis decoders, all 16 vehicles, `cannon-es` physics, 16 streamed open-world biomes, 120 career missions, garage/tuning/customization, local coin economy & daily rewards, audio, and local Guest profile saved in `localStorage`.
- **Online Mode (Authoritative Server `server/index.mjs`):** Real multi-client WebSocket rooms (2–6 human players + 0–18 configurable AI opponents = up to 20 total vehicles), email registration/login/password recovery, Guest-to-Account profile migration, friends search/requests/online status, cloud profile sync, and server-side anti-duplicate economy validation.

## 2. Authoritative WebSocket Protocol (`/ws`)

| Message Type | Direction | Purpose |
|---|---|---|
| `hello` / `hello_ack` | C ↔ S | Registers player ID, username, selected vehicle, color, and online presence |
| `create_room` | C → S | Creates a Private (6-char Room Code) or Public room with Biome, Weather, Time, Laps, AI Count |
| `join_room` | C → S | Joins an existing room by 6-char code; rejects full rooms (>6 humans) |
| `quick_match` | C → S | Joins an open public room or spawns a new public matchmaking room |
| `set_ready` / `update_vehicle` | C → S | Updates player ready status and live showroom vehicle selection |
| `update_room_config` | Host → S | Host-only live configuration of Map, Weather, Time, Laps, and AI Count (clamped to `20 - humans`) |
| `start_race` | Host → S | Generates authoritative track waypoints & staggered grid start positions for all humans |
| `race_start` | S → Room | Synchronizes simultaneous launch across all 2–6 connected clients |
| `vehicle_state` | C ↔ S | 20 Hz real-time telemetry sync (position, quaternion, velocity, speed, steer, gear, nitro, braking, checkpoint, lap, finish) |
| `player_left` | S → Room | Cleans up disconnected player's 3D vehicle and reassigns host automatically if host disconnects |

## 3. Authentication, Friends & Economy REST API (`/api/*`)

- `GET /api/health` — Live server status, connected player count, active rooms, and Google OAuth configuration status.
- `POST /api/auth/register` — Salted `crypto.scryptSync` password hashing, preserves full Guest progress during Guest-to-Account linking, returns signed HMAC-SHA256 bearer token.
- `POST /api/auth/login` — Timing-safe credential verification and cloud profile restore.
- `POST /api/auth/forgot-password` & `POST /api/auth/reset-password` — 6-digit expiring recovery code flow.
- `POST /api/profile/sync` — Cloud save synchronization for authenticated accounts.
- `POST /api/economy/claim` — Server-side reward token deduplication (rejects replay attempts with HTTP `409`).
- `GET /api/friends/search`, `GET /api/friends`, `POST /api/friends/request`, `POST /api/friends/respond` — Full friends workflow with live WebSocket online status.

## 4. Native Android Invite Sharing (Including WhatsApp)

`src/services/NativeBridge.ts` uses `@capacitor/share` on Android to invoke Android's native `ACTION_SEND` share sheet (allowing players to invite friends via WhatsApp, Telegram, SMS, etc.) with room code and invite link, plus a direct WhatsApp share button and clipboard fallback on desktop browsers.
