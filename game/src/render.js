// Everything the eye sees, painted on one canvas. The logical pitch is 1280x720; the
// renderer scales it to the window with letterboxing, so the game looks the same at any
// window size. The pitch is striped, the stands are a ring of crowd dots that jump when a
// goal goes in, and the scoreboard sits above the pitch with both teams, the score and the
// clock. Four screens: title, play, paused and full time.

import { BALL, CLUBS, FIELD, GROUND, PALETTE, TEAMS, WIND_DIRECTIONS, WIND_STRENGTHS } from './config.js';
import { createRandom } from './random.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PENALTIES, PHASE_SETPIECE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_MODE = 'mode';
export const SCREEN_TEAM = 'team';
export const SCREEN_GROUND = 'ground';
export const SCREEN_BRACKET = 'bracket';
export const SCREEN_TABLE = 'table';

const PITCH_W = FIELD.right - FIELD.left;
const PITCH_H = FIELD.bottom - FIELD.top;
const CROWD_COLORS = ['#f2c94c', '#e8574b', '#38b6e8', '#f2f7f3', '#7ee081', '#ff9f6e'];

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = buildCrowd();
  // The painted pitch: one pre-rendered offscreen canvas per ground, rebuilt only when
  // the ground changes. Brush strokes, worn patches and mow bands live in the texture;
  // the white lines are drawn over it, slightly wavy, every frame.
  let pitchTexture = null;
  let pitchTextureGround = -1;

  function buildPitchTexture() {
    const random = createRandom(20261208 + GROUND.id * 7919);
    const tex = document.createElement('canvas');
    tex.width = PITCH_W;
    tex.height = PITCH_H;
    const t = tex.getContext('2d');
    t.fillStyle = PALETTE.pitchA;
    t.fillRect(0, 0, PITCH_W, PITCH_H);
    // Mow bands, kept faint so the brush work shows through.
    for (let i = 0; i < 12; i += 1) {
      if (i % 2 === 0) continue;
      t.fillStyle = PALETTE.pitchB;
      t.globalAlpha = 0.35;
      t.fillRect((PITCH_W / 12) * i, 0, PITCH_W / 12 + 1, PITCH_H);
    }
    t.globalAlpha = 1;
    // Brush strokes: short, slightly rotated dabs in neighbouring greens.
    const greens = [PALETTE.pitchA, PALETTE.pitchB, '#3aa856', '#2b8a44', '#46b061'];
    for (let i = 0; i < 900; i += 1) {
      t.fillStyle = greens[Math.floor(random() * greens.length)];
      t.globalAlpha = 0.05 + random() * 0.09;
      const x = random() * PITCH_W;
      const y = random() * PITCH_H;
      const w = 14 + random() * 42;
      const h = 4 + random() * 7;
      t.save();
      t.translate(x, y);
      t.rotate((random() - 0.5) * 0.5);
      t.beginPath();
      t.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      t.fill();
      t.restore();
    }
    // Worn patches: bare earth showing through near the goals and the centre spot.
    t.globalAlpha = 1;
    const worn = [
      [FIELD.left + 90, FIELD.centreY - FIELD.top, 120, 70],
      [FIELD.right - 90, FIELD.centreY - FIELD.top, 120, 70],
      [FIELD.centreX - FIELD.left, FIELD.centreY - FIELD.top, 90, 60],
    ];
    for (const [cx, cy, w, h] of worn) {
      for (let i = 0; i < 26; i += 1) {
        t.fillStyle = i % 2 === 0 ? '#8a6b3a' : '#7a5c30';
        t.globalAlpha = 0.05 + random() * 0.08;
        t.beginPath();
        t.ellipse(cx + (random() - 0.5) * w, cy + (random() - 0.5) * h, 6 + random() * 16, 3 + random() * 6, 0, 0, Math.PI * 2);
        t.fill();
      }
    }
    t.globalAlpha = 1;
    return tex;
  }

  function getPitchTexture() {
    if (!pitchTexture || pitchTextureGround !== GROUND.id) {
      pitchTexture = buildPitchTexture();
      pitchTextureGround = GROUND.id;
    }
    return pitchTexture;
  }

  function buildCrowd() {
    const random = createRandom(20261207);
    const dots = [];
    const gap = 15;
    // A ring of spectators around the pitch, inside the stands.
    for (let x = 28; x < FIELD.width - 28; x += gap) {
      for (const y of [26, 46, 66, FIELD.height - 66, FIELD.height - 46, FIELD.height - 26]) {
        dots.push({ x: x + (random() - 0.5) * 8, y: y + (random() - 0.5) * 6, color: CROWD_COLORS[Math.floor(random() * CROWD_COLORS.length)], phase: random() * Math.PI * 2 });
      }
    }
    for (let y = 100; y < FIELD.height - 100; y += gap) {
      for (const x of [26, 46, 66, FIELD.width - 66, FIELD.width - 46, FIELD.width - 26]) {
        dots.push({ x: x + (random() - 0.5) * 6, y: y + (random() - 0.5) * 8, color: CROWD_COLORS[Math.floor(random() * CROWD_COLORS.length)], phase: random() * Math.PI * 2 });
      }
    }
    return dots;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(canvas.clientWidth * dpr);
    const h = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const scale = Math.min(w / FIELD.width, h / FIELD.height);
    const ox = (w - FIELD.width * scale) / 2;
    const oy = (h - FIELD.height * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    return { scale, ox, oy };
  }

  function drawStands(state, now) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.stand;
    roundRect(ctx, 12, 12, FIELD.width - 24, FIELD.height - 24, 18);
    ctx.fill();
    const excite = state.crowd;
    for (const dot of crowd) {
      // The crowd is alive even between goals: a gentle sway, then a jump when a
      // goal goes in.
      const jump = excite > 0.05 ? Math.abs(Math.sin(now / 130 + dot.phase)) * excite * 9 : 0;
      const sway = Math.sin(now / 750 + dot.phase) * 1.6;
      ctx.fillStyle = dot.color;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump + sway, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** A straight line with a hand-painted wobble: chalk that was never quite straight. */
  function wavyLine(x1, y1, x2, y2) {
    const steps = 24;
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      const wobble = Math.sin(t * Math.PI * 5 + x1 * 0.01) * 1.6;
      const nx = -(y2 - y1);
      const ny = x2 - x1;
      const len = Math.hypot(nx, ny) || 1;
      const px = x + (nx / len) * wobble;
      const py = y + (ny / len) * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  function drawPitch() {
    ctx.drawImage(getPitchTexture(), FIELD.left, FIELD.top);
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    // Boundary, slightly wavy all round.
    wavyLine(FIELD.left, FIELD.top, FIELD.right, FIELD.top);
    wavyLine(FIELD.right, FIELD.top, FIELD.right, FIELD.bottom);
    wavyLine(FIELD.right, FIELD.bottom, FIELD.left, FIELD.bottom);
    wavyLine(FIELD.left, FIELD.bottom, FIELD.left, FIELD.top);
    // Halfway line and centre circle.
    wavyLine(FIELD.centreX, FIELD.top, FIELD.centreX, FIELD.bottom);
    ctx.beginPath();
    ctx.arc(FIELD.centreX, FIELD.centreY, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(FIELD.centreX, FIELD.centreY, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? FIELD.left : FIELD.right;
      const dir = side === 0 ? 1 : -1;
      wavyLine(x0, FIELD.centreY - 132, x0 + 148 * dir, FIELD.centreY - 132);
      wavyLine(x0 + 148 * dir, FIELD.centreY - 132, x0 + 148 * dir, FIELD.centreY + 132);
      wavyLine(x0 + 148 * dir, FIELD.centreY + 132, x0, FIELD.centreY + 132);
      wavyLine(x0, FIELD.centreY - 72, x0 + 62 * dir, FIELD.centreY - 72);
      wavyLine(x0 + 62 * dir, FIELD.centreY - 72, x0 + 62 * dir, FIELD.centreY + 72);
      wavyLine(x0 + 62 * dir, FIELD.centreY + 72, x0, FIELD.centreY + 72);
      ctx.beginPath();
      ctx.arc(x0 + 108 * dir, FIELD.centreY, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Corner arcs.
    for (const [cx, cy] of [[FIELD.left, FIELD.top], [FIELD.right, FIELD.top], [FIELD.left, FIELD.bottom], [FIELD.right, FIELD.bottom]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** Corner flags that lean with the wind — the flag is how you read it. */
  function drawCornerFlags(state, now) {
    const wind = state.wind;
    for (const [cx, cy, dirY] of [
      [FIELD.left, FIELD.top, -1],
      [FIELD.right, FIELD.top, -1],
      [FIELD.left, FIELD.bottom, 1],
      [FIELD.right, FIELD.bottom, 1],
    ]) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy + dirY * 20);
      ctx.stroke();
      // The flag streams downwind, fluttering.
      const flutter = Math.sin(now / 160 + cx * 0.01) * 0.25;
      const angle = wind.angle + flutter;
      const len = 15 + wind.strength * 2;
      const fx = cx + Math.cos(angle) * len;
      const fy = cy + dirY * 20 + Math.sin(angle) * len * 0.4;
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(cx, cy + dirY * 20);
      ctx.lineTo(fx, fy);
      ctx.lineTo(cx, cy + dirY * 20 + dirY * 7);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** Floodlight glow at the corners, and rain streaks slanting with the wind. */
  function drawWeather(state, now) {
    if (GROUND.weather === 'rain') {
      const wind = state.wind;
      const slant = Math.cos(wind.angle) * (4 + wind.strength * 3);
      ctx.strokeStyle = 'rgba(210, 230, 255, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 70; i += 1) {
        const x = (i * 53 + now * 0.35) % FIELD.width;
        const y = (i * 91 + now * 0.9) % FIELD.height;
        ctx.moveTo(x, y);
        ctx.lineTo(x + slant, y + 14);
      }
      ctx.stroke();
    }
    if (GROUND.floodlit) {
      for (const gx of [FIELD.left + 30, FIELD.right - 30]) {
        const glow = ctx.createRadialGradient(gx, FIELD.top - 10, 8, gx, FIELD.top - 10, 220);
        glow.addColorStop(0, 'rgba(255, 244, 200, 0.10)');
        glow.addColorStop(1, 'rgba(255, 244, 200, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(gx - 220, FIELD.top - 10, 440, 240);
      }
    }
  }

  function drawGoals() {
    const mouthLow = FIELD.centreY - FIELD.goalHalf;
    const mouthHigh = FIELD.centreY + FIELD.goalHalf;
    for (const side of [0, 1]) {
      const x0 = side === 0 ? FIELD.left : FIELD.right;
      const dir = side === 0 ? -1 : 1;
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(x0 + (dir < 0 ? -FIELD.goalDepth : 0), mouthLow, FIELD.goalDepth, FIELD.goalHalf * 2);
      ctx.strokeStyle = PALETTE.goalNet;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i += 1) {
        const y = mouthLow + (FIELD.goalHalf * 2 * i) / 4;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x0 + FIELD.goalDepth * dir, y);
        ctx.stroke();
      }
      for (let i = 0; i <= 3; i += 1) {
        const x = x0 + (FIELD.goalDepth * dir * i) / 3;
        ctx.beginPath();
        ctx.moveTo(x, mouthLow);
        ctx.lineTo(x, mouthHigh);
        ctx.stroke();
      }
      // Frame.
      ctx.strokeStyle = PALETTE.goalFrame;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x0, mouthLow);
      ctx.lineTo(x0 + FIELD.goalDepth * dir, mouthLow);
      ctx.lineTo(x0 + FIELD.goalDepth * dir, mouthHigh);
      ctx.lineTo(x0, mouthHigh);
      ctx.stroke();
    }
  }

  function drawPlayers(state, now) {
    const ball = state.ball;
    // A shootout is a duel: only the taker and the keeper are on the pitch.
    const visible = state.phase === PHASE_PENALTIES && state.penalties
      ? state.players.filter((p) => p === state.penalties.taker || p === state.penalties.keeper)
      : state.players;
    // Shadows first, then bodies, so nobody is hidden by a shadow.
    for (const player of visible) {
      ctx.fillStyle = PALETTE.shadow;
      ctx.beginPath();
      ctx.ellipse(player.x + 3, player.y + 9, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const player of visible) {
      const team = TEAMS[player.team];
      const isControlled = state.controlled === player;
      const hasBall = ball.owner === player;
      if (isControlled) {
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(player.x, player.y, 20 + Math.sin(now / 240) * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Body, painted: shorts, then a shirt with a lit top edge, a trim ring and a head
      // with hair, so a player reads as a little painted figure, not a flat disc.
      ctx.fillStyle = team.shorts;
      ctx.beginPath();
      ctx.arc(player.x, player.y + 4, 9, 0, Math.PI * 2);
      ctx.fill();
      const kit = player.isKeeper ? team.keeperKit : team.kit;
      const grad = ctx.createRadialGradient(player.x - 4, player.y - 5, 2, player.x, player.y, 13);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.25, kit);
      grad.addColorStop(1, kit);
      ctx.fillStyle = grad;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.kitTrim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 12, 0, Math.PI * 2);
      ctx.stroke();
      // Head, turned toward the facing direction, with a cap of hair.
      ctx.fillStyle = team.skin;
      ctx.beginPath();
      ctx.arc(player.x + player.facing * 4, player.y - 7, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2b1d12';
      ctx.beginPath();
      ctx.arc(player.x + player.facing * 4, player.y - 9, 5.4, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();
      // Shirt number with a dark outline, readable at a glance.
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.strokeText(String(player.number), player.x, player.y + 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(player.number), player.x, player.y + 1);
      // Stamina bar under the controlled player.
      if (isControlled) {
        const w = 34;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(player.x - w / 2, player.y + 20, w, 5);
        ctx.fillStyle = player.stamina > 18 ? PALETTE.gold : PALETTE.away;
        ctx.fillRect(player.x - w / 2, player.y + 20, (w * player.stamina) / 100, 5);
      }
      if (hasBall) {
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(player.x, player.y, 16, 0, Math.PI * 2);
        ctx.stroke();
      }
      // First name above the head: all 40 players are named, and the name is the
      // proof — a white label with a dark outline, small enough not to crowd the pitch.
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(player.name.split(' ')[0], player.x, player.y - 24);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(player.name.split(' ')[0], player.x, player.y - 24);
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    // The wind bends the ball: its trail curves, so draw the fading trail first.
    const trail = state.trail;
    if (trail.length > 1 && !ball.owner) {
      for (let i = 1; i < trail.length; i += 1) {
        const alpha = (i / trail.length) * 0.45;
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = 1 + (i / trail.length) * 2.5;
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
        ctx.lineTo(trail[i].x, trail[i].y);
        ctx.stroke();
      }
    }
    // Ground shadow, then the ball lifted by its height so a shot visibly rises.
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 5, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - ball.z * 0.45;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
    ctx.stroke();
    // Pentagon patches: a dark centre patch and four around it, like a real ball.
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(ball.x - 1, by - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2 + 0.6;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(angle) * 4.6, by + Math.sin(angle) * 4.6, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Confetti thrown on a goal: small coloured pieces tumbling over the pitch. */
  function drawConfetti(state) {
    for (const piece of state.confetti) {
      ctx.save();
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.rot);
      ctx.fillStyle = piece.color;
      ctx.globalAlpha = 0.95;
      ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** The commentary ticker: the last three lines, newest at the bottom, fading with age. */
  function drawTicker(state) {
    const lines = state.commentary;
    if (!lines.length) return;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    // Newest line sits just above the help line; older lines stack above it.
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const line = lines[i];
      const y = FIELD.height - 34 - (lines.length - 1 - i) * 22;
      const alpha = line.age < 10 ? 1 : Math.max(0.3, 1 - (line.age - 10) / 30);
      ctx.globalAlpha = alpha;
      ctx.font = '13px system-ui, sans-serif';
      const w = ctx.measureText(line.text).width + 22;
      ctx.fillStyle = 'rgba(8, 20, 13, 0.85)';
      roundRect(ctx, 24, y - 11, Math.min(w, FIELD.width - 48), 22, 11);
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(`▶ ${line.text}`, 34, y + 1);
    }
    ctx.globalAlpha = 1;
  }

  function drawScoreboard(world, screen) {
    const state = world.state;
    const minute = world.matchMinute();
    const w = 560;
    const x = (FIELD.width - w) / 2;
    const y = 14;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, 60, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, 60, 10);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS[0].kit;
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText(TEAMS[0].short, x + 92, y + 27);
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillText(TEAMS[1].short, x + w - 92, y + 27);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, x + w / 2 - 34, y + 26);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(state.phase === 'fulltime' ? 'FT' : `${minute}'`, x + w / 2 + 62, y + 27);
    // Clock sits under the score, small.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12px system-ui, sans-serif';
    const phaseLabel = state.phase === 'fulltime' ? 'Full time' : state.phase === 'goal' ? 'Goal!' : state.phase === 'penalties' ? 'Penalties' : state.phase === 'setpiece' ? state.setPiece?.type ?? '' : state.phase === 'kickoff' ? 'Kick-off' : `${minute}'  ·  Harbor Cup`;
    ctx.fillText(phaseLabel, x + w / 2, y + 50);
    // The wind pill, under the scoreboard: how hard the harbour wind blows, and where.
    const wind = state.wind;
    const windDir = WIND_DIRECTIONS.reduce((best, d) => {
      const diff = Math.abs(((wind.angle - d.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      return diff < best.diff ? { d, diff } : best;
    }, { d: WIND_DIRECTIONS[0], diff: Infinity }).d;
    const windText = wind.strength === 0
      ? 'Wind: Calm'
      : `Wind ${windDir.label} ${windDir.arrow} · ${WIND_STRENGTHS[wind.strength]}`;
    ctx.font = 'bold 14px system-ui, sans-serif';
    const windW = ctx.measureText(windText).width + 28;
    const windX = (FIELD.width - windW) / 2;
    ctx.fillStyle = wind.strength >= 2 ? 'rgba(242, 201, 76, 0.92)' : PALETTE.panel;
    roundRect(ctx, windX, y + 66, windW, 22, 11);
    ctx.fill();
    ctx.fillStyle = wind.strength >= 2 ? '#1d2b00' : PALETTE.text;
    ctx.textAlign = 'center';
    ctx.fillText(windText, FIELD.width / 2, y + 78);
    // A wind-change toast, fading out under the pill.
    if (state.windToast.timer > 0) {
      ctx.globalAlpha = Math.min(1, state.windToast.timer);
      ctx.font = '15px system-ui, sans-serif';
      const toastW = ctx.measureText(state.windToast.text).width + 28;
      ctx.fillStyle = 'rgba(8, 20, 13, 0.9)';
      roundRect(ctx, (FIELD.width - toastW) / 2, y + 94, toastW, 24, 12);
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(state.windToast.text, FIELD.width / 2, y + 107);
      ctx.globalAlpha = 1;
    }
    // "You" as a small pill at the top-right corner, clear of the hint line.
    const controlled = state.controlled;
    if (screen === SCREEN_PLAY && controlled) {
      const youText = `YOU · ${controlled.name} #${controlled.number}`;
      ctx.font = 'bold 14px system-ui, sans-serif';
      const youW = ctx.measureText(youText).width + 24;
      const youX = FIELD.width - 24 - youW;
      ctx.fillStyle = 'rgba(8, 20, 13, 0.9)';
      roundRect(ctx, youX, y, youW, 30, 15);
      ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      roundRect(ctx, youX, y, youW, 30, 15);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.textAlign = 'center';
      ctx.fillText(youText, youX + youW / 2, y + 16);
    }
    if (screen === SCREEN_PLAY && state.phase !== PHASE_PENALTIES) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('WASD move · Space shoot · X pass · Shift sprint · Click pass', 24, FIELD.height - 18);
    }
  }

  /** A big centre banner; an optional second line (the wind note on a goal) grows it. */
  function drawBanner(text, subtext, color, subtext2) {
    const w = 620;
    const h = subtext2 ? 118 : 96;
    const x = (FIELD.width - w) / 2;
    const y = FIELD.centreY - 64;
    ctx.fillStyle = 'rgba(8, 20, 13, 0.88)';
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    roundRect(ctx, x, y, w, h, 14);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(text, FIELD.width / 2, y + 40);
    if (subtext) {
      // A scorer's name can be long: cut the line before it runs off the banner.
      const short = subtext.length > 44 ? `${subtext.slice(0, 43)}…` : subtext;
      ctx.fillStyle = PALETTE.text;
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(short, FIELD.width / 2, y + 76);
    }
    if (subtext2) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(subtext2, FIELD.width / 2, y + 100);
    }
  }

  function drawPanel(title, lines, footnote) {
    ctx.fillStyle = 'rgba(6, 16, 11, 0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 680;
    const h = 150 + lines.length * 36;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 16);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(title, FIELD.width / 2, y + 52);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '20px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, FIELD.width / 2, y + 108 + i * 36);
    });
    if (footnote) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(footnote, FIELD.width / 2, y + h - 30);
    }
  }

  /** A list menu: title, one row per option, the selected row in gold. */
  function drawMenu(title, subtitle, rows, selected, footnote) {
    ctx.fillStyle = 'rgba(6, 16, 11, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(title, FIELD.width / 2, 108);
    if (subtitle) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '19px system-ui, sans-serif';
      ctx.fillText(subtitle, FIELD.width / 2, 152);
    }
    const rowH = 46;
    const w = 560;
    const x = (FIELD.width - w) / 2;
    const y0 = 196;
    rows.forEach((row, i) => {
      const y = y0 + i * (rowH + 10);
      ctx.fillStyle = i === selected ? 'rgba(242, 201, 76, 0.16)' : PALETTE.panel;
      roundRect(ctx, x, y, w, rowH, 10);
      ctx.fill();
      ctx.strokeStyle = i === selected ? PALETTE.gold : PALETTE.panelEdge;
      ctx.lineWidth = i === selected ? 3 : 2;
      roundRect(ctx, x, y, w, rowH, 10);
      ctx.stroke();
      ctx.fillStyle = i === selected ? PALETTE.gold : PALETTE.text;
      ctx.font = i === selected ? 'bold 21px system-ui, sans-serif' : '20px system-ui, sans-serif';
      ctx.fillText(row, FIELD.width / 2, y + rowH / 2 + 1);
    });
    if (footnote) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(footnote, FIELD.width / 2, y0 + rows.length * (rowH + 10) + 18);
    }
  }

  /** The cup bracket: three columns, winners in gold, your club's ties marked. */
  function drawBracketScreen(cup, message) {
    ctx.fillStyle = 'rgba(6, 16, 11, 0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('MONSOON CUP', FIELD.width / 2, 92);
    const headline = cup.champion !== null
      ? `${CLUBS[cup.champion].name} lift the Monsoon Cup!`
      : message || '';
    if (headline) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText(headline, FIELD.width / 2, 140);
    }
    const colW = 340;
    const gap = 60;
    const x0 = (FIELD.width - (colW * 3 + gap * 2)) / 2;
    cup.rounds.forEach((round, r) => {
      const x = x0 + r * (colW + gap);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText(round.name.toUpperCase(), x + colW / 2, 184);
      const rowH = 58;
      const y0 = 210 + (r === 1 ? 58 : r === 2 ? 116 : 0);
      round.fixtures.forEach((fixture, i) => {
        const y = y0 + i * (rowH + 14);
        const isYours = fixture.home === cup.playerClubId || fixture.away === cup.playerClubId;
        ctx.fillStyle = isYours ? 'rgba(242, 201, 76, 0.14)' : PALETTE.panel;
        roundRect(ctx, x, y, colW, rowH, 10);
        ctx.fill();
        ctx.strokeStyle = isYours ? PALETTE.gold : PALETTE.panelEdge;
        ctx.lineWidth = isYours ? 2 : 1.5;
        roundRect(ctx, x, y, colW, rowH, 10);
        ctx.stroke();
        ctx.font = '17px system-ui, sans-serif';
        const home = CLUBS[fixture.home];
        const away = CLUBS[fixture.away];
        const homeWon = fixture.played && fixture.homeScore > fixture.awayScore;
        const awayWon = fixture.played && fixture.awayScore > fixture.homeScore;
        ctx.fillStyle = homeWon ? PALETTE.gold : PALETTE.text;
        ctx.textAlign = 'left';
        ctx.fillText(home.short, x + 16, y + 20);
        ctx.fillStyle = awayWon ? PALETTE.gold : PALETTE.text;
        ctx.fillText(away.short, x + 16, y + 42);
        ctx.fillStyle = PALETTE.text;
        ctx.textAlign = 'right';
        const penMark = fixture.penalties ? ' (p)' : '';
        ctx.fillText(fixture.played ? `${fixture.homeScore}${penMark}` : '–', x + colW - 16, y + 20);
        ctx.fillText(fixture.played ? String(fixture.awayScore) : '–', x + colW - 16, y + 42);
      });
    });
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(cup.over ? 'Press Space to return to the title' : 'Press Space for your next tie', FIELD.width / 2, 620);
  }

  /** The Monsoon League table: twelve clubs, live after every round. */
  function drawTableScreen(league, message) {
    ctx.fillStyle = 'rgba(6, 16, 11, 0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('MONSOON LEAGUE', FIELD.width / 2, 84);
    const table = league.table();
    const headline = league.champion !== null
      ? `${CLUBS[league.champion].name} win the Monsoon League!`
      : message || '';
    if (headline) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText(headline, FIELD.width / 2, 126);
    }
    const x0 = 250;
    const w = 780;
    const y0 = 158;
    const rowH = 34;
    // Header.
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText('POS', x0 + 14, y0 + 12);
    ctx.fillText('CLUB', x0 + 62, y0 + 12);
    ctx.textAlign = 'right';
    for (const [label, x] of [['P', 640], ['W', 690], ['D', 740], ['L', 790], ['GF', 845], ['GA', 895], ['GD', 950], ['PTS', 1010]]) {
      ctx.fillText(label, x, y0 + 12);
    }
    table.forEach((row, i) => {
      const y = y0 + 26 + i * rowH;
      const isYours = row.id === league.playerClubId;
      const isChampion = league.over && i === 0;
      ctx.fillStyle = isYours ? 'rgba(242, 201, 76, 0.16)' : i % 2 === 0 ? PALETTE.panel : 'rgba(10, 26, 18, 0.6)';
      roundRect(ctx, x0, y, w, rowH - 4, 8);
      ctx.fill();
      if (isYours) {
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 2;
        roundRect(ctx, x0, y, w, rowH - 4, 8);
        ctx.stroke();
      }
      const club = CLUBS[row.id];
      ctx.font = isYours ? 'bold 18px system-ui, sans-serif' : '18px system-ui, sans-serif';
      ctx.fillStyle = isChampion ? PALETTE.gold : isYours ? PALETTE.gold : PALETTE.text;
      ctx.textAlign = 'left';
      ctx.fillText(String(i + 1), x0 + 14, y + (rowH - 4) / 2);
      ctx.fillText(club.name, x0 + 62, y + (rowH - 4) / 2);
      ctx.fillStyle = isYours ? PALETTE.gold : PALETTE.text;
      ctx.textAlign = 'right';
      const gd = row.gf - row.ga;
      const values = [row.played, row.won, row.drawn, row.lost, row.gf, row.ga, gd > 0 ? `+${gd}` : String(gd), row.pts];
      const xs = [640, 690, 740, 790, 845, 895, 950, 1010];
      values.forEach((value, j) => {
        ctx.font = j === 7 ? 'bold 18px system-ui, sans-serif' : ctx.font;
        ctx.fillText(String(value), xs[j], y + (rowH - 4) / 2);
      });
    });
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(league.over ? 'Press Space to return to the title' : 'Press Space for your next league match', FIELD.width / 2, 636);
  }

  function drawTitle(best, cupRecord, leagueRecord) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('MONSOON CUP', FIELD.width / 2, 138);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('SOCCER', FIELD.width / 2, 184);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText('The harbour wind turns every 30 seconds and bends', FIELD.width / 2, 232);
    ctx.fillText('every shot, pass and cross — read the flag, ride the gale.', FIELD.width / 2, 260);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('12 harbour clubs  ·  60 players  ·  6 grounds  ·  4 modes', FIELD.width / 2, 306);
    ctx.fillText('You play the gold-ringed player.  Space shoots, X passes,', FIELD.width / 2, 344);
    ctx.fillText('Shift sprints, and a click passes toward where you point.', FIELD.width / 2, 374);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press Space or click to choose a mode', FIELD.width / 2, 436);
    if (best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(`Best result: ${best}`, FIELD.width / 2, 478);
    }
    if (cupRecord) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(cupRecord, FIELD.width / 2, 506);
    }
    if (leagueRecord) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(leagueRecord, FIELD.width / 2, 534);
    }
  }

  function drawFullTime(world) {
    const state = world.state;
    const home = state.score[0];
    const away = state.score[1];
    const possTotal = Math.max(1, state.stats.possession[0] + state.stats.possession[1]);
    const possHome = Math.round((state.stats.possession[0] / possTotal) * 100);
    const lines = [
      `${TEAMS[0].name} ${home}  –  ${away} ${TEAMS[1].name}`,
      world.resultText(),
      `Shots ${state.stats.shots[0]} – ${state.stats.shots[1]}    ·    Passes ${state.stats.passes[0]} – ${state.stats.passes[1]}    ·    Possession ${possHome}% – ${100 - possHome}%`,
    ];
    if (state.scorers.length) {
      lines.push(`Goals: ${state.scorers.map((s) => `${s.name} ${s.minute}'`).join('  ·  ')}`);
    }
    if (state.shootout) {
      lines.push(`Shootout: ${TEAMS[0].short} ${state.shootout.homeScore} – ${state.shootout.awayScore} ${TEAMS[1].short}`);
    }
    drawPanel('FULL TIME', lines, state.mode === 'cup' ? 'Press Enter to see the Monsoon Cup bracket' : state.mode === 'league' ? 'Press Enter to see the league table' : 'Press Enter to play again');
  }

  /** The penalty shootout overlay: the score, the kick in progress, the aim crosshair. */
  function drawPenaltyScreen(state) {
    const pen = state.penalties;
    if (!pen) return;
    const w = 520;
    const x = (FIELD.width - w) / 2;
    const y = 118;
    ctx.fillStyle = 'rgba(8, 20, 13, 0.9)';
    roundRect(ctx, x, y, w, 96, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, 96, 12);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('PENALTY SHOOTOUT', FIELD.width / 2, y + 24);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${TEAMS[0].short} ${pen.score[0]}  –  ${pen.score[1]} ${TEAMS[1].short}`, FIELD.width / 2, y + 56);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(pen.message, FIELD.width / 2, y + 82);
    // The wind matters here too: a gale can bend a penalty wide.
    if (state.wind.strength >= 2) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(`Wind ${WIND_STRENGTHS[state.wind.strength]} — aim against it`, FIELD.width / 2, y + 108);
    }
    // The aim crosshair, while the human lines one up.
    if (pen.stage === 'aim' && pen.taker && pen.taker.team === 0) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pen.aim.x, pen.aim.y, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pen.aim.x - 18, pen.aim.y);
      ctx.lineTo(pen.aim.x + 18, pen.aim.y);
      ctx.moveTo(pen.aim.x, pen.aim.y - 18);
      ctx.lineTo(pen.aim.x, pen.aim.y + 18);
      ctx.stroke();
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('WASD aim · Space shoot · Click the mouth to place it', 24, FIELD.height - 18);
    }
    // The result of the kick just taken, big in the middle.
    if (pen.stage === 'result') {
      const banner = { goal: 'GOAL!', saved: 'SAVED!', miss: 'WIDE!', post: 'OFF THE POST!' }[pen.lastResult] ?? '';
      const color = pen.lastResult === 'goal' ? PALETTE.gold : PALETTE.text;
      drawBanner(banner, pen.message, color);
    }
  }

  function draw(state, world, screen, best, now, extra = {}) {
    resize();
    drawStands(state, now);
    drawPitch();
    drawGoals();
    drawCornerFlags(state, now);
    // The bracket and the table are boards, not matches: no players, ball or rain behind them.
    const showMatch = screen !== SCREEN_BRACKET && screen !== SCREEN_TABLE;
    if (showMatch) drawWeather(state, now);
    if (showMatch) drawPlayers(state, now);
    if (showMatch) drawBall(state);
    if (state.phase === PHASE_GOAL) drawConfetti(state);
    if (screen === SCREEN_TITLE) {
      drawTitle(best, extra.cupRecord, extra.leagueRecord);
    } else if (screen === SCREEN_MODE || screen === SCREEN_TEAM || screen === SCREEN_GROUND) {
      const menu = extra.menu ?? { title: '', rows: [], selected: 0 };
      drawMenu(menu.title, menu.subtitle, menu.rows, menu.selected, menu.footnote);
    } else if (screen === SCREEN_BRACKET) {
      if (extra.cup) drawBracketScreen(extra.cup, extra.cupMessage);
    } else if (screen === SCREEN_TABLE) {
      if (extra.league) drawTableScreen(extra.league, extra.leagueMessage);
    } else {
      drawScoreboard(world, screen);
      if (screen === SCREEN_PLAY) drawTicker(state);
      if (state.phase === PHASE_PENALTIES) drawPenaltyScreen(state);
    }
    if (state.phase === PHASE_GOAL && screen !== SCREEN_OVER) {
      drawBanner('GOOOL!', state.goalMessage, PALETTE.gold, state.goalWindNote || undefined);
    } else if (state.phase === PHASE_SETPIECE && state.setPiece) {
      const label = { 'throw-in': 'Throw-in', 'goal kick': 'Goal kick', corner: 'Corner' }[state.setPiece.type] ?? state.setPiece.type;
      drawBanner(label, `${TEAMS[state.setPiece.team].name} to take it`, PALETTE.text);
    } else if (state.phase === PHASE_KICKOFF && screen === SCREEN_PLAY) {
      drawBanner('KICK-OFF', `${TEAMS[state.kickoffTeam].name} to start`, PALETTE.text);
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['Take a breather — the clock is stopped.'], 'Press P or Space to carry on');
    }
    if (screen === SCREEN_OVER || (screen === SCREEN_PLAY && state.phase === PHASE_FULLTIME)) {
      drawFullTime(world);
    }
  }

  return {
    draw,
    /** Convert client (CSS pixel) coordinates into logical pitch coordinates. */
    toLogical(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
      const ox = (rect.width - FIELD.width * scale) / 2;
      const oy = (rect.height - FIELD.height * scale) / 2;
      return {
        x: (clientX - rect.left - ox) / scale,
        y: (clientY - rect.top - oy) / scale,
      };
    },
  };
}
