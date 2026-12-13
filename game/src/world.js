// Game state and rules: movement with wall collision, the key-and-door
// route, gems, snares, lantern oil, patrolling wraiths, timer and score.
// Pure logic (no DOM), so it can be stepped headlessly for tests/shots.
import { levelSpec, PLAYER_RADIUS, PLAYER_SPEED, SPRINT_SPEED } from './config.js';
import { generateMaze, findPath, neighbours, wallSegments, cellIndex } from './maze.js';
import { makeRandom } from './random.js';

export const EVENT = { GEM: 1, KEY: 2, DOOR: 4, SNARE: 8, OIL: 16, HIT: 32, WIN: 64, LOSE: 128, BUMP: 256 };

function distToSegment(px, py, s) {
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
  const t = Math.max(0, Math.min(1, ((px - s.x1) * dx + (py - s.y1) * dy) / (dx * dx + dy * dy)));
  const ex = s.x1 + dx * t - px, ey = s.y1 + dy * t - py;
  return Math.hypot(ex, ey);
}

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.score = 0;
    this.totalSteps = 0;
    this.totalGems = 0;
    this.level = 1;
    this.startLevel(1);
  }

  startLevel(level) {
    this.level = level;
    this.spec = levelSpec(level);
    this.maze = generateMaze(this.spec, this.seed + level * 7919);
    this.segments = wallSegments(this.maze);
    this.player = { x: 0.5, y: 0.5, vx: 0, vy: 0, facing: 1, moving: false };
    this.cell = { x: 0, y: 0 };
    this.hasKey = false;
    this.doorOpen = false;
    this.steps = 0;
    this.gems = 0;
    this.elapsed = 0;
    this.hits = 0;
    this.stamina = 1;
    this.light = 4.6; // lantern radius in cells, shrinks as oil burns
    this.hintCharges = 3;
    this.hintPath = null;
    this.hintUntil = 0;
    this.invulnerableUntil = 0;
    this.slowUntil = 0;
    this.clickPath = [];
    this.message = 'Find the brass key, then the glowing exit.';
    this.messageUntil = 6;
    this.particles = [];
    this.explored = new Uint8Array(this.maze.cols * this.maze.rows);
    this.trail = new Uint8Array(this.maze.cols * this.maze.rows);
    // Fair clock: sized from the real key-then-exit route, not a guess.
    const toKey = findPath(this.maze, 0, 0, this.maze.key.x, this.maze.key.y, false) || [];
    const toExit = findPath(this.maze, this.maze.key.x, this.maze.key.y, this.maze.exit.x, this.maze.exit.y, true) || [];
    this.routeLength = toKey.length + toExit.length;
    this.timeLeft = Math.round(this.routeLength * this.spec.secondsPerStep + 20);
    this.timeBudget = this.timeLeft;
    const rng = makeRandom(this.seed * 31 + level * 104729);
    this.wraiths = [];
    for (let i = 0; i < this.spec.wraiths; i++) {
      let x = 0, y = 0, guard = 0;
      do { x = rng.int(this.maze.cols); y = rng.int(this.maze.rows); }
      while ((Math.abs(x) + Math.abs(y) < 9 || (x === this.maze.exit.x && y === this.maze.exit.y)) && guard++ < 200);
      this.wraiths.push({ x: x + 0.5, y: y + 0.5, tx: x, ty: y, px: x, py: y, phase: rng.range(0, 6) });
    }
    this.rng = rng;
    this.markExplored();
  }

  get exploredCount() {
    let n = 0;
    for (const v of this.explored) n += v;
    return n;
  }

  markExplored() {
    const cx = Math.floor(this.player.x), cy = Math.floor(this.player.y);
    const r = Math.ceil(this.light);
    for (let y = Math.max(0, cy - r); y <= Math.min(this.maze.rows - 1, cy + r); y++)
      for (let x = Math.max(0, cx - r); x <= Math.min(this.maze.cols - 1, cx + r); x++)
        if (Math.hypot(x + 0.5 - this.player.x, y + 0.5 - this.player.y) <= this.light)
          this.explored[cellIndex(this.maze, x, y)] = 1;
    this.trail[cellIndex(this.maze, cx, cy)] = 1;
  }

  /** Would a circle at (x,y) hit a wall or the closed door? */
  collides(x, y) {
    for (const s of this.segments) {
      if (Math.abs(s.x1 - x) > 1.4 && Math.abs(s.x2 - x) > 1.4) continue;
      if (Math.abs(s.y1 - y) > 1.4 && Math.abs(s.y2 - y) > 1.4) continue;
      if (distToSegment(x, y, s) < PLAYER_RADIUS) return true;
    }
    const d = this.maze.door;
    if (d && !this.doorOpen) {
      const seg = d.ax === d.bx
        ? { x1: d.ax, y1: Math.max(d.ay, d.by), x2: d.ax + 1, y2: Math.max(d.ay, d.by) }
        : { x1: Math.max(d.ax, d.bx), y1: d.ay, x2: Math.max(d.ax, d.bx), y2: d.ay + 1 };
      if (distToSegment(x, y, seg) < PLAYER_RADIUS + 0.02) return true;
    }
    return false;
  }

  /** Mouse control: pathfind to a clicked cell and walk there. */
  clickTo(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= this.maze.cols || cy >= this.maze.rows) return false;
    const path = findPath(this.maze, Math.floor(this.player.x), Math.floor(this.player.y), cx, cy, this.doorOpen);
    if (!path) { this.say('No open route there — the locked door blocks it.'); return false; }
    this.clickPath = path.slice(1);
    return true;
  }

  /** Compass pulse: briefly draw the route to the current objective. */
  useHint() {
    if (this.hintCharges <= 0) { this.say('No compass pulses left this level.'); return false; }
    const goal = this.hasKey || this.doorOpen ? this.maze.exit : this.maze.key;
    this.hintPath = findPath(this.maze, Math.floor(this.player.x), Math.floor(this.player.y), goal.x, goal.y, this.doorOpen);
    this.hintUntil = this.elapsed + 4;
    this.hintCharges--;
    this.say(this.hasKey || this.doorOpen ? 'Compass pulse: route to the exit.' : 'Compass pulse: route to the brass key.');
    return true;
  }

  say(text) { this.message = text; this.messageUntil = this.elapsed + 4; }

  burst(x, y, colour, n = 14) {
    for (let i = 0; i < n; i++) {
      const a = this.rng.range(0, Math.PI * 2), v = this.rng.range(0.6, 2.4);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: this.rng.range(0.35, 0.8), colour });
    }
  }

  moveWraiths(dt) {
    for (const w of this.wraiths) {
      const dx = w.tx + 0.5 - w.x, dy = w.ty + 0.5 - w.y;
      const d = Math.hypot(dx, dy), step = this.spec.wraithSpeed * dt;
      if (d <= step) {
        w.x = w.tx + 0.5; w.y = w.ty + 0.5;
        const options = neighbours(this.maze, w.tx, w.ty, this.doorOpen)
          .filter(n => !(n.x === w.px && n.y === w.py));
        const next = options.length ? this.rng.pick(options) : { x: w.px, y: w.py };
        w.px = w.tx; w.py = w.ty; w.tx = next.x; w.ty = next.y;
      } else { w.x += dx / d * step; w.y += dy / d * step; }
    }
  }

  /** Advance the game. input = {dx, dy, sprint}. Returns EVENT bitmask. */
  step(dt, input = {}) {
    let events = 0;
    this.elapsed += dt;
    this.timeLeft -= dt;
    this.light = Math.max(3.1, this.light - dt * 0.008);
    if (this.timeLeft <= 0) { this.timeLeft = 0; return EVENT.LOSE; }

    let dx = input.dx || 0, dy = input.dy || 0;
    if (dx || dy) this.clickPath = [];
    else if (this.clickPath.length) {
      const target = this.clickPath[0];
      const tx = target.x + 0.5 - this.player.x, ty = target.y + 0.5 - this.player.y;
      if (Math.hypot(tx, ty) < 0.08) this.clickPath.shift();
      else { dx = tx; dy = ty; }
    }
    const len = Math.hypot(dx, dy);
    this.player.moving = len > 0;
    if (len > 0) {
      dx /= len; dy /= len;
      const sprinting = input.sprint && this.stamina > 0.02;
      this.stamina = Math.max(0, Math.min(1, this.stamina + (sprinting ? -dt * 0.45 : dt * 0.3)));
      let speed = sprinting ? SPRINT_SPEED : PLAYER_SPEED;
      if (this.elapsed < this.slowUntil) speed *= 0.45;
      const nx = this.player.x + dx * speed * dt;
      const ny = this.player.y + dy * speed * dt;
      if (!this.collides(nx, this.player.y)) this.player.x = nx; else events |= EVENT.BUMP;
      if (!this.collides(this.player.x, ny)) this.player.y = ny; else events |= EVENT.BUMP;
      if (dx) this.player.facing = dx > 0 ? 1 : -1;
      this.player.vx = dx * speed; this.player.vy = dy * speed;
    } else {
      this.stamina = Math.min(1, this.stamina + dt * 0.3);
      this.player.vx = 0; this.player.vy = 0;
    }

    const cx = Math.floor(this.player.x), cy = Math.floor(this.player.y);
    if (cx !== this.cell.x || cy !== this.cell.y) {
      this.cell = { x: cx, y: cy };
      this.steps++; this.totalSteps++;
      this.markExplored();
    } else this.markExplored();

    const near = (c) => Math.hypot(c.x + 0.5 - this.player.x, c.y + 0.5 - this.player.y) < 0.55;
    for (const gem of this.maze.gems) if (!gem.taken && near(gem)) {
      gem.taken = true; this.gems++; this.totalGems++;
      this.score += 100; this.timeLeft += 4;
      this.say('Gem +100, +4 seconds. Dead ends pay.');
      this.burst(gem.x + 0.5, gem.y + 0.5, '#5eead4');
      events |= EVENT.GEM;
    }
    for (const oil of this.maze.oils) if (!oil.taken && near(oil)) {
      oil.taken = true; this.light = Math.min(6.2, this.light + 1.4); this.timeLeft += 8;
      this.say('Lantern oil: brighter light, +8 seconds.');
      this.burst(oil.x + 0.5, oil.y + 0.5, '#fbbf24');
      events |= EVENT.OIL;
    }
    for (const snare of this.maze.snares) if (!snare.sprung && near(snare)) {
      snare.sprung = true; this.slowUntil = this.elapsed + 2.2; this.timeLeft -= 3;
      this.say('Snare! Slowed, -3 seconds.');
      this.burst(snare.x + 0.5, snare.y + 0.5, '#f87171', 10);
      events |= EVENT.SNARE;
    }
    if (!this.maze.key.taken && near(this.maze.key)) {
      this.maze.key.taken = true; this.hasKey = true; this.score += 150;
      this.say('Brass key found. The locked door will open.');
      this.burst(this.maze.key.x + 0.5, this.maze.key.y + 0.5, '#ffd166', 20);
      events |= EVENT.KEY;
    }
    const d = this.maze.door;
    if (d && !this.doorOpen && this.hasKey) {
      const doorMid = { x: (d.ax + d.bx) / 2 + 0.5, y: (d.ay + d.by) / 2 + 0.5 };
      if (Math.hypot(doorMid.x - this.player.x, doorMid.y - this.player.y) < 1.05) {
        this.doorOpen = true; d.open = true; this.hasKey = false; this.score += 100;
        this.say('The brass door grinds open.');
        this.burst(doorMid.x, doorMid.y, '#ffd166', 24);
        events |= EVENT.DOOR;
      }
    }

    this.moveWraiths(dt);
    if (this.elapsed >= this.invulnerableUntil) {
      for (const w of this.wraiths) {
        if (Math.hypot(w.x - this.player.x, w.y - this.player.y) < 0.5) {
          this.hits++; this.timeLeft -= 6; this.invulnerableUntil = this.elapsed + 2;
          this.say('A wraith brushes you: -6 seconds!');
          this.burst(this.player.x, this.player.y, '#e879f9', 18);
          events |= EVENT.HIT;
          break;
        }
      }
    }

    for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    this.particles = this.particles.filter(p => p.life > 0);

    if (cx === this.maze.exit.x && cy === this.maze.exit.y && this.doorOpen) {
      const bonus = Math.round(this.timeLeft) * 10 + Math.max(0, 500 - this.steps * 2);
      this.score += 500 + bonus;
      this.lastBonus = bonus;
      events |= EVENT.WIN;
    }
    return events;
  }
}
