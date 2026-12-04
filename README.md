# best-space-exploration-game-20261204-1200

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/JuniHermawan/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/JuniHermawan/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Veilchart** — a complete, original space exploration game that plays offline in a desktop browser from its own static files. Fly the survey skiff *Kestrel* across a sector of ten hand-placed systems, chart every one, dodge two asteroid belts and periodic solar flares, and recover the five lost relics — Magma Heart, The First Lens, Choir Key, Veil Chart and Dawn Ember. Win when all five relics are aboard and the chart reads 100%.

Fuel burns only while you thrust (coasting is free): refill free at Solace, for 10 ore at Waystation Gull, or scoop hydrogen from the gas giant Pale Maw. Ore hides in the asteroid belts. The HUD tracks fuel, hull, ore, relics, chart, score and time; the expedition log records every find; the sector minimap shows the whole chart at a glance. Synth sound is generated live with WebAudio — no audio files.

## Run it

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080 in desktop Chrome
```

Controls: WASD / arrows thrust · click a system for autopilot · Q scan · E land / launch · P pause · M mute · R restart after the end.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library. Two runs write byte-identical output.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
