import { getWsUrl } from './config.js';

export class MultiplayerClient {
  constructor(onMessage) {
    this.onMessage = onMessage;
    this.ws = null;
    this.connected = false;
    this.roomId = null;
    this.isHost = false;
    this.opponent = null;
  }

  connect(token) {
    this.ws = new WebSocket(getWsUrl());
    this.ws.onopen = () => {
      this.ws.send(JSON.stringify({ type: 'auth', token }));
    };
    this.ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === 'auth_ok') this.connected = true;
      this.onMessage(msg);
    };
    this.ws.onclose = () => { this.connected = false; };
    this.ws.onerror = () => { this.connected = false; };
  }

  disconnect() {
    if (this.ws) { this.ws.close(); this.ws = null; }
    this.connected = false;
    this.roomId = null;
  }

  send(msg) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg));
  }

  inviteFriend(friendId, roomId) {
    this.send({ type: 'invite_friend', friendId, roomId });
  }

  joinRoom(roomId) {
    this.roomId = roomId;
    this.send({ type: 'join_room', roomId });
  }

  sendShot(angle, power) {
    this.send({ type: 'shot', angle, power });
  }

  sendPlaceCue(x, y) {
    this.send({ type: 'place_cue', x, y });
  }

  sendStateSync(balls, rules, currentPlayerId) {
    this.send({ type: 'state_sync', balls, rules, currentPlayerId });
  }

  sendTurnResult(data) {
    this.send({ type: 'turn_result', ...data });
  }

  sendGameOver(winnerId, winnerName) {
    this.send({ type: 'game_over', winnerId, winnerName });
  }
}
