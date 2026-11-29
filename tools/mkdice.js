// Makes sounds/dice-roll.wav, the sound of a d20 rolled on a wooden table, entirely from arithmetic: no recording
// of any kind goes into it. Run: node tools/mkdice.js (it makes the same file every time).
//
// It works the way the real thing does. The die bounces, each bounce quicker and softer than the last, and each
// one is a tiny push on the table. The table is a set of resonances, close together and unevenly spaced as a wooden
// board's are, that ring when pushed. Wood soaks up high notes much faster than low ones, which is what makes a
// knock sound like wood. Where the die lands decides how strongly each resonance is pushed, so no two knocks are
// alike, and a softer landing pushes for longer, which makes it duller. The die adds a short click of its own. As
// it settles it rocks on its faces, with a faint scrape.
const fs = require('fs'), path = require('path');
const RATE = 44100, LENGTH = 0.68, N = Math.round(RATE * LENGTH), LEVEL = 0.042, PEAK = 0.85;

// (a small random number generator with a fixed start, so the file is always the same)
let seed = 1204;
function rnd() { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const between = (a, b) => a + (b - a) * rnd();

// A resonance: a note that rings when pushed and dies away (freq in Hz, ring in seconds).
function resonance(freq, ring, gain) {
  const r = Math.exp(-1 / (ring * RATE)), w = 2 * Math.PI * freq / RATE;
  return { a1: 2 * r * Math.cos(w), a2: -r * r, g: gain * Math.sin(w) };
}

// The table: about forty resonances from 130 Hz up. Each rings for a set number of cycles (fewer for high notes),
// and the ones that give a solid board its "tock", around 350 to 1500 Hz, are strongest.
const TABLE = [];
for (let f = 132; f < 5200; f += between(62, 112) * (1 + f / 5000)) {
  const tock = Math.exp(-Math.pow(Math.log2(f / 720) / 1.35, 2));
  TABLE.push({ f, ring: between(11, 17) / (Math.PI * f) / (1 + f / 6000), gain: (0.34 + 0.8 * tock) * between(0.65, 1.2) * (1 + f / 2400),
    nx: 1 + Math.floor(rnd() * 5) + f / 900, ny: 1 + Math.floor(rnd() * 4) + f / 1300 });
}

const left = new Float64Array(N), right = new Float64Array(N);
function ring(out, start, push, res) {
  let y1 = 0, y2 = 0;
  for (let i = 0; start + i < N && i < RATE * 0.22; i++) {
    const y = (i < push.length ? push[i] : 0) + res.a1 * y1 + res.a2 * y2;
    y2 = y1; y1 = y;
    out[start + i] += y * res.g;
  }
}
// One landing: time in seconds, loudness from 0 to 1, where on the table (x and y, 0 to 1).
function land(time, loud, x, y) {
  const start = Math.round(time * RATE);
  // The push: a smooth bump, 0.14 ms long for a hard landing up to about 0.5 ms for the softest, a little rough.
  const len = Math.round(RATE * (0.00014 + 0.00036 * Math.pow(1 - loud, 1.8)) * between(0.9, 1.15));
  const push = Array.from({ length: len }, (_, i) => Math.pow(Math.sin(Math.PI * (i + 0.5) / len), 1.5) * (1 + between(-0.18, 0.18)));
  const sum = push.reduce((a, b) => a + b, 0);
  for (let i = 0; i < len; i++) push[i] *= loud / sum;

  const hit = new Float64Array(N);
  for (const m of TABLE) {
    const where = Math.sin(Math.PI * m.nx * (0.12 + 0.76 * x)) * Math.sin(Math.PI * m.ny * (0.12 + 0.76 * y));
    ring(hit, start, push, resonance(m.f, m.ring, m.gain * (0.22 * Math.sign(where || 1) + 0.78 * where)));
  }
  // The die's own click: quiet, very short, and different each time, as it lands on another corner or edge.
  const turn = between(0.88, 1.14);
  for (const [f, g] of [[2700, 2.6], [4100, 2.9], [6300, 2.2]]) ring(hit, start, push, resonance(f * turn * between(0.97, 1.03), between(0.0006, 0.0011), g * between(0.5, 1.1)));
  // The surfaces meeting: a breath of soft noise.
  let a = 0, b = 0;
  for (let i = 0; start + i < N && i < RATE * 0.012; i++) {
    const n = rnd() * 2 - 1; a += 0.5 * (n - a); b += 0.12 * (a - b);
    hit[start + i] += (a - b) * 0.3 * loud * Math.min(1, i / 8) * Math.exp(-i / (RATE * 0.0013));
  }
  // It's heard from a little left to a little right as the die crosses the table, the far ear a moment later.
  const pan = 0.38 + 0.24 * x, gl = Math.cos(pan * Math.PI / 2), gr = Math.sin(pan * Math.PI / 2), late = Math.round((x - 0.5) * 12);
  for (let i = start; i < N; i++) {
    const l = i - Math.max(0, late), r = i - Math.max(0, -late);
    if (l >= 0) left[i] += hit[l] * gl;
    if (r >= 0) right[i] += hit[r] * gr;
  }
}

// The roll: each gap is shorter than the one before and each landing softer, neither evenly. While it's tumbling, a
// second corner often follows the first. At the end it rocks from face to face, quickly and very softly.
let time = 0.004, gap = 0.112, loud = 1, x = 0.2, y = 0.45;
while (time < 0.5 && loud > 0.06) {
  land(time, loud * between(0.84, 1), x, y);
  if (gap > 0.035 && rnd() < 0.8) land(time + between(0.008, 0.021), loud * between(0.2, 0.5), x + 0.02, y + between(-0.03, 0.03));
  time += gap * between(0.84, 1.16);
  x = Math.min(0.85, x + gap * between(0.9, 1.4)); y = Math.min(0.8, Math.max(0.2, y + between(-0.07, 0.07)));
  gap *= between(0.74, 0.88); loud *= between(0.7, 0.86);
}
const settle = Math.min(time, 0.47);
let rock = 0.023, soft = 0.085;
for (let t = settle, i = 0; i < 5 && t < 0.58; i++) { land(t, soft, x + between(-0.01, 0.01), y); t += rock * between(0.85, 1.15); rock *= 0.8; soft *= 0.72; }
// (the scrape as it turns to a stop: soft noise that comes and goes with the rocking)
let s1 = 0, s2 = 0;
for (let i = Math.round((settle - 0.12) * RATE), from = i, n = Math.round(0.2 * RATE); i - from < n && i < N; i++) {
  const at = (i - from) / n, v = rnd() * 2 - 1; s1 += 0.2 * (v - s1); s2 += 0.05 * (s1 - s2);
  const scrape = (s1 - s2) * 0.0035 * Math.sin(Math.PI * at) * (0.55 + 0.45 * Math.sin(2 * Math.PI * 6 * at));
  left[i] += scrape * 0.65; right[i] += scrape * 0.8;
}

// The room: a few faint, dull reflections, different for each ear. Then a fade to silence at the end.
const L = Float64Array.from(left), R = Float64Array.from(right);
function reflect(from, to, ms, gain) {
  const d = Math.round(ms * RATE / 1000); let low = 0;
  for (let i = d; i < N; i++) { low += 0.3 * (from[i - d] - low); to[i] += low * gain; }
}
for (const [ms, g] of [[5.3, 0.13], [9.1, 0.1], [14.7, 0.075], [22.9, 0.05], [34.1, 0.03]]) {
  reflect(right, L, ms, g); reflect(left, L, ms * 1.37, g * 0.7); reflect(left, R, ms * 1.09, g); reflect(right, R, ms * 1.49, g * 0.7);
}
const fade = Math.round(RATE * 0.04);
for (const side of [L, R]) {
  // (below about 70 Hz there's only the push itself, not sound)
  let slow = 0; const k = 1 - Math.exp(-2 * Math.PI * 70 / RATE);
  for (let i = 0; i < N; i++) { slow += k * (side[i] - slow); side[i] -= slow; }
  for (let i = 0; i < fade; i++) side[N - 1 - i] *= i / fade;
}
// Set to a fixed average level, unless that would make the loudest knock too loud.
let top = 0, power = 0;
for (let i = 0; i < N; i++) { top = Math.max(top, Math.abs(L[i]), Math.abs(R[i])); power += Math.pow((L[i] + R[i]) / 2, 2); }
const scale = Math.min(LEVEL / Math.sqrt(power / N), PEAK / top);

const out = Buffer.alloc(44 + N * 4);
out.write('RIFF', 0); out.writeUInt32LE(36 + N * 4, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16);
out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22); out.writeUInt32LE(RATE, 24); out.writeUInt32LE(RATE * 4, 28);
out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  out.writeInt16LE(Math.round(L[i] * scale * 32767), 44 + i * 4);
  out.writeInt16LE(Math.round(R[i] * scale * 32767), 46 + i * 4);
}
const file = path.resolve(__dirname, '..', 'sounds', 'dice-roll.wav');
fs.writeFileSync(file, out);
console.log(`${path.relative(process.cwd(), file)}: ${LENGTH} s, ${out.length} bytes, ${TABLE.length} table resonances`);
