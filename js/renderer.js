import { Vec2 } from './vector.js';
import { BALL_COLORS } from './balls.js';
import { getTable } from './catalog.js';

/** Renderizador com feltro realista e mesa de sinuca */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.feltPattern = null;
    this.tableTheme = getTable('amsterdam');
    this.cueColor = '#8b6914';
    this.cuePower = null;
    this._createFeltTexture();
  }

  setTableTheme(themeId) {
    this.tableTheme = getTable(themeId);
    this._createFeltTexture();
  }

  setCue(cue) {
    this.cueColor = cue?.color || '#8b6914';
    this.cuePower = cue?.power || null;
  }

  resize(width, height) {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = width * dpr;
    this.canvas.height = height * dpr;
    this.canvas.style.width = width + 'px';
    this.canvas.style.height = height + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = width;
    this.height = height;
  }

  _createFeltTexture() {
    const t = this.tableTheme;
    const size = 256;
    const offscreen = document.createElement('canvas');
    offscreen.width = size;
    offscreen.height = size;
    const ctx = offscreen.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, t.felt.dark);
    grad.addColorStop(0.5, t.felt.mid);
    grad.addColorStop(1, t.felt.light);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const imageData = ctx.getImageData(0, 0, size, size);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 20;
      data[i] = clamp(data[i] + noise, 0, 255);
      data[i + 1] = clamp(data[i + 1] + noise, 0, 255);
      data[i + 2] = clamp(data[i + 2] + noise, 0, 255);
    }
    ctx.putImageData(imageData, 0, 0);

    ctx.strokeStyle = 'rgba(0,0,0,0.05)';
    ctx.lineWidth = 0.5;
    for (let i = 0; i < 100; i++) {
      const y = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + (Math.random() - 0.5) * 5);
      ctx.stroke();
    }

    this.feltPattern = this.ctx.createPattern(offscreen, 'repeat');
  }

  clear() {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  drawTable(table) {
    const ctx = this.ctx;
    const { width, height, railWidth, playArea, pockets } = table;
    const t = this.tableTheme;
    const w = t.wood;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 50;
    ctx.shadowOffsetY = 12;

    const woodGrad = ctx.createLinearGradient(0, 0, width, height);
    woodGrad.addColorStop(0, w.light);
    woodGrad.addColorStop(0.25, w.mid);
    woodGrad.addColorStop(0.5, w.light);
    woodGrad.addColorStop(0.75, w.mid);
    woodGrad.addColorStop(1, w.dark);
    ctx.fillStyle = woodGrad;
    ctx.beginPath();
    this._roundRect(ctx, 0, 0, width, height, 12);
    ctx.fill();
    ctx.restore();

    // Borda metálica moderna
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    this._roundRect(ctx, 3, 3, width - 6, height - 6, 10);
    ctx.stroke();
    ctx.restore();

    // Inner rail
    const cushionGrad = ctx.createLinearGradient(0, 0, 0, height);
    cushionGrad.addColorStop(0, t.rail);
    cushionGrad.addColorStop(0.5, t.felt.dark);
    cushionGrad.addColorStop(1, t.rail);
    ctx.fillStyle = cushionGrad;
    ctx.beginPath();
    this._roundRect(ctx, railWidth * 0.25, railWidth * 0.25, width - railWidth * 0.5, height - railWidth * 0.5, 6);
    ctx.fill();

    // Accent neon strip
    ctx.strokeStyle = t.neon + '33';
    ctx.lineWidth = 1;
    ctx.beginPath();
    this._roundRect(ctx, railWidth * 0.35, railWidth * 0.35, width - railWidth * 0.7, height - railWidth * 0.7, 4);
    ctx.stroke();

    // Feltro
    ctx.save();
    ctx.beginPath();
    ctx.rect(playArea.left - 4, playArea.top - 4, playArea.width + 8, playArea.height + 8);
    ctx.clip();

    if (this.feltPattern) {
      ctx.fillStyle = this.feltPattern;
    } else {
      ctx.fillStyle = '#2d6a4f';
    }
    ctx.fillRect(playArea.left - 4, playArea.top - 4, playArea.width + 8, playArea.height + 8);

    // Iluminação do feltro (spotlight do coffee shop)
    const lightGrad = ctx.createRadialGradient(
      playArea.left + playArea.width * 0.5,
      playArea.top + playArea.height * 0.4,
      0,
      playArea.left + playArea.width * 0.5,
      playArea.top + playArea.height * 0.5,
      playArea.width * 0.7
    );
    lightGrad.addColorStop(0, 'rgba(255,255,255,0.08)');
    lightGrad.addColorStop(0.5, 'rgba(255,255,255,0.02)');
    lightGrad.addColorStop(1, 'rgba(0,0,0,0.15)');
    ctx.fillStyle = lightGrad;
    ctx.fillRect(playArea.left, playArea.top, playArea.width, playArea.height);
    ctx.restore();

    // Linha de cabeceira (head string)
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    const headLineX = playArea.left + playArea.width * 0.25;
    ctx.moveTo(headLineX, playArea.top + 10);
    ctx.lineTo(headLineX, playArea.bottom - 10);
    ctx.stroke();
    ctx.setLineDash([]);

    // Marca do foot spot
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.arc(table.footSpot.x, table.footSpot.y, 3, 0, Math.PI * 2);
    ctx.fill();

    // Caçapas
    for (const pocket of pockets) {
      this._drawPocket(pocket.x, pocket.y, table.pocketRadius);
    }

    // Diamantes nas laterais
    this._drawDiamonds(table);
  }

  _drawPocket(x, y, radius) {
    const ctx = this.ctx;
    ctx.save();

    // Buraco escuro
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, '#000000');
    grad.addColorStop(0.6, '#0a0a0a');
    grad.addColorStop(0.85, '#2d1f14');
    grad.addColorStop(1, '#5c3a1e');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Borda de couro
    ctx.strokeStyle = '#3d2314';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  _drawDiamonds(table) {
    const ctx = this.ctx;
    const pa = table.playArea;
    const rw = table.railWidth;
    const count = 7;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';

    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const x = pa.left + pa.width * t;
      // Top
      this._drawDiamond(ctx, x, pa.top - rw * 0.45, 4);
      // Bottom
      this._drawDiamond(ctx, x, pa.bottom + rw * 0.45, 4);
    }
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const y = pa.top + pa.height * t;
      this._drawDiamond(ctx, pa.left - rw * 0.45, y, 4);
      this._drawDiamond(ctx, pa.right + rw * 0.45, y, 4);
    }
  }

  _drawDiamond(ctx, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-size / 2, -size / 2, size, size);
    ctx.restore();
  }

  drawBalls(balls) {
    const sorted = [...balls].filter(b => !b.pocketed).sort((a, b) => a.pos.y - b.pos.y);
    for (const ball of sorted) {
      this._drawBall(ball);
    }
  }

  _drawBall(ball) {
    const ctx = this.ctx;
    const { x, y } = ball.pos;
    const r = ball.radius;
    const info = BALL_COLORS[ball.id];

    ctx.save();

    // Sombra 3D no feltro
    const shadowGrad = ctx.createRadialGradient(x + 3, y + 5, 0, x + 3, y + 5, r * 1.4);
    shadowGrad.addColorStop(0, 'rgba(0,0,0,0.45)');
    shadowGrad.addColorStop(0.6, 'rgba(0,0,0,0.15)');
    shadowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(x + 3, y + 5, r * 1.1, r * 0.55, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Clip para esfera
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();

    if (ball.id === 0) {
      // Bola branca 3D
      const base = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x + r * 0.1, y + r * 0.15, r * 1.1);
      base.addColorStop(0, '#ffffff');
      base.addColorStop(0.45, '#f0f0ea');
      base.addColorStop(0.75, '#d8d8d0');
      base.addColorStop(1, '#a8a8a0');
      ctx.fillStyle = base;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    } else if (ball.id === 8) {
      const base = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.05, x + r * 0.1, y + r * 0.1, r * 1.1);
      base.addColorStop(0, '#444');
      base.addColorStop(0.5, '#1a1a1a');
      base.addColorStop(1, '#000');
      ctx.fillStyle = base;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    } else {
      // Cor base com shading esférico
      const base = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.02, x + r * 0.15, y + r * 0.2, r * 1.15);
      base.addColorStop(0, this._lighten(info.color, 55));
      base.addColorStop(0.35, info.color);
      base.addColorStop(0.7, this._darken(info.color, 25));
      base.addColorStop(1, this._darken(info.color, 55));
      ctx.fillStyle = base;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);

      // Listras com volume
      if (info.stripe) {
        ctx.fillStyle = '#f8f8f2';
        ctx.fillRect(x - r, y - r * 0.38, r * 2, r * 0.76);
        // Sombra na faixa
        const stripeShade = ctx.createLinearGradient(x, y - r * 0.38, x, y + r * 0.38);
        stripeShade.addColorStop(0, 'rgba(0,0,0,0.12)');
        stripeShade.addColorStop(0.5, 'rgba(255,255,255,0)');
        stripeShade.addColorStop(1, 'rgba(0,0,0,0.18)');
        ctx.fillStyle = stripeShade;
        ctx.fillRect(x - r, y - r * 0.38, r * 2, r * 0.76);
      }
    }

    ctx.restore();

    // Círculo branco do número (estilo bola real)
    if (ball.id !== 0) {
      ctx.save();
      const patchR = r * 0.42;
      const patchGrad = ctx.createRadialGradient(x - patchR * 0.2, y - patchR * 0.25, 0, x, y, patchR);
      patchGrad.addColorStop(0, '#ffffff');
      patchGrad.addColorStop(0.8, '#e8e8e0');
      patchGrad.addColorStop(1, '#ccc');
      ctx.fillStyle = patchGrad;
      ctx.beginPath();
      ctx.arc(x, y, patchR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = info.stripe || ball.id === 8 ? '#111' : this._darken(info.color, 40);
      ctx.font = `bold ${r * 0.55}px Outfit, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ball.id.toString(), x, y + 1);
      ctx.restore();
    }

    // Brilho especular principal
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    const spec = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x - r * 0.2, y - r * 0.25, r * 0.5);
    spec.addColorStop(0, 'rgba(255,255,255,0.85)');
    spec.addColorStop(0.3, 'rgba(255,255,255,0.25)');
    spec.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spec;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    // Reflexo secundário inferior
    const spec2 = ctx.createRadialGradient(x + r * 0.3, y + r * 0.35, 0, x + r * 0.3, y + r * 0.35, r * 0.35);
    spec2.addColorStop(0, 'rgba(255,255,255,0.12)');
    spec2.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spec2;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();

    // Borda sutil
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.arc(x, y, r - 0.3, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawCueStick(cueBall, angle, power, maxPower) {
    const ctx = this.ctx;
    const stickLen = 300;
    const pullBack = (power / maxPower) * 90 + 8;

    const tipX = cueBall.pos.x - Math.cos(angle) * (cueBall.radius + 4 + pullBack);
    const tipY = cueBall.pos.y - Math.sin(angle) * (cueBall.radius + 4 + pullBack);
    const endX = tipX - Math.cos(angle) * stickLen;
    const endY = tipY - Math.sin(angle) * stickLen;

    ctx.save();
    ctx.lineCap = 'round';

    const grad = ctx.createLinearGradient(tipX, tipY, endX, endY);
    grad.addColorStop(0, this.cueColor);
    grad.addColorStop(0.3, this._darkenHex(this.cueColor, 30));
    grad.addColorStop(0.7, '#3d2314');
    grad.addColorStop(1, '#1a0e08');

    ctx.strokeStyle = grad;
    ctx.lineWidth = 7;
    ctx.shadowColor = this.cuePower === 'fire' ? '#ffd70088' : 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = this.cuePower === 'fire' ? 12 : 6;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#3d8bfd';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawPowerMeter(cueBall, angle, power, maxPower) {
    const ctx = this.ctx;
    const pct = power / maxPower;
    const barLen = 120;
    const startX = cueBall.pos.x - Math.cos(angle) * (cueBall.radius + 20);
    const startY = cueBall.pos.y - Math.sin(angle) * (cueBall.radius + 20);
    const endX = startX - Math.cos(angle) * barLen;
    const endY = startY - Math.sin(angle) * barLen;
    const fillX = startX - Math.cos(angle) * barLen * pct;
    const fillY = startY - Math.sin(angle) * barLen * pct;

    ctx.save();
    ctx.lineCap = 'round';

    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    const powerGrad = ctx.createLinearGradient(startX, startY, endX, endY);
    powerGrad.addColorStop(0, '#39ff14');
    powerGrad.addColorStop(0.5, '#ffcc00');
    powerGrad.addColorStop(1, '#ff3333');
    ctx.strokeStyle = powerGrad;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(fillX, fillY);
    ctx.stroke();

    ctx.restore();
  }

  drawAimGuide(cueBall, angle, power, physics, balls, showGhost = true) {
    const ctx = this.ctx;
    const path = physics.predictPath(cueBall, angle, power, balls);

    if (path.length < 2) return;

    // Linha de mira principal
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(path[0].x, path[0].y);
    for (let i = 1; i < path.length; i++) {
      ctx.lineTo(path[i].x, path[i].y);
      if (path[i].hit !== undefined) break;
    }
    ctx.stroke();

    // Ponto de impacto
    const last = path[path.length - 1];
    if (last.hit !== undefined) {
      const target = balls.find(b => b.id === last.hit);
      if (target) {
        // Ghost ball
        if (showGhost) {
          const ghost = physics.ghostBallPosition(cueBall.pos, target.pos);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(ghost.x, ghost.y, cueBall.radius, 0, Math.PI * 2);
          ctx.stroke();

          // Linha de saída da bola alvo
          const hitAngle = Vec2.angle(ghost, target.pos);
          ctx.strokeStyle = 'rgba(57, 255, 20, 0.4)';
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(target.pos.x, target.pos.y);
          ctx.lineTo(
            target.pos.x + Math.cos(hitAngle) * 80,
            target.pos.y + Math.sin(hitAngle) * 80
          );
          ctx.stroke();
        }

        // Marcador de impacto
        ctx.fillStyle = 'rgba(57, 255, 20, 0.6)';
        ctx.beginPath();
        ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.setLineDash([]);
    ctx.restore();
  }

  drawCoffeeShopDecor(table) {
    const ctx = this.ctx;
    const pa = table.playArea;
    const t = this.tableTheme;
    ctx.save();
    ctx.font = '600 10px Outfit, sans-serif';
    ctx.fillStyle = t.neon + '18';
    ctx.textAlign = 'center';
    ctx.fillText(`${t.shop.toUpperCase()} · ${t.name}, ${t.country}`, pa.left + pa.width / 2, pa.top + 20);
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  _lighten(hex, amount) {
    const num = parseInt(hex.replace('#', ''), 16);
    const r = Math.min(255, (num >> 16) + amount);
    const g = Math.min(255, ((num >> 8) & 0xff) + amount);
    const b = Math.min(255, (num & 0xff) + amount);
    return `rgb(${r},${g},${b})`;
  }

  _darken(hex, amount) {
    const num = parseInt(hex.replace('#', ''), 16);
    const r = Math.max(0, (num >> 16) - amount);
    const g = Math.max(0, ((num >> 8) & 0xff) - amount);
    const b = Math.max(0, (num & 0xff) - amount);
    return `rgb(${r},${g},${b})`;
  }

  _darkenHex(hex, amount) {
    const num = parseInt(hex.replace('#', ''), 16);
    const r = Math.max(0, (num >> 16) - amount);
    const g = Math.max(0, ((num >> 8) & 0xff) - amount);
    const b = Math.max(0, (num & 0xff) - amount);
    return `rgb(${r},${g},${b})`;
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
