// Embervale — the world: terrain, resource nodes, the day/night clock and weather.
// Everything here is data the renderer and the game logic read; nothing here draws.
import {
  WORLD_W, WORLD_H, TILE, DAY_LEN, NIGHT_LEN, DAWN_LEN,
  TREE_HITS, ROCK_HITS, BUSH_BERRIES, BUSH_REGROW,
  RAIN_CHANCE, RAIN_MIN, RAIN_MAX, RAIN_COOLDOWN,
  POND_X, POND_Y, POND_R,
} from './config.js';

/** Deterministic random from a seed, so a day's world is the same every run. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const NODE_KINDS = { TREE: 'tree', ROCK: 'rock', BUSH: 'bush' };

export class World {
  constructor(seed = 20261130) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.nodes = []; // resource nodes: {kind, x, y, hits, maxHits, berries, regrowIn}
    this.time = 0; // seconds since the game started (day 1 begins at dawn)
    this.day = 1;
    this.raining = false;
    this.rainTimer = RAIN_COOLDOWN + 30;
    this.rainDrops = [];
    this.pond = { x: WORLD_W * POND_X, y: WORLD_H * POND_Y, r: POND_R };
    this._scatter();
  }

  _scatter() {
    const rnd = this.rng;
    const clearOf = (x, y, margin) => {
      // Keep the spawn clearing (world centre) open so the player starts safe.
      const dx = x - WORLD_W / 2;
      const dy = y - WORLD_H / 2;
      if (dx * dx + dy * dy < 220 * 220) return false;
      const px = x - this.pond.x;
      const py = y - this.pond.y;
      if (px * px + py * py < (this.pond.r + margin) * (this.pond.r + margin)) return false;
      return true;
    };
    const place = (kind, count, minGap) => {
      let tries = 0;
      let placed = 0;
      while (placed < count && tries < count * 30) {
        tries++;
        const x = 80 + rnd() * (WORLD_W - 160);
        const y = 80 + rnd() * (WORLD_H - 160);
        if (!clearOf(x, y, 30)) continue;
        if (this.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < minGap)) continue;
        const node = { kind, x, y, maxHits: 0, hits: 0, berries: 0, regrowIn: 0, sway: rnd() * Math.PI * 2 };
        if (kind === NODE_KINDS.TREE) { node.maxHits = TREE_HITS; node.hits = TREE_HITS; }
        if (kind === NODE_KINDS.ROCK) { node.maxHits = ROCK_HITS; node.hits = ROCK_HITS; }
        if (kind === NODE_KINDS.BUSH) { node.berries = BUSH_BERRIES; }
        this.nodes.push(node);
        placed++;
      }
    };
    place(NODE_KINDS.TREE, 46, 90);
    place(NODE_KINDS.ROCK, 22, 110);
    place(NODE_KINDS.BUSH, 20, 100);
    // Berry bushes cluster near the pond: food is a reason to travel.
    for (let i = 0; i < 6; i++) {
      const a = rnd() * Math.PI * 2;
      const d = this.pond.r + 60 + rnd() * 130;
      const node = {
        kind: NODE_KINDS.BUSH,
        x: this.pond.x + Math.cos(a) * d,
        y: this.pond.y + Math.sin(a) * d,
        maxHits: 0, hits: 0, berries: BUSH_BERRIES, regrowIn: 0, sway: rnd() * Math.PI * 2,
      };
      this.nodes.push(node);
    }
  }

  /** Seconds into the current day (0..DAY_LEN+ NIGHT_LEN). */
  dayTime() {
    return this.time % (DAY_LEN + NIGHT_LEN);
  }

  isNight() {
    return this.dayTime() >= DAY_LEN;
  }

  isDusk() {
    const t = this.dayTime();
    return t >= DAY_LEN - DAWN_LEN && t < DAY_LEN;
  }

  isDawn() {
    const t = this.dayTime();
    return t < DAWN_LEN;
  }

  /** 0 = noon, 1 = deepest night. Drives the darkness overlay and the sky tint. */
  darkness() {
    const t = this.dayTime();
    if (t < DAY_LEN - DAWN_LEN) return 0;
    if (t < DAY_LEN) return (t - (DAY_LEN - DAWN_LEN)) / DAWN_LEN;
    if (t < DAY_LEN + DAWN_LEN) return 1 - (t - DAY_LEN) / DAWN_LEN * 0.15;
    return 0.85;
  }

  /** Advance the clock and weather by dt seconds. Returns events the game should act on. */
  update(dt) {
    const before = this.dayTime();
    this.time += dt;
    const events = [];
    // Day rollover.
    if (Math.floor(this.time / (DAY_LEN + NIGHT_LEN)) + 1 !== this.day) {
      this.day = Math.floor(this.time / (DAY_LEN + NIGHT_LEN)) + 1;
      events.push('dawn');
    }
    const now = this.dayTime();
    if (before < DAY_LEN - DAWN_LEN && now >= DAY_LEN - DAWN_LEN) events.push('dusk');
    if (before < DAY_LEN && now >= DAY_LEN) events.push('night');
    // Weather: rain rolls only after the first day, and never twice in a row quickly.
    this.rainTimer -= dt;
    if (this.rainTimer <= 0) {
      if (!this.raining && this.day > 1 && this.rng() < RAIN_CHANCE) {
        this.raining = true;
        this.rainTimer = RAIN_MIN + this.rng() * (RAIN_MAX - RAIN_MIN);
        events.push('rain-start');
      } else {
        this.raining = false;
        this.rainTimer = RAIN_COOLDOWN + this.rng() * 30;
        events.push('rain-stop');
      }
    }
    // Bushes regrow their berries.
    for (const n of this.nodes) {
      if (n.kind === NODE_KINDS.BUSH && n.berries === 0 && n.regrowIn > 0) {
        n.regrowIn -= dt;
        if (n.regrowIn <= 0) n.berries = BUSH_BERRIES;
      }
    }
    return events;
  }

  /** Nodes of any kind within radius r of (x, y), nearest first. */
  nodesNear(x, y, r) {
    return this.nodes
      .filter((n) => Math.hypot(n.x - x, n.y - y) < r)
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  }

  /** How many of each resource the world still holds (for the HUD's foraging hint). */
  remainingCounts() {
    let trees = 0;
    let rocks = 0;
    let berries = 0;
    for (const n of this.nodes) {
      if (n.kind === NODE_KINDS.TREE && n.hits > 0) trees++;
      if (n.kind === NODE_KINDS.ROCK && n.hits > 0) rocks++;
      if (n.kind === NODE_KINDS.BUSH) berries += n.berries;
    }
    return { trees, rocks, berries };
  }

  /** Rain streaks for the renderer, in screen space around the camera. */
  rainStreaks(camX, camY, viewW, viewH, dt) {
    if (!this.raining) { this.rainDrops = []; return []; }
    while (this.rainDrops.length < 90) {
      this.rainDrops.push({
        x: camX + this.rng() * viewW,
        y: camY + this.rng() * viewH,
        speed: 520 + this.rng() * 260,
      });
    }
    for (const d of this.rainDrops) {
      d.y += d.speed * dt;
      d.x += 60 * dt;
      if (d.y > camY + viewH) {
        d.y = camY - 10;
        d.x = camX + this.rng() * viewW;
      }
    }
    return this.rainDrops;
  }

  inPond(x, y) {
    return Math.hypot(x - this.pond.x, y - this.pond.y) < this.pond.r;
  }
}
