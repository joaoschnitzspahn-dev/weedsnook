import { getApiBase } from './config.js';

export class ApiClient {
  constructor() {
    this.token = localStorage.getItem('sw8_token') || null;
    this.user = null;
  }

  setToken(token) {
    this.token = token;
    if (token) localStorage.setItem('sw8_token', token);
    else localStorage.removeItem('sw8_token');
  }

  async checkServer() {
    try {
      const res = await fetch(`${getApiBase()}/health`, { method: 'GET' });
      const text = await res.text();
      if (text.trimStart().startsWith('<')) {
        return { ok: false, error: 'Servidor não encontrado. Rode: npm start' };
      }
      const data = JSON.parse(text);
      return { ok: true, ...data };
    } catch {
      return { ok: false, error: 'Não conectou ao servidor. Rode: npm start' };
    }
  }

  async request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...options.headers };
    if (this.token) headers['X-Auth-Token'] = this.token;

    let res;
    try {
      res = await fetch(`${getApiBase()}${path}`, { ...options, headers });
    } catch {
      throw new Error('Sem conexão com o servidor. Execute npm start na pasta do jogo.');
    }

    const text = await res.text();
    if (text.trimStart().startsWith('<!') || text.trimStart().startsWith('<html')) {
      throw new Error('Servidor incorreto! Feche o "npx serve" e use: npm start');
    }

    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Resposta inválida do servidor. Use npm start');
    }

    if (!res.ok) throw new Error(data.error || 'Erro na requisição');
    return data;
  }

  register(username, password) {
    return this.request('/register', { method: 'POST', body: JSON.stringify({ username, password }) });
  }

  login(username, password) {
    return this.request('/login', { method: 'POST', body: JSON.stringify({ username, password }) });
  }

  async loadUser() {
    if (!this.token) return null;
    try {
      this.user = await this.request('/me');
      return this.user;
    } catch {
      this.setToken(null);
      return null;
    }
  }

  updateProfile(data) {
    return this.request('/profile', { method: 'PUT', body: JSON.stringify(data) });
  }

  getFriends() {
    return this.request('/friends');
  }

  addFriend(username) {
    return this.request('/friends/add', { method: 'POST', body: JSON.stringify({ username }) });
  }

  buyItem(itemType, itemId, price) {
    return this.request('/shop/buy', { method: 'POST', body: JSON.stringify({ itemType, itemId, price }) });
  }

  createRoom(bet, tableId, guestId = null) {
    return this.request('/rooms', { method: 'POST', body: JSON.stringify({ bet, tableId, guestId }) });
  }

  joinRoom(roomId) {
    return this.request(`/rooms/${roomId}`, { method: 'POST', body: JSON.stringify({}) });
  }

  getRanking() {
    return this.request('/ranking');
  }
}

export const api = new ApiClient();
