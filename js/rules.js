import { getBallGroup, SOLIDS, STRIPES } from './balls.js';

/** Regras oficiais simplificadas do 8-ball */
export class RulesEngine {
  constructor() {
    this.reset();
  }

  reset() {
    this.phase = 'break'; // break, open, playing, gameover
    this.currentPlayer = 'player'; // player | ai
    this.playerGroup = null;
    this.aiGroup = null;
    this.foul = false;
    this.foulReason = '';
    this.winner = null;
    this.ballsPocketedThisTurn = [];
    this.cueBallPocketed = false;
    this.firstBallHit = null;
    this.breakCompleted = false;
    this.consecutiveShots = 0;
  }

  get opponent() {
    return this.currentPlayer === 'player' ? 'ai' : 'player';
  }

  getCurrentGroup(player) {
    return player === 'player' ? this.playerGroup : this.aiGroup;
  }

  setGroup(player, group) {
    if (player === 'player') this.playerGroup = group;
    else this.aiGroup = group;
    this.phase = 'playing';
  }

  onShotStart() {
    this.ballsPocketedThisTurn = [];
    this.cueBallPocketed = false;
    this.firstBallHit = null;
    this.foul = false;
    this.foulReason = '';
  }

  onBallPocketed(ballId) {
    this.ballsPocketedThisTurn.push(ballId);
    if (ballId === 0) this.cueBallPocketed = true;
  }

  onBallHit(ballId) {
    if (this.firstBallHit === null && ballId !== 0) {
      this.firstBallHit = ballId;
    }
  }

  evaluateTurn(balls) {
    const player = this.currentPlayer;
    const group = this.getCurrentGroup(player);
    const pocketed = this.ballsPocketedThisTurn.filter(id => id !== 0);
    const pocketedSolids = pocketed.filter(id => SOLIDS.includes(id));
    const pocketedStripes = pocketed.filter(id => STRIPES.includes(id));
    const pocketedEight = pocketed.includes(8);
    const activeBalls = balls.filter(b => !b.pocketed && b.id !== 0 && b.id !== 8);
    const activeGroup = group
      ? activeBalls.filter(b => getBallGroup(b.id) === group)
      : activeBalls;

    let message = '';
    let continuePlay = false;

    // Quebra
    if (this.phase === 'break') {
      return this._evaluateBreak(pocketed, pocketedEight);
    }

    // Faltas
    if (this.cueBallPocketed) {
      this.foul = true;
      this.foulReason = 'Bola branca encaçapada!';
      message = 'Falta! Bola branca na caçapa.';
      return this._handleFoul(message);
    }

    if (this.firstBallHit === null && pocketed.length === 0) {
      this.foul = true;
      this.foulReason = 'Nenhuma bola acertada!';
      message = 'Falta! Não acertou nenhuma bola.';
      return this._handleFoul(message);
    }

    // Fase aberta — definir grupos
    if (this.phase === 'open') {
      if (pocketedEight) {
        this.foul = true;
        this.foulReason = 'Bola 8 encaçapada na abertura!';
        this.winner = this.opponent;
        this.phase = 'gameover';
        return { message: 'Bola 8 na abertura! Você perdeu.', gameOver: true, winner: this.opponent };
      }

      if (pocketedSolids.length > 0 && pocketedStripes.length === 0) {
        this._assignGroups(player, 'solids');
        message = player === 'player' ? 'Suas bolas: Lisas (1-7)' : 'IA ficou com as listradas';
        continuePlay = true;
      } else if (pocketedStripes.length > 0 && pocketedSolids.length === 0) {
        this._assignGroups(player, 'stripes');
        message = player === 'player' ? 'Suas bolas: Listradas (9-15)' : 'IA ficou com as lisas';
        continuePlay = true;
      } else if (pocketed.length > 0) {
        this.phase = 'open';
        message = 'Mesa ainda aberta — encaçape um tipo de bola.';
        continuePlay = pocketed.length > 0;
      } else {
        message = 'Nenhuma bola encaçapada. Vez do adversário.';
      }

      if (!continuePlay) {
        this._switchTurn();
      }
      return { message, continuePlay, gameOver: false };
    }

    // Jogo em andamento
    if (this.phase === 'playing') {
      // Bola 8 encaçapada
      if (pocketedEight) {
        if (activeGroup.length > 0) {
          this.winner = this.opponent;
          this.phase = 'gameover';
          return {
            message: 'Bola 8 encaçapada antes da hora! Você perdeu.',
            gameOver: true,
            winner: this.opponent,
          };
        }
        this.winner = player;
        this.phase = 'gameover';
        return {
          message: player === 'player' ? '☕ Bola 8! Você ganhou no coffee shop!' : 'A IA encaçapou a 8 e venceu...',
          gameOver: true,
          winner: player,
        };
      }

      // Verificar se acertou bola errada
      if (this.firstBallHit !== null && group) {
        const hitGroup = getBallGroup(this.firstBallHit);
        if (hitGroup && hitGroup !== group && this.firstBallHit !== 8) {
          this.foul = true;
          this.foulReason = 'Acertou bola adversária primeiro!';
          message = 'Falta! Acertou a bola errada primeiro.';
          return this._handleFoul(message);
        }
      }

      // Encaçapou bola adversária
      const wrongPocketed = pocketed.filter(id => {
        const g = getBallGroup(id);
        return g && g !== group;
      });
      if (wrongPocketed.length > 0) {
        this.foul = true;
        this.foulReason = 'Encaçapou bola adversária!';
        message = 'Falta! Encaçapou bola do adversário.';
        return this._handleFoul(message);
      }

      const ownPocketed = pocketed.filter(id => getBallGroup(id) === group);
      if (ownPocketed.length > 0) {
        message = `${ownPocketed.length} bola(s) encaçapada(s)! Continue jogando.`;
        continuePlay = true;
      } else if (pocketed.length === 0) {
        message = 'Nenhuma bola encaçapada. Vez do adversário.';
        this._switchTurn();
      } else {
        this._switchTurn();
      }

      return { message, continuePlay, gameOver: false };
    }

    return { message: '', continuePlay: false, gameOver: false };
  }

  _evaluateBreak(pocketed, pocketedEight) {
    if (pocketedEight) {
      this.winner = this.opponent;
      this.phase = 'gameover';
      return {
        message: 'Bola 8 na quebra! Você perde.',
        gameOver: true,
        winner: this.opponent,
      };
    }

    this.breakCompleted = true;
    this.phase = 'open';

    if (pocketed.length >= 1) {
      const solids = pocketed.filter(id => SOLIDS.includes(id));
      const stripes = pocketed.filter(id => STRIPES.includes(id));

      if (solids.length > 0 && stripes.length === 0) {
        this._assignGroups(this.currentPlayer, 'solids');
        return { message: 'Quebra boa! Suas bolas: Lisas.', continuePlay: true, gameOver: false };
      }
      if (stripes.length > 0 && solids.length === 0) {
        this._assignGroups(this.currentPlayer, 'stripes');
        return { message: 'Quebra boa! Suas bolas: Listradas.', continuePlay: true, gameOver: false };
      }
      return { message: 'Quebra válida! Mesa aberta.', continuePlay: true, gameOver: false };
    }

    this._switchTurn();
    return { message: 'Quebra sem encaçapar. Vez do adversário.', continuePlay: false, gameOver: false };
  }

  _assignGroups(player, group) {
    if (player === 'player') {
      this.playerGroup = group;
      this.aiGroup = group === 'solids' ? 'stripes' : 'solids';
    } else {
      this.aiGroup = group;
      this.playerGroup = group === 'solids' ? 'stripes' : 'solids';
    }
    this.phase = 'playing';
  }

  _handleFoul(message) {
    this._switchTurn();
    return { message, continuePlay: false, gameOver: false, foul: true, ballInHand: true };
  }

  _switchTurn() {
    this.currentPlayer = this.opponent;
    this.consecutiveShots = 0;
  }

  canShootEight(player, balls) {
    if (this.phase !== 'playing') return false;
    const group = this.getCurrentGroup(player);
    if (!group) return false;
    const remaining = balls.filter(b => !b.pocketed && getBallGroup(b.id) === group);
    return remaining.length === 0;
  }

  getGroupLabel(player) {
    const group = this.getCurrentGroup(player);
    if (!group) return 'Abertos';
    return group === 'solids' ? 'Lisas (1-7)' : 'Listradas (9-15)';
  }
}
