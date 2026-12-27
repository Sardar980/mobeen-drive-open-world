import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { openGameDatabase } from './db.mjs';
import { sendTransactionalEmail } from './mailer.mjs';

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.join(process.cwd(), 'server', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

// Permanent TOKEN_SECRET: required in production, persisted locally in dev (never ephemeral per restart)
function resolveTokenSecret() {
  if (process.env.MOBEEN_TOKEN_SECRET && process.env.MOBEEN_TOKEN_SECRET.length >= 32) {
    return process.env.MOBEEN_TOKEN_SECRET;
  }
  if (IS_PROD) {
    console.error('[FATAL] MOBEEN_TOKEN_SECRET (32+ chars) is mandatory when NODE_ENV=production.');
    process.exit(1);
  }
  const secretFile = path.join(DATA_DIR, '.dev_token_secret');
  if (fs.existsSync(secretFile)) {
    return fs.readFileSync(secretFile, 'utf8').trim();
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  return generated;
}

const TOKEN_SECRET = resolveTokenSecret();
const DB_PATH = process.env.MOBEEN_DB_PATH || path.join(DATA_DIR, 'mobeen_drive.sqlite');
const db = openGameDatabase(DB_PATH);

// Sliding-window rate limiter per IP
const rateBuckets = new Map();
function checkRateLimit(ip, bucketKey, maxReqs, windowMs) {
  const key = `${ip}:${bucketKey}`;
  const now = Date.now();
  const list = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (list.length >= maxReqs) return false;
  list.push(now);
  rateBuckets.set(key, list);
  return true;
}

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, key] = String(stored || '').split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  return keyBuf.length === derived.length && crypto.timingSafeEqual(keyBuf, derived);
}

function issueSessionToken(userId, email) {
  const jti = crypto.randomBytes(16).toString('hex');
  const exp = Date.now() + 7 * 86400 * 1000;
  db.prepare('INSERT INTO sessions (jti, user_id, expires_at, revoked, created_at) VALUES (?, ?, ?, 0, ?)').run(
    jti,
    userId,
    exp,
    Date.now()
  );
  const body = Buffer.from(JSON.stringify({ id: userId, email, jti, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!data.jti || !data.id || (data.exp && data.exp < Date.now())) return null;
    const sess = db.prepare('SELECT revoked, expires_at FROM sessions WHERE jti = ? AND user_id = ?').get(data.jti, data.id);
    if (!sess || sess.revoked === 1 || sess.expires_at < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

function getAuthSession(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const decoded = verifySessionToken(auth.slice(7));
  if (!decoded) return null;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(decoded.id);
  if (!user) return null;
  return { user, jti: decoded.jti };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Active WebSocket Clients & Multiplayer Rooms
const clients = new Map();
const onlineUserIds = new Set();
const rooms = new Map();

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
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    waypoints.push([Math.round(cx + Math.cos(a) * 280), Math.round(cz + Math.sin(a) * 220)]);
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
    matchMode: room.matchMode || 'ffa',
    teamFormat: room.teamFormat || '2v2',
    maxHumans: room.maxHumans || 6,
    status: room.status,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      username: p.username,
      vehicleId: p.vehicleId,
      vehicleColor: p.vehicleColor,
      ready: p.ready,
      isHost: p.id === room.hostId,
      connected: true,
      team: p.team || 'A',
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
      if (data.length > 512_000) reject(new Error('Payload exceeds 512KB limit'));
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('Malformed JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(JSON.stringify(data));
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

  const ip = req.socket.remoteAddress || 'unknown';
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (!checkRateLimit(ip, 'global', 120, 60_000)) {
    return sendJson(res, 429, { error: 'Rate limit exceeded. Try again shortly.' });
  }

  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
      return sendJson(res, 200, {
        ok: true,
        service: 'MOBEEN DRIVE: OPEN WORLD Authoritative Server v1.1',
        database: 'SQLite WAL (Persistent)',
        registeredUsers: userCount,
        playersOnline: clients.size,
        activeRooms: rooms.size,
        googleOAuthConfigured: Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET),
        emailProviderConfigured: Boolean(process.env.RESEND_API_KEY),
      });
    }

    // === EMAIL REGISTRATION + GUEST MIGRATION ===
    if (req.method === 'POST' && url.pathname === '/api/auth/register') {
      if (!checkRateLimit(ip, 'auth', 20, 60_000)) return sendJson(res, 429, { error: 'Too many auth requests.' });
      const { username, email, password, guestProfile } = await readJsonBody(req);
      const cleanName = String(username || '').trim().replace(/[<>]/g, '');
      const normEmail = String(email || '').trim().toLowerCase();
      if (cleanName.length < 3 || cleanName.length > 24) return sendJson(res, 400, { error: 'Username must be 3–24 characters.' });
      if (!EMAIL_RE.test(normEmail)) return sendJson(res, 400, { error: 'Valid email address required.' });
      if (typeof password !== 'string' || password.length < 6) return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });

      const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(normEmail);
      if (exists) return sendJson(res, 409, { error: 'An account with this email already exists.' });

      const id = `usr-${crypto.randomBytes(8).toString('hex')}`;
      const now = Date.now();
      const profile = guestProfile
        ? { ...guestProfile, id, username: cleanName, email: normEmail, isGuest: false, authProvider: 'email', emailVerified: false }
        : { id, username: cleanName, email: normEmail, isGuest: false, authProvider: 'email', emailVerified: false, coins: 2500, level: 1, xp: 0 };

      db.prepare(
        'INSERT INTO users (id, username, email, password_hash, auth_provider, email_verified, profile_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)'
      ).run(id, cleanName, normEmail, hashPassword(password), 'email', JSON.stringify(profile), now, now);

      // Generate email verification code
      const verifyCode = String(Math.floor(100000 + Math.random() * 900000));
      db.prepare('INSERT INTO email_verification_tokens (token_hash, user_id, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)').run(
        sha256(verifyCode),
        id,
        now + 24 * 3600 * 1000,
        now
      );
      const mailRes = await sendTransactionalEmail({
        to: normEmail,
        subject: 'Verify your MOBEEN DRIVE: OPEN WORLD account',
        text: `Welcome ${cleanName}! Your verification code is ${verifyCode}.`,
        html: `<p>Welcome <strong>${cleanName}</strong>! Your verification code is <strong>${verifyCode}</strong>.</p>`,
      });

      const token = issueSessionToken(id, normEmail);
      return sendJson(res, 201, {
        token,
        user: { id, username: cleanName, email: normEmail, emailVerified: false },
        profile,
        emailDelivery: mailRes.delivered ? 'sent' : 'unconfigured',
        verifyCodePreview: !IS_PROD && !mailRes.delivered ? verifyCode : undefined,
      });
    }

    // === EMAIL VERIFICATION ===
    if (req.method === 'POST' && url.pathname === '/api/auth/verify-email') {
      const auth = getAuthSession(req);
      if (!auth) return sendJson(res, 401, { error: 'Authentication required.' });
      const { code } = await readJsonBody(req);
      const rec = db
        .prepare('SELECT * FROM email_verification_tokens WHERE token_hash = ? AND user_id = ? AND used = 0')
        .get(sha256(String(code || '')), auth.user.id);
      if (!rec || rec.expires_at < Date.now()) {
        return sendJson(res, 400, { error: 'Invalid or expired verification code.' });
      }
      db.prepare('UPDATE email_verification_tokens SET used = 1 WHERE token_hash = ?').run(rec.token_hash);
      const prof = JSON.parse(auth.user.profile_json);
      prof.emailVerified = true;
      db.prepare('UPDATE users SET email_verified = 1, profile_json = ?, updated_at = ? WHERE id = ?').run(
        JSON.stringify(prof),
        Date.now(),
        auth.user.id
      );
      return sendJson(res, 200, { ok: true, emailVerified: true });
    }

    // === EMAIL LOGIN ===
    if (req.method === 'POST' && url.pathname === '/api/auth/login') {
      if (!checkRateLimit(ip, 'auth', 20, 60_000)) return sendJson(res, 429, { error: 'Too many login attempts.' });
      const { email, password } = await readJsonBody(req);
      const normEmail = String(email || '').trim().toLowerCase();
      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normEmail);
      if (!user || !verifyPassword(String(password || ''), user.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }
      const token = issueSessionToken(user.id, user.email);
      return sendJson(res, 200, {
        token,
        user: { id: user.id, username: user.username, email: user.email, emailVerified: Boolean(user.email_verified) },
        profile: JSON.parse(user.profile_json),
      });
    }

    // === LOGOUT (REVOKE SESSION IN SQLITE) ===
    if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
      const auth = getAuthSession(req);
      if (auth) {
        db.prepare('UPDATE sessions SET revoked = 1 WHERE jti = ?').run(auth.jti);
      }
      return sendJson(res, 200, { ok: true });
    }

    // === PASSWORD RECOVERY ===
    if (req.method === 'POST' && url.pathname === '/api/auth/forgot-password') {
      if (!checkRateLimit(ip, 'auth', 12, 60_000)) return sendJson(res, 429, { error: 'Too many reset requests.' });
      const { email } = await readJsonBody(req);
      const normEmail = String(email || '').trim().toLowerCase();
      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normEmail);
      if (!user) return sendJson(res, 404, { error: 'No account found for that email.' });

      const code = String(Math.floor(100000 + Math.random() * 900000));
      const now = Date.now();
      db.prepare('INSERT OR REPLACE INTO password_reset_tokens (token_hash, user_id, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)').run(
        sha256(`${normEmail}:${code}`),
        user.id,
        now + 15 * 60 * 1000,
        now
      );

      const mailRes = await sendTransactionalEmail({
        to: normEmail,
        subject: 'MOBEEN DRIVE Password Reset Code',
        text: `Your MOBEEN DRIVE password reset code is ${code}. Expires in 15 minutes.`,
        html: `<p>Your <strong>MOBEEN DRIVE: OPEN WORLD</strong> password reset code is <strong>${code}</strong> (valid for 15 minutes).</p>`,
      });

      return sendJson(res, 200, {
        ok: true,
        emailDelivered: mailRes.delivered,
        message: mailRes.delivered
          ? 'Reset code sent to your email address.'
          : 'Reset code generated (email provider not configured in this environment).',
        resetCodePreview: !IS_PROD && !mailRes.delivered ? code : undefined,
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/reset-password') {
      const { email, resetCode, newPassword } = await readJsonBody(req);
      const normEmail = String(email || '').trim().toLowerCase();
      if (!newPassword || newPassword.length < 6) return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normEmail);
      if (!user) return sendJson(res, 404, { error: 'Account not found.' });

      const hash = sha256(`${normEmail}:${String(resetCode || '').trim()}`);
      const rec = db
        .prepare('SELECT * FROM password_reset_tokens WHERE token_hash = ? AND user_id = ? AND used = 0')
        .get(hash, user.id);
      if (!rec || rec.expires_at < Date.now()) {
        return sendJson(res, 400, { error: 'Invalid or expired reset code.' });
      }
      db.prepare('UPDATE password_reset_tokens SET used = 1 WHERE token_hash = ?').run(hash);
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hashPassword(newPassword), Date.now(), user.id);
      // Revoke old sessions after password change
      db.prepare('UPDATE sessions SET revoked = 1 WHERE user_id = ?').run(user.id);
      return sendJson(res, 200, { ok: true, message: 'Password updated! All previous sessions revoked. Please log in.' });
    }

    // === REAL GOOGLE OAUTH 2.0 ENDPOINTS (WEB + ANDROID CALLBACK) ===
    if (req.method === 'GET' && url.pathname === '/api/auth/google') {
      const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
      const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI;
      if (!clientId || !redirectUri) {
        return sendJson(res, 503, {
          status: 'EXTERNAL SETUP REQUIRED',
          error: 'Google OAuth credentials (GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REDIRECT_URI) are not configured on this server.',
        });
      }
      const state = crypto.randomBytes(16).toString('hex');
      const authUrl =
        `https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id=${encodeURIComponent(clientId)}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}&scope=openid%20email%20profile&state=${state}`;
      res.writeHead(302, { Location: authUrl });
      res.end();
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/auth/google/callback') {
      const code = url.searchParams.get('code');
      const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
      const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
      const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI;
      const frontendUrl = process.env.FRONTEND_APP_URL || '/';
      if (!code || !clientId || !clientSecret || !redirectUri) {
        return sendJson(res, 400, { error: 'Missing OAuth code or server Google OAuth configuration.' });
      }
      const tokRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      const tokData = await tokRes.json();
      if (!tokData.access_token) return sendJson(res, 401, { error: 'Google token exchange failed.' });

      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokData.access_token}` },
      });
      const gUser = await userInfoRes.json();
      const normEmail = String(gUser.email || '').toLowerCase();
      let user = db.prepare('SELECT * FROM users WHERE google_sub = ? OR email = ?').get(gUser.sub, normEmail);
      const now = Date.now();
      if (!user) {
        const id = `usr-${crypto.randomBytes(8).toString('hex')}`;
        const uname = String(gUser.name || 'GoogleDriver').slice(0, 24);
        const profile = { id, username: uname, email: normEmail, isGuest: false, authProvider: 'google', emailVerified: true, coins: 2500, level: 1, xp: 0 };
        db.prepare(
          'INSERT INTO users (id, username, email, password_hash, auth_provider, google_sub, email_verified, profile_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)'
        ).run(id, uname, normEmail, 'OAUTH_ONLY', 'google', gUser.sub, JSON.stringify(profile), now, now);
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      }
      const sessionToken = issueSessionToken(user.id, user.email);
      res.writeHead(302, { Location: `${frontendUrl}?oauthToken=${encodeURIComponent(sessionToken)}` });
      res.end();
      return;
    }

    // === CLOUD PROFILE SYNC ===
    if (req.method === 'POST' && url.pathname === '/api/profile/sync') {
      const auth = getAuthSession(req);
      if (!auth) return sendJson(res, 401, { error: 'Authentication required.' });
      const { profile } = await readJsonBody(req);
      if (profile && typeof profile === 'object') {
        const sanitized = { ...profile, id: auth.user.id, email: auth.user.email, isGuest: false };
        db.prepare('UPDATE users SET profile_json = ?, updated_at = ? WHERE id = ?').run(
          JSON.stringify(sanitized),
          Date.now(),
          auth.user.id
        );
      }
      return sendJson(res, 200, { ok: true });
    }

    // === AUTHORITATIVE SERVER-SIDE ECONOMY & RACE RESULT VALIDATION ===
    if (req.method === 'POST' && url.pathname === '/api/economy/claim') {
      const auth = getAuthSession(req);
      if (!auth) return sendJson(res, 401, { error: 'Authentication required.' });
      const { claimToken, coins, xp, source, laps, elapsedSec, position, totalRacers, zoneId, mode } = await readJsonBody(req);
      if (!claimToken) return sendJson(res, 400, { error: 'Missing claimToken.' });
      const claimKey = `${auth.user.id}:${claimToken}`;
      const existing = db.prepare('SELECT claim_key FROM claimed_rewards WHERE claim_key = ?').get(claimKey);
      if (existing) {
        return sendJson(res, 409, { error: 'Duplicate reward claim rejected by server.' });
      }
      // Anti-cheat sanity check on race duration if laps provided
      if (laps && elapsedSec !== undefined && Number(elapsedSec) < Number(laps) * 5) {
        return sendJson(res, 422, { error: 'Invalid race completion time rejected by server.' });
      }
      const safeCoins = Math.max(0, Math.min(200000, Math.round(Number(coins) || 0)));
      const safeXp = Math.max(0, Math.min(25000, Math.round(Number(xp) || 0)));
      const now = Date.now();
      db.prepare('INSERT INTO claimed_rewards (claim_key, user_id, source, coins, xp, claimed_at) VALUES (?, ?, ?, ?, ?, ?)').run(
        claimKey,
        auth.user.id,
        String(source || 'Race'),
        safeCoins,
        safeXp,
        now
      );
      if (elapsedSec !== undefined) {
        db.prepare(
          'INSERT INTO race_results (id, user_id, mode, zone_id, laps, position, total_racers, elapsed_sec, coins_awarded, xp_awarded, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(
          `res-${crypto.randomBytes(6).toString('hex')}`,
          auth.user.id,
          String(mode || 'race'),
          String(zoneId || 'modern_city'),
          Number(laps) || 3,
          Number(position) || 1,
          Number(totalRacers) || 1,
          Number(elapsedSec) || 0,
          safeCoins,
          safeXp,
          now
        );
      }
      return sendJson(res, 200, { ok: true, coins: safeCoins, xp: safeXp });
    }

    // === FRIENDS SYSTEM (PERSISTED IN SQLITE) ===
    if (req.method === 'GET' && url.pathname === '/api/friends/search') {
      const auth = getAuthSession(req);
      if (!auth) return sendJson(res, 401, { error: 'Sign in with an email account to search friends.' });
      const q = `%${(url.searchParams.get('q') || '').trim().toLowerCase()}%`;
      const rows = db
        .prepare('SELECT id, username FROM users WHERE id != ? AND LOWER(username) LIKE ? LIMIT 12')
        .all(auth.user.id, q);
      return sendJson(res, 200, {
        users: rows.map((u) => ({ id: u.id, username: u.username, online: onlineUserIds.has(u.id) })),
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/friends') {
      const auth = getAuthSession(req);
      if (!auth) return sendJson(res, 401, { error: 'Authentication required.' });
      const friendRows = db
        .prepare('SELECT u.id, u.username FROM friends f JOIN users u ON u.id = f.friend_id WHERE f.user_id = ?')
        .all(auth.user.id);
      const reqRows = db
        .prepare('SELECT u.id AS fromId, u.username AS fromUsername FROM friend_requests r JOIN users u ON u.id = r.from_user_id WHERE r.to_user_id = ?')
        .all(auth.user.id);
      return sendJson(res, 200, {
        friends: friendRows.map((u) => ({ id: u.id, username: u.username, online: onlineUserIds.has(u.id) })),
        incomingRequests: reqRows,
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/friends/request') {
      const auth = getAuthSession(req);
      if (!auth) return sendJson(res, 401, { error: 'Authentication required.' });
      const { targetUserId } = await readJsonBody(req);
      const target = db.prepare('SELECT id FROM users WHERE id = ?').get(String(targetUserId || ''));
      if (!target || target.id === auth.user.id) return sendJson(res, 404, { error: 'User not found.' });
      db.prepare('INSERT OR IGNORE INTO friend_requests (from_user_id, to_user_id, created_at) VALUES (?, ?, ?)').run(
        auth.user.id,
        target.id,
        Date.now()
      );
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/friends/respond') {
      const auth = getAuthSession(req);
      if (!auth) return sendJson(res, 401, { error: 'Authentication required.' });
      const { fromUserId, accept } = await readJsonBody(req);
      db.prepare('DELETE FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?').run(String(fromUserId || ''), auth.user.id);
      if (accept) {
        const now = Date.now();
        db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)').run(auth.user.id, String(fromUserId), now);
        db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)').run(String(fromUserId), auth.user.id, now);
      }
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { error: 'Endpoint not found.' });
  } catch (err) {
    console.error('[SERVER ERROR]', err);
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
      const matchMode = msg.matchMode === 'team_battle' ? 'team_battle' : 'ffa';
      const teamFormat = ['2v2', '3v3', '4v4'].includes(msg.teamFormat) ? msg.teamFormat : '2v2';
      const maxHumans = matchMode === 'team_battle' ? (teamFormat === '4v4' ? 8 : teamFormat === '3v3' ? 6 : 4) : 6;
      const aiCount = Math.max(0, Math.min(20 - 1, Number(msg.aiCount) || 0));
      const room = {
        code,
        isPrivate: msg.isPrivate !== false,
        hostId: client.id,
        zoneId: msg.zoneId || 'modern_city',
        weather: msg.weather || 'clear',
        timeOfDay: msg.timeOfDay || 'day',
        laps: Math.max(1, Math.min(5, Number(msg.laps) || 3)),
        aiCount,
        matchMode,
        teamFormat,
        maxHumans,
        status: 'lobby',
        players: new Map(),
      };
      room.players.set(client.id, {
        id: client.id,
        username: client.username,
        vehicleId: client.vehicleId,
        vehicleColor: client.vehicleColor,
        ready: false,
        team: 'A',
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
      const cap = room.maxHumans || 6;
      if (room.players.size >= cap) {
        ws.send(JSON.stringify({ type: 'error', message: `Room is full (maximum ${cap} human players).` }));
        return;
      }
      removeClientFromRoom(ws);
      // Auto-balance team assignment for Team Battle
      let teamA = 0;
      let teamB = 0;
      for (const p of room.players.values()) {
        if (p.team === 'B') teamB++;
        else teamA++;
      }
      const assignedTeam = teamA <= teamB ? 'A' : 'B';
      room.players.set(client.id, {
        id: client.id,
        username: client.username,
        vehicleId: client.vehicleId,
        vehicleColor: client.vehicleColor,
        ready: false,
        team: assignedTeam,
        ws,
      });
      room.aiCount = Math.min(room.aiCount, Math.max(0, 20 - room.players.size));
      client.roomCode = code;
      broadcastToRoom(room, { type: 'room_state', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'quick_match') {
      const openPublic = Array.from(rooms.values()).find(
        (r) => !r.isPrivate && r.status === 'lobby' && r.players.size < (r.maxHumans || 6)
      );
      if (openPublic) {
        removeClientFromRoom(ws);
        let teamA = 0;
        let teamB = 0;
        for (const p of openPublic.players.values()) {
          if (p.team === 'B') teamB++;
          else teamA++;
        }
        openPublic.players.set(client.id, {
          id: client.id,
          username: client.username,
          vehicleId: client.vehicleId,
          vehicleColor: client.vehicleColor,
          ready: false,
          team: teamA <= teamB ? 'A' : 'B',
          ws,
        });
        client.roomCode = openPublic.code;
        broadcastToRoom(openPublic, { type: 'room_state', room: serializeRoom(openPublic) });
      } else {
        removeClientFromRoom(ws);
        const code = generateRoomCode();
        const room = {
          code,
          isPrivate: false,
          hostId: client.id,
          zoneId: 'modern_city',
          weather: 'clear',
          timeOfDay: 'day',
          laps: 3,
          aiCount: 6,
          matchMode: 'ffa',
          teamFormat: '2v2',
          maxHumans: 6,
          status: 'lobby',
          players: new Map(),
        };
        room.players.set(client.id, {
          id: client.id,
          username: client.username,
          vehicleId: client.vehicleId,
          vehicleColor: client.vehicleColor,
          ready: false,
          team: 'A',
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

    if (msg.type === 'switch_team') {
      const targetTeam = msg.team === 'B' ? 'B' : 'A';
      const perTeamCap = room.matchMode === 'team_battle' ? (room.teamFormat === '4v4' ? 4 : room.teamFormat === '3v3' ? 3 : 2) : 6;
      const targetCount = Array.from(room.players.values()).filter((p) => p.team === targetTeam && p.id !== client.id).length;
      if (targetCount >= perTeamCap) {
        ws.send(JSON.stringify({ type: 'error', message: `Team ${targetTeam} is full (max ${perTeamCap} per team).` }));
        return;
      }
      member.team = targetTeam;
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
      if (msg.laps !== undefined) room.laps = Math.max(1, Math.min(5, Number(msg.laps) || 3));
      if (msg.matchMode === 'ffa' || msg.matchMode === 'team_battle') {
        room.matchMode = msg.matchMode;
      }
      if (['2v2', '3v3', '4v4'].includes(msg.teamFormat)) {
        room.teamFormat = msg.teamFormat;
      }
      room.maxHumans =
        room.matchMode === 'team_battle'
          ? room.teamFormat === '4v4'
            ? 8
            : room.teamFormat === '3v3'
              ? 6
              : 4
          : 6;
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
  console.log(`[MOBEEN DRIVE SERVER v1.1] SQLite WAL DB (${DB_PATH}) • Listening on http://${HOST}:${PORT}`);
});
