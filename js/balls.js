import { Vec2, clamp } from './vector.js';

/** Definições das bolas de sinuca 8-ball */
export const BALL_RADIUS = 12;
export const BALL_DIAMETER = BALL_RADIUS * 2;

export const BALL_COLORS = {
  0:  { color: '#f5f5f0', stripe: false, name: 'Branca' },
  1:  { color: '#f5d000', stripe: false, name: 'Amarela' },
  2:  { color: '#0044cc', stripe: false, name: 'Azul' },
  3:  { color: '#cc0000', stripe: false, name: 'Vermelha' },
  4:  { color: '#6600aa', stripe: false, name: 'Roxa' },
  5:  { color: '#ff6600', stripe: false, name: 'Laranja' },
  6:  { color: '#006633', stripe: false, name: 'Verde' },
  7:  { color: '#880000', stripe: false, name: 'Vermelho escuro' },
  8:  { color: '#111111', stripe: false, name: '8' },
  9:  { color: '#f5d000', stripe: true, name: 'Amarela listrada' },
  10: { color: '#0044cc', stripe: true, name: 'Azul listrada' },
  11: { color: '#cc0000', stripe: true, name: 'Vermelha listrada' },
  12: { color: '#6600aa', stripe: true, name: 'Roxa listrada' },
  13: { color: '#ff6600', stripe: true, name: 'Laranja listrada' },
  14: { color: '#006633', stripe: true, name: 'Verde listrada' },
  15: { color: '#880000', stripe: true, name: 'Vermelho escuro listrada' },
};

export const SOLIDS = [1, 2, 3, 4, 5, 6, 7];
export const STRIPES = [9, 10, 11, 12, 13, 14, 15];

export class Ball {
  constructor(id, x, y) {
    this.id = id;
    this.pos = new Vec2(x, y);
    this.vel = new Vec2(0, 0);
    this.radius = BALL_RADIUS;
    this.mass = 1;
    this.pocketed = false;
    this.spin = 0;
    const info = BALL_COLORS[id];
    this.color = info.color;
    this.stripe = info.stripe;
    this.name = info.name;
  }

  isMoving(threshold = 0.05) {
    return this.vel.length() > threshold;
  }

  reset(x, y) {
    this.pos.set(x, y);
    this.vel.set(0, 0);
    this.pocketed = false;
    this.spin = 0;
  }
}

/** Posições iniciais padrão (triângulo) */
export function createRackPositions(footSpotX, footSpotY, spacing) {
  const positions = [];
  const rows = [
    [1],
    [10, 2],
    [11, 8, 3],
    [12, 13, 14, 4],
    [15, 6, 7, 5, 9],
  ];

  let rowIdx = 0;
  for (const row of rows) {
    const rowY = footSpotY + rowIdx * spacing * Math.sin(Math.PI / 3);
    const rowWidth = (row.length - 1) * spacing;
    const startX = footSpotX - rowWidth / 2;

    row.forEach((ballId, colIdx) => {
      positions.push({
        id: ballId,
        x: startX + colIdx * spacing,
        y: rowY,
      });
    });
    rowIdx++;
  }
  return positions;
}

export function createAllBalls(table) {
  const balls = [];
  const spacing = BALL_DIAMETER * 1.002;

  // Bola branca (cue ball)
  balls.push(new Ball(0, table.headSpot.x, table.headSpot.y));

  // Rack
  const rackPos = createRackPositions(table.footSpot.x, table.footSpot.y, spacing);
  for (const p of rackPos) {
    balls.push(new Ball(p.id, p.x, p.y));
  }

  return balls;
}

export function getBallGroup(id) {
  if (id === 0 || id === 8) return null;
  if (SOLIDS.includes(id)) return 'solids';
  if (STRIPES.includes(id)) return 'stripes';
  return null;
}
