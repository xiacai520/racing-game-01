// Sunset Apex GP — keyboard + mouse input. The game is driven by keys;
// the mouse clicks the title / results buttons and can also steer by
// holding the left button on either side of the car (a fallback for
// players without a keyboard handy).

export function attachInput(canvas, world, audio, actions) {
  const keys = {};
  const mouse = { x: 0, y: 0, down: false, clicked: false };

  function key(e) {
    return e.key.toLowerCase();
  }

  window.addEventListener('keydown', (e) => {
    const k = key(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) {
      if (k === 'enter') actions.start();
      else if (k === 'r') actions.restart();
      else if (k === 'p') actions.togglePause();
      else if (k === 'm') {
        audio.setMuted(!audio.muted);
        world.muted = audio.muted;
      }
    }
    keys[k] = true;
    audio.unlock();
  });
  window.addEventListener('keyup', (e) => {
    keys[key(e)] = false;
  });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(keys)) keys[k] = false;
    mouse.down = false;
  });

  function pos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  }
  canvas.addEventListener('pointermove', (e) => {
    const p = pos(e);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const p = pos(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = true;
    audio.unlock();
    actions.click(p.x, p.y);
  });
  canvas.addEventListener('pointerup', () => {
    mouse.down = false;
  });

  return {
    /** -1 left, +1 right, from keys or from holding the mouse either side. */
    steer() {
      let s = 0;
      if (keys.arrowleft || keys.a) s -= 1;
      if (keys.arrowright || keys.d) s += 1;
      if (s === 0 && mouse.down) {
        const car = world.cars[0];
        if (car) s = mouse.x < car.x - 30 ? -1 : mouse.x > car.x + 30 ? 1 : 0;
      }
      return s;
    },
    throttle() {
      return keys.arrowup || keys.w || (mouse.down && mouse.y < 400) ? 1 : 0;
    },
    brake() {
      return keys.arrowdown || keys.s || keys[' '] ? 1 : 0;
    },
    consumeClick() {
      const c = mouse.clicked;
      mouse.clicked = false;
      return c;
    },
    keys,
    mouse,
  };
}
