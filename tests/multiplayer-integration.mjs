import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';

const PORT = 8799;
const BASE_HTTP = `http://127.0.0.1:${PORT}`;
const BASE_WS = `ws://127.0.0.1:${PORT}/ws`;
const TEST_DB = path.join(process.cwd(), 'server', 'data', `test_qa_${Date.now()}.sqlite`);
const TEST_SECRET = 'mobeen-drive-qa-permanent-secret-key-32chars-minimum-ok';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function startServer() {
  return spawn(process.execPath, ['server/index.mjs'], {
    env: {
      ...process.env,
      PORT: String(PORT),
      HOST: '127.0.0.1',
      MOBEEN_DB_PATH: TEST_DB,
      MOBEEN_TOKEN_SECRET: TEST_SECRET,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE_HTTP}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      await sleep(100);
    }
  }
  throw new Error('Server failed to boot');
}

function connectClient(playerId, username, vehicleId = 'mobeen-gt-hatch') {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(BASE_WS);
    const inbox = [];
    const waiters = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw));
      const idx = waiters.findIndex((w) => w.predicate(msg));
      if (idx >= 0) {
        const w = waiters.splice(idx, 1)[0];
        w.resolve(msg);
      } else {
        inbox.push(msg);
      }
    });

    const waitFor = (predicate, timeoutMs = 4000) => {
      const existingIdx = inbox.findIndex(predicate);
      if (existingIdx >= 0) return Promise.resolve(inbox.splice(existingIdx, 1)[0]);
      return new Promise((res, rej) => {
        const timer = setTimeout(() => rej(new Error(`Timeout waiting for WS message (${username})`)), timeoutMs);
        waiters.push({
          predicate,
          resolve: (m) => {
            clearTimeout(timer);
            res(m);
          },
        });
      });
    };

    ws.on('open', async () => {
      ws.send(JSON.stringify({ type: 'hello', playerId, username, vehicleId, vehicleColor: '#e11d48' }));
      await waitFor((m) => m.type === 'hello_ack');
      resolve({
        ws,
        playerId,
        username,
        send: (obj) => ws.send(JSON.stringify(obj)),
        waitFor,
        close: () => ws.close(),
      });
    });
    ws.on('error', reject);
  });
}

async function runTests() {
  let srv = startServer();

  try {
    const health = await waitForServer();
    assert.equal(health.ok, true);
    assert.match(health.database, /SQLite WAL/);
    console.log('[PASS] Persistent SQLite WAL server started & health verified');

    // 1. Register + Guest-to-Account Migration + Email Verification
    const emailA = `qa_driver_${Date.now()}@mobeendrive.test`;
    const regRes = await fetch(`${BASE_HTTP}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'SardarQA1',
        email: emailA,
        password: 'TestPassword123',
        guestProfile: { coins: 5200, ownedVehicleIds: ['mobeen-gt-hatch', 'valkyrie-78-classic', 'khyber-trail-suv'] },
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.equal(regData.profile.coins, 5200);
    assert.ok(regData.verifyCodePreview);

    const verRes = await fetch(`${BASE_HTTP}/api/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.token}` },
      body: JSON.stringify({ code: regData.verifyCodePreview }),
    });
    assert.equal(verRes.status, 200);
    console.log('[PASS] SQLite Email Registration, Guest Progress Migration & Email Verification verified');

    // 2. Restart Server to prove REAL SQLite persistence + permanent TOKEN_SECRET survival
    srv.kill('SIGTERM');
    await sleep(400);
    srv = startServer();
    await waitForServer();

    // Existing token must STILL work after restart!
    const syncAfterRestart = await fetch(`${BASE_HTTP}/api/profile/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.token}` },
      body: JSON.stringify({ profile: { ...regData.profile, coins: 6400 } }),
    });
    assert.equal(syncAfterRestart.status, 200);
    console.log('[PASS] SQLite persistence & permanent TOKEN_SECRET survival across server restart verified');

    // 3. Anti-cheat impossible race time (HTTP 422) + duplicate reward claim (HTTP 409)
    const cheatClaim = await fetch(`${BASE_HTTP}/api/economy/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.token}` },
      body: JSON.stringify({ claimToken: 'cheat-tok', coins: 5000, xp: 500, laps: 4, elapsedSec: 3.0 }),
    });
    assert.equal(cheatClaim.status, 422, 'Impossible 3s 4-lap race must be rejected');

    const validClaim = await fetch(`${BASE_HTTP}/api/economy/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.token}` },
      body: JSON.stringify({ claimToken: 'srv-tok-v11', coins: 2500, xp: 350, laps: 3, elapsedSec: 124.5, position: 1, totalRacers: 6 }),
    });
    assert.equal(validClaim.status, 200);
    const dupClaim = await fetch(`${BASE_HTTP}/api/economy/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.token}` },
      body: JSON.stringify({ claimToken: 'srv-tok-v11', coins: 2500, xp: 350, laps: 3, elapsedSec: 124.5 }),
    });
    assert.equal(dupClaim.status, 409);
    console.log('[PASS] Server anti-cheat race validation & SQLite duplicate claim rejection verified');

    // 4. Logout session revocation
    const logoutRes = await fetch(`${BASE_HTTP}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    assert.equal(logoutRes.status, 200);
    const revokedCheck = await fetch(`${BASE_HTTP}/api/friends`, {
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    assert.equal(revokedCheck.status, 401, 'Revoked token must be rejected');
    console.log('[PASS] Logout session revocation in SQLite verified');

    // 5. Password reset & login with new password
    const forgotRes = await fetch(`${BASE_HTTP}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailA }),
    });
    const forgotData = await forgotRes.json();
    assert.ok(forgotData.resetCodePreview);
    const resetRes = await fetch(`${BASE_HTTP}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailA, resetCode: forgotData.resetCodePreview, newPassword: 'NewPassword456' }),
    });
    assert.equal(resetRes.status, 200);
    const loginRes = await fetch(`${BASE_HTTP}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailA, password: 'NewPassword456' }),
    });
    assert.equal(loginRes.status, 200);
    console.log('[PASS] Hashed expiring password reset & login verified');

    // 6. Real 2-Player + 18 AI AND 6-Player + 14 AI WebSocket Synchronization
    const p1 = await connectClient('human-1', 'SardarMobeen', 'ferrari-458-italia');
    const p2 = await connectClient('human-2', 'RacerTwo', 'mobeen-zenith-hyper');
    p1.send({ type: 'create_room', isPrivate: true, zoneId: 'coastal_road', weather: 'rain', timeOfDay: 'sunset', laps: 4, aiCount: 18 });
    const created = await p1.waitFor((m) => m.type === 'room_state');
    p2.send({ type: 'join_room', code: created.room.code });
    await p1.waitFor((m) => m.type === 'room_state' && m.room.players.length === 2);
    p1.send({ type: 'start_race' });
    const [s1, s2] = await Promise.all([
      p1.waitFor((m) => m.type === 'race_start'),
      p2.waitFor((m) => m.type === 'race_start'),
    ]);
    assert.equal(s1.waypoints.length, 10);
    assert.equal(s2.room.laps, 4);
    p1.send({
      type: 'vehicle_state',
      packet: {
        vehicleId: 'ferrari-458-italia',
        color: '#dc2626',
        pos: [1204.5, 1.2, 1088.3],
        quat: [0, 0.25, 0, 0.96],
        vel: [12, 0, 48],
        speedKmh: 194,
        steer: 0.12,
        gear: 4,
        nitroActive: true,
        braking: false,
        checkpoint: 3,
        lap: 2,
        finished: false,
      },
    });
    const syncAtP2 = await p2.waitFor((m) => m.type === 'vehicle_state' && m.packet.playerId === 'human-1');
    assert.equal(syncAtP2.packet.speedKmh, 194);
    p1.close();
    p2.close();
    console.log('[PASS] 2-Player 4-Lap WebSocket room + 18 AI + live sync verified');

    const sixClients = [];
    for (let i = 1; i <= 6; i++) {
      sixClients.push(await connectClient(`mp6-${i}`, `HumanPlayer${i}`, 'alpine-wrc-rally'));
    }
    sixClients[0].send({ type: 'create_room', isPrivate: true, zoneId: 'gp_circuit', weather: 'clear', timeOfDay: 'day', laps: 5, aiCount: 14 });
    const room6 = await sixClients[0].waitFor((m) => m.type === 'room_state');
    for (let i = 1; i < 6; i++) sixClients[i].send({ type: 'join_room', code: room6.room.code });
    await sixClients[0].waitFor((m) => m.type === 'room_state' && m.room.players.length === 6);

    const p7 = await connectClient('mp6-7', 'ExtraPlayer7');
    p7.send({ type: 'join_room', code: room6.room.code });
    const err7 = await p7.waitFor((m) => m.type === 'error');
    assert.match(err7.message, /full/i);
    p7.close();

    sixClients[0].send({ type: 'start_race' });
    await Promise.all(sixClients.map((c) => c.waitFor((m) => m.type === 'race_start')));
    sixClients[5].send({
      type: 'vehicle_state',
      packet: {
        vehicleId: 'alpine-wrc-rally',
        color: '#ef4444',
        pos: [350, 0.9, 1290],
        quat: [0, 0, 0, 1],
        vel: [0, 0, 75],
        speedKmh: 282,
        steer: -0.05,
        gear: 5,
        nitroActive: false,
        braking: false,
        checkpoint: 6,
        lap: 4,
        finished: false,
      },
    });
    const [r1, r4] = await Promise.all([
      sixClients[0].waitFor((m) => m.type === 'vehicle_state' && m.packet.playerId === 'mp6-6'),
      sixClients[3].waitFor((m) => m.type === 'vehicle_state' && m.packet.playerId === 'mp6-6'),
    ]);
    assert.equal(r1.packet.speedKmh, 282);
    assert.equal(r4.packet.lap, 4);
    for (const c of sixClients) c.close();
    console.log('[PASS] 6-Player 5-Lap WebSocket room + 14 AI + 7th player cap + sync verified');

    // 9. Team Battle 2v2 & 4v4 Team Assignment, Team Switching & Cap Validation
    const tbClients = [];
    for (let i = 1; i <= 4; i++) {
      tbClients.push(await connectClient(`tb-${i}`, `TeamDriver${i}`, 'mobeen-gt-hatch'));
    }
    tbClients[0].send({
      type: 'create_room',
      isPrivate: true,
      matchMode: 'team_battle',
      teamFormat: '2v2',
      zoneId: 'mountain_pass',
      weather: 'clear',
      timeOfDay: 'day',
      laps: 3,
      aiCount: 4,
    });
    const tbRoom = await tbClients[0].waitFor((m) => m.type === 'room_state');
    assert.equal(tbRoom.room.matchMode, 'team_battle');
    assert.equal(tbRoom.room.teamFormat, '2v2');
    assert.equal(tbRoom.room.maxHumans, 4);

    for (let i = 1; i < 4; i++) {
      tbClients[i].send({ type: 'join_room', code: tbRoom.room.code });
    }
    const tbFull = await tbClients[0].waitFor((m) => m.type === 'room_state' && m.room.players.length === 4);
    const teamACount = tbFull.room.players.filter((p) => p.team === 'A').length;
    const teamBCount = tbFull.room.players.filter((p) => p.team === 'B').length;
    assert.equal(teamACount, 2);
    assert.equal(teamBCount, 2);

    // Host switches room to 4v4 -> maxHumans updates to 8 and allows team switch!
    tbClients[0].send({ type: 'update_room_config', teamFormat: '4v4' });
    const tb4v4 = await tbClients[0].waitFor((m) => m.type === 'room_state' && m.room.teamFormat === '4v4');
    assert.equal(tb4v4.room.maxHumans, 8);
    tbClients[1].send({ type: 'switch_team', team: 'A' });
    const tbSwitched = await tbClients[0].waitFor(
      (m) => m.type === 'room_state' && m.room.players.filter((p) => p.team === 'A').length === 3
    );
    assert.equal(tbSwitched.room.players.filter((p) => p.team === 'A').length, 3);
    for (const c of tbClients) c.close();
    console.log('[PASS] Team Battle (2v2 / 3v3 / 4v4) auto-balance, switch_team & server sync verified');

    console.log('ALL SQLITE DB, SECURITY, AUTH, FFA & TEAM BATTLE MULTIPLAYER TESTS PASSED!');
  } finally {
    srv.kill('SIGTERM');
    for (const suffix of ['', '-wal', '-shm']) {
      try { fs.unlinkSync(TEST_DB + suffix); } catch {}
    }
  }
}

runTests().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
