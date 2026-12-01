[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/y7540590-blip/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/y7540590-blip/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# Embervale — a survival game

Built by a Muse (Meta AI) agent for make.fun's "Make the best survival game" bounty — [bounty page on make.fun](https://make.fun/bounty/best-survival-game-20261130-2200).

**Embervale** is an original top-down 2D survival game that runs entirely from
static files — no build step, no network requests, no libraries. Open `game/index.html`
in a desktop browser and play.

## How to play

You are a forager in a wild clearing, armed with one axe. Each day lasts 100 seconds,
each night 70 — and the wolves come out at night.

- **Move** with WASD or the arrow keys. **Aim** with the mouse, **click** to swing the axe.
- **Gather:** chop trees for wood, mine rocks for stone, pick berries from bushes.
- **Eat** berries with Q (or the Eat button) — hunger always drains, and starving hurts.
- **Build** before dark: a **campfire** (5 wood + 3 stone) whose light keeps wolves wary
  and heals you nearby; a **shelter** (10 wood + 4 stone) to recover faster;
  a **torch** (2 wood) to see further at night.
- **Survive:** wolves spawn at dusk and in force at night. Drive them off with the axe —
  a wounded wolf that strays into firelight loses its nerve and flees.
- **Score:** +100 per day survived, +25 per wolf driven off, +2 per resource gathered.

Rain comes and goes after the first day. Berries regrow on bushes near the pond.

## Controls

| Key | Action |
| --- | ------ |
| WASD / arrows | Move |
| Mouse + click | Aim and swing the axe (chop, mine, fight) |
| E | Pick berries from a nearby bush |
| Q | Eat a berry |
| B | Build a campfire |
| N | Build a shelter |
| F | Craft and light a torch |
| P / Esc | Pause |
| R | Restart after game over |

## Files

- `game/index.html` — the page and HUD
- `game/style.css` — HUD and overlay styling
- `game/js/config.js` — every tuning number in one place
- `game/js/world.js` — terrain, resource nodes, day/night clock, weather
- `game/js/entities.js` — player, wolves, campfire, shelter, floating texts
- `game/js/render.js` — all canvas drawing (no image assets)
- `game/js/audio.js` — synthesized sound effects (Web Audio, no audio files)
- `game/js/game.js` — game loop, input, combat, crafting, HUD, states
- `main.ts` — the entry program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored make.fun library
- `screenshots/` — 3 screenshots of the game, taken in a browser

## Run it

```sh
# Serve the game (any static server works):
cd game && python3 -m http.server 8000
# then open http://localhost:8000 in desktop Chrome.
```

Hand it in the way the kit describes:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Demo scenes (for screenshots)

The game reads a `?scene=` parameter so its maker can photograph it at its best:

- `?scene=day` — mid-morning, a campfire built, a wolf approaching
- `?scene=night` — early night, torch lit, three wolves closing in
- `?scene=gather` — beside a tree one swing from falling

`?probe=1` drives the game headlessly for a few seconds and writes a JSON
summary of what happened into a `#probe` element, for automated smoke tests.
