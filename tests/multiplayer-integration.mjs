import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';

const PORT = 8799;
const BASE_HTTP = `http://127.0.0.1:${PORT}`;
const BASE_WS = `ws://127.0.0.1:${PORT}/ws`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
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
  const srv = spawn(process.execPath, ['server/index.mjs'], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    const health = await waitForServer();
    assert.equal(health.ok, true, 'Health check failed');
    console.log('[PASS] Authoritative server started & health verified');

    // 1. Auth, Guest-to-Account Linking, Password Recovery & Server Economy Validation
    const emailA = `qa_driver_${Date.now()}@mobeendrive.test`;
    const regRes = await fetch(`${BASE_HTTP}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'SardarQA1',
        email: emailA,
        password: 'TestPassword123',
        guestProfile: { coins: 4800, ownedVehicleIds: ['mobeen-gt-hatch', 'valkyrie-78-classic', 'khyber-trail-suv'] },
      }),
    });
    assert.equal(regRes.status, 201, 'Registration failed');
    const regData = await regRes.json();
    assert.equal(regData.profile.coins, 4800, 'Guest-to-account coin transfer failed');
    console.log('[PASS] Email registration + Guest-to-Account profile linking verified');

    // Duplicate reward claim rejected by server
    const claim1 = await fetch(`${BASE_HTTP}/api/economy/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.token}` },
      body: JSON.stringify({ claimToken: 'srv-tok-1', coins: 2000, xp: 300, source: 'QA Race' }),
    });
    assert.equal(claim1.status, 200);
    const claimDup = await fetch(`${BASE_HTTP}/api/economy/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.token}` },
      body: JSON.stringify({ claimToken: 'srv-tok-1', coins: 2000, xp: 300, source: 'QA Race' }),
    });
    assert.equal(claimDup.status, 409, 'Server must reject duplicate reward token');
    console.log('[PASS] Server-side anti-duplicate reward economy validation verified');

    // Password recovery flow
    const forgotRes = await fetch(`${BASE_HTTP}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailA }),
    });
    const forgotData = await forgotRes.json();
    assert.ok(forgotData.resetCodePreview, 'Reset code should be returned in dev test mode');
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
    console.log('[PASS] Password recovery and login with new password verified');

    // 2. 2-PLAYER REAL WEBSOCKET ROOM + LIVE SYNCHRONIZATION
    const p1 = await connectClient('human-1', 'SardarMobeen', 'ferrari-458-italia');
    const p2 = await connectClient('human-2', 'RacerTwo', 'mobeen-zenith-hyper');

    p1.send({ type: 'create_room', isPrivate: true, zoneId: 'coastal_road', weather: 'rain', timeOfDay: 'sunset', laps: 2, aiCount: 18 });
    const created = await p1.waitFor((m) => m.type === 'room_state');
    const roomCode2P = created.room.code;
    assert.equal(created.room.players.length, 1);

    p2.send({ type: 'join_room', code: roomCode2P });
    const joined2P = await p1.waitFor((m) => m.type === 'room_state' && m.room.players.length === 2);
    assert.equal(joined2P.room.players.length, 2);
    assert.equal(joined2P.room.aiCount, 18, '2 humans + 18 AI = 20 total vehicles');

    p1.send({ type: 'set_ready', ready: true });
    p2.send({ type: 'set_ready', ready: true });
    await p1.waitFor((m) => m.type === 'room_state' && m.room.players.every((pl) => pl.ready));

    p1.send({ type: 'start_race' });
    const [start1, start2] = await Promise.all([
      p1.waitFor((m) => m.type === 'race_start'),
      p2.waitFor((m) => m.type === 'race_start'),
    ]);
    assert.ok(start1.waypoints.length === 8 && start2.startPositions['human-2']);

    // Exchange real vehicle telemetry packets
    p1.send({
      type: 'vehicle_state',
      packet: {
        vehicleId: 'ferrari-458-italia',
        color: '#dc2626',
        pos: [1204.5, 1.2, 1088.3],
        quat: [0, 0.25, 0, 0.96],
        vel: [12, 0, 48],
        speedKmh: 178,
        steer: 0.12,
        gear: 4,
        nitroActive: true,
        braking: false,
        checkpoint: 2,
        lap: 1,
        finished: false,
      },
    });
    const syncAtP2 = await p2.waitFor((m) => m.type === 'vehicle_state' && m.packet.playerId === 'human-1');
    assert.equal(syncAtP2.packet.speedKmh, 178);
    assert.deepEqual(syncAtP2.packet.pos, [1204.5, 1.2, 1088.3]);
    console.log('[PASS] 2-Player real WebSocket room + 18 AI (20 total) + live vehicle state sync verified');

    p1.close();
    p2.close();

    // 3. 6-PLAYER REAL WEBSOCKET ROOM + 14 AI = 20 VEHICLES + 7TH PLAYER REJECTION
    const sixClients = [];
    for (let i = 1; i <= 6; i++) {
      sixClients.push(await connectClient(`mp6-${i}`, `HumanPlayer${i}`, 'huracan-v10-spyder'));
    }
    sixClients[0].send({ type: 'create_room', isPrivate: true, zoneId: 'gp_circuit', weather: 'clear', timeOfDay: 'day', laps: 3, aiCount: 14 });
    const room6Created = await sixClients[0].waitFor((m) => m.type === 'room_state');
    const code6 = room6Created.room.code;

    for (let i = 1; i < 6; i++) {
      sixClients[i].send({ type: 'join_room', code: code6 });
    }
    const full6 = await sixClients[0].waitFor((m) => m.type === 'room_state' && m.room.players.length === 6);
    assert.equal(full6.room.players.length, 6);
    assert.equal(full6.room.aiCount, 14, '6 humans + 14 AI = 20 total vehicles');

    // 7th player must be rejected cleanly
    const p7 = await connectClient('mp6-7', 'ExtraPlayer7');
    p7.send({ type: 'join_room', code: code6 });
    const err7 = await p7.waitFor((m) => m.type === 'error');
    assert.match(err7.message, /full/i);
    p7.close();

    // Start 6-human race and broadcast telemetry from Player 6 -> verified by Player 1 & Player 4
    sixClients[0].send({ type: 'start_race' });
    const starts = await Promise.all(sixClients.map((c) => c.waitFor((m) => m.type === 'race_start')));
    assert.equal(Object.keys(starts[0].startPositions).length, 6);

    sixClients[5].send({
      type: 'vehicle_state',
      packet: {
        vehicleId: 'huracan-v10-spyder',
        color: '#eab308',
        pos: [350, 0.9, 1290],
        quat: [0, 0, 0, 1],
        vel: [0, 0, 75],
        speedKmh: 270,
        steer: -0.05,
        gear: 5,
        nitroActive: false,
        braking: false,
        checkpoint: 4,
        lap: 2,
        finished: false,
      },
    });
    const [recv1, recv4] = await Promise.all([
      sixClients[0].waitFor((m) => m.type === 'vehicle_state' && m.packet.playerId === 'mp6-6'),
      sixClients[3].waitFor((m) => m.type === 'vehicle_state' && m.packet.playerId === 'mp6-6'),
    ]);
    assert.equal(recv1.packet.speedKmh, 270);
    assert.equal(recv4.packet.lap, 2);
    console.log('[PASS] 6-Player real WebSocket room + 14 AI (20 total) + 7th player cap + multi-client state broadcast verified');

    for (const c of sixClients) c.close();
    console.log('ALL MULTIPLAYER & AUTH INTEGRATION TESTS PASSED!');
  } finally {
    srv.kill('SIGTERM');
  }
}

runTests().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
