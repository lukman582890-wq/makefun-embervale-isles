// Embervale Isles world data: one big hand-placed map, generated decoration.
// The island is 3800x2800 world units. Five biomes share it with no loading
// screens between them: pine forest (north-west), Ember village (south-west),
// Mirror Lake (centre-east), the Sunspill desert (south-east), the Frostcap
// peaks (north-east) and a warm beach along the southern shore.

export const WORLD_W = 3800;
export const WORLD_H = 2800;

export const LAKE = { x: 2480, y: 1240, rx: 640, ry: 430 };
export const VILLAGE = { x: 680, y: 1980 };

export function mulberry(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function inLake(x, y, pad = 0) {
  const dx = (x - LAKE.x) / (LAKE.rx + pad);
  const dy = (y - LAKE.y) / (LAKE.ry + pad);
  return dx * dx + dy * dy < 1;
}

export function biomeAt(x, y) {
  if (inLake(x, y)) return 'lake';
  if (y > 2440) return 'beach';
  if (x > 2780 && y < 900) return 'snow';
  if (x > 2620 && y > 1820) return 'desert';
  if (x < 1580 && y < 1300) return 'forest';
  return 'meadow';
}

export const BIOME_COLORS = {
  meadow: ['#7cb85a', '#74b052', '#84c062'],
  forest: ['#4e8a4a', '#478243', '#559452'],
  lake: ['#3d9bc4', '#3593bc', '#45a3cc'],
  beach: ['#ecd28f', '#e6ca82', '#f2d99c'],
  desert: ['#e8bd72', '#e2b368', '#eec67e'],
  snow: ['#eef3f6', '#e4edf2', '#f6fafc'],
};

// Dirt paths linking the places a traveller actually walks between.
export const PATHS = [
  [[680, 1980], [900, 1700], [1250, 1500], [1750, 1420], [1920, 1380]],
  [[680, 1980], [760, 1560], [720, 1120], [700, 700]],
  [[1920, 1380], [2350, 1850], [2900, 2050], [3300, 2150]],
  [[1920, 1150], [2500, 760], [3150, 520], [3380, 430]],
  [[680, 1980], [1100, 2280], [1700, 2520], [2250, 2580]],
  [[3300, 2150], [3050, 1500], [3150, 900], [3380, 430]],
];

export const HOUSES = [
  { x: 520, y: 1860, w: 150, h: 110, roof: '#b5542f', wall: '#f3e2c2' },
  { x: 840, y: 1840, w: 130, h: 100, roof: '#8a5aa8', wall: '#f7ecd4' },
  { x: 470, y: 2080, w: 120, h: 96, roof: '#3f7d8c', wall: '#efe0c4' },
  { x: 900, y: 2100, w: 160, h: 112, roof: '#c96f35', wall: '#f3e2c2' },
  { x: 690, y: 1720, w: 110, h: 88, roof: '#a03d4e', wall: '#f7ecd4' },
  { x: 1880, y: 1560, w: 120, h: 92, roof: '#3f7d8c', wall: '#efe0c4' },
  { x: 3220, y: 1980, w: 126, h: 96, roof: '#c96f35', wall: '#f7e8cc' },
];

export const BEACONS = [
  { id: 'frost', name: 'Frostcap Beacon', x: 3380, y: 400 },
  { id: 'sun', name: 'Sunspill Beacon', x: 3340, y: 2200 },
  { id: 'tide', name: 'Tidewatch Beacon', x: 2280, y: 2560 },
];

export const NPC_DEFS = [
  { id: 'mira', name: 'Elder Mira', role: 'Village elder', x: 680, y: 1960, color: '#a03d4e', hair: '#e8e4da', wander: 70 },
  { id: 'sella', name: 'Sella', role: 'Herbalist', x: 720, y: 680, color: '#3f8c5a', hair: '#5a3a22', wander: 90 },
  { id: 'bram', name: 'Bram', role: 'Lake fisher', x: 1930, y: 1400, color: '#3f6d9e', hair: '#2e2a26', wander: 60 },
  { id: 'toro', name: 'Toro', role: 'Desert smith', x: 3240, y: 2090, color: '#c96f35', hair: '#1f1a16', wander: 70 },
  { id: 'yuki', name: 'Yuki', role: 'Peak keeper', x: 3260, y: 560, color: '#7d9ec4', hair: '#f2f2f2', wander: 80 },
  { id: 'pip', name: 'Pip', role: 'Village kid', x: 790, y: 2020, color: '#e0a83c', hair: '#7a4a22', wander: 150 },
];

export const PETAL_SPOTS = [
  [420, 420], [980, 380], [1240, 640], [560, 940], [1080, 1020], [300, 760],
  [1360, 300], [860, 1180],
];

export const SHARD_SPOTS = [
  [300, 300], [1500, 420], [2100, 500], [2900, 300], [3560, 760], [3600, 1500],
  [3560, 2380], [2900, 2560], [1500, 2620], [420, 2560], [240, 1500], [240, 900],
  [1700, 900], [2480, 1240], [2480, 900], [2100, 1760], [1200, 1760], [1200, 1300],
  [3100, 1200], [3100, 1760], [680, 1450], [3400, 400], [2280, 2400], [980, 2280],
];

function nearPath(x, y) {
  for (const path of PATHS) {
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, ay] = path[i];
      const [bx, by] = path[i + 1];
      const dx = bx - ax, dy = by - ay;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((x - ax) * dx + (y - ay) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = ax + dx * t, py = ay + dy * t;
      if ((x - px) ** 2 + (y - py) ** 2 < 70 ** 2) return true;
    }
  }
  return false;
}

// Deterministic decoration + solid obstacles, same island every visit.
export function buildDecor() {
  const rand = mulberry(20261224);
  const decor = [];
  const solids = [];
  const clearOf = (x, y, r) => {
    if (inLake(x, y, 30)) return false;
    if (nearPath(x, y)) return false;
    if (Math.hypot(x - VILLAGE.x, y - VILLAGE.y) < 300) return false;
    for (const h of HOUSES) if (Math.abs(x - h.x) < h.w / 2 + r && Math.abs(y - h.y) < h.h / 2 + r) return false;
    for (const b of BEACONS) if (Math.hypot(x - b.x, y - b.y) < 110) return false;
    for (const n of NPC_DEFS) if (Math.hypot(x - n.x, y - n.y) < 90) return false;
    return true;
  };
  let guard = 0;
  while (decor.length < 900 && guard++ < 20000) {
    const x = 60 + rand() * (WORLD_W - 120);
    const y = 60 + rand() * (WORLD_H - 120);
    const biome = biomeAt(x, y);
    if (biome === 'lake') continue;
    const roll = rand();
    let kind = 'grass';
    if (biome === 'forest') kind = roll < 0.72 ? 'pine' : roll < 0.85 ? 'bush' : 'flower';
    else if (biome === 'meadow') kind = roll < 0.3 ? 'oak' : roll < 0.55 ? 'flower' : roll < 0.75 ? 'bush' : 'grass';
    else if (biome === 'desert') kind = roll < 0.42 ? 'cactus' : roll < 0.7 ? 'rock' : 'grass';
    else if (biome === 'snow') kind = roll < 0.5 ? 'snowpine' : roll < 0.8 ? 'rock' : 'grass';
    else if (biome === 'beach') kind = roll < 0.4 ? 'palm' : roll < 0.65 ? 'shell' : 'grass';
    const big = ['pine', 'oak', 'snowpine', 'palm', 'cactus', 'rock'].includes(kind);
    if (big && !clearOf(x, y, 46)) continue;
    const item = { kind, x, y, s: 0.75 + rand() * 0.6, seed: rand() * 1000, hue: rand() };
    decor.push(item);
    if (big) solids.push({ x, y: y + 6, r: kind === 'rock' ? 26 : 15 });
  }
  for (const h of HOUSES) solids.push({ x: h.x, y: h.y + 14, r: Math.max(h.w, h.h) * 0.42, house: true });
  for (const b of BEACONS) solids.push({ x: b.x, y: b.y, r: 34 });
  decor.sort((a, b) => a.y - b.y);
  return { decor, solids };
}
