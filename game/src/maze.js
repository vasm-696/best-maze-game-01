// Procedural maze generation (recursive backtracker + braided loops),
// BFS pathfinding, and placement of the exit, key, door, gems and snares.
// Every placement is BFS-checked: the key is reachable before the door,
// and the exit is reachable once the door is open.
import { makeRandom } from './random.js';

export const NORTH = 1, EAST = 2, SOUTH = 4, WEST = 8;
export const DIRS = [
  { dx: 0, dy: -1, bit: NORTH, opposite: SOUTH, name: 'north' },
  { dx: 1, dy: 0, bit: EAST, opposite: WEST, name: 'east' },
  { dx: 0, dy: 1, bit: SOUTH, opposite: NORTH, name: 'south' },
  { dx: -1, dy: 0, bit: WEST, opposite: EAST, name: 'west' },
];

export const cellIndex = (maze, x, y) => y * maze.cols + x;
export const inBounds = (maze, x, y) => x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;

function carve(maze, x, y, dir) {
  maze.walls[cellIndex(maze, x, y)] &= ~dir.bit;
  maze.walls[cellIndex(maze, x + dir.dx, y + dir.dy)] &= ~dir.opposite;
}

/** True when moving from (x,y) along dir is blocked by a wall or the closed door. */
export function isBlocked(maze, x, y, dir, doorOpen) {
  if (maze.walls[cellIndex(maze, x, y)] & dir.bit) return true;
  const d = maze.door;
  if (d && !doorOpen) {
    const nx = x + dir.dx, ny = y + dir.dy;
    if ((x === d.ax && y === d.ay && nx === d.bx && ny === d.by) ||
        (x === d.bx && y === d.by && nx === d.ax && ny === d.ay)) return true;
  }
  return false;
}

/** Open neighbours of a cell, honouring the door unless doorOpen. */
export function neighbours(maze, x, y, doorOpen = false) {
  const out = [];
  for (const dir of DIRS) {
    const nx = x + dir.dx, ny = y + dir.dy;
    if (inBounds(maze, nx, ny) && !isBlocked(maze, x, y, dir, doorOpen)) out.push({ x: nx, y: ny, dir });
  }
  return out;
}

/** BFS distances (and parents) from a cell; -1 means unreachable. */
export function bfs(maze, sx, sy, doorOpen = false) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const parent = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [cellIndex(maze, sx, sy)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head], cx = cur % maze.cols, cy = Math.floor(cur / maze.cols);
    for (const n of neighbours(maze, cx, cy, doorOpen)) {
      const ni = cellIndex(maze, n.x, n.y);
      if (dist[ni] === -1) { dist[ni] = dist[cur] + 1; parent[ni] = cur; queue.push(ni); }
    }
  }
  return { dist, parent };
}

/** Shortest cell path from start to goal (inclusive), or null. */
export function findPath(maze, sx, sy, gx, gy, doorOpen = false) {
  const { dist, parent } = bfs(maze, sx, sy, doorOpen);
  const goal = cellIndex(maze, gx, gy);
  if (dist[goal] === -1) return null;
  const path = [];
  for (let cur = goal; cur !== -1; cur = parent[cur]) {
    path.push({ x: cur % maze.cols, y: Math.floor(cur / maze.cols) });
  }
  return path.reverse();
}

function deadEnds(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    if (neighbours(maze, x, y, true).length === 1) out.push({ x, y });
  }
  return out;
}

/**
 * Generate one level. Start is top-left; the exit is the farthest cell by
 * BFS. A locked door sits on the solution path about 55% along, and the
 * brass key hides in a dead end reachable without opening it — so the
 * direct route is never the whole story.
 */
export function generateMaze(spec, seed) {
  const rng = makeRandom(seed * 2654435761 + spec.level * 40503);
  const maze = {
    cols: spec.cols, rows: spec.rows,
    walls: new Uint8Array(spec.cols * spec.rows).fill(15),
    door: null, start: { x: 0, y: 0 }, exit: null, key: null,
    gems: [], snares: [], oils: [], solution: [], seed,
  };
  // Recursive backtracker (iterative).
  const seen = new Uint8Array(spec.cols * spec.rows);
  const stack = [{ x: 0, y: 0 }];
  seen[0] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter(d => {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      return inBounds(maze, nx, ny) && !seen[cellIndex(maze, nx, ny)];
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = rng.pick(options);
    carve(maze, cur.x, cur.y, dir);
    const next = { x: cur.x + dir.dx, y: cur.y + dir.dy };
    seen[cellIndex(maze, next.x, next.y)] = 1;
    stack.push(next);
  }
  // Braid: knock through some walls so wrong turns can loop back.
  const knock = Math.floor(spec.cols * spec.rows * spec.braid);
  for (let i = 0; i < knock; i++) {
    const x = rng.int(spec.cols), y = rng.int(spec.rows), dir = rng.pick(DIRS);
    const nx = x + dir.dx, ny = y + dir.dy;
    if (inBounds(maze, nx, ny)) carve(maze, x, y, dir);
  }
  // Exit = farthest reachable cell from the start.
  const fromStart = bfs(maze, 0, 0, true);
  let best = 0;
  for (let i = 0; i < fromStart.dist.length; i++) if (fromStart.dist[i] > fromStart.dist[best]) best = i;
  maze.exit = { x: best % spec.cols, y: Math.floor(best / spec.cols) };
  maze.solution = findPath(maze, 0, 0, maze.exit.x, maze.exit.y, true);

  // Locked door on the solution, key in a reachable dead end before it.
  // The door edge must be a bridge — braided loops must not bypass it —
  // so scan solution edges outward from 55% for one whose closure
  // genuinely cuts the exit off.
  let a = maze.solution[1], b = maze.solution[2];
  const mid = Math.floor(maze.solution.length * 0.55);
  outer: for (let spread = 0; spread < maze.solution.length; spread++) {
    for (const at of [mid + spread, mid - spread]) {
      if (at < 2 || at >= maze.solution.length - 1) continue;
      const p = maze.solution[at - 1], q = maze.solution[at];
      maze.door = { ax: p.x, ay: p.y, bx: q.x, by: q.y, open: false };
      if (!findPath(maze, 0, 0, maze.exit.x, maze.exit.y, false)) { a = p; b = q; break outer; }
    }
  }
  maze.door = { ax: a.x, ay: a.y, bx: b.x, by: b.y, open: false };
  // If braiding left no bridge, seal bypass loops: wall off a non-solution
  // edge on each route that sneaks past the closed door, until none does.
  const solutionEdges = new Set();
  for (let i = 1; i < maze.solution.length; i++) {
    const p = maze.solution[i - 1], q = maze.solution[i];
    solutionEdges.add(`${p.x},${p.y}-${q.x},${q.y}`).add(`${q.x},${q.y}-${p.x},${p.y}`);
  }
  for (let guard = 0; guard < 60; guard++) {
    const bypass = findPath(maze, 0, 0, maze.exit.x, maze.exit.y, false);
    if (!bypass) break;
    let sealed = false;
    for (let i = 1; i < bypass.length; i++) {
      const p = bypass[i - 1], q = bypass[i];
      if (solutionEdges.has(`${p.x},${p.y}-${q.x},${q.y}`)) continue;
      const dir = DIRS.find(d => p.x + d.dx === q.x && p.y + d.dy === q.y);
      maze.walls[cellIndex(maze, p.x, p.y)] |= dir.bit;
      maze.walls[cellIndex(maze, q.x, q.y)] |= dir.opposite;
      sealed = true;
      break;
    }
    if (!sealed) break;
  }
  maze.solution = findPath(maze, 0, 0, maze.exit.x, maze.exit.y, true);
  const beforeDoor = bfs(maze, 0, 0, false);
  const ends = deadEnds(maze).filter(c =>
    beforeDoor.dist[cellIndex(maze, c.x, c.y)] > 4 && Math.hypot(c.x, c.y) > 3.5 &&
    !(c.x === maze.exit.x && c.y === maze.exit.y));
  // A real detour, not a marathon: prefer a dead end about a third of the
  // solution's length from the start.
  const wanted = maze.solution.length * 0.35;
  ends.sort((p, q) =>
    Math.abs(beforeDoor.dist[cellIndex(maze, p.x, p.y)] - wanted) -
    Math.abs(beforeDoor.dist[cellIndex(maze, q.x, q.y)] - wanted));
  maze.key = ends.length ? { ...ends[rng.int(Math.min(4, ends.length))], taken: false }
    : { x: a.x, y: a.y, taken: false };

  // Gems reward dead ends; snares punish careless shortcuts; oil feeds light.
  const taken = new Set([0, cellIndex(maze, maze.exit.x, maze.exit.y), cellIndex(maze, maze.key.x, maze.key.y)]);
  const shuffledEnds = rng.shuffle(deadEnds(maze).slice());
  for (const c of shuffledEnds) {
    if (maze.gems.length >= spec.gems) break;
    const i = cellIndex(maze, c.x, c.y);
    if (!taken.has(i)) { taken.add(i); maze.gems.push({ ...c, taken: false }); }
  }
  const onSolution = new Set(maze.solution.map(c => cellIndex(maze, c.x, c.y)));
  let guard = 0;
  while (maze.snares.length < spec.snares && guard++ < 400) {
    const x = rng.int(spec.cols), y = rng.int(spec.rows), i = cellIndex(maze, x, y);
    if (!taken.has(i) && !onSolution.has(i) && fromStart.dist[i] > 6) {
      taken.add(i); maze.snares.push({ x, y, sprung: false });
    }
  }
  guard = 0;
  while (maze.oils.length < 2 && guard++ < 400) {
    const x = rng.int(spec.cols), y = rng.int(spec.rows), i = cellIndex(maze, x, y);
    if (!taken.has(i) && fromStart.dist[i] > 8) { taken.add(i); maze.oils.push({ x, y, taken: false }); }
  }
  return maze;
}

/** Wall segments in cell coordinates, for collision and drawing. */
export function wallSegments(maze) {
  const segs = [];
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    const w = maze.walls[cellIndex(maze, x, y)];
    if (w & NORTH) segs.push({ x1: x, y1: y, x2: x + 1, y2: y });
    if (w & WEST) segs.push({ x1: x, y1: y, x2: x, y2: y + 1 });
    if (y === maze.rows - 1 && (w & SOUTH)) segs.push({ x1: x, y1: y + 1, x2: x + 1, y2: y + 1 });
    if (x === maze.cols - 1 && (w & EAST)) segs.push({ x1: x + 1, y1: y, x2: x + 1, y2: y + 1 });
  }
  return segs;
}
