"""Korzina 09, Vesna. An original electronic miniature in D, 110 BPM.
All instruments, touches and the message chime are synthesized here.
"""
import wave
from pathlib import Path

import numpy as np

TAPS = (137, 158, 200, 231, 264, 332, 354, 367, 420, 441, 517, 586, 694, 777, 870, 893, 954, 990, 1137, 1168)
MESSAGE_FRAME = 1014
SR, FPS, FRAMES, FINAL_FRAME = 48000, 30, 1362, 1272
BEAT, TAU = 60 / 110, 2 * np.pi
TURN = 74
LOGO = TURN + 8/3
rng = np.random.default_rng(912)
length = FRAMES * (SR // FPS)
music = np.zeros((length, 2))
drums = np.zeros_like(music)
fx = np.zeros_like(music)


def at(beat):
    # Anchor the cadence to the first frame of the logo.
    return FINAL_FRAME / FPS + (beat - LOGO) * BEAT


def clock(sec):
    return np.arange(round(sec * SR)) / SR


def phase(note, t):
    return TAU * 440 * 2 ** ((note - 69) / 12) * t


def env(t, rise, decay, tail):
    return -np.expm1(-t / rise) * np.exp(-t / decay) * np.minimum(1, (t[-1] - t) / tail)


def put(start, signal, pan=0., bus=music):
    a = round(start * SR)
    assert a >= 0
    n = min(len(signal), len(bus) - a)
    if n > 0:
        bus[a:a+n] += signal[:n, None] * np.sqrt([1-pan, 1+pan])


def keys(b, chord, duration, strength=.048):
    # Soft tines with close stereo reflections.
    t = clock(duration * BEAT)
    w = env(t, .010, .69, min(.115, duration * BEAT / 3))
    for i, note in enumerate(chord):
        p = phase(note, t)
        f = np.sin(p + .35 * np.sin(2 * p) * np.exp(-9*t))
        f += .31 * np.sin(.996 * p) + .20 * np.sin(2.005*p) * np.exp(-4*t)
        sec = at(b) + i * .007
        pan = (-.16, .44, -.46, .14)[i]
        put(sec, f * w * strength, pan)
        put(sec + .029, f * w * strength * .15, -pan)


def bass(b, note, duration, gain=.153):
    t = clock(duration * BEAT)
    p = phase(note, t)
    f = np.sin(p) + .39*np.sin(2*p) + .18*np.sin(3*p)*np.exp(-6*t)
    put(at(b), f * gain * env(t, .009, .55, min(.067, duration * BEAT / 3)))


def mallet(b, note, gain=.082, decay=.204, pan=.12):
    t = clock(1.3)
    p = phase(note, t + .00037 * (1 - np.exp(-55*t)))
    f = np.sin(p + .69*np.sin(p)*np.exp(-22*t))
    f += .21*np.sin(2.003*p) + .17*np.sin(.996*p) + .11*np.sin(3.018*p)*np.exp(-19*t)
    line = gain * f * env(t, .0025, decay, .14)
    put(at(b), line, pan)
    put(at(b + .75), line*.16, -.5 if pan >= 0 else .5)
    put(at(b + 1.5), line*.06, .39 if pan >= 0 else -.39)


def kick(b, gain):
    t = clock(.41)
    p = TAU * (54 * t + 2.34 * (1 - np.exp(-44*t)))
    put(at(b), gain * (np.sin(p)+.09*np.sin(2*p)) * env(t, .001, .09, .043), bus=drums)


def snap(b, gain):
    t = clock(.20)
    rim = np.sin(phase(58, t)) + .37 * np.sin(phase(65, t))
    put(at(b), gain * .084 * rim * env(t, .0012, .029, .02), bus=drums)
    for j, amp in enumerate((.032, .026, .024)):
        n = rng.standard_normal(len(t))
        noise = n + .64*np.roll(n, 1) - .50*np.roll(n, 3) - .36*np.roll(n, 6)
        curve = env(t, .0008, .012 if j < 2 else .045, .032)
        put(at(b) + .008*j, noise * curve * gain * amp, .32*(j-1), drums)


def brush(b, gain, side=.23):
    t = clock(.14)
    f = np.diff(rng.standard_normal(len(t)+1))
    put(at(b), gain * f * env(t, .0019, .030, .019), side, drums)


D69 = [54, 57, 59, 64]
BM9 = [54, 57, 61, 62]
G9 = [54, 57, 59, 62]
A13 = [55, 59, 61, 66]
FM7 = [52, 57, 61, 66]
EM9 = [55, 59, 62, 66]
keys(-1, A13, .99, .043)
mallet(-1, 69, .088, .22)
mallet(-.48, 73, .065, .15, -.16)
brush(-.47, .008)
for bar, (root, chord) in enumerate([
    (38, D69), (35, BM9), (43, G9), (33, A13), (35, BM9),
    (42, FM7), (43, G9), (42, D69),
    (43, G9), (42, D69),  # Two lighter bars for the cart preview.
    (40, EM9),
    (38, D69), (35, BM9), (43, G9),
    (40, EM9), (38, D69),  # Broadcast confirmation and the customer's message.
    (35, BM9), (43, G9), (40, EM9),
]):
    i = 4*bar
    keys(i, chord, 1.87)
    keys(i+1.52, chord, min(.77, TURN-i-1.52), .033)
    bass(i, root, 1.31)
    bass(i+1.53, root+12, .36, .101)
    if i+2 == TURN:
        pass  # Two-beat pickup into the closing triplets.
    elif bar != 10:
        keys(i+2.77, chord, 1.18, .037)
        bass(i+2.25, root, .93, .139)
        bass(i+3.52, root+7, .38, .098)
    else:
        keys(i+2, A13, 1.88)
        bass(i+2, 33, 1.22)
    for j in range(min(4, TURN-i)):
        b = i+j
        if b in (43, 61) or (bar in (8, 9, 14) and j == 1):
            continue
        kick(b, (.313, .186, .255, .201)[j])
        if j % 2:
            snap(b+.009, .68 if bar in (0, 8, 9, 15) else .96)
        brush(b+.52, .010 if bar == 0 else .014, .33*(-1)**j)
        if j == 3 or j == 1 and bar in (2, 5, 6):
            brush(b+.77, .0067, -.29)

# The rising third at the start comes back one octave higher in the reveal.
phrases = [
    [(0, 74), (.75, 78), (1.53, 76), (2.50, 69), (3.52, 71)],
    [(.50, 73), (1, 74), (1.76, 69), (2.53, 66)],
    [(0, 67), (.75, 71), (1.53, 69), (2.5, 66), (3.52, 67)],
    [(.50, 69), (1, 73), (1.76, 76), (2.53, 73), (3.27, 69)],
    [(0, 71), (.75, 74), (1.53, 73), (2.50, 69)],
    [(.5, 66), (1, 69), (1.76, 73), (2.52, 76), (3.53, 73)],
    [(0, 79), (.75, 83), (1.53, 81), (2.5, 78), (3.52, 79)],
    [(0, 78), (.75, 74), (1.53, 76), (2.50, 69)],
    [(.75, 71), (1.53, 74), (2.50, 79)],
    [(0, 78), (1.53, 76), (2.50, 74)],
    [(0, 71), (.75, 74), (1.53, 78), (2, 76), (3, 73), (3.52, 69)],
    [(0, 74), (.75, 78), (1.53, 76), (2.50, 69), (3.52, 71)],
    [(.5, 73), (1, 74), (1.76, 78), (2.52, 76), (3.52, 74)],
    [(0, 71), (.75, 74), (1.53, 79), (2.53, 78), (3.52, 74)],
    [(0, 76), (.75, 79), (1.53, 78), (2.50, 74), (3.52, 71)],
    [(0, 69), (2.53, 71), (3.52, 74)],  # Leave a rest for the notification.
    [(.5, 73), (1.0, 74), (1.76, 78), (2.52, 76), (3.52, 73)],
    [(0, 71), (.75, 74), (1.53, 79), (2.53, 78), (3.52, 74)],
    [(0, 76), (.75, 79), (1.53, 78)],
]
assert len(phrases) * 4 - 2 == TURN
for bar, line in enumerate(phrases):
    for j, (offset, note) in enumerate(line):
        strength = (.084 if j == 0 else .074) * (.83 if note >= 79 else 1)
        mallet(4*bar+offset, note, strength, .248 if j == 0 else .183, .13*(-1)**j)

# Leave space in the percussion before the final D chord.
keys(TURN, A13, 2.61, .046)
bass(TURN, 33, 1.84)
kick(TURN, .296)
brush(TURN + 2/3, .010, -.31)
for j, note in enumerate((76, 73, 71, 69)):
    mallet(TURN + 2*j/3, note, .083 - .004*j, .194, .11*(-1)**j)
keys(TURN + 4/3, A13, 1.18, .029)

# Original logo cadence.
kick(LOGO, .328)
keys(LOGO, D69, 2.35)
bass(LOGO, 38, 1.65)
mallet(LOGO, 74, .092, .264)
for offset, key in ((.75, 78), (1.53, 76), (2.5, 73)):
    mallet(LOGO + offset, key, .073, .199, -.12)
snap(LOGO + 1, .74)
for b in (LOGO + 1, LOGO + 2):
    kick(b, .209)
    brush(b-.47, .011)
keys(LOGO + 2, A13, .93, .034)
bass(LOGO + 2, 33, .83, .132)
kick(LOGO + 3, .259)
bass(LOGO + 3, 38, 2.05, .148)
keys(LOGO + 3, D69, 2.34)
mallet(LOGO + 3, 74, .087, .384, 0)


def rms(signal):
    return np.sqrt(np.mean(signal**2))


assert round(at(LOGO)*SR) == FINAL_FRAME * (SR//FPS)
assert round(at(TURN-12)*SR) == (FINAL_FRAME-8*FPS) * (SR//FPS)
bed = music + drums
for frame in TAPS:
    t = clock(.048)
    contact = np.sin(phase(88, t)) + .33*np.sin(phase(95, t))
    contact += .17 * np.diff(rng.standard_normal(len(t)+1))
    cue = .075 * contact * env(t, .00025, .013, .008)
    start = frame * (SR//FPS)
    level = rms(bed[start:start+len(t)])
    cue *= min(1., .40 * level / rms(cue))
    put(frame/FPS, cue, bus=fx)
    assert rms(fx[start:start+len(t)]) < .41 * level

# A soft A5–D6 chime resolves into the chord as the message arrives.
assert at(60) < MESSAGE_FRAME/FPS < at(61)
for delay, note, gain, pan in ((0., 81, .040, -.11), (.085, 86, .048, .11)):
    t = clock(.74)
    p = phase(note, t)
    bell = np.sin(p) + .14*np.sin(2.013*p)*np.exp(-12*t) + .19*np.sin(.998*p)
    put(MESSAGE_FRAME/FPS + delay, bell * gain * env(t, .0017, .195, .084), pan, fx)
where = slice(MESSAGE_FRAME*(SR//FPS), (MESSAGE_FRAME+24)*(SR//FPS))
assert rms(fx[where]) < .5 * rms(bed[where])

track = np.tanh(1.79 * (bed+fx))
track *= .866 / np.max(np.abs(track))
track[-24000:] *= np.cos(np.linspace(0, np.pi/2, 24000))[:, None]**2
Path("frames").mkdir(exist_ok=True)
with wave.open("frames/track.wav", "wb") as wav:
    wav.setparams((2, 2, SR, 0, "NONE", ""))
    wav.writeframes(np.rint(track*32767).astype("<i2").tobytes())
print(f"{FRAMES/FPS} s at {SR} Hz, peak {np.max(abs(track)):.3f}, RMS {20*np.log10(rms(track)):.1f} dBFS")
