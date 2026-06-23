import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { Database } from './db.js';
import { handleApiRoute } from './api-routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PORT = process.env.PORT || 3456;

const db = new Database();
await db.ensureLoaded();
const onlineUsers = new Map(); // userId -> ws
const roomClients = new Map(); // roomId -> Set<ws>

const MIME = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon',
};

function json(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { reject(new Error('JSON inválido')); }
    });
  });
}

function authUser(req) {
  const token = req.headers['x-auth-token'];
  if (!token) throw new Error('Não autenticado');
  return db.auth(token);
}

async function handleApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,X-Auth-Token',
    });
    res.end();
    return;
  }

  try {
    let body = {};
    if (req.method === 'POST' || req.method === 'PUT') {
      body = await readBody(req);
    }
    const result = await handleApiRoute({
      method: req.method,
      path: p,
      headers: req.headers,
      body,
      db,
      onlineCount: onlineUsers.size,
    });
    json(res, result.data, result.status);
  } catch (e) {
    json(res, { error: e.message }, 400);
  }
}

function serveStatic(req, res) {
  let filePath = path.join(ROOT, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403); res.end(); return;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  if (req.url.startsWith('/api/')) return handleApi(req, res);
  serveStatic(req, res);
});

const wss = new WebSocketServer({ server });

function broadcastRoom(roomId, msg, excludeWs = null) {
  const clients = roomClients.get(roomId);
  if (!clients) return;
  const data = JSON.stringify(msg);
  for (const ws of clients) {
    if (ws !== excludeWs && ws.readyState === 1) ws.send(data);
  }
}

function getRoomPlayers(roomId) {
  const room = db.getRoom(roomId);
  if (!room) return null;
  const host = db.findUserById(room.hostId);
  const guest = room.guestId ? db.findUserById(room.guestId) : null;
  return { room, host, guest };
}

wss.on('connection', (ws) => {
  ws.userId = null;
  ws.roomId = null;
  ws.isHost = false;

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw);
      handleWs(ws, msg);
    } catch (e) {
      ws.send(JSON.stringify({ type: 'error', message: e.message }));
    }
  });

  ws.on('close', () => {
    if (ws.userId) onlineUsers.delete(ws.userId);
    if (ws.roomId) {
      const clients = roomClients.get(ws.roomId);
      if (clients) {
        clients.delete(ws);
        broadcastRoom(ws.roomId, { type: 'opponent_left' });
      }
    }
  });
});

function handleWs(ws, msg) {
  switch (msg.type) {
    case 'auth': {
      const user = db.auth(msg.token);
      ws.userId = user.id;
      ws.username = user.username;
      onlineUsers.set(user.id, ws);
      ws.send(JSON.stringify({ type: 'auth_ok', user: db.sanitizeUser(user) }));
      break;
    }
    case 'invite_friend': {
      const targetWs = onlineUsers.get(msg.friendId);
      const room = db.getRoom(msg.roomId);
      if (!targetWs || !room) {
        ws.send(JSON.stringify({ type: 'error', message: 'Amigo offline ou sala inválida' }));
        return;
      }
      targetWs.send(JSON.stringify({
        type: 'game_invite',
        roomId: room.id,
        from: ws.username,
        fromId: ws.userId,
        bet: room.bet,
        tableId: room.tableId,
      }));
      break;
    }
    case 'join_room': {
      const { roomId } = msg;
      let room = db.getRoom(roomId);
      if (!room) throw new Error('Sala não encontrada');
      if (!room.guestId) room = db.joinRoom(roomId, ws.userId);

      ws.roomId = roomId;
      ws.isHost = room.hostId === ws.userId;
      if (!roomClients.has(roomId)) roomClients.set(roomId, new Set());
      roomClients.get(roomId).add(ws);

      const players = getRoomPlayers(roomId);
      const payload = {
        type: 'room_joined',
        roomId,
        isHost: ws.isHost,
        bet: room.bet,
        tableId: room.tableId,
        host: { id: players.host.id, username: players.host.username, avatar: players.host.avatar },
        guest: players.guest ? { id: players.guest.id, username: players.guest.username, avatar: players.guest.avatar } : null,
      };
      ws.send(JSON.stringify(payload));

      if (players.guest) {
        broadcastRoom(roomId, { type: 'opponent_joined', guest: payload.guest }, ws);
        broadcastRoom(roomId, { type: 'game_start', host: payload.host, guest: payload.guest, bet: room.bet, tableId: room.tableId });
      }
      break;
    }
    case 'shot': {
      broadcastRoom(ws.roomId, {
        type: 'shot',
        angle: msg.angle,
        power: msg.power,
        from: ws.userId,
      }, ws);
      break;
    }
    case 'place_cue': {
      broadcastRoom(ws.roomId, { type: 'place_cue', x: msg.x, y: msg.y, from: ws.userId }, ws);
      break;
    }
    case 'state_sync': {
      if (!ws.isHost) return;
      broadcastRoom(ws.roomId, { type: 'state_sync', balls: msg.balls, rules: msg.rules, currentPlayerId: msg.currentPlayerId }, ws);
      break;
    }
    case 'turn_result': {
      if (!ws.isHost) return;
      broadcastRoom(ws.roomId, {
        type: 'turn_result',
        message: msg.message,
        currentPlayerId: msg.currentPlayerId,
        continuePlay: msg.continuePlay,
        ballInHand: msg.ballInHand,
      }, ws);
      break;
    }
    case 'game_over': {
      if (!ws.isHost) return;
      const room = db.getRoom(ws.roomId);
      if (room && msg.winnerId) {
        const loserId = msg.winnerId === room.hostId ? room.guestId : room.hostId;
        if (loserId) await db.settleBet(msg.winnerId, loserId, room.bet || 0);
      }
      broadcastRoom(ws.roomId, {
        type: 'game_over',
        winnerId: msg.winnerId,
        winnerName: msg.winnerName,
        bet: room?.bet || 0,
      });
      if (room) db.deleteRoom(ws.roomId);
      break;
    }
  }
}

const HOST = process.env.HOST || '0.0.0.0';

server.listen(PORT, HOST, () => {
  console.log(`Stoner Weeds 8ball server rodando:`);
  console.log(`  Local:   http://localhost:${PORT}`);
  console.log(`  Rede:    http://<seu-ip>:${PORT}`);
  console.log(`  Use npm start (NAO use npx serve)`);
});
