// Lantern Deep entry point: screens, the fixed-step loop, and wiring
// input + sound to the world. ?shot=…&seed=N stages a screenshot scene.
import { BOARD, VIEW } from './config.js';
import { World, EVENT } from './world.js';
import { drawGame, cameraFor, SCREEN } from './render.js';
import { Input } from './input.js';
import { sfx, setMuted, isMuted } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const world = new World(seed);
let screen = SCREEN.TITLE;
let shake = 0;
let best = Number(localStorage.getItem('lantern-deep-best') || 0);

if (params.get('shot')) {
  screen = stageShot(params.get('shot'), world);
  drawGame(ctx, world, screen, { now: 1.25, muted: isMuted(), best });
} else {
  const toCell = (px, py) => {
    const cam = cameraFor(world);
    if (px < BOARD.x || px > BOARD.x + BOARD.width || py < BOARD.y || py > BOARD.y + BOARD.height) return null;
    return {
      x: Math.floor(cam.camX + (px - BOARD.x) / cam.cellPx),
      y: Math.floor(cam.camY + (py - BOARD.y) / cam.cellPx),
    };
  };

  function announce(text) { status.textContent = text; }
  function saveBest() {
    if (world.score > best) { best = world.score; localStorage.setItem('lantern-deep-best', String(best)); }
  }
  function nextLevel() { world.startLevel(world.level + 1); screen = SCREEN.PLAY; announce(`Level ${world.level}`); }
  function retryLevel() {
    const scoreBefore = world.score;
    world.startLevel(world.level);
    world.score = Math.max(0, scoreBefore - 300);
    screen = SCREEN.PLAY;
  }

  function onAction(action, data) {
    if (action === 'mute') { setMuted(!isMuted()); return; }
    if (action === 'pointer') {
      sfx.click();
      if (screen === SCREEN.TITLE) { screen = SCREEN.PLAY; return; }
      if (screen === SCREEN.CLEARED) { nextLevel(); return; }
      if (screen === SCREEN.OVER) { retryLevel(); return; }
      if (screen === SCREEN.PLAY && data.cell) world.clickTo(data.cell.x, data.cell.y);
      return;
    }
    if (action === 'confirm' || action === 'next') {
      if (screen === SCREEN.TITLE || screen === SCREEN.PAUSE) screen = SCREEN.PLAY;
      else if (screen === SCREEN.CLEARED) nextLevel();
      else if (screen === SCREEN.OVER) retryLevel();
    } else if (action === 'pause') {
      if (screen === SCREEN.PLAY) screen = SCREEN.PAUSE;
      else if (screen === SCREEN.PAUSE) screen = SCREEN.PLAY;
    } else if (action === 'restart' && screen !== SCREEN.TITLE) retryLevel();
    else if (action === 'hint' && screen === SCREEN.PLAY && world.useHint()) sfx.hint();
  }
  const input = new Input(canvas, toCell, onAction);

  let last = performance.now(), accumulator = 0, bumpCooldown = 0;
  function frame(nowMs) {
    const dt = Math.min(0.1, (nowMs - last) / 1000);
    last = nowMs;
    if (screen === SCREEN.PLAY) {
      accumulator += dt;
      const stepDt = 1 / 120;
      while (accumulator >= stepDt) {
        accumulator -= stepDt;
        const events = world.step(stepDt, input.vector());
        if (events & EVENT.GEM) sfx.gem();
        if (events & EVENT.KEY) { sfx.key(); announce('Brass key found'); }
        if (events & EVENT.DOOR) { sfx.door(); shake = 7; announce('Door opened'); }
        if (events & EVENT.SNARE) { sfx.snare(); shake = 5; }
        if (events & EVENT.OIL) sfx.oil();
        if (events & EVENT.HIT) { sfx.hit(); shake = 9; }
        if ((events & EVENT.BUMP) && nowMs > bumpCooldown) { sfx.bump(); bumpCooldown = nowMs + 220; }
        if (events & EVENT.WIN) { sfx.win(); saveBest(); screen = SCREEN.CLEARED; announce('Level cleared'); break; }
        if (events & EVENT.LOSE) { sfx.lose(); saveBest(); screen = SCREEN.OVER; announce('Out of time'); break; }
      }
    }
    shake = Math.max(0, shake - dt * 26);
    drawGame(ctx, world, screen, { now: nowMs / 1000, shake, muted: isMuted(), best });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
