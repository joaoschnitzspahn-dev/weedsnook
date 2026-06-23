import { Vec2, randomRange, degToRad } from './vector.js';
import { getBallGroup, SOLIDS, STRIPES } from './balls.js';

/** IA com 3 níveis de dificuldade */
export class AIPlayer {
  constructor(difficulty, physics) {
    this.difficulty = difficulty;
    this.physics = physics;
    this.thinkingTime = this._getThinkingTime();
    this.thinkTimer = 0;
    this.isThinking = false;
    this.plannedShot = null;
  }

  _getThinkingTime() {
    switch (this.difficulty) {
      case 'easy': return 1500;
      case 'medium': return 2000;
      case 'hard': return 2500;
      default: return 2000;
    }
  }

  _getAccuracy() {
    switch (this.difficulty) {
      case 'easy': return degToRad(randomRange(8, 18));
      case 'medium': return degToRad(randomRange(2, 6));
      case 'hard': return degToRad(randomRange(0.3, 1.5));
      default: return degToRad(5);
    }
  }

  _getPowerVariance() {
    switch (this.difficulty) {
      case 'easy': return 0.35;
      case 'medium': return 0.15;
      case 'hard': return 0.05;
      default: return 0.2;
    }
  }

  _getMissChance() {
    switch (this.difficulty) {
      case 'easy': return 0.45;
      case 'medium': return 0.18;
      case 'hard': return 0.05;
      default: return 0.2;
    }
  }

  startThinking(balls, cueBall, playerGroup, canShootEight) {
    this.isThinking = true;
    this.thinkTimer = this.thinkingTime;
    this.plannedShot = this._planShot(balls, cueBall, playerGroup, canShootEight);
  }

  update(dt) {
    if (!this.isThinking) return false;
    this.thinkTimer -= dt * 1000;
    return this.thinkTimer <= 0;
  }

  getShot() {
    this.isThinking = false;
    if (!this.plannedShot) {
      return this._randomShot();
    }

    const shot = { ...this.plannedShot };

    // Chance de errar completamente (fácil)
    if (Math.random() < this._getMissChance()) {
      shot.angle += randomRange(-0.4, 0.4);
      shot.power *= randomRange(0.5, 1.5);
      return shot;
    }

    // Erro de precisão
    const accuracy = this._getAccuracy();
    shot.angle += randomRange(-accuracy, accuracy);

    // Variação de força
    const powerVar = this._getPowerVariance();
    shot.power *= 1 + randomRange(-powerVar, powerVar);
    shot.power = Math.max(15, Math.min(95, shot.power));

    return shot;
  }

  _planShot(balls, cueBall, playerGroup, canShootEight) {
    const activeBalls = balls.filter(b => !b.pocketed && b.id !== 0);
    const pockets = this.physics.table.pockets;

    let candidates = [];

    // Determinar bolas alvo válidas
    let targetBalls;
    if (canShootEight) {
      targetBalls = activeBalls.filter(b => b.id === 8);
    } else if (playerGroup) {
      targetBalls = activeBalls.filter(b => getBallGroup(b.id) === playerGroup);
    } else {
      targetBalls = activeBalls.filter(b => b.id !== 8);
    }

    if (targetBalls.length === 0) {
      targetBalls = activeBalls.filter(b => b.id !== 8);
    }

    for (const target of targetBalls) {
      for (const pocket of pockets) {
        const shot = this._evaluateShot(cueBall, target, pocket, balls);
        if (shot) candidates.push(shot);
      }

      // Tentar bank shot (médio e difícil)
      if (this.difficulty !== 'easy') {
        for (const pocket of pockets) {
          const bankShot = this._evaluateBankShot(cueBall, target, pocket, balls);
          if (bankShot) candidates.push(bankShot);
        }
      }
    }

    if (candidates.length === 0) {
      return this._planSafetyShot(balls, cueBall, targetBalls);
    }

    // Ordenar por score
    candidates.sort((a, b) => b.score - a.score);

    // Fácil: às vezes escolhe tiro ruim
    if (this.difficulty === 'easy' && Math.random() < 0.4) {
      const badIdx = Math.floor(randomRange(candidates.length * 0.5, candidates.length - 1));
      return candidates[Math.min(badIdx, candidates.length - 1)];
    }

    // Médio: top 3
    if (this.difficulty === 'medium') {
      const topN = Math.min(3, candidates.length);
      return candidates[Math.floor(Math.random() * topN)];
    }

    // Difícil: melhor tiro
    return candidates[0];
  }

  _evaluateShot(cueBall, target, pocket, balls) {
    const toPocket = Vec2.sub(new Vec2(pocket.x, pocket.y), target.pos);
    const dist = toPocket.length();
    if (dist < 1) return null;
    toPocket.normalize();

    const ghostPos = Vec2.sub(target.pos, Vec2.scale(toPocket, target.radius * 2));
    const toGhost = Vec2.sub(ghostPos, cueBall.pos);
    const cueDist = toGhost.length();
    if (cueDist < 1) return null;

    const angle = Math.atan2(toGhost.y, toGhost.x);

    if (!this.physics.isLineClear(cueBall.pos, ghostPos, balls, [0, target.id])) {
      return null;
    }

    if (!this.physics.isLineClear(target.pos, new Vec2(pocket.x, pocket.y), balls, [0, target.id])) {
      return null;
    }

    const power = clamp(cueDist * 0.22 + dist * 0.18, 25, 90);
    const score = 1000 - cueDist - dist * 0.5;

    return { angle, power, score, targetId: target.id };
  }

  _evaluateBankShot(cueBall, target, pocket, balls) {
    const pa = this.physics.table.playArea;
    const cushions = [
      { x: pa.left, axis: 'x', dir: 1 },
      { x: pa.right, axis: 'x', dir: -1 },
      { y: pa.top, axis: 'y', dir: 1 },
      { y: pa.bottom, axis: 'y', dir: -1 },
    ];

    for (const cushion of cushions) {
      let reflectX = target.pos.x;
      let reflectY = target.pos.y;

      if (cushion.axis === 'x') {
        reflectX = 2 * cushion.x - target.pos.x;
      } else {
        reflectY = 2 * cushion.y - target.pos.y;
      }

      const toPocket = Vec2.sub(new Vec2(pocket.x, pocket.y), new Vec2(reflectX, reflectY));
      const dist = toPocket.length();
      if (dist < 1) continue;
      toPocket.normalize();

      const ghostPos = Vec2.sub(target.pos, Vec2.scale(toPocket, target.radius * 2));
      const toGhost = Vec2.sub(ghostPos, cueBall.pos);
      const cueDist = toGhost.length();
      if (cueDist < 1) continue;

      if (!this.physics.isLineClear(cueBall.pos, ghostPos, balls, [0, target.id])) continue;

      const angle = Math.atan2(toGhost.y, toGhost.x);
      const power = clamp(cueDist * 0.28 + dist * 0.22, 35, 95);
      const score = 600 - cueDist - dist * 0.8;

      return { angle, power, score, targetId: target.id, bank: true };
    }
    return null;
  }

  _planSafetyShot(balls, cueBall, targetBalls) {
    if (targetBalls.length === 0) return this._randomShot();

    const target = targetBalls[Math.floor(Math.random() * targetBalls.length)];
    const angle = Vec2.angle(cueBall.pos, target.pos);
    const dist = Vec2.distance(cueBall.pos, target.pos);

    return {
      angle: angle + randomRange(-0.1, 0.1),
      power: clamp(dist * 0.18, 20, 70),
      score: 0,
      targetId: target.id,
    };
  }

  _randomShot() {
    return {
      angle: randomRange(0, Math.PI * 2),
      power: randomRange(25, 75),
      score: 0,
    };
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export const DIFFICULTY_NAMES = {
  easy: 'Fácil',
  medium: 'Médio',
  hard: 'Difícil',
};

export const DIFFICULTY_MESSAGES = {
  easy: 'O cara tá mais chapado que focado...',
  medium: 'Joga bem, mas às vezes vacila.',
  hard: 'Hustler profissional — veio pra ganhar!',
};
