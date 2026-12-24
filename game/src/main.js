// Embervale Isles — a tiny open-world adventure in one canvas.
// Explore a whole island freely: five biomes, a village, a lake you can swim,
// wandering villagers with something to say, slimes to fend off, star shards
// to hunt, and a five-step quest chain that ends with three lit beacons.
import {
  WORLD_W, WORLD_H, LAKE, VILLAGE, BIOME_COLORS, PATHS, HOUSES, BEACONS,
  NPC_DEFS, PETAL_SPOTS, SHARD_SPOTS, biomeAt, inLake, buildDecor, mulberry,
} from './world.js';
import { initAudio, toggleMute, sfx, updatePad } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const VIEW_W = canvas.width;
const VIEW_H = canvas.height;
const { decor, solids } = buildDecor();

const QUESTS = [
  { title: 'A Village in Shadow', text: 'Talk to Elder Mira in Ember village' },
  { title: 'Sunpetals', text: 'Gather 6 sunpetals in the pine forest' },
  { title: 'The Herbalist', text: 'Bring the sunpetals to Sella, deep in the forest' },
  { title: 'Three Beacons', text: 'Light the Frostcap, Sunspill and Tidewatch beacons' },
  { title: 'Dawn over Embervale', text: 'Return to Elder Mira' },
  { title: 'Embervale, Lit Again', text: 'The island is yours — keep exploring!' },
];

const DIALOGUE = {
  mira: [
    'The three beacons went dark last winter, traveller.',
    'Gather six sunpetals from the pine forest, take them to Sella,',
    'and she will brew the ember-oil that wakes their flames.',
  ],
  sella: ['Sunpetals! Perfect — still warm from the forest light.', 'Here: ember-oil. Touch each beacon and it will remember fire.'],
  bram: ['Mirror Lake is calm today. Swim it if you like —', 'there is a star shard glittering right in the middle.'],
  toro: ['Sunspill sand gets in everything, even my forge.', 'The beacon on the dune? Dark as a coal. Someone should fix that.'],
  yuki: ['Mind the slimes on the Frostcap path.', 'Swing with J or a click. They respect a firm argument.'],
  pip: ['I hid star shards all over the island!', 'Well... twenty-four of them. Bet you cannot find them all!'],
};

const state = {
  mode: 'title', // title | play | pause | win
  time: 0,
  dayT: 0.32, // 0 dawn .. 1 next dawn
  quest: 0,
  petals: 0,
  shards: 0,
  beaconsLit: new Set(),
  toast: '',
  toastT: 0,
  dialogue: null, // {name, lines, t}
  shake: 0,
  muted: false,
  won: false,
};

const player = {
  x: VILLAGE.x, y: VILLAGE.y + 120, vx: 0, vy: 0, r: 16,
  face: 1, walkPhase: 0, hp: 5, maxHp: 5, hurtT: 0, swingT: 0, moving: false,
};

const npcs = NPC_DEFS.map((d, i) => ({
  ...d, homeX: d.x, homeY: d.y, tx: d.x, ty: d.y, wait: i * 1.3, face: 1, phase: i * 2.1,
}));

const petals = PETAL_SPOTS.map(([x, y], i) => ({ x, y, taken: false, phase: i * 1.7 }));
const shards = SHARD_SPOTS.map(([x, y], i) => ({ x, y, taken: false, phase: i * 0.9 }));

const slimeRand = mulberry(777);
const slimes = Array.from({ length: 16 }, (_, i) => {
  let x = 0, y = 0, tries = 0;
  do {
    x = 300 + slimeRand() * (WORLD_W - 600);
    y = 300 + slimeRand() * (WORLD_H - 600);
    tries++;
  } while ((inLake(x, y, 60) || Math.hypot(x - VILLAGE.x, y - VILLAGE.y) < 520) && tries < 60);
  return { x, y, hp: 2, phase: i * 1.31, tx: x, ty: y, wait: slimeRand() * 3, hurtT: 0, alive: true };
});

const particles = [];
function burst(x, y, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.7 + Math.random() * 0.5, t: 0, color, r: 2 + Math.random() * 3.5 });
  }
}

const keys = new Set();
let moveTarget = null;
let mouse = { x: VIEW_W / 2, y: VIEW_H / 2 };

function toast(msg, dur = 3.4) { state.toast = msg; state.toastT = dur; }

function objective() {
  if (state.quest === 0) return { x: npcs[0].x, y: npcs[0].y, label: 'Elder Mira' };
  if (state.quest === 1) {
    const left = petals.filter((p) => !p.taken);
    left.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
    return left[0] ? { x: left[0].x, y: left[0].y, label: 'Sunpetal' } : null;
  }
  if (state.quest === 2) return { x: npcs[1].x, y: npcs[1].y, label: 'Sella' };
  if (state.quest === 3) {
    const left = BEACONS.filter((b) => !state.beaconsLit.has(b.id));
    left.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
    return left[0] ? { x: left[0].x, y: left[0].y, label: left[0].name } : null;
  }
  if (state.quest === 4) return { x: npcs[0].x, y: npcs[0].y, label: 'Elder Mira' };
  return null;
}

function nearestInteract() {
  for (const npc of npcs) {
    if (Math.hypot(npc.x - player.x, npc.y - player.y) < 78) return { kind: 'npc', npc };
  }
  if (state.quest === 3) {
    for (const b of BEACONS) {
      if (!state.beaconsLit.has(b.id) && Math.hypot(b.x - player.x, b.y - player.y) < 105) {
        return { kind: 'beacon', beacon: b };
      }
    }
  }
  return null;
}

function say(npc, lines) {
  state.dialogue = { name: `${npc.name} · ${npc.role}`, lines, t: 6.5 };
  sfx.talk();
}

function advanceQuest(n, msg) {
  state.quest = n;
  sfx.quest();
  toast(msg, 4.2);
  burst(player.x, player.y - 30, '#ffd95e', 26, 170);
}

function interact() {
  const hit = nearestInteract();
  if (!hit) return;
  if (hit.kind === 'beacon') {
    state.beaconsLit.add(hit.beacon.id);
    sfx.beacon();
    burst(hit.beacon.x, hit.beacon.y - 90, '#ffb03a', 60, 240);
    burst(hit.beacon.x, hit.beacon.y - 90, '#ffe9a8', 34, 160);
    if (state.beaconsLit.size >= 3) advanceQuest(4, 'All three beacons burn again! Return to Elder Mira.');
    else toast(`${hit.beacon.name} lit! (${state.beaconsLit.size}/3)`);
    return;
  }
  const npc = hit.npc;
  if (npc.id === 'mira' && state.quest === 0) {
    say(npc, DIALOGUE.mira);
    advanceQuest(1, 'Quest: gather 6 sunpetals in the pine forest (north-west).');
  } else if (npc.id === 'sella' && state.quest === 2) {
    say(npc, DIALOGUE.sella);
    advanceQuest(3, 'You carry ember-oil. Light the three beacons — follow the golden arrow.');
  } else if (npc.id === 'mira' && state.quest === 4) {
    say(npc, ['Look at them burn, traveller. Embervale remembers its light.', 'And so will we. Thank you.']);
    state.quest = 5;
    state.won = true;
    state.mode = 'win';
    sfx.win();
    for (let i = 0; i < 5; i++) burst(player.x + (i - 2) * 90, player.y - 140 - i * 24, ['#ffd95e', '#ff8a5e', '#7ee2a8', '#7ec8e2', '#e27ec8'][i], 40, 260);
  } else {
    say(npc, DIALOGUE[npc.id] || ['Safe travels, traveller.']);
  }
}

function swing() {
  if (player.swingT > 0.12) return;
  player.swingT = 0.32;
  sfx.swing();
  for (const s of slimes) {
    if (!s.alive) continue;
    const d = Math.hypot(s.x - player.x, s.y - player.y);
    if (d < 92) {
      s.hp--;
      s.hurtT = 0.25;
      const a = Math.atan2(s.y - player.y, s.x - player.x);
      s.x += Math.cos(a) * 46;
      s.y += Math.sin(a) * 46;
      burst(s.x, s.y - 14, '#8fe26a', 12, 150);
      if (s.hp <= 0) {
        s.alive = false;
        burst(s.x, s.y - 14, '#b8f28a', 30, 210);
        toast('Slime splatted! The path is clearer.');
        if (player.hp < player.maxHp && Math.random() < 0.6) { player.hp++; toast('Slime splatted — and you feel better. +1 heart'); }
      } else sfx.hit();
    }
  }
}

function collide(e) {
  e.x = Math.max(40, Math.min(WORLD_W - 40, e.x));
  e.y = Math.max(40, Math.min(WORLD_H - 40, e.y));
  for (const s of solids) {
    const dx = e.x - s.x, dy = e.y - s.y;
    const d = Math.hypot(dx, dy);
    const min = s.r + e.r * 0.7;
    if (d > 0.01 && d < min) {
      e.x = s.x + (dx / d) * min;
      e.y = s.y + (dy / d) * min;
    }
  }
}

function update(dt) {
  state.time += dt;
  state.dayT = (state.dayT + dt / 240) % 1; // a full day every four minutes
  if (state.toastT > 0) state.toastT -= dt;
  if (state.dialogue) { state.dialogue.t -= dt; if (state.dialogue.t <= 0) state.dialogue = null; }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.2);
  updatePad(dt);

  // --- player movement: WASD / arrows, or click-to-walk ---
  let mx = 0, my = 0;
  if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
  if (keys.has('d') || keys.has('arrowright')) mx += 1;
  if (keys.has('w') || keys.has('arrowup')) my -= 1;
  if (keys.has('s') || keys.has('arrowdown')) my += 1;
  if (mx || my) moveTarget = null;
  else if (moveTarget) {
    const dx = moveTarget.x - player.x, dy = moveTarget.y - player.y;
    if (Math.hypot(dx, dy) < 14) moveTarget = null;
    else { mx = dx; my = dy; }
  }
  const swimming = inLake(player.x, player.y);
  const sprint = keys.has('shift');
  const speed = (swimming ? 128 : sprint ? 356 : 238);
  const len = Math.hypot(mx, my) || 1;
  player.moving = !!(mx || my);
  if (player.moving) {
    player.x += (mx / len) * speed * dt;
    player.y += (my / len) * speed * dt;
    if (mx) player.face = mx > 0 ? 1 : -1;
    player.walkPhase += dt * (sprint ? 13 : 9.5);
    if (swimming && Math.random() < dt * 6) burst(player.x, player.y + 8, '#bfe9f7', 3, 55);
  }
  collide(player);
  if (player.hurtT > 0) player.hurtT -= dt;
  if (player.swingT > 0) player.swingT -= dt;

  // --- villagers wander near home ---
  for (const npc of npcs) {
    npc.wait -= dt;
    const dx = npc.tx - npc.x, dy = npc.ty - npc.y;
    const d = Math.hypot(dx, dy);
    if (d < 8) {
      if (npc.wait <= 0) {
        npc.tx = npc.homeX + (Math.random() - 0.5) * 2 * npc.wander;
        npc.ty = npc.homeY + (Math.random() - 0.5) * 2 * npc.wander;
        npc.wait = 1.5 + Math.random() * 3;
      }
    } else {
      npc.x += (dx / d) * 52 * dt;
      npc.y += (dy / d) * 52 * dt;
      npc.face = dx > 0 ? 1 : -1;
      npc.phase += dt * 8;
    }
  }

  // --- slimes amble, then hop at you when close ---
  for (const s of slimes) {
    if (!s.alive) continue;
    if (s.hurtT > 0) s.hurtT -= dt;
    s.phase += dt * 5;
    const pd = Math.hypot(player.x - s.x, player.y - s.y);
    if (pd < 300 && pd > 34) {
      s.x += ((player.x - s.x) / pd) * 86 * dt;
      s.y += ((player.y - s.y) / pd) * 86 * dt;
    } else if (pd >= 300) {
      s.wait -= dt;
      const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy);
      if (d < 10 && s.wait <= 0) {
        s.tx = s.x + (Math.random() - 0.5) * 420;
        s.ty = s.y + (Math.random() - 0.5) * 420;
        s.wait = 2 + Math.random() * 3;
      } else if (d >= 10) { s.x += (dx / d) * 38 * dt; s.y += (dy / d) * 38 * dt; }
    }
    if (inLake(s.x, s.y)) { s.x += (s.x < LAKE.x ? -60 : 60) * dt; }
    if (pd < 40 && player.hurtT <= 0) {
      player.hp--;
      player.hurtT = 1.1;
      state.shake = 0.55;
      sfx.hurt();
      burst(player.x, player.y - 20, '#ff7a6a', 14, 160);
      const a = Math.atan2(player.y - s.y, player.x - s.x);
      player.x += Math.cos(a) * 54;
      player.y += Math.sin(a) * 54;
      if (player.hp <= 0) {
        player.hp = player.maxHp;
        player.x = VILLAGE.x; player.y = VILLAGE.y + 120;
        toast('You wake up in Ember village, patched up by Elder Mira.');
      } else toast(`Ouch! A slime got you. ${player.hp} hearts left — swing with J or click.`);
    }
  }

  // --- pickups ---
  if (state.quest >= 1) {
    for (const p of petals) {
      if (!p.taken && Math.hypot(p.x - player.x, p.y - player.y) < 44) {
        p.taken = true;
        state.petals++;
        sfx.pickup();
        burst(p.x, p.y - 16, '#ffb03a', 18, 150);
        if (state.quest === 1 && state.petals >= 6) advanceQuest(2, 'Six sunpetals gathered! Take them to Sella in the forest.');
        else toast(`Sunpetal gathered (${Math.min(state.petals, 6)}/6)`);
      }
    }
  }
  for (const sh of shards) {
    if (!sh.taken && Math.hypot(sh.x - player.x, sh.y - player.y) < 46) {
      sh.taken = true;
      state.shards++;
      sfx.shard();
      burst(sh.x, sh.y - 20, '#ffe95e', 22, 180);
      toast(state.shards >= 24 ? 'All 24 star shards found. Pip owes you a cake.' : `Star shard ${state.shards}/24`);
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.t += dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 190 * dt;
    if (p.t > p.life) particles.splice(i, 1);
  }
  // beacon embers
  for (const b of BEACONS) {
    if (state.beaconsLit.has(b.id) && Math.random() < dt * 22) {
      particles.push({ x: b.x + (Math.random() - 0.5) * 26, y: b.y - 96, vx: (Math.random() - 0.5) * 30, vy: -70 - Math.random() * 60, life: 1.1, t: 0, color: '#ffb03a', r: 2.6 });
    }
  }
}

// ---------------- rendering ----------------
function camera() {
  const shX = state.shake ? (Math.random() - 0.5) * 14 * state.shake : 0;
  const shY = state.shake ? (Math.random() - 0.5) * 14 * state.shake : 0;
  return {
    x: Math.max(0, Math.min(WORLD_W - VIEW_W, player.x - VIEW_W / 2)) + shX,
    y: Math.max(0, Math.min(WORLD_H - VIEW_H, player.y - VIEW_H / 2)) + shY,
  };
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGround(cam) {
  const tile = 120;
  const x0 = Math.floor(cam.x / tile) * tile;
  const y0 = Math.floor(cam.y / tile) * tile;
  for (let y = y0; y < cam.y + VIEW_H + tile; y += tile) {
    for (let x = x0; x < cam.x + VIEW_W + tile; x += tile) {
      const biome = biomeAt(x + tile / 2, y + tile / 2);
      const shades = BIOME_COLORS[biome];
      const pick = Math.abs(((x / tile) * 7 + (y / tile) * 13) | 0) % 3;
      ctx.fillStyle = shades[pick];
      ctx.fillRect(x - cam.x, y - cam.y, tile + 1, tile + 1);
    }
  }
  // sandy lake shore, then the lake itself with moving glints
  ctx.fillStyle = '#ecd28f';
  ctx.beginPath();
  ctx.ellipse(LAKE.x - cam.x, LAKE.y - cam.y, LAKE.rx + 34, LAKE.ry + 30, 0, 0, Math.PI * 2);
  ctx.fill();
  const grad = ctx.createRadialGradient(LAKE.x - cam.x, LAKE.y - cam.y, 60, LAKE.x - cam.x, LAKE.y - cam.y, LAKE.rx);
  grad.addColorStop(0, '#57b6d9');
  grad.addColorStop(0.7, '#3d9bc4');
  grad.addColorStop(1, '#2f86b2');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(LAKE.x - cam.x, LAKE.y - cam.y, LAKE.rx, LAKE.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const a = i * 2.399;
    const rr = 0.25 + ((i * 37) % 70) / 100;
    const gx = LAKE.x + Math.cos(a) * LAKE.rx * rr - cam.x;
    const gy = LAKE.y + Math.sin(a) * LAKE.ry * rr - cam.y + Math.sin(state.time * 1.6 + i) * 4;
    if (gx < -60 || gy < -30 || gx > VIEW_W + 60 || gy > VIEW_H + 30) continue;
    ctx.beginPath();
    ctx.moveTo(gx - 26, gy);
    ctx.quadraticCurveTo(gx, gy - 7, gx + 26, gy);
    ctx.stroke();
  }
  // paths
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const pass of [[64, 'rgba(196,158,102,0.85)'], [46, 'rgba(214,178,122,0.95)']]) {
    ctx.strokeStyle = pass[1];
    ctx.lineWidth = pass[0];
    for (const path of PATHS) {
      ctx.beginPath();
      path.forEach(([x, y], i) => (i ? ctx.lineTo(x - cam.x, y - cam.y) : ctx.moveTo(x - cam.x, y - cam.y)));
      ctx.stroke();
    }
  }
  // village plaza
  ctx.fillStyle = '#d9bd8a';
  ctx.beginPath();
  ctx.ellipse(VILLAGE.x - cam.x, VILLAGE.y - cam.y, 250, 185, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,116,70,0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();
}

function shadow(x, y, rx) {
  ctx.fillStyle = 'rgba(30,50,25,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, rx * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawDecorItem(d, cam) {
  const x = d.x - cam.x, y = d.y - cam.y;
  if (x < -110 || y < -150 || x > VIEW_W + 110 || y > VIEW_H + 90) return;
  const s = d.s;
  const sway = Math.sin(state.time * 1.3 + d.seed) * 2.2;
  if (d.kind === 'grass') {
    ctx.strokeStyle = 'rgba(46,110,52,0.75)';
    ctx.lineWidth = 2.4;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 6, y);
      ctx.quadraticCurveTo(x + i * 7 + sway, y - 11 * s, x + i * 9 + sway * 1.6, y - 18 * s);
      ctx.stroke();
    }
  } else if (d.kind === 'flower') {
    const colors = ['#ff8fb2', '#ffd95e', '#ffffff', '#c39bff', '#ff9a5e'];
    ctx.fillStyle = colors[Math.floor(d.hue * colors.length) % colors.length];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + d.seed;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 6 * s, y - 8 * s + Math.sin(a) * 6 * s, 5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffb03a';
    ctx.beginPath(); ctx.arc(x, y - 8 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
  } else if (d.kind === 'bush') {
    shadow(x, y + 4, 26 * s);
    ctx.fillStyle = '#3e7d3c';
    for (const [ox, oy, r] of [[-16, -12, 19], [14, -14, 21], [0, -26, 23]]) {
      ctx.beginPath(); ctx.arc(x + ox * s, y + oy * s, r * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#57a04e';
    ctx.beginPath(); ctx.arc(x - 6 * s, y - 30 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e2543e';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + Math.sin(d.seed + i * 2.4) * 20 * s, y - 18 * s + Math.cos(d.seed + i) * 9 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill(); }
  } else if (d.kind === 'pine' || d.kind === 'snowpine') {
    shadow(x, y + 6, 34 * s);
    ctx.fillStyle = '#6b4630';
    ctx.fillRect(x - 6 * s, y - 26 * s, 12 * s, 28 * s);
    const tiers = d.kind === 'pine' ? ['#2e6b3e', '#357a46', '#3f8a50'] : ['#3a6b5e', '#447a6a', '#4f8a78'];
    tiers.forEach((color, i) => {
      const w = (58 - i * 14) * s, top = y - (118 - i * 30) * s, bot = y - (34 + i * 26) * s;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + sway * (i + 1) * 0.5, top);
      ctx.lineTo(x - w / 2, bot);
      ctx.lineTo(x + w / 2, bot);
      ctx.closePath(); ctx.fill();
      if (d.kind === 'snowpine') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(x + sway * (i + 1) * 0.5, top);
        ctx.lineTo(x - w * 0.2, top + (bot - top) * 0.42);
        ctx.lineTo(x + w * 0.2, top + (bot - top) * 0.42);
        ctx.closePath(); ctx.fill();
      }
    });
  } else if (d.kind === 'oak') {
    shadow(x, y + 6, 42 * s);
    ctx.fillStyle = '#7a5236';
    ctx.fillRect(x - 8 * s, y - 44 * s, 16 * s, 46 * s);
    for (const [ox, oy, r, c] of [[-30, -66, 34, '#4c8a3f'], [30, -70, 36, '#559a46'], [0, -96, 42, '#63ab50'], [-8, -78, 30, '#71ba5c']]) {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(x + (ox + sway) * s, y + oy * s, r * s, 0, Math.PI * 2); ctx.fill();
    }
  } else if (d.kind === 'palm') {
    shadow(x, y + 5, 30 * s);
    ctx.strokeStyle = '#8a6a44';
    ctx.lineWidth = 9 * s;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 14 * s, y - 52 * s, x + 26 * s, y - 88 * s); ctx.stroke();
    ctx.strokeStyle = '#3f9a52';
    ctx.lineWidth = 6 * s;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 0.95 + i * 0.42;
      ctx.beginPath();
      ctx.moveTo(x + 26 * s, y - 88 * s);
      ctx.quadraticCurveTo(x + 26 * s + Math.cos(a) * 38 * s, y - 88 * s + Math.sin(a) * 30 * s - 12 * s,
        x + 26 * s + Math.cos(a) * 62 * s, y - 88 * s + Math.sin(a) * 44 * s + 18 * s);
      ctx.stroke();
    }
  } else if (d.kind === 'cactus') {
    shadow(x, y + 5, 24 * s);
    ctx.fillStyle = '#3e8a52';
    roundRect(x - 11 * s, y - 76 * s, 22 * s, 78 * s, 11 * s); ctx.fill();
    roundRect(x - 34 * s, y - 52 * s, 15 * s, 34 * s, 7 * s); ctx.fill();
    roundRect(x + 19 * s, y - 62 * s, 15 * s, 40 * s, 7 * s); ctx.fill();
    ctx.fillStyle = '#ff8fb2';
    ctx.beginPath(); ctx.arc(x, y - 80 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
  } else if (d.kind === 'rock') {
    shadow(x, y + 5, 30 * s);
    ctx.fillStyle = '#8d97a3';
    ctx.beginPath();
    ctx.moveTo(x - 30 * s, y + 2);
    ctx.lineTo(x - 18 * s, y - 30 * s);
    ctx.lineTo(x + 6 * s, y - 44 * s);
    ctx.lineTo(x + 30 * s, y - 16 * s);
    ctx.lineTo(x + 26 * s, y + 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a9b4bf';
    ctx.beginPath();
    ctx.moveTo(x - 18 * s, y - 30 * s);
    ctx.lineTo(x + 6 * s, y - 44 * s);
    ctx.lineTo(x + 12 * s, y - 12 * s);
    ctx.lineTo(x - 6 * s, y - 8 * s);
    ctx.closePath(); ctx.fill();
  } else if (d.kind === 'shell') {
    ctx.fillStyle = d.hue > 0.5 ? '#ffb8c8' : '#fff1d6';
    ctx.beginPath(); ctx.arc(x, y, 8 * s, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(190,130,110,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, 5 * s, Math.PI, 0); ctx.stroke();
  }
}

function drawHouse(h, cam) {
  const x = h.x - cam.x, y = h.y - cam.y;
  if (x < -220 || y < -220 || x > VIEW_W + 220 || y > VIEW_H + 160) return;
  shadow(x, y + h.h / 2 + 8, h.w * 0.62);
  ctx.fillStyle = h.wall;
  roundRect(x - h.w / 2, y - h.h / 2, h.w, h.h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,55,0.5)';
  ctx.lineWidth = 3; ctx.stroke();
  // roof
  ctx.fillStyle = h.roof;
  ctx.beginPath();
  ctx.moveTo(x - h.w / 2 - 18, y - h.h / 2 + 8);
  ctx.lineTo(x, y - h.h / 2 - 58);
  ctx.lineTo(x + h.w / 2 + 18, y - h.h / 2 + 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(x, y - h.h / 2 - 58);
  ctx.lineTo(x + h.w / 2 + 18, y - h.h / 2 + 8);
  ctx.lineTo(x + 14, y - h.h / 2 + 8);
  ctx.closePath(); ctx.fill();
  // chimney smoke
  ctx.fillStyle = '#9a8a7a';
  ctx.fillRect(x + h.w * 0.26, y - h.h / 2 - 52, 18, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  for (let i = 0; i < 3; i++) {
    const t = (state.time * 0.35 + i / 3) % 1;
    ctx.beginPath();
    ctx.arc(x + h.w * 0.26 + 9 + t * 22, y - h.h / 2 - 58 - t * 44, 6 + t * 10, 0, Math.PI * 2);
    ctx.fill();
  }
  // door + warm windows
  ctx.fillStyle = '#7a4a2c';
  roundRect(x - 17, y + h.h / 2 - 56, 34, 56, 14); ctx.fill();
  ctx.fillStyle = '#ffd95e';
  ctx.beginPath(); ctx.arc(x + 9, y + h.h / 2 - 28, 3.6, 0, Math.PI * 2); ctx.fill();
  for (const wx of [-h.w * 0.32, h.w * 0.32]) {
    ctx.fillStyle = '#ffe9a8';
    roundRect(x + wx - 15, y - 14, 30, 30, 5); ctx.fill();
    ctx.strokeStyle = '#7a4a2c'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + wx, y - 14); ctx.lineTo(x + wx, y + 16);
    ctx.moveTo(x + wx - 15, y + 1); ctx.lineTo(x + wx + 15, y + 1);
    ctx.stroke();
  }
}

function drawBeacon(b, cam) {
  const x = b.x - cam.x, y = b.y - cam.y;
  if (x < -160 || y < -260 || x > VIEW_W + 160 || y > VIEW_H + 120) return;
  const lit = state.beaconsLit.has(b.id);
  shadow(x, y + 12, 52);
  ctx.fillStyle = '#8d97a3';
  ctx.beginPath();
  ctx.moveTo(x - 42, y + 10); ctx.lineTo(x - 24, y - 92); ctx.lineTo(x + 24, y - 92); ctx.lineTo(x + 42, y + 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a9b4bf';
  ctx.beginPath();
  ctx.moveTo(x - 24, y - 92); ctx.lineTo(x + 24, y - 92); ctx.lineTo(x + 14, y + 10); ctx.lineTo(x - 10, y + 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6e7885';
  roundRect(x - 36, y - 112, 72, 24, 7); ctx.fill();
  if (lit) {
    const flick = Math.sin(state.time * 11 + b.x) * 5;
    const glow = ctx.createRadialGradient(x, y - 140, 6, x, y - 140, 120);
    glow.addColorStop(0, 'rgba(255,190,80,0.75)');
    glow.addColorStop(1, 'rgba(255,150,50,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y - 140, 120, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff8a2a';
    ctx.beginPath();
    ctx.moveTo(x - 20, y - 110);
    ctx.quadraticCurveTo(x - 24, y - 152, x + flick, y - 188);
    ctx.quadraticCurveTo(x + 24, y - 152, x + 20, y - 110);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd95e';
    ctx.beginPath();
    ctx.moveTo(x - 11, y - 110);
    ctx.quadraticCurveTo(x - 12, y - 140, x + flick * 0.6, y - 162);
    ctx.quadraticCurveTo(x + 12, y - 140, x + 11, y - 110);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#4a4a52';
    ctx.beginPath(); ctx.ellipse(x, y - 116, 22, 9, 0, 0, Math.PI * 2); ctx.fill();
    // a soft "!" of light so an unlit beacon reads from afar
    const bob = Math.sin(state.time * 2.4 + b.x) * 6;
    ctx.fillStyle = 'rgba(255,217,94,0.95)';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', x, y - 150 + bob);
  }
  ctx.fillStyle = 'rgba(20,35,25,0.72)';
  const label = b.name + (lit ? ' ✓' : '');
  ctx.font = '600 16px Georgia, serif';
  const w = ctx.measureText(label).width + 22;
  roundRect(x - w / 2, y + 18, w, 26, 13); ctx.fill();
  ctx.fillStyle = '#fff6dd';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + 36);
}

function drawPerson(x, y, opts) {
  const { color, hair, face, phase, moving, scale = 1, name = '', questMark = false } = opts;
  const bob = moving ? Math.abs(Math.sin(phase)) * 4 : Math.sin(state.time * 2 + phase) * 1.4;
  shadow(x, y + 6, 22 * scale);
  // legs
  ctx.fillStyle = '#4a3b30';
  const step = moving ? Math.sin(phase) * 9 : 0;
  roundRect(x - 11 * scale + step * scale, y - 16 * scale, 9 * scale, 18 * scale, 4); ctx.fill();
  roundRect(x + 3 * scale - step * scale, y - 16 * scale, 9 * scale, 18 * scale, 4); ctx.fill();
  // cloak / tunic
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 17 * scale, y - 8 * scale);
  ctx.quadraticCurveTo(x - 19 * scale, y - 46 * scale - bob, x, y - 50 * scale - bob);
  ctx.quadraticCurveTo(x + 19 * scale, y - 46 * scale - bob, x + 17 * scale, y - 8 * scale);
  ctx.quadraticCurveTo(x, y - 2 * scale, x - 17 * scale, y - 8 * scale);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath(); ctx.ellipse(x - 6 * scale, y - 36 * scale - bob, 6 * scale, 12 * scale, 0.3, 0, Math.PI * 2); ctx.fill();
  // belt
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(x - 15 * scale, y - 22 * scale - bob * 0.4, 30 * scale, 6 * scale);
  // head + hair
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(x, y - 62 * scale - bob, 14 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.arc(x, y - 67 * scale - bob, 14.5 * scale, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.beginPath(); ctx.arc(x - 12 * scale, y - 58 * scale - bob, 5 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 12 * scale, y - 58 * scale - bob, 5 * scale, 0, Math.PI * 2); ctx.fill();
  // eyes look the way they walk
  ctx.fillStyle = '#2a211c';
  ctx.beginPath(); ctx.arc(x + face * 5 * scale - 4 * scale, y - 61 * scale - bob, 2 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + face * 5 * scale + 4 * scale, y - 61 * scale - bob, 2 * scale, 0, Math.PI * 2); ctx.fill();
  if (name) {
    ctx.font = '600 15px Georgia, serif';
    const w = ctx.measureText(name).width + 18;
    ctx.fillStyle = 'rgba(20,35,25,0.66)';
    roundRect(x - w / 2, y - 104 * scale - bob, w, 23, 11); ctx.fill();
    ctx.fillStyle = '#fff6dd';
    ctx.textAlign = 'center';
    ctx.fillText(name, x, y - 88 * scale - bob);
  }
  if (questMark) {
    const bobQ = Math.sin(state.time * 3.2) * 5;
    ctx.fillStyle = '#ffd95e';
    ctx.strokeStyle = '#8a5a10';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y - 122 * scale + bobQ, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6a4408';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', x, y - 116 * scale + bobQ);
  }
}

function drawPlayer(cam) {
  const x = player.x - cam.x, y = player.y - cam.y;
  const swimming = inLake(player.x, player.y);
  if (player.hurtT > 0 && Math.floor(state.time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  drawPerson(x, y, {
    color: '#2e7d6b', hair: '#3a2a1c', face: player.face,
    phase: player.walkPhase, moving: player.moving, scale: 1.08,
  });
  ctx.globalAlpha = 1;
  if (swimming) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, y + 2, 30 + Math.sin(state.time * 4) * 4, 11, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // sword swing arc
  if (player.swingT > 0) {
    const t = 1 - player.swingT / 0.32;
    const a = -1.9 + t * 2.6;
    ctx.save();
    ctx.translate(x, y - 34);
    ctx.rotate(player.face > 0 ? a : Math.PI - a);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 74, -0.5, 0.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#dfe7ee';
    roundRect(18, -3, 52, 7, 3); ctx.fill();
    ctx.fillStyle = '#8a5a2c';
    roundRect(6, -3, 14, 7, 3); ctx.fill();
    ctx.restore();
  } else {
    // sword resting at the hip
    ctx.save();
    ctx.translate(x + player.face * 16, y - 26);
    ctx.rotate(player.face * 0.7);
    ctx.fillStyle = '#dfe7ee';
    roundRect(0, -3, 40, 6, 3); ctx.fill();
    ctx.fillStyle = '#8a5a2c';
    roundRect(-11, -3, 12, 6, 3); ctx.fill();
    ctx.restore();
  }
  if (moveTarget) {
    const tx = moveTarget.x - cam.x, ty = moveTarget.y - cam.y;
    ctx.strokeStyle = 'rgba(255,217,94,0.9)';
    ctx.lineWidth = 3;
    const r = 12 + Math.sin(state.time * 6) * 3;
    ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(tx, ty, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd95e'; ctx.fill();
  }
}

function drawSlime(s, cam) {
  const x = s.x - cam.x, y = s.y - cam.y;
  if (x < -80 || y < -80 || x > VIEW_W + 80 || y > VIEW_H + 80) return;
  const squash = 1 + Math.sin(s.phase) * 0.16;
  shadow(x, y + 6, 26);
  ctx.fillStyle = s.hurtT > 0 ? '#d8f7b0' : '#69c24a';
  ctx.beginPath();
  ctx.ellipse(x, y - 16 * squash, 27 / squash, 24 * squash, 0, Math.PI, 0);
  ctx.quadraticCurveTo(x + 27 / squash, y + 4, x, y + 5);
  ctx.quadraticCurveTo(x - 27 / squash, y + 4, x - 27 / squash, y - 16 * squash);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.ellipse(x - 9, y - 30 * squash, 8, 5, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1e3a16';
  ctx.beginPath(); ctx.arc(x - 8, y - 20 * squash, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 8, y - 20 * squash, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1e3a16';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(x, y - 12 * squash, 6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
}

function drawPickups(cam) {
  if (state.quest >= 1) {
    for (const p of petals) {
      if (p.taken) continue;
      const x = p.x - cam.x, y = p.y - cam.y + Math.sin(state.time * 2.6 + p.phase) * 5;
      if (x < -60 || y < -60 || x > VIEW_W + 60 || y > VIEW_H + 60) continue;
      const glow = ctx.createRadialGradient(x, y - 14, 2, x, y - 14, 46);
      glow.addColorStop(0, 'rgba(255,190,80,0.8)');
      glow.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y - 14, 46, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + state.time * 0.8 + p.phase;
        ctx.fillStyle = '#ffab2e';
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * 13, y - 14 + Math.sin(a) * 13, 10, 6, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff0b8';
      ctx.beginPath(); ctx.arc(x, y - 14, 7, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const sh of shards) {
    if (sh.taken) continue;
    const x = sh.x - cam.x, y = sh.y - cam.y + Math.sin(state.time * 2.2 + sh.phase) * 6;
    if (x < -60 || y < -60 || x > VIEW_W + 60 || y > VIEW_H + 60) continue;
    const glow = ctx.createRadialGradient(x, y - 18, 2, x, y - 18, 40);
    glow.addColorStop(0, 'rgba(255,233,94,0.85)');
    glow.addColorStop(1, 'rgba(255,233,94,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y - 18, 40, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(x, y - 18);
    ctx.rotate(state.time * 1.8 + sh.phase);
    ctx.fillStyle = '#ffe95e';
    ctx.strokeStyle = '#c99612';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 8 : 19;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

function drawCloudShadows(cam) {
  ctx.fillStyle = 'rgba(40,70,50,0.13)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 977 + state.time * 26) % (WORLD_W + 700)) - 350 - cam.x;
    const cy = ((i * 613) % WORLD_H) - cam.y;
    if (cx < -320 || cy < -160 || cx > VIEW_W + 320 || cy > VIEW_H + 160) continue;
    for (const [ox, oy, r] of [[0, 0, 130], [110, 22, 95], [-115, 26, 88]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, r, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawWorld() {
  const cam = camera();
  drawGround(cam);
  // y-sorted middle layer: houses, beacons, decor, people, slimes
  const layer = [];
  for (const d of decor) layer.push({ y: d.y, draw: () => drawDecorItem(d, cam) });
  for (const h of HOUSES) layer.push({ y: h.y + h.h / 2, draw: () => drawHouse(h, cam) });
  for (const b of BEACONS) layer.push({ y: b.y, draw: () => drawBeacon(b, cam) });
  for (const s of slimes) if (s.alive) layer.push({ y: s.y, draw: () => drawSlime(s, cam) });
  const questNpcId = state.quest === 0 || state.quest === 4 ? 'mira' : state.quest === 2 ? 'sella' : null;
  for (const npc of npcs) {
    layer.push({
      y: npc.y,
      draw: () => drawPerson(npc.x - cam.x, npc.y - cam.y, {
        color: npc.color, hair: npc.hair, face: npc.face, phase: npc.phase,
        moving: Math.hypot(npc.tx - npc.x, npc.ty - npc.y) >= 8,
        name: npc.name, questMark: npc.id === questNpcId,
      }),
    });
  }
  layer.push({ y: player.y, draw: () => drawPlayer(cam) });
  layer.sort((a, b) => a.y - b.y);
  drawPickups(cam);
  for (const item of layer) item.draw();
  drawCloudShadows(cam);
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x - cam.x, p.y - cam.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // day cycle tint: warm dawn, clear noon, amber dusk, deep blue night
  const sun = Math.sin(state.dayT * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5; // 1 at noon
  if (sun < 0.85) {
    ctx.fillStyle = `rgba(24,32,84,${(0.85 - sun) * 0.42})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  const dusk = Math.max(0, 1 - Math.abs(sun - 0.45) * 3.2);
  if (dusk > 0) {
    ctx.fillStyle = `rgba(255,140,60,${dusk * 0.13})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  return cam;
}

function panel(x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(18,38,28,${alpha})`;
  roundRect(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,94,0.55)';
  ctx.lineWidth = 2; ctx.stroke();
}

function drawMinimap() {
  const w = 252, h = 186, x = VIEW_W - w - 18, y = 18;
  panel(x - 8, y - 8, w + 16, h + 16, 0.72);
  const sx = w / WORLD_W, sy = h / WORLD_H;
  const zones = [
    [0, 0, 1580, 1300, '#4e8a4a'], [2780, 0, 1020, 900, '#eef3f6'],
    [2620, 1820, 1180, 620, '#e8bd72'], [0, 2440, WORLD_W, 360, '#ecd28f'],
  ];
  ctx.save();
  roundRect(x, y, w, h, 10); ctx.clip();
  ctx.fillStyle = '#7cb85a'; ctx.fillRect(x, y, w, h);
  for (const [zx, zy, zw, zh, c] of zones) { ctx.fillStyle = c; ctx.fillRect(x + zx * sx, y + zy * sy, zw * sx, zh * sy); }
  ctx.fillStyle = '#3d9bc4';
  ctx.beginPath(); ctx.ellipse(x + LAKE.x * sx, y + LAKE.y * sy, LAKE.rx * sx, LAKE.ry * sy, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b5542f';
  for (const hs of HOUSES) ctx.fillRect(x + hs.x * sx - 3, y + hs.y * sy - 3, 6, 6);
  for (const b of BEACONS) {
    ctx.fillStyle = state.beaconsLit.has(b.id) ? '#ffb03a' : '#5a5a66';
    ctx.beginPath(); ctx.arc(x + b.x * sx, y + b.y * sy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff6dd'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.fillStyle = '#ffe95e';
  for (const sh of shards) if (!sh.taken) ctx.fillRect(x + sh.x * sx - 1.6, y + sh.y * sy - 1.6, 3.2, 3.2);
  ctx.fillStyle = '#fff6dd';
  for (const npc of npcs) { ctx.beginPath(); ctx.arc(x + npc.x * sx, y + npc.y * sy, 3, 0, Math.PI * 2); ctx.fill(); }
  const obj = objective();
  if (obj) {
    const pulse = 6 + Math.sin(state.time * 4) * 2.4;
    ctx.strokeStyle = '#ffd95e'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(x + obj.x * sx, y + obj.y * sy, pulse, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#17351f'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x + player.x * sx, y + player.y * sy, 5.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = 'rgba(18,38,28,0.78)';
  roundRect(x + 6, y + h - 24, 128, 19, 9); ctx.fill();
  ctx.fillStyle = '#fff6dd';
  ctx.font = '600 12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBERVALE ISLES', x + 14, y + h - 10);
}

function heart(x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = filled ? '#ff5e6e' : 'rgba(255,255,255,0.28)';
  ctx.strokeStyle = filled ? '#a81f30' : 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.bezierCurveTo(-16, -4, -9, -16, 0, -7);
  ctx.bezierCurveTo(9, -16, 16, -4, 0, 10);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawHUD() {
  const quest = QUESTS[state.quest];
  panel(18, 18, 478, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd95e';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(state.quest < 5 ? `QUEST ${state.quest + 1} OF 5` : 'QUEST COMPLETE', 40, 48);
  ctx.fillStyle = '#fff6dd';
  ctx.font = 'bold 25px Georgia, serif';
  ctx.fillText(quest.title, 40, 79);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = '#d8ecd2';
  let detail = quest.text;
  if (state.quest === 1) detail += `  (${Math.min(state.petals, 6)}/6)`;
  if (state.quest === 3) detail += `  (${state.beaconsLit.size}/3 lit)`;
  ctx.fillText(detail, 40, 106);

  // hearts, shards, clock
  panel(18, VIEW_H - 76, 356, 58);
  for (let i = 0; i < player.maxHp; i++) heart(52 + i * 40, VIEW_H - 46, i < player.hp);
  ctx.fillStyle = '#ffe95e';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText(`★ ${state.shards}/24`, 262, VIEW_H - 38);
  const hour = Math.floor(((state.dayT + 0.25) % 1) * 24);
  const clock = `${String(hour).padStart(2, '0')}:00`;
  panel(VIEW_W - 196, VIEW_H - 76, 178, 58);
  ctx.fillStyle = '#fff6dd';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${hour >= 6 && hour < 19 ? '☀' : '☾'} ${clock}`, VIEW_W - 107, VIEW_H - 46);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = '#bcd8b2';
  ctx.fillText(biomeAt(player.x, player.y).replace('meadow', 'Ember meadows').replace('forest', 'Pine forest').replace('lake', 'Mirror Lake').replace('beach', 'Tidewatch shore').replace('desert', 'Sunspill desert').replace('snow', 'Frostcap peaks'), VIEW_W - 107, VIEW_H - 27);
  ctx.textAlign = 'left';

  // golden objective arrow around the player
  const obj = objective();
  if (obj && state.mode === 'play') {
    const cam = camera();
    const px = player.x - cam.x, py = player.y - cam.y - 40;
    const a = Math.atan2(obj.y - player.y, obj.x - player.x);
    const dist = Math.round(Math.hypot(obj.x - player.x, obj.y - player.y) / 10);
    const ax = px + Math.cos(a) * 86, ay = py + Math.sin(a) * 86;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(a);
    ctx.fillStyle = '#ffd95e';
    ctx.strokeStyle = '#8a5a10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(17, 0); ctx.lineTo(-9, -10); ctx.lineTo(-3, 0); ctx.lineTo(-9, 10);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.font = '600 14px Georgia, serif';
    ctx.fillStyle = 'rgba(20,35,25,0.72)';
    const label = `${obj.label} · ${dist}m`;
    const w = ctx.measureText(label).width + 18;
    roundRect(ax - w / 2, ay + 16, w, 23, 11); ctx.fill();
    ctx.fillStyle = '#fff6dd';
    ctx.textAlign = 'center';
    ctx.fillText(label, ax, ay + 32);
    ctx.textAlign = 'left';
  }

  // interact prompt
  const hit = state.mode === 'play' ? nearestInteract() : null;
  if (hit) {
    const label = hit.kind === 'beacon' ? `E — Light the ${hit.beacon.name}` : `E — Talk to ${hit.npc.name}`;
    ctx.font = 'bold 19px Georgia, serif';
    const w = ctx.measureText(label).width + 44;
    panel(VIEW_W / 2 - w / 2, VIEW_H - 150, w, 46, 0.86);
    ctx.fillStyle = '#fff6dd';
    ctx.textAlign = 'center';
    ctx.fillText(label, VIEW_W / 2, VIEW_H - 120);
    ctx.textAlign = 'left';
  }

  if (state.toastT > 0 && state.toast) {
    ctx.globalAlpha = Math.min(1, state.toastT);
    ctx.font = 'bold 20px Georgia, serif';
    const w = Math.min(920, ctx.measureText(state.toast).width + 52);
    panel(VIEW_W / 2 - w / 2, 140, w, 48, 0.86);
    ctx.fillStyle = '#fff6dd';
    ctx.textAlign = 'center';
    ctx.fillText(state.toast, VIEW_W / 2, 171);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }

  if (state.dialogue) {
    panel(260, VIEW_H - 262, VIEW_W - 520, 96 + state.dialogue.lines.length * 4, 0.9);
    ctx.fillStyle = '#ffd95e';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText(state.dialogue.name, 296, VIEW_H - 226);
    ctx.fillStyle = '#fff6dd';
    ctx.font = '19px Georgia, serif';
    state.dialogue.lines.forEach((line, i) => ctx.fillText(line, 296, VIEW_H - 196 + i * 27));
  }

  drawMinimap();
}

function drawTitle() {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(16,44,34,0.18)');
  grad.addColorStop(0.62, 'rgba(16,44,34,0.42)');
  grad.addColorStop(1, 'rgba(10,30,24,0.78)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd95e';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('✦  A TINY OPEN-WORLD ADVENTURE  ✦', VIEW_W / 2, 128);
  ctx.font = 'bold 96px Georgia, serif';
  ctx.fillStyle = 'rgba(10,30,24,0.55)';
  ctx.fillText('Embervale Isles', VIEW_W / 2 + 4, 226);
  ctx.fillStyle = '#fff6dd';
  ctx.fillText('Embervale Isles', VIEW_W / 2, 220);
  ctx.font = '24px Georgia, serif';
  ctx.fillStyle = '#e6f3da';
  ctx.fillText('One whole island to roam: village, pine forest, a swimmable lake,', VIEW_W / 2, 272);
  ctx.fillText('sunspill desert and frostcap peaks. Light the three beacons.', VIEW_W / 2, 304);
  panel(VIEW_W / 2 - 330, 344, 660, 196, 0.82);
  ctx.fillStyle = '#fff6dd';
  ctx.font = '21px Georgia, serif';
  const rows = [
    'WASD / arrows — walk        Shift — sprint',
    'Click — walk there / swing     J or Space — swing',
    'E — talk & light beacons       P — pause    M — mute',
    'Follow the golden arrow. Hunt all 24 star shards!',
  ];
  rows.forEach((row, i) => ctx.fillText(row, VIEW_W / 2, 392 + i * 38));
  const pulse = 1 + Math.sin(state.time * 3.4) * 0.03;
  ctx.save();
  ctx.translate(VIEW_W / 2, 614);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ffb03a';
  roundRect(-190, -34, 380, 68, 34); ctx.fill();
  ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#4a2c08';
  ctx.font = 'bold 27px Georgia, serif';
  ctx.fillText('▶  Start exploring', 0, 10);
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawWin() {
  ctx.fillStyle = 'rgba(10,30,24,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(VIEW_W / 2 - 360, 150, 720, 360, 0.9);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd95e';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText('✦ Embervale, Lit Again ✦', VIEW_W / 2, 238);
  ctx.fillStyle = '#fff6dd';
  ctx.font = '23px Georgia, serif';
  ctx.fillText('All three beacons burn over village, desert and shore.', VIEW_W / 2, 292);
  ctx.fillText(`Star shards found: ${state.shards} of 24`, VIEW_W / 2, 340);
  ctx.fillText(state.shards >= 24 ? 'Every last one. Pip is baking that cake.' : 'The island still hides a few — keep roaming!', VIEW_W / 2, 378);
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillStyle = '#ffb03a';
  ctx.fillText('Press Enter to keep exploring · R to play again', VIEW_W / 2, 452);
  ctx.textAlign = 'left';
}

function drawPause() {
  ctx.fillStyle = 'rgba(10,30,24,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(VIEW_W / 2 - 280, 210, 560, 280, 0.92);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6dd';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillText('Paused', VIEW_W / 2, 292);
  ctx.font = '21px Georgia, serif';
  ctx.fillText('WASD walk · Shift sprint · Click walk/swing', VIEW_W / 2, 348);
  ctx.fillText('E talk · J swing · M mute · P resume', VIEW_W / 2, 384);
  ctx.fillStyle = '#ffd95e';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('Press P to keep exploring', VIEW_W / 2, 442);
  ctx.textAlign = 'left';
}

function render() {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawWorld();
  if (state.mode === 'title') drawTitle();
  else {
    drawHUD();
    if (state.mode === 'win') drawWin();
    if (state.mode === 'pause') drawPause();
  }
}

// ---------------- input ----------------
function startGame() {
  initAudio();
  if (state.mode === 'title') {
    state.mode = 'play';
    toast('Welcome to Embervale! Elder Mira waits in the village — follow the golden arrow.', 4.6);
  }
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  initAudio();
  if (state.mode === 'title' && (k === 'enter' || k === ' ')) { startGame(); return; }
  if (state.mode === 'win' && k === 'enter') { state.mode = 'play'; return; }
  if (k === 'r' && (state.mode === 'win' || state.mode === 'pause')) { location.hash = ''; location.reload(); return; }
  if (k === 'p' || k === 'escape') {
    if (state.mode === 'play') state.mode = 'pause';
    else if (state.mode === 'pause') state.mode = 'play';
    return;
  }
  if (k === 'm') { state.muted = toggleMute(); toast(state.muted ? 'Sound off' : 'Sound on'); return; }
  keys.add(k === ' ' ? 'space' : k);
  if (state.mode !== 'play') return;
  if (k === 'e') interact();
  if (k === 'j' || k === ' ') swing();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase() === ' ' ? 'space' : e.key.toLowerCase()));

function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * VIEW_W,
    y: ((e.clientY - rect.top) / rect.height) * VIEW_H,
  };
}
canvas.addEventListener('pointermove', (e) => { mouse = canvasPoint(e); });
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  const p = canvasPoint(e);
  mouse = p;
  if (state.mode === 'title') { startGame(); return; }
  if (state.mode === 'win') { state.mode = 'play'; return; }
  if (state.mode !== 'play') return;
  const cam = camera();
  const wx = p.x + cam.x, wy = p.y + cam.y;
  const nearSlime = slimes.some((s) => s.alive && Math.hypot(s.x - wx, s.y - wy) < 90);
  const nearSelf = Math.hypot(wx - player.x, wy - player.y) < 110;
  if (nearSlime || nearSelf) swing();
  else moveTarget = { x: Math.max(40, Math.min(WORLD_W - 40, wx)), y: Math.max(40, Math.min(WORLD_H - 40, wy)) };
});

// Screenshot deep-links: real, reachable states of the same game.
// #shot1 village start · #shot2 pine-forest petal hunt
// #shot3 Mirror Lake shore · #shot4 Frostcap beacon lit at dusk
function applyShot() {
  const hash = location.hash.replace('#', '');
  const query = new URLSearchParams(location.search).get('shot');
  const shot = hash || (query ? `shot${{ start: 1, play: 2, end: 4 }[query] || query}` : '');
  if (!shot.startsWith('shot')) return;
  state.mode = 'play';
  if (shot === 'shot1') {
    player.x = VILLAGE.x; player.y = VILLAGE.y + 90;
    state.dayT = 0.3;
    toast('Welcome to Embervale! Talk to Elder Mira — press E.', 9);
  } else if (shot === 'shot2') {
    state.quest = 1; state.petals = 3;
    petals.slice(0, 3).forEach((p) => { p.taken = true; });
    player.x = 820; player.y = 760;
    state.dayT = 0.34;
    toast('Sunpetal gathered (3/6) — three more glow in the pines.', 9);
  } else if (shot === 'shot3') {
    state.quest = 3; state.petals = 6; state.shards = 9;
    petals.forEach((p) => { p.taken = true; });
    shards.slice(0, 9).forEach((s) => { s.taken = true; });
    player.x = 1855; player.y = 1325;
    state.dayT = 0.4;
    say(npcs[2], DIALOGUE.bram);
    toast('Ember-oil in hand — light the three beacons!', 9);
  } else if (shot === 'shot4') {
    state.quest = 4; state.petals = 6; state.shards = 17;
    petals.forEach((p) => { p.taken = true; });
    shards.slice(0, 17).forEach((s) => { s.taken = true; });
    BEACONS.forEach((b) => state.beaconsLit.add(b.id));
    player.x = 3170; player.y = 630;
    state.dayT = 0.52;
    toast('All three beacons burn again! Return to Elder Mira.', 9);
  }
  // keep the staged states calm: no slime starts within sight of the player
  for (const s of slimes) {
    if (Math.hypot(s.x - player.x, s.y - player.y) < 620) {
      s.x = Math.max(200, Math.min(WORLD_W - 200, s.x + (s.x < player.x ? -900 : 900)));
      s.tx = s.x; s.ty = s.y;
    }
  }
}
applyShot();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state.mode === 'play' || state.mode === 'win') update(dt);
  else state.time += dt;
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
