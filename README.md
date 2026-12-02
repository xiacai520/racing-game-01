# Sunset Apex GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/xiacai520/racing-game-01/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/xiacai520/racing-game-01/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Sunset Apex GP** is an original top-down circuit racing game, built for make.fun's [Make the best racing game](https://make.fun/c/best-racing-game-20261202-2000) bounty ($100 in USDC). Three laps around the Sunset Apex circuit against three AI rivals — win the start, hold the racing line through the esses, and don't bin it in the hairpin.

## How to play

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/` is plain static files and runs offline in any desktop browser.

| Control | Action |
| --- | --- |
| ↑ / W | Throttle |
| ↓ / S or Space | Brake / reverse |
| ← → or A / D | Steer (mouse: hold either side of the car) |
| Enter / click | Start the race / race again |
| R | Instant restart |
| P | Pause |
| M | Mute |

## The game

- **A real circuit** — a closed loop with a fast sweeper, downhill esses, a hairpin and a tight infield kink, drawn with kerbs, a dashed centre line and a chequered start/finish line. The whole track is visible in one screenshot.
- **Laps that mean something** — 16 checkpoints around the loop must be passed in order before the start line counts a lap; cutting the infield never counts. 3 laps, live lap / last / best times, and a results screen with the full lap breakdown.
- **Rivals** — NOVA, VEX and PIP drive the racing line at their own pace, brake for corners and lift when stuck behind a slower car. Position is live (1st–4th) and decided by total progress.
- **Driving feel** — speed-sensitive steering, grass that drags you down, a hard barrier wall that bounces you off, car-to-car bumps, and a countdown light gantry (3-2-1-GO).
- **Sound** — synthesized WebAudio engine hum that follows speed, skid noise, countdown beeps, a lap chime and a finish fanfare (no audio files).
- **HUD** — position and lap top left, race / last / best times top right, big km/h speedometer bottom right, and a live minimap with all four cars.

## Layout

- `game/` — the playable game: `index.html` plus `src/` modules (`config`, `random`, `track`, `audio`, `input`, `engine`, `render`, `shots`, `main`). No libraries vendored; everything is hand-written.
- `screenshots/` — 4 real renders of the game (title / race / battle / finish), taken in headless Chromium from deterministic `?shot=` scenes.
- `main.ts` — the entry program (Node 22, standard library only): copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the kit's `vendor/makefun-game.ts`.
- `serve.ts` — a tiny static server for local play-testing.

## Build the dossier locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
