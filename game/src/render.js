// All drawing: the lantern-lit maze, the map that fills as you explore,
// the HUD (timer, steps, score, gems, key), and the title/end overlays.
import { BOARD, PANEL, VIEW, formatTime } from './config.js';
import { cellIndex } from './maze.js';
import { cellHash } from './random.js';

export const SCREEN = { TITLE: 'title', PLAY: 'play', PAUSE: 'pause', CLEARED: 'cleared', OVER: 'over' };
const CELL_PX = BOARD.width / 12.5;

export function cameraFor(world) {
  const viewW = BOARD.width / CELL_PX, viewH = BOARD.height / CELL_PX;
  const clampCam = (pos, view, total) =>
    total <= view ? (total - view) / 2 : Math.max(-1.1, Math.min(total - view + 1.1, pos - view / 2));
  return {
    cellPx: CELL_PX,
    camX: clampCam(world.player.x, viewW, world.maze.cols),
    camY: clampCam(world.player.y, viewH, world.maze.rows),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, colour, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, 'Segoe UI', sans-serif`;
  ctx.fillStyle = colour; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, lineHeight, size, colour) {
  ctx.font = `600 ${size}px system-ui, 'Segoe UI', sans-serif`;
  const words = str.split(' '); let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxWidth && line) {
      text(ctx, line.trim(), x, yy, size, colour, 'left', 600); yy += lineHeight; line = '';
    }
    line += word + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, yy, size, colour, 'left', 600);
  return yy + lineHeight;
}

function drawMaze(ctx, world, cam, now) {
  const { maze, spec } = world, theme = spec.theme, cp = cam.cellPx;
  const sx = (x) => BOARD.x + (x - cam.camX) * cp;
  const sy = (y) => BOARD.y + (y - cam.camY) * cp;
  ctx.save();
  roundRect(ctx, BOARD.x, BOARD.y, BOARD.width, BOARD.height, 14); ctx.clip();
  ctx.fillStyle = '#04070c'; ctx.fillRect(BOARD.x, BOARD.y, BOARD.width, BOARD.height);

  const x0 = Math.max(0, Math.floor(cam.camX)), x1 = Math.min(maze.cols - 1, Math.ceil(cam.camX + BOARD.width / cp));
  const y0 = Math.max(0, Math.floor(cam.camY)), y1 = Math.min(maze.rows - 1, Math.ceil(cam.camY + BOARD.height / cp));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!world.explored[cellIndex(maze, x, y)]) continue;
    ctx.fillStyle = (x + y) % 2 ? theme.floorA : theme.floorB;
    ctx.fillRect(sx(x), sy(y), cp + 1, cp + 1);
    if (world.trail[cellIndex(maze, x, y)]) {
      ctx.fillStyle = 'rgba(255,209,102,0.10)';
      ctx.fillRect(sx(x), sy(y), cp + 1, cp + 1);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    const hx = cellHash(x, y, 1), hy = cellHash(x, y, 2);
    ctx.beginPath(); ctx.arc(sx(x + 0.2 + hx * 0.6), sy(y + 0.2 + hy * 0.6), 2.2, 0, 7); ctx.fill();
  }

  // Start pad and the marked exit portal.
  ctx.fillStyle = 'rgba(125,211,252,0.25)';
  ctx.beginPath(); ctx.arc(sx(0.5), sy(0.5), cp * 0.32, 0, 7); ctx.fill();
  text(ctx, 'START', sx(0.5), sy(0.5), 13, '#bae6fd', 'center', 800);
  if (world.explored[cellIndex(maze, maze.exit.x, maze.exit.y)] || world.doorOpen) {
    const ex = sx(maze.exit.x + 0.5), ey = sy(maze.exit.y + 0.5);
    const pulse = 1 + Math.sin(now * 4) * 0.08;
    const glow = ctx.createRadialGradient(ex, ey, 2, ex, ey, cp * 0.85);
    glow.addColorStop(0, 'rgba(255,209,102,0.85)'); glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(ex, ey, cp * 0.85, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(ex, ey, cp * 0.30 * pulse, cp * 0.40 * pulse, 0, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#fff7d6'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(ex, ey, cp * 0.20 * pulse, cp * 0.30 * pulse, 0, 0, 7); ctx.stroke();
    text(ctx, 'EXIT', ex, ey - cp * 0.52, 17, '#ffd166', 'center', 900);
  }

  const itemVisible = (c) => world.explored[cellIndex(maze, c.x, c.y)];
  for (const gem of maze.gems) if (!gem.taken && itemVisible(gem)) {
    const gx = sx(gem.x + 0.5), gy = sy(gem.y + 0.5) + Math.sin(now * 3 + gem.x) * 3;
    ctx.fillStyle = '#2dd4bf';
    ctx.beginPath(); ctx.moveTo(gx, gy - 13); ctx.lineTo(gx + 10, gy); ctx.lineTo(gx, gy + 13); ctx.lineTo(gx - 10, gy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ccfbf1'; ctx.beginPath(); ctx.arc(gx - 3, gy - 4, 3, 0, 7); ctx.fill();
  }
  for (const oil of maze.oils) if (!oil.taken && itemVisible(oil)) {
    const ox = sx(oil.x + 0.5), oy = sy(oil.y + 0.5);
    ctx.fillStyle = '#f59e0b'; roundRect(ctx, ox - 8, oy - 11, 16, 22, 5); ctx.fill();
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(ox, oy, 5, 0, 7); ctx.fill();
    text(ctx, 'OIL', ox, oy + 22, 11, '#fcd34d', 'center', 800);
  }
  for (const snare of maze.snares) if (itemVisible(snare)) {
    const nx = sx(snare.x + 0.5), ny = sy(snare.y + 0.5);
    ctx.strokeStyle = snare.sprung ? 'rgba(248,113,113,0.35)' : '#f87171'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(nx, ny, 14, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(nx - 10, ny - 10); ctx.lineTo(nx + 10, ny + 10);
    ctx.moveTo(nx + 10, ny - 10); ctx.lineTo(nx - 10, ny + 10); ctx.stroke();
  }
  if (!maze.key.taken && itemVisible(maze.key)) {
    const kx = sx(maze.key.x + 0.5), ky = sy(maze.key.y + 0.5) + Math.sin(now * 3.5) * 3;
    const glow = ctx.createRadialGradient(kx, ky, 2, kx, ky, 42);
    glow.addColorStop(0, 'rgba(255,209,102,0.7)'); glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(kx, ky, 42, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(kx - 8, ky, 9, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + 22, ky);
    ctx.moveTo(kx + 15, ky); ctx.lineTo(kx + 15, ky + 9);
    ctx.moveTo(kx + 22, ky); ctx.lineTo(kx + 22, ky + 11); ctx.stroke();
    text(ctx, 'KEY', kx, ky - 26, 15, '#ffd166', 'center', 900);
  }

  // Hint / click routes.
  const drawRoute = (path, colour, width) => {
    if (!path || path.length < 2) return;
    ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.setLineDash([2, 10]); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx(world.player.x), sy(world.player.y));
    for (const c of path) ctx.lineTo(sx(c.x + 0.5), sy(c.y + 0.5));
    ctx.stroke(); ctx.setLineDash([]);
  };
  drawRoute(world.clickPath, 'rgba(125,211,252,0.8)', 5);
  if (world.elapsed < world.hintUntil) drawRoute(world.hintPath, 'rgba(255,209,102,0.95)', 6);

  // Walls: dark body, lit top edge — corridors read at a glance.
  ctx.lineCap = 'round';
  for (const pass of [0, 1]) {
    for (const s of world.segments) {
      const mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2;
      const nearCell = world.explored[cellIndex(maze,
        Math.max(0, Math.min(maze.cols - 1, Math.floor(mx === Math.floor(mx) ? mx - 0.5 : mx))),
        Math.max(0, Math.min(maze.rows - 1, Math.floor(my === Math.floor(my) ? my - 0.5 : my))))] ||
        world.explored[cellIndex(maze,
          Math.max(0, Math.min(maze.cols - 1, Math.floor(mx))),
          Math.max(0, Math.min(maze.rows - 1, Math.floor(my))))];
      if (!nearCell) continue;
      ctx.strokeStyle = pass === 0 ? theme.wallDark : theme.wall;
      ctx.lineWidth = pass === 0 ? 15 : 10;
      ctx.beginPath();
      ctx.moveTo(sx(s.x1), sy(s.y1) + (pass ? -2 : 2));
      ctx.lineTo(sx(s.x2), sy(s.y2) + (pass ? -2 : 2));
      ctx.stroke();
      if (pass === 1) {
        ctx.strokeStyle = theme.wallTop; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(sx(s.x1), sy(s.y1) - 6); ctx.lineTo(sx(s.x2), sy(s.y2) - 6); ctx.stroke();
      }
    }
  }

  // The locked brass door.
  const d = maze.door;
  if (d && !world.doorOpen) {
    const vertical = d.ax !== d.bx;
    const dx = sx(Math.max(d.ax, d.bx) + (vertical ? 0 : 0.5));
    const dy = sy(Math.max(d.ay, d.by) + (vertical ? 0.5 : 0));
    ctx.save(); ctx.translate(dx, dy); if (!vertical) ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#7c4a12'; roundRect(ctx, -9, -cp / 2 + 4, 18, cp - 8, 6); ctx.fill();
    ctx.fillStyle = '#b45309';
    for (let i = -2; i <= 2; i++) ctx.fillRect(-9, i * cp / 5 - 3, 18, 6);
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fill();
    ctx.fillStyle = '#451a03'; ctx.beginPath(); ctx.arc(0, -2, 4, 0, 7); ctx.fill();
    ctx.fillRect(-2, 0, 4, 8);
    ctx.restore();
    text(ctx, 'LOCKED', dx, dy - cp * 0.62, 13, '#fbbf24', 'center', 900);
  }

  // Wraiths.
  for (const w of world.wraiths) {
    if (!world.explored[cellIndex(maze, Math.floor(w.x), Math.floor(w.y))]) continue;
    const wx = sx(w.x), wy = sy(w.y) + Math.sin(now * 3 + w.phase) * 4;
    ctx.fillStyle = 'rgba(217,70,239,0.28)';
    ctx.beginPath(); ctx.arc(wx, wy, 30, 0, 7); ctx.fill();
    ctx.fillStyle = '#e9d5ff';
    ctx.beginPath(); ctx.arc(wx, wy - 6, 17, Math.PI, 0);
    ctx.lineTo(wx + 17, wy + 18); ctx.lineTo(wx + 8, wy + 10); ctx.lineTo(wx, wy + 18);
    ctx.lineTo(wx - 8, wy + 10); ctx.lineTo(wx - 17, wy + 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#581c87';
    ctx.beginPath(); ctx.arc(wx - 6, wy - 7, 3.4, 0, 7); ctx.arc(wx + 6, wy - 7, 3.4, 0, 7); ctx.fill();
    text(ctx, 'WRAITH', wx, wy - 34, 11, '#f0abfc', 'center', 800);
  }

  // The lantern bearer.
  const px = sx(world.player.x), py = sy(world.player.y);
  const bob = world.player.moving ? Math.sin(now * 11) * 2.5 : Math.sin(now * 2) * 1.2;
  const blink = world.elapsed < world.invulnerableUntil && Math.floor(now * 10) % 2 === 0;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(px, py + 20, 17, 6, 0, 0, 7); ctx.fill();
  if (!blink) {
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath(); ctx.moveTo(px, py - 24 + bob); ctx.lineTo(px + 17, py + 20);
    ctx.lineTo(px - 17, py + 20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(px, py - 15 + bob, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#0369a1'; ctx.beginPath(); ctx.arc(px, py - 20 + bob, 11, Math.PI, 0); ctx.fill();
    const lx = px + world.player.facing * 20, ly = py + 4 + bob;
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px + world.player.facing * 8, py); ctx.lineTo(lx, ly - 8); ctx.stroke();
    ctx.fillStyle = '#fbbf24'; roundRect(ctx, lx - 7, ly - 8, 14, 18, 4); ctx.fill();
    ctx.fillStyle = '#fff7d6'; ctx.beginPath(); ctx.arc(lx, ly + 1, 4.5, 0, 7); ctx.fill();
  }

  for (const p of world.particles) {
    ctx.globalAlpha = Math.min(1, p.life * 2.4);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 4, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Lantern light: bright pool, explored memory dim beyond it.
  const lightPx = world.light * cp;
  const fog = ctx.createRadialGradient(px, py, lightPx * 0.35, px, py, lightPx * 1.25);
  fog.addColorStop(0, 'rgba(2,6,12,0)');
  fog.addColorStop(0.72, 'rgba(2,6,12,0.18)');
  fog.addColorStop(1, 'rgba(2,6,12,0.66)');
  ctx.fillStyle = fog; ctx.fillRect(BOARD.x, BOARD.y, BOARD.width, BOARD.height);

  // Objective compass arrow, pinned to the board edge when off-screen.
  const goal = world.doorOpen ? maze.exit : (world.hasKey ? { x: Math.max(d.ax, d.bx), y: Math.max(d.ay, d.by) } : maze.key);
  const gx = sx(goal.x + 0.5), gy = sy(goal.y + 0.5);
  if (gx < BOARD.x + 30 || gx > BOARD.x + BOARD.width - 30 || gy < BOARD.y + 30 || gy > BOARD.y + BOARD.height - 30) {
    const ax = Math.max(BOARD.x + 42, Math.min(BOARD.x + BOARD.width - 42, gx));
    const ay = Math.max(BOARD.y + 42, Math.min(BOARD.y + BOARD.height - 42, gy));
    const ang = Math.atan2(gy - ay, gx - ax);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-10, -11); ctx.lineTo(-4, 0); ctx.lineTo(-10, 11); ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, world.doorOpen ? 'EXIT' : world.hasKey ? 'DOOR' : 'KEY', ax, ay + 28, 13, '#ffd166', 'center', 900);
  }
  // Danger telegraphs: a wraith closing in, and the clock running out.
  const nearestWraith = Math.min(...world.wraiths.map(w => Math.hypot(w.x - world.player.x, w.y - world.player.y)), 99);
  if (nearestWraith < 2.6) {
    ctx.fillStyle = `rgba(217,70,239,${0.10 + Math.sin(now * 8) * 0.05})`;
    ctx.fillRect(BOARD.x, BOARD.y, BOARD.width, BOARD.height);
    text(ctx, '⚠ WRAITH NEAR', BOARD.x + BOARD.width / 2, BOARD.y + 26, 20, '#f0abfc', 'center', 900);
  }
  if (world.timeLeft < 20) {
    ctx.strokeStyle = `rgba(248,113,113,${0.55 + Math.sin(now * 6) * 0.35})`;
    ctx.lineWidth = 10;
    roundRect(ctx, BOARD.x + 5, BOARD.y + 5, BOARD.width - 10, BOARD.height - 10, 12); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(148,197,255,0.35)'; ctx.lineWidth = 2;
  roundRect(ctx, BOARD.x, BOARD.y, BOARD.width, BOARD.height, 14); ctx.stroke();
}

function drawMinimap(ctx, world) {
  const { maze } = world;
  const box = { x: PANEL.x + 16, y: PANEL.y + 44, width: PANEL.width - 32, height: 196 };
  text(ctx, 'MAP — FILLS AS YOU EXPLORE', PANEL.x + 16, PANEL.y + 24, 16, '#e2e8f0', 'left', 900);
  ctx.fillStyle = '#07111d'; roundRect(ctx, box.x, box.y, box.width, box.height, 10); ctx.fill();
  const scale = Math.min(box.width / maze.cols, box.height / maze.rows);
  const ox = box.x + (box.width - maze.cols * scale) / 2;
  const oy = box.y + (box.height - maze.rows * scale) / 2;
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    const i = cellIndex(maze, x, y);
    if (!world.explored[i]) continue;
    ctx.fillStyle = world.trail[i] ? '#155e63' : '#0e2f3a';
    ctx.fillRect(ox + x * scale, oy + y * scale, scale + 0.5, scale + 0.5);
  }
  ctx.strokeStyle = 'rgba(125,211,252,0.75)'; ctx.lineWidth = 1.4; ctx.beginPath();
  for (const s of world.segments) {
    const cx = Math.max(0, Math.min(maze.cols - 1, Math.floor((s.x1 + s.x2) / 2 - 0.01)));
    const cy = Math.max(0, Math.min(maze.rows - 1, Math.floor((s.y1 + s.y2) / 2 - 0.01)));
    if (!world.explored[cellIndex(maze, cx, cy)]) continue;
    ctx.moveTo(ox + s.x1 * scale, oy + s.y1 * scale);
    ctx.lineTo(ox + s.x2 * scale, oy + s.y2 * scale);
  }
  ctx.stroke();
  const dot = (cx, cy, colour, r, label) => {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(ox + (cx + 0.5) * scale, oy + (cy + 0.5) * scale, r, 0, 7); ctx.fill();
    if (label) text(ctx, label, ox + (cx + 0.5) * scale, oy + (cy + 0.5) * scale + (cy < 2 ? r + 9 : -r - 8), 12, colour, 'center', 900);
  };
  dot(maze.exit.x, maze.exit.y, '#ffd166', 6, 'EXIT');
  if (!maze.key.taken && world.explored[cellIndex(maze, maze.key.x, maze.key.y)])
    dot(maze.key.x, maze.key.y, '#fbbf24', 4.5, 'KEY');
  for (const gem of maze.gems) if (!gem.taken && world.explored[cellIndex(maze, gem.x, gem.y)])
    dot(gem.x, gem.y, '#2dd4bf', 3);
  dot(Math.floor(world.player.x), Math.floor(world.player.y), '#38bdf8', 5.5, 'YOU');
  ctx.strokeStyle = 'rgba(148,197,255,0.3)'; ctx.lineWidth = 1.5;
  roundRect(ctx, box.x, box.y, box.width, box.height, 10); ctx.stroke();
  return box.y + box.height;
}

function stat(ctx, label, value, x, y, colour = '#f8fafc') {
  text(ctx, label, x, y, 14, '#94a3b8', 'left', 800);
  text(ctx, value, x, y + 24, 27, colour, 'left', 900);
}

function drawPanel(ctx, world, ui) {
  ctx.fillStyle = 'rgba(10,18,30,0.92)';
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.width, PANEL.height, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(148,197,255,0.3)'; ctx.lineWidth = 2;
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.width, PANEL.height, 14); ctx.stroke();
  let y = drawMinimap(ctx, world) + 26;
  const left = PANEL.x + 18, right = PANEL.x + 176;
  const urgent = world.timeLeft < 20;
  stat(ctx, 'TIME LEFT', formatTime(world.timeLeft), left, y, urgent ? '#f87171' : '#ffd166');
  stat(ctx, 'ELAPSED', formatTime(world.elapsed), right, y);
  y += 58;
  stat(ctx, 'STEPS', String(world.steps), left, y);
  stat(ctx, 'SCORE', String(world.score), right, y, '#7dd3fc');
  y += 58;
  stat(ctx, 'GEMS', `${world.gems} / ${world.maze.gems.length}`, left, y, '#2dd4bf');
  stat(ctx, 'BRASS KEY', world.doorOpen ? 'OPEN ✓' : world.hasKey ? 'IN HAND' : 'NOT YET', right, y, '#fbbf24');
  y += 54;
  const exploredPct = Math.round(world.exploredCount / (world.maze.cols * world.maze.rows) * 100);
  text(ctx, `EXPLORED ${exploredPct}%  ·  COMPASS (H): ${world.hintCharges} left`, left, y, 15, '#cbd5e1', 'left', 800);
  y += 22;
  // Stamina + lantern bars.
  const bar = (label, frac, colour) => {
    text(ctx, label, left, y, 13, '#94a3b8', 'left', 800);
    ctx.fillStyle = '#1e293b'; roundRect(ctx, left + 92, y - 7, 190, 14, 7); ctx.fill();
    ctx.fillStyle = colour; roundRect(ctx, left + 92, y - 7, Math.max(8, 190 * Math.max(0, Math.min(1, frac))), 14, 7); ctx.fill();
    y += 26;
  };
  bar('SPRINT', world.stamina, '#38bdf8');
  bar('LANTERN', (world.light - 3.1) / 3.1, '#fbbf24');
  y += 4;
  const objective = world.doorOpen ? 'Objective: reach the glowing EXIT portal.'
    : world.hasKey ? 'Objective: unlock the brass door (follow the KEY/DOOR arrow).'
    : 'Objective: find the brass KEY in a dead end.';
  y = wrapText(ctx, objective, left, y, PANEL.width - 36, 21, 16, '#fde68a') + 6;
  if (world.elapsed < world.messageUntil)
    y = wrapText(ctx, world.message, left, y, PANEL.width - 36, 20, 15, '#bae6fd') + 4;
  text(ctx, ui.muted ? 'M: sound off' : 'M: sound on', left, PANEL.y + PANEL.height - 16, 13, '#64748b', 'left', 700);
}

function overlay(ctx, title, lines, accent = '#ffd166') {
  ctx.fillStyle = 'rgba(3,8,16,0.72)';
  ctx.fillRect(BOARD.x, BOARD.y, BOARD.width, BOARD.height);
  const cx = BOARD.x + BOARD.width / 2;
  let y = BOARD.y + 128;
  text(ctx, title, cx, y, 58, accent, 'center', 900); y += 62;
  for (const line of lines) {
    if (line === '') { y += 18; continue; }
    const big = line.startsWith('!');
    text(ctx, big ? line.slice(1) : line, cx, y, big ? 26 : 20, big ? '#f8fafc' : '#cbd5e1', 'center', big ? 900 : 600);
    y += big ? 40 : 31;
  }
}

export function drawGame(ctx, world, screen, ui = {}) {
  const now = ui.now || 0;
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, '#0a1626'); bg.addColorStop(1, '#050a13');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  text(ctx, 'LANTERN DEEP', 26, 34, 34, '#f8fafc', 'left', 900);
  text(ctx, `Level ${world.level} · ${world.spec.theme.name} · ${world.maze.cols}×${world.maze.rows} maze`,
    300, 36, 19, '#7dd3fc', 'left', 700);
  text(ctx, `⏱ ${formatTime(world.timeLeft)} left   ·   ${world.steps} steps   ·   Score ${world.score}`,
    VIEW.width - 26, 34, 22, world.timeLeft < 20 ? '#f87171' : '#ffd166', 'right', 900);
  text(ctx, 'WASD / arrows move · Shift sprint · Click a corridor to walk there · H compass · P pause · R restart',
    26, VIEW.height - 14, 15, '#94a3b8', 'left', 600);

  const cam = cameraFor(world);
  ctx.save();
  if (ui.shake > 0) ctx.translate((Math.random() - 0.5) * ui.shake, (Math.random() - 0.5) * ui.shake);
  drawMaze(ctx, world, cam, now);
  ctx.restore();
  drawPanel(ctx, world, ui);

  if (screen === SCREEN.TITLE) overlay(ctx, 'LANTERN DEEP', [
    '!A maze that fills its map as you dare it.',
    '',
    'Find the brass KEY in a dead end, unlock the door,',
    'and reach the glowing EXIT before the clock dies.',
    'Gems in dead ends buy time. Snares and wraiths steal it.',
    'Lantern oil widens your light. Wrong turns cost seconds.',
    '',
    '!Press ENTER or click to descend',
    'WASD / arrows · Shift sprint · Click to pathfind · H compass pulse',
  ]);
  else if (screen === SCREEN.PAUSE) overlay(ctx, 'PAUSED', [
    '!The lantern waits.',
    '', 'Press P or ENTER to keep going.', 'R restarts this level.',
  ], '#7dd3fc');
  else if (screen === SCREEN.CLEARED) overlay(ctx, `LEVEL ${world.level} CLEARED!`, [
    `!Time left ${formatTime(world.timeLeft)} · ${world.steps} steps · ${world.gems} gems`,
    `Score ${world.score}  (exit bonus +${500 + (world.lastBonus || 0)})`,
    `Map explored ${Math.round(world.exploredCount / (world.maze.cols * world.maze.rows) * 100)}% · Wraith brushes ${world.hits}`,
    '',
    '!Press ENTER for the next, larger maze',
    'Deeper levels: bigger mazes, more wraiths, tighter clocks.',
  ], '#7bf1d3');
  else if (screen === SCREEN.OVER) overlay(ctx, 'THE LIGHT DIES', [
    `!Out of time on level ${world.level}.`,
    `Score ${world.score} · ${world.totalSteps} total steps · ${world.totalGems} gems`,
    ui.best ? `Best score ${ui.best}` : '',
    '',
    '!Press ENTER to try this level again',
    'Tip: gems add +4s, oil +8s, H pulses the true route.',
  ], '#f87171');
  return cam;
}
