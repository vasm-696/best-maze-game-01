// Lantern Deep: layout, level scaling and the four depth themes.
export const VIEW = { width: 1280, height: 720 };
export const BOARD = { x: 24, y: 86, width: 884, height: 610 };
export const PANEL = { x: 932, y: 86, width: 324, height: 610 };
export const PLAYER_RADIUS = 0.27;
export const PLAYER_SPEED = 4.6; // cells per second
export const SPRINT_SPEED = 6.8;

export const THEMES = [
  { name: 'Sunken Teal', floorA: '#123b3a', floorB: '#0e3233', wall: '#2e7d78', wallTop: '#57c7b4', wallDark: '#173f3d', accent: '#ffd166', glow: '#7bf1d3' },
  { name: 'Ember Vault', floorA: '#3a2118', floorB: '#311b13', wall: '#8a4b2a', wallTop: '#e08a4c', wallDark: '#472414', accent: '#ffe08a', glow: '#ffb26b' },
  { name: 'Violet Deep', floorA: '#2a2145', floorB: '#221a3a', wall: '#5b4a9e', wallTop: '#9a86e8', wallDark: '#2e2454', accent: '#ffd166', glow: '#c4b5fd' },
  { name: 'Moss Reliquary', floorA: '#23391f', floorB: '#1c3019', wall: '#4d7c3a', wallTop: '#8fce62', wallDark: '#27401e', accent: '#ffe08a', glow: '#bef264' },
];

/** Maze dimensions and hazards for a 1-based level: wider, darker, faster wraiths. */
export function levelSpec(level) {
  return {
    level,
    cols: Math.min(35, 15 + level * 2),
    rows: Math.min(25, 11 + level * 2),
    wraiths: Math.min(5, Math.floor(level / 2) + (level > 1 ? 1 : 0)),
    wraithSpeed: 1.15 + level * 0.16,
    gems: 4 + level,
    snares: Math.min(10, 2 + level),
    braid: Math.min(0.16, 0.05 + level * 0.012), // fraction of walls removed for loops
    secondsPerStep: Math.max(0.62, 0.98 - level * 0.035),
    theme: THEMES[(level - 1) % THEMES.length],
  };
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
