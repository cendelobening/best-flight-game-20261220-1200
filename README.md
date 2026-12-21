# Ember Canyon — Sunset Ring Race

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/cendelobening/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/cendelobening/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

Golden hour over a strata canyon. You fly **Ember**, an orange racer chasing a
translucent rival ghost through twelve glowing rings above a sunset river —
past saguaros, mesas, hot-air balloons, a waterfall and a natural stone arch —
burning cyan boost gates for speed, then lining up on the lit runway 07
before the light dies.

A complete original flight game in one static page — a hand-written canvas
software-3D renderer (banded canyon walls with cliff cracks and sunlit rims,
projected rings and boost gates, stone arch, runway with approach strobes),
chase and cockpit cameras with lit instruments (airspeed, attitude,
altimeter, heading, throttle) and warning lamps, a big readable HUD with
altitude, speed, heading, compass ribbon, score, combo, timer, throttle and
hull, a course minimap tracking you, the rival and every ring, stall
warnings, wall-strike damage with respawn at the last ring, particles, speed
lines, and synthesised engine/wind/chime audio.
No libraries, no network requests, no build step.

## Controls

- **← → / A D** bank (the turn follows the bank)
- **↓ / S** pull back to climb · **↑ / W** push to dive
- **Shift / Ctrl** throttle up/down · **Space** boost
- **Drag mouse** to steer · **C** cockpit/chase · **P** pause · **H** help
- **M** sound · **R** restart · **Enter** take off

Centre hits, speed and combos pay more; every fourth gate is a cyan boost
gate. Below ~58 kt she stalls — nose down, add power. Three hard knocks
(river or canyon wall) end the run; each knock respawns you at the last ring.
After ring 12, green hoops mark final approach: touch down on runway 07 for
the time-and-hull bonus.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

Screenshots are real renders of the game (`?shot=1..4` poses).

## License

MIT — see [LICENSE](LICENSE).
