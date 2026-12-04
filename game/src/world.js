// Veilchart world data: the sector, its ten systems, relics, belts and hazards.
// Everything is fixed by hand (no procedural generation at load), so every run
// of the game starts from the same sector. A tiny seeded RNG only decorates
// the starfield, nebulae and asteroids, and always with the same seed.

export const WORLD_W = 4200;
export const WORLD_H = 2800;

// mulberry32 — small deterministic PRNG used only for decoration.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The ten systems of the Kestrel's sector. `relic` names the relic hidden
// there (null = no relic). `fuel` says what landing there does for the tank.
export const SYSTEMS = [
  { id: 'solace',  name: 'Solace',          x: 600,  y: 500,  r: 46, color: '#ffd27a', type: 'Homeworld',       fuel: 'free',   note: 'Home port. Tanks filled free, hull patched.', relic: null },
  { id: 'tiller',  name: 'Tiller',          x: 1500, y: 420,  r: 34, color: '#8fd694', type: 'Agri-world',      fuel: 'none',   note: 'Terraced farms under a green sun.', relic: null },
  { id: 'brine',   name: 'Brine',           x: 2400, y: 600,  r: 38, color: '#6fc3ff', type: 'Ocean world',     fuel: 'none',   note: 'One ocean, no land, endless rain.', relic: null },
  { id: 'gull',    name: 'Waystation Gull', x: 3100, y: 900,  r: 26, color: '#e8e8f2', type: 'Waystation',      fuel: 'ore10',  note: 'Fuel for 10 ore. The keeper takes ore, not promises.', relic: null },
  { id: 'ember',   name: 'Emberdeep',       x: 3600, y: 1500, r: 40, color: '#ff7a3c', type: 'Magma world',     fuel: 'none',   note: 'Rivers of magma. Something old glows below.', relic: 'Magma Heart' },
  { id: 'vitreum', name: 'Vitreum',         x: 3300, y: 2200, r: 36, color: '#b78cff', type: 'Crystal world',   fuel: 'none',   note: 'A planet of glass that remembers light.', relic: 'The First Lens' },
  { id: 'choir',   name: 'Hollow Choir',    x: 2300, y: 2400, r: 42, color: '#7fe7d4', type: 'Ruined choir',    fuel: 'none',   note: 'Hollow spires hum a hymn with no singers.', relic: 'Choir Key' },
  { id: 'maw',     name: 'Pale Maw',        x: 1400, y: 2300, r: 64, color: '#f2e3c2', type: 'Gas giant',       fuel: 'scoop',  note: 'Scoop hydrogen from the pale clouds. Free.', relic: null },
  { id: 'shroud',  name: 'The Shroud',      x: 700,  y: 1600, r: 44, color: '#c98cff', type: 'Veiled nebula',   fuel: 'none',   note: 'The charts end here. The Veil Chart waits inside.', relic: 'Veil Chart' },
  { id: 'light',   name: 'Last Light',      x: 1100, y: 1000, r: 30, color: '#fff3b0', type: 'Beacon world',    fuel: 'none',   note: 'A lighthouse at the edge of the dark.', relic: 'Dawn Ember' },
];

export const RELICS = ['Magma Heart', 'The First Lens', 'Choir Key', 'Veil Chart', 'Dawn Ember'];

// Two asteroid belts. Ore nodes hide inside them; asteroids drift inside them.
export const BELTS = [
  { cx: 2050, cy: 1450, rx: 720, ry: 260, tilt: 0.35 },
  { cx: 2950, cy: 1850, rx: 520, ry: 190, tilt: -0.3 },
];

// Solar flare cycle (seconds of expedition time): warning, then the flare.
export const FLARE_PERIOD = 55;
export const FLARE_WARN = 6;   // seconds of warning before the flare
export const FLARE_LEN = 8;    // seconds the flare burns

export function flarePhase(t) {
  const c = t % FLARE_PERIOD;
  if (c >= FLARE_PERIOD - FLARE_WARN) return 'warn';
  if (c < FLARE_LEN) return 'flare';
  return 'calm';
}

// Decorative field, seeded so it never changes between runs.
export function buildDecor() {
  const rng = mulberry32(20261204);
  const stars = [];
  for (let i = 0; i < 520; i++) {
    stars.push({
      x: rng() * WORLD_W, y: rng() * WORLD_H,
      r: 0.6 + rng() * 1.7, tw: rng() * Math.PI * 2,
      c: rng() < 0.12 ? '#ffd9a0' : rng() < 0.24 ? '#a8c8ff' : '#ffffff',
    });
  }
  const nebulae = [];
  const nebCols = ['rgba(120,80,200,0.10)', 'rgba(40,120,180,0.10)', 'rgba(200,90,120,0.08)', 'rgba(60,160,140,0.08)'];
  for (let i = 0; i < 9; i++) {
    nebulae.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, r: 260 + rng() * 420, c: nebCols[i % nebCols.length] });
  }
  const asteroids = [];
  for (const b of BELTS) {
    for (let i = 0; i < 34; i++) {
      const a = rng() * Math.PI * 2;
      const d = 0.55 + rng() * 0.45;
      const x = b.cx + Math.cos(a) * b.rx * d;
      const y = b.cy + Math.sin(a) * b.ry * d;
      const pts = [];
      const n = 7 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) pts.push(10 + rng() * 14);
      asteroids.push({ x, y, r: 16, pts, rot: rng() * Math.PI * 2, spin: (rng() - 0.5) * 0.25, vx: (rng() - 0.5) * 6, vy: (rng() - 0.5) * 6 });
    }
  }
  const ore = [];
  for (const b of BELTS) {
    for (let i = 0; i < 7; i++) {
      const a = rng() * Math.PI * 2;
      const d = 0.6 + rng() * 0.4;
      ore.push({ x: b.cx + Math.cos(a) * b.rx * d, y: b.cy + Math.sin(a) * b.ry * d, taken: false });
    }
  }
  return { stars, nebulae, asteroids, ore };
}
