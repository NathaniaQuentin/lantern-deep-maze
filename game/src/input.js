// Keyboard + mouse intent. The world reads `intent` each tick;
// one-shot actions queue up in `actions` for the main loop to drain.

export function makeInput(canvas, toLogical) {
  const held = new Set();
  const actions = [];
  let mouse = { x: 0, y: 0, down: false };

  const KEY_DIRS = {
    ArrowUp: 0, KeyW: 0,
    ArrowRight: 1, KeyD: 1,
    ArrowDown: 2, KeyS: 2,
    ArrowLeft: 3, KeyA: 3,
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (KEY_DIRS[e.code] !== undefined || e.code === 'Space') e.preventDefault();
    held.add(e.code);
    if (e.code === 'Space') actions.push('compass');
    if (e.code === 'KeyC') actions.push('chalk-here');
    if (e.code === 'KeyM') actions.push('mute');
    if (e.code === 'Escape' || e.code === 'KeyP') actions.push('pause');
    if (e.code === 'Enter') actions.push('confirm');
    if (e.code === 'KeyR') actions.push('restart');
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousemove', (e) => {
    const p = toLogical(e);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toLogical(e);
    mouse = { x: p.x, y: p.y, down: true };
    actions.push({ type: 'click', x: p.x, y: p.y });
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  return {
    actions,
    get mouse() { return mouse; },
    intent() {
      // Last-pressed direction wins so cornering feels instant.
      let dir = null;
      for (const code of held) {
        if (KEY_DIRS[code] !== undefined) dir = KEY_DIRS[code];
      }
      return { dir, sprint: held.has('ShiftLeft') || held.has('ShiftRight') };
    },
    drain() {
      return actions.splice(0, actions.length);
    },
  };
}
