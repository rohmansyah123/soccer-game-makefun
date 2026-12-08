// Every tuning number, team and colour in one place. The pitch is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// Monsoon Cup Soccer is a 5v5 match: a goalkeeper and four outfield players a side, played
// top-down on a painted pitch with two goals, a scoreboard and a 90-minute clock that runs
// over 120 real seconds.
//
// THE HOOK — the Monsoon Cup wind: a harbour wind that turns every 30 real seconds and
// bends every free ball. Shots against it fall short, shots with it fly long. Read the flag,
// ride the gale, win the cup under floodlights.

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

/** The wind changes direction and strength every this many real seconds of open play. */
export const WIND_CHANGE_SECONDS = 30;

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

// ---- Clubs: 12 harbour clubs, 5 named players each (60 players, all invented) ----
// pace/shooting are multipliers on the base speed and shot power, 0.90–1.15.

export const CLUBS = [
  {
    id: 0,
    name: 'Harbor FC',
    short: 'HAR',
    kit: '#38b6e8',
    kitTrim: '#ffffff',
    shorts: '#0d3b52',
    skin: '#e8b98d',
    keeperKit: '#f2c94c',
    players: [
      { first: 'Rian', last: 'Saputra', pace: 1.06, shooting: 1.08 },
      { first: 'Bimo', last: 'Wijaya', pace: 0.98, shooting: 0.94 },
      { first: 'Dimas', last: 'Pratama', pace: 1.02, shooting: 1.0 },
      { first: 'Fajar', last: 'Santoso', pace: 1.1, shooting: 1.04 },
      { first: 'Arka', last: 'Nugroho', pace: 1.04, shooting: 1.12 },
    ],
  },
  {
    id: 1,
    name: 'Ember Rovers',
    short: 'EMB',
    kit: '#e8574b',
    kitTrim: '#ffd166',
    shorts: '#3d1414',
    skin: '#c98d64',
    keeperKit: '#7ee081',
    players: [
      { first: 'Seno', last: 'Maulana', pace: 1.0, shooting: 1.02 },
      { first: 'Tegar', last: 'Firmansyah', pace: 1.08, shooting: 0.96 },
      { first: 'Yoga', last: 'Hidayat', pace: 0.96, shooting: 1.06 },
      { first: 'Raka', last: 'Ramadhan', pace: 1.12, shooting: 1.1 },
      { first: 'Ilham', last: 'Setiawan', pace: 1.02, shooting: 1.14 },
    ],
  },
  {
    id: 2,
    name: 'Monsoon United',
    short: 'MON',
    kit: '#7c5cff',
    kitTrim: '#ffffff',
    shorts: '#241a4d',
    skin: '#d9a06b',
    keeperKit: '#ff6b9d',
    players: [
      { first: 'Gilang', last: 'Prasetyo', pace: 1.08, shooting: 1.06 },
      { first: 'Rizky', last: 'Ananda', pace: 1.04, shooting: 0.98 },
      { first: 'Dedi', last: 'Kurniawan', pace: 0.94, shooting: 1.1 },
      { first: 'Agus', last: 'Salim', pace: 1.1, shooting: 1.02 },
      { first: 'Putra', last: 'Mahesa', pace: 1.06, shooting: 1.14 },
    ],
  },
  {
    id: 3,
    name: 'Lantern City',
    short: 'LAN',
    kit: '#ffb020',
    kitTrim: '#7a3b00',
    shorts: '#3d2a00',
    skin: '#e8b98d',
    keeperKit: '#38b6e8',
    players: [
      { first: 'Fikri', last: 'Ramadhan', pace: 1.02, shooting: 1.08 },
      { first: 'Andi', last: 'Wijaya', pace: 1.12, shooting: 1.0 },
      { first: 'Budi', last: 'Santoso', pace: 0.96, shooting: 0.92 },
      { first: 'Eko', last: 'Purnomo', pace: 1.06, shooting: 1.04 },
      { first: 'Yoga', last: 'Saputra', pace: 1.0, shooting: 1.1 },
    ],
  },
  {
    id: 4,
    name: 'Tide Rovers',
    short: 'TID',
    kit: '#2dd4bf',
    kitTrim: '#ffffff',
    shorts: '#0a3d36',
    skin: '#c98d64',
    keeperKit: '#f2c94c',
    players: [
      { first: 'Made', last: 'Wirawan', pace: 1.04, shooting: 1.02 },
      { first: 'Kadek', last: 'Surya', pace: 1.1, shooting: 1.06 },
      { first: 'Nyoman', last: 'Adi', pace: 0.98, shooting: 0.96 },
      { first: 'Wayan', last: 'Putra', pace: 1.06, shooting: 1.12 },
      { first: 'Gede', last: 'Pratama', pace: 1.02, shooting: 1.08 },
    ],
  },
  {
    id: 5,
    name: 'Kampung Baru FC',
    short: 'KAM',
    kit: '#84cc16',
    kitTrim: '#1d2b00',
    shorts: '#243800',
    skin: '#d9a06b',
    keeperKit: '#e8574b',
    players: [
      { first: 'Udin', last: 'Saefudin', pace: 1.0, shooting: 1.04 },
      { first: 'Asep', last: 'Hidayat', pace: 1.08, shooting: 1.0 },
      { first: 'Dadan', last: 'Ramdani', pace: 0.96, shooting: 1.08 },
      { first: 'Iwan', last: 'Setiawan', pace: 1.12, shooting: 1.06 },
      { first: 'Jajang', last: 'Nurjaman', pace: 1.04, shooting: 1.12 },
    ],
  },
  {
    id: 6,
    name: 'Aurora FC',
    short: 'AUR',
    kit: '#f472b6',
    kitTrim: '#ffffff',
    shorts: '#471028',
    skin: '#e8b98d',
    keeperKit: '#38b6e8',
    players: [
      { first: 'Sinta', last: 'Maharani', pace: 1.1, shooting: 1.04 },
      { first: 'Dewi', last: 'Lestari', pace: 1.06, shooting: 1.1 },
      { first: 'Rina', last: 'Anggraini', pace: 0.98, shooting: 0.96 },
      { first: 'Maya', last: 'Putri', pace: 1.08, shooting: 1.08 },
      { first: 'Lina', last: 'Marlina', pace: 1.02, shooting: 1.12 },
    ],
  },
  {
    id: 7,
    name: 'Pelangi FC',
    short: 'PEL',
    kit: '#a78bfa',
    kitTrim: '#ffd166',
    shorts: '#2b1a52',
    skin: '#c98d64',
    keeperKit: '#7ee081',
    players: [
      { first: 'Bagas', last: 'Prakoso', pace: 1.06, shooting: 1.0 },
      { first: 'Rangga', last: 'Saputra', pace: 1.12, shooting: 1.08 },
      { first: 'Dimas', last: 'Anggara', pace: 1.0, shooting: 1.06 },
      { first: 'Fajar', last: 'Ramadhan', pace: 1.08, shooting: 1.12 },
      { first: 'Bima', last: 'Aditya', pace: 1.04, shooting: 1.14 },
    ],
  },
  {
    id: 8,
    name: 'Storm Surge FC',
    short: 'SUR',
    kit: '#06b6d4',
    kitTrim: '#ffffff',
    shorts: '#083344',
    skin: '#e8b98d',
    keeperKit: '#f97316',
    players: [
      { first: 'Rudi', last: 'Hartono', pace: 1.08, shooting: 1.06 },
      { first: 'Sigit', last: 'Prasetyo', pace: 1.02, shooting: 1.1 },
      { first: 'Hendra', last: 'Gunawan', pace: 1.12, shooting: 1.02 },
      { first: 'Bambang', last: 'Riyanto', pace: 0.98, shooting: 1.08 },
      { first: 'Joko', last: 'Susilo', pace: 1.06, shooting: 1.12 },
    ],
  },
  {
    id: 9,
    name: 'Coral Bay United',
    short: 'COR',
    kit: '#fb7185',
    kitTrim: '#ffffff',
    shorts: '#4c0519',
    skin: '#c98d64',
    keeperKit: '#38b6e8',
    players: [
      { first: 'Ayu', last: 'Lestari', pace: 1.1, shooting: 1.08 },
      { first: 'Sari', last: 'Wulandari', pace: 1.04, shooting: 1.12 },
      { first: 'Nina', last: 'Kartika', pace: 1.08, shooting: 1.0 },
      { first: 'Putri', last: 'Ayu', pace: 1.0, shooting: 1.06 },
      { first: 'Ratna', last: 'Sari', pace: 0.96, shooting: 1.1 },
    ],
  },
  {
    id: 10,
    name: 'Dockside Athletic',
    short: 'DOC',
    kit: '#f59e0b',
    kitTrim: '#1d2b00',
    shorts: '#451a03',
    skin: '#d9a06b',
    keeperKit: '#7c5cff',
    players: [
      { first: 'Toni', last: 'Haryanto', pace: 1.06, shooting: 1.04 },
      { first: 'Slamet', last: 'Riyadi', pace: 1.0, shooting: 1.08 },
      { first: 'Wahyu', last: 'Hidayat', pace: 1.12, shooting: 1.1 },
      { first: 'Eko', last: 'Saputra', pace: 1.08, shooting: 0.98 },
      { first: 'Rizal', last: 'Maulana', pace: 1.02, shooting: 1.14 },
    ],
  },
  {
    id: 11,
    name: 'Typhoon City',
    short: 'TYP',
    kit: '#34d399',
    kitTrim: '#ffffff',
    shorts: '#022c22',
    skin: '#e8b98d',
    keeperKit: '#e8574b',
    players: [
      { first: 'Kevin', last: 'Tan', pace: 1.1, shooting: 1.12 },
      { first: 'Marco', last: 'Chen', pace: 1.08, shooting: 1.06 },
      { first: 'Andre', last: 'Lim', pace: 1.04, shooting: 1.1 },
      { first: 'Daniel', last: 'Ho', pace: 1.0, shooting: 1.02 },
      { first: 'Jason', last: 'Ong', pace: 1.12, shooting: 1.08 },
    ],
  },
];

// ---- Grounds: 6 grounds, each a palette + weather preset ----

export const GROUNDS = [
  {
    id: 0,
    name: 'Harbor Night',
    weather: 'clear',
    floodlit: true,
    tag: 'Calm night under floodlights',
    pitchA: '#2f9e4f',
    pitchB: '#2a8f47',
    backdrop: '#0d1f16',
    stand: '#12291d',
    standSeat: '#1d3a2a',
  },
  {
    id: 1,
    name: 'Monsoon Rain',
    weather: 'rain',
    floodlit: true,
    tag: 'Rain lashing the pitch, wind at its worst',
    pitchA: '#277a42',
    pitchB: '#226f3b',
    backdrop: '#0a1a20',
    stand: '#10242c',
    standSeat: '#1a3540',
  },
  {
    id: 2,
    name: 'Sunset',
    weather: 'clear',
    floodlit: false,
    tag: 'Golden hour over the harbour',
    pitchA: '#3d9e4f',
    pitchB: '#378f47',
    backdrop: '#241608',
    stand: '#33230f',
    standSeat: '#4a3416',
  },
  {
    id: 3,
    name: 'Riverside',
    weather: 'clear',
    floodlit: false,
    tag: 'Dusk by the river, mist on the touchline',
    pitchA: '#2a8f5a',
    pitchB: '#25804f',
    backdrop: '#0d1a24',
    stand: '#12242f',
    standSeat: '#1c3646',
  },
  {
    id: 4,
    name: 'Typhoon Night',
    weather: 'rain',
    floodlit: true,
    tag: 'A typhoon rolls in off the sea',
    pitchA: '#236b3a',
    pitchB: '#1f6034',
    backdrop: '#08121c',
    stand: '#0e1e28',
    standSeat: '#16303c',
  },
  {
    id: 5,
    name: 'Coral Dawn',
    weather: 'clear',
    floodlit: false,
    tag: 'First light over the coral bay',
    pitchA: '#3d9e57',
    pitchB: '#378f4d',
    backdrop: '#241a10',
    stand: '#33270f',
    standSeat: '#4a3a18',
  },
];

/** The eight compass winds: the angle the wind blows TOWARD, and its on-screen label. */
export const WIND_DIRECTIONS = [
  { angle: 0, label: 'east', arrow: '→' },
  { angle: Math.PI / 4, label: 'south-east', arrow: '↘' },
  { angle: Math.PI / 2, label: 'south', arrow: '↓' },
  { angle: (3 * Math.PI) / 4, label: 'south-west', arrow: '↙' },
  { angle: Math.PI, label: 'west', arrow: '←' },
  { angle: (5 * Math.PI) / 4, label: 'north-west', arrow: '↖' },
  { angle: (3 * Math.PI) / 2, label: 'north', arrow: '↑' },
  { angle: (7 * Math.PI) / 4, label: 'north-east', arrow: '↗' },
];

/** Wind strength names, index 0 (calm) to 3 (gale). */
export const WIND_STRENGTHS = ['Calm', 'Breeze', 'Strong', 'Gale'];

/**
 * The two teams actually playing. Rebuilt by setMatchup from the chosen clubs; the world
 * and renderer read this live, so changing the matchup mid-visit just works.
 */
export const TEAMS = [
  {
    id: 0,
    name: 'Harbor FC',
    short: 'HAR',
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
    attack: -1,
    kit: '#e8574b',
    kitTrim: '#ffd166',
    shorts: '#3d1414',
    skin: '#c98d64',
    keeperKit: '#7ee081',
  },
];

/** First names and surnames of the two teams actually playing, filled by setMatchup. */
export const NAMES = {
  0: ['Rian', 'Bimo', 'Dimas', 'Fajar', 'Arka'],
  1: ['Seno', 'Tegar', 'Yoga', 'Raka', 'Ilham'],
};
export const SURNAMES = {
  0: ['Saputra', 'Wijaya', 'Pratama', 'Santoso', 'Nugroho'],
  1: ['Maulana', 'Firmansyah', 'Hidayat', 'Ramadhan', 'Setiawan'],
};
/** pace/shooting of the two teams actually playing, filled by setMatchup. */
export const STATS = {
  0: CLUBS[0].players.map((p) => ({ pace: p.pace, shooting: p.shooting })),
  1: CLUBS[1].players.map((p) => ({ pace: p.pace, shooting: p.shooting })),
};

/** The ground actually playing on, filled by setGround. */
export const GROUND = {
  id: 0,
  name: 'Harbor Night',
  weather: 'clear',
  floodlit: true,
  tag: 'Calm night under floodlights',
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

/** Where Monsoon Cup records (titles, best run, goals) are kept between visits. */
export const CUP_RECORD_KEY = 'monsoon-cup-soccer.records';

/** Where Monsoon League records (titles, best finish, goals) are kept between visits. */
export const LEAGUE_RECORD_KEY = 'monsoon-league.records';

/** Pick the two clubs and the ground for a match; updates TEAMS, NAMES, STATS and GROUND. */
export function setMatchup(homeClubId, awayClubId, groundId) {
  const home = CLUBS[homeClubId] ?? CLUBS[0];
  const away = CLUBS[awayClubId] ?? CLUBS[1];
  Object.assign(TEAMS[0], {
    id: home.id,
    name: home.name,
    short: home.short,
    attack: 1,
    kit: home.kit,
    kitTrim: home.kitTrim,
    shorts: home.shorts,
    skin: home.skin,
    keeperKit: home.keeperKit,
  });
  Object.assign(TEAMS[1], {
    id: away.id,
    name: away.name,
    short: away.short,
    attack: -1,
    kit: away.kit,
    kitTrim: away.kitTrim,
    shorts: away.shorts,
    skin: away.skin,
    keeperKit: away.keeperKit,
  });
  NAMES[0] = home.players.map((p) => p.first);
  SURNAMES[0] = home.players.map((p) => p.last);
  NAMES[1] = away.players.map((p) => p.first);
  SURNAMES[1] = away.players.map((p) => p.last);
  STATS[0] = home.players.map((p) => ({ pace: p.pace, shooting: p.shooting }));
  STATS[1] = away.players.map((p) => ({ pace: p.pace, shooting: p.shooting }));
  setGround(groundId ?? 0);
}

/** Pick the ground for a match; updates GROUND and the pitch/stand palette. */
export function setGround(groundId) {
  const ground = GROUNDS[groundId] ?? GROUNDS[0];
  Object.assign(GROUND, {
    id: ground.id,
    name: ground.name,
    weather: ground.weather,
    floodlit: ground.floodlit,
    tag: ground.tag,
  });
  PALETTE.pitchA = ground.pitchA;
  PALETTE.pitchB = ground.pitchB;
  PALETTE.backdrop = ground.backdrop;
  PALETTE.stand = ground.stand;
  PALETTE.standSeat = ground.standSeat;
}
