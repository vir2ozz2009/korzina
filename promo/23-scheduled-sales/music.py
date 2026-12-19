"""Korzina 23 — original instrumental in D major, 110 BPM, no samples."""
import wave
from pathlib import Path
import numpy as np

SR, FPS, SECONDS = 48_000, 30, 41.1
BEAT, TAU = 60 / 110, 2 * np.pi
TAPS = (96, 260, 399, 562, 812, 1002, 1047)
CUTS = ((38.1 / BEAT, 1143),)
rng = np.random.default_rng(23123)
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



# A short anacrusis. Seventeen bars carry the shop scenes, the tonic lands with the mark.
down = 38.1 / BEAT
lead(.022, 76, .069, -.19, .21)
lead(.30, 78, .067, .24, .16)
pickup = down - 69
keys(pickup, [54,57,61,64], .047, .8)
bass(pickup, 38, .13, .61)
lead(pickup, 81, .08, .17, .27)
pulse(pickup, .25)
hat(pickup+.52,.012,.21)
bars = [
    (42, [52,57,61,66], (73,69,76,78)),
    (43, [54,57,59,62], (79,78,74,71)),
    (45, [55,59,61,64], (73,76,81,85)),
    (47, [54,57,62,66], (83,81,78,76)),
    (42, [52,57,61,66], (73,69,74,78)),
    (43, [54,57,59,62], (79,78,74,71)),
    (45, [55,59,61,64], (76,73,69,73)),
    (38, [54,57,61,64], (74,78,81,83)),
    (42, [52,57,61,66], (81,76,73,69)),
    (40, [52,55,59,62], (71,74,76,79)),
    (45, [55,59,61,64], (76,73,69,73)),
    (47, [54,57,62,66], (74,78,83,81)),
    (42, [52,57,61,66], (78,76,73,69)),
    (43, [54,57,59,62], (71,74,79,78)),
    (38, [54,57,61,64], (76,78,81,86)),
    (40, [52,55,59,62], (83,79,78,76)),
    (45, [55,59,61,64], (76,73,69,81)),
]
for i,(root,chord,melody) in enumerate(bars, start=1):
    bar = down - 4*(18-i)
    keys(bar, chord, .044, 1.26)
    keys(bar+2.53, chord, .034, .66)
    bass(bar, root, .163, .79)
    bass(bar+1.52, root+7, .107, .27)
    bass(bar+2.52, root, .128, .43)
    if i in (1,3,6,8,10,12,14,16):
        bass(bar+3.49, root+12, .094, .25)
    sync = (0,.76,1.54,3.02) if i%2==0 else (.53,1.29,2.02,2.56)
    for j, note in enumerate(melody):
        if i in (1,4,5,9,13,17) and j==3:
            continue
        lead(bar+sync[j], note, .079 if i in [0,3,7] else .066, (-1)**j*.2, .21)
    for j in range(4):
        if j==0 or (j==2 and i!=17) or (j==3 and i in (1,3,6,7)):
            pulse(bar+j, .324 if not j else .239)
        if j%2 and not (i==17 and j==3):
            clap(bar+j)
        if i!=17 or j<2:
            hat(bar+j+.52, .013, (-1)**j*.29)
        if j==3 and i in (0,3,6,8):
            hat(bar+j+.785, .009, -.21, .015)
# Light break for the end title, then the four-note logo cadence.
for j,note in enumerate((78,81,86,81)):
    lead(down+[0,.53,1.48,3.48][j],note,.081,.12*(-1)**j,.32)
keys(down,[54,57,61,64],.044,1.49)
bass(down,38,.175,1.31)
for j in range(4):
    pulse(down+j,.308 if j==0 else .205)
    hat(down+j+.52, .012, -.21)
keys(down+3.48,[54,57,59,62],.044,1.06)
bass(down+3.48,38,.148,.97)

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
