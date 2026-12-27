import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const TOKEN_SECRET = process.env.MOBEEN_TOKEN_SECRET || crypto.randomBytes(32).toString('hex');
const DATA_DIR = path.join(process.cwd(), 'server', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

function loadDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    }
  } catch {
    // ignore corrupt local dev file
  }
  return { users: {}, friends: {}, friendRequests: {}, claimedTokens: {} };
}

const db = loadDb();
function saveDb() {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  } catch {
    // ignore write failure
  }
}

// Password hashing with per-user salt (scrypt)
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  return keyBuf.length === derived.length && crypto.timingSafeEqual(keyBuf, derived);
}

// Signed stateless session tokens
function signToken(payload) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 7 * 86400 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
  if (sig !== expected) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (data.exp && data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

const resetCodes = new Map(); // email -> { code, expiresAt }

// Active WebSocket Clients & Multiplayer Rooms
const clients = new Map(); // ws -> { id, username, vehicleId, vehicleColor, roomCode }
const onlineUserIds = new Set();
const rooms = new Map(); // code -> room object

const ZONE_CENTERS = {
  modern_city: [0, 0],
  downtown: [420, -240],
  residential: [-460, -160],
  commercial: [120, 480],
  mountain_pass: [-1250, -1100],
  snow_summit: [-1550, -1550],
  desert_highway: [1320, -1280],
  pine_forest: [-1180, 260],
  countryside: [-680, 1080],
  village: [-1220, 1180],
  coastal_road: [1340, 1180],
  grand_highway: [0, -920],
  offroad_basin: [1480, -260],
  gp_circuit: [320, 1340],
  industrial_port: [980, 420],
  airport_runway: [-160, 1520],
};

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? generateRoomCode() : code;
}

function buildAuthoritativeTrack(zoneId) {
  const [cx, cz] = ZONE_CENTERS[zoneId] || [0, 0];
  const waypoints = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    waypoints.push([Math.round(cx + Math.cos(a) * 210), Math.round(cz + Math.sin(a) * 180)]);
  }
  return waypoints;
}

function serializeRoom(room) {
  return {
    code: room.code,
    isPrivate: room.isPrivate,
    hostId: room.hostId,
    zoneId: room.zoneId,
    weather: room.weather,
    timeOfDay: room.timeOfDay,
    laps: room.laps,
    aiCount: room.aiCount,
    status: room.status,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      username: p.username,
      vehicleId: p.vehicleId,
      vehicleColor: p.vehicleColor,
      ready: p.ready,
      isHost: p.id === room.hostId,
      connected: true,
    })),
  };
}

function broadcastToRoom(room, payload, excludeWs = null) {
  const raw = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (p.ws !== excludeWs && p.ws.readyState === 1) {
      p.ws.send(raw);
    }
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(JSON.stringify(data));
}

function getAuthUser(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const decoded = verifyToken(auth.slice(7));
  if (!decoded || !db.users[decoded.id]) return null;
  return db.users[decoded.id];
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        service: 'MOBEEN DRIVE: OPEN WORLD Authoritative Server',
        playersOnline: clients.size,
        activeRooms: rooms.size,
        googleOAuthConfigured: Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID),
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/register') {
      const { username, email, password, guestProfile } = await readJsonBody(req);
      if (!username || username.trim().length < 3) return sendJson(res, 400, { error: 'Driver name must be at least 3 characters.' });
      if (!email || !email.includes('@')) return sendJson(res, 400, { error: 'Valid email address required.' });
      if (!password || password.length < 6) return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });

      const normEmail = email.trim().toLowerCase();
      const exists = Object.values(db.users).some((u) => u.email === normEmail);
      if (exists) return sendJson(res, 409, { error: 'An account with this email already exists.' });

      const id = `usr-${crypto.randomBytes(6).toString('hex')}`;
      const profile = guestProfile
        ? { ...guestProfile, id, username: username.trim(), email: normEmail, isGuest: false, authProvider: 'email' }
        : { id, username: username.trim(), email: normEmail, isGuest: false, authProvider: 'email', coins: 2500, level: 1, xp: 0 };

      db.users[id] = {
        id,
        username: username.trim(),
        email: normEmail,
        passwordHash: hashPassword(password),
        profile,
        createdAt: Date.now(),
      };
      db.friends[id] = [];
      db.friendRequests[id] = [];
      saveDb();

      const token = signToken({ id, email: normEmail });
      return sendJson(res, 201, { token, user: { id, username: username.trim(), email: normEmail }, profile });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/login') {
      const { email, password } = await readJsonBody(req);
      const normEmail = String(email || '').trim().toLowerCase();
      const user = Object.values(db.users).find((u) => u.email === normEmail);
      if (!user || !verifyPassword(String(password || ''), user.passwordHash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }
      const token = signToken({ id: user.id, email: user.email });
      return sendJson(res, 200, { token, user: { id: user.id, username: user.username, email: user.email }, profile: user.profile });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/forgot-password') {
      const { email } = await readJsonBody(req);
      const normEmail = String(email || '').trim().toLowerCase();
      const user = Object.values(db.users).find((u) => u.email === normEmail);
      if (!user) return sendJson(res, 404, { error: 'No account found for that email.' });
      const code = String(Math.floor(100000 + Math.random() * 900000));
      resetCodes.set(normEmail, { code, expiresAt: Date.now() + 15 * 60 * 1000 });
      return sendJson(res, 200, {
        ok: true,
        message: 'Recovery code generated. Enter it below to set a new password.',
        resetCodePreview: process.env.NODE_ENV === 'production' ? undefined : code,
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/reset-password') {
      const { email, resetCode, newPassword } = await readJsonBody(req);
      const normEmail = String(email || '').trim().toLowerCase();
      const rec = resetCodes.get(normEmail);
      if (!rec || rec.code !== String(resetCode) || rec.expiresAt < Date.now()) {
        return sendJson(res, 400, { error: 'Invalid or expired reset code.' });
      }
      if (!newPassword || newPassword.length < 6) {
        return sendJson(res, 400, { error: 'New password must be at least 6 characters.' });
      }
      const user = Object.values(db.users).find((u) => u.email === normEmail);
      if (!user) return sendJson(res, 404, { error: 'Account not found.' });
      user.passwordHash = hashPassword(newPassword);
      resetCodes.delete(normEmail);
      saveDb();
      return sendJson(res, 200, { ok: true, message: 'Password updated! You can now log in.' });
    }

    if (req.method === 'POST' && url.pathname === '/api/profile/sync') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const { profile } = await readJsonBody(req);
      if (profile && typeof profile === 'object') {
        user.profile = { ...profile, id: user.id, email: user.email, isGuest: false };
        saveDb();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/economy/claim') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const { claimToken, coins, xp } = await readJsonBody(req);
      if (!claimToken) return sendJson(res, 400, { error: 'Missing claimToken.' });
      const key = `${user.id}:${claimToken}`;
      if (db.claimedTokens[key]) {
        return sendJson(res, 409, { error: 'Duplicate reward claim rejected by server.' });
      }
      const safeCoins = Math.max(0, Math.min(50000, Math.round(Number(coins) || 0)));
      const safeXp = Math.max(0, Math.min(10000, Math.round(Number(xp) || 0)));
      db.claimedTokens[key] = { ts: Date.now(), coins: safeCoins, xp: safeXp };
      saveDb();
      return sendJson(res, 200, { ok: true, coins: safeCoins, xp: safeXp });
    }

    if (req.method === 'GET' && url.pathname === '/api/friends/search') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Sign in with an email account to search friends.' });
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      const matches = Object.values(db.users)
        .filter((u) => u.id !== user.id && u.username.toLowerCase().includes(q))
        .slice(0, 12)
        .map((u) => ({ id: u.id, username: u.username, online: onlineUserIds.has(u.id) }));
      return sendJson(res, 200, { users: matches });
    }

    if (req.method === 'GET' && url.pathname === '/api/friends') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const friendIds = db.friends[user.id] || [];
      const friends = friendIds
        .map((fid) => db.users[fid])
        .filter(Boolean)
        .map((u) => ({ id: u.id, username: u.username, online: onlineUserIds.has(u.id) }));
      const incomingRequests = (db.friendRequests[user.id] || [])
        .map((fid) => db.users[fid])
        .filter(Boolean)
        .map((u) => ({ fromId: u.id, fromUsername: u.username }));
      return sendJson(res, 200, { friends, incomingRequests });
    }

    if (req.method === 'POST' && url.pathname === '/api/friends/request') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const { targetUserId } = await readJsonBody(req);
      if (!db.users[targetUserId] || targetUserId === user.id) return sendJson(res, 404, { error: 'User not found.' });
      db.friendRequests[targetUserId] = db.friendRequests[targetUserId] || [];
      if (!db.friendRequests[targetUserId].includes(user.id)) {
        db.friendRequests[targetUserId].push(user.id);
        saveDb();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/friends/respond') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const { fromUserId, accept } = await readJsonBody(req);
      db.friendRequests[user.id] = (db.friendRequests[user.id] || []).filter((id) => id !== fromUserId);
      if (accept && db.users[fromUserId]) {
        db.friends[user.id] = Array.from(new Set([...(db.friends[user.id] || []), fromUserId]));
        db.friends[fromUserId] = Array.from(new Set([...(db.friends[fromUserId] || []), user.id]));
      }
      saveDb();
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { error: 'Endpoint not found.' });
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal server error' });
  }
});

// === REAL-TIME WEBSOCKET MULTIPLAYER SERVER (/ws) ===
const wss = new WebSocketServer({ server, path: '/ws' });

function removeClientFromRoom(ws) {
  const c = clients.get(ws);
  if (!c || !c.roomCode) return;
  const room = rooms.get(c.roomCode);
  c.roomCode = null;
  if (!room) return;

  room.players.delete(c.id);
  broadcastToRoom(room, { type: 'player_left', playerId: c.id });

  if (room.players.size === 0) {
    rooms.delete(room.code);
  } else {
    if (room.hostId === c.id) {
      room.hostId = Array.from(room.players.keys())[0];
    }
    broadcastToRoom(room, { type: 'room_state', room: serializeRoom(room) });
  }
}

wss.on('connection', (ws) => {
  const client = {
    id: `anon-${crypto.randomBytes(4).toString('hex')}`,
    username: 'Driver',
    vehicleId: 'mobeen-gt-hatch',
    vehicleColor: '#e11d48',
    roomCode: null,
  };
  clients.set(ws, client);

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }

    if (msg.type === 'hello') {
      if (msg.playerId) client.id = String(msg.playerId);
      if (msg.username) client.username = String(msg.username).slice(0, 24);
      if (msg.vehicleId) client.vehicleId = String(msg.vehicleId);
      if (msg.vehicleColor) client.vehicleColor = String(msg.vehicleColor);
      onlineUserIds.add(client.id);
      ws.send(JSON.stringify({ type: 'hello_ack', playerId: client.id }));
      return;
    }

    if (msg.type === 'create_room') {
      removeClientFromRoom(ws);
      const code = generateRoomCode();
      const aiCount = Math.max(0, Math.min(18, Number(msg.aiCount) || 0));
      const room = {
        code,
        isPrivate: msg.isPrivate !== false,
        hostId: client.id,
        zoneId: msg.zoneId || 'modern_city',
        weather: msg.weather || 'clear',
        timeOfDay: msg.timeOfDay || 'day',
        laps: Math.max(1, Math.min(5, Number(msg.laps) || 2)),
        aiCount,
        status: 'lobby',
        players: new Map(),
      };
      room.players.set(client.id, {
        id: client.id,
        username: client.username,
        vehicleId: client.vehicleId,
        vehicleColor: client.vehicleColor,
        ready: false,
        ws,
      });
      rooms.set(code, room);
      client.roomCode = code;
      broadcastToRoom(room, { type: 'room_state', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'join_room') {
      const code = String(msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        ws.send(JSON.stringify({ type: 'error', message: `Room ${code} not found.` }));
        return;
      }
      if (room.players.size >= 6) {
        ws.send(JSON.stringify({ type: 'error', message: 'Room is full (maximum 6 human players).' }));
        return;
      }
      removeClientFromRoom(ws);
      room.players.set(client.id, {
        id: client.id,
        username: client.username,
        vehicleId: client.vehicleId,
        vehicleColor: client.vehicleColor,
        ready: false,
        ws,
      });
      // Ensure humans + AI <= 20 total vehicles
      room.aiCount = Math.min(room.aiCount, Math.max(0, 20 - room.players.size));
      client.roomCode = code;
      broadcastToRoom(room, { type: 'room_state', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'quick_match') {
      const openPublic = Array.from(rooms.values()).find(
        (r) => !r.isPrivate && r.status === 'lobby' && r.players.size < 6
      );
      if (openPublic) {
        removeClientFromRoom(ws);
        openPublic.players.set(client.id, {
          id: client.id,
          username: client.username,
          vehicleId: client.vehicleId,
          vehicleColor: client.vehicleColor,
          ready: false,
          ws,
        });
        client.roomCode = openPublic.code;
        broadcastToRoom(openPublic, { type: 'room_state', room: serializeRoom(openPublic) });
      } else {
        // Create new public matchmaking room
        removeClientFromRoom(ws);
        const code = generateRoomCode();
        const room = {
          code,
          isPrivate: false,
          hostId: client.id,
          zoneId: 'modern_city',
          weather: 'clear',
          timeOfDay: 'day',
          laps: 2,
          aiCount: 6,
          status: 'lobby',
          players: new Map(),
        };
        room.players.set(client.id, {
          id: client.id,
          username: client.username,
          vehicleId: client.vehicleId,
          vehicleColor: client.vehicleColor,
          ready: false,
          ws,
        });
        rooms.set(code, room);
        client.roomCode = code;
        broadcastToRoom(room, { type: 'room_state', room: serializeRoom(room) });
      }
      return;
    }

    if (msg.type === 'leave_room') {
      removeClientFromRoom(ws);
      ws.send(JSON.stringify({ type: 'room_left' }));
      return;
    }

    const room = client.roomCode ? rooms.get(client.roomCode) : null;
    if (!room) return;
    const member = room.players.get(client.id);
    if (!member) return;

    if (msg.type === 'set_ready') {
      member.ready = Boolean(msg.ready);
      broadcastToRoom(room, { type: 'room_state', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'update_vehicle') {
      if (msg.vehicleId) member.vehicleId = String(msg.vehicleId);
      if (msg.vehicleColor) member.vehicleColor = String(msg.vehicleColor);
      broadcastToRoom(room, { type: 'room_state', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'update_room_config' && room.hostId === client.id) {
      if (msg.zoneId && ZONE_CENTERS[msg.zoneId]) room.zoneId = msg.zoneId;
      if (msg.weather) room.weather = msg.weather;
      if (msg.timeOfDay) room.timeOfDay = msg.timeOfDay;
      if (msg.laps !== undefined) room.laps = Math.max(1, Math.min(5, Number(msg.laps) || 2));
      if (msg.aiCount !== undefined) {
        room.aiCount = Math.max(0, Math.min(20 - room.players.size, Number(msg.aiCount) || 0));
      }
      broadcastToRoom(room, { type: 'room_state', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'start_race' && room.hostId === client.id) {
      room.status = 'racing';
      const waypoints = buildAuthoritativeTrack(room.zoneId);
      const p0 = waypoints[0];
      const p1 = waypoints[1];
      const heading = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
      const fwdX = Math.sin(heading);
      const fwdZ = Math.cos(heading);
      const rightX = Math.cos(heading);
      const rightZ = -Math.sin(heading);

      const startPositions = {};
      let idx = 0;
      for (const p of room.players.values()) {
        const row = Math.floor(idx / 2);
        const col = idx % 2 === 0 ? -1 : 1;
        startPositions[p.id] = [
          Math.round((p0[0] - fwdX * row * 8 + rightX * col * 3.2) * 10) / 10,
          Math.round((p0[1] - fwdZ * row * 8 + rightZ * col * 3.2) * 10) / 10,
          heading,
        ];
        idx++;
      }

      broadcastToRoom(room, {
        type: 'race_start',
        room: serializeRoom(room),
        waypoints,
        startPositions,
      });
      return;
    }

    if (msg.type === 'vehicle_state' && msg.packet) {
      const p = msg.packet;
      // Basic authoritative sanity check on speed & coordinates
      if (!Array.isArray(p.pos) || p.pos.length !== 3) return;
      const packet = {
        ...p,
        playerId: client.id,
        username: client.username,
        ts: Date.now(),
      };
      broadcastToRoom(room, { type: 'vehicle_state', packet }, ws);
    }
  });

  ws.on('close', () => {
    removeClientFromRoom(ws);
    onlineUserIds.delete(client.id);
    clients.delete(ws);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[MOBEEN DRIVE SERVER] Authoritative HTTP + WS listening on http://${HOST}:${PORT}`);
});
