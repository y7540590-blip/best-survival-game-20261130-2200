// Embervale — the game itself: the loop, input, gathering, building, combat,
// hunger and health, waves of wolves, the HUD, and the title / game-over flow.
import {
  VIEW_W, VIEW_H, AXE_RANGE, AXE_ARC, AXE_COOLDOWN, AXE_DAMAGE,
  TREE_WOOD, ROCK_STONE, CAMPFIRE_COST, SHELTER_COST, TORCH_COST, TORCH_BURN,
  SCORE_PER_DAY, SCORE_PER_WOLF, SCORE_PER_GATHER,
  WOLF_SPAWN_NIGHT, WOLF_SPAWN_DUSK, WORLD_W, WORLD_H,
  DAY_LEN, NIGHT_LEN,
} from './config.js';
import { World, NODE_KINDS } from './world.js';
import { Player, Wolf, Campfire, Shelter, FloatText } from './entities.js';
import { Renderer } from './render.js';
import { ensureAudio, toggleMute, isMuted, sfx } from './audio.js';

const $ = (id) => document.getElementById(id);

export class Game {
  constructor() {
    this.canvas = $('game');
    this.canvas.width = VIEW_W;
    this.canvas.height = VIEW_H;
    this.renderer = new Renderer(this.canvas);
    this.state = 'title'; // title | playing | paused | over
    this.time = 0;
    this.lastDt = 0;
    this.score = 0;
    this.daysSurvived = 0;
    this.wolvesSlain = 0;
    this.gathered = 0;
    this.built = 0;
    this.nightSpawned = false;
    this.duskSpawned = false;
    this.keys = new Set();
    this.mouse = { x: VIEW_W / 2, y: VIEW_H / 2, down: false };
    this.rainSfxTimer = 0;
    this.crackleTimer = 0;
    this._resetWorld();
    this._bindInput();
    this._bindButtons();
  }

  _resetWorld() {
    this.world = new World(20261130 + this.daysSurvived * 7919);
    this.player = new Player();
    this.wolves = [];
    this.fires = [];
    this.shelters = [];
    this.floats = [];
    this.score = 0;
    this.daysSurvived = 0;
    this.wolvesSlain = 0;
    this.gathered = 0;
    this.built = 0;
    this.nightSpawned = false;
    this.duskSpawned = false;
    this.time = 0;
  }

  start() {
    ensureAudio();
    if (this.state === 'over') this._resetWorld();
    this.state = 'playing';
    $('title').classList.add('hidden');
    $('gameover').classList.add('hidden');
    $('hud').classList.remove('hidden');
    this._log('Day 1 — gather wood and stone before dark. Wolves come at night.');
    sfx.dawn();
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      $('paused').classList.remove('hidden');
    } else if (this.state === 'paused') {
      this.state = 'playing';
      $('paused').classList.add('hidden');
    }
  }

  gameOver() {
    this.state = 'over';
    sfx.gameOver();
    $('final-days').textContent = this.daysSurvived;
    $('final-score').textContent = this.score;
    $('final-kills').textContent = this.wolvesSlain;
    $('gameover').classList.remove('hidden');
  }

  _bindInput() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      this.keys.add(e.key.toLowerCase());
      if (e.key.toLowerCase() === 'p' || e.key === 'Escape') this.togglePause();
      if (e.key.toLowerCase() === 'r' && this.state === 'over') this.start();
      if (e.key.toLowerCase() === 'q') this._eat();
      if (e.key.toLowerCase() === 'e') this._gatherNearest();
      if (e.key.toLowerCase() === 'f') this._lightTorch();
      if (e.key.toLowerCase() === 'b') this._buildCampfire();
      if (e.key.toLowerCase() === 'n') this._buildShelter();
      if (e.key === 'Enter' && this.state === 'title') this.start();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    this.canvas.addEventListener('mousemove', (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (VIEW_W / r.width);
      this.mouse.y = (e.clientY - r.top) * (VIEW_H / r.height);
    });
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.mouse.down = true;
        ensureAudio();
        this._swing();
      }
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
    $('start-btn').addEventListener('click', () => this.start());
    $('restart-btn').addEventListener('click', () => this.start());
    $('mute-btn').addEventListener('click', (e) => {
      const off = toggleMute();
      e.target.textContent = off ? 'Sound: off' : 'Sound: on';
    });
  }

  _bindButtons() {
    $('build-fire').addEventListener('click', () => this._buildCampfire());
    $('build-shelter').addEventListener('click', () => this._buildShelter());
    $('craft-torch').addEventListener('click', () => this._lightTorch());
    $('eat-btn').addEventListener('click', () => this._eat());
  }

  _log(msg) {
    $('toast').textContent = msg;
    $('toast').classList.remove('fade');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => $('toast').classList.add('fade'), 4200);
  }

  _addFloat(x, y, text, color) {
    this.floats.push(new FloatText(x, y, text, color || '#ffd76a'));
  }

  _nearFire() {
    return this.fires.some((f) => Math.hypot(f.x - this.player.x, f.y - this.player.y) < f.light);
  }

  _swing() {
    const p = this.player;
    if (this.state !== 'playing' || !p.alive || p.swingCooldown > 0) return;
    p.swing = 0.01;
    p.swingCooldown = AXE_COOLDOWN;
    // Aim at the mouse.
    const camX = Math.max(0, Math.min(WORLD_W - VIEW_W, p.x - VIEW_W / 2));
    const camY = Math.max(0, Math.min(WORLD_H - VIEW_H, p.y - VIEW_H / 2));
    const wx = this.mouse.x + camX;
    const wy = this.mouse.y + camY;
    p.facing = Math.atan2(wy - p.y, wx - p.x);
    // Hit the nearest wolf inside the swing arc.
    let hitSomething = false;
    for (const w of this.wolves) {
      if (w.dead) continue;
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      if (d > AXE_RANGE + w.radius) continue;
      const ang = Math.atan2(w.y - p.y, w.x - p.x);
      let diff = Math.abs(ang - p.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > AXE_ARC / 2 + 0.3) continue;
      w.hurt(AXE_DAMAGE);
      sfx.chop();
      hitSomething = true;
      if (w.dead) {
        this.wolvesSlain++;
        this.score += SCORE_PER_WOLF;
        this._addFloat(w.x, w.y - 20, `+${SCORE_PER_WOLF} wolf down`, '#ff9a7a');
        sfx.wolfDie();
      }
      break;
    }
    if (hitSomething) return;
    // Otherwise strike the nearest resource in the arc.
    const nodes = this.world.nodesNear(p.x, p.y, AXE_RANGE + 30);
    for (const n of nodes) {
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d > AXE_RANGE + 24) continue;
      const ang = Math.atan2(n.y - p.y, n.x - p.x);
      let diff = Math.abs(ang - p.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > AXE_ARC / 2 + 0.4) continue;
      if (n.kind === NODE_KINDS.TREE && n.hits > 0) {
        n.hits--;
        p.inv.wood += TREE_WOOD;
        this.gathered += TREE_WOOD;
        this.score += SCORE_PER_GATHER;
        this._addFloat(n.x, n.y - 30, `+${TREE_WOOD} wood`, '#ffd76a');
        sfx.chop();
        if (n.hits === 0) this._log('Tree felled. The stump stays as a reminder.');
      } else if (n.kind === NODE_KINDS.ROCK && n.hits > 0) {
        n.hits--;
        p.inv.stone += ROCK_STONE;
        this.gathered += ROCK_STONE;
        this.score += SCORE_PER_GATHER;
        this._addFloat(n.x, n.y - 30, `+${ROCK_STONE} stone`, '#cfd6e4');
        sfx.mine();
      } else if (n.kind === NODE_KINDS.BUSH && n.berries > 0) {
        p.inv.berry += n.berries;
        this.gathered += n.berries;
        this.score += SCORE_PER_GATHER;
        this._addFloat(n.x, n.y - 30, `+${n.berries} berries`, '#ff7a9e');
        n.berries = 0;
        n.regrowIn = 45;
        sfx.pickup();
      } else {
        sfx.denied();
      }
      hitSomething = true;
      break;
    }
    if (!hitSomething) sfx.chop();
  }

  _gatherNearest() {
    // E picks berries from the nearest fruiting bush without swinging.
    const p = this.player;
    if (this.state !== 'playing' || !p.alive) return;
    const bush = this.world.nodesNear(p.x, p.y, 70).find((n) => n.kind === NODE_KINDS.BUSH && n.berries > 0);
    if (!bush) { this._log('No berries in reach — walk up to a bush.'); return; }
    p.inv.berry += bush.berries;
    this.gathered += bush.berries;
    this.score += SCORE_PER_GATHER;
    this._addFloat(bush.x, bush.y - 30, `+${bush.berries} berries`, '#ff7a9e');
    bush.berries = 0;
    bush.regrowIn = 45;
    sfx.pickup();
  }

  _eat() {
    const p = this.player;
    if (this.state !== 'playing' || !p.alive) return;
    if (p.eatBerry()) {
      sfx.eat();
      this._addFloat(p.x, p.y - 30, 'ate a berry', '#ff7a9e');
    } else {
      this._log('No berries — pick some from a bush first (E).');
      sfx.denied();
    }
  }

  _canAfford(cost) {
    const p = this.player.inv;
    return Object.entries(cost).every(([k, v]) => (p[k] || 0) >= v);
  }

  _pay(cost) {
    for (const [k, v] of Object.entries(cost)) this.player.inv[k] -= v;
  }

  _buildCampfire() {
    const p = this.player;
    if (this.state !== 'playing' || !p.alive) return;
    if (!this._canAfford(CAMPFIRE_COST)) {
      this._log(`Campfire needs ${CAMPFIRE_COST.wood} wood + ${CAMPFIRE_COST.stone} stone.`);
      sfx.denied();
      return;
    }
    if (this.fires.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 90)) {
      this._log('Too close to another fire.');
      return;
    }
    this._pay(CAMPFIRE_COST);
    this.fires.push(new Campfire(p.x + 34, p.y + 10));
    this.built++;
    this._log('Campfire built — its light keeps wolves wary, and it heals you nearby.');
    sfx.build();
  }

  _buildShelter() {
    const p = this.player;
    if (this.state !== 'playing' || !p.alive) return;
    if (!this._canAfford(SHELTER_COST)) {
      this._log(`Shelter needs ${SHELTER_COST.wood} wood + ${SHELTER_COST.stone} stone.`);
      sfx.denied();
      return;
    }
    if (this.shelters.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 110)) {
      this._log('Too close to another shelter.');
      return;
    }
    this._pay(SHELTER_COST);
    this.shelters.push(new Shelter(p.x - 40, p.y - 20));
    this.built++;
    this._log('Shelter raised — rest inside its ring to recover faster.');
    sfx.build();
  }

  _lightTorch() {
    const p = this.player;
    if (this.state !== 'playing' || !p.alive) return;
    if (p.torchLit) { this._log('Your torch is already lit.'); return; }
    if (p.inv.torch > 0) {
      p.inv.torch--;
      p.torchLit = true;
      p.torchTimer = TORCH_BURN;
      sfx.craft();
      this._log('Torch lit — its light reaches further into the dark.');
      return;
    }
    if (!this._canAfford(TORCH_COST)) {
      this._log(`A torch needs ${TORCH_COST.wood} wood.`);
      sfx.denied();
      return;
    }
    this._pay(TORCH_COST);
    p.inv.torch++;
    p.torchLit = true;
    p.torchTimer = TORCH_BURN;
    sfx.craft();
    this._log('Torch crafted and lit — it burns for 45 seconds.');
  }

  _spawnWolves(count) {
    const p = this.player;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 520 + Math.random() * 260;
      const x = Math.max(40, Math.min(WORLD_W - 40, p.x + Math.cos(a) * d));
      const y = Math.max(40, Math.min(WORLD_H - 40, p.y + Math.sin(a) * d));
      this.wolves.push(new Wolf(x, y));
    }
    sfx.wolfHowl();
  }

  _update(dt) {
    if (this.state !== 'playing') return;
    this.time += dt;
    const p = this.player;
    // Movement: WASD or arrows.
    let dx = 0;
    let dy = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;
    p.move(dx, dy, dt, this.world);
    // Face the mouse while standing still enough to aim.
    const camX = Math.max(0, Math.min(WORLD_W - VIEW_W, p.x - VIEW_W / 2));
    const camY = Math.max(0, Math.min(WORLD_H - VIEW_H, p.y - VIEW_H / 2));
    p.facing = Math.atan2(this.mouse.y + camY - p.y, this.mouse.x + camX - p.x);
    // Hold-to-swing: holding the mouse button keeps chopping.
    if (this.mouse.down && p.swingCooldown <= 0) this._swing();
    const nearFire = this._nearFire();
    const nearShelter = this.shelters.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < s.healRadius);
    p.update(dt, this.world, nearFire || nearShelter);
    // World clock, weather and events.
    const events = this.world.update(dt);
    for (const ev of events) {
      if (ev === 'dawn') {
        this.daysSurvived++;
        this.score += SCORE_PER_DAY;
        this._log(`Day ${this.world.day} — you survived the night. +${SCORE_PER_DAY} points.`);
        sfx.dawn();
        this.nightSpawned = false;
        this.duskSpawned = false;
      } else if (ev === 'dusk') {
        this._log('Dusk — the light is going. Get near a fire.');
        sfx.dusk();
        if (!this.duskSpawned) {
          this._spawnWolves(WOLF_SPAWN_DUSK);
          this.duskSpawned = true;
        }
      } else if (ev === 'night') {
        this._log('Night falls. The wolves are out — stay in the firelight.');
        if (!this.nightSpawned) {
          this._spawnWolves(WOLF_SPAWN_NIGHT + Math.floor(this.world.day / 2));
          this.nightSpawned = true;
        }
      } else if (ev === 'rain-start') {
        this._log('Rain sets in. The fire still burns.');
      }
    }
    // Wolves hunt.
    for (const w of this.wolves) {
      if (w.dead) continue;
      const result = w.update(dt, p, this.fires);
      if (result === 'bite') {
        sfx.hurt();
        this._addFloat(p.x, p.y - 30, '-11 hp', '#ff5a4e');
      }
      if (w.fleeing && Math.hypot(w.x - p.x, w.y - p.y) > 700) w.dead = true;
    }
    this.wolves = this.wolves.filter((w) => !w.dead);
    // Floating texts.
    for (const f of this.floats) f.update(dt);
    this.floats = this.floats.filter((f) => !f.dead);
    // Ambient sounds.
    this.rainSfxTimer -= dt;
    if (this.world.raining && this.rainSfxTimer <= 0) {
      sfx.rain();
      this.rainSfxTimer = 1;
    }
    this.crackleTimer -= dt;
    if (this.fires.length > 0 && this.crackleTimer <= 0 && Math.random() < 0.5) {
      sfx.crackle();
      this.crackleTimer = 0.4 + Math.random() * 0.8;
    }
    if (!p.alive) this.gameOver();
    this._syncHud();
  }

  _syncHud() {
    const p = this.player;
    $('hp-fill').style.width = `${p.hp}%`;
    $('hp-num').textContent = Math.ceil(p.hp);
    $('hunger-fill').style.width = `${p.hunger}%`;
    $('hunger-num').textContent = Math.ceil(p.hunger);
    $('day-num').textContent = this.world.day;
    $('score-num').textContent = this.score;
    $('time-label').textContent = this.world.isNight()
      ? 'Night'
      : this.world.isDusk() ? 'Dusk' : this.world.isDawn() ? 'Dawn' : 'Day';
    $('time-fill').style.width = `${(this.world.dayTime() / (DAY_LEN + NIGHT_LEN)) * 100}%`;
    $('inv-wood').textContent = p.inv.wood;
    $('inv-stone').textContent = p.inv.stone;
    $('inv-berry').textContent = p.inv.berry;
    $('inv-torch').textContent = p.inv.torch + (p.torchLit ? 1 : 0);
    $('wolves-num').textContent = this.wolves.length;
    $('build-fire').disabled = !this._canAfford(CAMPFIRE_COST);
    $('build-shelter').disabled = !this._canAfford(SHELTER_COST);
    $('craft-torch').disabled = !(p.inv.torch > 0 || this._canAfford(TORCH_COST));
    $('eat-btn').disabled = p.inv.berry <= 0;
  }

  _draw() {
    this.renderer.draw(this);
  }

  loop(t) {
    const dt = Math.min(0.05, (t - (this._lastT || t)) / 1000 || 0.016);
    this._lastT = t;
    this.lastDt = dt;
    if (this.state === 'playing') this._update(dt);
    if (this.state !== 'title') this._draw();
    requestAnimationFrame((nt) => this.loop(nt));
  }

  run() {
    this._syncHud();
    requestAnimationFrame((t) => this.loop(t));
  }
}

// ---- Demo scenes and self-test hook ---------------------------------------
// Used to take the entry's screenshots (?scene=day|night|gather) and to verify
// the game headlessly (?probe=1). None of it changes how the game plays.

function nearestTree(game) {
  const p = game.player;
  const trees = game.world.nodes.filter((n) => n.kind === NODE_KINDS.TREE && n.hits > 0);
  trees.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  return trees[0];
}

export function applyScene(game, name) {
  const p = game.player;
  p.inv.wood = 8;
  p.inv.stone = 6;
  p.inv.berry = 3;
  if (name === 'day') {
    game.world.time = 45; // mid-morning
    const tree = nearestTree(game);
    if (tree) { p.x = tree.x - 60; p.y = tree.y + 20; }
    game.fires.push(new Campfire(p.x + 90, p.y + 60));
    game._spawnWolves(1);
  } else if (name === 'night') {
    game.world.time = DAY_LEN + 12; // early night
    game.fires.push(new Campfire(p.x + 80, p.y + 50));
    p.torchLit = true;
    p.torchTimer = TORCH_BURN;
    game._spawnWolves(3);
    game.nightSpawned = true;
  } else if (name === 'gather') {
    game.world.time = 55; // late morning
    const tree = nearestTree(game);
    if (tree) {
      p.x = tree.x - 55;
      p.y = tree.y + 10;
      p.facing = Math.atan2(tree.y - p.y, tree.x - p.x);
      tree.hits = 1; // one swing from falling: the next hit reads as a payoff
    }
    p.inv.wood = 4;
    p.inv.stone = 2;
    game._spawnWolves(1);
  }
  game.start();
}

export function probe(game) {
  // Drive the game for a few simulated seconds and report what happened.
  game.start();
  game.keys.add('d');
  for (let i = 0; i < 120; i++) game._update(1 / 60);
  game.keys.delete('d');
  game._swing();
  for (let i = 0; i < 60; i++) game._update(1 / 60);
  game._spawnWolves(2);
  for (let i = 0; i < 120; i++) game._update(1 / 60);
  const result = {
    state: game.state,
    playerAlive: game.player.alive,
    playerX: Math.round(game.player.x),
    playerMoved: game.player.x > WORLD_W / 2 + 50,
    hp: Math.round(game.player.hp),
    hunger: Math.round(game.player.hunger),
    wood: game.player.inv.wood,
    stone: game.player.inv.stone,
    wolves: game.wolves.length,
    score: game.score,
    day: game.world.day,
    timeOfDay: game.world.isNight() ? 'night' : 'day',
    canvasDrawn: game.canvas.width === VIEW_W,
  };
  const div = document.createElement('div');
  div.id = 'probe';
  div.textContent = JSON.stringify(result);
  document.body.appendChild(div);
  return result;
}

// Boot: one game for the page, plus the hooks above for screenshots and tests.
const game = new Game();
game.run();
window.__embervale = { game, applyScene, probe };
const params = new URLSearchParams(window.location.search);
if (params.get('probe') === '1') {
  probe(game);
} else if (params.get('scene')) {
  applyScene(game, params.get('scene'));
}
