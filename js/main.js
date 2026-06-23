import { Vec2, clamp } from './vector.js';
import { createAllBalls, getBallGroup, BALL_RADIUS } from './balls.js';
import { Table, PhysicsEngine, getTableSize } from './physics.js';
import { Renderer } from './renderer.js';
import { AIPlayer, DIFFICULTY_NAMES } from './ai.js';
import { RulesEngine } from './rules.js';
import { injectIcons, icon } from './icons.js';
import { CAREER_OPPONENTS, Tournament } from './modes.js';
import { api } from './api.js';
import { setServerOrigin } from './config.js';
import { MultiplayerClient } from './multiplayer.js';
import { TABLES, CUES, AVATAR_OPTIONS, getTable, getCue, formatChips } from './catalog.js';
import { renderAvatar, DEFAULT_AVATAR } from './avatar.js';

class Game {
  constructor() {
    this.canvas = document.getElementById('pool-canvas');
    this.renderer = new Renderer(this.canvas);
    this.rules = new RulesEngine();
    this.tournament = new Tournament();
    this.mp = new MultiplayerClient(msg => this._onMpMessage(msg));

    this.user = null;
    this.gameMode = 'quick';
    this.difficulty = 'medium';
    this.opponentName = 'IA';
    this.prizeCoins = 0;
    this.betAmount = 0;
    this.tableId = 'amsterdam';
    this.ai = null;
    this.isMultiplayer = false;
    this.isHost = false;
    this.pendingInvite = null;
    this.profileDraft = { ...DEFAULT_AVATAR };

    this.balls = [];
    this.table = null;
    this.physics = null;
    this.state = 'menu';
    this.aimAngle = 0;
    this.aimPower = 0;
    this.maxPower = 100;
    this.minShotPower = 5;
    this.velocityScale = 4.5;
    this.guideMult = 1.0;
    this.powerMult = 1.0;
    this.showGuides = true;
    this.isPulling = false;
    this._placingBall = false;
    this.lastTime = 0;
    this.pocketedThisShot = [];
    this.firstHitThisShot = null;

    injectIcons();
    this._bindAll();
    this._createSmoke();
    this._resize();
    window.addEventListener('resize', () => this._resize());
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
    requestAnimationFrame(t => this._loop(t));
    this._init();
  }

  async _init() {
    document.getElementById('server-url').value = localStorage.getItem('sw8_server') || '';
    await this._checkServer();

    const user = await api.loadUser();
    if (user) {
      this.user = user;
      this.mp.connect(api.token);
      this._showHub();
    } else {
      this._showScreen('auth-screen');
    }
  }

  async _checkServer() {
    const el = document.getElementById('server-warning');
    const check = await api.checkServer();
    if (!check.ok) {
      el.textContent = check.error + ' — Abra o terminal na pasta do jogo e execute: npm start';
      el.classList.remove('hidden');
    } else {
      el.textContent = `Servidor OK · ${check.users || 0} jogadores cadastrados`;
      el.classList.remove('hidden');
      el.classList.add('ok');
    }
  }

  async _openRanking() {
    this._showScreen('ranking-screen');
    const list = document.getElementById('ranking-list');
    list.innerHTML = '<p class="empty-msg">Carregando...</p>';
    try {
      const rows = await api.getRanking();
      if (!rows.length) {
        list.innerHTML = '<p class="empty-msg">Nenhuma vitória multiplayer ainda. Seja o primeiro!</p>';
        return;
      }
      list.innerHTML = `
        <div class="ranking-header">
          <span>#</span><span>Jogador</span><span>Vitórias MP</span><span>Total</span>
        </div>
      `;
      rows.forEach((r, i) => {
        const row = document.createElement('div');
        const isMe = r.id === this.user?.id;
        row.className = `ranking-row ${i < 3 ? 'top' : ''} ${isMe ? 'me' : ''}`;
        row.innerHTML = `
          <span class="rank-pos">${r.rank}</span>
          <span class="rank-player">
            <span class="rank-avatar" id="ra-${r.id}"></span>
            ${r.username}${isMe ? ' (você)' : ''}
          </span>
          <span class="rank-mp">${r.mpWins}</span>
          <span class="rank-total">${r.wins}</span>
        `;
        list.appendChild(row);
        renderAvatar(document.getElementById(`ra-${r.id}`), r.avatar);
      });
    } catch (e) {
      list.innerHTML = `<p class="auth-error">${e.message}</p>`;
    }
  }

  _bindAll() {
    document.getElementById('save-server-btn').addEventListener('click', () => {
      const url = document.getElementById('server-url').value.trim();
      setServerOrigin(url || null);
      this._checkServer();
      document.getElementById('auth-error').textContent = url
        ? 'Endereço salvo! Tente cadastrar novamente.'
        : 'Usando servidor local.';
    });

    // Auth
    document.querySelectorAll('.auth-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById('login-form').classList.toggle('hidden', tab.dataset.tab !== 'login');
        document.getElementById('register-form').classList.toggle('hidden', tab.dataset.tab !== 'register');
        document.getElementById('auth-error').textContent = '';
      });
    });
    document.getElementById('login-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const data = await api.login(
          document.getElementById('login-user').value.trim(),
          document.getElementById('login-pass').value
        );
        api.setToken(data.token);
        this.user = data;
        this.mp.connect(data.token);
        this._showHub();
      } catch (err) { document.getElementById('auth-error').textContent = err.message; }
    });
    document.getElementById('register-form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const data = await api.register(
          document.getElementById('reg-user').value.trim(),
          document.getElementById('reg-pass').value
        );
        api.setToken(data.token);
        this.user = data;
        this.mp.connect(data.token);
        this._showHub();
      } catch (err) { document.getElementById('auth-error').textContent = err.message; }
    });

    // Hub
    document.getElementById('btn-play').addEventListener('click', () => {
      this._populateTableSelect('solo-table-select');
      this._showScreen('mode-screen');
    });
    document.getElementById('btn-multiplayer').addEventListener('click', () => this._openMultiplayer());
    document.getElementById('btn-friends').addEventListener('click', () => this._openFriends());
    document.getElementById('btn-ranking').addEventListener('click', () => this._openRanking());
    document.getElementById('btn-shop').addEventListener('click', () => this._openShop());
    document.getElementById('btn-profile').addEventListener('click', () => this._openProfile());
    document.getElementById('btn-logout').addEventListener('click', () => {
      api.setToken(null);
      this.user = null;
      this.mp.disconnect();
      this._showScreen('auth-screen');
    });

    // Nav
    document.getElementById('mode-back').addEventListener('click', () => this._showHub());
    document.getElementById('diff-back').addEventListener('click', () => this._showScreen('mode-screen'));
    document.getElementById('career-back').addEventListener('click', () => this._showScreen('mode-screen'));
    document.getElementById('tournament-back').addEventListener('click', () => this._showScreen('mode-screen'));
    document.getElementById('ranking-back').addEventListener('click', () => this._showHub());
    document.getElementById('friends-back').addEventListener('click', () => this._showHub());
    document.getElementById('mp-back').addEventListener('click', () => this._showHub());
    document.getElementById('shop-back').addEventListener('click', () => this._showHub());
    document.getElementById('profile-back').addEventListener('click', () => this._showHub());

    document.querySelectorAll('.mode-card').forEach(card => {
      card.addEventListener('click', () => {
        const mode = card.dataset.mode;
        if (mode === 'quick') this._showScreen('diff-screen');
        else if (mode === 'career') { this._renderCareerList(); this._showScreen('career-screen'); }
        else if (mode === 'tournament') { this._renderTournamentBracket(); this._showScreen('tournament-screen'); }
      });
    });

    document.querySelectorAll('#diff-screen .diff-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#diff-screen .diff-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.difficulty = btn.dataset.diff;
        document.getElementById('quick-start-btn').disabled = false;
      });
    });
    document.getElementById('quick-start-btn').addEventListener('click', () => {
      this.gameMode = 'quick';
      this.isMultiplayer = false;
      this.opponentName = `IA ${DIFFICULTY_NAMES[this.difficulty]}`;
      this.tableId = document.getElementById('solo-table-select').value;
      this.startGame();
    });
    document.getElementById('tournament-start-btn').addEventListener('click', async () => {
      if (this.user.chips < 1000) { alert('Precisa de 1.000 fichas para entrar no torneio!'); return; }
      try {
        this.user = await api.updateProfile({ chips: this.user.chips - 1000 });
        this.gameMode = 'tournament';
        this.isMultiplayer = false;
        this.tournament.reset();
        this.tableId = this.user.activeTable;
        this._startTournamentMatch();
      } catch (e) { alert(e.message); }
    });

    // Friends
    document.getElementById('add-friend-btn').addEventListener('click', () => this._addFriend());

    // Multiplayer
    document.getElementById('mp-create-btn').addEventListener('click', () => this._createMpRoom());
    document.getElementById('mp-join-btn').addEventListener('click', () => this._joinMpRoom());
    document.getElementById('invite-accept').addEventListener('click', () => this._acceptInvite());
    document.getElementById('invite-decline').addEventListener('click', () => {
      document.getElementById('invite-overlay').classList.add('hidden');
      this.pendingInvite = null;
    });

    // Shop tabs
    document.querySelectorAll('.shop-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.shop-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById('shop-cues').classList.toggle('hidden', tab.dataset.shop !== 'cues');
        document.getElementById('shop-tables').classList.toggle('hidden', tab.dataset.shop !== 'tables');
      });
    });

    document.getElementById('save-profile-btn').addEventListener('click', () => this._saveProfile());

    // Game HUD
    document.getElementById('guide-toggle').addEventListener('click', () => {
      this.showGuides = !this.showGuides;
      document.getElementById('guide-toggle').classList.toggle('active', this.showGuides);
    });
    document.getElementById('pause-btn').addEventListener('click', () => this.togglePause());
    document.getElementById('menu-btn').addEventListener('click', () => this.showMenu());
    document.getElementById('resume-btn').addEventListener('click', () => this.togglePause(false));
    document.getElementById('restart-btn').addEventListener('click', () => { this.hideOverlays(); this.startGame(); });
    document.getElementById('quit-btn').addEventListener('click', () => this.showMenu());
    document.getElementById('playagain-btn').addEventListener('click', () => this._onPlayAgain());
    document.getElementById('quit2-btn').addEventListener('click', () => this.showMenu());

    // Canvas controls
    this.canvas.addEventListener('mousedown', e => this._onMouseDown(e));
    this.canvas.addEventListener('mousemove', e => this._onMouseMove(e));
    this.canvas.addEventListener('mouseup', e => this._onMouseUp(e));
    this.canvas.addEventListener('mouseleave', e => this._onMouseUp(e));

    this.canvas.addEventListener('touchstart', e => {
      e.preventDefault();
      const t = e.touches[0];
      this._onMouseDown({ clientX: t.clientX, clientY: t.clientY, button: 0 });
    }, { passive: false });
    this.canvas.addEventListener('touchmove', e => {
      e.preventDefault();
      const t = e.touches[0];
      this._onMouseMove({ clientX: t.clientX, clientY: t.clientY, buttons: this.isPulling ? 1 : 0 });
    }, { passive: false });
    this.canvas.addEventListener('touchend', e => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this._onMouseUp({ clientX: t.clientX, clientY: t.clientY, button: 0 });
    });
    window.addEventListener('keydown', e => {
      if (e.key === 'g' || e.key === 'G') {
        this.showGuides = !this.showGuides;
        document.getElementById('guide-toggle').classList.toggle('active', this.showGuides);
      }
      if (e.key === ' ') { e.preventDefault(); this.togglePause(); }
    });
  }

  _showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    injectIcons();
  }

  _showHub() {
    this._showScreen('hub-screen');
    document.getElementById('hub-username').textContent = this.user.username;
    document.getElementById('hub-chips').textContent = formatChips(this.user.chips);
    document.getElementById('stat-wins').textContent = this.user.wins;
    renderAvatar(document.getElementById('hub-avatar'), this.user.avatar);
  }

  async _refreshUser() {
    this.user = await api.loadUser();
    if (this.user) this._showHub();
  }

  _populateTableSelect(selectId) {
    const sel = document.getElementById(selectId);
    sel.innerHTML = '';
    for (const id of this.user.ownedTables) {
      const t = TABLES[id];
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = `${t.name} — ${t.shop}`;
      if (id === this.user.activeTable) opt.selected = true;
      sel.appendChild(opt);
    }
  }

  async _openFriends() {
    this._showScreen('friends-screen');
    await this._renderFriendsList();
  }

  async _renderFriendsList() {
    const list = document.getElementById('friends-list');
    try {
      const friends = await api.getFriends();
      list.innerHTML = friends.length ? '' : '<p class="empty-msg">Nenhum amigo ainda. Adicione pelo usuário!</p>';
      friends.forEach(f => {
        const row = document.createElement('div');
        row.className = 'friend-row';
        row.innerHTML = `
          <div class="friend-avatar-wrap"><div class="friend-avatar" id="fa-${f.id}"></div></div>
          <span class="friend-name">${f.username}</span>
          <span class="friend-status ${f.online ? 'online' : ''}">${f.online ? 'Online' : 'Offline'}</span>
          <button class="friend-play-btn" data-id="${f.id}" data-name="${f.username}" ${f.online ? '' : 'disabled'}>Desafiar</button>
        `;
        list.appendChild(row);
        renderAvatar(document.getElementById(`fa-${f.id}`), f.avatar);
        if (f.online) {
          row.querySelector('.friend-play-btn').addEventListener('click', () => this._challengeFriend(f.id, f.username));
        }
      });
    } catch (e) { list.innerHTML = `<p class="auth-error">${e.message}</p>`; }
    injectIcons();
  }

  async _addFriend() {
    const username = document.getElementById('add-friend-input').value.trim();
    if (!username) return;
    try {
      await api.addFriend(username);
      document.getElementById('add-friend-input').value = '';
      await this._renderFriendsList();
    } catch (e) { alert(e.message); }
  }

  async _challengeFriend(friendId, name) {
    this._openMultiplayer();
    document.getElementById('mp-friend-select').value = friendId;
    await this._createMpRoom();
  }

  async _openMultiplayer() {
    this._showScreen('multiplayer-screen');
    this._populateTableSelect('mp-table-select');
    const sel = document.getElementById('mp-friend-select');
    sel.innerHTML = '<option value="">— Compartilhar código —</option>';
    try {
      const friends = await api.getFriends();
      friends.filter(f => f.online).forEach(f => {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = f.username;
        sel.appendChild(opt);
      });
    } catch { /* ignore */ }
    document.getElementById('mp-room-info').classList.add('hidden');
    document.getElementById('mp-error').textContent = '';
  }

  async _createMpRoom() {
    try {
      const bet = parseInt(document.getElementById('mp-bet').value, 10) || 0;
      const tableId = document.getElementById('mp-table-select').value;
      const friendId = document.getElementById('mp-friend-select').value || null;
      const room = await api.createRoom(bet, tableId, friendId);
      this.isHost = true;
      this.betAmount = bet;
      this.tableId = tableId;
      this.mp.joinRoom(room.id);
      document.getElementById('mp-room-info').classList.remove('hidden');
      document.getElementById('mp-room-id').textContent = room.id;
      document.getElementById('mp-wait-msg').textContent = 'Aguardando oponente...';
      if (friendId) this.mp.inviteFriend(friendId, room.id);
    } catch (e) { document.getElementById('mp-error').textContent = e.message; }
  }

  _joinMpRoom() {
    const code = document.getElementById('mp-room-code').value.trim().toUpperCase();
    if (!code) return;
    this.isHost = false;
    this.mp.joinRoom(code);
    document.getElementById('mp-room-info').classList.remove('hidden');
    document.getElementById('mp-room-id').textContent = code;
    document.getElementById('mp-wait-msg').textContent = 'Entrando na sala...';
  }

  _acceptInvite() {
    if (!this.pendingInvite) return;
    document.getElementById('invite-overlay').classList.add('hidden');
    this.isHost = false;
    this.betAmount = this.pendingInvite.bet;
    this.tableId = this.pendingInvite.tableId;
    this._showScreen('multiplayer-screen');
    this.mp.joinRoom(this.pendingInvite.roomId);
    this.pendingInvite = null;
  }

  _onMpMessage(msg) {
    switch (msg.type) {
      case 'game_invite':
        this.pendingInvite = msg;
        document.getElementById('invite-msg').textContent =
          `${msg.from} te convidou! Aposta: ${formatChips(msg.bet)} fichas`;
        document.getElementById('invite-overlay').classList.remove('hidden');
        break;
      case 'room_joined':
        this.isHost = msg.isHost;
        this.betAmount = msg.bet;
        this.tableId = msg.tableId;
        document.getElementById('mp-wait-msg').textContent = msg.guest
          ? 'Oponente conectado!' : 'Aguardando oponente...';
        break;
      case 'game_start':
        this.gameMode = 'multiplayer';
        this.isMultiplayer = true;
        if (this.isHost) {
          this.opponentName = msg.guest?.username || 'Oponente';
          this.opponentAvatar = msg.guest?.avatar;
          this.opponentId = msg.guest?.id;
        } else {
          this.opponentName = msg.host?.username || 'Oponente';
          this.opponentAvatar = msg.host?.avatar;
          this.opponentId = msg.host?.id;
        }
        this.startGame();
        break;
      case 'shot':
        if (!this._isMyTurn()) this._shoot(msg.angle, msg.power, true);
        break;
      case 'place_cue':
        if (!this._isMyTurn()) {
          const cue = this.cueBall;
          if (cue) cue.reset(msg.x, msg.y);
        }
        break;
      case 'state_sync':
        this._applyBallState(msg.balls);
        if (msg.rules) Object.assign(this.rules, msg.rules);
        break;
      case 'turn_result':
        this._setMessage(msg.message);
        if (msg.ballInHand && this._isMyTurn()) {
          this.state = 'ball_in_hand';
        } else if (this._isMyTurn()) {
          this.state = 'aiming';
        } else {
          this.state = 'watching';
        }
        this._updateUI();
        break;
      case 'game_over':
        this.state = 'gameover';
        this._showMpGameOver(msg);
        break;
      case 'opponent_left':
        this._setMessage('Oponente saiu da partida.');
        break;
    }
  }

  _openShop() {
    this._showScreen('shop-screen');
    document.getElementById('shop-chips').textContent = formatChips(this.user.chips);
    this._renderShop();
  }

  _renderShop() {
    const cuesEl = document.getElementById('shop-cues');
    const tablesEl = document.getElementById('shop-tables');
    cuesEl.innerHTML = '';
    tablesEl.innerHTML = '';

    Object.values(CUES).forEach(cue => {
      const owned = this.user.ownedCues.includes(cue.id);
      const card = document.createElement('div');
      card.className = `shop-card ${owned ? 'owned' : ''} ${this.user.activeCue === cue.id ? 'active' : ''}`;
      card.innerHTML = `
        <div class="shop-cue-preview" style="background:${cue.color}"></div>
        <span class="shop-item-name">${cue.name}</span>
        <span class="shop-item-desc">${cue.desc}</span>
        <span class="shop-item-price">${owned ? 'Possui' : formatChips(cue.price) + ' fichas'}</span>
        <button class="shop-buy-btn" ${owned && this.user.activeCue === cue.id ? 'disabled' : ''}>
          ${owned ? (this.user.activeCue === cue.id ? 'Equipado' : 'Equipar') : 'Comprar'}
        </button>
      `;
      card.querySelector('.shop-buy-btn').addEventListener('click', () => this._buyItem('cue', cue));
      cuesEl.appendChild(card);
    });

    Object.values(TABLES).forEach(table => {
      const owned = this.user.ownedTables.includes(table.id);
      const card = document.createElement('div');
      card.className = `shop-card ${owned ? 'owned' : ''}`;
      card.innerHTML = `
        <div class="shop-table-preview" style="background:linear-gradient(135deg,${table.felt.dark},${table.felt.light})">
          <span>${table.name}</span>
        </div>
        <span class="shop-item-name">${table.shop}</span>
        <span class="shop-item-desc">${table.desc}</span>
        <span class="shop-item-price">${owned ? 'Possui' : formatChips(table.price) + ' fichas'}</span>
        <button class="shop-buy-btn" ${owned && this.user.activeTable === table.id ? 'disabled' : ''}>
          ${owned ? (this.user.activeTable === table.id ? 'Ativa' : 'Usar') : 'Comprar'}
        </button>
      `;
      card.querySelector('.shop-buy-btn').addEventListener('click', () => this._buyItem('table', table));
      tablesEl.appendChild(card);
    });
  }

  async _buyItem(type, item) {
    const owned = type === 'cue'
      ? this.user.ownedCues.includes(item.id)
      : this.user.ownedTables.includes(item.id);
    try {
      if (!owned) {
        if (this.user.chips < item.price) { alert('Fichas insuficientes!'); return; }
        this.user = await api.buyItem(type, item.id, item.price);
      } else {
        const update = type === 'cue' ? { activeCue: item.id } : { activeTable: item.id };
        this.user = await api.updateProfile(update);
      }
      this._renderShop();
      document.getElementById('shop-chips').textContent = formatChips(this.user.chips);
    } catch (e) { alert(e.message); }
  }

  _openProfile() {
    this._showScreen('profile-screen');
    this.profileDraft = { ...DEFAULT_AVATAR, ...this.user.avatar };
    this._renderProfileOptions();
    renderAvatar(document.getElementById('profile-avatar-preview'), this.profileDraft);
  }

  _renderProfileOptions() {
    const mkColor = (containerId, options, key) => {
      const el = document.getElementById(containerId);
      el.innerHTML = '';
      options.forEach(val => {
        const btn = document.createElement('button');
        btn.className = `color-swatch ${this.profileDraft[key] === val ? 'selected' : ''}`;
        if (key.includes('shirt') || key === 'skin' || key === 'hairColor') btn.style.background = val;
        else btn.textContent = val;
        btn.addEventListener('click', () => {
          this.profileDraft[key] = val;
          this._renderProfileOptions();
          renderAvatar(document.getElementById('profile-avatar-preview'), this.profileDraft);
        });
        el.appendChild(btn);
      });
    };
    mkColor('opt-skin', AVATAR_OPTIONS.skins, 'skin');
    mkColor('opt-hair', AVATAR_OPTIONS.hairs, 'hair');
    mkColor('opt-haircolor', AVATAR_OPTIONS.hairColors, 'hairColor');
    mkColor('opt-hat', AVATAR_OPTIONS.hats, 'hat');
    mkColor('opt-shirt', AVATAR_OPTIONS.shirts, 'shirt');
  }

  async _saveProfile() {
    try {
      this.user = await api.updateProfile({ avatar: this.profileDraft });
      this._showHub();
    } catch (e) { alert(e.message); }
  }

  _renderCareerList() {
    const list = document.getElementById('career-list');
    list.innerHTML = '';
    CAREER_OPPONENTS.forEach(opp => {
      const unlocked = opp.id <= this.user.careerLevel;
      const beaten = opp.id < this.user.careerLevel;
      const card = document.createElement('button');
      card.className = `career-card ${unlocked ? '' : 'locked'} ${beaten ? 'beaten' : ''}`;
      card.disabled = !unlocked;
      card.innerHTML = `
        <div class="career-avatar">${unlocked ? opp.name[0] : '?'}</div>
        <div class="career-info"><span class="career-name">${unlocked ? opp.name : '???'}</span>
        <span class="career-desc">${unlocked ? opp.desc : 'Derrote o anterior'}</span></div>
        <div class="career-meta"><span class="career-prize">${formatChips(opp.prize)} fichas</span></div>`;
      if (unlocked) card.addEventListener('click', () => {
        this.gameMode = 'career';
        this.isMultiplayer = false;
        this.difficulty = opp.difficulty;
        this.opponentName = opp.name;
        this.prizeCoins = opp.prize;
        this.careerOpponentId = opp.id;
        this.tableId = this.user.activeTable;
        this.startGame();
      });
      list.appendChild(card);
    });
  }

  _renderTournamentBracket() {
    document.getElementById('tournament-bracket').innerHTML =
      ['Oitavas', 'Quartas', 'Semi', 'Final'].map(r =>
        `<div class="bracket-round"><span class="bracket-label">${r}</span></div>`
      ).join('');
  }

  _startTournamentMatch() {
    const match = this.tournament.getCurrentMatch();
    if (!match) return;
    this.difficulty = match.difficulty;
    this.opponentName = match.opponent;
    this.startGame();
  }

  _applyCueModifiers() {
    const cue = getCue(this.user?.activeCue || 'standard');
    this.powerMult = cue.powerMult;
    this.guideMult = cue.guideMult;
    this.renderer.setCue(cue);
  }

  _createSmoke() {
    const container = document.getElementById('smoke-container');
    for (let i = 0; i < 12; i++) {
      const p = document.createElement('div');
      p.className = 'smoke-particle';
      const size = 60 + Math.random() * 100;
      p.style.cssText = `width:${size}px;height:${size}px;left:${Math.random()*100}%;bottom:-10%;animation-duration:${15+Math.random()*20}s;animation-delay:${Math.random()*15}s`;
      container.appendChild(p);
    }
  }

  _resize() {
    const area = document.querySelector('.game-area');
    if (!area?.clientWidth) return;
    const size = getTableSize(area.clientWidth, area.clientHeight);
    this.renderer.resize(size.width, size.height);
    if (this.table) {
      this.table = new Table(size.width, size.height);
      this.physics = new PhysicsEngine(this.table);
      if (this.ai) this.ai.physics = this.physics;
    }
  }

  startGame() {
    this._showScreen('game-screen');
    injectIcons();
    this._applyCueModifiers();
    this.renderer.setTableTheme(this.tableId);

    const area = document.querySelector('.game-area');
    const size = getTableSize(area.clientWidth, area.clientHeight);
    this.renderer.resize(size.width, size.height);
    this.table = new Table(size.width, size.height);
    this.physics = new PhysicsEngine(this.table);

    if (!this.isMultiplayer) {
      this.ai = new AIPlayer(this.difficulty, this.physics);
    }

    this.balls = createAllBalls(this.table);
    this.rules.reset();
    this.state = 'aiming';
    this.isPulling = false;
    this._placingBall = false;
    this.aimPower = 0;
    this.showGuides = true;
    document.getElementById('guide-toggle').classList.add('active');

    const t = getTable(this.tableId);
    document.getElementById('table-name-badge').textContent = `${t.shop} · ${t.name}`;
    document.getElementById('p1-name').textContent = this.user.username;
    document.getElementById('p2-name').textContent = this.opponentName;
    renderAvatar(document.getElementById('p1-avatar'), this.user.avatar);
    renderAvatar(document.getElementById('p2-avatar'), this.opponentAvatar || DEFAULT_AVATAR);

    const betEl = document.getElementById('bet-display');
    if (this.betAmount > 0) {
      betEl.textContent = `Aposta: ${formatChips(this.betAmount)}`;
      betEl.classList.remove('hidden');
    } else betEl.classList.add('hidden');

    if (this.isMultiplayer && !this.isHost) {
      this.rules.currentPlayer = 'ai';
      this.state = 'watching';
      this._setMessage(`Aguardando ${this.opponentName} quebrar...`);
    } else {
      this._setMessage('Clique esquerdo na mesa, afaste o mouse e solte para tacar!');
    }
    this._updateUI();
  }

  showMenu() {
    this.hideOverlays();
    if (this.isMultiplayer) this.mp.disconnect();
    this.isMultiplayer = false;
    this.table = null;
    this._refreshUser();
  }

  togglePause(force) {
    if (['menu', 'gameover'].includes(this.state)) return;
    const overlay = document.getElementById('pause-overlay');
    if (force === false || overlay.classList.contains('hidden')) {
      overlay.classList.remove('hidden');
      this._prevState = this.state;
      this.state = 'paused';
    } else {
      overlay.classList.add('hidden');
      this.state = this._prevState || 'aiming';
    }
    injectIcons();
  }

  hideOverlays() {
    ['pause-overlay', 'gameover-overlay', 'invite-overlay'].forEach(id =>
      document.getElementById(id).classList.add('hidden'));
    document.getElementById('gameover-reward')?.classList.add('hidden');
  }

  get cueBall() { return this.balls.find(b => b.id === 0); }

  _isMyTurn() {
    if (!this.isMultiplayer) return this.rules.currentPlayer === 'player';
    return (this.isHost && this.rules.currentPlayer === 'player') ||
           (!this.isHost && this.rules.currentPlayer === 'ai');
  }

  _getCanvasPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    return new Vec2(e.clientX - rect.left, e.clientY - rect.top);
  }

  _updateAimFromMouse(pos) {
    const cue = this.cueBall;
    if (!cue || cue.pocketed) return;
    this.aimAngle = Vec2.angle(cue.pos, pos);
  }

  _updatePowerFromPull(pos) {
    const cue = this.cueBall;
    if (!cue) return;
    // Força = distância do mouse à bola branca (simples e intuitivo)
    const dist = Vec2.distance(cue.pos, pos);
    this.aimPower = clamp((dist - 20) * 0.65, 0, this.maxPower);
  }

  _onMouseDown(e) {
    if (e.button !== 0) return;
    if (!this._isMyTurn()) return;
    const pos = this._getCanvasPos(e);

    if (this.state === 'ball_in_hand') {
      this._placeCueBall(pos);
      this._placingBall = true;
      return;
    }

    if (this.state !== 'aiming') return;

    this.isPulling = true;
    this.aimPower = 0;
    this._updateAimFromMouse(pos);
  }

  _onMouseMove(e) {
    const pos = this._getCanvasPos(e);
    const cue = this.cueBall;
    if (!cue || cue.pocketed) return;

    if (this.state === 'ball_in_hand' && (e.buttons === 1 || this._placingBall)) {
      this._placeCueBall(pos);
      return;
    }

    if (this.state === 'aiming' && this._isMyTurn()) {
      this._updateAimFromMouse(pos);
      if (this.isPulling) this._updatePowerFromPull(pos);
    }
  }

  _onMouseUp(e) {
    if (e.button !== 0) return;

    if (this.state === 'ball_in_hand' && this._placingBall) {
      this._placingBall = false;
      this.state = 'aiming';
      if (this.isMultiplayer) this.mp.sendPlaceCue(this.cueBall.pos.x, this.cueBall.pos.y);
      this._setMessage('Posição definida. Clique, afaste e solte para tacar!');
      return;
    }

    if (!this.isPulling) return;
    this.isPulling = false;

    if (this.state === 'aiming' && this.aimPower >= this.minShotPower) {
      this._shoot(this.aimAngle, this.aimPower);
    } else if (this.aimPower > 0) {
      this._setMessage('Afaste mais o mouse da bola para dar força!');
    }
    this.aimPower = 0;
  }

  _placeCueBall(pos) {
    const cue = this.cueBall;
    const pa = this.table.playArea;
    let x = clamp(pos.x, pa.left + BALL_RADIUS, pa.right - BALL_RADIUS);
    let y = clamp(pos.y, pa.top + BALL_RADIUS, pa.bottom - BALL_RADIUS);
    for (const ball of this.balls) {
      if (ball.pocketed || ball.id === 0) continue;
      if (Vec2.distance(new Vec2(x, y), ball.pos) < BALL_RADIUS * 2.5) return;
    }
    if (this.rules.phase === 'break') {
      x = clamp(x, pa.left + BALL_RADIUS, pa.left + pa.width * 0.25 - BALL_RADIUS);
    }
    cue.reset(x, y);
  }

  _shoot(angle, power, remote = false) {
    const cue = this.cueBall;
    if (!cue || cue.pocketed) return;
    const shotPower = power * this.powerMult * this.velocityScale;
    cue.vel = Vec2.fromAngle(angle, shotPower);
    this.state = 'shooting';
    if (!remote) {
      this.rules.onShotStart();
      this.pocketedThisShot = [];
      this.firstHitThisShot = null;
      if (this.isMultiplayer) this.mp.sendShot(angle, shotPower);
    }
    this._trackCollisions();
  }

  _trackCollisions() {
    this._collisionCheck = () => {
      const cue = this.cueBall;
      if (!cue || cue.pocketed) return;
      for (const ball of this.balls) {
        if (ball.pocketed || ball.id === 0) continue;
        if (Vec2.distance(cue.pos, ball.pos) < BALL_RADIUS * 2.1 && cue.vel.length() > 0.5) {
          if (this.firstHitThisShot === null) {
            this.firstHitThisShot = ball.id;
            this.rules.onBallHit(ball.id);
          }
        }
      }
    };
  }

  _serializeBalls() {
    return this.balls.map(b => ({
      id: b.id, x: b.pos.x, y: b.pos.y, vx: b.vel.x, vy: b.vel.y, pocketed: b.pocketed,
    }));
  }

  _applyBallState(data) {
    for (const d of data) {
      const ball = this.balls.find(b => b.id === d.id);
      if (!ball) continue;
      ball.pos.set(d.x, d.y);
      ball.vel.set(d.vx, d.vy);
      ball.pocketed = d.pocketed;
    }
  }

  _aiTurn() {
    this.state = 'ai_thinking';
    const group = this.rules.getCurrentGroup('ai');
    this.ai.startThinking(this.balls, this.cueBall, group, this._canShootEight('ai'));
    this._setMessage(`${this.opponentName} está mirando...`);
    this._updateUI();
  }

  _executeAIShot() {
    const shot = this.ai.getShot();
    if (!shot) { this.state = 'aiming'; return; }
    this._shoot(shot.angle, shot.power);
  }

  _canShootEight(player) {
    if (this.rules.phase !== 'playing') return false;
    const group = this.rules.getCurrentGroup(player);
    if (!group) return false;
    return this.balls.filter(b => !b.pocketed && getBallGroup(b.id) === group).length === 0;
  }

  _onAllStopped() {
    for (const ball of this.balls) {
      if (ball.pocketed && !this.pocketedThisShot.includes(ball.id)) {
        this.pocketedThisShot.push(ball.id);
        this.rules.onBallPocketed(ball.id);
      }
    }
    if (this.firstHitThisShot !== null) this.rules.firstBallHit = this.firstHitThisShot;

    if (this.isMultiplayer && !this.isHost) {
      this.state = 'watching';
      return;
    }

    const result = this.rules.evaluateTurn(this.balls);

    if (this.isMultiplayer && this.isHost) {
      const currentPlayerId = this.rules.currentPlayer === 'player'
        ? this.user.id : this.mp.opponent?.id;
      this.mp.sendStateSync(this._serializeBalls(), {
        phase: this.rules.phase,
        currentPlayer: this.rules.currentPlayer,
        playerGroup: this.rules.playerGroup,
        aiGroup: this.rules.aiGroup,
      }, currentPlayerId);
      this.mp.sendTurnResult({
        message: result.message,
        currentPlayerId,
        continuePlay: result.continuePlay,
        ballInHand: result.foul && result.ballInHand,
      });
    }

    if (result.gameOver) {
      this.state = 'gameover';
      if (this.isMultiplayer && this.isHost) {
        const winnerId = result.winner === 'player' ? this.user.id : this.opponentId;
        const winnerName = result.winner === 'player' ? this.user.username : this.opponentName;
        this.mp.sendGameOver(winnerId, winnerName);
      }
      this._showGameOver(result);
      return;
    }

    if (result.foul && result.ballInHand) {
      this._handleBallInHand(result.message);
      return;
    }

    this._setMessage(result.message);
    if (result.continuePlay) {
      if (!this.isMultiplayer && this.rules.currentPlayer === 'ai') setTimeout(() => this._aiTurn(), 800);
      else this.state = this._isMyTurn() ? 'aiming' : 'watching';
    } else {
      if (!this.isMultiplayer && this.rules.currentPlayer === 'ai') setTimeout(() => this._aiTurn(), 1000);
      else this.state = this._isMyTurn() ? 'aiming' : 'watching';
    }
    this._updateUI();
  }

  _handleBallInHand(message) {
    const cue = this.cueBall;
    if (cue?.pocketed) {
      const pa = this.table.playArea;
      cue.pocketed = false;
      cue.reset(pa.left + pa.width * 0.25, pa.top + pa.height / 2);
    }
    this._setMessage(message + ' Clique para reposicionar a bola branca.');
    if (this._isMyTurn()) this.state = 'ball_in_hand';
    else if (!this.isMultiplayer) { this._aiPlaceCueBall(); setTimeout(() => this._aiTurn(), 1000); }
    else this.state = 'watching';
    this._updateUI();
  }

  _aiPlaceCueBall() {
    const cue = this.cueBall;
    const pa = this.table.playArea;
    cue.reset(pa.left + pa.width * 0.25, pa.top + pa.height / 2);
  }

  async _showGameOver(result) {
    const overlay = document.getElementById('gameover-overlay');
    const title = document.getElementById('gameover-title');
    const msg = document.getElementById('gameover-msg');
    const reward = document.getElementById('gameover-reward');

    if (result.winner === 'player') {
      title.textContent = 'VITÓRIA!';
      msg.textContent = `Você venceu ${this.opponentName}!`;
      let chips = 0;
      if (this.gameMode === 'career') {
        chips = this.prizeCoins;
        if (this.careerOpponentId === this.user.careerLevel) {
          await api.updateProfile({ careerLevel: this.user.careerLevel + 1, chips: this.user.chips + chips, wins: this.user.wins + 1 });
        } else {
          await api.updateProfile({ chips: this.user.chips + chips, wins: this.user.wins + 1 });
        }
      } else if (this.gameMode === 'tournament') {
        this.tournament.onWin();
        if (this.tournament.won) {
          chips = 5000;
          await api.updateProfile({ chips: this.user.chips + chips, tournamentsWon: (this.user.tournamentsWon || 0) + 1, wins: this.user.wins + 1 });
          msg.textContent = 'Campeão do torneio!';
        }
      } else if (!this.isMultiplayer) {
        chips = 50;
        await api.updateProfile({ chips: this.user.chips + chips, wins: this.user.wins + 1 });
      }
      if (chips > 0) {
        reward.textContent = `+${formatChips(chips)} fichas`;
        reward.classList.remove('hidden');
      }
    } else {
      title.textContent = 'DERROTA';
      msg.textContent = `${this.opponentName} venceu!`;
      await api.updateProfile({ losses: (this.user.losses || 0) + 1 });
      if (this.gameMode === 'tournament') this.tournament.onLoss();
    }

    await this._refreshUser();
    overlay.classList.remove('hidden');
  }

  _showMpGameOver(msg) {
    const won = msg.winnerId === this.user.id;
    document.getElementById('gameover-title').textContent = won ? 'VITÓRIA!' : 'DERROTA';
    document.getElementById('gameover-msg').textContent = won
      ? `Você ganhou${msg.bet ? ` ${formatChips(msg.bet * 2)} fichas` : ''}!`
      : `${msg.winnerName} venceu!`;
    document.getElementById('gameover-overlay').classList.remove('hidden');
    this._refreshUser();
  }

  _onPlayAgain() {
    this.hideOverlays();
    if (this.isMultiplayer) { this.showMenu(); return; }
    if (this.gameMode === 'tournament' && !this.tournament.eliminated && !this.tournament.won) {
      this._startTournamentMatch();
    } else {
      this.startGame();
    }
  }

  _setMessage(msg) { document.getElementById('message-box').textContent = msg; }

  _updateUI() {
    const turnEl = document.getElementById('turn-indicator');
    if (this._isMyTurn()) {
      turnEl.textContent = 'Sua vez';
      turnEl.className = 'turn-badge player-turn';
    } else {
      turnEl.textContent = `Vez: ${this.opponentName}`;
      turnEl.className = 'turn-badge ai-turn';
    }
    const groupEl = document.getElementById('group-indicator');
    if (this.rules.phase === 'open') groupEl.textContent = 'Mesa aberta';
    else if (this.rules.playerGroup) {
      const g = this.rules.getCurrentGroup('player');
      groupEl.textContent = g === 'solids' ? 'Suas: Lisas' : 'Suas: Listradas';
    } else groupEl.textContent = 'Quebra';
    document.getElementById('ball-count').textContent =
      `Bolas: ${this.balls.filter(b => !b.pocketed && b.id !== 0).length}`;
  }

  _loop(timestamp) {
    const dt = Math.min((timestamp - this.lastTime) / 1000, 0.05);
    this.lastTime = timestamp;
    if (!['menu', 'paused', 'gameover'].includes(this.state)) this._update(dt);
    this._render();
    requestAnimationFrame(t => this._loop(t));
  }

  _update(dt) {
    if (this.state === 'shooting') {
      this.physics.update(this.balls, dt);
      if (this._collisionCheck) this._collisionCheck();
      for (const ball of this.balls) {
        if (ball.pocketed && !this.pocketedThisShot.includes(ball.id)) {
          this.pocketedThisShot.push(ball.id);
          this.rules.onBallPocketed(ball.id);
        }
      }
      if (this.physics.areAllStopped(this.balls)) {
        this.state = 'waiting';
        setTimeout(() => this._onAllStopped(), 300);
      }
    }
    if (this.state === 'ai_thinking' && this.ai?.update(dt)) this._executeAIShot();
  }

  _render() {
    if (!this.table) return;
    this.renderer.clear();
    this.renderer.drawTable(this.table);
    this.renderer.drawCoffeeShopDecor(this.table);
    this.renderer.drawBalls(this.balls);
    const cue = this.cueBall;
    if (!cue || cue.pocketed) return;
    if (this._isMyTurn() && this.state === 'aiming') {
      if (this.showGuides) {
        const previewPower = (this.isPulling ? this.aimPower : 40) * this.powerMult * this.velocityScale;
        this.renderer.drawAimGuide(cue, this.aimAngle, previewPower, this.physics, this.balls);
      }
      if (this.isPulling) {
        this.renderer.drawPowerMeter(cue, this.aimAngle, this.aimPower, this.maxPower);
      }
      this.renderer.drawCueStick(cue, this.aimAngle, this.isPulling ? this.aimPower : 8, this.maxPower);
    }
    if (this.state === 'ai_thinking' && this.ai?.plannedShot) {
      const s = this.ai.plannedShot;
      this.renderer.drawCueStick(cue, s.angle, s.power, this.maxPower);
      if (this.showGuides) this.renderer.drawAimGuide(cue, s.angle, s.power, this.physics, this.balls);
    }
  }
}

new Game();
