// Embervale — tuning constants. One place for every number the game balances on,
// so a tweak here retunes the whole game without touching the logic files.

// World
export const WORLD_W = 2560;
export const WORLD_H = 1920;
export const TILE = 64;

// Canvas
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Day / night: one full day is DAY_LEN + NIGHT_LEN seconds of play.
export const DAY_LEN = 100;
export const NIGHT_LEN = 70;
export const DAWN_LEN = 12; // seconds of orange light at the day/night edges

// Player
export const PLAYER_SPEED = 215; // pixels per second
export const PLAYER_RADIUS = 17;
export const PLAYER_MAX_HP = 100;
export const PLAYER_MAX_HUNGER = 100;
export const HUNGER_DRAIN = 0.55; // hunger points lost per second
export const STARVE_DPS = 2.5; // health lost per second while hunger is 0
export const HP_REGEN_NEAR_FIRE = 2.2; // health per second inside a campfire's glow
export const HP_REGEN_DAY = 0.6; // slow daytime regen while fed

// Axe (the one tool: chops, mines and fights)
export const AXE_RANGE = 62;
export const AXE_ARC = 1.9; // radians of swing in front of the player
export const AXE_COOLDOWN = 0.38; // seconds between swings
export const AXE_DAMAGE = 34;

// Resources: hits to fell, and what each hit drops
export const TREE_HITS = 3;
export const TREE_WOOD = 3;
export const ROCK_HITS = 4;
export const ROCK_STONE = 2;
export const BUSH_BERRIES = 3;
export const BUSH_REGROW = 45; // seconds before a picked bush fruits again

// Building costs
export const CAMPFIRE_COST = { wood: 5, stone: 3 };
export const CAMPFIRE_LIGHT = 260; // light radius in pixels
export const SHELTER_COST = { wood: 10, stone: 4 };
export const TORCH_COST = { wood: 2 };
export const TORCH_LIGHT = 150; // extra light radius while a torch is lit
export const TORCH_BURN = 45; // seconds a torch stays lit

// Wolves
export const WOLF_SPEED = 132;
export const WOLF_HP = 68;
export const WOLF_DAMAGE = 11;
export const WOLF_BITE_COOLDOWN = 0.9;
export const WOLF_SPAWN_NIGHT = 4; // wolves that arrive each night
export const WOLF_SPAWN_DUSK = 1; // one scout that may appear at dusk

// Food
export const BERRY_FOOD = 26; // hunger restored per berry eaten
export const BERRY_HEAL = 4; // health restored per berry eaten

// Scoring
export const SCORE_PER_DAY = 100;
export const SCORE_PER_WOLF = 25;
export const SCORE_PER_GATHER = 2;

// Weather: rain comes and goes on its own timer, never during the first day.
export const RAIN_CHANCE = 0.35; // chance a new weather roll brings rain
export const RAIN_MIN = 25; // shortest rain, seconds
export const RAIN_MAX = 60; // longest rain, seconds
export const RAIN_COOLDOWN = 40; // calm seconds before the next roll

// Floating pickup text and hit flashes
export const FLOAT_TEXT_RISE = 34; // pixels a floating "+3 wood" rises
export const FLOAT_TEXT_LIFE = 1.1; // seconds a floating text stays visible

// The pond the world is built around: fish-free, but berries grow thick near it.
export const POND_X = 0.68; // fraction of world width
export const POND_Y = 0.62; // fraction of world height
export const POND_R = 190; // radius in pixels
