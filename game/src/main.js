// Dawn Mail Run — Pelita Archipelago
// A complete original flight game: pilot the mail seaplane "Pelita" at first light,
// thread twelve glowing harbour rings over a volcanic archipelago, dodge gust fronts
// and island peaks, then put her down gently on the lighthouse runway before the
// morning post boat leaves. Pure canvas software-3D, no libraries, no network.
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize); resize();

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const wrapAngle = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}

// ---------- the archipelago ----------
// Islands are gaussian humps; one is a steep volcano with a glowing crater.
const ISLANDS = [
  { x: 0,     z: 700,   r: 520, h: 46,  name: 'Pelita Harbour' },   // home island + runway
  { x: -950,  z: 1500,  r: 620, h: 150, name: 'Gunung Api', volcano: true },
  { x: 1050,  z: 1650,  r: 560, h: 82,  name: 'Turtleback' },
  { x: -420,  z: 2550,  r: 700, h: 104, name: 'Frangipani' },
  { x: 1250,  z: 2900,  r: 640, h: 66,  name: 'Coconut Cay' },
  { x: -1500, z: 3300,  r: 760, h: 128, name: 'Widow Peak' },
  { x: 350,   z: 3750,  r: 820, h: 92,  name: 'Market Island' },
  { x: 1750,  z: 4300,  r: 700, h: 118, name: 'Sail Rock' },
  { x: -900,  z: 4700,  r: 900, h: 74,  name: 'Low Lantern' },
  { x: 500,   z: 5450,  r: 980, h: 138, name: 'Far Meridian' },
  { x: -2100, z: 900,   r: 640, h: 58,  name: 'West Reef' },
  { x: 2300,  z: 700,   r: 720, h: 70,  name: 'East Reef' },
];
const RUNWAY = { x: 0, z: 700, heading: 0, length: 560, width: 64 }; // runs north on Pelita Harbour

function terrainHeight(x, z) {
  let h = -14;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d2 = (dx * dx + dz * dz) / (isle.r * isle.r);
    if (d2 > 4) continue;
    let v = isle.h * Math.exp(-d2 * 1.65);
    if (isle.volcano) v += 120 * Math.exp(-d2 * 7.5) - 26 * Math.exp(-d2 * 60); // cone + crater dip
    h = Math.max(h, v - 12);
  }
  if (h > -6) h += (smoothNoise(x / 190, z / 190) - 0.5) * 22 * clamp(h / 60, 0, 1)
                 + (smoothNoise(x / 55, z / 55) - 0.5) * 5 * clamp(h / 40, 0, 1);
  // Flatten the runway strip so a landing is fair.
  const rx = Math.abs(x - RUNWAY.x), rz = Math.abs(z - RUNWAY.z);
  if (rx < 150 && rz < 430) {
    const t = clamp(1 - Math.max(rx / 150, rz / 430), 0, 1);
    h = lerp(h, 7, Math.min(1, t * 2.2));
  }
  return h;
}

// The mail course: twelve rings threading the islands, then home to the runway.
const COURSE = [
  [0, 150, 1350], [-520, 185, 1850], [-980, 265, 2350], [-430, 205, 2850],
  [420, 165, 3050], [1180, 195, 3300], [760, 250, 3950], [-60, 215, 4200],
  [-880, 185, 4550], [-380, 240, 5150], [520, 205, 5350], [240, 150, 4600],
];
const rings = COURSE.map((c, i) => {
  const prev = COURSE[Math.max(0, i - 1)], next = COURSE[Math.min(COURSE.length - 1, i + 1)];
  const dx = next[0] - prev[0], dz = next[2] - prev[2], m = Math.hypot(dx, dz) || 1;
  return { x: c[0], y: c[1], z: c[2], dx: dx / m, dz: dz / m, r: 46, done: false, id: i + 1 };
});

// Deterministic scenery: palms, houses, boats, clouds, birds.
const trees = [], houses = [], boats = [], clouds = [];
for (let i = 0; i < 2600 && trees.length < 520; i++) {
  const isle = ISLANDS[Math.floor(hash(i, 7) * ISLANDS.length)];
  const a = hash(i, 11) * TAU, d = Math.sqrt(hash(i, 13)) * isle.r * 0.92;
  const x = isle.x + Math.cos(a) * d, z = isle.z + Math.sin(a) * d;
  const y = terrainHeight(x, z);
  if (y > 4 && y < 95) trees.push({ x, y, z, s: 0.7 + hash(i, 17) * 0.9, lean: hash(i, 19) - 0.5 });
}
for (let i = 0; i < 90; i++) {
  const isle = ISLANDS[i % 4 === 0 ? 0 : 2 + (i % 8)];
  const a = hash(i, 23) * TAU, d = isle.r * (0.35 + hash(i, 29) * 0.45);
  const x = isle.x + Math.cos(a) * d, z = isle.z + Math.sin(a) * d, y = terrainHeight(x, z);
  if (y > 3 && y < 55 && Math.abs(x) > 90) houses.push({ x, y, z, hue: hash(i, 31), rot: hash(i, 37) * TAU });
}
for (let i = 0; i < 26; i++) {
  const x = (hash(i, 41) - 0.5) * 5200, z = 300 + hash(i, 43) * 5400;
  if (terrainHeight(x, z) < -4) boats.push({ x, z, rot: hash(i, 47) * TAU, sail: hash(i, 53) > 0.4 });
}
for (let i = 0; i < 70; i++) clouds.push({
  x: (hash(i, 59) - 0.5) * 7000, y: 330 + hash(i, 61) * 260, z: hash(i, 67) * 7000 - 600,
  s: 90 + hash(i, 71) * 190, drift: 1.5 + hash(i, 73) * 3,
});

// ---------- state ----------
const plane = { x: 0, y: 150, z: 250, heading: 0, pitch: 0.02, roll: 0, speed: 62, throttle: 0.72, vy: 0 };
const game = {
  mode: SHOT ? 'play' : 'title', // title | play | paused | won | crashed | help
  score: 0, combo: 0, bestCombo: 0, ringIndex: 0, timeLeft: 300, elapsed: 0,
  hull: 100, message: '', messageT: 0, popups: [], camera: 'chase',
  wind: 4, windDir: 0.7, gust: 0, landed: false, muted: false, shake: 0,
  mailDelivered: 0, nearMisses: 0,
};
const keys = {};
let mouseSteer = null, particles = [], tGlobal = 0, lastTs = 0;

function resetGame() {
  plane.x = 0; plane.y = 150; plane.z = 250; plane.heading = 0;
  plane.pitch = 0.02; plane.roll = 0; plane.speed = 62; plane.throttle = 0.72; plane.vy = 0;
  game.score = 0; game.combo = 0; game.bestCombo = 0; game.ringIndex = 0;
  game.timeLeft = 300; game.elapsed = 0; game.hull = 100; game.landed = false;
  game.mailDelivered = 0; game.nearMisses = 0; game.popups = []; particles = [];
  rings.forEach(r => r.done = false);
  say('Thread the gold ring — the post boat sails in five minutes!');
}
function say(text) { game.message = text; game.messageT = 4.2; statusEl.textContent = text; }
function popup(text, color) { game.popups.push({ text, color: color || '#ffe9a8', t: 0 }); }

// Screenshot presets: real gameplay states, posed for the cover shots.
function poseShot() {
  if (SHOT === '1') { // chase view, gold ring + harbour ahead at dawn
    plane.x = -60; plane.y = 172; plane.z = 600; plane.heading = 0.06; plane.roll = -0.16;
    plane.pitch = 0.03; plane.speed = 68; game.camera = 'chase'; game.ringIndex = 0;
    game.score = 1250; game.combo = 2; game.elapsed = 38; game.timeLeft = 262;
  } else if (SHOT === '2') { // cockpit view toward the volcano
    plane.x = -150; plane.y = 268; plane.z = 1520; plane.heading = -1.18; plane.roll = 0.18;
    plane.pitch = 0.04; plane.speed = 74; game.camera = 'cockpit'; game.ringIndex = 1;
    rings[0].done = true; game.score = 2100; game.combo = 2;
    game.elapsed = 96; game.timeLeft = 204;
  } else if (SHOT === '3') { // banking home over the harbour, runway + lighthouse ahead
    plane.x = 230; plane.y = 128; plane.z = -260; plane.heading = -0.24; plane.roll = -0.30;
    plane.pitch = -0.04; plane.speed = 58; game.camera = 'chase'; game.ringIndex = 12;
    rings.forEach(r => r.done = true); game.score = 9850; game.combo = 6;
    game.elapsed = 231; game.timeLeft = 69; game.mailDelivered = 12;
  } else if (SHOT === '4') { // low over the sea, spray off the floats, boats below
    plane.x = 620; plane.y = 46; plane.z = 2280; plane.heading = 0.5; plane.roll = 0.3;
    plane.pitch = 0.06; plane.speed = 82; game.camera = 'chase'; game.ringIndex = 4;
    rings.slice(0, 4).forEach(r => r.done = true); game.score = 5600; game.combo = 4;
    game.elapsed = 150; game.timeLeft = 150;
  }
  if (SHOT) { game.mode = 'play'; say(game.ringIndex >= 12 ? 'All mail delivered — bring her home to the runway!' : 'Ring ' + (game.ringIndex + 1) + ' of 12 — follow the gold beacon'); }
}

// ---------- sound (synthesised, starts on first input) ----------
let audio = null, engineOsc = null, engineGain = null, windGain = null;
function initAudio() {
  if (audio || game.muted) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = audio.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 72;
    const lp = audio.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    engineGain = audio.createGain(); engineGain.gain.value = 0.0;
    engineOsc.connect(lp).connect(engineGain).connect(audio.destination); engineOsc.start();
    const len = audio.sampleRate, buf = audio.createBuffer(1, len, audio.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = audio.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const bp = audio.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900;
    windGain = audio.createGain(); windGain.gain.value = 0.0;
    noise.connect(bp).connect(windGain).connect(audio.destination); noise.start();
  } catch (e) { audio = null; }
}
function chime(freq, dur, vol) {
  if (!audio || game.muted) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol || 0.12, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + (dur || 0.5));
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + (dur || 0.5));
}
function fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => chime(f, 0.7, 0.13), i * 130)); }

// ---------- input ----------
window.addEventListener('keydown', e => {
  keys[e.code] = true; initAudio();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'Enter' && (game.mode === 'title' || game.mode === 'won' || game.mode === 'crashed')) { resetGame(); game.mode = 'play'; }
  if (e.code === 'KeyR' && game.mode !== 'title') { resetGame(); game.mode = 'play'; }
  if (e.code === 'KeyP' && (game.mode === 'play' || game.mode === 'paused')) game.mode = game.mode === 'play' ? 'paused' : 'play';
  if (e.code === 'KeyH') game.mode = game.mode === 'help' ? 'play' : 'help';
  if (e.code === 'KeyC') { game.camera = game.camera === 'chase' ? 'cockpit' : 'chase'; say(game.camera === 'cockpit' ? 'Cockpit view' : 'Chase view'); }
  if (e.code === 'KeyM') { game.muted = !game.muted; say(game.muted ? 'Sound off' : 'Sound on'); if (!game.muted) initAudio(); }
});
window.addEventListener('keyup', e => keys[e.code] = false);
canvas.addEventListener('pointermove', e => {
  if (e.buttons) mouseSteer = { x: (e.clientX / W - 0.5) * 2, y: (e.clientY / H - 0.5) * 2 };
});
canvas.addEventListener('pointerdown', e => {
  initAudio();
  if (game.mode === 'title' || game.mode === 'won' || game.mode === 'crashed') { resetGame(); game.mode = 'play'; }
  mouseSteer = { x: (e.clientX / W - 0.5) * 2, y: (e.clientY / H - 0.5) * 2 };
});
canvas.addEventListener('pointerup', () => mouseSteer = null);

// ---------- simulation ----------
function step(dt) {
  if (game.mode !== 'play') return;
  game.elapsed += dt; game.timeLeft -= dt;
  if (game.timeLeft <= 0) { game.timeLeft = 0; game.mode = 'crashed'; say('The post boat sailed without you.'); return; }
  game.messageT = Math.max(0, game.messageT - dt);
  game.shake = Math.max(0, game.shake - dt * 2.2);
  game.popups = game.popups.filter(p => (p.t += dt) < 1.8);

  // Gust fronts wander with time and altitude.
  game.gust = Math.sin(game.elapsed * 0.35) * Math.sin(game.elapsed * 0.13 + 2) * 7;
  game.wind = 4 + Math.abs(game.gust);

  // Controls: roll banks into a turn, pitch climbs/dives, throttle sets power.
  let rollIn = 0, pitchIn = 0;
  if (keys.ArrowLeft || keys.KeyA) rollIn -= 1;
  if (keys.ArrowRight || keys.KeyD) rollIn += 1;
  if (keys.ArrowUp || keys.KeyW) pitchIn -= 1;    // push nose down, like a stick
  if (keys.ArrowDown || keys.KeyS) pitchIn += 1;  // pull back to climb
  if (mouseSteer) { rollIn += mouseSteer.x * 1.4; pitchIn += -mouseSteer.y * 1.2; }
  if (keys.ShiftLeft || keys.ShiftRight || keys.Equal) plane.throttle = clamp(plane.throttle + dt * 0.55, 0, 1);
  if (keys.ControlLeft || keys.ControlRight || keys.Minus) plane.throttle = clamp(plane.throttle - dt * 0.55, 0, 1);
  if (keys.Space) plane.throttle = clamp(plane.throttle + dt * 0.9, 0, 1);

  const targetRoll = clamp(rollIn, -1, 1) * 1.05;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 3.2);
  plane.pitch = clamp(plane.pitch + pitchIn * dt * 0.85 - plane.pitch * dt * 0.55, -0.62, 0.62);
  plane.heading = wrapAngle(plane.heading + Math.sin(plane.roll) * dt * 0.85 * clamp(plane.speed / 60, 0.5, 1.3));

  // Energy: engine vs drag vs gravity along the flight path; stall below 34 kt-ish.
  const thrust = plane.throttle * 26;
  const drag = 0.0042 * plane.speed * plane.speed + Math.abs(plane.roll) * 3.2;
  plane.speed = clamp(plane.speed + (thrust - drag - Math.sin(plane.pitch) * 30) * dt, 12, 118);
  const stalled = plane.speed < 34;
  const liftSink = stalled ? -16 : 0;
  plane.vy = Math.sin(plane.pitch) * plane.speed * 0.92 + liftSink + game.gust * 0.35;
  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  plane.x += (fx * plane.speed * Math.cos(plane.pitch) + Math.sin(game.windDir) * game.wind * 0.35) * dt;
  plane.z += (fz * plane.speed * Math.cos(plane.pitch) + Math.cos(game.windDir) * game.wind * 0.35) * dt;
  plane.y += plane.vy * dt;
  plane.y = Math.min(plane.y, 620);
  if (stalled && game.messageT <= 0) say('STALL — nose down, add power!');

  // Exhaust puffs + float spray when skimming the sea.
  if (Math.random() < 0.75) particles.push({ x: plane.x - fx * 14, y: plane.y - 1, z: plane.z - fz * 14, vx: -fx * 6, vy: 1.5, vz: -fz * 6, t: 0, kind: 'puff' });
  const ground = terrainHeight(plane.x, plane.z);
  if (plane.y < 16 && ground < 0 && plane.speed > 40)
    for (let i = 0; i < 3; i++) particles.push({ x: plane.x + (Math.random() - 0.5) * 16, y: 1, z: plane.z + (Math.random() - 0.5) * 16, vx: -fx * 14, vy: 7 + Math.random() * 6, vz: -fz * 14, t: 0, kind: 'spray' });
  particles = particles.filter(p => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; return p.t < 1.4; });

  // Ring capture: pass within the hoop of the current ring.
  const ring = rings[game.ringIndex];
  if (ring) {
    const dx = plane.x - ring.x, dy = plane.y - ring.y, dz = plane.z - ring.z;
    const along = dx * ring.dx + dz * ring.dz;
    const radial = Math.hypot(dx - ring.dx * along, dy, dz - ring.dz * along);
    if (Math.abs(along) < 26 && radial < ring.r) {
      ring.done = true; game.ringIndex++; game.mailDelivered++;
      game.combo++; game.bestCombo = Math.max(game.bestCombo, game.combo);
      const centreBonus = Math.round((1 - radial / ring.r) * 250);
      const gained = 500 + centreBonus + game.combo * 60 + Math.round(plane.speed);
      game.score += gained;
      popup('+' + gained + (centreBonus > 180 ? '  DEAD CENTRE!' : '  Ring ' + ring.id + ' delivered'), '#ffe9a8');
      chime(660 + game.combo * 60, 0.55, 0.13); setTimeout(() => chime(990 + game.combo * 60, 0.5, 0.1), 90);
      burst(ring.x, ring.y, ring.z, 'spark');
      if (game.ringIndex >= rings.length) { say('All twelve delivered — land on the harbour runway to finish!'); fanfare(); }
      else say('Ring ' + (game.ringIndex + 1) + ' of 12 ahead — ' + ISLANDS[Math.min(ISLANDS.length - 1, game.ringIndex)].name + ' bearing');
    } else if (Math.abs(along) < 10 && radial >= ring.r && radial < ring.r + 34) {
      game.nearMisses++; game.combo = 0; popup('So close — circle back!', '#ffb3a0'); chime(220, 0.4, 0.1);
    }
  }

  // Landing / crashing.
  const onRunway = Math.abs(plane.x - RUNWAY.x) < RUNWAY.width && Math.abs(plane.z - RUNWAY.z) < RUNWAY.length / 2;
  const deckY = onRunway ? 8 : Math.max(ground, 0);
  if (plane.y <= deckY + 4) {
    const gentle = plane.vy > -9 && plane.speed < 52 && Math.abs(plane.roll) < 0.35;
    if (onRunway && gentle && game.ringIndex >= rings.length) {
      game.landed = true; game.mode = 'won';
      game.score += Math.round(game.timeLeft) * 12 + Math.round(game.hull) * 8;
      say('Touchdown! The morning post is away.'); fanfare();
    } else if (onRunway && gentle) {
      plane.y = deckY + 4; plane.vy = 0; plane.speed = Math.max(plane.speed - dt * 22, 0);
      if (game.messageT <= 0) say('Not yet — ' + (rings.length - game.ringIndex) + ' rings still carry mail. Throttle up and climb!');
      if (plane.speed > 46) plane.y += dt * 9; // rotate back into the air
    } else if (ground < 0 && gentle && plane.speed < 44) {
      plane.y = 4; plane.vy = 0; plane.speed = Math.max(plane.speed - dt * 14, 0); // floatplane water landing
      if (game.messageT <= 0) say('Down on the floats. Full throttle to take off again.');
      if (plane.speed > 44) plane.y += dt * 8;
    } else {
      game.hull -= 46; game.shake = 1; game.combo = 0; chime(90, 0.8, 0.2);
      burst(plane.x, plane.y, plane.z, 'spray');
      if (game.hull <= 0) { game.mode = 'crashed'; say(ground < 0 ? 'She nosed into the swell.' : 'She clipped the island.'); }
      else { plane.y = deckY + 42; plane.pitch = 0.14; plane.speed = Math.max(plane.speed, 52); say('Hard knock! Hull ' + Math.round(game.hull) + '% — climb away!'); }
    }
  }
  if (audio && engineGain) {
    const on = game.mode === 'play' && !game.muted;
    engineOsc.frequency.value = 46 + plane.throttle * 68 + plane.speed * 0.22;
    engineGain.gain.value = on ? 0.028 + plane.throttle * 0.05 : 0;
    windGain.gain.value = on ? clamp((plane.speed - 30) / 900, 0, 0.09) : 0;
  }
}
function burst(x, y, z, kind) {
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * TAU, s = 8 + Math.random() * 26;
    particles.push({ x, y, z, vx: Math.cos(a) * s, vy: (Math.random() - 0.3) * 22, vz: Math.sin(a) * s, t: 0, kind });
  }
}

// ---------- 3D projection ----------
let cam = { x: 0, y: 0, z: 0 };
function updateCamera() {
  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  if (game.camera === 'cockpit') { cam.x = plane.x + fx * 6; cam.y = plane.y + 4.5; cam.z = plane.z + fz * 6; }
  else { cam.x = plane.x - fx * 92; cam.y = plane.y + 27; cam.z = plane.z - fz * 92; }
}
function project(x, y, z) {
  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  const rx = fz, rz = -fx; // right vector
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  let cx = dx * rx + dz * rz;
  let cz = dx * fx + dz * fz;
  let cy = dy;
  // pitch the world opposite the nose, then bank it opposite the roll
  const cp = Math.cos(-plane.pitch * 0.82), sp = Math.sin(-plane.pitch * 0.82);
  const y2 = cy * cp - cz * sp, z2 = cy * sp + cz * cp; cy = y2; cz = z2;
  if (cz < 6) return null;
  const focal = H * 1.12;
  let sx = cx / cz * focal, sy = -cy / cz * focal;
  const cr = Math.cos(-plane.roll * 0.72), sr = Math.sin(-plane.roll * 0.72);
  const bx = sx * cr - sy * sr, by = sx * sr + sy * cr;
  const shakeX = game.shake ? (Math.random() - 0.5) * game.shake * 14 : 0;
  const shakeY = game.shake ? (Math.random() - 0.5) * game.shake * 14 : 0;
  return { x: W / 2 + bx + shakeX, y: H * 0.46 + by + shakeY, z: cz, s: focal / cz };
}
function poly(points, fill, stroke) {
  ctx.beginPath();
  points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}

// ---------- scenery rendering ----------
function drawSky() {
  // The sky itself is the clock: deep dawn blue warms to full morning gold
  // as the five minutes burn down, so urgency is visible without reading numbers.
  const dayT = SHOT ? 0.35 : clamp(game.elapsed / 300, 0, 1);
  const mix = (a, b) => 'rgb(' + a.map((v, i) => Math.round(lerp(v, b[i], dayT))).join(',') + ')';
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, mix([30, 58, 102], [62, 128, 186]));
  g.addColorStop(0.34, mix([110, 112, 164], [140, 184, 220]));
  g.addColorStop(0.52, mix([232, 144, 124], [250, 196, 140]));
  g.addColorStop(0.62, mix([247, 196, 137], [255, 226, 170]));
  g.addColorStop(1, mix([44, 93, 116], [52, 120, 148]));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun low in the east (heading 90°) with a halo; fades as you turn away.
  const sunAz = Math.PI / 2, rel = wrapAngle(sunAz - plane.heading);
  if (Math.abs(rel) < 1.5) {
    const sx = W / 2 + Math.tan(rel) * H * 1.12;
    const sy = H * 0.46 - Math.tan(0.055 - plane.pitch * 0.82) * H * 1.12;
    const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.55);
    halo.addColorStop(0, 'rgba(255,236,190,0.95)'); halo.addColorStop(0.12, 'rgba(255,196,130,0.55)');
    halo.addColorStop(1, 'rgba(255,170,110,0)');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(sx, sy, H * 0.045, 0, TAU); ctx.fillStyle = '#fff3d0'; ctx.fill();
  }
  // Early stars overhead + distant bird skeins.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 70; i++) {
    const x = hash(i, 3) * W, y = hash(i, 5) * H * 0.3;
    ctx.globalAlpha = 0.25 + hash(i, 9) * 0.6; ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(40,45,70,0.8)'; ctx.lineWidth = 1.6;
  for (let flock = 0; flock < 3; flock++) {
    const bx = ((tGlobal * (14 + flock * 5) + flock * 420) % (W + 300)) - 150;
    const by = H * (0.16 + flock * 0.07) + Math.sin(tGlobal + flock) * 8;
    for (let i = 0; i < 7; i++) {
      const ox = (i % 4) * 20 - Math.floor(i / 4) * 12, oy = Math.abs(i - 3) * 6;
      const flap = Math.sin(tGlobal * 7 + i) * 4;
      ctx.beginPath();
      ctx.moveTo(bx + ox - 8, by + oy - flap); ctx.quadraticCurveTo(bx + ox, by + oy + 3, bx + ox + 8, by + oy - flap);
      ctx.stroke();
    }
  }
}

function terrainColor(h, slope, x, z, dist) {
  const n = hash(Math.floor(x / 45), Math.floor(z / 45));
  let r, g, b;
  if (h < 1.5) { // sea, dawn-lit with sparkle
    const sparkle = smoothNoise(x / 130 + tGlobal * 0.35, z / 130) * 22;
    r = 26 + sparkle; g = 92 + sparkle; b = 122 + sparkle;
  } else if (h < 6) { r = 232; g = 205; b = 150; }              // wet sand
  else if (h < 26) { r = 96 + n * 14; g = 156 + n * 14; b = 78; } // meadow
  else if (h < 70) { r = 48 + n * 12; g = 118 + n * 16; b = 62; } // jungle
  else if (h < 130) { r = 104; g = 96; b = 84; }                  // rock
  else { r = 128; g = 112; b = 104; }                             // ash cone
  const shade = clamp(1 - slope * 0.55, 0.55, 1.08);
  const fog = clamp(dist / 2600, 0, 0.72);
  r = lerp(r * shade, 240, fog); g = lerp(g * shade, 178, fog); b = lerp(b * shade, 152, fog);
  return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
}

function drawTerrain() {
  const step = 48, range = 1150;
  const cx = Math.round(plane.x / step) * step, cz = Math.round(plane.z / step) * step;
  const quads = [];
  for (let gx = cx - range; gx < cx + range; gx += step) {
    for (let gz = cz - range; gz < cz + range; gz += step) {
      const corners = [[gx, gz], [gx + step, gz], [gx + step, gz + step], [gx, gz + step]];
      const pts = [], hs = [];
      let ok = true, zSum = 0;
      for (const [x, z] of corners) {
        const h = Math.max(terrainHeight(x, z), 0); hs.push(h);
        const p = project(x, h, z);
        if (!p) { ok = false; break; }
        pts.push(p); zSum += p.z;
      }
      if (!ok || zSum / 4 > 3000) continue;
      quads.push({ pts, h: (hs[0] + hs[1] + hs[2] + hs[3]) / 4, slope: Math.max(...hs) - Math.min(...hs), x: gx, z: gz, d: zSum / 4 });
    }
  }
  quads.sort((a, b) => b.d - a.d);
  for (const q of quads) poly(q.pts, terrainColor(q.h, q.slope / step, q.x, q.z, q.d));
}

function drawRunwayAndHarbour() {
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2, y = 8.4;
  const c = [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]].map(([dx, dz]) => project(RUNWAY.x + dx, y, RUNWAY.z + dz));
  if (c.every(Boolean)) {
    poly(c, '#3d4148');
    // centreline dashes + threshold bars + edge lights
    for (let i = -5; i <= 5; i++) {
      const a = project(RUNWAY.x, y + 0.2, RUNWAY.z + i * 48 - 14), b = project(RUNWAY.x, y + 0.2, RUNWAY.z + i * 48 + 14);
      if (a && b) { ctx.strokeStyle = '#f5efdc'; ctx.lineWidth = Math.max(1, a.s * 2.2); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    for (let i = 0; i <= 10; i++) {
      for (const side of [-1, 1]) {
        const p = project(RUNWAY.x + side * (hw + 5), y + 1, RUNWAY.z - hl + i * (RUNWAY.length / 10));
        if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.4, p.s * 1.5), 0, TAU); ctx.fillStyle = i % 2 ? '#ffd76a' : '#8ef2ff'; ctx.fill(); }
      }
    }
    const num = project(RUNWAY.x, y + 0.3, RUNWAY.z - hl + 46);
    if (num && num.s > 0.35) { ctx.fillStyle = '#f5efdc'; ctx.font = 'bold ' + Math.round(30 * num.s) + 'px Georgia'; ctx.textAlign = 'center'; ctx.fillText('07', num.x, num.y); }
  }
  // Lighthouse on the point, beam sweeping the dawn.
  const lh = project(190, terrainHeight(190, 1080), 1080);
  if (lh) {
    const s = lh.s, topY = lh.y - 86 * s;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#e8e2d2' : '#c8433c';
      const w0 = (13 - i * 1.6) * s, w1 = (13 - (i + 1) * 1.6) * s;
      poly([{ x: lh.x - w0, y: lh.y - i * 19 * s }, { x: lh.x + w0, y: lh.y - i * 19 * s },
            { x: lh.x + w1, y: lh.y - (i + 1) * 19 * s }, { x: lh.x - w1, y: lh.y - (i + 1) * 19 * s }], ctx.fillStyle);
    }
    ctx.fillStyle = '#2c3242'; ctx.fillRect(lh.x - 8 * s, topY - 4 * s, 16 * s, 12 * s);
    const beamA = tGlobal * 0.7;
    const beam = ctx.createLinearGradient(lh.x, topY, lh.x + Math.cos(beamA) * 340 * s, topY + Math.sin(beamA) * 60 * s);
    beam.addColorStop(0, 'rgba(255,240,180,0.5)'); beam.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = beam;
    ctx.beginPath(); ctx.moveTo(lh.x, topY);
    ctx.lineTo(lh.x + Math.cos(beamA) * 340 * s, topY + Math.sin(beamA) * 60 * s - 26 * s);
    ctx.lineTo(lh.x + Math.cos(beamA) * 340 * s, topY + Math.sin(beamA) * 60 * s + 26 * s);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(lh.x, topY, Math.max(2, 6 * s), 0, TAU); ctx.fillStyle = '#fff2bb'; ctx.fill();
  }
  // Volcano crater glow + smoke column.
  const crater = project(-950, terrainHeight(-950, 1500) + 4, 1500);
  if (crater) {
    const glow = ctx.createRadialGradient(crater.x, crater.y, 1, crater.x, crater.y, 60 * crater.s);
    glow.addColorStop(0, 'rgba(255,150,60,0.85)'); glow.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(crater.x, crater.y, 60 * crater.s, 0, TAU); ctx.fill();
    for (let i = 0; i < 7; i++) {
      const rise = ((tGlobal * 9 + i * 26) % 180);
      ctx.beginPath();
      ctx.arc(crater.x + Math.sin(tGlobal * 0.6 + i) * 12 * crater.s + rise * 0.22 * crater.s,
              crater.y - rise * crater.s, (12 + rise * 0.16) * crater.s, 0, TAU);
      ctx.fillStyle = 'rgba(235,228,232,' + (0.34 - rise / 620) + ')'; ctx.fill();
    }
  }
}

function drawScenery() {
  const items = [];
  for (const t of trees) { const p = project(t.x, t.y, t.z); if (p && p.z < 2100) items.push({ p, kind: 'tree', o: t }); }
  for (const h of houses) { const p = project(h.x, h.y, h.z); if (p && p.z < 2100) items.push({ p, kind: 'house', o: h }); }
  for (const b of boats) { const p = project(b.x, 0, b.z); if (p && p.z < 2300) items.push({ p, kind: 'boat', o: b }); }
  items.sort((a, b) => b.p.z - a.p.z);
  for (const { p, kind, o } of items) {
    const s = p.s;
    if (kind === 'tree') {
      const hgt = 30 * o.s * s;
      ctx.strokeStyle = '#6d4c33'; ctx.lineWidth = Math.max(1, 2.4 * s);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(p.x + o.lean * 14 * s, p.y - hgt * 0.6, p.x + o.lean * 22 * s, p.y - hgt); ctx.stroke();
      ctx.strokeStyle = '#2e7d46'; ctx.lineWidth = Math.max(1, 2 * s);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * TAU + o.lean;
        ctx.beginPath(); ctx.moveTo(p.x + o.lean * 22 * s, p.y - hgt);
        ctx.quadraticCurveTo(p.x + o.lean * 22 * s + Math.cos(a) * 17 * s, p.y - hgt - 7 * s,
                             p.x + o.lean * 22 * s + Math.cos(a) * 24 * s, p.y - hgt + 6 * s);
        ctx.stroke();
      }
    } else if (kind === 'house') {
      const w = 26 * s, h = 15 * s;
      ctx.fillStyle = ['#f2e3c2', '#e8b4a0', '#bcd6e8', '#f6d8a8'][Math.floor(o.hue * 4)];
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      poly([{ x: p.x - w * 0.62, y: p.y - h }, { x: p.x + w * 0.62, y: p.y - h }, { x: p.x, y: p.y - h - 11 * s }], '#a5503c');
      ctx.fillStyle = 'rgba(255,214,110,0.95)';
      ctx.fillRect(p.x - w * 0.28, p.y - h * 0.66, Math.max(1.5, 4 * s), Math.max(1.5, 5 * s));
      ctx.fillRect(p.x + w * 0.14, p.y - h * 0.66, Math.max(1.5, 4 * s), Math.max(1.5, 5 * s));
    } else {
      const w = 30 * s;
      poly([{ x: p.x - w / 2, y: p.y }, { x: p.x + w / 2, y: p.y }, { x: p.x + w * 0.32, y: p.y + 7 * s }, { x: p.x - w * 0.32, y: p.y + 7 * s }], '#7a4a30');
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = Math.max(1, 1.6 * s);
      ctx.beginPath(); ctx.moveTo(p.x - w * 0.7, p.y + 9 * s); ctx.lineTo(p.x + w * 0.7, p.y + 9 * s); ctx.stroke();
      if (o.sail) {
        ctx.strokeStyle = '#5a4030'; ctx.lineWidth = Math.max(1, 2 * s);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 34 * s); ctx.stroke();
        poly([{ x: p.x, y: p.y - 34 * s }, { x: p.x, y: p.y - 3 * s }, { x: p.x + 19 * s, y: p.y - 3 * s }], '#fdf6e3');
        poly([{ x: p.x, y: p.y - 30 * s }, { x: p.x, y: p.y - 3 * s }, { x: p.x - 13 * s, y: p.y - 3 * s }], '#f3c969');
      }
    }
  }
  // Clouds drift and wrap around the course.
  for (const c of clouds) {
    const x = c.x + ((tGlobal * c.drift) % 400);
    const p = project(x, c.y, c.z);
    if (!p || p.z > 3400) continue;
    const w = c.s * p.s;
    ctx.fillStyle = 'rgba(255,238,228,0.82)';
    for (const [ox, oy, r] of [[-0.5, 0.08, 0.42], [0, -0.1, 0.55], [0.5, 0.06, 0.4], [0.18, 0.16, 0.46]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * w, p.y + oy * w * 0.4, r * w, r * w * 0.36, 0, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(247,180,150,0.35)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.14, w * 0.72, w * 0.16, 0, 0, TAU); ctx.fill();
  }
}

function drawRings() {
  const sorted = rings.map(r => ({ r, p: project(r.x, r.y, r.z) })).filter(o => o.p).sort((a, b) => b.p.z - a.p.z);
  for (const { r, p } of sorted) {
    const isNext = rings[game.ringIndex] === r;
    const right = { x: r.dz, z: -r.dx };
    const pts = [];
    for (let i = 0; i <= 36; i++) {
      const a = i / 36 * TAU;
      const q = project(r.x + right.x * Math.cos(a) * r.r, r.y + Math.sin(a) * r.r, r.z + right.z * Math.cos(a) * r.r);
      if (!q) { pts.length = 0; break; }
      pts.push(q);
    }
    if (!pts.length) continue;
    const pulse = isNext ? 1 + Math.sin(tGlobal * 4.5) * 0.16 : 1;
    const layers = r.done ? [[7, 'rgba(120,230,170,0.35)']]
      : isNext ? [[16 * pulse, 'rgba(255,170,40,0.30)'], [8 * pulse, 'rgba(255,205,70,0.85)'], [3.4, '#fff3c4']]
      : [[9, 'rgba(90,200,255,0.30)'], [4.5, 'rgba(150,225,255,0.85)'], [2, '#eaf9ff']];
    for (const [wdt, col] of layers) {
      ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
      ctx.closePath(); ctx.strokeStyle = col; ctx.lineWidth = clamp(wdt * p.s * 1.5, 1, 17); ctx.stroke();
    }
    // Orbiting mail sparkles + number pennant on the next ring.
    if (isNext) {
      for (let i = 0; i < 10; i++) {
        const a = tGlobal * 1.8 + i / 10 * TAU;
        const q = project(r.x + right.x * Math.cos(a) * (r.r + 9), r.y + Math.sin(a) * (r.r + 9), r.z + right.z * Math.cos(a) * (r.r + 9));
        if (q) { ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1.6, 3.4 * q.s), 0, TAU); ctx.fillStyle = '#ffe9a8'; ctx.fill(); }
      }
      const top = project(r.x, r.y + r.r + 14, r.z);
      if (top) {
        ctx.fillStyle = '#c8433c';
        poly([{ x: top.x, y: top.y }, { x: top.x + 44 * top.s + 18, y: top.y + 9 }, { x: top.x, y: top.y + 18 }], '#c8433c');
        ctx.fillStyle = '#fff7e0'; ctx.font = 'bold 13px Georgia'; ctx.textAlign = 'left';
        ctx.fillText('MAIL ' + r.id, top.x + 5, top.y + 14);
      }
      // Beacon column so the target reads from far away.
      const base = project(r.x, 0, r.z), apex = project(r.x, r.y + r.r + 130, r.z);
      if (base && apex) {
        const grad = ctx.createLinearGradient(0, apex.y, 0, base.y);
        grad.addColorStop(0, 'rgba(255,205,90,0)'); grad.addColorStop(1, 'rgba(255,205,90,0.34)');
        ctx.fillStyle = grad;
        const bw = Math.max(2, 11 * p.s);
        ctx.fillRect(p.x - bw / 2, apex.y, bw, base.y - apex.y);
      }
    }
  }
  // Final approach hoops over the runway once the mail is done.
  if (game.ringIndex >= rings.length) {
    for (let i = 0; i < 4; i++) {
      const z = RUNWAY.z - 520 + i * 130, y = 74 - i * 15;
      const p = project(RUNWAY.x, y, z);
      if (!p) continue;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 34 * p.s * 2, 34 * p.s * 2, 0, 0, TAU);
      ctx.strokeStyle = 'rgba(140,255,190,0.9)'; ctx.lineWidth = Math.max(1.5, 5 * p.s); ctx.stroke();
    }
  }
}

function drawSpeedStreaks() {
  // Wind streaks past the canopy sell the airspeed, thicker in a dive.
  const intensity = clamp((plane.speed - 52) / 66, 0, 1);
  if (intensity <= 0.02) return;
  ctx.strokeStyle = 'rgba(255,246,230,' + (0.10 + intensity * 0.30) + ')';
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const seed = hash(i, Math.floor(tGlobal * 3));
    const angle = seed * TAU;
    const radius = (0.30 + hash(i, 99) * 0.62) * Math.max(W, H) * 0.5;
    const x = W / 2 + Math.cos(angle) * radius;
    const y = H * 0.46 + Math.sin(angle) * radius * 0.72;
    const len = 14 + intensity * 54 * hash(i, 7);
    ctx.lineWidth = 1 + intensity * 2.2;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len * 0.72); ctx.stroke();
  }
  // A dotted ribbon of mail-sparkles curves from the nose toward the next ring.
  const target = rings[game.ringIndex];
  if (target) {
    for (let i = 1; i <= 14; i++) {
      const t = i / 15;
      const x = lerp(plane.x, target.x, t);
      const y = lerp(plane.y, target.y, t) + Math.sin(t * Math.PI) * 16;
      const z = lerp(plane.z, target.z, t);
      const p = project(x, y, z);
      if (!p) continue;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, (2.6 - t) * p.s * 1.6), 0, TAU);
      ctx.fillStyle = 'rgba(255,215,106,' + (0.75 - t * 0.45) + ')'; ctx.fill();
    }
  }
}

function drawParticles() {
  for (const p of particles) {
    const q = project(p.x, p.y, p.z);
    if (!q) continue;
    const fade = 1 - p.t / 1.4;
    if (p.kind === 'spark') { ctx.fillStyle = 'rgba(255,220,120,' + fade + ')'; }
    else if (p.kind === 'spray') { ctx.fillStyle = 'rgba(220,245,255,' + fade * 0.9 + ')'; }
    else { ctx.fillStyle = 'rgba(240,238,240,' + fade * 0.4 + ')'; }
    ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1, (p.kind === 'puff' ? 5 + p.t * 9 : 3.2) * q.s), 0, TAU); ctx.fill();
  }
}

// ---------- the seaplane (chase view) ----------
function drawPlane() {
  if (game.camera === 'cockpit') return;
  const cx = W / 2, cy = H * 0.60 + Math.sin(tGlobal * 2.1) * 3;
  const s = Math.min(W, H) / 640;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(plane.roll * 0.62);
  ctx.scale(s, s);
  // Tail feathers behind the fuselage.
  poly([{ x: -8, y: -6 }, { x: -64, y: -38 }, { x: -58, y: -8 }, { x: -10, y: 6 }], '#b23a34');
  poly([{ x: 8, y: -6 }, { x: 64, y: -38 }, { x: 58, y: -8 }, { x: 10, y: 6 }], '#c8433c');
  poly([{ x: -4, y: -14 }, { x: 0, y: -58 }, { x: 9, y: -56 }, { x: 7, y: -10 }], '#8c2f2b');
  ctx.fillStyle = '#f6d8a8'; ctx.font = 'bold 13px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('✉', 1, -34);
  // Main wing with red tips and lit navigation lamps.
  const wingGrad = ctx.createLinearGradient(-230, 0, 230, 0);
  wingGrad.addColorStop(0, '#a5503c'); wingGrad.addColorStop(0.14, '#e8dcc0');
  wingGrad.addColorStop(0.5, '#f7efdb'); wingGrad.addColorStop(0.86, '#e8dcc0'); wingGrad.addColorStop(1, '#a5503c');
  poly([{ x: -232, y: -26 }, { x: -196, y: -44 }, { x: 196, y: -44 }, { x: 232, y: -26 },
        { x: 210, y: -6 }, { x: -210, y: -6 }], wingGrad);
  ctx.strokeStyle = 'rgba(120,90,60,0.55)'; ctx.lineWidth = 1.6;
  for (const x of [-160, -105, -52, 52, 105, 160]) { ctx.beginPath(); ctx.moveTo(x, -43); ctx.lineTo(x * 1.06, -8); ctx.stroke(); }
  ctx.fillStyle = '#c8433c'; ctx.font = 'bold 17px Georgia';
  ctx.fillText('PELITA', -128, -22); ctx.fillText('POST', 128, -22);
  const blink = Math.sin(tGlobal * 6) > 0.2;
  ctx.beginPath(); ctx.arc(-228, -24, 6, 0, TAU); ctx.fillStyle = blink ? '#ff5a4e' : '#7a2a24'; ctx.fill();
  ctx.beginPath(); ctx.arc(228, -24, 6, 0, TAU); ctx.fillStyle = blink ? '#59ff9a' : '#1f6b42'; ctx.fill();
  // Fuselage: cream hull, teal cheatline, glass canopy with the pilot's scarf.
  const hull = ctx.createLinearGradient(0, -46, 0, 74);
  hull.addColorStop(0, '#fdf6e3'); hull.addColorStop(0.55, '#f0dfba'); hull.addColorStop(1, '#c9a877');
  ctx.beginPath(); ctx.ellipse(0, 8, 40, 66, 0, 0, TAU); ctx.fillStyle = hull; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 26, 40, 48, 0, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.strokeStyle = '#1f7a7d'; ctx.lineWidth = 9; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -24, 27, 30, 0, 0, TAU);
  const glass = ctx.createLinearGradient(-24, -52, 24, 4);
  glass.addColorStop(0, '#bfe9f5'); glass.addColorStop(0.5, '#4d8fb5'); glass.addColorStop(1, '#274b73');
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = '#8c6a44'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -26, 11, 0, TAU); ctx.fillStyle = '#e8b48c'; ctx.fill(); // pilot
  ctx.beginPath(); ctx.arc(0, -31, 11.5, Math.PI, TAU); ctx.fillStyle = '#7a4a30'; ctx.fill(); // leather cap
  ctx.strokeStyle = '#f3c969'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(6, -18);
  ctx.quadraticCurveTo(24 + Math.sin(tGlobal * 9) * 5, -12, 34 + Math.sin(tGlobal * 9 + 1) * 7, -20 + Math.cos(tGlobal * 7) * 4);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-17, -44); ctx.quadraticCurveTo(-22, -26, -15, -8); ctx.stroke();
  // Mail sacks strapped behind the canopy.
  for (const [x, y] of [[-20, 34], [18, 38]]) {
    ctx.beginPath(); ctx.ellipse(x, y, 15, 12, 0.3, 0, TAU); ctx.fillStyle = '#b98d5f'; ctx.fill();
    ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#5a4030'; ctx.font = 'bold 11px Georgia'; ctx.fillText('✉', x, y + 4);
  }
  // Twin floats on struts.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#6d5638'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(side * 22, 44); ctx.lineTo(side * 62, 84); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 30, 20); ctx.lineTo(side * 66, 80); ctx.stroke();
    const fg = ctx.createLinearGradient(0, 78, 0, 104);
    fg.addColorStop(0, '#e8dcc0'); fg.addColorStop(1, '#a5503c');
    ctx.beginPath(); ctx.ellipse(side * 68, 92, 52, 13, side * 0.05, 0, TAU); ctx.fillStyle = fg; ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,40,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  }
  // Propeller blur in front of the nose, hinted at the edges of the hull.
  ctx.save(); ctx.translate(0, -58);
  ctx.beginPath(); ctx.ellipse(0, 0, 74, 15, 0, 0, TAU);
  ctx.fillStyle = 'rgba(60,50,45,' + (0.16 + plane.throttle * 0.2) + ')'; ctx.fill();
  const pa = tGlobal * (18 + plane.throttle * 46);
  ctx.strokeStyle = 'rgba(70,55,45,0.75)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(Math.cos(pa) * -70, Math.sin(pa) * 13); ctx.lineTo(Math.cos(pa) * 70, Math.sin(pa) * -13); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fillStyle = '#c8433c'; ctx.fill();
  ctx.restore();
  ctx.restore();
}

// ---------- instruments & HUD ----------
function gauge(x, y, r, label, value01, text, needleColor) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  const face = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.15, x, y, r);
  face.addColorStop(0, '#2e3d55'); face.addColorStop(1, '#101826');
  ctx.fillStyle = face; ctx.fill();
  ctx.strokeStyle = '#c9a877'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,233,168,0.9)'; ctx.lineWidth = 1.6;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * (i % 5 === 0 ? 0.6 : 0.68), y + Math.sin(a) * r * (i % 5 === 0 ? 0.6 : 0.68));
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(value01, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = needleColor || '#ffd76a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(na) * r * 0.72, y + Math.sin(na) * r * 0.72); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fillStyle = '#e8dcc0'; ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold ' + Math.max(9, r * 0.3) + 'px Georgia'; ctx.textAlign = 'center';
  ctx.fillText(text, x, y + r * 0.52);
  ctx.fillStyle = 'rgba(220,232,245,0.85)'; ctx.font = Math.max(8, r * 0.24) + 'px Georgia';
  ctx.fillText(label, x, y - r * 0.34);
}
function attitudeGauge(x, y, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-plane.roll);
  const off = clamp(plane.pitch, -0.6, 0.6) * r * 1.1;
  ctx.fillStyle = '#5d94c4'; ctx.fillRect(-r * 1.5, -r * 1.5 + off, r * 3, r * 1.5);
  ctx.fillStyle = '#8a6a48'; ctx.fillRect(-r * 1.5, off, r * 3, r * 1.5);
  ctx.strokeStyle = '#fff3d0'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.5, off); ctx.lineTo(r * 1.5, off); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.strokeStyle = '#c9a877'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.18, y); ctx.lineTo(x, y + r * 0.14);
  ctx.lineTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.62, y); ctx.stroke();
  ctx.fillStyle = 'rgba(220,232,245,0.9)'; ctx.font = Math.max(8, r * 0.24) + 'px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y - r * 0.62);
}
function compassGauge(x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  const face = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.15, x, y, r);
  face.addColorStop(0, '#2e3d55'); face.addColorStop(1, '#101826');
  ctx.fillStyle = face; ctx.fill(); ctx.strokeStyle = '#c9a877'; ctx.lineWidth = 3; ctx.stroke();
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  ctx.textAlign = 'center';
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU - plane.heading - Math.PI / 2;
    ctx.fillStyle = i === 0 ? '#ff8a7a' : '#ffe9a8';
    ctx.font = 'bold ' + Math.max(9, r * 0.3) + 'px Georgia';
    ctx.fillText(names[i], x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66 + 4);
  }
  ctx.fillStyle = '#ffd76a';
  poly([{ x, y: y - r * 0.92 }, { x: x - 6, y: y - r * 0.68 }, { x: x + 6, y: y - r * 0.68 }], '#ffd76a');
  const hdg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold ' + Math.max(9, r * 0.3) + 'px Georgia';
  ctx.fillText(String(Math.round(hdg)).padStart(3, '0') + '°', x, y + r * 0.42);
}

function drawCockpit() {
  if (game.camera !== 'cockpit') return;
  // Windshield frame + nose + spinning prop arc.
  ctx.fillStyle = '#233044';
  poly([{ x: 0, y: 0 }, { x: W * 0.16, y: 0 }, { x: W * 0.07, y: H }, { x: 0, y: H }], '#233044');
  poly([{ x: W, y: 0 }, { x: W * 0.84, y: 0 }, { x: W * 0.93, y: H }, { x: W, y: H }], '#233044');
  ctx.fillRect(0, 0, W, H * 0.045);
  ctx.fillStyle = '#2c3a52'; ctx.fillRect(W / 2 - 7, 0, 14, H * 0.3);
  const noseY = H * 0.86;
  const ng = ctx.createLinearGradient(0, noseY - 90, 0, H);
  ng.addColorStop(0, '#c8433c'); ng.addColorStop(0.4, '#f0dfba'); ng.addColorStop(1, '#8c6a44');
  ctx.beginPath(); ctx.ellipse(W / 2, H + 30, W * 0.17, H * 0.24, 0, Math.PI, TAU); ctx.fillStyle = ng; ctx.fill();
  ctx.save(); ctx.translate(W / 2, noseY - 58);
  ctx.beginPath(); ctx.ellipse(0, 0, W * 0.21, H * 0.05, 0, 0, TAU);
  ctx.fillStyle = 'rgba(60,50,45,' + (0.13 + plane.throttle * 0.16) + ')'; ctx.fill();
  const pa = tGlobal * (18 + plane.throttle * 46);
  ctx.strokeStyle = 'rgba(70,55,45,0.7)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(Math.cos(pa) * -W * 0.2, Math.sin(pa) * H * 0.045);
  ctx.lineTo(Math.cos(pa) * W * 0.2, Math.sin(pa) * -H * 0.045); ctx.stroke();
  ctx.restore();
  // Gunsight-style mail reticle.
  ctx.strokeStyle = 'rgba(255,215,106,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.44, 26, 0, TAU); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 44, H * 0.44); ctx.lineTo(W / 2 - 14, H * 0.44);
  ctx.moveTo(W / 2 + 14, H * 0.44); ctx.lineTo(W / 2 + 44, H * 0.44);
  ctx.moveTo(W / 2, H * 0.44 - 44); ctx.lineTo(W / 2, H * 0.44 - 14);
  ctx.stroke();
}

function drawPanel() {
  const panelH = game.camera === 'cockpit' ? H * 0.30 : H * 0.185;
  const y0 = H - panelH;
  const g = ctx.createLinearGradient(0, y0, 0, H);
  g.addColorStop(0, '#3a2c20'); g.addColorStop(0.12, '#54402c'); g.addColorStop(1, '#241a12');
  ctx.fillStyle = g; ctx.fillRect(0, y0, W, panelH);
  ctx.fillStyle = '#c9a877'; ctx.fillRect(0, y0, W, 3);
  // Rivets + brass placard.
  ctx.fillStyle = '#d9bc8a';
  for (let x = 26; x < W; x += 74) { ctx.beginPath(); ctx.arc(x, y0 + 14, 3, 0, TAU); ctx.fill(); }
  const r = Math.min(panelH * 0.36, 62);
  const cy = y0 + panelH * 0.56;
  const altFt = Math.max(0, Math.round(plane.y * 6.5));
  const spdKt = Math.round(plane.speed * 1.55);
  gauge(W * 0.16, cy, r, 'AIRSPEED', plane.speed / 118, spdKt + ' kt');
  attitudeGauge(W * 0.335, cy, r);
  gauge(W * 0.51, cy, r, 'ALTIMETER', plane.y / 620, altFt + ' ft', '#8ef2ff');
  compassGauge(W * 0.685, cy, r);
  gauge(W * 0.86, cy, r, 'CLIMB', 0.5 + clamp(plane.vy / 60, -0.5, 0.5),
        (plane.vy >= 0 ? '+' : '') + Math.round(plane.vy * 22) + ' fpm', '#9dffb0');
  // Throttle quadrant + warning lamps between the dials.
  const tx = W * 0.595, ty = y0 + panelH * 0.30, th = panelH * 0.52;
  ctx.fillStyle = '#191008'; ctx.fillRect(tx - 7, ty, 14, th);
  ctx.fillStyle = '#c8433c'; ctx.fillRect(tx - 13, ty + th * (1 - plane.throttle) - 6, 26, 12);
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 10px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('THR', tx, ty - 6);
  const stall = plane.speed < 34 && game.mode === 'play';
  const lamps = [['STALL', stall, '#ff5a4e'], ['GUST', Math.abs(game.gust) > 4.5, '#ffb84e'], ['MAIL', game.ringIndex < 12, '#8ef2ff']];
  lamps.forEach(([label, on, col], i) => {
    const lx = W * 0.245 + i * 0; // stacked beside attitude dial
    const ly = y0 + panelH * (0.26 + i * 0.26);
    ctx.beginPath(); ctx.arc(lx, ly, 7, 0, TAU);
    ctx.fillStyle = on && Math.sin(tGlobal * 8) > -0.4 ? col : '#3a3f4a'; ctx.fill();
    ctx.strokeStyle = '#c9a877'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#e8dcc0'; ctx.font = 'bold 9px Georgia'; ctx.textAlign = 'left';
    ctx.fillText(label, lx + 11, ly + 3);
  });
  if (game.camera === 'cockpit') {
    // Yoke that mirrors your roll/pitch inputs.
    const yx = W / 2, yy = H - panelH * 0.16;
    ctx.save(); ctx.translate(yx, yy); ctx.rotate(plane.roll * 0.8);
    ctx.strokeStyle = '#191008'; ctx.lineWidth = 13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-86, 0); ctx.quadraticCurveTo(0, 34, 86, 0); ctx.stroke();
    ctx.strokeStyle = '#6d4c33'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(-86, 0); ctx.quadraticCurveTo(0, 34, 86, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 20, 17, 0, TAU); ctx.fillStyle = '#c8433c'; ctx.fill();
    ctx.fillStyle = '#fff7e0'; ctx.font = 'bold 15px Georgia'; ctx.textAlign = 'center'; ctx.fillText('✉', 0, 26);
    ctx.restore();
    ctx.fillStyle = '#d9bc8a'; ctx.font = 'italic 13px Georgia'; ctx.textAlign = 'center';
    ctx.fillText('“Pelita” — Royal Dawn Mail Service · est. first light', W / 2, y0 + 30);
  }
}

function drawHUD() {
  const altFt = Math.max(0, Math.round(plane.y * 6.5));
  const spdKt = Math.round(plane.speed * 1.55);
  const hdg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  // Top instrument ribbon: altitude, speed, heading always readable.
  ctx.fillStyle = 'rgba(12,22,38,0.72)';
  const bw = Math.min(W * 0.94, 980), bx = (W - bw) / 2;
  ctx.beginPath(); ctx.roundRect(bx, 12, bw, 58, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,106,0.65)'; ctx.lineWidth = 1.6; ctx.stroke();
  const cells = [
    ['ALTITUDE', altFt + ' ft'], ['SPEED', spdKt + ' kt'],
    ['HEADING', String(Math.round(hdg)).padStart(3, '0') + '°'],
    ['RINGS', Math.min(game.ringIndex, 12) + ' / 12'],
    ['SCORE', game.score.toLocaleString('en-US')],
    ['POST BOAT', Math.floor(game.timeLeft / 60) + ':' + String(Math.floor(game.timeLeft % 60)).padStart(2, '0')],
    ['WIND', Math.round(game.wind * 2.2) + ' kt'],
  ];
  cells.forEach(([label, value], i) => {
    const x = bx + bw * (i + 0.5) / cells.length;
    ctx.fillStyle = 'rgba(180,205,230,0.9)'; ctx.font = 'bold 10px Georgia'; ctx.textAlign = 'center';
    ctx.fillText(label, x, 32);
    ctx.fillStyle = label === 'POST BOAT' && game.timeLeft < 60 ? '#ff8a7a' : '#ffe9a8';
    ctx.font = 'bold 21px Georgia'; ctx.fillText(value, x, 58);
  });
  // Hull bar + combo.
  ctx.fillStyle = 'rgba(12,22,38,0.66)';
  ctx.beginPath(); ctx.roundRect(16, 84, 190, 44, 10); ctx.fill();
  ctx.fillStyle = '#dcebf5'; ctx.font = 'bold 10px Georgia'; ctx.textAlign = 'left';
  ctx.fillText('HULL', 28, 102);
  ctx.fillStyle = '#3a3f4a'; ctx.fillRect(28, 108, 166, 10);
  ctx.fillStyle = game.hull > 45 ? '#59d98c' : '#ff8a5a';
  ctx.fillRect(28, 108, 166 * clamp(game.hull / 100, 0, 1), 10);
  if (game.combo > 1) {
    ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 19px Georgia'; ctx.textAlign = 'right';
    ctx.fillText('COMBO ×' + game.combo, W - 24, 108);
  }
  // Direction arrow to the next ring (or home runway).
  const target = rings[game.ringIndex] || { x: RUNWAY.x, y: 40, z: RUNWAY.z };
  const bearing = Math.atan2(target.x - plane.x, target.z - plane.z);
  const rel = wrapAngle(bearing - plane.heading);
  const dist = Math.hypot(target.x - plane.x, target.z - plane.z);
  const ax = W / 2, ay = 104;
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel);
  ctx.fillStyle = game.ringIndex >= 12 ? '#8dffbe' : '#ffd76a';
  poly([{ x: 0, y: -17 }, { x: 10, y: 9 }, { x: 0, y: 3 }, { x: -10, y: 9 }], ctx.fillStyle);
  ctx.restore();
  ctx.fillStyle = '#fff7e0'; ctx.font = 'bold 13px Georgia'; ctx.textAlign = 'center';
  ctx.fillText((game.ringIndex >= 12 ? 'RUNWAY ' : 'RING ' + (game.ringIndex + 1) + ' · ') + Math.round(dist) + ' m', ax, ay + 34);
  // Minimap: archipelago, course, plane.
  const mw = 148, mx = W - mw - 16, my = 84;
  ctx.fillStyle = 'rgba(14,42,66,0.78)';
  ctx.beginPath(); ctx.roundRect(mx, my, mw, mw * 1.24, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,106,0.55)'; ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.roundRect(mx, my, mw, mw * 1.24, 12); ctx.clip();
  const mapX = x => mx + (x + 2600) / 5200 * mw;
  const mapY = z => my + mw * 1.24 - (z + 500) / 6400 * mw * 1.24;
  for (const isle of ISLANDS) {
    ctx.beginPath(); ctx.ellipse(mapX(isle.x), mapY(isle.z), isle.r / 5200 * mw, isle.r / 6400 * mw * 1.24, 0, 0, TAU);
    ctx.fillStyle = isle.volcano ? '#8a5a48' : '#4d8a5a'; ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,215,106,0.8)'; ctx.lineWidth = 1.6; ctx.beginPath();
  rings.forEach((r, i) => i ? ctx.lineTo(mapX(r.x), mapY(r.z)) : ctx.moveTo(mapX(r.x), mapY(r.z)));
  ctx.stroke();
  rings.forEach((r, i) => {
    ctx.beginPath(); ctx.arc(mapX(r.x), mapY(r.z), i === game.ringIndex ? 5 : 3, 0, TAU);
    ctx.fillStyle = r.done ? '#59d98c' : i === game.ringIndex ? '#ffd76a' : '#8ef2ff'; ctx.fill();
  });
  ctx.save(); ctx.translate(mapX(plane.x), mapY(plane.z)); ctx.rotate(plane.heading);
  poly([{ x: 0, y: -8 }, { x: 5, y: 6 }, { x: 0, y: 2 }, { x: -5, y: 6 }], '#ffffff');
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = '#dcebf5'; ctx.font = 'bold 9px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('PELITA ARCHIPELAGO', mx + mw / 2, my + 14);
  // Message banner + score popups.
  if (game.messageT > 0 && game.message) {
    ctx.globalAlpha = clamp(game.messageT, 0, 1);
    ctx.fillStyle = 'rgba(12,22,38,0.68)';
    const tw = ctx.measureText(game.message).width;
    ctx.font = 'italic 19px Georgia';
    const wdt = Math.min(W * 0.9, ctx.measureText(game.message).width + 44);
    ctx.beginPath(); ctx.roundRect((W - wdt) / 2, H * 0.245, wdt, 38, 19); ctx.fill();
    ctx.fillStyle = '#fff3d0'; ctx.textAlign = 'center';
    ctx.fillText(game.message, W / 2, H * 0.245 + 26);
    ctx.globalAlpha = 1;
  }
  game.popups.forEach((p, i) => {
    ctx.globalAlpha = 1 - p.t / 1.8;
    ctx.fillStyle = p.color; ctx.font = 'bold 27px Georgia'; ctx.textAlign = 'center';
    ctx.fillText(p.text, W / 2, H * 0.30 + i * 34 - p.t * 26);
    ctx.globalAlpha = 1;
  });
}

function overlayPanel(title, lines, footer) {
  ctx.fillStyle = 'rgba(8,16,30,0.55)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W * 0.86, 720), ph = Math.min(H * 0.8, 470);
  const px = (W - pw) / 2, py = (H - ph) / 2;
  const g = ctx.createLinearGradient(0, py, 0, py + ph);
  g.addColorStop(0, 'rgba(24,40,64,0.96)'); g.addColorStop(1, 'rgba(14,26,44,0.96)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 20); ctx.fill();
  ctx.strokeStyle = '#c9a877'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 44px Georgia'; ctx.textAlign = 'center';
  ctx.fillText(title, W / 2, py + 68);
  ctx.fillStyle = '#f3e9d2'; ctx.font = '18px Georgia';
  lines.forEach((line, i) => ctx.fillText(line, W / 2, py + 116 + i * 30));
  ctx.fillStyle = '#8ef2ff'; ctx.font = 'bold 19px Georgia';
  ctx.fillText(footer, W / 2, py + ph - 34);
}
function drawOverlays() {
  if (game.mode === 'title') overlayPanel('DAWN MAIL RUN', [
    'Pelita Archipelago · first light · one seaplane, twelve harbour rings.',
    'Thread every gold ring to deliver the morning post, ride the gust',
    'fronts around Gunung Api, then land gently on the lighthouse runway',
    'before the post boat sails in five minutes.',
    '',
    '← → or A/D bank · ↑ ↓ or W/S pitch (pull back to climb)',
    'Shift / Ctrl throttle · Space full power · drag mouse to steer',
    'C cockpit/chase · P pause · H help · M sound · R restart',
    'Centre hits and combos pay more. Mind the stall below 53 kt!',
  ], 'Press ENTER or click to take off ✉');
  else if (game.mode === 'help') overlayPanel('PILOT’S NOTES', [
    'Bank with ← → / A D — the turn follows the bank.',
    'Pull ↓ / S to climb, push ↑ / W to dive, like a real stick.',
    'Shift raises the throttle, Ctrl lowers it, Space is full power.',
    'Drag the mouse to steer; C swaps chase and cockpit views.',
    'Gold ring next, blue rings later, green hoops mark final approach.',
    'Water landings on the floats are safe if slow and gentle;',
    'island peaks and hard arrivals cost hull. Three knocks end the run.',
    'Land on runway 07 after ring 12 for the time-and-hull bonus.',
  ], 'Press H to return to the sky');
  else if (game.mode === 'paused') overlayPanel('HOLDING PATTERN', [
    'The dawn waits for no pilot — except this one.',
    'Score ' + game.score.toLocaleString('en-US') + ' · rings ' + Math.min(game.ringIndex, 12) + ' / 12',
  ], 'Press P to resume');
  else if (game.mode === 'won') overlayPanel('POST DELIVERED! ✉', [
    'Twelve harbours, one sunrise, every letter home.',
    'Final score: ' + game.score.toLocaleString('en-US'),
    'Best combo ×' + game.bestCombo + ' · near misses ' + game.nearMisses +
      ' · hull ' + Math.round(game.hull) + '%',
    'Time to spare: ' + Math.floor(game.timeLeft / 60) + ':' + String(Math.floor(game.timeLeft % 60)).padStart(2, '0'),
  ], 'Press ENTER to fly the dawn run again');
  else if (game.mode === 'crashed') overlayPanel('THE MAIL GOES BY BOAT…', [
    game.message || 'The run ends in the swell.',
    'Rings delivered: ' + game.mailDelivered + ' / 12 · score ' + game.score.toLocaleString('en-US'),
    'Best combo ×' + game.bestCombo + ' · near misses ' + game.nearMisses,
  ], 'Press ENTER to try the dawn run again');
}

// ---------- frame ----------
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = clamp((ts - lastTs) / 1000 || 0.016, 0.001, 0.05);
  lastTs = ts; tGlobal += dt;
  if (SHOT) { /* posed scene: gentle idle motion only */ plane.roll += Math.sin(tGlobal * 0.8) * 0.0006; }
  else step(dt);
  if (game.mode === 'title') { // slow scenic orbit behind the title
    plane.heading = Math.sin(tGlobal * 0.07) * 0.5; plane.y = 165 + Math.sin(tGlobal * 0.3) * 9;
    plane.roll = Math.cos(tGlobal * 0.07) * 0.22;
  }
  updateCamera();
  drawSky();
  drawTerrain();
  drawRunwayAndHarbour();
  drawScenery();
  drawRings();
  drawSpeedStreaks();
  drawParticles();
  drawPlane();
  drawCockpit();
  drawPanel();
  drawHUD();
  drawOverlays();
}
poseShot();
if (!SHOT) say('');
requestAnimationFrame(frame);
