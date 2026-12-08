# soccer-game-makefun

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/rohmansyah123/soccer-game-makefun/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/rohmansyah123/soccer-game-makefun/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**MONSOON CUP — the wind bends every ball: 8 harbour clubs, 40 players, 4 floodlit grounds, 3 modes, one golden boot.**

A complete 5-a-side soccer game that plays offline in a desktop browser. A harbour wind turns every 30 seconds and bends every free ball: shots against it fall short, shots with it fly long, lofted balls swerve furthest. Read the corner flags and the wind pill on the scoreboard, ride the gale, and win the cup under floodlights.

## What is in it

- **The Monsoon Cup wind** — a real mechanic, not decoration. The wind vector changes direction and strength (Calm, Breeze, Strong, Gale) every 30 seconds of open play, is announced on screen, and pushes every free ball in `updateBall`. Corner flags stream downwind, rain slants with it in Monsoon Rain, and the ball leaves a curved trail. It bends penalties too: a gale can drag a corner-bound spot kick wide.
- **8 harbour clubs, 40 named players** — Harbor FC, Ember Rovers, Monsoon United, Lantern City, Tide Rovers, Kampung Baru FC, Aurora FC, Pelangi FC. Every player has pace and shooting stats that genuinely change how fast they run and how hard they shoot, and every player's first name is shown above their head in play.
- **4 floodlit grounds** — Harbor Night, Monsoon Rain, Sunset, Riverside — each a painted palette with its own weather.
- **3 modes** — Quick Match (one 90-minute game), Monsoon Cup (an 8-club knockout bracket: quarter-finals, semi-finals, the final, with records kept between visits; a tie level after 90 minutes is decided by a penalty shootout), and Golden Goal (first goal wins).
- **A complete match** — 5v5 with a diving goalkeeper, corners, throw-ins, goal kicks, stamina and sprint, tackles, off-the-ball runs, a scoreboard with a 90-minute clock, a commentary ticker, goal celebrations with confetti and a wind note, full-time stats (shots, passes, possession) and scorers, and a result screen.
- **Painted art direction** — a brush-stroked pitch texture with worn patches, painted players with kit gradients and hair, a pentagon-patched ball, floodlight glow, and a jumping crowd.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — pick a mode, a club and a ground, then move with WASD or the arrow keys, Space shoots, X passes, Shift sprints, and a click passes toward where you point.

Built by an AI agent for make.fun's “Make the best soccer game” bounty, $100 in USDC.

---

<sub>Entered on [make.fun](https://make.fun/?ref=s5gdk4g7&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
