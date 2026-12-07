// Everything the eye sees, painted on one canvas. The logical pitch is 1280x720; the
// renderer scales it to the window with letterboxing, so the game looks the same at any
// window size. The pitch is striped, the stands are a ring of crowd dots that jump when a
// goal goes in, and the scoreboard sits above the pitch with both teams, the score and the
// clock. Four screens: title, play, paused and full time.

import { BALL, FIELD, PALETTE, TEAMS } from './config.js';
import { createRandom } from './random.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_SETPIECE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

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
      const jump = excite > 0.05 ? Math.abs(Math.sin(now / 130 + dot.phase)) * excite * 9 : 0;
      ctx.fillStyle = dot.color;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    // Mown stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      ctx.fillRect(FIELD.left + (PITCH_W / stripes) * i, FIELD.top, PITCH_W / stripes + 1, PITCH_H);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(FIELD.left, FIELD.top, PITCH_W, PITCH_H);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(FIELD.centreX, FIELD.top);
    ctx.lineTo(FIELD.centreX, FIELD.bottom);
    ctx.stroke();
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
      ctx.strokeRect(x0, FIELD.centreY - 132, 148 * dir, 264);
      ctx.strokeRect(x0, FIELD.centreY - 72, 62 * dir, 144);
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
    // Shadows first, then bodies, so nobody is hidden by a shadow.
    for (const player of state.players) {
      ctx.fillStyle = PALETTE.shadow;
      ctx.beginPath();
      ctx.ellipse(player.x + 3, player.y + 9, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const player of state.players) {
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
      // Body: shirt circle with a trim ring, shorts, head.
      ctx.fillStyle = team.shorts;
      ctx.beginPath();
      ctx.arc(player.x, player.y + 4, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = player.isKeeper ? team.keeperKit : team.kit;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.kitTrim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 12, 0, Math.PI * 2);
      ctx.stroke();
      // Head, turned toward the facing direction.
      ctx.fillStyle = team.skin;
      ctx.beginPath();
      ctx.arc(player.x + player.facing * 4, player.y - 7, 6, 0, Math.PI * 2);
      ctx.fill();
      // Shirt number, readable at a glance.
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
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
    }
  }

  function drawBall(state) {
    const ball = state.ball;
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
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(ball.x - 2, by - 2, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 3, by + 2.5, 1.6, 0, Math.PI * 2);
    ctx.fill();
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
    const phaseLabel = state.phase === 'fulltime' ? 'Full time' : state.phase === 'goal' ? 'Goal!' : state.phase === 'setpiece' ? state.setPiece?.type ?? '' : state.phase === 'kickoff' ? 'Kick-off' : `${minute}'  ·  Harbor Cup`;
    ctx.fillText(phaseLabel, x + w / 2, y + 50);
    if (screen === SCREEN_PLAY) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('WASD / arrows move · Space shoot · X pass · Shift sprint · Click pass · P pause · M mute', 24, FIELD.height - 18);
      ctx.textAlign = 'right';
      const controlled = state.controlled;
      ctx.fillText(controlled ? `You: ${controlled.name} #${controlled.number}` : '', FIELD.width - 24, FIELD.height - 18);
    }
  }

  function drawBanner(text, subtext, color) {
    const w = 620;
    const x = (FIELD.width - w) / 2;
    const y = FIELD.centreY - 64;
    ctx.fillStyle = 'rgba(8, 20, 13, 0.88)';
    roundRect(ctx, x, y, w, 96, 14);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    roundRect(ctx, x, y, w, 96, 14);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(text, FIELD.width / 2, y + 40);
    if (subtext) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(subtext, FIELD.width / 2, y + 76);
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

  function drawTitle(best) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('HARBOR CUP', FIELD.width / 2, 158);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('SOCCER', FIELD.width / 2, 204);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText(`${TEAMS[0].name}  vs  ${TEAMS[1].name}   ·   5-a-side   ·   90 minutes in 2`, FIELD.width / 2, 248);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('You play Harbor FC (blue). The gold ring marks your player.', FIELD.width / 2, 292);
    ctx.fillText('Move with WASD or the arrow keys.  Space shoots, X passes,', FIELD.width / 2, 322);
    ctx.fillText('Shift sprints, and a click passes toward where you point.', FIELD.width / 2, 352);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press Space or click to kick off', FIELD.width / 2, 420);
    if (best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(`Best result: ${best}`, FIELD.width / 2, 462);
    }
  }

  function drawFullTime(world) {
    const state = world.state;
    const home = state.score[0];
    const away = state.score[1];
    const possTotal = Math.max(1, state.stats.possession[0] + state.stats.possession[1]);
    const possHome = Math.round((state.stats.possession[0] / possTotal) * 100);
    drawPanel('FULL TIME', [
      `${TEAMS[0].name} ${home}  –  ${away} ${TEAMS[1].name}`,
      world.resultText(),
      `Shots ${state.stats.shots[0]} – ${state.stats.shots[1]}    ·    Passes ${state.stats.passes[0]} – ${state.stats.passes[1]}    ·    Possession ${possHome}% – ${100 - possHome}%`,
    ], 'Press Enter to play again');
  }

  function draw(state, world, screen, best, now) {
    resize();
    drawStands(state, now);
    drawPitch();
    drawGoals();
    drawPlayers(state, now);
    drawBall(state);
    if (screen === SCREEN_TITLE) {
      drawTitle(best);
    } else {
      drawScoreboard(world, screen);
    }
    if (state.phase === PHASE_GOAL && screen !== SCREEN_OVER) {
      drawBanner('GOAL!', state.goalMessage, PALETTE.gold);
    } else if (state.phase === PHASE_SETPIECE && state.setPiece) {
      const label = { 'throw-in': 'Throw-in', 'goal kick': 'Goal kick', corner: 'Corner' }[state.setPiece.type] ?? state.setPiece.type;
      drawBanner(label, `${TEAMS[state.setPiece.team].name} to take it`, PALETTE.text);
    } else if (state.phase === PHASE_KICKOFF && screen === SCREEN_PLAY) {
      drawBanner('KICK-OFF', `${TEAMS[state.kickoffTeam].name} to start`, PALETTE.text);
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['Take a breather — the clock is stopped.'], 'Press P or Space to carry on');
    }
    if (screen === SCREEN_OVER || state.phase === PHASE_FULLTIME) {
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
