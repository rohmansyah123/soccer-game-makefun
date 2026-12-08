# Monsoon Cup — design notes

One line: **the harbour wind turns every 30 seconds and bends every free ball.**

## Why the wind is a mechanic, not decoration

Most soccer games paint weather on top of a fixed simulation. Here the wind *is* the
simulation's second player:

- **It is a vector, not a mood.** Direction (8 compass points) and strength (Calm,
  Breeze, Strong, Gale) change every 30 seconds of open play. Every free ball is
  pushed by `WIND_ACCEL × strength` per second, and a lofted ball catches 1.8× more
  of it. A shot against a gale falls short; a shot with it flies long; a cross
  swerves off its line. The ball's trail curves so the bend is visible, not just felt.
- **It is readable before it is felt.** The wind pill under the scoreboard names the
  direction and strength, the corner flags stream downwind, and rain slants with it on
  Monsoon Rain. A player who reads the flag shoots differently from one who doesn't —
  that is the skill the game tests.
- **It touches every phase of play.** Open-play shots and passes, corners and goal
  kicks (the taker chooses a spot knowing the wind), and penalties: a gale drags a
  penalty 24 px sideways, enough to bend a corner-bound kick wide. The goal banner
  names what the wind did to the goal, so a win against the wind feels earned.
- **It is fair.** The wind is the same for both teams, it is announced when it turns,
  and it never decides a match by itself — it bends shots, it does not score them.

## What a match asks of the player

1. **Read** the pill and the flags before every shot.
2. **Ride** the wind when it is behind you — shoot earlier, aim further, lift the ball.
3. **Respect** it when it is against you — pass instead of shooting, keep the ball low.
4. **Adapt** when it turns mid-attack: a 30-second window is long enough to plan a move
   and short enough that the plan has to change.

## v3 additions

- **Named players.** Every player carries a first name above their head, so the 40
  named players are visible in play, not only in a menu. The ticker and the goal
  banner use the names too: goals belong to someone.
- **Commentary ticker.** The last three lines of the match — kick-off, wind turns,
  saves, posts, goals — run along the bottom of the screen, so the wind's effect is
  narrated as it happens.
- **A goal worth celebrating.** `GOOOL!`, confetti over the pitch, the crowd jumping,
  and the wind note on the banner: what the wind did to *that* goal.
- **Penalty shootouts.** A cup tie level after 90 minutes is decided by five kicks
  each, then sudden death — no replays. The taker aims (WASD, or click the mouth),
  the keeper reads the taker two times in five, corners are harder to save than shots
  down the middle, and the wind can bend a penalty wide. The bracket marks a
  shootout win with `(p)`.
- **Full-time scorers.** The result screen lists who scored and when, next to the
  shots, passes and possession.
