// Hearthlight Hollow — keyboard and mouse. The game is fully playable with the
// keyboard alone; the mouse clicks gatherables, swings near Wren, and works the
// on-screen buttons.
export function createInput() {
  return {
    left: false,
    right: false,
    run: false,
    jump: false, // edge-triggered: consumed by the player update
    keys: new Set(),
    // Mouse, in canvas pixels (converted to world coordinates by main.js).
    clickX: null,
    clickY: null,
    clickWorldX: null,
    clickWorldY: null,
    clicked: false,
  };
}

const KEYMAP = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ShiftLeft: 'run',
  ShiftRight: 'run',
};

// Action keys are handled by main.js through this callback table.
export function attachInput(input, handlers) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    input.keys.add(e.code);
    const mapped = KEYMAP[e.code];
    if (mapped) input[mapped] = true;
    if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
      input.jump = true;
      e.preventDefault();
    }
    if (handlers.onKey) handlers.onKey(e.code);
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
    const mapped = KEYMAP[e.code];
    if (mapped) input[mapped] = false;
  });
  window.addEventListener('blur', () => {
    input.left = false;
    input.right = false;
    input.run = false;
    input.keys.clear();
  });
}

export function attachMouse(input, canvas, toWorld) {
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.clickX = ((e.clientX - rect.left) / rect.width) * 1280;
    input.clickY = ((e.clientY - rect.top) / rect.height) * 720;
    const w = toWorld(input.clickX, input.clickY);
    input.clickWorldX = w.x;
    input.clickWorldY = w.y;
    input.clicked = true;
  });
}
