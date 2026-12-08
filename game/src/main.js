// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), sounds answer its events, and the
// renderer paints what is there. The game moves between screens: title, mode, team,
// ground, play, paused, full time, the Monsoon Cup bracket between cup ties, and the
// Monsoon League table between league rounds.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end|cover|cup (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. window.__soccer exposes the live state for play-testing:
// { state, screen, version, cup }.

import { BEST_KEY, CLUBS, GROUNDS, STEP, TEAMS } from './config.js';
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
  EVENT_PENALTY,
  EVENT_POST,
  EVENT_SAVE,
  EVENT_TACKLE,
  EVENT_WHISTLE,
  EVENT_WIND,
  PHASE_FULLTIME,
  createWorld,
} from './world.js';
import { createCup } from './cup.js';
import { createLeague } from './league.js';
import {
  SCREEN_BRACKET,
  SCREEN_GROUND,
  SCREEN_MODE,
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TABLE,
  SCREEN_TEAM,
  SCREEN_TITLE,
  createRenderer,
} from './render.js';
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

window.__soccer = { state: world.state, screen: SCREEN_TITLE, version: 4, cup: null, league: null, world };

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
  window.__soccer.cup = scene.cup ?? null;
  window.__soccer.league = scene.league ?? null;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, world, scene.screen, scene.best, performance.now(), {
      cup: scene.cup ?? null,
      cupRecord: scene.cup ? scene.cup.recordLine() : '',
      league: scene.league ?? null,
      leagueRecord: scene.league ? scene.league.recordLine() : '',
      leagueMessage: scene.league ? 'Round 1 done — the table is live.' : '',
    });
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
  let cup = null;
  let cupRecord = '';
  let cupMessage = '';
  let league = null;
  let leagueRecord = '';
  let leagueMessage = '';
  let accumulator = 0;
  let last = performance.now();
  let lastNav = 0;

  // The mode menu and the current selection; rebuilt whenever a menu opens.
  let menu = { title: '', subtitle: '', rows: [], selected: 0, footnote: '' };

  // The match about to be played: the player's club, the opponent, the ground, the mode.
  let playerClub = 0;
  let opponentClub = 1;
  let groundId = 0;
  let mode = 'quick';

  function openMenu(title, subtitle, rows, footnote) {
    menu = { title, subtitle, rows, selected: 0, footnote };
    // A click that opened this menu must not also pick a row in it.
    input.takeClick();
  }

  function openModeMenu() {
    openMenu(
      'CHOOSE A MODE',
      'Four ways to play under the floodlights',
      [
        'Quick Match — one 90-minute game',
        'Monsoon Cup — 8 clubs, win 3 ties to lift the cup',
        'Golden Goal — first goal wins the match',
        'Monsoon League — 12 clubs, 5 rounds, live table',
      ],
      'Arrow keys or click to choose · Enter to confirm',
    );
    screen = SCREEN_MODE;
  }

  function openTeamMenu() {
    openMenu(
      'CHOOSE YOUR CLUB',
      '12 harbour clubs, 60 players — pace and shooting are real',
      CLUBS.map((club) => `${club.name}  ·  ${club.short}`),
      'Arrow keys or click to choose · Enter to confirm',
    );
    screen = SCREEN_TEAM;
  }

  function openGroundMenu() {
    openMenu(
      'CHOOSE A GROUND',
      'Six grounds — rain makes the wind bite harder',
      GROUNDS.map((ground) => `${ground.name} — ${ground.tag}`),
      'Arrow keys or click to choose · Enter to confirm',
    );
    screen = SCREEN_GROUND;
  }

  function pickOpponent() {
    const others = CLUBS.map((c) => c.id).filter((id) => id !== playerClub);
    return others[Math.floor(Math.random() * others.length)];
  }

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.configure({ homeClub: playerClub, awayClub: opponentClub, groundId, mode });
    accumulator = 0;
    // A click that started the match must not also become a run order.
    input.takeClick();
    screen = SCREEN_PLAY;
    sound.unlock();
    sound.startCrowd();
    sound.whistle(1);
    announce(`Kick-off. ${TEAMS[0].name} against ${TEAMS[1].name}. You play ${TEAMS[0].name}. Watch the wind.`);
  }

  function startCupTie() {
    const current = cup.current;
    if (!current) {
      screen = SCREEN_TITLE;
      return;
    }
    const fixture = current.fixture;
    opponentClub = fixture.home === playerClub ? fixture.away : fixture.home;
    cupMessage = `${current.roundIndex === 0 ? 'Quarter-final' : current.roundIndex === 1 ? 'Semi-final' : 'The Final'}: ${CLUBS[playerClub].name} vs ${CLUBS[opponentClub].name}`;
    startMatch();
  }

  function startLeagueMatch() {
    const current = league.current;
    if (!current) {
      screen = SCREEN_TITLE;
      return;
    }
    const fixture = current.fixture;
    opponentClub = fixture.home === playerClub ? fixture.away : fixture.home;
    leagueMessage = `League · Round ${current.roundIndex + 1} of 5: ${CLUBS[playerClub].name} vs ${CLUBS[opponentClub].name}`;
    startMatch();
  }

  function endMatch() {
    screen = SCREEN_OVER;
    const result = world.resultText();
    const line = `${world.state.score[0]}-${world.state.score[1]} vs ${TEAMS[1].name}`;
    if (mode !== 'cup' && world.state.score[0] > world.state.score[1]) saveBest(line);
    if (mode === 'cup' && cup) {
      // The bracket scores by its own home/away: map the world's score onto the fixture.
      // A shootout brings its own score — the 90-minute draw is not what the bracket shows.
      const current = cup.current;
      const fixture = current?.fixture;
      const shootout = world.state.shootout;
      let homeScore;
      let awayScore;
      let decidedByPens = false;
      if (shootout) {
        // The shootout scores are the match's home/away (team 0 is always the player's
        // club); the fixture's home/away can be the other way round, so map them.
        const matchHome = shootout.homeScore;
        const matchAway = shootout.awayScore;
        homeScore = fixture && fixture.home === playerClub ? matchHome : matchAway;
        awayScore = fixture && fixture.home === playerClub ? matchAway : matchHome;
        decidedByPens = true;
      } else {
        homeScore = fixture && fixture.home === playerClub ? world.state.score[0] : world.state.score[1];
        awayScore = fixture && fixture.home === playerClub ? world.state.score[1] : world.state.score[0];
      }
      const outcome = current ? cup.recordMatch(current.roundIndex, homeScore, awayScore, decidedByPens) : 'eliminated';
      cupRecord = cup.recordLine();
      window.__soccer.cup = cup;
      cupMessage =
        outcome === 'champion'
          ? `${CLUBS[playerClub].name} are Monsoon Cup champions!`
          : outcome === 'advanced'
            ? decidedByPens
              ? `${CLUBS[playerClub].name} go through on penalties!`
              : `${CLUBS[playerClub].name} go through!`
            : outcome === 'replay'
              ? `A draw — the tie goes to a replay.`
              : `${CLUBS[playerClub].name} are out of the Monsoon Cup.`;
    }
    if (mode === 'league' && league) {
      // The table scores by its own home/away: map the world's score onto the fixture.
      const current = league.current;
      const fixture = current?.fixture;
      const homeScore = fixture && fixture.home === playerClub ? world.state.score[0] : world.state.score[1];
      const awayScore = fixture && fixture.home === playerClub ? world.state.score[1] : world.state.score[0];
      const outcome = current ? league.recordMatch(current.roundIndex, homeScore, awayScore) : 'done';
      leagueRecord = league.recordLine();
      window.__soccer.league = league;
      leagueMessage =
        outcome === 'champion'
          ? `${CLUBS[playerClub].name} are Monsoon League champions!`
          : outcome === 'done'
            ? `${CLUBS[playerClub].name} finish the season — check the final table.`
            : `Round ${current ? current.roundIndex + 1 : ''} done — check the table!`;
    }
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
    if (events & EVENT_WIND) {
      announce(world.state.windToast.text);
    }
    if (events & EVENT_PENALTY) {
      if (world.state.penalties?.lastGoal) {
        sound.goalCheer();
        sound.crowdSwell();
      }
      if (world.state.penaltyMessage) announce(world.state.penaltyMessage);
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

  /** A click on a menu row selects it (and confirms); arrow keys move the selection. */
  function menuInput(now) {
    const click = input.takeClick();
    if (click) {
      // Rows mirror the renderer's menu: first row at y 196, 46 tall, 10 gap, 560 wide.
      const rowH = 46;
      const gap = 10;
      const y0 = 196;
      const x0 = (1280 - 560) / 2;
      if (click.x >= x0 && click.x <= x0 + 560) {
        const index = Math.floor((click.y - y0) / (rowH + gap));
        if (index >= 0 && index < menu.rows.length) {
          menu.selected = index;
          return 'confirm';
        }
      }
    }
    const move = input.moveVector();
    if ((move.y < -0.5 || move.y > 0.5) && now - lastNav > 180) {
      lastNav = now;
      menu.selected = (menu.selected + (move.y > 0 ? 1 : -1) + menu.rows.length) % menu.rows.length;
    }
    return null;
  }

  /** Read this frame's one-shot presses; returns the shoot/pass flags for the first step. */
  function handleActions(now) {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & (ACTION_CONFIRM | ACTION_SHOOT | ACTION_PASS)) openModeMenu();
    } else if (screen === SCREEN_MODE || screen === SCREEN_TEAM || screen === SCREEN_GROUND) {
      const picked = menuInput(now);
      if (picked === 'confirm' || actions & (ACTION_CONFIRM | ACTION_SHOOT | ACTION_PASS)) {
        if (screen === SCREEN_MODE) {
          mode = ['quick', 'cup', 'golden', 'league'][menu.selected];
          openTeamMenu();
        } else if (screen === SCREEN_TEAM) {
          playerClub = menu.selected;
          if (mode === 'cup') {
            cup = createCup(playerClub, createRandom(seed));
            window.__soccer.cup = cup;
            cupRecord = cup.recordLine();
          } else if (mode === 'league') {
            league = createLeague(playerClub, createRandom(seed));
            window.__soccer.league = league;
            leagueRecord = league.recordLine();
          } else {
            opponentClub = pickOpponent();
          }
          openGroundMenu();
        } else {
          groundId = menu.selected;
          if (mode === 'cup') startCupTie();
          else if (mode === 'league') startLeagueMatch();
          else startMatch();
        }
      }
    } else if (screen === SCREEN_OVER) {
      if (actions & (ACTION_CONFIRM | ACTION_SHOOT | ACTION_PASS)) {
        if (mode === 'cup') screen = SCREEN_BRACKET;
        else if (mode === 'league') screen = SCREEN_TABLE;
        else startMatch();
      }
    } else if (screen === SCREEN_BRACKET) {
      if (actions & (ACTION_CONFIRM | ACTION_SHOOT | ACTION_PASS)) {
        if (!cup || cup.over) {
          cup = null;
          window.__soccer.cup = null;
          screen = SCREEN_TITLE;
        } else {
          startCupTie();
        }
      }
    } else if (screen === SCREEN_TABLE) {
      if (actions & (ACTION_CONFIRM | ACTION_SHOOT | ACTION_PASS)) {
        if (!league || league.over) {
          league = null;
          window.__soccer.league = null;
          screen = SCREEN_TITLE;
        } else {
          startLeagueMatch();
        }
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
    const frameInput = handleActions(now);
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
    renderer.draw(world.state, world, screen, best, now, {
      menu,
      cup,
      cupRecord,
      cupMessage,
      league,
      leagueRecord,
      leagueMessage,
    });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Monsoon Cup Soccer. Press Space or click to choose a mode.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
