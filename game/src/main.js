'use strict';
/* Ember Canyon — Sunset Ring Race.
   A complete original flight game in one static page: a hand-written canvas
   software-3D renderer (strata canyon, river, stone arch, waterfall, mesas,
   hot-air balloons), chase + cockpit cameras with lit instruments, a rival
   ghost plane, gold rings and cyan boost gates, combo scoring, stall and
   wall-strike damage with respawn, a mesa-top runway finish, minimap,
   particles, speed lines and synthesised engine / wind / chime audio.
   No libraries, no network requests, no build step. */

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const fract = v => v - Math.floor(v);
const hash = n => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);
function mixc(c1, c2, t) {
  return [Math.round(lerp(c1[0], c2[0], t)), Math.round(lerp(c1[1], c2[1], t)),
          Math.round(lerp(c1[2], c2[2], t))];
}
const css = (c, a) => a === undefined ? `rgb(${c[0]},${c[1]},${c[2]})`
                                      : `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const HAZE = [246, 150, 96];

/* ---------------- course ---------------- */
const RINGS = [];
for (let i = 0; i < 12; i++) {
  RINGS.push({
    i, z: 520 + i * 390,
    x: Math.sin(i * 1.35) * 38,
    y: 52 + Math.sin(i * 2.1 + 0.6) * 20,
    r: (i % 4 === 3) ? 21 : 26,          // every 4th gate is a boost gate
    boost: i % 4 === 3,
  });
}
const RUNWAY_Z = 5380, COURSE_END = 5920, ARCH_Z = 2620;
const canyonHalf = z => 96 + 34 * Math.sin(z * 0.0016 + 0.8) + 16 * Math.sin(z * 0.0043);
const rimY = z => 64 + 14 * Math.sin(z * 0.0011 + 2.0) + 7 * Math.sin(z * 0.005);

/* ---------------- state ---------------- */
const S = {
  mode: 'title',            // title | play | pause | crash | finish
  t: 0, raceT: 0, cam: 'chase',
  x: 0, y: 56, z: 60, vx: 0, vy: 0, bank: 0, pitch: 0,
  speed: 92, throttle: 0.72, boostT: 0,
  ring: 0, score: 0, combo: 1, bestCombo: 1, hull: 3,
  rivalZ: 260, rivalX: 10, rivalY: 58,
  msg: '', msgT: 0, popup: '', popupT: 0, shake: 0, flash: 0,
  particles: [], popups: [], keys: {}, drag: null, muted: false,
  shot: 0, stall: false, finished: false, landMsg: '',
};
let iSeed = 7;
const params = new URLSearchParams(location.search);
if (params.get('shot')) setupShot(parseInt(params.get('shot'), 10) || 1);

function reset() {
  Object.assign(S, { mode: 'play', raceT: 0, x: 0, y: 56, z: 60, vx: 0, vy: 0,
    bank: 0, pitch: 0, speed: 92, throttle: 0.72, boostT: 0, ring: 0, score: 0,
    combo: 1, bestCombo: 1, hull: 3, rivalZ: 300, msg: 'CHASE THE GOLD RINGS!',
    msgT: 3, shake: 0, flash: 0, particles: [], popups: [], finished: false });
}
function setupShot(n) {
  S.shot = n; S.mode = 'play';
  const poses = {
    1: { z: 716, x: -4, y: 50, bank: -0.30, vx: -17, speed: 128, ring: 1, score: 12450,
         combo: 4, raceT: 38.4, boostT: 1.6, cam: 'chase', rivalZ: 856,
         rivalX: 16, rivalY: 63, msg: 'RING 2 — CATCH THE RIVAL', popup: '+850  CENTRE!' },
    2: { z: 1466, x: -22, y: 55, bank: 0.20, vx: 11, speed: 104, ring: 3, score: 19800,
         combo: 5, raceT: 71.2, boostT: 0, cam: 'cockpit', rivalZ: 1608,
         rivalX: 26, rivalY: 70, msg: 'RING 4 — THREAD IT', popup: '+620' },
    3: { z: 2318, x: -8, y: 27, bank: 0.44, vx: 24, speed: 146, ring: 5, score: 31750,
         combo: 7, raceT: 104.6, boostT: 2.2, cam: 'chase', rivalZ: 2536,
         rivalX: 30, rivalY: 40, msg: 'THREAD THE STONE ARCH', popup: '+1200  COMBO x7' },
    4: { z: 5206, x: -5, y: 31, bank: -0.08, vx: -4, speed: 84, ring: 12, score: 48900,
         combo: 6, raceT: 168.9, boostT: 0, cam: 'chase', rivalZ: 5342,
         rivalX: 36, rivalY: 42, msg: 'FINAL APPROACH — RUNWAY 07', popup: 'GEAR DOWN · 84 KT' },
  };
  Object.assign(S, poses[n] || poses[1]);
  S.t = n * 1.73; S.msgT = 99; S.popupT = 99; S.hull = 3; S.throttle = 0.86;
  for (let i = 0; i < 90; i++) spawnParticle(true);
}
function spawnParticle(seed) {
  const back = seed ? hash(iSeed++) * 130 : 0;
  S.particles.push({
    x: S.x + (hash(iSeed++) - 0.5) * 7, y: S.y - 1 + (hash(iSeed++) - 0.5) * 3,
    z: S.z - back, vx: (hash(iSeed++) - 0.5) * 6, vy: -2 - hash(iSeed++) * 5,
    life: 0.5 + hash(iSeed++) * 0.9, max: 1.4, kind: S.boostT > 0 ? 'flame' : 'smoke',
  });
}

/* ---------------- audio (synthesised, starts on first input) ---------------- */
let AC = null, engOsc = null, engGain = null, windGain = null;
function audioInit() {
  if (AC || S.muted) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    engOsc = AC.createOscillator(); engOsc.type = 'sawtooth';
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    engGain = AC.createGain(); engGain.gain.value = 0.0;
    engOsc.connect(f).connect(engGain).connect(AC.destination); engOsc.start();
    const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
    const wf = AC.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 700;
    windGain = AC.createGain(); windGain.gain.value = 0.0;
    src.connect(wf).connect(windGain).connect(AC.destination); src.start();
  } catch (e) { AC = null; }
}
function chime(freq, dur, vol) {
  if (!AC || S.muted) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol || 0.16, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + (dur || 0.5));
  o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + (dur || 0.5));
}

/* ---------------- input ---------------- */
addEventListener('keydown', e => {
  audioInit();
  const k = e.key.toLowerCase();
  S.keys[k] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'enter' && S.mode !== 'play') reset();
  if (k === 'r') reset();
  if (k === 'c') S.cam = S.cam === 'chase' ? 'cockpit' : 'chase';
  if (k === 'p') S.mode = S.mode === 'pause' ? 'play' : (S.mode === 'play' ? 'pause' : S.mode);
  if (k === 'm') { S.muted = !S.muted; if (engGain) engGain.gain.value = 0; }
  if (k === 'h') { S.msg = 'ARROWS STEER · SHIFT THROTTLE · SPACE BOOST · C CAMERA'; S.msgT = 4; }
});
addEventListener('keyup', e => { S.keys[e.key.toLowerCase()] = false; });
cv.addEventListener('pointerdown', e => { audioInit(); S.drag = { x: e.clientX, y: e.clientY };
  if (S.mode === 'title' || S.mode === 'finish') reset(); });
addEventListener('pointermove', e => {
  if (!S.drag) return;
  S.vx += (e.clientX - S.drag.x) * 0.012;
  S.vy -= (e.clientY - S.drag.y) * 0.010;
  S.drag = { x: e.clientX, y: e.clientY };
});
addEventListener('pointerup', () => { S.drag = null; });

/* ---------------- simulation ---------------- */
function say(m, t) { S.msg = m; S.msgT = t || 2.6; }
function addScore(n, label) {
  S.score += n;
  S.popups.push({ text: `+${n}  ${label || ''}`.trim(), t: 0 });
  if (S.popups.length > 4) S.popups.shift();
}
function crash(why) {
  S.hull--; S.flash = 0.7; S.shake = 16; S.combo = 1;
  chime(90, 0.7, 0.3);
  if (S.hull <= 0) { S.mode = 'finish'; S.finished = false;
    S.landMsg = 'EMBER IS DOWN IN THE CANYON — PRESS R TO FLY AGAIN'; return; }
  const r = RINGS[Math.max(0, S.ring - 1)];
  S.z = Math.max(60, (r ? r.z : 200) - 260); S.x = r ? r.x * 0.5 : 0;
  S.y = 62; S.vx = 0; S.vy = 0; S.speed = 88;
  say(`${why} — HULL ${S.hull}/3 · BACK AT RING ${S.ring + 1}`, 3.4);
}
function step(dt) {
  S.t += dt;
  if (S.msgT > 0) S.msgT -= dt;
  if (S.flash > 0) S.flash -= dt;
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 26);
  for (const p of S.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  S.particles = S.particles.filter(p => p.life > 0);
  for (const p of S.popups) p.t += dt;
  S.popups = S.popups.filter(p => p.t < 1.9);
  if (S.mode !== 'play') return;
  S.raceT += dt;
  const k = S.keys;
  const bankIn = (k['arrowleft'] || k['a'] ? -1 : 0) + (k['arrowright'] || k['d'] ? 1 : 0);
  const pitchIn = (k['arrowdown'] || k['s'] ? 1 : 0) + (k['arrowup'] || k['w'] ? -1 : 0);
  S.bank = lerp(S.bank, bankIn * 0.85, 1 - Math.pow(0.0018, dt));
  S.pitch = lerp(S.pitch, pitchIn, 1 - Math.pow(0.002, dt));
  if (k['shift']) S.throttle = clamp(S.throttle + dt * 0.55, 0.15, 1);
  if (k['control']) S.throttle = clamp(S.throttle - dt * 0.55, 0.15, 1);
  if (k[' '] && S.boostT <= 0) { S.boostT = 1.4; chime(240, 0.4, 0.12); }
  if (S.boostT > 0) S.boostT -= dt;
  const target = 46 + S.throttle * 78 + (S.boostT > 0 ? 42 : 0) - S.pitch * 13;
  S.speed = lerp(S.speed, target, 1 - Math.pow(0.12, dt));
  S.stall = S.speed < 58;
  S.vx = lerp(S.vx, S.bank * S.speed * 0.42, 1 - Math.pow(0.01, dt));
  S.vy = lerp(S.vy, S.pitch * 30 - (S.stall ? 26 : 0), 1 - Math.pow(0.01, dt));
  const prevZ = S.z;
  S.x += S.vx * dt; S.y += S.vy * dt; S.z += S.speed * dt * 0.62;
  S.y = clamp(S.y, 4, 150);
  if (S.y <= 5 && S.z < RUNWAY_Z - 200) { crash('RIVER STRIKE'); return; }
  const half = canyonHalf(S.z);
  if (Math.abs(S.x) > half * 0.92 && S.y < rimY(S.z) + 4) { crash('CANYON WALL'); return; }
  S.x = clamp(S.x, -190, 190);
  // rival ghost: steady pace with a gentle rubber band so it stays in sight
  const rivalSpeed = 57 + Math.sin(S.t * 0.35) * 4 + clamp((S.z - S.rivalZ) * 0.012, -7, 9);
  S.rivalZ += rivalSpeed * dt;
  const rr = RINGS[clamp(Math.floor((S.rivalZ - 520) / 390), 0, 11)];
  S.rivalX = lerp(S.rivalX, rr.x + Math.sin(S.t * 0.8) * 9, dt * 0.8);
  S.rivalY = lerp(S.rivalY, rr.y + Math.cos(S.t * 0.63) * 6, dt * 0.8);
  // ring crossing
  const ring = RINGS[S.ring];
  if (ring && prevZ < ring.z && S.z >= ring.z) {
    const d = Math.hypot(S.x - ring.x, S.y - ring.y);
    if (d < ring.r) {
      const centre = d < ring.r * 0.38;
      S.combo = Math.min(9, S.combo + 1); S.bestCombo = Math.max(S.bestCombo, S.combo);
      addScore(Math.round((ring.boost ? 500 : 380) * S.combo * (centre ? 1.6 : 1) +
        S.speed * 2), centre ? 'CENTRE!' : ring.boost ? 'BOOST GATE' : 'RING');
      if (ring.boost) { S.boostT = 2.4; say('BOOST GATE — FULL BURN!', 2.2); }
      else say(`RING ${S.ring + 1} OF 12`, 1.8);
      chime(ring.boost ? 880 : 660, 0.55, 0.18); chime(990, 0.7, 0.12);
      for (let i = 0; i < 46; i++) {
        const a = hash(iSeed++) * TAU;
        S.particles.push({ x: ring.x + Math.cos(a) * ring.r * 0.7,
          y: ring.y + Math.sin(a) * ring.r * 0.7, z: ring.z,
          vx: Math.cos(a) * 22, vy: Math.sin(a) * 22, life: 1.1, max: 1.1, kind: 'spark' });
      }
      S.ring++;
      if (S.ring >= 12) say('ALL RINGS — LAND ON RUNWAY 07', 4);
    } else {
      S.combo = 1; say('MISSED — COMBO LOST, NEXT RING AHEAD', 2.6); chime(196, 0.5, 0.14);
      S.ring++;
    }
  }
  // runway finish
  if (S.ring >= 12 && S.z > RUNWAY_Z && S.z < COURSE_END) {
    if (S.y < 16 && Math.abs(S.x) < 24) {
      const bonus = Math.max(0, 3000 - Math.round(S.raceT * 9)) + S.hull * 700;
      S.score += bonus; S.mode = 'finish'; S.finished = true;
      S.landMsg = `TOUCHDOWN ON 07 · TIME ${fmtTime(S.raceT)} · HULL BONUS +${bonus}`;
      chime(784, 0.9, 0.18); chime(1046, 1.2, 0.16);
    } else if (S.y < 7) { crash('HARD LANDING'); return; }
  }
  if (S.z > COURSE_END + 500) { S.mode = 'finish'; S.finished = S.ring >= 12;
    S.landMsg = 'YOU OVERSHOT THE MESA — PRESS R TO RACE AGAIN'; }
  for (let i = 0; i < 3; i++) spawnParticle(false);
  if (AC && engGain && !S.muted) {
    engOsc.frequency.value = 52 + S.throttle * 66 + (S.boostT > 0 ? 26 : 0);
    engGain.gain.value = 0.035 + S.throttle * 0.03;
    windGain.gain.value = clamp((S.speed - 60) / 2600, 0, 0.05);
  }
}
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;

/* ---------------- projection ---------------- */
let camX = 0, camY = 60, camZ = 0;
function project(x, y, z) {
  const dz = z - camZ;
  if (dz < 6) return null;
  const s = 640 / dz;
  return { x: W / 2 + (x - camX) * s, y: H * 0.515 - (y - camY) * s, s, dz };
}
function poly(pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function fog(c, dz) { return mixc(c, HAZE, clamp(dz / 2100, 0, 0.82)); }

/* ---------------- scenery ---------------- */
function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  g.addColorStop(0, '#241038'); g.addColorStop(0.34, '#5c1d4e');
  g.addColorStop(0.58, '#b63a4e'); g.addColorStop(0.78, '#f0713a');
  g.addColorStop(1, '#ffc15e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // early stars up top
  ctx.fillStyle = 'rgba(255,240,220,0.8)';
  for (let i = 0; i < 70; i++) {
    const sx = hash(i * 3.1) * W, sy = hash(i * 7.7) * H * 0.30;
    ctx.globalAlpha = 0.25 + hash(i) * 0.6 * (1 - sy / (H * 0.34));
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  // the sun, low and huge, dead ahead of the course
  const sunX = W * 0.5 - camX * 1.4, sunY = H * 0.475;
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 430);
  glow.addColorStop(0, 'rgba(255,236,170,0.95)');
  glow.addColorStop(0.25, 'rgba(255,170,80,0.55)');
  glow.addColorStop(1, 'rgba(255,110,60,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  const disc = ctx.createLinearGradient(0, sunY - 96, 0, sunY + 96);
  disc.addColorStop(0, '#fff3c4'); disc.addColorStop(0.6, '#ffb84e'); disc.addColorStop(1, '#ff7a36');
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.arc(sunX, sunY, 96, 0, TAU); ctx.fill();
  // banded dusk clouds
  for (let i = 0; i < 15; i++) {
    const cy = 46 + hash(i * 13.3) * 300;
    const cx = ((hash(i * 5.9) * 1600 - S.z * (0.05 + hash(i) * 0.06) - camX * 2) % 1600 + 1600) % 1600 - 160;
    const cw = 150 + hash(i * 3) * 300, warm = cy > 210;
    ctx.fillStyle = warm ? 'rgba(255,150,90,0.50)' : 'rgba(70,30,80,0.55)';
    ctx.beginPath(); ctx.ellipse(cx, cy, cw, 7 + hash(i * 9) * 9, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = warm ? 'rgba(255,205,140,0.55)' : 'rgba(120,60,110,0.4)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 7, cw * 0.82, 4.5, 0, 0, TAU); ctx.fill();
  }
  // distant mesa silhouettes, two parallax layers
  for (const layer of [{ y: H * 0.562, c: 'rgba(112,44,74,0.80)', par: 0.16, h: 88 },
                       { y: H * 0.588, c: 'rgba(78,30,58,0.92)', par: 0.34, h: 60 }]) {
    ctx.fillStyle = layer.c; ctx.beginPath(); ctx.moveTo(-40, layer.y);
    for (let i = 0; i <= 10; i++) {
      const mx = i * (W / 9) - ((S.z * layer.par) % (W / 9));
      const mh = layer.h * (0.35 + hash(i * 17 + layer.par * 100) * 0.85);
      ctx.lineTo(mx - 56, layer.y); ctx.lineTo(mx - 30, layer.y - mh);
      ctx.lineTo(mx + 42, layer.y - mh); ctx.lineTo(mx + 74, layer.y);
    }
    ctx.lineTo(W + 40, layer.y); ctx.closePath(); ctx.fill();
  }
}
const STRATA = [[104, 44, 42], [134, 58, 46], [164, 78, 50], [194, 104, 58],
                [222, 136, 76], [242, 170, 102]];
function drawCanyon() {
  const stepZ = 55, far = camZ + 1850;
  const start = Math.floor(camZ / stepZ) * stepZ;
  for (let z = far; z >= start; z -= stepZ) {
    const z2 = z + stepZ, idx = Math.round(z / stepZ);
    const seg = zz => {
      const half = canyonHalf(zz), rim = rimY(zz);
      return {
        fl: project(-half * 0.52, 0, zz), fr: project(half * 0.52, 0, zz),
        rl: project(-half, rim, zz), rr: project(half, rim, zz),
        ol: project(-half - 340, rim + 16, zz), orr: project(half + 340, rim + 16, zz),
        wl: project(-13 - 5 * Math.sin(zz * 0.01), 0.6, zz),
        wr: project(13 + 5 * Math.cos(zz * 0.008), 0.6, zz),
      };
    };
    const a = seg(z), b = seg(z2);
    if (!a.fl || !b.fl || !a.rl || !b.rl) continue;
    const dz = z - camZ;
    // rim plateaus
    poly([a.rl, b.rl, b.ol, a.ol], css(fog([86, 44, 58], dz)));
    poly([a.rr, b.rr, b.orr, a.orr], css(fog([78, 40, 54], dz)));
    // strata walls in bands, floor edge up to the rim
    for (let band = 0; band < 6; band++) {
      const t0 = band / 6, t1 = (band + 1) / 6;
      const at = (p, q, t) => ({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) });
      const col = STRATA[band % STRATA.length];
      const vary = (hash(idx * 7 + band * 13) - 0.5) * 0.10;
      const base = mixc(col, vary > 0 ? [255, 190, 130] : [70, 30, 44], Math.abs(vary));
      const shadeL = mixc(base, [52, 20, 38], 0.30), shadeR = mixc(base, [255, 176, 96], 0.20);
      poly([at(a.fl, a.rl, t0), at(b.fl, b.rl, t0), at(b.fl, b.rl, t1), at(a.fl, a.rl, t1)],
           css(fog(shadeL, dz)));
      poly([at(a.fr, a.rr, t0), at(b.fr, b.rr, t0), at(b.fr, b.rr, t1), at(a.fr, a.rr, t1)],
           css(fog(shadeR, dz)));
    }
    // canyon floor and the river catching the sunset
    poly([a.fl, b.fl, b.fr, a.fr], css(fog([96, 54, 48], dz)));
    const river = mixc([255, 176, 92], [150, 70, 120], 0.22 + 0.18 * Math.sin(z * 0.02 + S.t * 2));
    const bankL = { x: a.wl.x - a.wl.s * 7, y: a.wl.y }, bankR = { x: a.wr.x + a.wr.s * 7, y: a.wr.y };
    const bankLb = { x: b.wl.x - b.wl.s * 7, y: b.wl.y }, bankRb = { x: b.wr.x + b.wr.s * 7, y: b.wr.y };
    poly([bankL, bankLb, bankRb, bankR], css(fog([214, 156, 102], dz)));
    poly([a.wl, b.wl, b.wr, a.wr], css(fog(river, dz), 0.94));
    if (idx % 2 === 0) { // sun glints on the water
      ctx.fillStyle = `rgba(255,230,170,${clamp(0.55 - dz / 2400, 0, 0.55)})`;
      const gx = lerp(a.wl.x, a.wr.x, hash(idx * 3.7));
      ctx.fillRect(gx, a.wl.y, Math.max(2, a.wl.s * 3.2), Math.max(1, a.wl.s * 0.5));
    }
    // cliff cracks, facet shading and a sunlit rim edge
    if (dz < 1250) {
      const at2 = (p, q, t) => ({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) });
      ctx.strokeStyle = `rgba(52,20,34,${clamp(0.5 - dz / 2600, 0.08, 0.5)})`;
      ctx.lineWidth = clamp(a.fl.s * 0.55, 1, 3.4); ctx.lineCap = 'round';
      for (let j = 0; j < 3; j++) {
        const t0 = 0.15 + hash(idx * 11 + j * 5) * 0.7;
        const lp = at2(a.fl, a.rl, t0), lq = at2(b.fl, b.rl, t0 + 0.22);
        ctx.beginPath(); ctx.moveTo(lp.x, lp.y); ctx.lineTo(lq.x, lq.y); ctx.stroke();
        const rp2 = at2(a.fr, a.rr, t0), rq = at2(b.fr, b.rr, t0 + 0.22);
        ctx.beginPath(); ctx.moveTo(rp2.x, rp2.y); ctx.lineTo(rq.x, rq.y); ctx.stroke();
      }
      ctx.strokeStyle = `rgba(255,205,140,${clamp(0.85 - dz / 1800, 0.1, 0.85)})`;
      ctx.lineWidth = clamp(a.rl.s * 0.8, 1.2, 4.5);
      ctx.beginPath(); ctx.moveTo(a.rl.x, a.rl.y); ctx.lineTo(b.rl.x, b.rl.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(a.rr.x, a.rr.y); ctx.lineTo(b.rr.x, b.rr.y); ctx.stroke();
      // speckled rock texture across both walls
      for (let j = 0; j < 7; j++) {
        const t0 = hash(idx * 41 + j * 17), side = j % 2 ? 1 : -1;
        const p = side < 0 ? at2(a.fl, a.rl, t0) : at2(a.fr, a.rr, t0);
        const r = clamp(a.fl.s * (0.7 + hash(idx + j * 3) * 1.3), 0.8, 5);
        ctx.fillStyle = hash(idx * 3 + j) > 0.5
          ? `rgba(60,24,36,${clamp(0.42 - dz / 3000, 0.05, 0.42)})`
          : `rgba(255,214,160,${clamp(0.36 - dz / 3000, 0.04, 0.36)})`;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 1.7, r, 0.4, 0, TAU); ctx.fill();
      }
      // boulders strewn on the canyon floor
      for (let j = 0; j < 2; j++) {
        const side = hash(idx * 23 + j * 3) > 0.5 ? 1 : -1;
        const p = project(side * canyonHalf(z) * (0.30 + hash(idx + j * 9) * 0.16), 1.5,
                          z + hash(idx * 5 + j) * stepZ);
        if (!p) continue;
        ctx.fillStyle = css(fog([74, 42, 46], dz));
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.s * 3.6, p.s * 1.9, 0, 0, TAU); ctx.fill();
      }
    }
    // scrub, boulders and cacti on the rims
    if (dz < 1150) {
      for (let j = 0; j < 3; j++) {
        const side = hash(idx * 31 + j * 7) > 0.5 ? 1 : -1;
        const px = side * (canyonHalf(z) + 14 + hash(idx + j * 13) * 90);
        const p = project(px, rimY(z) + 7, z + hash(idx * 7 + j) * stepZ);
        if (!p || p.x < -60 || p.x > W + 60) continue;
        const s = p.s;
        if (hash(idx * 3 + j) > 0.55) {           // saguaro
          ctx.strokeStyle = css(fog([38, 84, 58], dz)); ctx.lineWidth = Math.max(1.4, s * 1.5);
          ctx.lineCap = 'round'; ctx.beginPath();
          ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - s * 11);
          ctx.moveTo(p.x, p.y - s * 6); ctx.lineTo(p.x - s * 3.4, p.y - s * 6);
          ctx.lineTo(p.x - s * 3.4, p.y - s * 9.4);
          ctx.moveTo(p.x, p.y - s * 7.6); ctx.lineTo(p.x + s * 3.4, p.y - s * 7.6);
          ctx.lineTo(p.x + s * 3.4, p.y - s * 10.6); ctx.stroke();
        } else {                                   // boulder / scrub
          ctx.fillStyle = css(fog([92, 54, 52], dz));
          ctx.beginPath(); ctx.ellipse(p.x, p.y - s * 1.6, s * 4.4, s * 2.6, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = css(fog([52, 92, 60], dz));
          ctx.beginPath(); ctx.ellipse(p.x + s * 3, p.y - s * 2.4, s * 3, s * 2, 0, 0, TAU); ctx.fill();
        }
      }
    }
  }
  drawArchAndFalls();
  drawRunway();
}
function drawArchAndFalls() {
  // natural stone arch spanning the canyon
  const half = canyonHalf(ARCH_Z), rim = rimY(ARCH_Z);
  const l = project(-half * 0.98, rim * 0.34, ARCH_Z), r = project(half * 0.98, rim * 0.34, ARCH_Z);
  const top = project(0, rim + 44, ARCH_Z);
  if (l && r && top && l.dz < 1700) {
    ctx.strokeStyle = css(fog([92, 38, 44], l.dz));
    ctx.lineWidth = Math.max(4, l.s * 17); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(l.x, l.y);
    ctx.quadraticCurveTo(top.x, top.y - l.s * 16, r.x, r.y); ctx.stroke();
    ctx.strokeStyle = css(fog([226, 144, 84], l.dz));
    ctx.lineWidth = Math.max(1.5, l.s * 5);
    ctx.beginPath(); ctx.moveTo(l.x, l.y - l.s * 5);
    ctx.quadraticCurveTo(top.x, top.y - l.s * 21, r.x, r.y - l.s * 5); ctx.stroke();
  }
  // waterfall off the east rim into the river
  const wz = 1980, wh = canyonHalf(wz);
  const wt = project(wh * 0.96, rimY(wz), wz), wb = project(wh * 0.40, 1, wz + 30);
  if (wt && wb && wt.dz < 1500) {
    const g = ctx.createLinearGradient(0, wt.y, 0, wb.y);
    g.addColorStop(0, 'rgba(255,220,190,0.85)'); g.addColorStop(1, 'rgba(255,160,110,0.25)');
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(wt.x - wt.s * 4, wt.y); ctx.lineTo(wt.x + wt.s * 4, wt.y);
    ctx.lineTo(wb.x + wb.s * 7, wb.y); ctx.lineTo(wb.x - wb.s * 7, wb.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,220,0.5)';
    ctx.beginPath(); ctx.ellipse(wb.x, wb.y, wb.s * 13, wb.s * 2.4, 0, 0, TAU); ctx.fill();
  }
  // hot-air balloons drifting over the rims
  for (let i = 0; i < 4; i++) {
    const bz = 700 + i * 1250 + Math.sin(S.t * 0.1 + i) * 40;
    const bx = (i % 2 ? 1 : -1) * (150 + i * 26), by = 118 + i * 13 + Math.sin(S.t * 0.4 + i * 2) * 5;
    const p = project(bx, by, bz);
    if (!p || p.dz > 1900 || p.dz < 60) continue;
    const s = p.s * 13, cols = [['#e8483f', '#ffd23e'], ['#2e9db8', '#f4f1de'],
                               ['#7b4fa6', '#ff9e5e'], ['#3f9e5f', '#ffe08a']][i];
    for (let stripe = -2; stripe <= 2; stripe++) {
      ctx.fillStyle = css(fog(stripe % 2 ? [244, 241, 222] :
        [parseInt(cols[0].slice(1, 3), 16), parseInt(cols[0].slice(3, 5), 16),
         parseInt(cols[0].slice(5, 7), 16)], p.dz));
      ctx.beginPath();
      ctx.ellipse(p.x + stripe * s * 0.34, p.y, s * 0.36, s * 1.06, 0, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(40,20,30,0.8)'; ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath(); ctx.moveTo(p.x - s * 0.4, p.y + s * 0.95);
    ctx.lineTo(p.x - s * 0.22, p.y + s * 1.5); ctx.moveTo(p.x + s * 0.4, p.y + s * 0.95);
    ctx.lineTo(p.x + s * 0.22, p.y + s * 1.5); ctx.stroke();
    ctx.fillStyle = '#6b4226'; ctx.fillRect(p.x - s * 0.26, p.y + s * 1.48, s * 0.52, s * 0.4);
  }
  // birds riding the evening thermal
  ctx.strokeStyle = 'rgba(35,16,38,0.85)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const bx = ((i * 173 + S.t * 26) % 1500) - 110;
    const by = 120 + (i % 3) * 34 + Math.sin(S.t * 1.7 + i * 1.9) * 9;
    const flap = Math.sin(S.t * 7 + i * 2.4) * 6;
    ctx.beginPath(); ctx.moveTo(bx - 13, by + flap);
    ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap); ctx.stroke();
  }
}
function drawRunway() {
  const a = project(-21, 2, RUNWAY_Z), b = project(21, 2, RUNWAY_Z);
  const c = project(21, 2, COURSE_END), d = project(-21, 2, COURSE_END);
  if (!a || !c || a.dz > 2000) return;
  poly([a, b, c, d], css(fog([52, 48, 58], a.dz)));
  // centreline dashes + threshold bars + the big 07
  for (let z = RUNWAY_Z + 26; z < COURSE_END - 20; z += 62) {
    const p1 = project(-1.6, 2.4, z), p2 = project(1.6, 2.4, z + 30);
    if (p1 && p2) poly([p1, { x: p2.x, y: p1.y }, p2, { x: p1.x, y: p2.y }],
                       'rgba(255,244,214,0.92)');
  }
  for (let i = -3; i <= 3; i++) {
    const p1 = project(i * 5.4 - 1.4, 2.4, RUNWAY_Z + 8);
    const p2 = project(i * 5.4 + 1.4, 2.4, RUNWAY_Z + 44);
    if (p1 && p2) poly([{ x: p1.x, y: p1.y }, { x: p2.x, y: p1.y }, p2,
                        { x: p1.x, y: p2.y }], 'rgba(255,244,214,0.95)');
  }
  const num = project(0, 3, RUNWAY_Z + 120);
  if (num && num.s > 0.35) {
    ctx.save(); ctx.translate(num.x, num.y); ctx.scale(1, 0.42);
    ctx.fillStyle = 'rgba(255,244,214,0.95)'; ctx.textAlign = 'center';
    ctx.font = `900 ${Math.round(num.s * 34)}px system-ui, sans-serif`;
    ctx.fillText('07', 0, 0); ctx.restore();
  }
  // edge lights + approach strobes, lit for dusk
  for (let z = RUNWAY_Z - 260; z <= COURSE_END; z += 58) {
    for (const side of [-1, 1]) {
      const p = project(side * (z < RUNWAY_Z ? 8 : 23), 3.4, z);
      if (!p || p.dz > 1900) continue;
      const blink = z < RUNWAY_Z && Math.sin(S.t * 6 - z * 0.05) > 0.2;
      ctx.fillStyle = blink ? '#ffffff' : '#ffd76a';
      ctx.shadowColor = '#ffb84e'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 1.15, 1.6, 6), 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  // windsock + hangar + parked planes beside the strip
  const hp = project(64, 2, RUNWAY_Z + 190);
  if (hp && hp.dz < 1600) {
    const s = hp.s;
    ctx.fillStyle = css(fog([128, 64, 52], hp.dz));
    ctx.fillRect(hp.x, hp.y - s * 17, s * 52, s * 17);
    ctx.fillStyle = css(fog([84, 40, 48], hp.dz));
    ctx.beginPath(); ctx.moveTo(hp.x - s * 3, hp.y - s * 17);
    ctx.lineTo(hp.x + s * 26, hp.y - s * 29); ctx.lineTo(hp.x + s * 55, hp.y - s * 17);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,205,120,0.95)';
    ctx.fillRect(hp.x + s * 8, hp.y - s * 12, s * 9, s * 12);
    ctx.fillRect(hp.x + s * 34, hp.y - s * 12, s * 9, s * 12);
  }
}
function drawRings() {
  const ordered = RINGS.filter(r => r.z > camZ + 30 && r.z < camZ + 1750)
                       .sort((p, q) => q.z - p.z);
  for (const r of ordered) {
    const p = project(r.x, r.y, r.z);
    if (!p) continue;
    const isNext = r.i === S.ring, done = r.i < S.ring;
    const rad = r.r * p.s;
    if (rad < 3) continue;
    const pulse = isNext ? 1 + Math.sin(S.t * 5.2) * 0.045 : 1;
    const base = r.boost ? [64, 224, 255] : [255, 196, 64];
    ctx.save();
    ctx.globalAlpha = done ? 0.16 : clamp(1.25 - p.dz / 1500, 0.25, 1);
    ctx.shadowColor = css(base); ctx.shadowBlur = isNext ? 34 : 16;
    ctx.strokeStyle = css(base); ctx.lineWidth = clamp(rad * 0.13, 2.5, 17);
    ctx.beginPath(); ctx.arc(p.x, p.y, rad * pulse, 0, TAU); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = clamp(rad * 0.045, 1.2, 6);
    ctx.beginPath(); ctx.arc(p.x, p.y, rad * pulse * 0.90, 0, TAU); ctx.stroke();
    // chevrons around the rim pointing the way through
    ctx.fillStyle = css(base);
    for (let j = 0; j < 8; j++) {
      const a = j / 8 * TAU + S.t * (isNext ? 0.9 : 0.25);
      const cxp = p.x + Math.cos(a) * rad * pulse, cyp = p.y + Math.sin(a) * rad * pulse;
      ctx.save(); ctx.translate(cxp, cyp); ctx.rotate(a + Math.PI / 2);
      const cs = clamp(rad * 0.11, 2, 13);
      ctx.beginPath(); ctx.moveTo(-cs, cs * 0.7); ctx.lineTo(0, -cs);
      ctx.lineTo(cs, cs * 0.7); ctx.lineTo(0, cs * 0.15); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    if (rad > 26) {
      ctx.fillStyle = 'rgba(20,10,26,0.55)';
      ctx.beginPath(); ctx.arc(p.x, p.y - rad * pulse - 17, 15, 0, TAU); ctx.fill();
      ctx.fillStyle = css(base); ctx.textAlign = 'center';
      ctx.font = '900 19px system-ui, sans-serif';
      ctx.fillText(r.boost ? '⚡' : String(r.i + 1), p.x, p.y - rad * pulse - 10);
    }
    if (isNext) { // centre dot + range readout
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, TAU); ctx.fill();
      ctx.font = '800 17px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fillText(`${Math.max(0, Math.round(r.z - S.z))} m`, p.x, p.y + rad * pulse + 26);
    }
    ctx.restore();
  }
  // green approach hoops after the last ring
  if (S.ring >= 12) {
    for (let i = 0; i < 3; i++) {
      const p = project(0, 32 - i * 7, RUNWAY_Z - 300 + i * 105);
      if (!p || p.dz > 1600) continue;
      ctx.strokeStyle = 'rgba(92,255,150,0.95)'; ctx.lineWidth = clamp(p.s * 3.4, 2, 12);
      ctx.shadowColor = '#5cff96'; ctx.shadowBlur = 22;
      ctx.beginPath(); ctx.arc(p.x, p.y, 19 * p.s, 0, TAU); ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }
}

/* ---------------- aircraft ---------------- */
function drawPlane(cx, cy, size, bank, paint, ghost) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(bank);
  if (ghost) ctx.globalAlpha = 0.78;
  const u = size / 100;
  // soft shadow-glow under the airframe
  ctx.fillStyle = ghost ? 'rgba(80,230,255,0.20)' : 'rgba(255,140,60,0.20)';
  ctx.beginPath(); ctx.ellipse(0, 26 * u, 118 * u, 20 * u, 0, 0, TAU); ctx.fill();
  // main wing, swept, with sunset-lit top surface
  const wing = ctx.createLinearGradient(-150 * u, 0, 150 * u, 0);
  wing.addColorStop(0, paint.dark); wing.addColorStop(0.5, paint.light);
  wing.addColorStop(1, paint.dark);
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-152 * u, 30 * u); ctx.lineTo(-34 * u, -2 * u); ctx.lineTo(34 * u, -2 * u);
  ctx.lineTo(152 * u, 30 * u); ctx.lineTo(146 * u, 44 * u); ctx.lineTo(30 * u, 24 * u);
  ctx.lineTo(-30 * u, 24 * u); ctx.lineTo(-146 * u, 44 * u); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,20,24,0.55)'; ctx.lineWidth = 2.2 * u; ctx.stroke();
  // wing panel lines and aileron hinges
  ctx.strokeStyle = 'rgba(90,28,26,0.45)'; ctx.lineWidth = 1.7 * u;
  for (const side of [-1, 1]) {
    for (const fx of [52, 88, 122]) {
      ctx.beginPath();
      ctx.moveTo(side * fx * u, (fx * 0.16 - 4) * u);
      ctx.lineTo(side * (fx - 4) * u, (fx * 0.16 + 15) * u);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(side * 44 * u, 17 * u); ctx.lineTo(side * 140 * u, 38 * u);
    ctx.stroke();
  }
  // wing stripes + roundels
  ctx.fillStyle = paint.stripe;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 118 * u, 21 * u); ctx.lineTo(side * 132 * u, 25 * u);
    ctx.lineTo(side * 128 * u, 38 * u); ctx.lineTo(side * 114 * u, 33 * u);
    ctx.closePath(); ctx.fill();
  }
  // wing lettering, readable from the chase camera
  ctx.fillStyle = 'rgba(255,246,224,0.95)'; ctx.textAlign = 'center';
  ctx.font = `900 ${Math.round(19 * u)}px system-ui, sans-serif`;
  ctx.save(); ctx.translate(-74 * u, 15 * u); ctx.rotate(0.16);
  ctx.fillText(ghost ? 'GHOST' : 'EMBER', 0, 0); ctx.restore();
  ctx.save(); ctx.translate(74 * u, 15 * u); ctx.rotate(-0.16);
  ctx.fillText(ghost ? 'RIVAL' : '07', 0, 0); ctx.restore();
  // tailplane
  ctx.fillStyle = paint.dark;
  ctx.beginPath();
  ctx.moveTo(-62 * u, 66 * u); ctx.lineTo(-12 * u, 50 * u); ctx.lineTo(12 * u, 50 * u);
  ctx.lineTo(62 * u, 66 * u); ctx.lineTo(56 * u, 76 * u); ctx.lineTo(-56 * u, 76 * u);
  ctx.closePath(); ctx.fill();
  // fuselage, nose up-screen
  const body = ctx.createLinearGradient(-26 * u, 0, 26 * u, 0);
  body.addColorStop(0, paint.dark); body.addColorStop(0.42, paint.light);
  body.addColorStop(0.62, '#fff2dc'); body.addColorStop(1, paint.dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -86 * u);
  ctx.bezierCurveTo(24 * u, -70 * u, 27 * u, -26 * u, 20 * u, 26 * u);
  ctx.bezierCurveTo(15 * u, 58 * u, 8 * u, 78 * u, 0, 82 * u);
  ctx.bezierCurveTo(-8 * u, 78 * u, -15 * u, 58 * u, -20 * u, 26 * u);
  ctx.bezierCurveTo(-27 * u, -26 * u, -24 * u, -70 * u, 0, -86 * u);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,20,24,0.5)'; ctx.lineWidth = 2 * u; ctx.stroke();
  // fuselage panel rings
  ctx.strokeStyle = 'rgba(90,28,26,0.4)'; ctx.lineWidth = 1.6 * u;
  for (const fy of [-58, 8, 44]) {
    ctx.beginPath(); ctx.ellipse(0, fy * u, 19 * u, 5 * u, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
  // cheatline
  ctx.strokeStyle = paint.stripe; ctx.lineWidth = 5 * u;
  ctx.beginPath(); ctx.moveTo(-19 * u, 30 * u);
  ctx.quadraticCurveTo(0, 42 * u, 19 * u, 30 * u); ctx.stroke();
  // canopy with sky reflection and pilot silhouette
  const can = ctx.createLinearGradient(0, -58 * u, 0, -6 * u);
  can.addColorStop(0, '#bfe9ff'); can.addColorStop(0.55, '#3d7ea6'); can.addColorStop(1, '#173a52');
  ctx.fillStyle = can;
  ctx.beginPath(); ctx.ellipse(0, -32 * u, 15.5 * u, 27 * u, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(16,26,44,0.55)';
  ctx.beginPath(); ctx.ellipse(0, -18 * u, 11 * u, 15 * u, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-6 * u, -44 * u, 4 * u, 11 * u, 0.35, 0, TAU); ctx.fill();
  // vertical fin + rudder flash
  ctx.fillStyle = paint.stripe;
  ctx.beginPath(); ctx.moveTo(-3 * u, 40 * u); ctx.lineTo(0, 78 * u); ctx.lineTo(3 * u, 40 * u);
  ctx.closePath(); ctx.fill();
  // propeller blur disc at the nose
  ctx.fillStyle = 'rgba(255,240,220,0.13)';
  ctx.beginPath(); ctx.ellipse(0, -84 * u, 44 * u, 7 * u, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 2 * u;
  ctx.beginPath(); ctx.ellipse(0, -84 * u, 44 * u, 7 * u, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = paint.dark;
  ctx.beginPath(); ctx.ellipse(0, -84 * u, 8 * u, 6 * u, 0, 0, TAU); ctx.fill();
  // exhaust stacks + boost flame
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#2b2030';
    ctx.fillRect(side * 17 * u - 3 * u, 34 * u, 6 * u, 12 * u);
  }
  if (!ghost && S.boostT > 0) {
    const fl = (46 + Math.sin(S.t * 41) * 13) * u;
    const fg = ctx.createLinearGradient(0, 70 * u, 0, 70 * u + fl);
    fg.addColorStop(0, 'rgba(190,240,255,0.95)');
    fg.addColorStop(0.4, 'rgba(90,190,255,0.8)');
    fg.addColorStop(1, 'rgba(40,90,255,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(-9 * u, 72 * u); ctx.lineTo(0, 72 * u + fl);
    ctx.lineTo(9 * u, 72 * u); ctx.closePath(); ctx.fill();
  }
  // nav lights: red port, green starboard, white tail strobe
  const lights = [[-150, 36, '#ff4040'], [150, 36, '#38ff7a'], [0, 80, '#ffffff']];
  for (const [lx, ly, col] of lights) {
    ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 16 * u + 4;
    ctx.beginPath(); ctx.arc(lx * u, ly * u, 4.6 * u, 0, TAU); ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.restore();
}
const PLAYER_PAINT = { light: '#ff8a3d', dark: '#a83226', stripe: '#ffd23e' };
const RIVAL_PAINT = { light: '#54d8e8', dark: '#17647a', stripe: '#e8fbff' };
function drawParticles() {
  for (const p of S.particles) {
    const q = project(p.x, p.y, p.z);
    if (!q || q.dz < 8) continue;
    const a = clamp(p.life / p.max, 0, 1);
    if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255,214,110,${a})`;
      ctx.beginPath(); ctx.arc(q.x, q.y, clamp(q.s * 1.1, 1.4, 5), 0, TAU); ctx.fill();
    } else if (p.kind === 'flame') {
      ctx.fillStyle = `rgba(120,205,255,${a * 0.5})`;
      ctx.beginPath(); ctx.arc(q.x, q.y, clamp(q.s * 1.2, 1.6, 6) * a + 1, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255,225,205,${a * 0.34})`;
      ctx.beginPath(); ctx.arc(q.x, q.y, clamp(q.s * 1.7, 1.6, 9) * (1.6 - a), 0, TAU); ctx.fill();
    }
  }
}
function drawSpeedLines() {
  if (S.speed < 112 && S.boostT <= 0) return;
  const n = S.boostT > 0 ? 34 : 18;
  ctx.strokeStyle = 'rgba(255,244,225,0.34)'; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = hash(i * 19.7 + Math.floor(S.t * 9)) * TAU;
    const r0 = 440 + hash(i * 7.1 + Math.floor(S.t * 9)) * 240;
    const len = 34 + (S.speed - 100) * 0.7;
    ctx.lineWidth = 2 + hash(i * 3.3) * 2.4;
    ctx.beginPath();
    ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.62);
    ctx.lineTo(W / 2 + Math.cos(a) * (r0 + len), H / 2 + Math.sin(a) * (r0 + len) * 0.62);
    ctx.stroke();
  }
}

/* ---------------- HUD ---------------- */
function panel(x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r || 14);
  ctx.fillStyle = 'rgba(18,8,26,0.66)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,110,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
}
function hudText(txt, x, y, size, col, align, weight) {
  ctx.fillStyle = col || '#fff4e0'; ctx.textAlign = align || 'left';
  ctx.font = `${weight || 800} ${size}px system-ui, sans-serif`;
  ctx.fillText(txt, x, y);
}
const heading = () => Math.round(((S.vx * 0.55) % 360 + 360) % 360);
function drawCompass() {
  panel(W / 2 - 190, 14, 380, 46, 12);
  const hdg = heading();
  ctx.save(); ctx.beginPath(); ctx.roundRect(W / 2 - 182, 18, 364, 38, 9); ctx.clip();
  for (let abs = Math.floor((hdg - 70) / 5) * 5; abs <= hdg + 70; abs += 5) {
    const deg = ((abs % 360) + 360) % 360;
    const x = W / 2 + (abs - hdg) * 2.55;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? '#ffd76a' : 'rgba(255,240,220,0.55)';
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath(); ctx.moveTo(x, 50); ctx.lineTo(x, major ? 34 : 42); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15',
                      180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' }[deg];
      hudText(label, x, 31, 15, deg === 0 ? '#ff9e5e' : '#fff4e0', 'center', 900);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, 5); ctx.lineTo(W / 2 + 7, 5);
  ctx.lineTo(W / 2, 15); ctx.closePath(); ctx.fill();
}
function drawMinimap() {
  const mx = W - 196, my = H - 252, mw = 172, mh = 228;
  panel(mx, my, mw, mh, 14);
  hudText('EMBER CANYON', mx + mw / 2, my + 24, 14, '#ffd76a', 'center', 900);
  const mapX = x => mx + mw / 2 + x * 0.62;
  const mapY = z => my + mh - 18 - (z / COURSE_END) * (mh - 56);
  // mesa blobs behind the course ribbon
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(150,70,70,0.20)' : 'rgba(110,52,84,0.24)';
    ctx.beginPath();
    ctx.ellipse(mx + 22 + hash(i * 7.3) * (mw - 44), my + 44 + hash(i * 3.9) * (mh - 70),
                16 + hash(i) * 22, 11 + hash(i * 5) * 15, 0, 0, TAU);
    ctx.fill();
  }
  // canyon ribbon
  ctx.strokeStyle = 'rgba(255,150,90,0.55)'; ctx.lineWidth = 27; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let z = 0; z <= COURSE_END; z += 220) {
    const px = mapX(Math.sin(z * 0.0016 + 0.8) * 16);
    if (z === 0) ctx.moveTo(px, mapY(z)); else ctx.lineTo(px, mapY(z));
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,205,140,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let z = 0; z <= COURSE_END; z += 220) {
    const px = mapX(Math.sin(z * 0.0016 + 0.8) * 16);
    if (z === 0) ctx.moveTo(px, mapY(z)); else ctx.lineTo(px, mapY(z));
  }
  ctx.stroke();
  for (const r of RINGS) {
    ctx.fillStyle = r.i < S.ring ? 'rgba(140,255,170,0.9)'
      : r.i === S.ring ? '#ffd23e' : r.boost ? '#54e0ff' : 'rgba(255,220,170,0.75)';
    ctx.beginPath(); ctx.arc(mapX(r.x), mapY(r.z), r.i === S.ring ? 5.5 : 3.6, 0, TAU); ctx.fill();
  }
  // runway
  ctx.fillStyle = '#e8fbff';
  ctx.fillRect(mapX(0) - 3, mapY(COURSE_END), 6, mapY(RUNWAY_Z) - mapY(COURSE_END));
  hudText('07', mapX(0) + 12, mapY(RUNWAY_Z) + 4, 13, '#e8fbff', 'left', 900);
  // rival + player arrows
  const arrow = (x, z, col) => {
    ctx.save(); ctx.translate(mapX(x), mapY(z)); ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 2.6);
    ctx.lineTo(-5.5, 6); ctx.closePath(); ctx.fill(); ctx.restore();
  };
  arrow(S.rivalX, clamp(S.rivalZ, 0, COURSE_END), '#54e0ff');
  arrow(S.x, clamp(S.z, 0, COURSE_END), '#ffd23e');
}
function drawHUD() {
  // top-left flight data: altitude, speed, heading — big and readable
  panel(18, 14, 300, 96, 14);
  const altFt = Math.round(S.y * 38), spdKt = Math.round(S.speed);
  hudText('ALT', 38, 44, 15, '#ffb98a', 'left', 900);
  hudText(`${altFt.toLocaleString()} ft`, 92, 48, 30, '#ffffff', 'left', 900);
  hudText('SPD', 38, 82, 15, '#ffb98a', 'left', 900);
  hudText(`${spdKt} kt`, 92, 86, 30, S.stall ? '#ff5a4e' : '#ffffff', 'left', 900);
  hudText(`HDG ${String(heading()).padStart(3, '0')}°`, 212, 86, 19, '#ffd76a', 'left', 900);
  if (S.boostT > 0) hudText('BOOST', 212, 46, 18, '#54e0ff', 'left', 900);
  drawCompass();
  // top-right score block
  panel(W - 318, 14, 300, 96, 14);
  hudText('SCORE', W - 298, 44, 15, '#ffb98a', 'left', 900);
  hudText(S.score.toLocaleString(), W - 298, 82, 36, '#ffd23e', 'left', 900);
  hudText(`COMBO x${S.combo}`, W - 148, 46, 20, S.combo > 2 ? '#54e0ff' : '#fff4e0', 'left', 900);
  hudText(fmtTime(S.raceT), W - 148, 82, 24, '#ffffff', 'left', 900);
  // bottom-left throttle + hull
  panel(18, H - 108, 252, 90, 14);
  hudText('THROTTLE', 38, H - 78, 14, '#ffb98a', 'left', 900);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.roundRect(38, H - 68, 160, 14, 7); ctx.fill();
  const tg = ctx.createLinearGradient(38, 0, 198, 0);
  tg.addColorStop(0, '#ffb84e'); tg.addColorStop(1, '#ff5a3c');
  ctx.fillStyle = tg;
  ctx.beginPath(); ctx.roundRect(38, H - 68, 160 * S.throttle, 14, 7); ctx.fill();
  hudText(`${Math.round(S.throttle * 100)}%`, 208, H - 55, 17, '#ffffff', 'left', 900);
  hudText('HULL', 38, H - 32, 14, '#ffb98a', 'left', 900);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < S.hull ? '#5cff96' : 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.roundRect(92 + i * 42, H - 44, 34, 14, 5); ctx.fill();
  }
  drawMinimap();
  // ring progress pips, bottom centre
  const pw = 12 * 30;
  panel(W / 2 - pw / 2 - 18, H - 62, pw + 36, 46, 12);
  for (let i = 0; i < 12; i++) {
    const x = W / 2 - pw / 2 + i * 30 + 15, y = H - 39;
    ctx.strokeStyle = i < S.ring ? '#5cff96' : i === S.ring ? '#ffd23e'
      : RINGS[i].boost ? '#54e0ff' : 'rgba(255,240,220,0.55)';
    ctx.lineWidth = i === S.ring ? 4 : 2.6;
    ctx.beginPath(); ctx.arc(x, y, 9.5, 0, TAU); ctx.stroke();
    if (i < S.ring) { ctx.fillStyle = '#5cff96'; ctx.beginPath();
      ctx.arc(x, y, 3.6, 0, TAU); ctx.fill(); }
  }
  // centre reticle + next-ring direction arrow
  ctx.strokeStyle = 'rgba(255,244,224,0.85)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.47, 17, 0, TAU); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 30, H * 0.47); ctx.lineTo(W / 2 - 21, H * 0.47);
  ctx.moveTo(W / 2 + 21, H * 0.47); ctx.lineTo(W / 2 + 30, H * 0.47);
  ctx.moveTo(W / 2, H * 0.47 - 30); ctx.lineTo(W / 2, H * 0.47 - 21);
  ctx.stroke();
  const ring = RINGS[S.ring];
  if (ring) {
    const p = project(ring.x, ring.y, ring.z);
    if (p && (p.x < 60 || p.x > W - 60 || p.y < 90 || p.y > H - 120)) {
      const a = Math.atan2(p.y - H * 0.47, p.x - W / 2);
      const ax = W / 2 + Math.cos(a) * 74, ay = H * 0.47 + Math.sin(a) * 74;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
      ctx.fillStyle = ring.boost ? '#54e0ff' : '#ffd23e';
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-9, -9); ctx.lineTo(-4, 0);
      ctx.lineTo(-9, 9); ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  // message banner + score popups
  if (S.msgT > 0 && S.msg) {
    ctx.font = '900 31px system-ui, sans-serif';
    const tw = ctx.measureText(S.msg).width;
    panel(W / 2 - tw / 2 - 26, 76, tw + 52, 52, 14);
    hudText(S.msg, W / 2, 112, 31, '#ffd76a', 'center', 900);
  }
  const pops = S.shot && S.popup ? [{ text: S.popup, t: 0.35 }] : S.popups;
  pops.forEach((p, i) => {
    const a = clamp(1.6 - p.t, 0, 1);
    ctx.globalAlpha = a;
    hudText(p.text, W / 2, 196 + i * 38 - p.t * 26, 30, '#ffffff', 'center', 900);
    ctx.globalAlpha = 1;
  });
  if (S.stall && S.mode === 'play' && Math.sin(S.t * 9) > -0.2) {
    hudText('⚠ STALL — NOSE DOWN, ADD POWER', W / 2, H - 96, 26, '#ff5a4e', 'center', 900);
  }
  const gap = Math.round(S.rivalZ - S.z);
  hudText(gap >= 0 ? `RIVAL +${gap} m` : `RIVAL ${gap} m — YOU LEAD`,
          W - 110, H - 268, 16, '#54e0ff', 'center', 900);
}
function drawCockpit() {
  // windshield pillars + glareshield
  ctx.fillStyle = '#241226';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(150, 0); ctx.lineTo(240, H);
  ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - 150, 0); ctx.lineTo(W - 240, H);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2e1830'; ctx.fillRect(0, 0, W, 34);
  // nose + prop blur ahead
  ctx.fillStyle = '#a83226';
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.685, 64, 22, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,220,0.16)';
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.635, 150, 18, 0, 0, TAU); ctx.fill();
  // instrument panel with lit gauges
  const py = H - 222;
  const pg = ctx.createLinearGradient(0, py, 0, H);
  pg.addColorStop(0, '#3a2138'); pg.addColorStop(1, '#1c0f22');
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.moveTo(120, H); ctx.lineTo(190, py + 26);
  ctx.quadraticCurveTo(W / 2, py - 34, W - 190, py + 26); ctx.lineTo(W - 120, H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,110,0.7)'; ctx.lineWidth = 2.4; ctx.stroke();
  const gauge = (x, y, r, frac, label, val, col) => {
    ctx.fillStyle = '#120a18'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,205,140,0.9)'; ctx.lineWidth = 3; ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
      ctx.strokeStyle = i > 8 ? '#ff5a4e' : 'rgba(255,240,220,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.80, y + Math.sin(a) * r * 0.80);
      ctx.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93); ctx.stroke();
    }
    const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = col; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
    ctx.shadowColor = col; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(na) * r * 0.78, y + Math.sin(na) * r * 0.78); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, TAU); ctx.fill();
    hudText(label, x, y + r * 0.54, 13, '#ffb98a', 'center', 900);
    hudText(val, x, y - r * 0.42, 17, '#ffffff', 'center', 900);
  };
  gauge(392, py + 96, 62, S.speed / 170, 'AIRSPEED KT', String(Math.round(S.speed)), '#ffd23e');
  gauge(540, py + 88, 70, 0.5 + S.bank * 0.42, 'ATTITUDE', `${Math.round(S.bank * 57)}°`, '#54e0ff');
  gauge(692, py + 96, 62, (S.y * 38) / 6000, 'ALTIMETER FT',
        Math.round(S.y * 38).toLocaleString(), '#5cff96');
  gauge(828, py + 96, 62, heading() / 360, 'HEADING', `${String(heading()).padStart(3, '0')}°`, '#ff9e5e');
  gauge(958, py + 96, 56, S.throttle, 'THROTTLE', `${Math.round(S.throttle * 100)}%`, '#ff5a3c');
  // attitude horizon ball detail
  ctx.save(); ctx.beginPath(); ctx.arc(540, py + 88, 52, 0, TAU); ctx.clip();
  ctx.translate(540, py + 88); ctx.rotate(-S.bank * 0.8);
  ctx.fillStyle = 'rgba(84,180,230,0.5)'; ctx.fillRect(-60, -60 + S.pitch * 14, 120, 60);
  ctx.fillStyle = 'rgba(200,110,60,0.55)'; ctx.fillRect(-60, S.pitch * 14, 120, 60);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(-44, S.pitch * 14); ctx.lineTo(44, S.pitch * 14); ctx.stroke();
  ctx.restore();
  // yoke
  ctx.strokeStyle = '#160a1c'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(W / 2 - 96, H - 6);
  ctx.quadraticCurveTo(W / 2 - 60, py + 128, W / 2, py + 138);
  ctx.quadraticCurveTo(W / 2 + 60, py + 128, W / 2 + 96, H - 6); ctx.stroke();
  ctx.strokeStyle = '#4a2a44'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(W / 2 - 96, H - 10);
  ctx.quadraticCurveTo(W / 2 - 60, py + 124, W / 2, py + 134);
  ctx.quadraticCurveTo(W / 2 + 60, py + 124, W / 2 + 96, H - 10); ctx.stroke();
  // warning lamps row
  const lamps = [['STALL', S.stall, '#ff5a4e'], ['BOOST', S.boostT > 0, '#54e0ff'],
                 ['GEAR', S.ring >= 12, '#5cff96'], ['RIVAL', S.rivalZ > S.z, '#ffd23e']];
  lamps.forEach(([label, on, col], i) => {
    const x = 452 + i * 128, y = py + 16;
    ctx.fillStyle = on ? col : 'rgba(255,255,255,0.13)';
    if (on) { ctx.shadowColor = col; ctx.shadowBlur = 16; }
    ctx.beginPath(); ctx.roundRect(x - 46, y - 13, 92, 26, 7); ctx.fill();
    ctx.shadowBlur = 0;
    hudText(label, x, y + 6, 14, on ? '#1c0f22' : 'rgba(255,240,220,0.5)', 'center', 900);
  });
}
function drawTitle() {
  ctx.fillStyle = 'rgba(16,6,24,0.42)'; ctx.fillRect(0, 0, W, H);
  panel(70, 88, 600, 524, 22);
  hudText('EMBER', 112, 208, 92, '#ffd23e', 'left', 900);
  hudText('CANYON', 112, 292, 92, '#ff8a3d', 'left', 900);
  hudText('SUNSET RING RACE', 116, 338, 30, '#54e0ff', 'left', 900);
  const lines = [
    'Twelve glowing rings down a strata canyon at dusk.',
    'Beat the rival ghost, burn the cyan boost gates,',
    'thread the stone arch, then land on runway 07.',
    '',
    '← → / A D   bank        ↓ ↑ / S W   climb · dive',
    'SHIFT / CTRL  throttle    SPACE  boost',
    'Drag mouse to steer · C cockpit · P pause · R restart',
  ];
  lines.forEach((l, i) => hudText(l, 116, 386 + i * 27, 20, '#fff4e0', 'left', 700));
  const pulse = 0.75 + Math.sin(S.t * 4) * 0.25;
  ctx.globalAlpha = pulse;
  hudText('▶  PRESS ENTER OR CLICK TO FLY', 116, 588, 27, '#5cff96', 'left', 900);
  ctx.globalAlpha = 1;
}
function drawFinish() {
  ctx.fillStyle = 'rgba(16,6,24,0.52)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 360, 150, 720, 420, 22);
  hudText(S.finished ? '🏆  RACE COMPLETE' : 'EMBER DOWN', W / 2, 248, 54,
          S.finished ? '#ffd23e' : '#ff8a7a', 'center', 900);
  hudText(S.landMsg, W / 2, 306, 21, '#fff4e0', 'center', 700);
  hudText(`SCORE  ${S.score.toLocaleString()}`, W / 2, 376, 44, '#ffffff', 'center', 900);
  hudText(`TIME ${fmtTime(S.raceT)}   ·   BEST COMBO x${S.bestCombo}   ·   RINGS ${S.ring}/12`,
          W / 2, 430, 23, '#ffd76a', 'center', 800);
  hudText('PRESS ENTER OR R TO RACE AGAIN', W / 2, 512, 25, '#5cff96', 'center', 900);
}

/* ---------------- frame ---------------- */
function draw() {
  camX = S.x * 0.60; camY = S.y + 10.5; camZ = S.z - 44;
  ctx.save();
  if (S.shake > 0) ctx.translate((hash(S.t * 91) - 0.5) * S.shake,
                                  (hash(S.t * 57) - 0.5) * S.shake);
  // gentle world roll against the bank sells the turn
  ctx.translate(W / 2, H * 0.52); ctx.rotate(-S.bank * 0.16);
  ctx.translate(-W / 2, -H * 0.52);
  drawSky();
  drawCanyon();
  drawRings();
  // rival ghost ahead
  const rp = project(S.rivalX, S.rivalY, S.rivalZ);
  if (rp && rp.dz > 30 && rp.dz < 900) {
    drawPlane(rp.x, rp.y, clamp(rp.s * 20, 24, 148),
              Math.sin(S.t * 0.9) * 0.34, RIVAL_PAINT, true);
    if (rp.dz < 620) hudText('RIVAL', rp.x, rp.y - clamp(rp.s * 20, 24, 148) * 0.95,
                             15, '#54e0ff', 'center', 900);
  }
  drawParticles();
  ctx.restore();
  drawSpeedLines();
  if (S.cam === 'cockpit') drawCockpit();
  else drawPlane(W / 2 + S.vx * 1.1, H * 0.705 - S.pitch * 16, 160, S.bank * 0.92,
                 PLAYER_PAINT, false);
  if (S.flash > 0) { ctx.fillStyle = `rgba(255,70,50,${S.flash * 0.4})`;
                      ctx.fillRect(0, 0, W, H); }
  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,4,24,0.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (S.mode === 'title') { drawTitle(); return; }
  drawHUD();
  if (S.mode === 'pause') {
    ctx.fillStyle = 'rgba(16,6,24,0.5)'; ctx.fillRect(0, 0, W, H);
    hudText('PAUSED — P TO RESUME', W / 2, H / 2, 44, '#ffd76a', 'center', 900);
  }
  if (S.mode === 'finish') drawFinish();
}
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!S.shot) step(dt); else S.t += 0;   // shot poses stay frozen for capture
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
