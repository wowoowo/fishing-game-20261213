// Lantern Tide — The Night Market Catch.
// Cast from a lantern-lit dock, read the water, hook the bite, and fight the
// tension gauge. Sell the day at the night market, upgrade the kit, and fill
// the catch log. Keyboard and mouse, fully offline, no dependencies.
import { SPECIES, LURES, UPGRADES, QUESTS, WEATHER } from './data.js';

const W = 1280, H = 720, WATER_Y = 330, DOCK_X = 250, DOCK_Y = 322;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hudEl = document.getElementById('hud');
const panelEl = document.getElementById('panel');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

// Deterministic seed so screenshots and replays agree; play reseeds per cast.
let seed = Number(params.get('seed') || 7) >>> 0;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function rr(a, b) { return a + rnd() * (b - a); }
function pick(list) { return list[Math.floor(rnd() * list.length)]; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

// ---- persistent-ish run state (one sitting; the day is the unit) ----------
const S = {
  phase: 'ready',           // ready | charging | flying | waiting | bite | fighting | caught | dayend
  day: 1, clock: 17.2,      // 17:12, dusk; market bell at 22:00
  coins: 24, dayCoins: 0, casts: 0,
  power: 0, powerDir: 1, aim: -0.62,
  bobber: null, lureDepth: 0.2, biteTimer: 0, biteWindow: 0,
  hooked: null, tension: 0, distance: 0, fightClock: 0, surge: 0,
  catchCard: null, message: 'Hold SPACE or mouse to charge the cast. Release to throw.',
  log: [], collection: {}, questDone: {},
  lure: 'crumb', ownedLures: { crumb: true },
  tiers: { rod: 0, line: 0, box: 0, lamp: 0 },
  weather: WEATHER[0], panel: null, muted: false, t: 0,
};
const fish = [];
for (let i = 0; i < 16; i++) spawnFish(true);

function spawnFish(anywhere) {
  const sp = pick(SPECIES);
  fish.push({
    sp, x: anywhere ? rr(360, 1240) : rr(1180, 1300),
    depth: clamp(sp.depth + rr(-0.12, 0.12), 0.05, 1),
    dir: rnd() < 0.5 ? -1 : 1, speed: rr(9, 26), phase: rr(0, 6.28),
    size: rr(0.7, 1.5) * (sp.id === 'sturgeon' ? 1.9 : 1), interest: 0,
  });
}
function tier(id) { return S.tiers[id]; }
function rodPower() { return 1 + tier('rod') * 0.22; }
function tensionCeiling() { return 100 + tier('line') * 18; }
function sellBonus() { return 1 + tier('box') * 0.18; }
function lure() { return LURES.find((l) => l.id === S.lure); }
function fmtClock() {
  const h = Math.floor(S.clock), m = Math.floor((S.clock - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
function say(text) { S.message = text; statusEl.textContent = text; }

// ---- tiny generated audio (no files, no network) --------------------------
let audio = null;
function tone(freq, dur, type = 'sine', gain = 0.05, slide = 0) {
  if (S.muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audio.currentTime + dur);
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch { /* audio is decoration */ }
}
const sfx = {
  cast: () => tone(620, 0.28, 'sine', 0.04, -420),
  splash: () => tone(190, 0.18, 'triangle', 0.06, -90),
  bite: () => { tone(880, 0.1, 'square', 0.035); setTimeout(() => tone(1180, 0.12, 'square', 0.035), 90); },
  reel: () => tone(340, 0.07, 'triangle', 0.025, 60),
  catch: () => [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'sine', 0.05), i * 110)),
  snap: () => tone(1400, 0.16, 'sawtooth', 0.05, -1100),
  coin: () => tone(1320, 0.14, 'sine', 0.045, 300),
};

// ---- casting, waiting, hooking, fighting ----------------------------------
function rodTip() {
  const bend = S.phase === 'fighting' ? S.tension / 260 : S.phase === 'charging' ? S.power / 300 : 0.04;
  return { x: DOCK_X + 118, y: DOCK_Y - 138 + bend * 60 };
}
function startCharge() {
  if (S.phase !== 'ready') return;
  S.phase = 'charging'; S.power = 0; S.powerDir = 1;
}
function releaseCast() {
  if (S.phase !== 'charging') return;
  const tip = rodTip();
  const speed = (330 + S.power * 6.4) * rodPower();
  S.bobber = { x: tip.x, y: tip.y, vx: Math.cos(S.aim) * speed, vy: Math.sin(S.aim) * speed, landed: false, ripple: 0 };
  S.phase = 'flying'; S.casts++; S.clock += 0.06; sfx.cast();
  say('The lure arcs over the lantern light…');
}
function landBobber() {
  const b = S.bobber;
  b.landed = true; b.y = WATER_Y + 4; b.ripple = 1;
  S.lureDepth = clamp(lure().depthBias + (b.x - 500) / 2200, 0.05, 1);
  S.phase = 'waiting';
  S.biteTimer = rr(2.2, 5.2) / (S.weather.biteRate * (1 + tier('lamp') * 0.12));
  sfx.splash();
  const zone = S.lureDepth < 0.33 ? 'shallow reeds' : S.lureDepth < 0.7 ? 'open water' : 'the deep channel';
  say(`Lure down in ${zone}. Watch the bobber — strike the instant it dives.`);
}
function chooseSpecies() {
  const depth = S.lureDepth, boost = lure().rareBoost + tier('lamp') * 0.02;
  let total = 0; const weights = SPECIES.map((sp) => {
    const fit = Math.max(0.04, 1 - Math.abs(sp.depth - depth) * 1.7);
    const w = sp.rarity * fit * (sp.value > 30 ? 1 + boost * 4 : 1);
    total += w; return w;
  });
  let roll = rnd() * total;
  for (let i = 0; i < SPECIES.length; i++) { roll -= weights[i]; if (roll <= 0) return SPECIES[i]; }
  return SPECIES[0];
}
function startBite() {
  S.phase = 'bite';
  S.biteWindow = 0.85 + tier('lamp') * 0.14;
  S.pending = chooseSpecies();
  sfx.bite(); say('BITE! Strike now — SPACE or click!');
}
function strike() {
  if (S.phase === 'bite') {
    const sp = S.pending;
    const kg = rr(sp.weight[0], sp.weight[1]);
    S.hooked = { sp, kg, value: Math.round(sp.value * (0.7 + kg / sp.weight[1] * 0.8) * sellBonus()) };
    S.phase = 'fighting'; S.tension = 34; S.distance = clamp((S.bobber.x - DOCK_X) / 9, 26, 100);
    S.fightClock = 0; S.surge = rr(1.2, 2.6);
    say(`Hooked — something ${sp.fight > 0.8 ? 'heavy' : 'lively'} is on! Hold to reel, release to ease the line.`);
  } else if (S.phase === 'waiting') {
    say('Too soon — you lifted the lure clean out of the water.');
    endCast();
  }
}
function endCast() { S.bobber = null; S.hooked = null; S.phase = S.clock >= 22 ? 'dayend' : 'ready'; if (S.phase === 'dayend') openPanel('log'); }
function landFish() {
  const { sp, kg, value } = S.hooked;
  S.coins += value; S.dayCoins += value;
  S.log.unshift({ day: S.day, time: fmtClock(), name: sp.name, kg: kg.toFixed(2), value });
  S.collection[sp.id] = (S.collection[sp.id] || 0) + 1;
  S.catchCard = { sp, kg, value, until: S.t + 4.5 };
  sfx.catch(); setTimeout(() => sfx.coin(), 260);
  checkQuests(sp, kg);
  say(`Landed a ${sp.name}, ${kg.toFixed(2)} kg — sold at the market for ${value} coins. Catch #${S.log.length} in the log.`);
  S.clock += 0.14; endCast();
}
function loseFish(why) {
  sfx.snap();
  say(why === 'snap' ? 'The line snapped! Ease off when the gauge runs red.' : 'It shook the hook and melted back into the dark.');
  S.clock += 0.1; endCast();
}
function checkQuests(sp, kg) {
  const done = (id, reward, text) => {
    if (S.questDone[id]) return;
    S.questDone[id] = true; S.coins += reward; S.dayCoins += reward;
    say(`Quest complete: ${text} (+${reward} coins)`);
  };
  if (S.log.filter((e) => e.day === S.day).length >= QUESTS[0].goal) done('q1', QUESTS[0].reward, QUESTS[0].text);
  if (S.dayCoins >= QUESTS[1].goal) done('q2', QUESTS[1].reward, QUESTS[1].text);
  if (kg >= QUESTS[2].goal) done('q3', QUESTS[2].reward, QUESTS[2].text);
}
function updateFight(dt, reeling) {
  const sp = S.hooked.sp;
  S.fightClock += dt; S.surge -= dt;
  const surging = S.surge < 0.55;
  if (S.surge <= 0) S.surge = rr(1.4, 3.0) / sp.fight;
  const pull = sp.fight * (surging ? 30 : 11) * (0.8 + S.hooked.kg / 8);
  if (reeling) {
    S.distance -= dt * (13 - sp.fight * 4.5);
    S.tension += dt * (pull + 16 - tier('rod') * 3);
    if (Math.floor(S.fightClock * 9) !== Math.floor((S.fightClock - dt) * 9)) sfx.reel();
  } else {
    S.distance += dt * sp.fight * 3.2;
    S.tension -= dt * 42;
  }
  S.tension = clamp(S.tension + dt * pull * 0.35, 0, tensionCeiling() + 30);
  if (S.tension >= tensionCeiling()) return loseFish('snap');
  if (S.distance <= 0) return landFish();
  if (S.distance > 118) return loseFish('escape');
}

// ---- painting the dock at dusk ---------------------------------------------
function skyGradient() {
  const dusk = clamp((S.clock - 17) / 5, 0, 1);
  const g = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  g.addColorStop(0, dusk > 0.6 ? '#16283e' : '#2c4a63');
  g.addColorStop(0.55, dusk > 0.6 ? '#31455e' : '#7d8aa0');
  g.addColorStop(1, dusk > 0.6 ? '#8a5a44' : '#e8a56b');
  return g;
}
function drawSky() {
  ctx.fillStyle = skyGradient(); ctx.fillRect(0, 0, W, WATER_Y);
  // moon + first stars
  ctx.fillStyle = '#f4ead2'; ctx.beginPath(); ctx.arc(1115, 86, 30, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(44,74,99,.55)'; ctx.beginPath(); ctx.arc(1100, 76, 26, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,244,214,.8)';
  for (let i = 0; i < 46; i++) {
    const x = (i * 173) % W, y = (i * 97) % 210;
    if ((i + Math.floor(S.t * 2)) % 5) ctx.fillRect(x, y, 2, 2);
  }
  // far shore, pagoda silhouette, market lanterns
  ctx.fillStyle = '#22384a';
  ctx.beginPath(); ctx.moveTo(0, WATER_Y);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, WATER_Y - 26 - 22 * Math.sin(x / 190 + 1.2));
  ctx.lineTo(W, WATER_Y); ctx.fill();
  ctx.fillStyle = '#182b3a';
  ctx.fillRect(952, 196, 54, 96); ctx.fillRect(962, 150, 34, 52);
  for (const [x, y, w] of [[936, 198, 86], [946, 152, 66], [958, 112, 42]]) {
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w / 2, y - 18); ctx.lineTo(x + w, y); ctx.fill();
  }
  for (let i = 0; i < 9; i++) {
    const x = 700 + i * 62, y = 292 + Math.sin(i * 2.1) * 7;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 34);
    glow.addColorStop(0, 'rgba(255,190,90,.85)'); glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 34, 0, 6.29); ctx.fill();
    ctx.fillStyle = i % 2 ? '#c94f38' : '#e8a53f';
    ctx.beginPath(); ctx.ellipse(x, y, 9, 12, 0, 0, 6.29); ctx.fill();
  }
  if (S.weather.id === 'drizzle') {
    ctx.strokeStyle = 'rgba(190,215,240,.35)'; ctx.lineWidth = 1;
    for (let i = 0; i < 70; i++) {
      const x = (i * 137 + S.t * 260) % W, y = (i * 89 + S.t * 520) % H;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 13); ctx.stroke();
    }
  }
}
function drawWater() {
  const g = ctx.createLinearGradient(0, WATER_Y, 0, H);
  g.addColorStop(0, '#2e5a66'); g.addColorStop(0.35, '#1d4250'); g.addColorStop(1, '#0e2733');
  ctx.fillStyle = g; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  ctx.fillStyle = S.weather.tint; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // lantern reflections
  for (let i = 0; i < 9; i++) {
    const x = 700 + i * 62;
    ctx.fillStyle = 'rgba(255,176,84,.16)';
    for (let j = 0; j < 7; j++) ctx.fillRect(x - 14 + Math.sin(S.t * 2 + j) * 5, WATER_Y + 8 + j * 15, 28 - j * 3, 3);
  }
  // depth bands the player learns to read
  ctx.font = '12px Georgia'; ctx.fillStyle = 'rgba(220,238,240,.5)';
  ctx.fillText('reeds', 430, WATER_Y + 26); ctx.fillText('open water', 760, WATER_Y + 26); ctx.fillText('deep channel', 1080, WATER_Y + 26);
  // surface sparkle
  ctx.strokeStyle = 'rgba(255,226,170,.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const x = (i * 211 + Math.sin(S.t * 1.4 + i) * 18 + W) % W;
    ctx.beginPath(); ctx.moveTo(x, WATER_Y + 3 + (i % 4) * 5); ctx.lineTo(x + 22, WATER_Y + 3 + (i % 4) * 5); ctx.stroke();
  }
  // reeds + lily pads on the left shallows
  ctx.strokeStyle = '#3f6b4a'; ctx.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    const x = 356 + i * 13, sway = Math.sin(S.t * 1.3 + i) * 5;
    ctx.beginPath(); ctx.moveTo(x, WATER_Y + 44); ctx.quadraticCurveTo(x + sway, WATER_Y - 18, x + sway * 1.6, WATER_Y - 44 - (i % 4) * 9); ctx.stroke();
  }
  ctx.fillStyle = '#477a52';
  for (const [x, y, r] of [[560, 392, 26], [626, 420, 19], [500, 438, 15]]) {
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.36, 0.2, 0.5, 5.9); ctx.fill();
  }
  ctx.fillStyle = '#e8a7bf'; ctx.beginPath(); ctx.arc(560, 384, 7, 0, 6.29); ctx.fill();
}
function drawFishShape(x, y, len, sp, dir, wiggle, alpha = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); ctx.globalAlpha = alpha;
  const wob = Math.sin(wiggle) * len * 0.06;
  ctx.fillStyle = sp.fin; // tail
  ctx.beginPath(); ctx.moveTo(-len * 0.42, 0); ctx.lineTo(-len * 0.72, -len * 0.3 + wob);
  ctx.lineTo(-len * 0.66, 0); ctx.lineTo(-len * 0.72, len * 0.3 + wob); ctx.fill();
  ctx.fillStyle = sp.body; // body
  ctx.beginPath(); ctx.ellipse(0, 0, len * 0.5, len * 0.24, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = sp.stripe;
  ctx.beginPath(); ctx.ellipse(len * 0.08, -len * 0.05, len * 0.3, len * 0.1, -0.15, 0, 6.29); ctx.fill();
  ctx.fillStyle = sp.fin; // dorsal + pectoral fins
  ctx.beginPath(); ctx.moveTo(-len * 0.12, -len * 0.2); ctx.lineTo(len * 0.14, -len * 0.42); ctx.lineTo(len * 0.26, -len * 0.16); ctx.fill();
  ctx.beginPath(); ctx.moveTo(len * 0.05, len * 0.14); ctx.lineTo(-len * 0.12, len * 0.36 + wob); ctx.lineTo(len * 0.22, len * 0.2); ctx.fill();
  ctx.fillStyle = '#10202a'; ctx.beginPath(); ctx.arc(len * 0.34, -len * 0.06, Math.max(2, len * 0.045), 0, 6.29); ctx.fill();
  if (sp.id === 'koi' || sp.id === 'moth') { // lantern glow
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, len * 0.9);
    glow.addColorStop(0, 'rgba(255,205,110,.4)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, len * 0.9, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}
function drawFish() {
  for (const f of fish) {
    const y = WATER_Y + 34 + f.depth * (H - WATER_Y - 90) + Math.sin(S.t * 1.6 + f.phase) * 6;
    drawFishShape(f.x, y, 46 * f.size, f.sp, f.dir, S.t * 7 + f.phase, 0.92);
  }
  // the hooked fish, on the line, fighting at the surface
  if (S.phase === 'fighting' && S.hooked) {
    const x = DOCK_X + 130 + S.distance * 8.4;
    const y = WATER_Y + 26 + Math.abs(Math.sin(S.t * 5)) * 20;
    drawFishShape(x, y, 92, S.hooked.sp, -1, S.t * 13);
    ctx.strokeStyle = 'rgba(240,250,250,.75)'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath(); ctx.ellipse(x, WATER_Y + 8, 26 + i * 15 + Math.sin(S.t * 6 + i) * 4, 6 + i * 2.4, 0, 0, 6.29); ctx.stroke();
    }
    ctx.fillStyle = '#f3e9d2'; ctx.font = 'bold 17px Georgia'; ctx.textAlign = 'center';
    ctx.fillText(`${S.hooked.sp.name} · ${S.hooked.kg.toFixed(2)} kg`, x, y - 58); ctx.textAlign = 'left';
  }
}

function drawDockAndFisher() {
  // dock planks + posts
  ctx.fillStyle = '#5a4030'; ctx.fillRect(0, DOCK_Y, 360, 16);
  ctx.fillStyle = '#6d4f39';
  for (let x = 6; x < 356; x += 44) ctx.fillRect(x, DOCK_Y, 38, 5);
  ctx.fillStyle = '#46301f';
  for (const x of [36, 168, 322]) ctx.fillRect(x, DOCK_Y + 12, 14, 130);
  // bucket with the day's catch, crate, coiled rope
  ctx.fillStyle = '#7d8a90'; ctx.beginPath();
  ctx.moveTo(96, DOCK_Y - 34); ctx.lineTo(142, DOCK_Y - 34); ctx.lineTo(136, DOCK_Y); ctx.lineTo(102, DOCK_Y); ctx.fill();
  if (S.log.length) drawFishShape(119, DOCK_Y - 38, 44, SPECIES.find((s) => s.name === S.log[0].name) || SPECIES[1], 1, 2);
  ctx.fillStyle = '#f3e9d2'; ctx.font = 'bold 14px Georgia';
  ctx.fillText(`catch ×${S.log.filter((e) => e.day === S.day).length}`, 88, DOCK_Y - 48);
  ctx.strokeStyle = '#c8a86a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(196, DOCK_Y - 6, 26, 8, 0, 0, 6.29); ctx.stroke();
  // fisher: coat, hat, arms to the rod
  const fx = DOCK_X, fy = DOCK_Y;
  ctx.strokeStyle = '#2c3e4a'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(fx - 4, fy - 62); ctx.lineTo(fx - 14, fy - 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(fx + 8, fy - 62); ctx.lineTo(fx + 20, fy - 2); ctx.stroke();
  ctx.fillStyle = '#31566b'; ctx.beginPath(); // coat
  ctx.moveTo(fx - 24, fy - 58); ctx.quadraticCurveTo(fx - 28, fy - 122, fx, fy - 128);
  ctx.quadraticCurveTo(fx + 28, fy - 122, fx + 24, fy - 58); ctx.fill();
  ctx.fillStyle = '#c94f38'; ctx.fillRect(fx - 24, fy - 72, 48, 9); // sash
  ctx.fillStyle = '#e8b98d'; ctx.beginPath(); ctx.arc(fx + 2, fy - 142, 17, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#d9b96a'; ctx.beginPath(); ctx.ellipse(fx + 2, fy - 154, 34, 8, -0.06, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.ellipse(fx + 2, fy - 160, 18, 11, 0, 3.14, 6.29); ctx.fill();
  const tip = rodTip();
  ctx.strokeStyle = '#e8b98d'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(fx + 16, fy - 112); ctx.lineTo(fx + 62, fy - 96); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(fx + 12, fy - 104); ctx.lineTo(fx + 48, fy - 84); ctx.stroke();
  // rod, bending with power / tension
  ctx.strokeStyle = '#3a2c1e'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(fx + 34, fy - 78);
  ctx.quadraticCurveTo(fx + 96, fy - 150, tip.x, tip.y); ctx.stroke();
  ctx.fillStyle = '#c8a86a'; ctx.beginPath(); ctx.arc(fx + 52, fy - 88, 9, 0, 6.29); ctx.fill();
  // dock lantern on a post
  const lx = 330, ly = DOCK_Y - 96;
  ctx.strokeStyle = '#46301f'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(lx, DOCK_Y); ctx.lineTo(lx, ly - 22); ctx.lineTo(lx - 26, ly - 22); ctx.stroke();
  const glow = ctx.createRadialGradient(lx - 30, ly, 3, lx - 30, ly, 86);
  glow.addColorStop(0, 'rgba(255,196,96,.75)'); glow.addColorStop(1, 'rgba(255,196,96,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx - 30, ly, 86, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#e8a53f'; ctx.beginPath(); ctx.ellipse(lx - 30, ly, 13, 17, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#8a5a24'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(lx - 30, ly, 13, 17, 0, 0, 6.29); ctx.stroke();
}
function drawLineAndBobber() {
  const tip = rodTip();
  let end = null;
  if (S.bobber) end = { x: S.bobber.x, y: S.bobber.y };
  if (S.phase === 'fighting') end = { x: DOCK_X + 130 + S.distance * 8.4 - 30, y: WATER_Y + 30 };
  if (!end) { // idle lure dangling
    end = { x: tip.x + Math.sin(S.t * 1.8) * 7, y: tip.y + 58 };
  }
  const sag = S.phase === 'fighting' ? 6 : 42;
  ctx.strokeStyle = 'rgba(245,240,220,.9)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + end.x) / 2, Math.max(tip.y, end.y) + sag, end.x, end.y); ctx.stroke();
  if (S.bobber && S.phase !== 'fighting') {
    const b = S.bobber;
    const dip = S.phase === 'bite' ? 13 : Math.sin(S.t * 3.2) * 3;
    if (b.landed) {
      ctx.strokeStyle = 'rgba(240,250,250,.65)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.ellipse(b.x, WATER_Y + 7, 16 + i * 15 + Math.sin(S.t * 4 + i) * 3, 4 + i * 2, 0, 0, 6.29); ctx.stroke();
      }
      // lure sinking to its depth, fish drifting toward it
      const ly = WATER_Y + 20 + S.lureDepth * (H - WATER_Y - 110);
      ctx.strokeStyle = 'rgba(245,240,220,.45)';
      ctx.beginPath(); ctx.moveTo(b.x, WATER_Y + 8); ctx.lineTo(b.x, ly); ctx.stroke();
      ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(b.x, ly, 5, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = '#c94f38'; ctx.beginPath(); ctx.arc(b.x, b.y + dip, 9, 3.14, 6.29); ctx.fill();
    ctx.fillStyle = '#f4ead2'; ctx.beginPath(); ctx.arc(b.x, b.y + dip, 9, 0, 3.14); ctx.fill();
    if (S.phase === 'bite') {
      ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 44px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('!', b.x, b.y - 34 + Math.sin(S.t * 18) * 4); ctx.textAlign = 'left';
    }
  }
}
function drawGauges() {
  const x = 440, y = 640, w = 560;
  ctx.fillStyle = 'rgba(13,30,40,.82)';
  ctx.beginPath(); ctx.roundRect(x - 18, y - 44, w + 36, 76, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(232,196,132,.5)'; ctx.stroke();
  ctx.font = 'bold 15px Georgia'; ctx.fillStyle = '#f3e9d2';
  if (S.phase === 'charging' || S.phase === 'ready') {
    ctx.fillText(S.phase === 'charging' ? 'CAST POWER — release to throw' : 'Hold SPACE / mouse to charge · mouse aims · L log · B shop', x, y - 18);
    ctx.fillStyle = '#274b5c'; ctx.fillRect(x, y - 8, w, 16);
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#7fa39a'); grad.addColorStop(0.65, '#e8a53f'); grad.addColorStop(1, '#c94f38');
    ctx.fillStyle = grad; ctx.fillRect(x, y - 8, w * S.power / 100, 16);
    ctx.fillStyle = '#f3e9d2'; ctx.fillText('reeds', x + 30, y + 24); ctx.fillText('open water', x + 250, y + 24); ctx.fillText('deep channel', x + 452, y + 24);
  } else if (S.phase === 'fighting') {
    ctx.fillText('LINE TENSION — hold to reel, release in the red', x, y - 18);
    ctx.fillStyle = '#274b5c'; ctx.fillRect(x, y - 8, w, 16);
    ctx.fillStyle = '#5f9e6e'; ctx.fillRect(x, y - 8, w * 0.62, 16);
    ctx.fillStyle = '#e8a53f'; ctx.fillRect(x + w * 0.62, y - 8, w * 0.22, 16);
    ctx.fillStyle = '#c94f38'; ctx.fillRect(x + w * 0.84, y - 8, w * 0.16, 16);
    const tx = x + w * clamp(S.tension / tensionCeiling(), 0, 1);
    ctx.fillStyle = '#fff'; ctx.fillRect(tx - 3, y - 14, 6, 28);
    ctx.fillStyle = '#f3e9d2';
    ctx.fillText(`distance ${Math.max(0, S.distance).toFixed(0)} m`, x, y + 24);
    ctx.fillText(`tension ${S.tension.toFixed(0)} / ${tensionCeiling()}`, x + 300, y + 24);
  } else {
    ctx.fillText(S.message, x, y - 14);
    ctx.fillStyle = '#b9cdd4'; ctx.font = '14px Georgia';
    ctx.fillText(S.phase === 'bite' ? 'Strike now!' : S.phase === 'waiting' ? 'Waiting… the fish are circling the lure.' : 'L catch log · B night-market shop · M sound', x, y + 16);
  }
}
function drawCatchCard() {
  if (!S.catchCard || S.t > S.catchCard.until) return;
  const { sp, kg, value } = S.catchCard;
  ctx.fillStyle = 'rgba(16,34,45,.93)';
  ctx.beginPath(); ctx.roundRect(430, 120, 420, 168, 16); ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 27px Georgia'; ctx.textAlign = 'center';
  ctx.fillText(`Caught: ${sp.name}`, 640, 158);
  drawFishShape(640, 214, 132, sp, 1, S.t * 8);
  ctx.fillStyle = '#f3e9d2'; ctx.font = '18px Georgia';
  ctx.fillText(`${kg.toFixed(2)} kg · sold for ${value} coins · catch #${S.log.length}`, 640, 262);
  ctx.textAlign = 'left';
}
function drawTitle() {
  ctx.fillStyle = 'rgba(243,233,210,.95)'; ctx.font = 'bold 30px Georgia';
  ctx.fillText('Lantern Tide', 36, 128);
  ctx.font = 'italic 15px Georgia'; ctx.fillStyle = '#cfdde2';
  ctx.fillText('the night market catch', 38, 150);
}

// ---- HUD, catch log and night-market shop ----------------------------------
function renderHud() {
  const today = S.log.filter((e) => e.day === S.day);
  const kg = today.reduce((a, e) => a + Number(e.kg), 0);
  hudEl.innerHTML = `
    <div class="hud-card"><b>Day ${S.day} · ${fmtClock()}</b> <span class="small">${S.weather.name} · market bell 22:00</span><br>
    <span class="small">${S.message}</span></div>
    <div class="hud-card"><b>${S.coins} coins</b> <span class="small">today +${S.dayCoins}</span><br>
    <span class="small">catch ${today.length} fish · ${kg.toFixed(2)} kg · lure: ${lure().name}</span></div>`;
}
function openPanel(kind) { S.panel = kind; renderPanel(); }
function closePanel() { S.panel = null; panelEl.hidden = true; }
function renderPanel() {
  if (!S.panel) { panelEl.hidden = true; return; }
  panelEl.hidden = false;
  if (S.panel === 'log') {
    const rows = S.log.slice(0, 9).map((e) =>
      `<tr><td>Day ${e.day} ${e.time}</td><td>${e.name}</td><td>${e.kg} kg</td><td>${e.value}c</td></tr>`).join('');
    const coll = SPECIES.map((sp) => `${sp.name} ×${S.collection[sp.id] || 0}`).join(' · ');
    const quests = QUESTS.map((q) => `${S.questDone[q.id] ? '✓' : '○'} ${q.text} (+${q.reward}c)`).join('<br>');
    panelEl.innerHTML = `<h2>Catch Log — what the day was worth</h2>
      <p>${S.phase === 'dayend' ? 'The market bell has rung. The stallholders weigh the bucket by lantern light.' : 'Every fish counted, weighed and priced before it reaches the stall.'}</p>
      <table><tr><th>When</th><th>Fish</th><th>Weight</th><th>Sold</th></tr>${rows || '<tr><td colspan="4">No fish yet — the bucket is still honest.</td></tr>'}</table>
      <p class="total">Day ${S.day} total: ${S.dayCoins} coins · ${S.log.filter((e) => e.day === S.day).length} fish · purse ${S.coins} coins</p>
      <h3>Collection</h3><p>${coll}</p><h3>Market quests</h3><p>${quests}</p>
      ${S.phase === 'dayend' ? '<button id="nextday">Start day ' + (S.day + 1) + '</button>' : '<button id="closep">Back to the dock (L)</button>'}`;
    const nd = document.getElementById('nextday');
    if (nd) nd.onclick = nextDay;
    const cp = document.getElementById('closep');
    if (cp) cp.onclick = closePanel;
  } else {
    const lureBtns = LURES.map((l) => {
      const owned = S.ownedLures[l.id];
      return `<button data-lure="${l.id}" class="${S.lure === l.id ? 'on' : ''}" ${!owned && S.coins < l.cost ? 'disabled' : ''}>
        ${l.name}${owned ? (S.lure === l.id ? ' · tied on' : ' · tie on') : ` · ${l.cost}c`}</button>`;
    }).join('');
    const upBtns = UPGRADES.map((u) => {
      const t = tier(u.id), maxed = t >= 3, cost = maxed ? 0 : u.tiers[t + 1];
      return `<p><b>${u.name}</b> ${'●'.repeat(t)}${'○'.repeat(3 - t)}<br><span>${u.note}</span><br>
        <button data-up="${u.id}" ${maxed || S.coins < cost ? 'disabled' : ''}>${maxed ? 'Best the market sells' : `Upgrade · ${cost}c`}</button></p>`;
    }).join('');
    panelEl.innerHTML = `<h2>Night Market Stall</h2>
      <p>Purse: <b>${S.coins} coins</b>. Lures choose the depth; gear decides what you can land.</p>
      <h3>Lures</h3>${lureBtns}<p>${lure().note}</p>
      <h3>Gear</h3>${upBtns}
      <button id="closep">Back to the dock (B)</button>`;
    panelEl.querySelectorAll('[data-lure]').forEach((b) => b.onclick = () => {
      const l = LURES.find((x) => x.id === b.dataset.lure);
      if (!S.ownedLures[l.id]) { S.coins -= l.cost; S.ownedLures[l.id] = true; sfx.coin(); }
      S.lure = l.id; say(`${l.name} tied on. ${l.note}`); renderPanel(); renderHud();
    });
    panelEl.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => {
      const u = UPGRADES.find((x) => x.id === b.dataset.up);
      S.coins -= u.tiers[tier(u.id) + 1]; S.tiers[u.id]++; sfx.coin();
      say(`${u.name} upgraded. ${u.note}`); renderPanel(); renderHud();
    });
    document.getElementById('closep').onclick = closePanel;
  }
}
function nextDay() {
  S.day++; S.clock = 17.2; S.dayCoins = 0; S.phase = 'ready';
  S.weather = pick(WEATHER); closePanel();
  say(`Day ${S.day}, ${S.weather.name.toLowerCase()}. The lanterns are lit again.`);
  renderHud();
}

// ---- input ------------------------------------------------------------------
let holding = false;
function press() {
  if (S.panel) return;
  holding = true;
  if (S.phase === 'ready') startCharge();
  else if (S.phase === 'bite' || S.phase === 'waiting') strike();
}
function release() {
  holding = false;
  if (S.phase === 'charging') releaseCast();
}
canvas.addEventListener('pointerdown', press);
window.addEventListener('pointerup', release);
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  const mx = (e.clientX - r.left) / r.width * W, my = (e.clientY - r.top) / r.height * H;
  const tip = rodTip();
  S.aim = clamp(Math.atan2(my - tip.y, Math.max(60, mx - tip.x)), -1.25, -0.18);
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space') { e.preventDefault(); press(); }
  if (e.code === 'KeyL') S.panel === 'log' ? closePanel() : openPanel('log');
  if (e.code === 'KeyB') S.panel === 'shop' ? closePanel() : openPanel('shop');
  if (e.code === 'KeyM') { S.muted = !S.muted; say(S.muted ? 'Sound off.' : 'Sound on.'); renderHud(); }
  if (e.code === 'ArrowLeft') S.aim = clamp(S.aim - 0.05, -1.25, -0.18);
  if (e.code === 'ArrowRight') S.aim = clamp(S.aim + 0.05, -1.25, -0.18);
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space') release(); });

// ---- simulation -------------------------------------------------------------
function update(dt) {
  S.t += dt;
  for (const f of fish) {
    f.x += f.dir * f.speed * dt;
    if (S.bobber && S.bobber.landed && (S.phase === 'waiting' || S.phase === 'bite')) {
      const lureY = WATER_Y + 20 + S.lureDepth * (H - WATER_Y - 110);
      const fy = WATER_Y + 34 + f.depth * (H - WATER_Y - 90);
      if (Math.abs(fy - lureY) < 90 && Math.abs(f.x - S.bobber.x) < 260) {
        f.dir = f.x < S.bobber.x ? 1 : -1;
        f.x += f.dir * 34 * dt;
      }
    }
    if (f.x < 330) f.dir = 1;
    if (f.x > 1260) f.dir = -1;
  }
  if (S.phase === 'charging') {
    S.power += S.powerDir * dt * 78;
    if (S.power >= 100) { S.power = 100; S.powerDir = -1; }
    if (S.power <= 0) { S.power = 0; S.powerDir = 1; }
  } else if (S.phase === 'flying' && S.bobber) {
    const b = S.bobber;
    b.vy += 620 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y >= WATER_Y && b.vy > 0) landBobber();
  } else if (S.phase === 'waiting') {
    S.biteTimer -= dt;
    if (S.biteTimer <= 0) startBite();
  } else if (S.phase === 'bite') {
    S.biteWindow -= dt;
    if (S.biteWindow <= 0) { say('It spat the lure and left. The bobber settles, innocent.'); endCast(); }
  } else if (S.phase === 'fighting') {
    updateFight(dt, holding);
  }
  renderHud();
}
function draw() {
  drawSky(); drawWater(); drawFish(); drawDockAndFisher(); drawLineAndBobber();
  drawTitle(); drawCatchCard(); drawGauges();
}

// ---- screenshot staging: real game states, seeded ---------------------------
function stageShot() {
  if (!SHOT) return;
  S.coins = 186; S.dayCoins = 142;
  S.log = [
    { day: 1, time: '19:04', name: 'Lantern Koi', kg: '2.41', value: 38 },
    { day: 1, time: '18:37', name: 'Copper Perch', kg: '1.18', value: 14 },
    { day: 1, time: '18:02', name: 'Moon Mothfish', kg: '0.86', value: 52 },
    { day: 1, time: '17:41', name: 'Paper Minnow', kg: '0.32', value: 4 },
  ];
  S.collection = { koi: 1, perch: 1, moth: 1, minnow: 1 };
  if (SHOT === 'cast') {
    S.clock = 18.4; S.bobber = { x: 838, y: WATER_Y + 4, landed: true, ripple: 1 };
    S.lureDepth = 0.45; S.phase = 'waiting'; S.biteTimer = 99;
    say('Lure down in open water. Watch the bobber — strike the instant it dives.');
  } else if (SHOT === 'fight') {
    S.clock = 19.1; S.phase = 'fighting';
    S.hooked = { sp: SPECIES[2], kg: 2.41, value: 38 };
    S.distance = 46; S.tension = 71;
    say('Hooked — a Lantern Koi is on! Hold to reel, release to ease the line.');
  } else if (SHOT === 'log') {
    S.clock = 21.6; S.catchCard = { sp: SPECIES[2], kg: 2.41, value: 38, until: 1e9 };
    openPanel('log'); say('Landed a Lantern Koi, 2.41 kg — sold for 38 coins. Catch #4 in the log.');
  } else if (SHOT === 'shop') {
    S.clock = 20.2; S.ownedLures = { crumb: true, spoon: true, glow: true };
    S.lure = 'glow'; S.tiers = { rod: 1, line: 1, box: 0, lamp: 1 };
    S.bobber = { x: 720, y: WATER_Y + 4, landed: true, ripple: 1 };
    S.lureDepth = 0.3; S.phase = 'waiting'; S.biteTimer = 99;
    openPanel('shop'); say('Glow Moth tied on. A patient light for koi and moon mothfish.');
  }
  S.t = 12.5;
}
stageShot();
renderHud(); renderPanel();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!SHOT) update(dt); else { S.t += dt * 0.25; }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
