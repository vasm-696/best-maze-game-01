// Keyboard + mouse + touch input. Keys move, a click pathfinds to a cell,
// a swipe nudges movement. One-shot actions go through a callback queue.
export class Input {
  constructor(canvas, toCell, onAction) {
    this.keys = new Set();
    this.onAction = onAction;
    this.swipe = null;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === 'h') onAction('hint');
        else if (k === 'p' || k === 'escape') onAction('pause');
        else if (k === 'r') onAction('restart');
        else if (k === 'm') onAction('mute');
        else if (k === 'enter' || k === ' ') onAction('confirm');
        else if (k === 'n') onAction('next');
      }
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width * canvas.width;
      const py = (e.clientY - rect.top) / rect.height * canvas.height;
      this.swipe = { px, py, moved: false };
      onAction('pointer', { px, py, cell: toCell(px, py) });
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.swipe) return;
      const rect = canvas.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width * canvas.width;
      const py = (e.clientY - rect.top) / rect.height * canvas.height;
      if (Math.hypot(px - this.swipe.px, py - this.swipe.py) > 24) this.swipe.moved = true;
      this.swipe.px = px; this.swipe.py = py;
    });
    canvas.addEventListener('pointerup', () => { this.swipe = null; });
  }

  /** Current movement vector from held keys (WASD / arrows). */
  vector() {
    const k = this.keys;
    return {
      dx: (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0),
      dy: (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0),
      sprint: k.has('shift'),
    };
  }
}
