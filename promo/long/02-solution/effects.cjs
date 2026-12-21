const fs = require("fs"),
  { taps, alerts } = require("./cues.js");
const music = fs.readFileSync("audio/music.wav"),
  fx = Buffer.alloc(music.length),
  mix = Buffer.alloc(music.length);
const sr = 48000,
  n = sr * 102,
  tau = 2 * Math.PI;
if (music.length !== 44 + n * 4 || music.readUInt32LE(24) !== sr) throw Error("Music format");
music.copy(fx, 0, 0, 44);
music.copy(mix, 0, 0, 44);
let seed = 18213;
const samples = new Float32Array(2 * n);
function add(t0, duration, vol, pan, src) {
  const k = Math.round(t0 * sr);
  for (let i = 0; i < sr * duration; i++) {
    const v = vol * src(i / sr);
    samples[2 * (k + i)] += v * Math.sqrt(1 - pan);
    samples[2 * (k + i) + 1] += v * Math.sqrt(1 + pan);
  }
}
const ping = (at, hz, amplitude, pan) =>
  add(
    at,
    0.61,
    amplitude,
    pan,
    (t) =>
      (1 - Math.exp(-760 * t)) *
      Math.exp(-10.5 * t) *
      (Math.sin(tau * hz * t) + 0.13 * Math.sin(tau * hz * 2.001 * t)) *
      (1 - t / 0.61),
  );
for (const [at, x] of taps) {
  add(at, 0.068, 0.115, (x - 195) / 850, (t) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (
      (1 - Math.exp(-1600 * t)) *
      Math.exp(-95 * t) *
      (0.91 * Math.sin(tau * (1050 * t - 3400 * t * t)) +
        0.47 * Math.sin(tau * t * 1980) +
        0.5 * (seed / 2147483648 - 1))
    );
  });
}
for (const at of alerts) {
  ping(at, 880, 0.105, -0.1);
  ping(at + 0.075, 1174.66, 0.116, 0.1);
}
ping(57.86, 1174.66, 0.078, -0.08);
ping(57.95, 1479.98, 0.071, 0.1);
// Щелчки механизма следуют за ходом минутной стрелки в начальной перемотке.
for (const [start, length, steps, sign] of [[3.49, 2.17, 22, -1]]) {
  for (let k = 0; k < steps; k += 2) {
    const q = (k + 0.5) / steps;
    const t = 0.5 - Math.sin(Math.asin(1 - 2 * q) / 3);
    const tone = 1560 + sign * (t - 0.5) * 760;
    add(
      start + t * length,
      0.046,
      0.043,
      sign * (t - 0.5) * 0.4,
      (dt) => (Math.sin(tau * tone * dt) + 0.5 * Math.sin(tau * 1.76 * tone * dt)) * Math.exp(-142 * dt),
    );
  }
}
ping(88.44, 987.77, 0.073, -0.06);
ping(88.54, 1318.51, 0.067, 0.07);
let peak = 0;
for (let i = 0; i < 2 * n; i++) {
  const j = 44 + 2 * i,
    v = Math.round(samples[i] * 32767),
    sum = music.readInt16LE(j) + v;
  peak = Math.max(peak, Math.abs(sum));
  fx.writeInt16LE(v, j);
  mix.writeInt16LE(sum, j);
}
fs.writeFileSync("audio/effects.wav", fx);
fs.writeFileSync("frames/mix.wav", mix);
console.log("48 kHz stereo, 102 s. Peak", 20 * Math.log10(peak / 32767), "dBFS");
