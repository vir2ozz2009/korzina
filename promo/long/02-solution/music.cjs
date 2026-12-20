/**
 * Korzina · PROMO-LONG-02 «Решение»
 * Original instrumental continuation, no sound effects / no external samples.
 * node music.cjs [music.wav]     Requires just Node.js 18+
 *
 * Grid: part 1 v5 final D hit at 65.600, cut at 68.000.
 * Five quarter notes later, 0.32727 s into part 2, the theme returns.
 * The side-by-side comparison opens on B minor at 54.873, back to D at 57.600.
 * At 98.509 the last D chord rings into the second closing title.
 */
const fs = require("node:fs");
const rate = 48000,
  count = rate * 102,
  beat = 60 / 110;
const first = 65.6 - 68 + 5 * beat,
  tau = Math.PI * 2;
const { sin, cos, exp, sqrt, min, max, round, tanh, log10 } = Math;
let rng = 20401042;
function random() {
  rng ^= rng << 13;
  rng ^= rng >>> 17;
  rng ^= rng << 5;
  return ((rng >>> 0) / 4294967296 - 0.5) * 3.4641;
}
const bus = () => [new Float64Array(count), new Float64Array(count)];
const mix = bus(),
  keys = bus();
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
function play(dest, at, sec, pan, level, generate) {
  const k = round(at * rate),
    end = min(count - k, round(sec * rate));
  const p = level * sqrt(1 - pan),
    q = level * sqrt(1 + pan);
  const L = dest[0],
    R = dest[1];
  for (let i = max(0, -k); i < end; i++) {
    const t = i / rate,
      sample = generate(t, sec - t);
    L[k + i] += sample * p;
    R[k + i] += sample * q;
  }
}
function env(t, left, attack, decay, release) {
  return (1 - exp(-attack * t)) * exp(-decay * t) * min(1, left / release);
}
// Rounded electric piano, a quiet pair of slightly detuned reeds in the body.
function piano(at, n, level, pan, sec, slow = false) {
  const w = tau * hz(n);
  play(keys, at, sec, pan, level, (t, left) => {
    const p = w * t;
    const tone =
      sin(p + 0.35 * exp(-13 * t) * sin(2 * p)) +
      0.42 * sin(p * 0.9976) +
      0.16 * sin(2.002 * p) +
      0.046 * sin(p * 4.006);
    return tone * env(t, left, slow ? 21 : 127, slow ? 0.95 : 1.42, 0.18);
  });
}
// Bell-like plucked melody and a soft dotted echo on the opposite side.
function pluck(at, n, level, pan, decay = 5.6) {
  const w = tau * hz(n);
  const playOne = (a, v, x) =>
    play(keys, a, 1.38, x, v, (t, left) => {
      const p = w * t;
      return (
        env(t, left, 345, decay, 0.16) *
        (sin(p + 0.48 * exp(-18 * t) * sin(1.002 * p)) + 0.164 * sin(2.002 * p) + 0.037 * sin(3.007 * p))
      );
    });
  playOne(at, level, pan);
  playOne(at + beat * 0.75, level * 0.155, pan < 0 ? 0.62 : -0.62);
}
function bass(at, n, amp, sec = 0.535) {
  const w = tau * hz(n);
  play(mix, at, sec, 0, amp, (t, left) => {
    const p = w * t;
    return (
      env(t, left, 67, sec > 0.8 ? 2.45 : 2.81, min(sec * 0.26, 0.126)) *
      (sin(p) + 0.285 * sin(2 * p) + 0.061 * sin(3 * p))
    );
  });
}
function drums(at, amp, snare) {
  play(
    mix,
    at,
    0.39,
    0,
    amp * 0.39,
    (t, left) => env(t, left, 870, 11.8, 0.043) * sin(tau * (52 * t + 2.2 * (1 - exp(-57 * t)))),
  );
  if (snare) {
    let prev = 0;
    play(mix, at + 0.008, 0.19, 0.045, amp, (t, left) => {
      const noise = random(),
        clap = (noise + prev) * (0.79 - 0.28 * cos(532 * t));
      prev = noise;
      return env(t, left, 950, 27, 0.04) * (0.043 * clap + 0.065 * exp(-6 * t) * sin(tau * 186 * t));
    });
  }
}
function hat(at, level, pan, long = false) {
  let prev = 0;
  play(mix, at, long ? 0.156 : 0.092, pan, level, (t, left) => {
    const noise = random(),
      hi = noise - prev;
    prev = noise;
    return env(t, left, 1060, long ? 34 : 61, 0.021) * hi;
  });
}
// Bass, piano voicing and the melody on 0, 3, 6, 10, 13 sixteenths.
const chords = {
  D: [38, [50, 54, 57, 61, 64], [74, 69, 76, 73, 69]],
  C: [37, [49, 52, 57, 59, 64], [71, 64, 69, 64, 69]],
  B: [35, [47, 54, 57, 62, 66], [74, 69, 78, 76, 74]],
  G: [43, [54, 55, 57, 59, 62], [71, 62, 69, 67, 71]],
  F: [42, [52, 54, 57, 61, 62], [74, 69, 76, 74, 69]],
  E: [40, [52, 55, 59, 62, 66], [71, 67, 74, 71, 66]],
  A: [45, [52, 57, 59, 61, 64], [71, 69, 73, 76, 73]],
  R: [38, [50, 54, 57, 62, 66], [74, 69, 78, 76, 74]],
};
// The opening rewind and order comparison use lighter piano voicings.
// The last phrase resolves to the same D triad heard at the end of the intro.
const bars = [
  // harmony, drum weight, pluck weight, bass weight, optional melody, rhythm
  ["D", 0.4, 0.84, 0.73],
  ["C", 0.84, 0.87, 0.91],
  ["B", 0.2, 0.66, 0.67, [78, 74, 69, 66, 62]],
  ["G", 0.92, 0.98, 0.94],
  ["F", 0.96, 0.97, 0.96],
  ["A", 0.99, 0.99, 0.98],
  ["G", 0.87, 0.91, 0.94, [74, 71, 69, 71, 67]],
  ["F", 0.85, 0.9, 0.91, [69, 66, 64, 73, 69]],
  ["E", 0.88, 0.9, 0.92, [66, 67, 71, 74, 71], [0, 4, 7, 10, 14]],
  ["A", 0.88, 0.92, 0.92, [69, 71, 73, 76, 73], [0, 2, 6, 10, 14]],
  ["B", 0.89, 0.95, 0.91],
  ["G", 0.91, 0.93, 0.97, [71, 67, 69, 74, 71]],
  ["D", 0.95, 1, 0.99],
  ["C", 0.91, 0.89, 0.94],
  ["B", 0.89, 0.91, 0.94],
  ["G", 0.91, 0.99, 0.93],
  ["F", 0.93, 0.91, 0.96, [69, 74, 76, 74, 69]],
  ["E", 0.88, 0.92, 0.9, [71, 74, 78, 76, 74], [0, 4, 7, 9, 13]],
  ["A", 0.78, 0.74, 0.9, [73, 69, 71, 76, null]],
  ["G", 0.77, 0.76, 0.83, [71, 67, 69, null, 67]],
  ["E", 0.83, 0.79, 0.85, [66, null, 67, 71, 74]],
  ["F", 0.85, 0.89, 0.91, [69, 66, 74, 76, 74]],
  ["G", 0.88, 0.9, 0.92, [71, 74, 69, 71, 74]],
  ["A", 0.95, 0.95, 0.97, [71, 69, 73, 76, 73]],
  ["D", 0.95, 0.92, 0.92, [74, 69, 76, 74, null]],
  // Lost order. A short downward line and a rest before the major answer.
  ["B", 0, 0.59, 0.67, [74, 69, 66, 62, null], [0, 3, 6, 10, 13]],
  // Order received. Four rising notes from a new downbeat on beat 2.
  ["R", 1, 1.02, 1, [69, 74, 78, 81, null], [0, 2, 5, 8, 13]],
  ["G", 0.89, 0.94, 0.9, [79, 74, 71, 69, 71]],
  ["D", 0.75, 0.74, 0.8, [74, null, 76, 73, 69]],
  ["C", 0.76, 0.78, 0.83, [71, 64, null, null, 69]],
  ["B", 0.79, 0.72, 0.87, [74, 69, 66, 69, 71]],
  ["G", 0.88, 0.9, 0.9, [71, 67, 69, 74, 71]],
  // Buyer and seller. Two variations of one figure, slightly left then right.
  ["F", 0.82, 0.83, 0.9, [69, 74, 76, null, 74], [0, 3, 6, 10, 12]],
  ["E", 0.84, 0.83, 0.9, [67, 71, 74, null, 71], [0, 3, 6, 10, 12]],
  ["A", 0.79, 0.78, 0.9, [73, 69, 71, 76, null]],
  // Seller opens the existing order without a second time jump.
  ["G", 0.8, 0.78, 0.85, [71, 67, 69, 74, 67]],
  ["E", 0.81, 0.8, 0.86, [66, 67, 71, 74, 71]],
  ["F", 0.8, 0.85, 0.84, [69, 66, 74, 76, 74]],
  ["G", 0.86, 0.9, 0.9, [71, 67, 69, 71, 74]],
  ["B", 0.84, 0.88, 0.92, [74, 69, 78, 76, 74]],
  ["A", 0.86, 0.95, 0.9, [71, 69, 73, 76, 73]],
  // Order accepted. Leave a gap for the buyer notification.
  ["D", 0.89, 0.87, 0.91, [74, 69, null, null, 73]],
  ["F", 0.83, 0.86, 0.87, [74, 76, 78, 76, 74]],
  ["G", 0.78, 0.8, 0.85, [71, 67, 69, 74, 71]],
  ["A", 0.65, 0.72, 0.81, [69, 71, 73, 76, null]],
  ["R", 0.48, 0.81, 0.81, [74, 78, 81, null, null]],
];
// Quiet pickup leads out of the darkness under the bulb.
for (const [i, n] of [57, 62, 66].entries()) piano(0.024 + i * 0.023, n, 0.027, -0.4 + 0.4 * i, 0.78, true);
pluck(first - beat * 0.5, 69, 0.039, 0.14, 6.8);
for (let i = 0; i < bars.length; i++) {
  const [name, dr, mel, bs, notes, positions = [0, 3, 6, 10, 13]] = bars[i];
  const [root, voicing, motif] = chords[name],
    a = first + (i * 4 + (i === 26 ? 1 : 0)) * beat;
  const space = i === 2 || i === 25,
    end = i === bars.length - 1,
    short = i === 26;
  for (let j = 0; j < voicing.length; j++) {
    const n = voicing[j],
      p = [-0.24, -0.42, 0.13, 0.48, 0.36][j];
    piano(
      a + j * 0.0037,
      n,
      (space ? 0.041 : 0.052) * (j < 3 ? 1 : 0.82),
      p,
      end ? 2.9 : short ? 1.71 : 2.26,
      space,
    );
    if (!space && !end && !short && j > 0) {
      piano(a + 2.5 * beat + j * 0.004, n, 0.027, -p, 1.02);
    }
  }
  for (let j = 0; j < 4; j++) {
    const q = a + j * beat;
    if (
      (end && j > 0) ||
      (i === 0 && j === 1) ||
      (short && j === 3) ||
      (i === 1 && j > 0) ||
      !dr
    )
      continue;
    drums(q, dr * (j % 2 ? 0.87 : 1), j % 2 === 1 && i !== 0);
    if (!end && i > 0) hat(q + beat * 0.5, 0.0101 * dr, j % 2 ? 0.34 : -0.24, j === 3 && i % 4 === 3);
    if (i >= 10 && i < 19 && j === 3 && i % 2) hat(q + beat * 0.75, 0.0045, -0.29);
  }
  bass(a, root, 0.221 * bs, space || end ? 1.25 : 0.562);
  if (!space && !end) {
    bass(a + 1.5 * beat, root, 0.177 * bs, 0.39);
    bass(a + 2.5 * beat, root, 0.185 * bs, 0.39);
    if (!short) bass(a + 3.25 * beat, root + 12, 0.115 * bs, 0.32);
  }
  const pitches = notes || motif;
  for (let j = 0; j < pitches.length; j++) {
    const n = pitches[j];
    if (!n) continue;
    pluck(
      a + (positions[j] * beat) / 4,
      n,
      mel * [0.098, 0.076, 0.093, 0.088, 0.071][j],
      i === 32 ? -0.29 : i === 33 ? 0.29 : j % 2 ? 0.23 : -0.2,
      end ? 3.68 : 5.15,
    );
  }
}
const last = first + (bars.length - 1) * 4 * beat;
for (const [i, n] of [50, 54, 57, 62, 66, 69].entries())
  piano(last + 1.5 * beat + i * 0.023, n, 0.019, -0.35 + i * 0.14, 2.42, true);
pluck(last + 2.5 * beat, 78, 0.046, 0.22, 3.0);
pluck(last + 3.25 * beat, 74, 0.052, -0.16, 2.75);
// Short stereo reflections only on pitched instruments.
for (let c = 0; c < 2; c++) {
  const src = keys[c],
    dst = mix[c];
  for (let i = 0; i < count; i++) dst[i] += src[i];
  for (const [ms, gain] of [
    [29, 0.052],
    [53, 0.037],
    [91, 0.031],
    [143, 0.019],
    [211, 0.013],
  ]) {
    const delay = round((rate * (ms + (c ? 6 : 0))) / 1000);
    for (let i = delay; i < count; i++) dst[i] += keys[1 - c][i - delay] * gain;
  }
}
function fade(t, a, b) {
  const x = min(1, max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}
const wav = Buffer.alloc(44 + count * 4);
wav.write("RIFF", 0);
wav.writeUInt32LE(wav.length - 8, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(2, 22);
wav.writeUInt32LE(rate, 24);
wav.writeUInt32LE(rate * 4, 28);
wav.writeUInt16LE(4, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(count * 4, 40);
let peak = 0,
  rms = 0;
for (let i = 0; i < count; i++) {
  const t = i / rate,
    rise = 0.54 + 0.46 * fade(t, 0.12, 2.35);
  const gain =
    rise *
    (1 - 0.22 * (fade(t, 3.0, 3.51) - fade(t, 6.26, 6.86))) *
    (1 - 0.16 * (fade(t, 54.61, 54.86) - fade(t, 57.3, 57.59))) *
    (1 - 0.21 * (fade(t, 64.29, 64.48) - fade(t, 65.01, 65.52))) *
    (1 - 0.21 * (fade(t, 90.76, 90.98) - fade(t, 91.47, 91.91))) *
    (1 - fade(t, 100.37, 101.88));
  for (let c = 0; c < 2; c++) {
    const v = 0.883 * tanh(mix[c][i] * 2.17 * gain);
    peak = max(peak, Math.abs(v));
    rms += v * v;
    wav.writeInt16LE(round(v * 32767), 44 + i * 4 + c * 2);
  }
}
fs.writeFileSync(process.argv[2] || "music.wav", wav);
console.log("Peak dBFS", 20 * log10(peak), "RMS dBFS", 10 * log10(rms / (2 * count)));
