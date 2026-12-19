"""Korzina 20 — electric piano, soft plucks and brushed percussion in A major, 110 BPM, no samples."""
import wave
from pathlib import Path
import numpy as np

SR, FPS, SECONDS = 48_000, 30, 33
BEAT, TAU = 60 / 110, 2 * np.pi
TAPS = (156, 219, 354, 384, 462, 591, 685, 748, 778, 829, 855)
CUTS = ((0, 0), (33, 540), (55, 900))
rng = np.random.default_rng(201042)
score = np.zeros((SR * SECONDS, 2))
effects = np.zeros_like(score)


def clock(seconds):
    return np.arange(round(SR * seconds)) / SR


def phase(midi, t):
    return 440 * 2 ** ((midi - 69) / 12) * TAU * t


def envelope(t, attack, decay, release):
    return (1 - np.exp(-t / attack)) * np.exp(-t / decay) * np.minimum(1, (t[-1] - t) / release)


def play(seconds, samples, pan=0, bus=score):
    k = round(seconds * SR)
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


# Opening phrase over the storefront and the five-star review.
keys(0, [52, 56, 59, 64], .044, 1.54)
pulse(0, .24)
bass(0, 40, .128, .78)
for beat, note in [(0, 71), (.5, 73), (1.5, 76), (2.5, 71)]:
    lead(beat, note, .078, -.13, .25)
hat(1, .011, .25)
hat(2, .013, -.4)
pulse(2.5, .19)
bars = [
    (33, [52, 56, 61, 64], [(0,73), (.75,76), (1.5,78), (2.5,76), (3.5,73)]),
    (38, [54, 57, 61, 64], [(0,69), (1.5,73), (2,76), (3,78)]),
    (37, [52, 56, 59, 64], [(.5,76), (1.25,73), (2,71), (3,68)]),
    (42, [52, 57, 61, 66], [(0,69), (.5,73), (1,76), (1.5,78), (2,81), (3,76)]),
    (35, [54, 57, 61, 62], [(0,74), (.75,73), (1.5,71), (2.5,69), (3.5,66)]),
    (40, [52, 56, 59, 62], [(0,68), (1.5,71), (2,73), (3,76)]),
]
for i, (root, chord, melody) in enumerate(bars):
    b = 3.5 + 4*i
    keys(b, chord, .051, 1.24)
    keys(b+2.5, chord, .035, .76)
    bass(b, root, .166, .67)
    bass(b+1.5, root+12, .092, .24)
    bass(b+2.5, root, .144, .43)
    for j in range(4):
        pulse(b+j, [.325, .176, .255, .191][j])
        if j % 2:
            clap(b+j)
        if not (i == 5 and j == 3):
            hat(b+j+.51, .012, .36*(-1)**j)
        if i in [1, 3, 4] and j==1:
            hat(b+j+.77, .007, -.18, .017)
    for j, (d, pitch) in enumerate(melody):
        lead(b+d, pitch, .083 if j == 0 else .072, .17*(-1)**j, .235)
# Short piano answer as the review appears in the order.
keys(27.5, [52, 57, 61, 64], .046, 1.25)
keys(30, [54, 57, 61, 64], .039, .76)
keys(31.5, [52, 56, 59, 62], .038, .69)
for beat, note in [(27.5,33),(29,45),(30,38),(31.5,40)]:
    bass(beat, note, .15, .60)
for j in range(5):
    pulse(27.5+j, [.31,.181,.249,.19,.23][j])
    if j % 2:
        clap(27.5+j)
    hat(28+j, .012, .25*(-1)**j)
for beat, pitch in [(27.5,73), (28.25,76), (29,81), (30,78), (30.5,76), (31.5,71)]:
    lead(beat, pitch, .075, .16, .236)
# The second phrase begins at 18 seconds, as the seller opens a review.
# Thin out the percussion under the settings change, then bring back the hook.
answer = [
    (33, [52, 57, 61, 64], [(0,73), (1,76), (1.5,78), (2,76), (3,73)]),
    (42, [52, 57, 61, 66], [(0,69), (.75,73), (1.5,76), (2.5,73), (3.25,69)]),
    (38, [54, 57, 61, 64], [(0,73), (1,76), (2.5,78), (3,76)]),
    (35, [54, 57, 61, 62], [(0,74), (.75,73), (1.5,71), (2.5,69), (3.5,66)]),
    (40, [52, 56, 59, 62], [(0,68), (1,71), (1.5,73), (2.5,76), (3.5,71)]),
]
for i, (root, chord, melody) in enumerate(answer):
    b = 33 + 4*i
    keys(b, chord, .052, 1.31)
    keys(b+2.5, chord, .032, .69)
    bass(b, root, .164, .79)
    bass(b+2.5, root, .136, .54)
    if i != 2:
        bass(b+1.5, root+12, .084, .28)
    for j in range(4):
        pulse(b+j, [.33, .17, .242, .18][j])
        if j % 2 and i != 2:
            clap(b+j)
        hat(b+j+.51, .010, .3*(-1)**j)
    for j, (d, pitch) in enumerate(melody):
        lead(b+d, pitch, .082 if j == 0 else .070, -.16*(-1)**j, .25)
# Soft upper extensions on the exact product, order and settings transitions.
for second, key in [(5.2,78), (11,81), (23,81)]:
    lead(second / BEAT, key, .043, .23, .28)
keys(53, [52, 57, 59, 62], .043, .78)
bass(53, 40, .154, .73)
pulse(53, .294)
hat(53.5, .009, -.22)
lead(53, 69, .070, -.14)
lead(54, 68, .069, .14)
# Logo cadence on beat 55, exactly 30 seconds.
pulse(55, .337)
keys(55, [52, 57, 61, 64], .053, 1.5)
bass(55, 33, .17, 1.12)
for beat, pitch in [(55,73),(56,76),(56.5,78),(57,76)]:
    lead(beat, pitch, .08, -.11, .255)
for j in range(3):
    pulse(56+j, .179-.014*j)
    hat(55.5+j, .011, -.12)
keys(58, [57, 61, 64, 71], .05, 1.28)
bass(58, 45, .13, .90)
lead(58, 81, .082, .13, .33)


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
print(f"{SECONDS} s, {SR} Hz, peak {np.max(np.abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS")
