import { Vec2, clamp } from './vector.js';
import { BALL_RADIUS, BALL_DIAMETER } from './balls.js';

/** Configuração da mesa de sinuca */
export class Table {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.railWidth = 28;
    this.pocketRadius = 22;

    const pad = this.railWidth + BALL_RADIUS;
    this.playArea = {
      left: pad,
      top: pad,
      right: width - pad,
      bottom: height - pad,
      width: width - pad * 2,
      height: height - pad * 2,
    };

    // Spots padrão
    this.headSpot = new Vec2(
      this.playArea.left + this.playArea.width * 0.25,
      this.playArea.top + this.playArea.height / 2
    );
    this.footSpot = new Vec2(
      this.playArea.left + this.playArea.width * 0.75,
      this.playArea.top + this.playArea.height / 2
    );

    this.pockets = this._createPockets();
    this.cushions = this._createCushions();
  }

  _createPockets() {
    const pa = this.playArea;
    const inset = 6;
    return [
      { x: pa.left - inset, y: pa.top - inset },
      { x: pa.left + pa.width / 2, y: pa.top - inset * 1.5 },
      { x: pa.right + inset, y: pa.top - inset },
      { x: pa.left - inset, y: pa.bottom + inset },
      { x: pa.left + pa.width / 2, y: pa.bottom + inset * 1.5 },
      { x: pa.right + inset, y: pa.bottom + inset },
    ];
  }

  _createCushions() {
    const pa = this.playArea;
    const pr = this.pocketRadius * 0.85;
    const midX = pa.left + pa.width / 2;
    const midY = pa.top + pa.height / 2;

    return [
      // Top
      { x1: pa.left + pr, y1: pa.top, x2: midX - pr * 0.6, y2: pa.top, normal: new Vec2(0, 1) },
      { x1: midX + pr * 0.6, y1: pa.top, x2: pa.right - pr, y2: pa.top, normal: new Vec2(0, 1) },
      // Bottom
      { x1: pa.left + pr, y1: pa.bottom, x2: midX - pr * 0.6, y2: pa.bottom, normal: new Vec2(0, -1) },
      { x1: midX + pr * 0.6, y1: pa.bottom, x2: pa.right - pr, y2: pa.bottom, normal: new Vec2(0, -1) },
      // Left
      { x1: pa.left, y1: pa.top + pr, x2: pa.left, y2: midY - pr * 0.6, normal: new Vec2(1, 0) },
      { x1: pa.left, y1: midY + pr * 0.6, x2: pa.left, y2: pa.bottom - pr, normal: new Vec2(1, 0) },
      // Right
      { x1: pa.right, y1: pa.top + pr, x2: pa.right, y2: midY - pr * 0.6, normal: new Vec2(-1, 0) },
      { x1: pa.right, y1: midY + pr * 0.6, x2: pa.right, y2: pa.bottom - pr, normal: new Vec2(-1, 0) },
    ];
  }
}

/** Motor de física de sinuca — calibrado para tacadas responsivas */
export class PhysicsEngine {
  constructor(table) {
    this.table = table;
    this.friction = 0.992;
    this.cushionRestitution = 0.85;
    this.ballRestitution = 0.97;
    this.minVelocity = 0.12;
    this.subSteps = 10;
  }

  update(balls, dt) {
    const subDt = dt / this.subSteps;

    for (let step = 0; step < this.subSteps; step++) {
      for (const ball of balls) {
        if (ball.pocketed) continue;
        ball.pos.x += ball.vel.x * subDt;
        ball.pos.y += ball.vel.y * subDt;
      }

      this._resolveBallCollisions(balls);
      this._resolveCushionCollisions(balls);
      this._checkPockets(balls);
    }

    for (const ball of balls) {
      if (ball.pocketed) continue;
      ball.vel.scale(this.friction);
      if (ball.vel.length() < this.minVelocity) {
        ball.vel.set(0, 0);
      }
    }
  }

  _resolveBallCollisions(balls) {
    const active = balls.filter(b => !b.pocketed);
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        this._collideBalls(active[i], active[j]);
      }
    }
  }

  _collideBalls(a, b) {
    const dx = b.pos.x - a.pos.x;
    const dy = b.pos.y - a.pos.y;
    const distSq = dx * dx + dy * dy;
    const minDist = a.radius + b.radius;

    if (distSq >= minDist * minDist || distSq < 1e-10) return;

    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;

    const overlap = minDist - dist;
    const totalMass = a.mass + b.mass;
    a.pos.x -= nx * overlap * (b.mass / totalMass);
    a.pos.y -= ny * overlap * (a.mass / totalMass);
    b.pos.x += nx * overlap * (a.mass / totalMass);
    b.pos.y += ny * overlap * (a.mass / totalMass);

    const dvx = a.vel.x - b.vel.x;
    const dvy = a.vel.y - b.vel.y;
    const dvn = dvx * nx + dvy * ny;

    if (dvn <= 0) return;

    const restitution = this.ballRestitution;
    const impulse = (1 + restitution) * dvn / (1 / a.mass + 1 / b.mass);

    a.vel.x -= impulse * nx / a.mass;
    a.vel.y -= impulse * ny / a.mass;
    b.vel.x += impulse * nx / b.mass;
    b.vel.y += impulse * ny / b.mass;
  }

  _resolveCushionCollisions(balls) {
    const pa = this.table.playArea;
    for (const ball of balls) {
      if (ball.pocketed) continue;

      // Paredes simples com reflexão
      if (ball.pos.x - ball.radius < pa.left) {
        ball.pos.x = pa.left + ball.radius;
        ball.vel.x = Math.abs(ball.vel.x) * this.cushionRestitution;
      }
      if (ball.pos.x + ball.radius > pa.right) {
        ball.pos.x = pa.right - ball.radius;
        ball.vel.x = -Math.abs(ball.vel.x) * this.cushionRestitution;
      }
      if (ball.pos.y - ball.radius < pa.top) {
        ball.pos.y = pa.top + ball.radius;
        ball.vel.y = Math.abs(ball.vel.y) * this.cushionRestitution;
      }
      if (ball.pos.y + ball.radius > pa.bottom) {
        ball.pos.y = pa.bottom - ball.radius;
        ball.vel.y = -Math.abs(ball.vel.y) * this.cushionRestitution;
      }
    }
  }

  _checkPockets(balls) {
    for (const ball of balls) {
      if (ball.pocketed) continue;
      for (const pocket of this.table.pockets) {
        const dx = ball.pos.x - pocket.x;
        const dy = ball.pos.y - pocket.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < this.table.pocketRadius - ball.radius * 0.3) {
          ball.pocketed = true;
          ball.vel.set(0, 0);
          break;
        }
      }
    }
  }

  areAllStopped(balls) {
    return balls.every(b => b.pocketed || !b.isMoving());
  }

  /** Simula trajetória para guias de direção */
  predictPath(cueBall, angle, power, balls, maxBounces = 3) {
    const points = [{ x: cueBall.pos.x, y: cueBall.pos.y }];
    let pos = cueBall.pos.clone();
    let vel = Vec2.fromAngle(angle, power);
    const pa = this.table.playArea;
    const otherBalls = balls.filter(b => !b.pocketed && b.id !== 0);

    for (let step = 0; step < 500; step++) {
      pos.x += vel.x * 0.5;
      pos.y += vel.y * 0.5;

      // Colisão com bolas
      for (const ball of otherBalls) {
        const dx = ball.pos.x - pos.x;
        const dy = ball.pos.y - pos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < BALL_DIAMETER) {
          points.push({ x: pos.x, y: pos.y, hit: ball.id });
          return points;
        }
      }

      // Colisão com tabelas
      let bounced = false;
      if (pos.x - BALL_RADIUS < pa.left) {
        pos.x = pa.left + BALL_RADIUS;
        vel.x = Math.abs(vel.x) * this.cushionRestitution;
        bounced = true;
      }
      if (pos.x + BALL_RADIUS > pa.right) {
        pos.x = pa.right - BALL_RADIUS;
        vel.x = -Math.abs(vel.x) * this.cushionRestitution;
        bounced = true;
      }
      if (pos.y - BALL_RADIUS < pa.top) {
        pos.y = pa.top + BALL_RADIUS;
        vel.y = Math.abs(vel.y) * this.cushionRestitution;
        bounced = true;
      }
      if (pos.y + BALL_RADIUS > pa.bottom) {
        pos.y = pa.bottom - BALL_RADIUS;
        vel.y = -Math.abs(vel.y) * this.cushionRestitution;
        bounced = true;
      }

      vel.scale(this.friction);

      if (step % 4 === 0) {
        points.push({ x: pos.x, y: pos.y });
      }

      if (vel.length() < 0.5) break;
      if (bounced) maxBounces--;
      if (maxBounces < 0) break;
    }

    return points;
  }

  /** Calcula ghost ball position para acertar alvo */
  ghostBallPosition(cuePos, targetPos, ballRadius = BALL_RADIUS) {
    const dir = Vec2.sub(targetPos, cuePos).normalize();
    return Vec2.sub(targetPos, Vec2.scale(dir, ballRadius * 2));
  }

  /** Verifica se tiro é possível (sem obstáculos) */
  isLineClear(from, to, balls, ignoreIds = []) {
    const dir = Vec2.sub(to, from);
    const dist = dir.length();
    dir.normalize();

    for (const ball of balls) {
      if (ball.pocketed || ignoreIds.includes(ball.id)) continue;
      const toBall = Vec2.sub(ball.pos, from);
      const proj = toBall.dot(dir);
      if (proj < 0 || proj > dist) continue;
      const perpDist = Math.abs(toBall.cross(dir));
      if (perpDist < ball.radius * 2 - 0.5) return false;
    }
    return true;
  }
}

export function getTableSize(canvasW, canvasH) {
  const ratio = 2.0;
  let w = canvasW * 0.95;
  let h = w / ratio;
  if (h > canvasH * 0.92) {
    h = canvasH * 0.92;
    w = h * ratio;
  }
  return { width: Math.floor(w), height: Math.floor(h) };
}
