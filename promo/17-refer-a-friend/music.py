"""Korzina 17 v4 — call and response in A major, 110 BPM, no samples."""
import wave
from pathlib import Path
import numpy as np

SR, FPS, SECONDS = 48_000, 30, 38.8
BEAT, TAU = 60 / 110, 2 * np.pi
TAPS = (126, 162, 706, 766, 814)
OFFSET = 1074 / FPS - 65 * BEAT
RESULTS = (882 / FPS - OFFSET) / BEAT
CUTS = ((RESULTS, 882), (65, 1074))
rng = np.random.default_rng(17041)
score = np.zeros((round(SR * SECONDS), 2))
effects = np.zeros_like(score)


def clock(seconds):
    return np.arange(round(SR * seconds)) / SR


def phase(midi, t):
    return 440 * 2 ** ((midi - 69) / 12) * TAU * t


def envelope(t, attack, decay, release):
    return (1 - np.exp(-t / attack)) * np.exp(-t / decay) * np.minimum(1, (t[-1] - t) / release)


def play(seconds, samples, pan=0, bus=score):
    k = round((seconds + (OFFSET if bus is score else 0)) * SR)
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


# An upbeat before the first downbeat. The hook returns one octave down
# as the response, then both voices come together on the closing chord.
lead(-.5, 76, .072, -.18, .11)
bars = [
    (38, [54,57,61,64], [(0,78),(.75,76),(1.5,73),(3,69)]),
    (40, [56,59,62,66], [(.25,71),(.75,73),(1.5,76),(2.75,71),(3.25,68)]),
    (37, [52,56,59,64], [(0,73),(.5,76),(1.5,80),(3,76)]),
    (42, [52,57,61,68], [(0,78),(.75,76),(1.5,73),(3,69)]),
    (38, [54,57,61,64], [(0,66),(.75,64),(1.5,61),(3,69)]),
    (40, [56,59,62,66], [(.25,71),(.75,73),(1.5,76),(2.75,71),(3.25,68)]),
    # Invitation accepted, order placed, reward posted.
    (37, [52,56,59,64], [(0,73),(.75,76),(1.5,80),(3,76)]),
    (42, [52,57,61,68], [(0,69),(.75,73),(1.5,76),(3,73)]),
    (38, [54,57,61,64], [(0,74),(.5,76),(1,78),(1.5,81),(3,78)]),
    (40, [56,59,62,66], [(.25,76),(.75,73),(1.5,71),(3.25,68)]),
    (42, [52,57,61,68], [(0,78),(.75,76),(2,73),(2.75,69),(3.5,66)]),
    (35, [54,57,61,62], [(0,71),(1,73),(1.75,74),(2.5,78),(3.5,76)]),
    (38, [54,57,61,64], [(0,78),(.75,76),(1.5,73),(2.5,69),(3.25,71)]),
    # The seller's report opens with an ascending major arpeggio.
    (33, [52,57,61,64], [(0,69)]),
    (37, [52,57,59,64], [(0,73),(.75,76),(1.5,69),(3,73)]),
    (38, [54,57,61,64], [(0,78),(.75,76),(1.5,73),(2.5,71),(3.25,69)]),
]
for index, (root, voicing, notes) in enumerate(bars):
    start = index * 4
    keys(start, voicing, .053, 1.41)
    keys(start+2.5, voicing, .037, .73)
    bass(start, root, .17, .64)
    bass(start+1.5, root+12, .114, .34)
    bass(start+2.5, root, .139, .59)
    for j in range(4):
        pulse(start+j,[.336,.19,.257,.183][j])
        if j % 2 and index != 2:
            clap(start+j)
        hat(start+j+.51,.014,.34*(-1)**j)
        if index % 2 and j % 2:
            hat(start+j+.77,.007,-.32,.019)
    for j,(offset,key) in enumerate(notes):
        lead(start+offset, key, .093 if j==0 else .079, .20*(-1)**index,.25)
for j, key in enumerate((73,76,81,85)):
    lead(RESULTS+j*.25, key, .112-j*.005, -.23+j*.15, .33)
hat(RESULTS,.023,.12,.085)
turn = len(bars) * 4
keys(turn,[52,56,59,62],.045,.53)
bass(turn,40,.158,.47)
pulse(turn,.21)
lead(turn,68,.068)
# The Korzina plate lands on the tonic chord at exactly 35.8 seconds.
plate = turn + 1
assert plate == CUTS[-1][0]
pulse(plate,.343)
bass(plate,33,.192,1.03)
keys(plate,[52,56,59,61],.055,1.36)
for j,(offset,key) in enumerate([(0,69),(.75,73),(1.5,76),(2.5,80),(3,81)]):
    lead(plate+offset,key,.082,.17*(-1)**j,.28)
for j in range(3):
    hat(plate+.5+j,.012,.30*(-1)**j)
    pulse(plate+1+j,.204)
clap(plate+1)
bass(plate+3,45,.13,1.19)
keys(plate+3,[52,57,59,61],.046,1.3)
lead(plate+3,69,.049,-.2,.36)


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
    assert abs((beat * BEAT + OFFSET) * FPS - frame) < .5
master = np.tanh((score + effects) * 1.84)
master *= .875 / np.max(np.abs(master))
master[-24480:] *= np.cos(np.linspace(0, np.pi / 2, 24480))[:, None] ** 2
Path("frames").mkdir(exist_ok=True)
with wave.open("frames/track.wav", "wb") as f:
    f.setparams((2, 2, SR, 0, "NONE", ""))
    f.writeframes(np.rint(master * 32767).astype("<i2").tobytes())
print(f"{SECONDS} s, {SR} Hz, peak {np.max(np.abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS")
