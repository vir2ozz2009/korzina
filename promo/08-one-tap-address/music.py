"""Korzina 08 · Summer on Sadovaya. Original score in A major, 110 BPM.
All instruments and the four fingertip clicks are synthesised in this file.
"""
import wave
from pathlib import Path

import numpy as np

SR, FPS, FRAMES = 48_000, 30, 636
TAPS = (126, 432, 459, 510)
FINAL_FRAME = 546
BEAT, TAU = 60 / 110, 2 * np.pi
rng = np.random.default_rng(8042)
bed = np.zeros((FRAMES * (SR // FPS), 2))
clicks = np.zeros_like(bed)


def at(beat):
    # A one-beat pickup before eight bars. The logo falls on the downbeat.
    return FINAL_FRAME / FPS + (beat - 32) * BEAT


def clock(seconds):
    return np.arange(round(SR * seconds)) / SR


def phase(note, t):
    return TAU * 440 * 2 ** ((note - 69) / 12) * t


def env(t, rise, decay, tail):
    return -np.expm1(-t / rise) * np.exp(-t / decay) * np.minimum(1, (t[-1] - t) / tail)


def mix(seconds, mono, pan=0., bus=bed):
    start = round(seconds * SR)
    assert start >= 0
    count = min(len(mono), len(bus) - start)
    if count > 0:
        bus[start:start+count] += mono[:count, None] * np.sqrt([1 - pan, 1 + pan])


def velvet(beat, chord, strength=.044, length=2.15):
    # Rounded electric keys. Roll upward slightly and spread the voicing.
    t = clock(length * BEAT)
    curve = env(t, .010, .71, min(.115, length * BEAT / 3))
    for j, key in enumerate(chord):
        p = phase(key, t)
        body = np.sin(p + .25 * np.sin(2 * p) * np.exp(-t * 9))
        shimmer = .37 * np.sin(.9965 * p) + .17 * np.sin(2.004 * p) * np.exp(-t * 4)
        dry = (body + shimmer) * strength * curve
        side = (.11, -.47, .44, -.16)[j]
        mix(at(beat) + .007 * j, dry, side)
        mix(at(beat) + .028 + .007 * j, dry * .12, -side)


def drop(beat, key, amp=.080, decay=.19, pan=.08):
    # A muted pluck with a soft, woody onset and a dotted-eighth reflection.
    t = clock(1.35)
    p = phase(key, t + .00043 * (1 - np.exp(-55 * t)))
    tone = np.sin(p + .65 * np.sin(p) * np.exp(-23 * t))
    tone += .27 * np.sin(2.002 * p) + .09 * np.sin(3.02 * p) * np.exp(-23 * t)
    tone += .18 * np.sin(.997 * p)
    dry = amp * tone * env(t, .0023, decay, .16)
    mix(at(beat), dry, pan)
    mix(at(beat + .75), dry * .15, -.55 if pan >= 0 else .55)
    mix(at(beat + 1.5), dry * .052, .41 if pan >= 0 else -.41)


def bass(beat, key, length, amp=.158):
    t = clock(length * BEAT)
    p = phase(key, t)
    body = np.sin(p) + .42 * np.sin(2 * p) + .17 * np.sin(3 * p) * np.exp(-6 * t)
    mix(at(beat), body * amp * env(t, .014, .51, min(.080, length * BEAT / 3)))


def kick(beat, amp=.30):
    t = clock(.41)
    p = TAU * (54.5 * t + 2.45 * (1 - np.exp(-48 * t)))
    mix(at(beat), amp * (np.sin(p) + .10 * np.sin(2 * p)) * env(t, .0008, .087, .05))


def backbeat(beat, amp=1.):
    t = clock(.18)
    rim = np.sin(phase(57, t)) + .48 * np.sin(phase(64, t))
    mix(at(beat), amp * .083 * rim * env(t, .001, .031, .01))
    for j, gain in enumerate((.035, .029, .026)):
        n = rng.standard_normal(len(t))
        snap = n + .68 * np.roll(n, 1) - .52 * np.roll(n, 3) - .26 * np.roll(n, 6)
        decay = .013 if j < 2 else .044
        mix(at(beat) + j * .008, amp * gain * snap * env(t, .0006, decay, .03), .32 * (j - 1))


def hat(beat, amp=.013, pan=.30, decay=.028):
    t = clock(.14)
    brush = np.diff(rng.standard_normal(len(t) + 1))
    mix(at(beat), amp * brush * env(t, .0014, decay, .020), pan)


# Four-bar call and answer. In the second half the melody opens up on the map.
D9 = [54, 57, 61, 64]
CM7 = [52, 56, 59, 64]
FM7 = [52, 57, 61, 64]
BM9 = [54, 57, 61, 62]
ESUS = [54, 57, 59, 62]
E13 = [56, 59, 62, 66]
A69 = [54, 59, 61, 64]

velvet(-1.36, A69, .041, 1.38)
bass(-1, 45, .84, .127)
kick(-1, .22)
drop(-1, 69, .079, .24)
drop(-.5, 71, .062, .18, -.17)
hat(-.48, .008)

for cycle in (0, 16):
    for onset, chord, length, root in [
        (0, D9, 4, 38), (4, CM7, 2, 37), (6, FM7, 2, 42),
        (8, BM9, 4, 35), (12, ESUS, 2, 40), (14, E13, 2, 40),
    ]:
        pos = cycle + onset
        velvet(pos, chord, .044, 1.87)
        bass(pos, root, 1.19)
        if length == 4:
            velvet(pos + 1.53, chord, .030, .86)
            velvet(pos + 2.76, chord, .035, 1.16)
            bass(pos + 1.53, root + 12, .35, .099)
            bass(pos + 2.24, root, .88, .147)
            bass(pos + 3.52, root + 7, .40, .112)
        elif pos != 30:
            bass(pos + 1.52, root + 12, .37, .105)
        else:
            velvet(pos + 1.01, chord, .026, .75)
    for j in range(16):
        b = cycle + j
        if b in (31,):
            continue
        kick(b, [.321, .204, .266, .203][j % 4])
        if j % 2:
            backbeat(b + .008, .74 if b < 4 else 1.)
        hat(b + .524, .010 if b < 4 else .014, .34 * (-1) ** j, .037 if j % 2 else .023)
        if j in (5, 7, 10, 13):
            hat(b + .77, .007, -.26, .018)

phrases = [
    [(0, 73), (.76, 69), (1.52, 71), (2.50, 66)],
    [(.50, 68), (1, 71), (2, 73), (2.76, 76), (3.52, 73)],
    [(0, 71), (.76, 66), (1.51, 69), (2.52, 73), (3.50, 71)],
    [(0, 69), (1.53, 66), (2, 68), (3, 71), (3.52, 76)],
    [(0, 78), (.76, 76), (1.52, 73), (2.53, 69), (3.24, 71)],
    [(0, 73), (1.53, 68), (2, 69), (2.75, 73), (3.52, 76)],
    [(0, 74), (.76, 73), (1.52, 71), (2.52, 66), (3.5, 69)],
    [(0, 71), (.75, 69), (1.52, 66), (2, 68), (3, 71), (3.5, 73)],
]
for bar, phrase in enumerate(phrases):
    for i, (offset, note) in enumerate(phrase):
        drop(4 * bar + offset, note, .081 if i == 0 else .073,
             .245 if i == 0 else .179, .13 * (-1)**i)

# The logo, name and invitation share a short resolved cadence.
kick(32, .337)
bass(32, 45, 1.38, .166)
velvet(32, A69, .046, 2.42)
drop(32, 76, .089, .285)
for beat, key in [(32.76, 73), (33.52, 71), (34.52, 68)]:
    drop(beat, key, .073, .19, -.12)
for beat in (33, 34):
    kick(beat, .210)
    hat(beat - .48, .011, .27 * (-1)**beat)
backbeat(33.01, .71)
bass(33.52, 45, .39, .118)
bass(34, 40, .85, .130)
velvet(34, E13, .033, .91)
kick(35, .266)
bass(35, 45, 2.00, .145)
velvet(35, A69, .046, 2.28)
drop(35, 69, .084, .39, 0)


def rms(a):
    return np.sqrt(np.mean(a ** 2))


for frame in TAPS:
    t = clock(.048)
    tap = np.sin(phase(88, t)) + .36 * np.sin(phase(95, t))
    touch = .18 * np.diff(rng.standard_normal(len(t) + 1))
    cue = .079 * (tap + touch) * env(t, .00023, .013, .008)
    k = frame * (SR // FPS)
    music = bed[k:k+len(t)]
    cue *= min(1., .43 * rms(music) / rms(cue))
    mix(frame / FPS, cue, bus=clicks)
    assert rms(clicks[k:k+len(t)]) < .44 * rms(music)

assert round(at(32) * SR) == FINAL_FRAME * (SR // FPS)
master = np.tanh((bed + clicks) * 1.78)
master *= .875 / np.max(np.abs(master))
master[-24000:] *= np.cos(np.linspace(0, np.pi / 2, 24000))[:, None] ** 2
Path("frames").mkdir(exist_ok=True)
with wave.open("frames/track.wav", "wb") as f:
    f.setparams((2, 2, SR, 0, "NONE", ""))
    f.writeframes(np.rint(master * 32767).astype("<i2").tobytes())
print(f"{FRAMES/FPS} s, {SR} Hz, peak {np.max(np.abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS")
