"""Korzina 21 — original instrumental in D major, 110 BPM, no samples."""
import wave
from pathlib import Path
import numpy as np

SR, FPS, SECONDS = 48_000, 30, 53.6
BEAT, TAU = 60 / 110, 2 * np.pi
TAPS = (309, 368, 389, 497, 674, 737, 875, 951, 1012, 1132, 1317, 1363, 1430)
CUTS = ((50.6 / BEAT, 1518),)
rng = np.random.default_rng(21043)
score = np.zeros((round(SR * SECONDS), 2))
effects = np.zeros_like(score)


def clock(seconds):
    return np.arange(round(SR * seconds)) / SR


def phase(midi, t):
    return 493.8833 * 2 ** ((midi - 69) / 12) * TAU * t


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


# Start on a pickup. The Korzina mark resolves to a downbeat exactly at 50.6.
pickup = 50.6 - 93 * BEAT
lead(.18, 76, .079, -.12, .31)
lead(.68, 79, .086, .19, .27)
chords = [
    (41, [57, 60, 64, 67], [72, 76, 79, 76]),
    (43, [55, 59, 62, 69], [74, 71, 69, 67]),
    (40, [55, 59, 62, 64], [71, 74, 79, 83]),
    (45, [57, 60, 64, 67], [81, 76, 74, 72]),
    (41, [57, 60, 64, 67], [72, 76, 79, 84]),
    (38, [53, 57, 60, 64], [81, 77, 76, 72]),
    (43, [55, 59, 62, 69], [74, 79, 71, 69]),
    (43, [55, 60, 62, 65], [67, 69, 74, 71]),
]
arrangement = [4,5,2,3,0,1,2,3,4,1,0,5,4,3,0,1,2,3,4,5,2,6,7]
for bar, index in enumerate(arrangement):
    root, chord, notes=chords[index]
    start = 1 + bar * 4 + pickup / BEAT
    keys(start, chord, .048, 1.22)
    keys(start+2.54, chord, .033, .68)
    bass(start, root, .17, .72)
    bass(start+1.55, root+7, .102, .31)
    bass(start+2.54, root, .132, .45)
    for j in range(4):
        if j in [0, 2] or (bar%2 and j==3):
            pulse(start + j, .325 if j==0 else .245)
        if j%2:
            clap(start + j)
        hat(start + j + .51, .013, .31*(-1)**j)
        if j==3 and bar%2==0:
            hat(start + j + .79, .008, -.21, .017)
    for j, offset in enumerate((0,.75,1.54,3.0) if bar%2==0 else (.5,1.5,2,2.52)):
        if bar in (6,7) and j==3: continue
        lead(start+offset, notes[j], .077 if bar<5 else .062, (-1)**j*.17, .222)
down = 50.6 / BEAT
for j, pitch in enumerate([72, 76, 79, 84]):
    lead(down + [0,.5,1.5,3.5][j],pitch,.088,.1*(-1)**j,.29)
keys(down,[52,55,59,62],.047,1.48)
bass(down,36,.176,1.19)
for j in range(4):
    pulse(down+j,.314 if j==0 else .208)
    hat(down+j+.5, .012, -.21)
keys(down+3.5,[55,60,64,69],.044,1.06)
bass(down+3.5,36,.148,.97)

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

# Quiet notification on arrival of each message.
for frame, pan in ((830, 0.18), (1208, -0.18)):
    t = clock(.32)
    k = frame * (SR // FPS)
    tone = (np.sin(phase(88, t)) + .31*np.sin(phase(95, t)))*envelope(t,.002,.072,.07)
    play(frame/FPS,tone*min(.051,.32*rms(score[k:k+len(t)])/rms(tone)),pan,effects)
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
