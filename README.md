# Skyring Courier

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/js2005happy/skyring-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/js2005happy/skyring-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

An original little flight game built for make.fun's best flight game
bounty. You are the valley post: thread **twelve golden rings** strung
down a river valley between two ridges, then put the plane down on the
grass strip beyond them before the fuel runs dry.

## How it flies

- **Chase view over real terrain** — patchwork fields, a wandering river,
  pine foothills and snow-capped ridges, all projected from a heightfield
  function on a plain 2D canvas. No engine, no assets, no network.
- **Honest arcade physics** — banking is what turns her, pitching up
  bleeds speed, too slow is a stall with the nose dropping and a warning
  warble, and the ground is exactly as hard as it looks.
- **Lit instruments** — compass tape with heading, altitude and speed
  tapes, an attitude ball, throttle and fuel gauges, climb rate, ring
  pips for the whole course, and one amber arrow to whatever you owe next.
- **A landing that counts** — the strip has threshold markings, edge
  lights, a windsock and hangars; arrive gentle, flat, aligned and slow,
  or the debrief tells you precisely which one you skipped.
- **Synthesized sound** — a puttering engine that follows the throttle,
  wind that rises with airspeed, a chime per ring, and a soft thud if
  the day goes wrong.

Controls: arrows or WASD to pitch and bank, mouse to steer, wheel or
E/Q for throttle, P pause, M mute, R restart, Enter to take off.

## Layout

Static files, no build step: `game/index.html` plus ES modules under
`game/src/` (`world`, `flight`, `render`, `hud`, `input`, `sound`).
`main.ts` at the root hands the game in, copying `game/` and
`screenshots/` to `/output` and writing `dossier.json` with the vendored
make.fun library in `vendor/`. Screenshots are staged scenes of the game
itself (`?shot=flight|landing|title|end`), captured in Chromium at
1280×720.
