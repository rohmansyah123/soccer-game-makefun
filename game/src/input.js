// Keyboard and mouse input. Held keys give a movement direction; one-shot presses (shoot,
// pass, confirm, pause, mute) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. A mouse click on the pitch is
// remembered as a point in logical pitch coordinates: a pass or shot toward it, or a run
// target when the controlled player has no ball.

export const ACTION_SHOOT = 1;
export const ACTION_PASS = 2;
export const ACTION_CONFIRM = 4;
export const ACTION_PAUSE = 8;
export const ACTION_MUTE = 16;
export const ACTION_SPRINT = 32;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SHOOT = new Set(['Space', 'KeyK']);
const PASS = new Set(['KeyX', 'KeyJ']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

/**
 * `toLogical` converts a pointer event's client coordinates into the game's logical
 * 1280x720 coordinates (the canvas is letterboxed, so the mapping is not 1:1).
 */
export function createInput(canvas, toLogical) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let sprint = false;
  let actions = 0;
  let clickPoint = null;
  let clickFresh = false;

  function keyDown(event) {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (SHOOT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SHOOT;
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (SPRINT.has(event.code)) sprint = true;
    else return;
    event.preventDefault();
  }

  function keyUp(event) {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (SPRINT.has(event.code)) sprint = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    up = down = left = right = sprint = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    clickPoint = toLogical(event.clientX, event.clientY);
    clickFresh = true;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Normalised movement vector from the held keys, { x, y } each in -1..1. */
    moveVector() {
      const x = (right ? 1 : 0) - (left ? 1 : 0);
      const y = (down ? 1 : 0) - (up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    isSprinting() {
      return sprint;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click point on the pitch, or null; consumed once when read fresh. */
    takeClick() {
      if (!clickFresh) return null;
      clickFresh = false;
      return clickPoint;
    },
    peekClick() {
      return clickPoint;
    },
    /** Test and scripted input: queue an action flag as if the key had been pressed. */
    queueAction(flag) {
      actions |= flag;
    },
    /** Test and scripted input: pretend a key is held. */
    setKey(code, held) {
      if (UP.has(code)) up = held;
      else if (DOWN.has(code)) down = held;
      else if (LEFT.has(code)) left = held;
      else if (RIGHT.has(code)) right = held;
      else if (SPRINT.has(code)) sprint = held;
    },
  };
}
