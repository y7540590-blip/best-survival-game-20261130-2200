// Embervale — everything the eye sees. Canvas 2D, all art drawn from shapes:
// no image files, no fonts loaded, nothing fetched. The renderer only reads
// state; it never changes it.
import { WORLD_W, WORLD_H, TILE, VIEW_W, VIEW_H } from './config.js';
import { NODE_KINDS } from './world.js';

const GRASS_A = '#5d8a46';
const GRASS_B = '#547e3f';
const DIRT = '#8a6b48';
const WATER = '#3f6f8e';
const WATER_EDGE = '#5b8cae';

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.grass = this._makeGrassTile();
    // Reused every frame for the night veil: creating a canvas per frame
    // would churn memory and stutter the game.
    this.veil = document.createElement('canvas');
    this.veil.width = VIEW_W;
    this.veil.height = VIEW_H;
  }

  _makeGrassTile() {
    // A small offscreen tile of mottled grass, stamped across the world.
    const c = document.createElement('canvas');
    c.width = TILE * 2;
    c.height = TILE * 2;
    const g = c.getContext('2d');
    g.fillStyle = GRASS_A;
    g.fillRect(0, 0, TILE * 2, TILE * 2);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = Math.random() < 0.5 ? GRASS_B : '#6a9a52';
      g.globalAlpha = 0.25 + Math.random() * 0.35;
      const x = Math.random() * TILE * 2;
      const y = Math.random() * TILE * 2;
      g.fillRect(x, y, 2 + Math.random() * 4, 2 + Math.random() * 3);
    }
    g.globalAlpha = 1;
    return c;
  }

  draw(game) {
    const ctx = this.ctx;
    const { world, player, wolves, fires, shelters, floats } = game;
    const camX = clamp(player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    const camY = clamp(player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(-camX, -camY);
    this._drawGround(ctx, camX, camY);
    this._drawPond(ctx, world, game.time);
    for (const s of shelters) this._drawShelter(ctx, s);
    for (const f of fires) this._drawFirePit(ctx, f, game.time);
    for (const n of world.nodes) this._drawNode(ctx, n, game.time);
    for (const w of wolves) if (!w.dead) this._drawWolf(ctx, w);
    this._drawPlayer(ctx, player);
    for (const f of floats) this._drawFloatText(ctx, f);
    ctx.restore();
    this._drawLighting(ctx, game, camX, camY);
    if (world.raining) this._drawRain(ctx, world.rainStreaks(camX, camY, VIEW_W, VIEW_H, game.lastDt));
  }

  _drawGround(ctx, camX, camY) {
    const x0 = Math.max(0, Math.floor(camX / (TILE * 2)) * TILE * 2);
    const y0 = Math.max(0, Math.floor(camY / (TILE * 2)) * TILE * 2);
    const x1 = Math.min(WORLD_W, camX + VIEW_W + TILE * 2);
    const y1 = Math.min(WORLD_H, camY + VIEW_H + TILE * 2);
    for (let y = y0; y < y1; y += TILE * 2) {
      for (let x = x0; x < x1; x += TILE * 2) {
        ctx.drawImage(this.grass, x, y);
      }
    }
    // World edge: a dark tree line so the map reads as an island of wilds.
    ctx.fillStyle = '#3d5a30';
    ctx.fillRect(0, 0, WORLD_W, 26);
    ctx.fillRect(0, WORLD_H - 26, WORLD_W, 26);
    ctx.fillRect(0, 0, 26, WORLD_H);
    ctx.fillRect(WORLD_W - 26, 0, 26, WORLD_H);
  }

  _drawPond(ctx, world, time) {
    const p = world.pond;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.r, p.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = WATER;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = WATER_EDGE;
    ctx.stroke();
    // Slow shimmer rings.
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const rr = p.r * (0.3 + 0.2 * i) + Math.sin(time * 0.7 + i * 2.1) * 6;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rr, rr * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  _drawNode(ctx, n, time) {
    if (n.kind === NODE_KINDS.TREE) {
      if (n.hits <= 0) {
        // A stump where a tree stood.
        ctx.fillStyle = '#6b4a2a';
        ctx.beginPath();
        ctx.ellipse(n.x, n.y, 14, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      const sway = Math.sin(time * 1.1 + n.sway) * 3;
      ctx.fillStyle = '#5a3d22';
      ctx.fillRect(n.x - 5, n.y - 6, 10, 26);
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath();
      ctx.arc(n.x + sway, n.y - 26, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a7d33';
      ctx.beginPath();
      ctx.arc(n.x + sway - 8, n.y - 38, 18, 0, Math.PI * 2);
      ctx.fill();
      // Hits left show as cracks in the trunk.
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3 - n.hits; i++) {
        ctx.beginPath();
        ctx.moveTo(n.x - 4 + i * 3, n.y + 2);
        ctx.lineTo(n.x - 2 + i * 3, n.y + 14);
        ctx.stroke();
      }
    } else if (n.kind === NODE_KINDS.ROCK) {
      if (n.hits <= 0) return; // mined out completely
      const s = 16 + n.hits * 3;
      ctx.fillStyle = '#7d7d84';
      ctx.beginPath();
      ctx.moveTo(n.x - s, n.y + s * 0.6);
      ctx.lineTo(n.x - s * 0.5, n.y - s);
      ctx.lineTo(n.x + s * 0.6, n.y - s * 0.7);
      ctx.lineTo(n.x + s, n.y + s * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#9a9aa2';
      ctx.beginPath();
      ctx.moveTo(n.x - s * 0.5, n.y - s);
      ctx.lineTo(n.x + s * 0.6, n.y - s * 0.7);
      ctx.lineTo(n.x + s * 0.2, n.y - s * 0.2);
      ctx.lineTo(n.x - s * 0.2, n.y - s * 0.3);
      ctx.closePath();
      ctx.fill();
    } else {
      // Berry bush: green mound, red dots while it holds berries.
      ctx.fillStyle = '#2c5a24';
      ctx.beginPath();
      ctx.arc(n.x, n.y, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f7a30';
      ctx.beginPath();
      ctx.arc(n.x - 8, n.y - 6, 12, 0, Math.PI * 2);
      ctx.arc(n.x + 9, n.y - 4, 11, 0, Math.PI * 2);
      ctx.fill();
      if (n.berries > 0) {
        ctx.fillStyle = '#e04040';
        const spots = [[-8, -4], [6, -10], [10, 4], [-2, 6], [0, -12]];
        for (let i = 0; i < n.berries && i < spots.length; i++) {
          ctx.beginPath();
          ctx.arc(n.x + spots[i][0], n.y + spots[i][1], 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  _drawFirePit(ctx, f, time) {
    ctx.fillStyle = '#6b6b72';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y + 8, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a4a50';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y + 6, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Logs crossed under the flame.
    ctx.strokeStyle = '#5a3d22';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(f.x - 12, f.y + 4);
    ctx.lineTo(f.x + 12, f.y + 10);
    ctx.moveTo(f.x + 12, f.y + 4);
    ctx.lineTo(f.x - 12, f.y + 10);
    ctx.stroke();
    // Flame: three licking tongues, flickering with time.
    const fl = 1 + Math.sin(time * 9 + f.flicker) * 0.15 + Math.sin(time * 23 + f.flicker * 2) * 0.08;
    this._flame(ctx, f.x, f.y + 4, 16 * fl, '#ff7a1a');
    this._flame(ctx, f.x, f.y + 4, 10 * fl, '#ffc21a');
    this._flame(ctx, f.x, f.y + 4, 5 * fl, '#fff3b0');
  }

  _flame(ctx, x, y, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - h * 0.55, y);
    ctx.quadraticCurveTo(x - h * 0.3, y - h * 0.7, x, y - h);
    ctx.quadraticCurveTo(x + h * 0.3, y - h * 0.7, x + h * 0.55, y);
    ctx.closePath();
    ctx.fill();
  }

  _drawShelter(ctx, s) {
    // A lean-to: two crossed poles and a hide roof.
    ctx.strokeStyle = '#5a3d22';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(s.x - 26, s.y + 18);
    ctx.lineTo(s.x, s.y - 26);
    ctx.lineTo(s.x + 26, s.y + 18);
    ctx.stroke();
    ctx.fillStyle = '#a9804f';
    ctx.beginPath();
    ctx.moveTo(s.x - 30, s.y + 16);
    ctx.lineTo(s.x, s.y - 30);
    ctx.lineTo(s.x + 30, s.y + 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.moveTo(s.x - 30, s.y + 16);
    ctx.lineTo(s.x, s.y - 30);
    ctx.lineTo(s.x, s.y + 16);
    ctx.closePath();
    ctx.fill();
  }

  _drawWolf(ctx, w) {
    const bob = Math.sin(w.walkPhase) * 2;
    ctx.fillStyle = w.hurtFlash > 0 ? '#d8d8e0' : '#5c5c66';
    // Body
    ctx.beginPath();
    ctx.ellipse(w.x, w.y + bob, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head, toward the player (wolves always face their prey).
    const dir = w.fleeing ? -1 : 1;
    ctx.beginPath();
    ctx.arc(w.x + dir * 18, w.y - 6 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    // Ears
    ctx.beginPath();
    ctx.moveTo(w.x + dir * 12, w.y - 13 + bob);
    ctx.lineTo(w.x + dir * 16, w.y - 22 + bob);
    ctx.lineTo(w.x + dir * 20, w.y - 12 + bob);
    ctx.closePath();
    ctx.fill();
    // Tail
    ctx.beginPath();
    ctx.moveTo(w.x - dir * 20, w.y + bob);
    ctx.lineTo(w.x - dir * 32, w.y - 8 + bob);
    ctx.lineTo(w.x - dir * 28, w.y + 4 + bob);
    ctx.closePath();
    ctx.fill();
    // Eyes: two red dots when hunting.
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(w.x + dir * 21, w.y - 8 + bob, 2, 0, Math.PI * 2);
    ctx.fill();
    // Health bar while hurt.
    if (w.hp < w.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(w.x - 18, w.y - 30, 36, 5);
      ctx.fillStyle = '#e04040';
      ctx.fillRect(w.x - 18, w.y - 30, 36 * (w.hp / w.maxHp), 5);
    }
  }

  _drawPlayer(ctx, p) {
    const bob = p.moving ? Math.sin(p.walkPhase) * 2.5 : 0;
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 16, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: a hooded forager in ember orange.
    ctx.fillStyle = p.hurtFlash > 0 ? '#ffffff' : '#c85a1e';
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, p.radius, 0, Math.PI * 2);
    ctx.fill();
    // Hood
    ctx.fillStyle = p.hurtFlash > 0 ? '#ffffff' : '#8a3d12';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 4 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    // Face toward the mouse.
    const fx = Math.cos(p.facing);
    const fy = Math.sin(p.facing);
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(p.x + fx * 5, p.y - 4 + fy * 5 + bob, 7, 0, Math.PI * 2);
    ctx.fill();
    // Axe: held out toward the facing, swinging while attacking.
    const swingAngle = p.swing > 0 ? (1 - p.swing) * 1.6 - 0.8 : 0;
    const ax = p.facing + swingAngle;
    const hx = p.x + Math.cos(ax) * 24;
    const hy = p.y + Math.sin(ax) * 24 + bob;
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(ax) * 8, p.y + Math.sin(ax) * 8 + bob);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.fillStyle = '#b9bec8';
    ctx.beginPath();
    ctx.arc(hx, hy, 7, 0, Math.PI * 2);
    ctx.fill();
    // Torch glow in the hand while lit.
    if (p.torchLit) {
      ctx.fillStyle = '#ffc21a';
      ctx.beginPath();
      ctx.arc(p.x - fx * 14, p.y - fy * 14 + bob, 4 + Math.sin(Date.now() / 90) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawFloatText(ctx, f) {
    ctx.globalAlpha = f.alpha;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  }

  _drawLighting(ctx, game, camX, camY) {
    const dark = game.world.darkness();
    if (dark <= 0.02 && !game.world.raining) return;
    // Night: a dark veil with holes of light cut around the player, fires and torches.
    const veil = this.veil;
    const v = veil.getContext('2d');
    v.globalCompositeOperation = 'source-over';
    v.clearRect(0, 0, VIEW_W, VIEW_H);
    v.fillStyle = `rgba(8, 10, 34, ${0.78 * dark})`;
    v.fillRect(0, 0, VIEW_W, VIEW_H);
    v.globalCompositeOperation = 'destination-out';
    const lights = [];
    const p = game.player;
    const pr = p.torchLit ? 215 : 130; // a lit torch more than doubles the player's light
    lights.push({ x: p.x - camX, y: p.y - camY, r: pr });
    for (const f of game.fires) {
      lights.push({ x: f.x - camX, y: f.y - camY, r: f.light * (0.9 + Math.sin(game.time * 7 + f.flicker) * 0.06) });
    }
    for (const l of lights) {
      const g = v.createRadialGradient(l.x, l.y, 10, l.x, l.y, l.r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      v.fillStyle = g;
      v.beginPath();
      v.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      v.fill();
    }
    ctx.drawImage(veil, 0, 0);
    // Dawn/dusk tint.
    if (game.world.isDusk()) {
      ctx.fillStyle = 'rgba(255, 110, 40, 0.10)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    } else if (game.world.isDawn()) {
      ctx.fillStyle = 'rgba(255, 190, 90, 0.08)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    // Rain dims the world a little more.
    if (game.world.raining) {
      ctx.fillStyle = 'rgba(20, 30, 60, 0.12)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  _drawRain(ctx, drops) {
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const d of drops) {
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 4, d.y + 14);
    }
    ctx.stroke();
  }
}
