// The screenshot scenes behind ?shot=start|play|goal|end|cover|cup|league. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by the same
// autopilot a player would use (chase the ball, pass when pressed, shoot in range), so the
// frame is what a real match looks like and the same seed always gives the same frame. No
// scene is posed: the goal shot waits for a real goal, the end shot plays a whole match to
// full time, and the cover shot plays in a Monsoon Rain gale so the wind pill, the flags
// and the bent ball trail all show. The cup shot stages a real bracket: the player's
// quarter-final won 2–1, the rest of the round simulated.

import { MATCH_SECONDS, STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL, PHASE_FULLTIME, PHASE_GOAL } from './world.js';
import { createCup } from './cup.js';
import { createLeague } from './league.js';
import { SCREEN_BRACKET, SCREEN_OVER, SCREEN_PLAY, SCREEN_TABLE, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;
const START_SECONDS = 1.5;
const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 150;

/** The autopilot's orders for the human side: chase, pass when pressed, shoot in range. */
function autopilotHuman(world) {
  const state = world.state;
  const controlled = state.controlled;
  const ball = state.ball;
  if (!controlled) return { move: { x: 0, y: 0 }, sprint: false, shoot: false, pass: false, click: null };
  const goalX = 1184;
  const distGoal = Math.hypot(ball.x - goalX, ball.y - 360);
  const nearestOpp = state.players
    .filter((p) => p.team !== controlled.team)
    .reduce((best, p) => Math.min(best, Math.hypot(p.x - controlled.x, p.y - controlled.y)), Infinity);
  const move = { x: 0, y: 0 };
  if (ball.owner === controlled) {
    if (distGoal < 260) return { move, sprint: false, shoot: true, pass: false, click: null };
    // Pass only when a defender is right on top of the carrier; otherwise keep dribbling
    // toward goal, or the ball gets passed around forever and nobody ever shoots.
    if (nearestOpp < 30) return { move, sprint: false, shoot: false, pass: true, click: null };
    // Dribble toward goal, steering around the nearest opponent like the AI does.
    let tx = goalX;
    let ty = 360;
    const blocker = state.players
      .filter((p) => p.team !== controlled.team)
      .sort((a, b) => Math.hypot(a.x - controlled.x, a.y - controlled.y) - Math.hypot(b.x - controlled.x, b.y - controlled.y))[0];
    if (blocker && Math.hypot(blocker.x - controlled.x, blocker.y - controlled.y) < 90) {
      ty = blocker.y > controlled.y ? controlled.y - 90 : controlled.y + 90;
      ty = Math.min(586, Math.max(134, ty));
    }
    const dx = tx - controlled.x;
    const dy = ty - controlled.y;
    const length = Math.hypot(dx, dy) || 1;
    move.x = dx / length;
    move.y = dy / length;
    return { move, sprint: distGoal > 320, shoot: false, pass: false, click: null };
  }
  // No ball: run at it.
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const length = Math.hypot(dx, dy) || 1;
  move.x = dx / length;
  move.y = dy / length;
  return { move, sprint: length > 120, shoot: false, pass: false, click: null };
}

/** Step the world once with the autopilot driving the human side. */
function stepAutopilot(world) {
  return world.step(SAMPLE, autopilotHuman(world));
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start) and
 * return the screen to draw over it and the best result to show.
 */
export function stageShot(name, world) {
  if (name === 'cover') {
    // The cover: Monsoon Rain, a gale blowing east, 24 seconds of open play — the
    // painted pitch, the wind pill, the streaming flags and a bending ball trail.
    world.configure({ homeClub: 0, awayClub: 2, groundId: 1, mode: 'quick' });
    world.setWind(0, 3);
    for (let index = 0; index < PLAY_SECONDS / SAMPLE; index += 1) stepAutopilot(world);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'league') {
    // The table: the player's first league round won 2–0, the rest of the round
    // simulated — twelve clubs, a live table, your club's row in gold.
    const league = createLeague(0, world.state.random);
    const current = league.current;
    if (current) {
      const fixture = current.fixture;
      const homeScore = fixture.home === 0 ? 2 : 0;
      const awayScore = fixture.home === 0 ? 0 : 2;
      league.recordMatch(current.roundIndex, homeScore, awayScore);
    }
    world.reset();
    return { screen: SCREEN_TABLE, best: '', league };
  }
  if (name === 'cup') {
    // The bracket: the player's quarter-final won 2–1, the other ties simulated.
    const cup = createCup(0, world.state.random);
    const current = cup.current;
    if (current) {
      const fixture = current.fixture;
      const homeScore = fixture.home === 0 ? 2 : 1;
      const awayScore = fixture.home === 0 ? 1 : 2;
      cup.recordMatch(current.roundIndex, homeScore, awayScore);
    }
    world.reset();
    return { screen: SCREEN_BRACKET, best: '', cup };
  }
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / SAMPLE; index += 1) world.step(SAMPLE, null);
    return { screen: SCREEN_TITLE, best: '' };
  }
  if (name === 'play') {
    for (let index = 0; index < PLAY_SECONDS / SAMPLE; index += 1) stepAutopilot(world);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'goal') {
    for (let index = 0; index < GOAL_LIMIT_SECONDS / SAMPLE; index += 1) {
      const events = stepAutopilot(world);
      if (events & EVENT_GOAL) {
        // Freeze one second into the celebration, banner up and crowd jumping.
        for (let j = 0; j < 60; j += 1) world.step(SAMPLE, null);
        return { screen: SCREEN_PLAY, best: '' };
      }
      if (world.state.phase === PHASE_FULLTIME) break;
    }
    // No goal came in the window: take the latest scoreline as the play frame instead.
    return { screen: SCREEN_PLAY, best: '' };
  }
  // end: a whole match, played out to the final whistle. The step cap is generous: the
  // clock only runs in open play, and celebrations and set pieces eat wall steps.
  for (let index = 0; index < 600 / SAMPLE; index += 1) {
    const events = stepAutopilot(world);
    if (events & EVENT_FULLTIME || world.state.phase === PHASE_FULLTIME) break;
  }
  return { screen: SCREEN_OVER, best: world.resultText() };
}
