"""Korzina 06. Original instrumental, 110 BPM. Three-beat notification motif, then four-beat phrases."""
from pathlib import Path
import wave
import numpy as np

SR = 48000
FPS = 30
INTRO = 84
LENGTH = 1530 * (SR // FPS)
BEAT = 60 / 110
ANCHOR = INTRO / FPS + 2 - 3 * BEAT
TAPS = [192, 366, 418, 489, 692, 739, 802, 815, 878, 908, 926, 944, 962, 1043]
NOTICES = [11, 60, 109, 1115]
TAPS = [INTRO + n for n in TAPS]
NOTICES = [INTRO + n for n in NOTICES]
rng = np.random.default_rng(61042)
score = np.zeros((LENGTH, 2))
effects = np.zeros_like(score)
tau = 2 * np.pi


def times(duration):
    return np.arange(round(duration * SR)) / SR


def phase(key, t):
    return tau * 440 * 2 ** ((key - 69) / 12) * t


def play(at, signal, pan=0, bus=score):
    k = round(at * SR)
    n = min(len(signal), LENGTH - k)
    if n > 0:
        bus[k:k+n] += signal[:n, None] * np.sqrt([1 - pan, 1 + pan])


def envelope(t, attack, decay, release):
    return (1 - np.exp(-attack * t)) * np.exp(-decay * t) * np.minimum(1, (t[-1] - t) / release)


def piano(at, key, level, pan, duration):
    t = times(duration)
    p = phase(key, t)
    tine = np.sin(p + .38 * np.sin(2 * p) * np.exp(-10 * t)) + .09 * np.sin(4.002 * p)
    body = .52 * np.sin(.997 * p) + .15 * np.sin(2.004 * p)
    play(at, level * envelope(t, 130, 1.45, .16) * (tine + body), pan)


def pluck(at, key, level, pan, decay=5.8):
    t = times(1.3)
    p = phase(key, t)
    tone = np.sin(p + .47 * np.sin(1.002 * p) * np.exp(-20 * t)) + .2 * np.sin(2 * p)
    sample = level * envelope(t, 300, decay, .1) * tone
    play(at, sample, pan)
    play(at + BEAT * .75, sample * .18, -.64 if pan > 0 else .64)


def bass(at, key, level, duration):
    t = times(duration)
    p = phase(key, t)
    tone = np.sin(p) + .31 * np.sin(2 * p) + .08 * np.sin(3 * p)
    play(at, level * envelope(t, 65, 2.85, .11) * tone)


def drums(at, strength, backbeat):
    t = times(.37)
    pitch = tau * (53 * t + 2.12 * (1 - np.exp(-61 * t)))
    play(at, strength * .36 * envelope(t, 1000, 12, .04) * np.sin(pitch))
    if backbeat:
        t = times(.17)
        noise = rng.normal(size=len(t))
        clap = (noise + np.roll(noise, 1)) * (.74 - .36 * np.cos(519 * t))
        rim = np.sin(phase(56, t)) * np.exp(-6 * t)
        play(at, strength * envelope(t, 1100, 28, .03) * (.051 * clap + .059 * rim))


def hat(at, strength, pan):
    t = times(.085)
    play(at, strength * envelope(t, 960, 62, .018) * np.diff(rng.normal(size=len(t)+1)), pan)


# G major. The opening accents follow the three new orders.
chords = [
    (36, [55, 59, 62, 64]), (38, [54, 57, 62, 64]),
    (40, [55, 59, 62, 66]), (43, [55, 59, 62, 69]),
    (33, [55, 60, 64, 69]), (38, [54, 57, 60, 64]),
]
motifs = [
    [(0, 76), (.75, 74), (1.5, 71), (2.5, 67), (3.5, 69)],
    [(0, 69), (.5, 71), (1.5, 74), (2, 78), (3.25, 74)],
    [(0, 71), (1, 74), (1.75, 76), (2.5, 71), (3.5, 67)],
    [(0, 74), (.75, 71), (1.5, 69), (2.25, 67), (3, 71)],
    [(0, 72), (1, 69), (1.5, 67), (2.5, 64), (3.25, 69)],
    [(0, 69), (.75, 72), (1.5, 74), (2.25, 78), (3.5, 74)],
]
# Five beats under the opening title. Leave the original pickup and all the later cues intact.
opening = ANCHOR - 5 * BEAT
pluck(0, 74, .075, -.19)
pluck(.17, 71, .052, .21)
for j, key in enumerate([55, 59, 62, 69]):
    piano(opening + j*.008, key, .05, (j-1.5)*.36, BEAT*2.7)
    piano(opening + BEAT*3 + j*.006, [54,57,62,64][j], .042, (1.5-j)*.31, BEAT*1.65)
for j, key in enumerate([71, 74, 79, 78, 74]):
    at = opening + j * BEAT
    drums(at, [.9,.61,.77,.67,.71][j], j in (1,3))
    hat(at + .5*BEAT, .009, (-1)**j*.34)
    pluck(at,key,.073,(-1)**j*.18)
    if j in (0,2,3):
        bass(at, 43 if j<3 else 38, .145, BEAT*(1.36 if j==0 else .86))
pluck(INTRO/FPS, 67, .089, -.14)
pluck(INTRO/FPS+.177, 71, .075, .17)
for bar,index in enumerate([0,1,2,1,3,0,2,1,0,3,4,5,2,0,3,1,4,2,1,0,3,4,5]):
    beats = 3 if bar < 4 else (2 if bar == 22 else 4)
    start = ANCHOR + (bar * 3 if bar < 4 else 12 + (bar - 4)*4) * BEAT
    root, notes = chords[index]
    for j,key in enumerate(notes):
        pan = (j - 1.5) * .38
        piano(start + j*.006, key, .052, pan, 2.35*BEAT)
        if beats == 4:
            piano(start + BEAT*2.5 + j*.006, key, .034, -pan, 1.43*BEAT)
    for offset,step,level in [(0,0,.172),(1.5,0,.135),(2.5,0,.147),(3.25,12,.081)]:
        if offset >= beats-.5 or (offset > 3 and bar in (7,11)):
            continue
        bass(start + offset*BEAT,root+step,level,(.96 if offset<2 else .65)*BEAT)
    for j in range(beats):
        at=start+j*BEAT
        if not (bar==22 and j==3):
            drums(at, [1.08,.76,.87,.78][j], j%2==1)
            hat(at + .5*BEAT,.013,(-1)**j*.42)
            if j%2 and 4<=bar<9:
                hat(at + .76*BEAT,.005,-.26)
    for j,(offset,key) in enumerate(motifs[index]):
        if offset >= beats or (bar in (0,1,2,7,8,11,12,16,17,19,21) and j in (1,3)):
            continue
        if bar==22 and offset>3:
            continue
        pluck(start+offset*BEAT,key,.084 if not j else .068,(-1)**j*.21)

# The last beat lands with room for a short natural release.
final = ANCHOR + 86 * BEAT
drums(final,.87,False)
bass(final,43,.155,.68)
for j,key in enumerate([55,59,62,64,69]):
    piano(final+j*.011,key,.05,.29*(j-2),.75)
pluck(final,79,.087,0,5.1)

# Only UI sounds are the tap and the notification. Frame numbers are absolute.
for frame in TAPS:
    t = times(.052)
    body = np.sin(phase(85, t)) + .41 * np.sin(phase(95, t))
    texture = .21 * np.diff(rng.standard_normal(len(t)+1))
    play(frame / FPS, .072 * envelope(t, 3900, 88, .01) * (body + texture), bus=effects)
for frame in NOTICES:
    t = times(.48)
    for key, delay, gain in [(86, 0, .071), (93, .07, .052)]:
        bell = np.sin(phase(key, t)) + .19 * np.sin(phase(key+12, t))
        play(frame / FPS + delay, gain * envelope(t, 530, 10.4, .07) * bell, bus=effects)

def rms(samples):
    return np.sqrt(np.mean(samples ** 2))


for frame in TAPS + NOTICES:
    k = frame * (SR // FPS)
    window = slice(k, k + int(.1 * SR))
    # Keep the effect at least 5 dB below the accompaniment in quieter beats.
    cue = slice(k, k + int((.56 if frame in NOTICES else .06) * SR))
    effects[cue] *= min(1, .55 * rms(score[window]) / rms(effects[window]))
    assert rms(effects[window]) < rms(score[window])
for beat, frame in enumerate(NOTICES[:3]):
    assert abs((ANCHOR + 3*beat*BEAT)*FPS - frame) < .5
master = np.tanh((score + effects) * 1.73)
master *= .88 / np.max(np.abs(master))
master[-12000:] *= np.cos(np.linspace(0, np.pi / 2, 12000))[:, None] ** 2
Path("frames").mkdir(exist_ok=True)
with wave.open("frames/track.wav", "wb") as f:
    f.setparams((2, 2, SR, 0, "NONE", ""))
    f.writeframes(np.rint(master * 32767).astype("<i2").tobytes())
print(f"{LENGTH/SR:.1f} s, {SR} Hz, peak {np.max(np.abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS")
