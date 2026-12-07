// Every tuning number, team and colour in one place. The pitch is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// Harbor Cup Soccer is a 5v5 match: a goalkeeper and four outfield players a side, played
// top-down on a striped pitch with two goals, a scoreboard and a 90-minute clock that runs
// over 120 real seconds.

export const FIELD = {
  width: 1280,
  height: 720,
  // The playable pitch, inside the stands.
  left: 96,
  right: 1184,
  top: 104,
  bottom: 616,
  // Goal mouth: centred vertically, 132 tall; goals are 30 deep, outside the pitch.
  goalHalf: 66,
  goalDepth: 30,
  centreX: 640,
  centreY: 360,
};

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Real seconds of play in a match; the clock shows 90 match minutes over this span. */
export const MATCH_SECONDS = 120;

/** How long the goal celebration and the kickoff pause last, in seconds. */
export const GOAL_CELEBRATION = 2.4;
export const KICKOFF_PAUSE = 0.9;
export const SET_PIECE_PAUSE = 1.0;

export const BALL = {
  radius: 7,
  // Velocity falls by this fraction every second while the ball rolls free.
  friction: 0.55,
  maxSpeed: 900,
  passSpeed: 470,
  shootSpeed: 610,
  clearSpeed: 520,
};

export const PLAYER = {
  radius: 13,
  speed: 215,
  sprintMultiplier: 1.32,
  keeperSpeed: 195,
  // Stamina: sprint drains, rest restores; a tired player runs at walk speed while sprinting.
  staminaMax: 100,
  staminaDrain: 32,
  staminaRegen: 14,
  staminaTiredBelow: 18,
  // A loose ball slower than this can be trapped; faster, it is only deflected.
  trapSpeed: 330,
  // How long an opponent must stay on the ball carrier to win the ball.
  tackleSeconds: 0.5,
  // How far ahead of its owner a dribbled ball sits.
  dribbleGap: 17,
};

export const TEAMS = [
  {
    id: 0,
    name: 'Harbor FC',
    short: 'HAR',
    // Attacks the right-hand goal.
    attack: 1,
    kit: '#38b6e8',
    kitTrim: '#ffffff',
    shorts: '#0d3b52',
    skin: '#e8b98d',
    keeperKit: '#f2c94c',
  },
  {
    id: 1,
    name: 'Ember Rovers',
    short: 'EMB',
    // Attacks the left-hand goal.
    attack: -1,
    kit: '#e8574b',
    kitTrim: '#ffd166',
    shorts: '#3d1414',
    skin: '#c98d64',
    keeperKit: '#7ee081',
  },
];

// First names and surnames invented for this game; no real club or player is used.
export const NAMES = {
  0: ['Rian', 'Bimo', 'Dimas', 'Fajar', 'Arka'],
  1: ['Seno', 'Tegar', 'Yoga', 'Raka', 'Ilham'],
};
export const SURNAMES = {
  0: ['Saputra', 'Wijaya', 'Pratama', 'Santoso', 'Nugroho'],
  1: ['Maulana', 'Firmansyah', 'Hidayat', 'Ramadhan', 'Setiawan'],
};

// Formation slots as fractions of the pitch (x from own goal to opponent goal, y across),
// for the five roles: goalkeeper, defender, midfielder, midfielder, forward.
export const FORMATION = [
  { x: 0.045, y: 0.5, role: 'GK' },
  { x: 0.22, y: 0.5, role: 'DF' },
  { x: 0.42, y: 0.28, role: 'MF' },
  { x: 0.42, y: 0.72, role: 'MF' },
  { x: 0.62, y: 0.5, role: 'FW' },
];

export const PALETTE = {
  backdrop: '#0d1f16',
  stand: '#12291d',
  standSeat: '#1d3a2a',
  pitchA: '#2f9e4f',
  pitchB: '#2a8f47',
  line: '#eaf6ec',
  lineSoft: 'rgba(234, 246, 236, 0.55)',
  goalFrame: '#f4f6f4',
  goalNet: 'rgba(255, 255, 255, 0.35)',
  panel: 'rgba(10, 26, 18, 0.92)',
  panelEdge: '#2f6b45',
  text: '#f2f7f3',
  muted: '#a8c4b2',
  gold: '#f2c94c',
  home: '#38b6e8',
  away: '#e8574b',
  ball: '#ffffff',
  shadow: 'rgba(0, 0, 0, 0.28)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result (biggest winning margin, then most goals) is kept between visits. */
export const BEST_KEY = 'harbor-cup-soccer.best';
