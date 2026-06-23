import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, 'data.json');
const BLOB_NAME = 'weedsnook-database.json';

const DEFAULT_USER = {
  chips: 10000,
  wins: 0,
  losses: 0,
  mpWins: 0,
  mpLosses: 0,
  careerLevel: 0,
  tournamentsWon: 0,
  avatar: { skin: '#c68642', hair: 'dread', hairColor: '#2d1f0e', hat: 'none', shirt: '#39ff14' },
  ownedCues: ['standard'],
  ownedTables: ['amsterdam'],
  activeCue: 'standard',
  activeTable: 'amsterdam',
};

export class Database {
  constructor() {
    this.data = { users: [], friendships: [], rooms: {} };
    this._loaded = false;
    if (!process.env.VERCEL) this.loadSync();
  }

  async ensureLoaded() {
    if (this._loaded) return;
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      try {
        const { list } = await import('@vercel/blob');
        const { blobs } = await list({ prefix: BLOB_NAME });
        if (blobs.length > 0) {
          const res = await fetch(blobs[0].url);
          this.data = JSON.parse(await res.text());
        }
      } catch { /* começa vazio */ }
    } else if (!process.env.VERCEL) {
      this.loadSync();
    }
    this._migrate();
    this._loaded = true;
  }

  loadSync() {
    try {
      if (fs.existsSync(DB_PATH)) {
        this.data = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
        this._migrate();
      }
    } catch { /* ignore */ }
    this._loaded = true;
  }

  _migrate() {
    for (const u of this.data.users) {
      if (u.mpWins === undefined) u.mpWins = 0;
      if (u.mpLosses === undefined) u.mpLosses = 0;
    }
  }

  async save() {
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const { put } = await import('@vercel/blob');
      await put(BLOB_NAME, JSON.stringify(this.data), { access: 'public', addRandomSuffix: false });
    } else {
      fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
      fs.writeFileSync(DB_PATH, JSON.stringify(this.data, null, 2));
    }
  }

  hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
    return `${salt}:${hash}`;
  }

  verifyPassword(password, stored) {
    const [salt, hash] = stored.split(':');
    const verify = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
    return hash === verify;
  }

  createToken() {
    return crypto.randomBytes(32).toString('hex');
  }

  findUserByUsername(username) {
    return this.data.users.find(u => u.username.toLowerCase() === username.toLowerCase());
  }

  findUserById(id) {
    return this.data.users.find(u => u.id === id);
  }

  async register(username, password) {
    if (!username || username.length < 3) throw new Error('Usuário precisa ter pelo menos 3 caracteres');
    if (!password || password.length < 4) throw new Error('Senha precisa ter pelo menos 4 caracteres');
    if (this.findUserByUsername(username)) throw new Error('Usuário já existe');

    const user = {
      id: crypto.randomUUID(),
      username,
      password: this.hashPassword(password),
      token: this.createToken(),
      createdAt: Date.now(),
      ...JSON.parse(JSON.stringify(DEFAULT_USER)),
    };
    this.data.users.push(user);
    await this.save();
    return this.sanitizeUser(user);
  }

  async login(username, password) {
    const user = this.findUserByUsername(username);
    if (!user || !this.verifyPassword(password, user.password)) {
      throw new Error('Usuário ou senha incorretos');
    }
    user.token = this.createToken();
    await this.save();
    return this.sanitizeUser(user);
  }

  auth(token) {
    const user = this.data.users.find(u => u.token === token);
    if (!user) throw new Error('Sessão inválida');
    return user;
  }

  sanitizeUser(user) {
    const { password, token, ...safe } = user;
    return { ...safe, token };
  }

  async updateUser(id, updates) {
    const user = this.findUserById(id);
    if (!user) throw new Error('Usuário não encontrado');
    const allowed = ['chips', 'wins', 'losses', 'mpWins', 'mpLosses', 'careerLevel', 'tournamentsWon',
      'avatar', 'ownedCues', 'ownedTables', 'activeCue', 'activeTable'];
    for (const key of allowed) {
      if (updates[key] !== undefined) user[key] = updates[key];
    }
    await this.save();
    return this.sanitizeUser(user);
  }

  async spendChips(userId, amount) {
    const user = this.findUserById(userId);
    if (user.chips < amount) throw new Error('Fichas insuficientes');
    user.chips -= amount;
    await this.save();
    return user.chips;
  }

  async addFriend(userId, friendUsername) {
    const friend = this.findUserByUsername(friendUsername);
    if (!friend) throw new Error('Usuário não encontrado');
    if (friend.id === userId) throw new Error('Não pode adicionar a si mesmo');

    const exists = this.data.friendships.find(f =>
      (f.userA === userId && f.userB === friend.id) ||
      (f.userB === userId && f.userA === friend.id)
    );
    if (exists) throw new Error('Já são amigos ou pedido pendente');

    this.data.friendships.push({
      id: crypto.randomUUID(),
      userA: userId,
      userB: friend.id,
      status: 'accepted',
      since: Date.now(),
    });
    await this.save();
    return { id: friend.id, username: friend.username, avatar: friend.avatar };
  }

  getFriends(userId) {
    return this.data.friendships
      .filter(f => f.status === 'accepted' && (f.userA === userId || f.userB === userId))
      .map(f => {
        const fid = f.userA === userId ? f.userB : f.userA;
        const u = this.findUserById(fid);
        return u ? { id: u.id, username: u.username, avatar: u.avatar, online: false } : null;
      })
      .filter(Boolean);
  }

  async createRoom(hostId, { bet = 0, tableId = 'amsterdam', guestId = null }) {
    const host = this.findUserById(hostId);
    if (bet > host.chips) throw new Error('Fichas insuficientes para aposta');

    const roomId = crypto.randomBytes(4).toString('hex').toUpperCase();
    this.data.rooms[roomId] = {
      id: roomId, hostId, guestId, bet, tableId,
      status: guestId ? 'ready' : 'waiting',
      createdAt: Date.now(),
    };
    await this.save();
    return this.data.rooms[roomId];
  }

  getRoom(roomId) {
    return this.data.rooms[roomId] || null;
  }

  async joinRoom(roomId, guestId) {
    const room = this.data.rooms[roomId];
    if (!room) throw new Error('Sala não encontrada');
    if (room.guestId && room.guestId !== guestId) throw new Error('Sala cheia');
    const guest = this.findUserById(guestId);
    if (room.bet > guest.chips) throw new Error('Fichas insuficientes para aposta');
    room.guestId = guestId;
    room.status = 'ready';
    await this.save();
    return room;
  }

  async deleteRoom(roomId) {
    delete this.data.rooms[roomId];
    await this.save();
  }

  async settleBet(winnerId, loserId, bet) {
    const winner = this.findUserById(winnerId);
    const loser = this.findUserById(loserId);
    if (!winner || !loser) return;
    if (bet > 0) {
      loser.chips -= bet;
      winner.chips += bet * 2;
    }
    winner.mpWins = (winner.mpWins || 0) + 1;
    winner.wins = (winner.wins || 0) + 1;
    loser.mpLosses = (loser.mpLosses || 0) + 1;
    loser.losses = (loser.losses || 0) + 1;
    await this.save();
  }

  getRanking(limit = 50) {
    return [...this.data.users]
      .map(u => ({
        id: u.id, username: u.username,
        mpWins: u.mpWins || 0, mpLosses: u.mpLosses || 0,
        wins: u.wins || 0, avatar: u.avatar,
      }))
      .sort((a, b) => b.mpWins - a.mpWins || b.wins - a.wins)
      .slice(0, limit)
      .map((u, i) => ({ rank: i + 1, ...u }));
  }
}
