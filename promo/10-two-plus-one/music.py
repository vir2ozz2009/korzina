"""Korzina 10 — original instrumental in A major, 110 BPM, no samples."""
import wave
from pathlib import Path
import numpy as np

SR, FPS, FRAMES = 48_000, 30, 1088
BEAT, TAU = 60 / 110, 2 * np.pi
TAPS = (150, 204, 251, 272, 318, 345, 397, 432, 476, 579, 692, 710, 734, 842)
CUTS = ((61, 998),)
rng = np.random.default_rng(101042)
score = np.zeros((SR * FRAMES // FPS, 2))
effects = np.zeros_like(score)


def clock(seconds):
    return np.arange(round(SR * seconds)) / SR


def phase(midi, t):
    return 440 * 2 ** ((midi - 69) / 12) * TAU * t


def envelope(t, attack, decay, release):
    return (1 - np.exp(-t / attack)) * np.exp(-t / decay) * np.minimum(1, (t[-1] - t) / release)


shift = 0


def play(seconds, samples, pan=0, bus=score):
    k = round((seconds + shift) * SR)
    count = min(len(samples), len(bus) - k)
    if count > 0:
        bus[k:k+count] += samples[:count, None] * np.sqrt([1 - pan, 1 + pan])


def keys(beat, chord, gain, hold):
    t = clock(hold)
    env = envelope(t, .009, .77, .13)
    for j, key in enumerate(chord):
        p = phase(key, t)
        tine = np.sin(p + .34 * np.sin(2 * p) * np.exp(-10 * t))
        reed = .42 * np.sin(.996 * p) + .16 * np.sin(2.004 * p)
        pan = .38 * (j - 1.5)
        play(beat * BEAT + j * .006, gain * env * (tine + reed), pan)


def lead(beat, key, gain, pan=0, sustain=.20):
    t = clock(1.2)
    p = phase(key, t)
    tone = np.sin(p + .77 * np.sin(2 * p) * np.exp(-30 * t))
    tone += .28 * np.sin(2.001 * p) + .11 * np.sin(3.999 * p) * np.exp(-15 * t)
    sample = gain * tone * envelope(t, .0016, sustain, .13)
    play(beat * BEAT, sample, pan)
    play((beat + .75) * BEAT, .14 * sample, .64 if pan <= 0 else -.64)


def bass(beat, key, gain, hold):
    t = clock(hold)
    p = phase(key, t)
    body = np.sin(p) + .34 * np.sin(2 * p) + .11 * np.sin(3 * p)
    play(beat * BEAT, gain * body * envelope(t, .016, .42, .09))


def pulse(beat, gain):
    t = clock(.4)
    pitch = TAU * (52 * t + 2.26 * (1 - np.exp(-54 * t)))
    play(beat * BEAT, gain * np.sin(pitch) * envelope(t, .0009, .089, .05))


def clap(beat):
    t = clock(.18)
    rim = np.sin(phase(59, t)) * np.exp(-11 * t)
    noise = rng.normal(size=len(t))
    for i in range(3):
        tick = np.roll(noise, i * 201)
        color = tick + .64 * np.roll(tick, 1) - .48 * np.roll(tick, 3)
        signal = .037 * color + .042 * rim
        env = envelope(t, .0007, .012 if i < 2 else .046, .025)
        play(beat * BEAT + .008 * i, signal * env, (i - 1) * .36)


def hat(beat, gain, pan, length=.026):
    t = clock(.15)
    signal = np.diff(rng.standard_normal(len(t) + 1))
    play(beat * BEAT, gain * signal * envelope(t, .0012, length, .02), pan)



# Three plucks track the cups, followed by a syncopated A major groove.
keys(0, [52, 57, 61, 71], .055, 1.98)
bass(0, 33, .165, 1.23)
pulse(0, .295)
for sec, key, pan in [(.2, 69, -.38), (.6, 73, .38), (1, 76, 0)]:
    lead(sec / BEAT, key, .105, pan, .24)
pulse(2, .250)
bass(2.5, 40, .139, .44)
hat(2.51, .012, -.32)
hat(3.51, .013, .32)
lead(3, 81, .066, .09)
bars = [
    (38, [54, 57, 61, 64], [(0, 78), (.75, 76), (1.50, 73), (3, 69)]),
    (40, [56, 59, 62, 66], [(.5, 71), (1.25, 73), (2, 76), (3.5, 68)]),
    (33, [52, 57, 61, 71], [(0, 69), (.75, 73), (1.5, 76), (3, 81)]),
    (42, [54, 57, 61, 64], [(0, 80), (1, 76), (1.75, 73), (2.5, 69)]),
    (38, [54, 57, 61, 64], [(0, 74), (1, 76), (1.75, 78), (2.5, 81), (3.5, 78)]),
    (40, [56, 59, 62, 66], [(0, 76), (.75, 73), (1.5, 71), (2.5, 68)]),
]
for bar, (root, chord, notes) in enumerate(bars):
    if bar == 1:
        shift = 28 * BEAT
    start = 4 * (bar + 1)
    keys(start, chord, .051, 1.2)
    keys(start + 2.5, chord, .041, .57)
    bass(start, root, .181, .54)
    bass(start + 1.5, root + 7, .134, .32)
    bass(start + 2.5, root, .151, .34)
    if bar in (0, 2, 4):
        bass(start + 3.25, root + 12, .092, .22)
    for n in range(4):
        beat = start + n
        pulse(beat, [.334, .218, .282, .213][n])
        if n % 2:
            clap(beat)
        if beat != 27:
            hat(beat + .51, .014, .36 * (-1) ** n)
        if bar in (1, 2, 4) and n % 2:
            hat(beat + .77, .008, -.25, .014)
    for j, (offset, key) in enumerate(notes):
        lead(start + offset, key, .088 if j == 0 else .079, .16 * (-1) ** j)

# Keep the beat under the hint, accent the free item, then pause for the total.
keys(27.5, [52, 57, 61, 71], .049, 1.72)
bass(27.5,33,.156,1.38)
for beat, note in [(27.5,69),(28.5,73),(29.25,76),(30,81),(31,76),(32,71)]:
    lead(beat,note,.083,.09,.23)
for i in range(5):
    pulse(28+i,.256 if i%2==0 else .206)
    if i % 2: clap(28+i)
    if i<4: hat(28.5+i, .012, (-1)**i * .28)
keys(30.5,[56,59,62,66],.045,1.22)
bass(30.5,40,.15,.94)
bass(32,40,.13,.43)

# Resolve on the logo, repeat the three notes as a signature.
pulse(33.0, .315)
keys(33.0, [52, 57, 61, 71], .053, 1.39)
bass(33.0, 33, .187, 1.23)
for beat, key, pan in [(33.0, 69, -.26), (33.75, 73, .26), (34.5, 76, 0)]:
    lead(beat, key, .090, pan, .30)
for i in range(2):
    hat(34.0 + i, .012, (-1)**i * .28)
    pulse(34.5 + i, .221)
bass(35.5, 40, .143, .50)
keys(36.5, [52, 57, 61, 66], .056, 1.04)
lead(36.5, 81, .080, 0, .29)
bass(36.5, 33, .165, 1.04)
pulse(36.5, .234)

# Insert a quieter 22-beat phrase in the seller section. The buyer and logo retain their old melody.
shift = 0
original_rng = rng
rng = np.random.default_rng(1033)
for j, src in enumerate([1, 2, 3, 0, 4]):
    root, chord, notes = bars[src]
    b = 8 + 4 * j
    keys(b, chord, .048, 1.48)
    keys(b + 2.5, chord, .032, .61)
    bass(b, root, .162, .66)
    bass(b + 1.5, root + 7, .108, .32)
    bass(b + 2.5, root, .128, .36)
    for i, g in enumerate([.29, .18, .241, .18]):
        pulse(b + i, g)
        if i % 2:
            clap(b + i)
        hat(b + i + .51, .012, .31 * (-1)**i)
    for i, (off, note) in enumerate(notes):
        if i != 1:
            lead(b + off, note, .076, .13 * (-1)**i, .22)
keys(28, [54, 57, 62, 73], .047, 1.02)
bass(28, 35, .16, .72)
pulse(28, .282)
lead(28, 74, .078, -.12)
hat(28.51, .012, .18)
pulse(29, .183)
clap(29)
lead(29, 73, .070, .12)
# Six extra beats for the publication prompt and active promotion list.
keys(30, [54, 57, 61, 64], .044, 1.35)
bass(30, 38, .166, .76)
lead(30, 73, .07, .1, .26)
lead(31.5, 76, .07, -.12)
keys(32.5, [54, 57, 62, 66], .039, .64)
bass(32.5, 38, .14, .42)
keys(34, [54, 57, 62, 71], .042, .95)
bass(34, 35, .165, .7)
lead(34, 74, .079, .08, .26)
lead(35.25, 73, .069, -.12)
for i, gain in enumerate([.28, .19, .24, .18, .26, .20]):
    pulse(30 + i, gain)
    if i % 2:
        clap(30 + i)
    hat(30.51 + i, .012, .28 * (-1)**i)
rng = original_rng


def rms(signal):
    return np.sqrt(np.mean(signal ** 2))


# A dry fingertip sound for each visible tap, at least 7 dB under the music.
for frame in TAPS:
    t = clock(.049)
    snap = np.sin(phase(87, t)) + .38 * np.sin(phase(95, t))
    texture = .18 * np.diff(rng.standard_normal(len(t) + 1))
    cue = .076 * (snap + texture) * envelope(t, .00022, .012, .01)
    k = frame * (SR // FPS)
    bed = score[k:k+len(t)]
    cue *= min(1, .44 * rms(bed) / rms(cue))
    play(frame / FPS, cue, bus=effects)
    assert rms(effects[k:k+len(t)]) < .45 * rms(bed)

for beat, frame in CUTS:
    assert abs(beat * BEAT * FPS - frame) < .5
master = np.tanh((score + effects) * 1.84)
master *= .875 / np.max(np.abs(master))
master[-24480:] *= np.cos(np.linspace(0, np.pi / 2, 24480))[:, None] ** 2
Path("frames").mkdir(exist_ok=True)
with wave.open("frames/track.wav", "wb") as f:
    f.setparams((2, 2, SR, 0, "NONE", ""))
    f.writeframes(np.rint(master * 32767).astype("<i2").tobytes())
print(f"{FRAMES / FPS:.3f} s, {SR} Hz, peak {np.max(np.abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS")
