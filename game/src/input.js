// EMBERWOOD — input.js
// Keyboard + mouse state, with edge-triggered "just pressed" keys and a click queue.

export function createInput(canvas) {
  const input = {
    keys: new Set(), // currently held, by e.code
    pressed: new Set(), // codes pressed since last frame (edge-triggered)
    mouseX: 0,
    mouseY: 0, // canvas pixels
    clicks: [], // queued {x, y, button} since last frame
    wheel: 0,
    anyKey: false,
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    input.keys.add(e.code);
    input.pressed.add(e.code);
    input.anyKey = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.pressed.clear();
  });

  function trackMouse(e) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  }
  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('mousedown', (e) => {
    trackMouse(e);
    input.clicks.push({ x: input.mouseX, y: input.mouseY, button: e.button });
    input.anyKey = true;
  });
  canvas.addEventListener('wheel', (e) => {
    input.wheel += Math.sign(e.deltaY);
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return input;
}

/** True while the key is held. */
export function keyDown(input, code) {
  return input.keys.has(code);
}

/** True only on the frame the key went down. */
export function keyPressed(input, code) {
  return input.pressed.has(code);
}

/** Movement vector from WASD / arrows, normalised. */
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (keyDown(input, 'KeyA') || keyDown(input, 'ArrowLeft')) x -= 1;
  if (keyDown(input, 'KeyD') || keyDown(input, 'ArrowRight')) x += 1;
  if (keyDown(input, 'KeyW') || keyDown(input, 'ArrowUp')) y -= 1;
  if (keyDown(input, 'KeyS') || keyDown(input, 'ArrowDown')) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.sqrt(2);
    x *= inv;
    y *= inv;
  }
  return { x, y };
}

/** Clear the per-frame edge state. Call once at the end of each update. */
export function endFrame(input) {
  input.pressed.clear();
  input.clicks.length = 0;
  input.wheel = 0;
  input.anyKey = false;
}
