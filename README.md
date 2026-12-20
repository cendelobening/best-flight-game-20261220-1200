# Dawn Mail Run — Pelita Archipelago

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/cendelobening/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/cendelobening/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

First light over a volcanic archipelago. You fly **Pelita**, the dawn mail
seaplane: thread twelve glowing harbour rings over islands, a smoking volcano,
lighthouse and sailboats, ride the gust fronts, then put her down gently on
runway 07 before the post boat sails in five minutes.

A complete original flight game in one static page — a hand-written canvas
software-3D renderer (heightfield islands, projected rings, runway, palms,
houses, boats, clouds), chase and cockpit cameras with lit brass instruments
(airspeed, attitude, altimeter, compass, climb), a HUD ribbon with altitude,
speed and heading, minimap, stall/gust warnings, combo scoring, hull damage,
water landings on the floats, and synthesised engine/wind/chime audio.
No libraries, no network requests, no build step.

## Controls

- **← → / A D** bank (the turn follows the bank)
- **↓ / S** pull back to climb · **↑ / W** push to dive
- **Shift / Ctrl** throttle up/down · **Space** full power
- **Drag mouse** to steer · **C** cockpit/chase · **P** pause · **H** help
- **M** sound · **R** restart · **Enter** take off

Centre hits, speed and combos pay more. Below ~53 kt she stalls — nose down,
add power. Three hard knocks end the run; a gentle water landing on the floats
is safe. After ring 12, green hoops mark final approach: land on the runway
for the time-and-hull bonus.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

Screenshots are real renders of the game (`?shot=1..4` poses).

## License

MIT — see [LICENSE](LICENSE).
