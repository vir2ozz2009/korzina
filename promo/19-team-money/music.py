"""Korzina 19 — original instrumental in A major, 110 BPM, no samples."""
import wave
from pathlib import Path
import numpy as np

SR, FPS, SECONDS = 48_000, 30, 31.4
BEAT, TAU = 60 / 110, 2 * np.pi
TAPS = (212, 246, 313, 343, 373, 393, 411, 498, 534, 758, 790)
CUTS = ((23, 376), (25, 409))
rng = np.random.default_rng(191042)
score = np.zeros((round(SR * SECONDS), 2))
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


# The opening motif is answered by the keys in the second half.
A = [52, 56, 59, 61]
D = [54, 57, 61, 64]
Bm = [50, 54, 57, 61]
E = [52, 56, 59, 62]
Fsm = [52, 57, 61, 68]
bars = [
    (33, A, [(0, 73), (.75, 76), (2, 71), (2.5, 69)]),
    (38, D, [(.5, 69), (1, 73), (1.75, 76), (3, 78)]),
    (35, Bm, [(0, 74), (.75, 73), (2.5, 71), (3, 69)]),
    (40, E, [(.5, 68), (1.5, 71), (2, 76)]),
    (42, Fsm, [(0, 73), (1.5, 69), (2.25, 73), (3, 76)]),
    (38, D, [(.5, 78), (1.25, 76), (2, 73), (3, 69)]),
    (35, Bm, [(0, 74), (1, 73), (2, 71), (3.5, 69)]),
    (40, E, [(.5, 68), (1.5, 71), (2.5, 76), (3.25, 74)]),
    (33, A, [(0, 73), (.75, 76), (2, 81), (3, 76)]),
    (38, D, [(.5, 78), (1.5, 76), (2.5, 73), (3.25, 69)]),
    (35, Bm, [(0, 71), (.75, 74), (1.5, 78), (2.5, 76), (3.5, 74)]),
    (40, E, [(.25, 71), (1, 69), (2, 68), (2.75, 71), (3.5, 76)]),
]
for bar, (root, chord, notes) in enumerate(bars):
    start = bar * 4
    keys(start, chord, .053, 2.38 * BEAT)
    keys(start + 2.5, chord, .036, 1.46 * BEAT)
    bass(start, root, .179, .61)
    bass(start + 1.5, root, .128, .33)
    bass(start + 2.5, root, .138, .41)
    if bar in (1, 4, 5, 7, 9, 10):
        bass(start + 3.25, root + 12, .082, .24)
    for n in range(4):
        beat = start + n
        if beat in (9, 10):  # let the question breathe
            continue
        pulse(beat, .34 if beat in (23, 25) else [.310, .185, .252, .197][n])
        if n % 2 and bar:
            clap(beat)
        hat(beat + .51, .013, .36 * (-1) ** n)
        if bar in (1, 4, 5, 6, 9, 10) and n % 2:
            hat(beat + .77, .0075, -.32, .016)
    for j, (offset, key) in enumerate(notes):
        lead(start + offset, key, .088 if j == 0 else .073, .2 * (-1) ** j, .25)

# The last pair of ticks follows the two items in Olga's list.
keys(48, A, .046, 1.54)
keys(50.5, E, .039, .72)
for beat, note in [(48, 73), (49, 76), (50, 74), (51, 71)]:
    pulse(beat, .294 if beat % 2 == 0 else .202)
    if beat % 2:
        clap(beat)
    hat(beat + .51, .012, .26 * (-1) ** beat)
    bass(beat, 33 if beat < 50 else 40, .125, .39)
    lead(beat + .25, note, .076, -.15, .19)

# Resolve the melody on the logo. A gentle final chord under the button.
pulse(52, .317)
bass(52, 33, .184, 1.02)
keys(52, A, .055, 1.46)
for i, key in enumerate([81, 76, 73]):
    lead(52 + i * .75, key, .092 - .009 * i, .12 * (-1) ** i, .32)
    hat(52.5 + i, .011 - .002 * i, .24 * (-1) ** i)
pulse(53, .178)
pulse(54, .210)
bass(54.5, 40, .119, .46)
keys(55, [52, 54, 59, 61], .054, 1.28)
pulse(55, .230)
bass(55, 33, .147, .95)
lead(55, 69, .090, 0, .37)


def rms(signal):
    return np.sqrt(np.mean(signal ** 2))


# One quiet new-message chime as the second request arrives.
for offset, key in [(0, 81), (.084, 88)]:
    t=clock(.40)
    tone=(np.sin(phase(key,t))+.11*np.sin(phase(key+12,t)))
    play(54/FPS+offset,.038*tone*envelope(t,.002,.083,.09),bus=effects)
assert rms(effects[86400:110400]) < .45*rms(score[86400:110400])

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
