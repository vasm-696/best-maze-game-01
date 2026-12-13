// Screenshot scenes (?shot=play|start|deep|cleared&seed=N). Each plays the
// real rules forward with a simple autopilot — gem detour, brass key, door,
// exit — so every frame is a genuine moment of the game, seed-stable.
import { findPath } from './maze.js';
import { EVENT } from './world.js';
import { SCREEN } from './render.js';

const DT = 1 / 30;

/** Walk the world toward a cell using its own click-to-pathfind. */
function walkTo(world, cell, maxSeconds, stopWhen = () => false) {
  world.clickTo(cell.x, cell.y);
  for (let t = 0; t < maxSeconds; t += DT) {
    const events = world.step(DT, {});
    if (events & (EVENT.WIN | EVENT.LOSE)) return events;
    if (stopWhen(world)) return events;
    if (!world.clickPath.length) {
      const cx = Math.floor(world.player.x), cy = Math.floor(world.player.y);
      if (cx === cell.x && cy === cell.y) return events;
      if (!world.clickTo(cell.x, cell.y)) return events;
    }
  }
  return 0;
}

function nearestGem(world) {
  let best = null, bestLen = Infinity;
  for (const gem of world.maze.gems) {
    const path = findPath(world.maze, 0, 0, gem.x, gem.y, false);
    if (path && path.length < bestLen) { best = gem; bestLen = path.length; }
  }
  return best;
}

/** Play the honest route: a gem, the key, the door, then toward the exit. */
function playRoute(world, stopWhen) {
  const gem = nearestGem(world);
  if (gem) walkTo(world, gem, 30, stopWhen);
  if (stopWhen(world)) return;
  walkTo(world, world.maze.key, 60, stopWhen);
  if (stopWhen(world)) return;
  walkTo(world, { x: world.maze.door.ax, y: world.maze.door.ay }, 60, stopWhen);
  if (stopWhen(world)) return;
  walkTo(world, world.maze.exit, 90, stopWhen);
}

export function stageShot(name, world) {
  if (name === 'start') {
    for (let i = 0; i < 90; i++) world.step(DT, { dx: 1, dy: 0 });
    world.timeLeft = world.timeBudget;
    world.elapsed = 0;
    return SCREEN.TITLE;
  }
  if (name === 'deep') {
    world.startLevel(3);
    playRoute(world, (w) => w.hasKey || w.doorOpen || w.elapsed > 42);
    if (!world.hasKey && !world.doorOpen) walkTo(world, world.maze.key, 30);
    world.useHint();
    return SCREEN.PLAY;
  }
  if (name === 'cleared') {
    playRoute(world, () => false);
    return SCREEN.CLEARED;
  }
  // play (the cover): mid-run, key in hand or door just opened, map filling.
  playRoute(world, (w) => w.doorOpen && w.steps > w.routeLength * 0.82);
  if (!world.doorOpen) playRoute(world, (w) => w.doorOpen);
  world.useHint();
  return SCREEN.PLAY;
}
