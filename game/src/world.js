// The match simulation: players, ball, goals, set pieces and the clock. The world knows
// nothing about the screen or the keyboard; the loop hands it one human input a step (or
// null, and every player is driven by the AI), and it answers with event flags.
//
// Teams are 5-a-side: a goalkeeper and four outfield players. Harbor FC (team 0) attacks the
// right-hand goal; Ember Rovers (team 1) attacks the left. A match lasts MATCH_SECONDS of
// real time, shown as 90 match minutes. After a goal the scorer celebrates, then the team
// that conceded kicks off. A ball out of play becomes a throw-in, a goal kick or a corner.

import {
  BALL,
  FIELD,
  FORMATION,
  GOAL_CELEBRATION,
  GROUND,
  KICKOFF_PAUSE,
  MATCH_SECONDS,
  NAMES,
  PLAYER,
  SET_PIECE_PAUSE,
  STATS,
  SURNAMES,
  TEAMS,
  WIND_CHANGE_SECONDS,
  WIND_DIRECTIONS,
  WIND_STRENGTHS,
  setMatchup,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICK = 4;
export const EVENT_TACKLE = 8;
export const EVENT_POST = 16;
export const EVENT_WHISTLE = 32;
export const EVENT_SAVE = 64;
/** The harbour wind has turned: direction and strength changed. */
export const EVENT_WIND = 128;
/** A penalty kick in a shootout has been decided. */
export const EVENT_PENALTY = 256;

/** Wind push on a free ball, px/s^2 per strength level (lofted balls catch more of it). */
export const WIND_ACCEL = 55;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_SETPIECE = 'setpiece';
export const PHASE_FULLTIME = 'fulltime';
/** A cup tie level after 90 minutes: decided by a penalty shootout. */
export const PHASE_PENALTIES = 'penalties';

const PITCH_W = FIELD.right - FIELD.left;
const PITCH_H = FIELD.bottom - FIELD.top;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a role stands when its team has no ball: formation slot, pulled toward the ball. */
function homePosition(player, ball, shift) {
  const slot = FORMATION[player.index];
  const ownGoalX = player.team === 0 ? FIELD.left : FIELD.right;
  const attackDir = TEAMS[player.team].attack;
  const slotX = ownGoalX + attackDir * slot.x * PITCH_W;
  const slotY = FIELD.top + slot.y * PITCH_H;
  if (player.role === 'GK') return { x: slotX, y: slotY };
  return {
    x: slotX + (ball.x - slotX) * shift,
    y: slotY + (ball.y - slotY) * shift,
  };
}

/** The nearest teammate to a point, optionally excluding one player. */
function nearestMate(players, team, x, y, exclude = null) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of players) {
    if (player.team !== team || player === exclude) continue;
    const d = distance(player.x, player.y, x, y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best;
}

function makePlayer(team, index, random) {
  const slot = FORMATION[index];
  const name = `${NAMES[team][index]} ${SURNAMES[team][index]}`;
  const stats = STATS[team][index] ?? { pace: 1, shooting: 1 };
  return {
    team,
    index,
    role: slot.role,
    isKeeper: slot.role === 'GK',
    name,
    pace: stats.pace,
    shooting: stats.shooting,
    number: [1, 4, 8, 10, 9][index],
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: TEAMS[team].attack,
    facingY: 0,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    tackleTimer: 0,
    kickCooldown: 0,
    runTarget: null,
    runTargetTimer: 0,
    clearTimer: 0,
    decideTimer: random() * 0.4,
    passTarget: null,
  };
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < 5; index += 1) players.push(makePlayer(team, index, random));
  }

  const state = {
    players,
    ball: { x: FIELD.centreX, y: FIELD.centreY, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: 0 },
    score: [0, 0],
    clock: 0,
    phase: PHASE_KICKOFF,
    phaseTimer: KICKOFF_PAUSE,
    kickoffTeam: 0,
    goalTeam: -1,
    goalMessage: '',
    // The player who last kicked the ball: a shot flies ownerless, so the goal
    // credits the shooter, not nobody.
    lastKicker: null,
    setPiece: null,
    controlled: null,
    stats: {
      shots: [0, 0],
      passes: [0, 0],
      tackles: [0, 0],
      possession: [0, 0],
    },
    crowd: 0,
    goalFlash: 0,
    random,
    // The Monsoon Cup wind: blows toward `angle` at `strength` 0–3, turning every
    // WIND_CHANGE_SECONDS of open play. `windToast` is the on-screen announcement.
    wind: { angle: Math.PI / 2, strength: 1, timer: WIND_CHANGE_SECONDS },
    windToast: { text: '', timer: 0 },
    // Recent free-ball positions, for the curved trail the renderer draws.
    trail: [],
    // Match commentary ticker: the last few lines, each with its age in seconds.
    commentary: [],
    // Confetti pieces thrown on a goal: {x, y, vx, vy, rot, vr, color, size}.
    confetti: [],
    // What the wind did to the last goal, for the celebration banner.
    goalWindNote: '',
    // Who scored, and when: {team, name, minute}.
    scorers: [],
    // A cup tie level after 90 minutes is decided here: {winner, homeScore, awayScore, line}.
    shootout: null,
    // The live shootout, while PHASE_PENALTIES runs; null otherwise.
    penalties: null,
    // The last penalty result, for the announcer.
    penaltyMessage: '',
    // 'quick' | 'cup' | 'golden' | 'league'; golden goal ends the match on the first goal.
    mode: 'quick',
    goldenGoal: false,
  };

  /** Push a line onto the commentary ticker (newest first, at most three). */
  function comment(text) {
    state.commentary.unshift({ text, age: 0 });
    if (state.commentary.length > 3) state.commentary.length = 3;
  }

  function placeForKickoff(team) {
    for (const player of players) {
      const home = homePosition(player, state.ball, 0);
      player.x = home.x;
      player.y = home.y;
      player.vx = 0;
      player.vy = 0;
      player.stamina = PLAYER.staminaMax;
      player.tackleTimer = 0;
      player.runTarget = null;
      if (player.team === team && player.role === 'FW') {
        player.x = FIELD.centreX - TEAMS[team].attack * 26;
        player.y = FIELD.centreY;
      }
      player.facing = TEAMS[player.team].attack;
      player.facingY = 0;
    }
    state.ball.x = FIELD.centreX;
    state.ball.y = FIELD.centreY;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
    state.ball.owner = players.find((p) => p.team === team && p.role === 'FW');
    state.ball.lastTouch = team;
  }

  function reset() {
    state.score = [0, 0];
    state.clock = 0;
    state.kickoffTeam = 0;
    state.goalTeam = -1;
    state.goalMessage = '';
    state.lastKicker = null;
    state.setPiece = null;
    state.crowd = 0;
    state.goalFlash = 0;
    state.wind = { angle: Math.PI / 2, strength: 1, timer: WIND_CHANGE_SECONDS };
    state.windToast = { text: '', timer: 0 };
    state.trail = [];
    state.commentary = [];
    state.confetti = [];
    state.goalWindNote = '';
    state.scorers = [];
    state.shootout = null;
    state.penalties = null;
    state.penaltyMessage = '';
    state.stats = { shots: [0, 0], passes: [0, 0], tackles: [0, 0], possession: [0, 0] };
    placeForKickoff(0);
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = KICKOFF_PAUSE;
    state.controlled = players.find((p) => p.team === 0 && p.role === 'FW');
    comment(`Kick-off! ${TEAMS[0].name} vs ${TEAMS[1].name} — watch the wind.`);
  }

  /**
   * Pick the two clubs, the ground and the mode for the next match, then rebuild the
   * players from the new clubs and reset. `homeClub`/`awayClub` are club ids from CLUBS,
   * `groundId` a ground id from GROUNDS, `mode` is 'quick' | 'cup' | 'golden' | 'league'.
   */
  function configure({ homeClub = 0, awayClub = 1, groundId = 0, mode = 'quick' } = {}) {
    setMatchup(homeClub, awayClub, groundId);
    state.mode = mode;
    state.goldenGoal = mode === 'golden';
    state.players.length = 0;
    for (let team = 0; team < 2; team += 1) {
      for (let index = 0; index < 5; index += 1) state.players.push(makePlayer(team, index, random));
    }
    reset();
  }

  /** Force the wind for a staged screenshot: direction index into WIND_DIRECTIONS, strength 0–3. */
  function setWind(directionIndex, strength) {
    const dir = WIND_DIRECTIONS[directionIndex] ?? WIND_DIRECTIONS[0];
    state.wind.angle = dir.angle;
    state.wind.strength = Math.max(0, Math.min(3, strength));
    state.wind.timer = WIND_CHANGE_SECONDS;
  }

  function goalMouthY() {
    return { low: FIELD.centreY - FIELD.goalHalf, high: FIELD.centreY + FIELD.goalHalf };
  }

  /** Start a set piece: ball at the spot, taker beside it, everyone else kept clear. */
  function startSetPiece(type, team, x, y) {
    const taker = nearestMate(players, team, x, y);
    state.ball.x = clamp(x, FIELD.left, FIELD.right);
    state.ball.y = clamp(y, FIELD.top, FIELD.bottom);
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
    state.ball.owner = taker;
    state.ball.lastTouch = team;
    if (taker) {
      const dir = team === 0 ? -1 : 1;
      taker.x = state.ball.x + dir * 22;
      taker.y = state.ball.y;
    }
    for (const player of players) {
      if (player === taker) continue;
      const d = distance(player.x, player.y, state.ball.x, state.ball.y);
      if (d < 70) {
        const angle = Math.atan2(player.y - state.ball.y, player.x - state.ball.x);
        player.x = state.ball.x + Math.cos(angle) * 70;
        player.y = state.ball.y + Math.sin(angle) * 70;
      }
    }
    state.setPiece = { type, team, x: state.ball.x, y: state.ball.y };
    state.phase = PHASE_SETPIECE;
    state.phaseTimer = SET_PIECE_PAUSE;
  }

  function onBallOut() {
    const ball = state.ball;
    const mouth = goalMouthY();
    const inMouth = ball.y > mouth.low && ball.y < mouth.high;
    if (ball.x < FIELD.left) {
      if (inMouth) return { goal: 1 };
      // Behind the left goal line: corner if the defence touched it last, else a goal kick.
      if (ball.lastTouch === 1) startSetPiece('corner', 0, FIELD.left + 6, ball.y < FIELD.centreY ? FIELD.top + 6 : FIELD.bottom - 6);
      else startSetPiece('goal kick', 1, FIELD.left + 110, ball.y < FIELD.centreY ? FIELD.centreY - 110 : FIELD.centreY + 110);
      return {};
    }
    if (ball.x > FIELD.right) {
      if (inMouth) return { goal: 0 };
      if (ball.lastTouch === 0) startSetPiece('corner', 1, FIELD.right - 6, ball.y < FIELD.centreY ? FIELD.top + 6 : FIELD.bottom - 6);
      else startSetPiece('goal kick', 0, FIELD.right - 110, ball.y < FIELD.centreY ? FIELD.centreY - 110 : FIELD.centreY + 110);
      return {};
    }
    if (ball.y < FIELD.top || ball.y > FIELD.bottom) {
      const y = ball.y < FIELD.top ? FIELD.top + 8 : FIELD.bottom - 8;
      startSetPiece('throw-in', 1 - ball.lastTouch, clamp(ball.x, FIELD.left + 20, FIELD.right - 20), y);
      return {};
    }
    return {};
  }

  function onGoal(team) {
    state.score[team] += 1;
    state.goalTeam = team;
    const scorer = state.ball.owner ?? state.lastKicker;
    state.goalMessage = scorer ? `GOAL! ${scorer.name} scores for ${TEAMS[team].name}!` : `GOAL! ${TEAMS[team].name} score!`;
    // What the wind did to this goal: the celebration banner names it.
    const windNote =
      state.wind.strength === 3 ? 'The gale bent it in!'
      : state.wind.strength === 2 ? 'Strong wind bent it in!'
      : state.wind.strength === 1 ? 'A breeze helped it on its way.'
      : '';
    state.goalWindNote = windNote;
    if (scorer) {
      state.scorers.push({ team, name: scorer.name, minute: Math.min(90, Math.floor((state.clock / MATCH_SECONDS) * 90) + 1) });
    }
    comment(windNote ? `${state.goalMessage} ${windNote}` : state.goalMessage);
    // Confetti over the pitch: gold, white, both kits, red and green.
    const confettiColors = ['#f2c94c', '#f2f7f3', TEAMS[0].kit, TEAMS[1].kit, '#e8574b', '#7ee081'];
    state.confetti = [];
    for (let i = 0; i < 90; i += 1) {
      state.confetti.push({
        x: FIELD.left + random() * (FIELD.right - FIELD.left),
        y: FIELD.top - 40 - random() * 160,
        vx: (random() - 0.5) * 36,
        vy: 55 + random() * 85,
        rot: random() * Math.PI * 2,
        vr: (random() - 0.5) * 6,
        color: confettiColors[Math.floor(random() * confettiColors.length)],
        size: 4 + random() * 5,
      });
    }
    state.phase = PHASE_GOAL;
    state.phaseTimer = GOAL_CELEBRATION;
    state.crowd = 1;
    state.goalFlash = 1;
    state.ball.vx = 0;
    state.ball.vy = 0;
    return EVENT_GOAL;
  }

  function kickBall(player, targetX, targetY, speed, lift = 0) {
    const ball = state.ball;
    const dx = targetX - ball.x;
    const dy = targetY - ball.y;
    const length = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / length) * speed;
    ball.vy = (dy / length) * speed;
    ball.vz = lift;
    ball.owner = null;
    ball.lastTouch = player.team;
    state.lastKicker = player;
    player.kickCooldown = 0.25;
    player.facing = dx >= 0 ? 1 : -1;
    player.facingY = dy / length;
    return EVENT_KICK;
  }

  /** Pick the best pass target: open, ahead of the carrier, in the given direction. */
  function choosePass(player, dirX, dirY) {
    const ball = state.ball;
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== player.team || mate === player) continue;
      const dx = mate.x - ball.x;
      const dy = mate.y - ball.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 30) continue;
      const alignment = (dx * dirX + dy * dirY) / dist;
      // Openness: distance to the nearest opponent.
      let nearestOpp = Infinity;
      for (const opp of players) {
        if (opp.team === player.team) continue;
        nearestOpp = Math.min(nearestOpp, distance(mate.x, mate.y, opp.x, opp.y));
      }
      const forward = (mate.x - ball.x) * TEAMS[player.team].attack;
      const score = alignment * 2 + Math.min(nearestOpp, 200) / 100 + forward / 200 - dist / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function shootAtGoal(player) {
    const ball = state.ball;
    const attackDir = TEAMS[player.team].attack;
    const goalX = attackDir === 1 ? FIELD.right + 10 : FIELD.left - 10;
    // Aim for a corner of the mouth, away from the goalkeeper.
    const keeper = players.find((p) => p.team !== player.team && p.isKeeper);
    const mouth = goalMouthY();
    const keeperSide = keeper ? (keeper.y > FIELD.centreY ? 1 : -1) : 0;
    const aimY = FIELD.centreY - keeperSide * (FIELD.goalHalf - 18) + (random() - 0.5) * 44;
    const dist = distance(ball.x, ball.y, goalX, aimY);
    const power = clamp(BALL.shootSpeed * (0.85 + dist / 1400), 480, BALL.shootSpeed + 120) * player.shooting;
    state.stats.shots[player.team] += 1;
    return kickBall(player, goalX, clamp(aimY, mouth.low + 6, mouth.high - 6), power, 130 + random() * 90);
  }

  function passBall(player, dirX, dirY) {
    const target = choosePass(player, dirX, dirY);
    if (!target) return EVENT_NONE;
    const ball = state.ball;
    // Lead the target: pass where they will be, not where they are.
    const lead = 0.35;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const dist = distance(ball.x, ball.y, tx, ty);
    const speed = clamp(BALL.passSpeed * (0.75 + dist / 700), 320, 560);
    state.stats.passes[player.team] += 1;
    player.passTarget = target;
    return kickBall(player, tx, ty, speed, 0);
  }

  /** Move a player toward a point at a speed, with stamina and sprint handled by the caller. */
  function movePlayer(player, tx, ty, speed, dt) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) {
      player.vx *= 0.8;
      player.vy *= 0.8;
      return;
    }
    const step = Math.min(dist, speed * dt);
    player.vx = (dx / dist) * speed;
    player.vy = (dy / dist) * speed;
    player.x += (dx / dist) * step;
    player.y += (dy / dist) * step;
    if (Math.abs(dx) > 6) player.facing = dx >= 0 ? 1 : -1;
    player.facingY = clamp(dy / dist, -1, 1);
  }

  function playerSpeed(player, sprinting) {
    // A player's pace is real: a fast winger genuinely outruns a slow defender.
    // A wet pitch is heavy underfoot: everyone runs a touch slower in the rain.
    const wet = GROUND.weather === 'rain' ? 0.97 : 1;
    const base = (player.isKeeper ? PLAYER.keeperSpeed : PLAYER.speed) * (player.pace ?? 1) * wet;
    if (!sprinting) return base;
    if (player.stamina <= PLAYER.staminaTiredBelow) return base * 0.92;
    return base * PLAYER.sprintMultiplier;
  }

  function updateStamina(player, sprinting, dt) {
    if (sprinting && player.stamina > 0) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
  }

  /** The AI brain for one player when it is not the human-controlled one. */
  function aiControl(player, dt) {
    const ball = state.ball;
    const attackDir = TEAMS[player.team].attack;
    const goalX = attackDir === 1 ? FIELD.right : FIELD.left;
    const ownGoalX = attackDir === 1 ? FIELD.left : FIELD.right;
    const myTeamHasBall = ball.owner !== null && ball.owner.team === player.team;
    const ballLoose = ball.owner === null;
    const dBall = distance(player.x, player.y, ball.x, ball.y);

    // The carrier: dribble upfield, pass when pressed, shoot when in range.
    if (ball.owner === player) {
      player.decideTimer -= dt;
      const distGoal = distance(ball.x, ball.y, goalX, FIELD.centreY);
      const nearestOpp = players
        .filter((p) => p.team !== player.team)
        .reduce((best, p) => Math.min(best, distance(player.x, player.y, p.x, p.y)), Infinity);
      // A shot needs a clear sight of goal: close in, or no defender close enough to block.
      // Shooting is never gated by the think timer: a striker in range shoots on sight.
      if (distGoal < 220 && (distGoal < 150 || nearestOpp > 50)) {
        player.decideTimer = 0.5 + random() * 0.5;
        return { action: 'shoot' };
      }
      // A defender right on the carrier forces the pass at once, settle time or not.
      if (nearestOpp < 20) {
        player.decideTimer = 0.6 + random() * 0.6;
        return { action: 'pass', dirX: attackDir, dirY: 0 };
      }
      if (nearestOpp < 38 && player.decideTimer <= 0) {
        player.decideTimer = 0.6 + random() * 0.6;
        return { action: 'pass', dirX: attackDir, dirY: 0 };
      }
      // Dribble: toward goal, steering around the nearest opponent. Carrying the ball
      // costs a little pace, which is what lets a defender catch a dribbler.
      let tx = goalX - attackDir * 40;
      let ty = FIELD.centreY;
      const blocker = players
        .filter((p) => p.team !== player.team)
        .sort((a, b) => distance(player.x, player.y, a.x, a.y) - distance(player.x, player.y, b.x, b.y))[0];
      if (blocker && distance(player.x, player.y, blocker.x, blocker.y) < 90) {
        ty = blocker.y > player.y ? player.y - 90 : player.y + 90;
        ty = clamp(ty, FIELD.top + 30, FIELD.bottom - 30);
      }
      const sprint = dBall < 200 && nearestOpp > 60;
      movePlayer(player, tx, ty, playerSpeed(player, sprint) * 0.98, dt);
      updateStamina(player, sprint, dt);
      player.sprinting = sprint;
      return { action: 'none' };
    }

    // Goalkeeper: guard the line, track the ball; rush a loose ball in the box; dive
    // across when a fast shot is heading for the goal.
    if (player.isKeeper) {
      const dirToGoal = attackDir === 1 ? -1 : 1;
      const vToward = ball.vx * dirToGoal;
      if (!ball.owner && vToward > 380) {
        const distToLine = (ownGoalX - ball.x) * dirToGoal;
        const timeToLine = distToLine / vToward;
        const predictedY = ball.y + ball.vy * timeToLine;
        if (timeToLine > 0 && timeToLine < 0.9 && Math.abs(predictedY - FIELD.centreY) < FIELD.goalHalf + 30) {
          const guardX = ownGoalX + (attackDir === 1 ? 34 : -34);
          // A dive is faster than a run: the keeper throws himself across the goal.
          movePlayer(player, guardX, clamp(predictedY, FIELD.centreY - FIELD.goalHalf - 6, FIELD.centreY + FIELD.goalHalf + 6), playerSpeed(player, true) * 1.3, dt);
          updateStamina(player, true, dt);
          player.sprinting = true;
          return { action: 'none' };
        }
      }
      const inBox = ballLoose && Math.abs(ball.x - ownGoalX) < 190 && Math.abs(ball.y - FIELD.centreY) < 170;
      if (inBox) {
        movePlayer(player, ball.x, ball.y, playerSpeed(player, true), dt);
        updateStamina(player, true, dt);
        player.sprinting = true;
        return { action: 'none' };
      }
      const guardX = ownGoalX + (attackDir === 1 ? 34 : -34);
      const guardY = clamp(FIELD.centreY + (ball.y - FIELD.centreY) * 0.62, FIELD.centreY - FIELD.goalHalf - 10, FIELD.centreY + FIELD.goalHalf + 10);
      movePlayer(player, guardX, guardY, playerSpeed(player, false), dt);
      updateStamina(player, false, dt);
      player.sprinting = false;
      return { action: 'none' };
    }

    // A loose ball: the nearest outfield player of each side chases it.
    if (ballLoose) {
      const nearest = nearestMate(players, player.team, ball.x, ball.y);
      const nearestOutfield = players
        .filter((p) => p.team === player.team && !p.isKeeper)
        .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y))[0];
      if (player === nearestOutfield || player === nearest) {
        const sprint = dBall > 60;
        movePlayer(player, ball.x, ball.y, playerSpeed(player, sprint), dt);
        updateStamina(player, sprint, dt);
        player.sprinting = sprint;
        return { action: 'none' };
      }
    } else if (!myTeamHasBall) {
      // Defending: the nearest outfield player presses the carrier; the rest hold shape.
      const presser = players
        .filter((p) => p.team === player.team && !p.isKeeper)
        .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y))[0];
      if (player === presser) {
        movePlayer(player, ball.x, ball.y, playerSpeed(player, true), dt);
        updateStamina(player, true, dt);
        player.sprinting = true;
        return { action: 'none' };
      }
    }

    // Holding shape: formation slot pulled toward the ball, with a run toward a pass target.
    const home = homePosition(player, ball, myTeamHasBall ? 0.38 : 0.3);
    let tx = home.x;
    let ty = home.y;
    if (myTeamHasBall && ball.owner && ball.owner.passTarget === player) {
      tx = ball.x + attackDir * 60;
      ty = clamp(ball.y + (player.y - ball.y) * 0.4, FIELD.top + 20, FIELD.bottom - 20);
    }
    if (player.runTarget && player.runTargetTimer > 0) {
      tx = player.runTarget.x;
      ty = player.runTarget.y;
      player.runTargetTimer -= dt;
    }
    movePlayer(player, tx, ty, playerSpeed(player, false), dt);
    updateStamina(player, false, dt);
    player.sprinting = false;
    return { action: 'none' };
  }

  function separatePlayers() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 4;
        if (dist > 0.01 && dist < min) {
          const push = (min - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
    for (const player of players) {
      player.x = clamp(player.x, FIELD.left - 30, FIELD.right + 30);
      player.y = clamp(player.y, FIELD.top - 30, FIELD.bottom + 30);
    }
  }

  function updateBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      const owner = ball.owner;
      ball.x = owner.x + owner.facing * PLAYER.dribbleGap;
      ball.y = owner.y + owner.facingY * PLAYER.dribbleGap * 0.6;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.z = 0;
      ball.vz = 0;
      return EVENT_NONE;
    }
    // The Monsoon Cup wind bends every free ball: against it a shot falls short, with
    // it a shot flies long. Lofted balls catch more of it. The trail remembers the bend.
    const wind = state.wind;
    if (wind.strength > 0) {
      const loft = ball.z > 20 ? 1.8 : 1;
      const push = WIND_ACCEL * wind.strength * loft * dt;
      ball.vx += Math.cos(wind.angle) * push;
      ball.vy += Math.sin(wind.angle) * push;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    ball.vz -= 520 * dt;
    if (ball.z < 0) {
      ball.z = 0;
      ball.vz = 0;
    }
    // A wet pitch is slippery: in the rain the ball keeps rolling almost twice
    // as far, so a heavy touch runs away and a through ball skids long.
    const damp = Math.exp(-BALL.friction * (GROUND.weather === 'rain' ? 0.55 : 1) * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    state.trail.push({ x: ball.x, y: ball.y - ball.z * 0.45 });
    if (state.trail.length > 14) state.trail.shift();
    // A ball at rest stays at rest — but only just: the threshold must sit below one
    // step of wind push (2.75 px/s on the ground, 4.95 lofted, in a gale), or the
    // wind could never set a still ball rolling and the hook would be a lie for
    // every loose ball. Friction still bleeds a slow ball to a stop without wind.
    if (Math.hypot(ball.vx, ball.vy) < 1.5) {
      ball.vx = 0;
      ball.vy = 0;
    }
    // The posts: two small circles at the mouth's corners bounce the ball back.
    const mouth = goalMouthY();
    let events = EVENT_NONE;
    for (const postY of [mouth.low, mouth.high]) {
      for (const postX of [FIELD.left, FIELD.right]) {
        const d = distance(ball.x, ball.y, postX, postY);
        if (d < BALL.radius + 5 && d > 0.01) {
          const nx = (ball.x - postX) / d;
          const ny = (ball.y - postY) / d;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
            ball.vx *= 0.7;
            ball.vy *= 0.7;
            events |= EVENT_POST;
          }
          ball.x = postX + nx * (BALL.radius + 5);
          ball.y = postY + ny * (BALL.radius + 5);
        }
      }
    }
    return events;
  }

  /** Traps, steals and saves once the ball has moved this step. */
  function resolveBallContacts(dt) {
    const ball = state.ball;
    let events = EVENT_NONE;
    if (ball.owner) {
      // A tackle: an opponent stays on the carrier long enough to win the ball.
      const owner = ball.owner;
      for (const opp of players) {
        if (opp.team === owner.team) continue;
        if (distance(opp.x, opp.y, ball.x, ball.y) < PLAYER.radius + 4) {
          opp.tackleTimer += dt;
          if (opp.tackleTimer >= PLAYER.tackleSeconds) {
            opp.tackleTimer = 0;
            ball.owner = opp;
            ball.lastTouch = opp.team;
            ball.vx = 0;
            ball.vy = 0;
            opp.decideTimer = 0.6 + random() * 0.4;
            state.stats.tackles[opp.team] += 1;
            state.controlled = pickControlled();
            events |= EVENT_TACKLE;
            return events;
          }
        } else {
          opp.tackleTimer = Math.max(0, opp.tackleTimer - dt * 2);
        }
      }
      return events;
    }
    const speed = Math.hypot(ball.vx, ball.vy);
    for (const player of players) {
      if (player.kickCooldown > 0) continue;
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < PLAYER.radius + BALL.radius - 2) {
        if (speed < PLAYER.trapSpeed && ball.z < 24) {
          ball.owner = player;
          ball.lastTouch = player.team;
          ball.vx = 0;
          ball.vy = 0;
          ball.z = 0;
          ball.vz = 0;
          // A first touch needs a beat to settle: no instant pass the moment the ball arrives.
          player.decideTimer = 0.5 + random() * 0.3;
          state.controlled = pickControlled();
          return events;
        }
        // Too fast to trap: the ball is deflected, and a keeper's touch is a save.
        const nx = (ball.x - player.x) / (d || 1);
        const ny = (ball.y - player.y) / (d || 1);
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 1.6 * dot * nx;
          ball.vy -= 1.6 * dot * ny;
          ball.vx *= 0.55;
          ball.vy *= 0.55;
          ball.lastTouch = player.team;
          if (player.isKeeper) {
            events |= EVENT_SAVE;
            comment(`Saved! ${player.name} dives to deny ${TEAMS[1 - player.team].name}!`);
          } else {
            events |= EVENT_POST;
            comment(`Off the woodwork! ${TEAMS[1 - player.team].name} denied by the post.`);
          }
          player.kickCooldown = 0.2;
        }
      }
    }
    return events;
  }

  function pickControlled() {
    // The controlled player is the outfield Harbor player nearest the ball; the keeper only
    // when it holds the ball.
    const ball = state.ball;
    if (ball.owner && ball.owner.team === 0) return ball.owner;
    let best = null;
    let bestDistance = Infinity;
    for (const player of players) {
      if (player.team !== 0 || player.isKeeper) continue;
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = player;
      }
    }
    return best ?? players.find((p) => p.team === 0 && p.role === 'FW');
  }

  function humanControl(player, human, dt) {
    const ball = state.ball;
    let events = EVENT_NONE;
    const sprint = human.sprint && player.stamina > 0;
    const speed = playerSpeed(player, sprint);
    // A click is consumed by the first step that sees it, so one click is one order.
    const click = human.click;
    human.click = null;
    if (click && !ball.owner) {
      // No ball: run toward the clicked point.
      player.runTarget = click;
      player.runTargetTimer = 1.2;
    }
    if (player.runTarget && player.runTargetTimer > 0 && (human.move.x !== 0 || human.move.y !== 0)) {
      player.runTarget = null;
    }
    let tx = player.x + human.move.x * 60;
    let ty = player.y + human.move.y * 60;
    if (player.runTarget && player.runTargetTimer > 0) {
      tx = player.runTarget.x;
      ty = player.runTarget.y;
      player.runTargetTimer -= dt;
    }
    movePlayer(player, tx, ty, speed, dt);
    updateStamina(player, sprint && (human.move.x !== 0 || human.move.y !== 0), dt);
    player.sprinting = sprint;

    if (ball.owner === player && player.kickCooldown <= 0) {
      if (human.shoot) {
        events |= shootAtGoal(player);
      } else if (human.pass) {
        const dirX = human.move.x !== 0 || human.move.y !== 0 ? human.move.x : player.facing;
        const dirY = human.move.y !== 0 ? human.move.y : player.facingY;
        events |= passBall(player, dirX, dirY);
      } else if (click) {
        // Click with the ball: pass toward the click, or shoot when it is on the goal.
        const attackDir = TEAMS[0].attack;
        const goalX = attackDir === 1 ? FIELD.right : FIELD.left;
        const mouth = goalMouthY();
        if (click.x > goalX - 70 && click.y > mouth.low - 20 && click.y < mouth.high + 20) {
          events |= shootAtGoal(player);
        } else {
          const dx = click.x - ball.x;
          const dy = click.y - ball.y;
          const length = Math.hypot(dx, dy) || 1;
          events |= passBall(player, dx / length, dy / length);
        }
      }
    }
    return events;
  }

  // ---- Penalty shootout: a cup tie level after 90 minutes. ----
  /** How far the penalty spot sits from the goal line (the spot dot is drawn there). */
  const PENALTY_SPOT = 108;
  const PENALTY_FLY_SECONDS = 0.45;
  const PENALTY_RESULT_SECONDS = 1.3;
  /** How far the wind drags a penalty, px per strength level. */
  const PENALTY_WIND_DRAG = 8;
  /** Who takes the kicks, in order: the forward, the midfielders, the defender. */
  const PENALTY_TAKERS = [4, 2, 3, 1];

  function penaltyMouth() {
    return { low: FIELD.centreY - FIELD.goalHalf, high: FIELD.centreY + FIELD.goalHalf };
  }

  function startPenalties() {
    state.penalties = {
      kicks: [],
      order: [
        { team: 0 }, { team: 1 }, { team: 0 }, { team: 1 }, { team: 0 },
        { team: 1 }, { team: 0 }, { team: 1 }, { team: 0 }, { team: 1 },
      ],
      current: 0,
      score: [0, 0],
      taken: [0, 0],
      stage: 'aim',
      timer: 1.0,
      aim: { x: 0, y: FIELD.centreY },
      winner: -1,
      message: '',
      taker: null,
      keeper: null,
      kickRequested: false,
      lastGoal: false,
      lastResult: '',
      ballFrom: { x: 0, y: 0 },
      ballTo: { x: 0, y: 0 },
      ballT: 0,
    };
    state.shootout = null;
    state.phase = PHASE_PENALTIES;
    comment('Full time — level! The tie goes to a penalty shootout.');
    setupPenaltyKick();
  }

  function setupPenaltyKick() {
    const pen = state.penalties;
    // Sudden death: the order grows a pair at a time while the scores stay level.
    if (pen.current >= pen.order.length) {
      pen.order.push({ team: 0 }, { team: 1 });
    }
    const kick = pen.order[pen.current];
    const takerIndex = PENALTY_TAKERS[pen.taken[kick.team] % PENALTY_TAKERS.length];
    const taker = players.find((p) => p.team === kick.team && p.index === takerIndex);
    const keeper = players.find((p) => p.team !== kick.team && p.isKeeper);
    const attackDir = TEAMS[kick.team].attack;
    const goalX = attackDir === 1 ? FIELD.right : FIELD.left;
    const spotX = goalX - attackDir * PENALTY_SPOT;
    pen.taker = taker;
    pen.keeper = keeper;
    pen.stage = 'aim';
    // The human takes their time; the AI kicks shortly. A human who waits 30 seconds
    // gets an automatic corner-bound kick, so a shootout can never deadlock.
    pen.timer = kick.team === 0 ? 30 : 0.9;
    pen.kickRequested = false;
    pen.lastGoal = false;
    pen.aim = { x: goalX + attackDir * 8, y: FIELD.centreY };
    pen.message = `Penalty ${pen.taken[0] + pen.taken[1] + 1} — ${taker.name} (${TEAMS[kick.team].short}) to take it`;
    // Positions: taker at the spot, keeper on the line, everyone else in formation.
    if (taker) {
      taker.x = spotX - attackDir * 22;
      taker.y = FIELD.centreY;
      taker.vx = 0;
      taker.vy = 0;
      taker.facing = attackDir;
    }
    if (keeper) {
      keeper.x = goalX - attackDir * 12;
      keeper.y = FIELD.centreY;
      keeper.vx = 0;
      keeper.vy = 0;
      keeper.facing = -attackDir;
    }
    for (const player of players) {
      if (player === taker || player === keeper) continue;
      const home = homePosition(player, state.ball, 0);
      player.x = home.x;
      player.y = home.y;
      player.vx = 0;
      player.vy = 0;
    }
    state.ball.x = spotX;
    state.ball.y = FIELD.centreY;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.z = 0;
    state.ball.vz = 0;
    state.ball.owner = null;
    state.controlled = taker && taker.team === 0 ? taker : keeper;
  }

  /** An AI taker aims: usually a corner, sometimes down the middle. */
  function aiPenaltyAim() {
    const pen = state.penalties;
    const taker = pen.taker;
    const attackDir = TEAMS[taker.team].attack;
    const goalX = attackDir === 1 ? FIELD.right : FIELD.left;
    const mouth = penaltyMouth();
    const corner = random() < 0.7;
    pen.aim = {
      x: goalX + attackDir * (6 + random() * 14),
      y: corner
        ? (random() < 0.5 ? mouth.low + 8 + random() * 12 : mouth.high - 8 - random() * 12)
        : FIELD.centreY + (random() - 0.5) * 40,
    };
  }

  /** Decide the kick at the current aim: goal, save, post or wide. The wind drags the shot. */
  function takePenaltyKick() {
    const pen = state.penalties;
    const taker = pen.taker;
    if (!taker || pen.stage !== 'aim') return;
    const attackDir = TEAMS[taker.team].attack;
    const mouth = penaltyMouth();
    // The wind drags the shot: a gale can bend a corner-bound penalty wide.
    const effX = pen.aim.x + Math.cos(state.wind.angle) * state.wind.strength * PENALTY_WIND_DRAG;
    const effY = pen.aim.y + Math.sin(state.wind.angle) * state.wind.strength * PENALTY_WIND_DRAG;
    const windWord = state.wind.strength === 3 ? 'The gale bends it! ' : state.wind.strength === 2 ? 'Strong wind bends it! ' : '';
    let result;
    let message;
    const nearPost = Math.min(Math.abs(effY - mouth.low), Math.abs(effY - mouth.high)) < 8;
    if (effY < mouth.low || effY > mouth.high || random() < 0.04) {
      result = 'miss';
      message = `${windWord}${taker.name} blazes it wide!`;
    } else if (nearPost && random() < 0.35) {
      result = 'post';
      message = `Off the post! ${taker.name} is inches away.`;
    } else {
      // The keeper dives to one of three zones and reads the taker two times in five;
      // a corner is harder to reach than one down the middle.
      const zone = effY < mouth.low + 44 ? 0 : effY > mouth.high - 44 ? 2 : 1;
      const keeperZone = random() < 0.4 ? zone : Math.floor(random() * 3);
      const corner = Math.min(Math.abs(effY - mouth.low), Math.abs(effY - mouth.high)) < 22;
      const saveChance = keeperZone === zone ? (corner ? 0.5 : 0.8) : 0.03;
      if (random() < saveChance) {
        result = 'saved';
        message = `Saved! ${pen.keeper ? pen.keeper.name : 'The keeper'} dives the right way!`;
      } else {
        result = 'goal';
        message = `GOAL! ${taker.name} scores! ${windWord}`;
      }
    }
    pen.kicks.push({ team: taker.team, taker: taker.name, result });
    pen.taken[taker.team] += 1;
    if (result === 'goal') pen.score[taker.team] += 1;
    pen.lastResult = result;
    pen.lastGoal = result === 'goal';
    pen.message = message;
    comment(message);
    state.penaltyMessage = message;
    pen.ballFrom = { x: state.ball.x, y: state.ball.y };
    pen.ballTo = { x: effX, y: effY };
    pen.ballT = 0;
    pen.stage = 'fly';
    pen.timer = PENALTY_FLY_SECONDS;
    if (result === 'goal') {
      state.crowd = 1;
      state.goalFlash = 1;
    }
  }

  /** -1 while the shootout is undecided, else the winning team (0 or 1). */
  function penaltyWinner() {
    const pen = state.penalties;
    const [a, b] = pen.taken;
    const [sa, sb] = pen.score;
    if (a !== b) return -1; // a round is only decided once both sides have kicked
    const round = a;
    if (round < 3) return -1;
    if (round < 5) {
      // Early finish: the leader cannot be caught in the kicks that remain.
      if (sa - sb > 5 - round) return 0;
      if (sb - sa > 5 - round) return 1;
      return -1;
    }
    // Five rounds each, or sudden death: a difference after a full round decides it.
    if (sa !== sb) return sa > sb ? 0 : 1;
    return -1;
  }

  function stepPenalties(dt, human) {
    const pen = state.penalties;
    if (!pen) return EVENT_NONE;
    if (pen.stage === 'aim') {
      const taker = pen.taker;
      const attackDir = TEAMS[taker.team].attack;
      const goalX = attackDir === 1 ? FIELD.right : FIELD.left;
      const mouth = penaltyMouth();
      if (human && taker.team === 0) {
        // The human aims with WASD/arrows and shoots with Space, or clicks the mouth.
        const speed = 260;
        pen.aim.y = clamp(pen.aim.y + (human.move.y || 0) * speed * dt, mouth.low + 6, mouth.high - 6);
        pen.aim.x = clamp(pen.aim.x + (human.move.x || 0) * attackDir * speed * dt, goalX - 24, goalX + 26);
        const click = human.click;
        human.click = null;
        if (click) {
          pen.aim.x = clamp(click.x, goalX - 24, goalX + 26);
          pen.aim.y = clamp(click.y, mouth.low + 6, mouth.high - 6);
          takePenaltyKick();
          return EVENT_NONE;
        }
        if (human.shoot || pen.kickRequested) {
          takePenaltyKick();
          return EVENT_NONE;
        }
        pen.timer -= dt;
        if (pen.timer <= 0) {
          // The human waited too long: the taker picks a corner and goes.
          aiPenaltyAim();
          takePenaltyKick();
        }
        return EVENT_NONE;
      }
      // An AI taker: a short pause, then a corner-bound shot.
      pen.timer -= dt;
      if (pen.timer <= 0) {
        aiPenaltyAim();
        takePenaltyKick();
      }
      return EVENT_NONE;
    }
    if (pen.stage === 'fly') {
      pen.timer -= dt;
      pen.ballT = Math.min(1, pen.ballT + dt / PENALTY_FLY_SECONDS);
      const t = pen.ballT;
      state.ball.x = pen.ballFrom.x + (pen.ballTo.x - pen.ballFrom.x) * t;
      state.ball.y = pen.ballFrom.y + (pen.ballTo.y - pen.ballFrom.y) * t;
      state.ball.z = Math.sin(t * Math.PI) * 14;
      if (pen.timer <= 0) {
        state.ball.x = pen.ballTo.x;
        state.ball.y = pen.ballTo.y;
        state.ball.z = 0;
        pen.stage = 'result';
        pen.timer = PENALTY_RESULT_SECONDS;
        return EVENT_PENALTY;
      }
      return EVENT_NONE;
    }
    // Stage 'result': the crowd reads the score, then the next kick — or the shootout ends.
    pen.timer -= dt;
    if (pen.timer <= 0) {
      const winner = penaltyWinner();
      if (winner !== -1) {
        pen.winner = winner;
        state.shootout = {
          winner,
          homeScore: pen.score[0],
          awayScore: pen.score[1],
          line: `${TEAMS[winner].name} win the shootout ${pen.score[0]}–${pen.score[1]}!`,
        };
        state.phase = PHASE_FULLTIME;
        return EVENT_FULLTIME | EVENT_WHISTLE;
      }
      pen.current += 1;
      setupPenaltyKick();
    }
    return EVENT_NONE;
  }

  function step(dt, human) {
    let events = EVENT_NONE;
    state.crowd = Math.max(0, state.crowd - dt * 0.25);
    state.goalFlash = Math.max(0, state.goalFlash - dt * 0.8);
    for (const player of players) player.kickCooldown = Math.max(0, player.kickCooldown - dt);
    // The ticker ages: lines fade out and drop off after 40 seconds.
    for (const line of state.commentary) line.age += dt;
    state.commentary = state.commentary.filter((line) => line.age < 40);
    // Confetti falls while the crowd celebrates, then clears off the pitch.
    for (const piece of state.confetti) {
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.rot += piece.vr * dt;
    }
    state.confetti = state.confetti.filter((piece) => piece.y < FIELD.bottom + 30);

    if (state.phase === PHASE_FULLTIME) return events;

    if (state.phase === PHASE_GOAL) {
      state.phaseTimer -= dt;
      // Players jog back toward their halves while the crowd celebrates.
      for (const player of players) {
        const home = homePosition(player, state.ball, 0);
        movePlayer(player, home.x, home.y, PLAYER.speed * 0.5, dt);
      }
      if (state.phaseTimer <= 0) {
        // Golden goal: the first goal ends the match on the spot.
        if (state.goldenGoal) {
          state.phase = PHASE_FULLTIME;
          return events | EVENT_FULLTIME | EVENT_WHISTLE;
        }
        if (state.clock >= MATCH_SECONDS) {
          // A cup tie level after 90 minutes goes to penalties, not a replay.
          if (state.mode === 'cup' && state.score[0] === state.score[1]) {
            startPenalties();
            return events;
          }
          state.phase = PHASE_FULLTIME;
          return events | EVENT_FULLTIME | EVENT_WHISTLE;
        }
        state.kickoffTeam = 1 - state.goalTeam;
        placeForKickoff(state.kickoffTeam);
        state.phase = PHASE_KICKOFF;
        state.phaseTimer = KICKOFF_PAUSE;
        state.controlled = pickControlled();
        return events | EVENT_WHISTLE;
      }
      return events;
    }

    if (state.phase === PHASE_KICKOFF || state.phase === PHASE_SETPIECE) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = PHASE_PLAY;
        state.setPiece = null;
        events |= EVENT_WHISTLE;
      }
      return events;
    }

    if (state.phase === PHASE_PENALTIES) {
      return stepPenalties(dt, human);
    }

    // PHASE_PLAY
    state.clock += dt;
    state.windToast.timer = Math.max(0, state.windToast.timer - dt);
    if (state.ball.owner) state.stats.possession[state.ball.owner.team] += dt;

    // The harbour wind turns: a new direction and strength, announced on screen.
    state.wind.timer -= dt;
    if (state.wind.timer <= 0) {
      state.wind.timer = WIND_CHANGE_SECONDS;
      const dir = WIND_DIRECTIONS[Math.floor(random() * WIND_DIRECTIONS.length)];
      // Strength 1–3, with a calm spell one time in four.
      const strength = random() < 0.25 ? 0 : 1 + Math.floor(random() * 3);
      state.wind.angle = dir.angle;
      state.wind.strength = strength;
      const label = strength === 0 ? 'Wind drops — calm air' : `Wind turns — now blowing ${dir.label} ${dir.arrow}`;
      state.windToast = { text: label, timer: 3.5 };
      comment(label + (strength > 0 ? ` · ${WIND_STRENGTHS[strength]}.` : '.'));
      events |= EVENT_WIND;
    }

    if (!state.controlled) state.controlled = pickControlled();
    // Re-pick the controlled player when possession changes hands.
    if (state.ball.owner && state.ball.owner.team === 0) state.controlled = state.ball.owner;
    else if (!state.ball.owner) {
      const nearest = pickControlled();
      if (nearest && distance(nearest.x, nearest.y, state.ball.x, state.ball.y) < 120) state.controlled = nearest;
    }

    for (const player of players) {
      if (player === state.controlled && human) {
        events |= humanControl(player, human, dt);
      } else {
        const decision = aiControl(player, dt);
        if (decision.action === 'shoot') events |= shootAtGoal(player);
        else if (decision.action === 'pass') events |= passBall(player, decision.dirX, decision.dirY);
      }
      // A keeper that holds the ball clears it upfield instead of standing still.
      if (state.ball.owner === player && player.isKeeper) {
        player.clearTimer += dt;
        if (player.clearTimer > 0.9) {
          player.clearTimer = 0;
          const attackDir = TEAMS[player.team].attack;
          events |= kickBall(player, FIELD.centreX + attackDir * 320, FIELD.centreY + (random() - 0.5) * 260, BALL.clearSpeed, 90);
        }
      } else {
        player.clearTimer = 0;
      }
    }

    separatePlayers();
    events |= updateBall(dt);
    events |= resolveBallContacts(dt);

    // Out of play or a goal, decided by where the ball ended up. A carrier who dribbles
    // the ball over the goal line scores too, so the goal check runs with an owner as well.
    const ball = state.ball;
    const mouth = goalMouthY();
    const inMouth = ball.y > mouth.low && ball.y < mouth.high;
    if (ball.owner) {
      if (inMouth && ball.x < FIELD.left) events |= onGoal(1);
      else if (inMouth && ball.x > FIELD.right) events |= onGoal(0);
    } else if (ball.x < FIELD.left || ball.x > FIELD.right || ball.y < FIELD.top || ball.y > FIELD.bottom) {
      const out = onBallOut();
      if (out.goal !== undefined) events |= onGoal(out.goal);
    }

    if (state.clock >= MATCH_SECONDS && state.phase === PHASE_PLAY) {
      state.clock = MATCH_SECONDS;
      // A cup tie level after 90 minutes goes to penalties, not a replay.
      if (state.mode === 'cup' && state.score[0] === state.score[1]) {
        startPenalties();
      } else {
        state.phase = PHASE_FULLTIME;
        events |= EVENT_FULLTIME | EVENT_WHISTLE;
      }
    }
    return events;
  }

  reset();

  return {
    state,
    reset,
    step,
    configure,
    setWind,
    /** Aim the current penalty at (x, y) in pitch coordinates; the next kick uses it. */
    penaltyAim(x, y) {
      if (state.penalties) state.penalties.aim = { x, y };
    },
    /** Take the current penalty now, at the current aim (the play-test drives this). */
    penaltyKick() {
      if (state.penalties && state.penalties.stage === 'aim') state.penalties.kickRequested = true;
    },
    /** The match minute shown on the clock, 1 to 90. */
    matchMinute() {
      return Math.min(90, Math.floor((state.clock / MATCH_SECONDS) * 90) + 1);
    },
    /** 'Harbor FC 2 - 1 Ember Rovers', for the scoreboard. */
    scoreText() {
      return `${TEAMS[0].short} ${state.score[0]} - ${state.score[1]} ${TEAMS[1].short}`;
    },
    resultText() {
      if (state.shootout) return state.shootout.line;
      const tie = state.mode === 'cup' ? 'wins the cup tie!' : 'wins the match!';
      if (state.score[0] > state.score[1]) return `${TEAMS[0].name} ${tie}`;
      if (state.score[1] > state.score[0]) return `${TEAMS[1].name} ${tie}`;
      return 'A draw after 90 minutes — honours shared.';
    },
  };
}
