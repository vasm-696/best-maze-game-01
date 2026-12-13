[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/vasm-696/best-maze-game-01/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/vasm-696/best-maze-game-01/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

# Lantern Deep

A maze game for the make.fun "best maze game" bounty. You carry a lantern
into a procedurally generated maze: find the brass key hidden in a dead
end, unlock the brass door that seals the true route, and reach the
glowing exit portal before the clock dies. The map on the right fills in
as you explore — unexplored corridors stay dark, your trail stays lit.

## How it plays

- **Timed and counted:** every run shows time left, elapsed time, steps,
  score, gems and explored %. The clock is sized from the real
  key-then-exit route length, so it is fair but never free.
- **Wrong turns cost:** gems in dead ends buy +4 seconds, lantern oil
  buys +8 and widens your light, snares slow you and steal 3 seconds,
  and patrolling wraiths brush 6 seconds off the clock.
- **Tools change the route:** a compass pulse (H, 3 per level) briefly
  draws the true route to your current objective; clicking a corridor
  pathfinds and walks there; sprinting (Shift) drains stamina.
- **Deeper every level:** mazes grow from 17×13 upward, themes rotate
  (Sunken Teal, Ember Vault, Violet Deep, Moss Reliquary), wraiths get
  faster and more numerous, and the clock per step tightens.
- **Guaranteed solvable:** the locked door sits on a bridge edge of the
  solution path (braided loops cannot bypass it), and the key is placed
  in a dead end reachable before the door — both BFS-checked at
  generation time.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | Move |
| Shift | Sprint (stamina) |
| Mouse click | Pathfind and walk to that corridor |
| H | Compass pulse (route to key / door / exit) |
| P / Esc | Pause |
| R | Restart level |
| M | Mute |
| Enter | Start / next level / retry |

## Run it

Static files, no build step, no network requests:

```sh
node serve.ts          # then open http://localhost:8080
# or any static server over game/, e.g. python3 -m http.server --directory game
```

`?seed=N` replays a seed; `?shot=play|start|deep|cleared&seed=N` stages
the screenshot scenes by playing the real rules with an autopilot.

Hand-in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies
`game/` and `screenshots/` to the output and writes `dossier.json`.

## Layout

- `game/src/maze.js` — generation, BFS, key/door/gem placement
- `game/src/world.js` — rules: movement, collision, timer, wraiths, score
- `game/src/render.js` — lantern-lit maze, filling map, HUD, overlays
- `game/src/input.js`, `audio.js` — keyboard/mouse/touch, synthesized SFX
- `game/src/shots.js` — deterministic screenshot scenes
- `main.ts`, `vendor/makefun-game.ts` — make.fun hand-in (kit files)

MIT licensed. Original art, names and sounds; no external assets.
