// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), sounds answer its events, and the
// renderer paints what is there. The game moves between four screens: title, play, paused
// and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
// window.__soccer exposes the live state for play-testing: { state, screen, version }.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createSound } from './audio.js';
import {
  ACTION_CONFIRM,
  ACTION_MUTE,
  ACTION_PASS,
  ACTION_PAUSE,
  ACTION_SHOOT,
  createInput,
} from './input.js';
import {
  EVENT_FULLTIME,
  EVENT_GOAL,
  EVENT_KICK,
  EVENT_POST,
  EVENT_SAVE,
  EVENT_TACKLE,
  EVENT_WHISTLE,
  PHASE_FULLTIME,
  createWorld,
} from './world.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

window.__soccer = { state: world.state, screen: SCREEN_TITLE, version: 1 };

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  window.__soccer.screen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, world, scene.screen, scene.best, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toLogical(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.unlock();
    sound.startCrowd();
    sound.whistle(1);
    announce(`Kick-off. Harbor FC against Ember Rovers. You play Harbor FC.`);
  }

  function endMatch() {
    screen = SCREEN_OVER;
    const result = world.resultText();
    const line = `${world.state.score[0]}-${world.state.score[1]} vs Ember Rovers`;
    if (world.state.score[0] > world.state.score[1]) saveBest(line);
    sound.whistle(3);
    announce(`Full time. ${result}`);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      sound.goalCheer();
      sound.crowdSwell();
      sound.whistle(1);
      announce(world.state.goalMessage);
    }
    if (events & EVENT_KICK) sound.kick(1);
    if (events & EVENT_TACKLE) sound.tackle();
    if (events & EVENT_POST) sound.bounce();
    if (events & EVENT_SAVE) {
      sound.bounce();
      announce('Saved by the keeper!');
    }
    if (events & EVENT_WHISTLE) sound.whistle(1);
    if (events & EVENT_FULLTIME) endMatch();
  }

  /** Read this frame's one-shot presses; returns the shoot/pass flags for the first step. */
  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & (ACTION_CONFIRM | ACTION_SHOOT | ACTION_PASS)) {
        startMatch();
        // The press that started the match must not also shoot or pass at kick-off.
        return { shoot: false, pass: false };
      }
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    return { shoot: Boolean(actions & ACTION_SHOOT), pass: Boolean(actions & ACTION_PASS) };
  }

  function step(frameInput) {
    const human = {
      move: input.moveVector(),
      sprint: input.isSprinting(),
      shoot: frameInput.shoot,
      pass: frameInput.pass,
      click: input.takeClick(),
    };
    // Shoot and pass are one-shot: only the first step of the frame may use them.
    frameInput.shoot = false;
    frameInput.pass = false;
    const events = world.step(STEP, human);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const frameInput = handleActions();
    if (screen === SCREEN_TITLE) {
      // The title sits over a match idling in the background.
      while (accumulator >= STEP) {
        world.step(STEP, null);
        accumulator -= STEP;
        if (world.state.phase === PHASE_FULLTIME) world.reset();
      }
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step(frameInput);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    window.__soccer.screen = screen;
    renderer.draw(world.state, world, screen, best, now);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Harbor Cup Soccer. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
