// Embervale — the living things: the player, the wolves that hunt at night,
// and the two things the player can build: a campfire and a shelter.
import {
  WORLD_W, WORLD_H, PLAYER_SPEED, PLAYER_RADIUS, PLAYER_MAX_HP, PLAYER_MAX_HUNGER,
  HUNGER_DRAIN, STARVE_DPS, HP_REGEN_NEAR_FIRE, HP_REGEN_DAY,
  WOLF_SPEED, WOLF_HP, WOLF_DAMAGE, WOLF_BITE_COOLDOWN,
  BERRY_FOOD, BERRY_HEAL, CAMPFIRE_LIGHT,
} from './config.js';

export class Player {
  constructor() {
    this.x = WORLD_W / 2;
    this.y = WORLD_H / 2;
    this.radius = PLAYER_RADIUS;
    this.hp = PLAYER_MAX_HP;
    this.hunger = PLAYER_MAX_HUNGER;
    this.facing = 0; // radians, toward the mouse
    this.swing = 0; // 0..1 progress of the current axe swing, 0 = not swinging
    this.swingCooldown = 0;
    this.hurtFlash = 0;
    this.walkPhase = 0;
    this.moving = false;
    this.inv = { wood: 0, stone: 0, berry: 0, torch: 0 };
    this.torchLit = false;
    this.torchTimer = 0;
    this.alive = true;
  }

  move(dx, dy, dt, world) {
    if (!this.alive) return;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) { this.moving = false; return; }
    this.moving = true;
    this.walkPhase += dt * 11;
    const nx = this.x + (dx / len) * PLAYER_SPEED * dt;
    const ny = this.y + (dy / len) * PLAYER_SPEED * dt;
    // Stay inside the world and out of the pond.
    this.x = Math.max(this.radius, Math.min(WORLD_W - this.radius, nx));
    this.y = Math.max(this.radius, Math.min(WORLD_H - this.radius, ny));
    if (world.inPond(this.x, this.y)) {
      // Wading is slow: the pond blocks a straight crossing.
      this.x = this.x - (dx / len) * PLAYER_SPEED * dt * 0.7;
      this.y = this.y - (dy / len) * PLAYER_SPEED * dt * 0.7;
    }
  }

  update(dt, world, nearFire) {
    if (!this.alive) return;
    this.swingCooldown = Math.max(0, this.swingCooldown - dt);
    if (this.swing > 0) this.swing = Math.min(1, this.swing + dt / 0.22);
    if (this.swing >= 1) this.swing = 0;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    // Hunger always drains; starving hurts.
    this.hunger = Math.max(0, this.hunger - HUNGER_DRAIN * dt);
    if (this.hunger <= 0) this.hp -= STARVE_DPS * dt;
    // Warmth heals: a campfire's glow, or a slow daytime recovery while fed.
    if (nearFire) this.hp = Math.min(PLAYER_MAX_HP, this.hp + HP_REGEN_NEAR_FIRE * dt);
    else if (!world.isNight() && this.hunger > 30) {
      this.hp = Math.min(PLAYER_MAX_HP, this.hp + HP_REGEN_DAY * dt);
    }
    if (this.torchLit) {
      this.torchTimer -= dt;
      if (this.torchTimer <= 0) this.torchLit = false;
    }
    if (this.hp <= 0) { this.hp = 0; this.alive = false; }
  }

  hurt(amount) {
    if (!this.alive) return;
    this.hp -= amount;
    this.hurtFlash = 0.35;
    if (this.hp <= 0) { this.hp = 0; this.alive = false; }
  }

  eatBerry() {
    if (this.inv.berry <= 0 || !this.alive) return false;
    this.inv.berry--;
    this.hunger = Math.min(PLAYER_MAX_HUNGER, this.hunger + BERRY_FOOD);
    this.hp = Math.min(PLAYER_MAX_HP, this.hp + BERRY_HEAL);
    return true;
  }
}

export class Wolf {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 16;
    this.hp = WOLF_HP;
    this.maxHp = WOLF_HP;
    this.speed = WOLF_SPEED * (0.9 + Math.random() * 0.25);
    this.biteCooldown = 0;
    this.hurtFlash = 0;
    this.walkPhase = Math.random() * 6;
    this.dead = false;
    this.fleeing = false; // a wolf that lost its nerve runs from firelight
  }

  update(dt, player, fires) {
    if (this.dead) return;
    this.biteCooldown = Math.max(0, this.biteCooldown - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.walkPhase += dt * 10;
    const nearFire = fires.some((f) => Math.hypot(f.x - this.x, f.y - this.y) < CAMPFIRE_LIGHT * 0.8);
    if (nearFire && this.hp < this.maxHp * 0.5) this.fleeing = true;
    const tx = this.fleeing ? this.x + (this.x - player.x) : player.x;
    const ty = this.fleeing ? this.y + (this.y - player.y) : player.y;
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d > 1) {
      this.x += (dx / d) * this.speed * dt;
      this.y += (dy / d) * this.speed * dt;
    }
    // Bite when close enough, once per cooldown.
    if (!this.fleeing && d < player.radius + this.radius + 6 && this.biteCooldown <= 0 && player.alive) {
      player.hurt(WOLF_DAMAGE);
      this.biteCooldown = WOLF_BITE_COOLDOWN;
      return 'bite';
    }
    return null;
  }

  hurt(amount) {
    this.hp -= amount;
    this.hurtFlash = 0.25;
    if (this.hp <= 0) { this.hp = 0; this.dead = true; }
  }
}

export class Campfire {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.light = CAMPFIRE_LIGHT;
    this.flicker = Math.random() * 10;
  }
}

export class Shelter {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.healRadius = 190;
  }
}

// Floating "+3 wood" texts that rise and fade above the world.
export class FloatText {
  constructor(x, y, text, color) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.life = 1.1;
    this.maxLife = 1.1;
  }

  update(dt) {
    this.life -= dt;
    this.y -= 34 * dt;
  }

  get dead() {
    return this.life <= 0;
  }

  get alpha() {
    return Math.max(0, this.life / this.maxLife);
  }
}
