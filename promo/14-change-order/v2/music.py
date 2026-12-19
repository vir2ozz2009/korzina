"""Original instrumental for Korzina 14. No recordings or sample libraries."""
from pathlib import Path
import wave

import numpy as np


RATE, FPS = 48000, 30
N = 1050 * (RATE // FPS)
STEP = 60 / 110
LOGO = 960 / FPS
TAPS = (144, 189, 235, 265, 379, 548, 609, 690, 810)
NOTICES = (404, 715)
rng = np.random.default_rng(141042)
music = np.zeros((N, 2))
fx = np.zeros_like(music)
tau = 2 * np.pi


def time_of(beat):
    # Upbeat followed by fourteen bars. Bar fifteen starts on the logo.
    return LOGO + (beat - 56) * STEP


def span(length):
    return np.arange(round(length * RATE)) / RATE


def pitch(note, t):
    return tau * 440 * 2 ** ((note - 69) / 12) * t


def envelope(t, attack, decay, release=.055):
    return -np.expm1(-t / attack) * np.exp(-t / decay) * np.minimum(1, (t[-1] - t) / release)


def mix(start, signal, pan=0, bus=music):
    index = round(RATE * start)
    assert index >= 0
    count = min(len(signal), N - index)
    if count > 0:
        bus[index:index+count] += signal[:count, None] * np.sqrt([1 - pan, 1 + pan])


def velvet(beat, notes, level, length):
    t = span(length)
    for i, note in enumerate(notes):
        p = pitch(note, t)
        body = np.sin(p + .3 * np.exp(-9 * t) * np.sin(2 * p))
        body += .32 * np.sin(1.0033 * p) + .13 * np.sin(1.998 * p)
        body += .057 * np.sin(3.002 * p) * np.exp(-5 * t)
        pad = level * envelope(t, .014, .72, .145) * body
        mix(time_of(beat) + .007 * i, pad, (i - 1.5) * .33)


def marimba(beat, note, gain, pan, sustain=.19):
    t = span(1.28)
    p = pitch(note, t)
    # Rounded fundamental, a short wooden attack and a softer dotted-eighth echo.
    tone = np.sin(p + .53 * np.exp(-23 * t) * np.sin(2 * p))
    tone += .22 * np.sin(2.001 * p) * np.exp(-4 * t)
    tone += .127 * np.sin(3.97 * p) * np.exp(-23 * t)
    tone += .052 * np.sin(6.09 * p) * np.exp(-40 * t)
    sound = gain * envelope(t, .0023, sustain, .13) * tone
    mix(time_of(beat), sound, pan)
    mix(time_of(beat + .75), sound * .126, -.54 if pan > 0 else .54)
    mix(time_of(beat + 1.50), sound * .046, .55 if pan > 0 else -.55)


def bass(beat, note, gain, length):
    t = span(length)
    p = pitch(note, t)
    sound = np.sin(p) + .39 * np.sin(2 * p) + .14 * np.sin(3 * p)
    mix(time_of(beat), gain * sound * envelope(t, .022, .45, .096))


def kick(beat, gain):
    t = span(.36)
    p = tau * (54.8 * t + 1.99 * (1 - np.exp(-59 * t)))
    mix(time_of(beat), gain * np.sin(p) * envelope(t, .00081, .084))


def rim(beat, gain):
    t = span(.17)
    body = .064 * np.sin(pitch(57, t)) + .024 * np.sin(pitch(66, t))
    mix(time_of(beat), gain * body * envelope(t, .001, .038))
    for i in range(3):
        noise = rng.standard_normal(len(t))
        color = noise + .69 * np.roll(noise, 1) - .59 * np.roll(noise, 3)
        snap = .035 * gain * color * envelope(t, .00053, .042 if i == 2 else .011)
        mix(time_of(beat) + .0063 * i, snap, .26 * (i - 1))


def hat(beat, gain, pan, decay=.024):
    t = span(.14)
    noise = np.diff(rng.standard_normal(len(t) + 1))
    mix(time_of(beat), gain * envelope(t, .0014, decay, .022) * noise, pan)


# A major. The motif returns with the new order, now played in answer to the bell.
bars = [
    (45, (56, 59, 61, 64), [(0, 76), (.75, 73), (1.5, 71), (2.5, 69), (3.25, 73)]),
    (38, (54, 57, 61, 64), [(0, 76), (1, 78), (1.75, 76), (2.5, 73)]),
    (42, (57, 61, 64, 68), [(.5, 73), (1, 76), (1.75, 73), (2.5, 69), (3.5, 68)]),
    (40, (56, 59, 61, 66), [(0, 71), (.75, 73), (1.5, 76), (2.75, 71), (3.5, 69)]),
    (38, (54, 57, 61, 64), [(0, 78), (.75, 76), (1.5, 73), (2.5, 69)]),
    (37, (56, 59, 61, 64), [(1.5, 68), (2, 71), (2.75, 73), (3.5, 76)]),
    (35, (54, 57, 61, 62), [(0, 78), (.75, 74), (1.5, 73), (2.5, 71), (3.25, 69)]),
    (40, (56, 59, 62, 66), [(0, 71), (.75, 73), (1.5, 76), (2.5, 71)]),
]
bars = bars[:4] + bars[4:6] + bars[:4] + bars[4:]
marimba(-2.5, 76, .09, -.19)
kick(-2.5, .22)
velvet(-2.5, (54,59,61,64), .045, .89)
marimba(-1.75, 73, .083, .07)
marimba(-1, 69, .092, -.12)
marimba(-.5, 73, .080, .12)
velvet(-1.36, (57, 59, 61, 64), .040, .71)
kick(-1.36, .243)
for bar, (root, chord, melody) in enumerate(bars):
    start = 4 * bar
    velvet(start, chord, .045 if bar != 5 else .033, 1.29)
    velvet(start + 2.5, chord, .031, .76)
    bass(start, root, .169 if bar != 5 else .119, .68)
    bass(start + 1.5, root + (7 if bar in (0, 4) else 0), .122, .31)
    bass(start + 2.5, root, .143, .41)
    if bar in (1, 2, 5, 6):
        bass(start + 3.5, root + 12, .081, .21)
    for i, (offset, note) in enumerate(melody):
        marimba(start + offset, note, .096 if i == 0 else .078, (-1) ** i * .16)
    for i in range(4):
        beat = start + i
        # One beat of space for the seller notification and a lift into the logo.
        if beat in (22, 23, 41, 42, 55):
            continue
        kick(beat, [.34, .184, .269, .185][i])
        if i % 2:
            rim(beat, .86)
        hat(beat + .513, .014, .33 * (-1) ** i)
        if bar in (1, 3, 5, 6) and i % 2:
            hat(beat + .78, .0067, -.27, .014)
    if bar in (1, 3, 6):
        kick(start + 3.5, .138)

# A held chord supports the notification in the break before the last phrase.
velvet(22, (56, 59, 61, 64), .042, .9)
velvet(41, (54, 57, 61, 64), .042, .9)

# A6/9. Land with the logo, then resolve two seconds into the final hold.
velvet(56, (54, 59, 61, 64), .055, 1.39)
bass(56, 45, .181, .77)
kick(56, .363)
marimba(56, 76, .103, -.1, .31)
marimba(57, 73, .086, .15, .26)
marimba(57.5, 71, .067, -.15)
hat(56.513, .011, .29)
rim(57, .69)
bass(57.5, 40, .127, .40)
velvet(58, (56, 59, 62, 64), .036, .92)
kick(58, .219)
bass(58, 40, .137, .82)
marimba(58.5, 68, .077, .13, .26)
hat(58.513, .009, -.27)
kick(60, .253)
bass(60, 45, .156, .79)
velvet(60, (54, 57, 61, 64), .046, .802)
marimba(60, 69, .09, 0, .32)


def rms(x):
    return np.sqrt(np.mean(x ** 2))


def cue(frame, signal):
    k = frame * (RATE // FPS)
    bed = music[k:k+len(signal)]
    level = min(1, .425 * rms(bed) / rms(signal), .47 * rms(bed[:2400]) / rms(signal[:2400]))
    sound = signal * level
    mix(frame / FPS, sound, bus=fx)
    ratio = 20 * np.log10(rms(sound) / rms(bed))
    assert ratio < -7
    print(f"{frame / FPS:4.1f} s   UI relative to bed {ratio:.1f} dB")


for frame in TAPS:
    t = span(.052)
    click = np.sin(pitch(87, t)) + .4 * np.sin(pitch(95, t))
    click += .16 * np.diff(rng.standard_normal(len(t) + 1))
    cue(frame, .081 * click * envelope(t, .00021, .012, .01))

t = span(.451)
bell = np.sin(pitch(88, t)) + .31 * np.sin(pitch(95, t)) + .1 * np.sin(pitch(100, t))
for n in NOTICES:
    cue(n, .072 * bell * envelope(t, .0018, .112, .067))
master = np.tanh(1.81 * (music + fx))
master *= .875 / np.max(np.abs(master))
master[-16800:] *= np.cos(np.linspace(0, np.pi / 2, 16800))[:, None] ** 2
pcm = np.rint(master * 32767).astype("<i2")
assert np.max(abs(pcm[-128:])) <= 1
assert len(pcm) == 1680000 and time_of(56) == 32
Path("frames").mkdir(exist_ok=True)
with wave.open("frames/track.wav", "wb") as track:
    track.setparams((2, 2, RATE, 0, "NONE", ""))
    track.writeframes(pcm.tobytes())
with wave.open("frames/track.wav", "rb") as track:
    assert track.getparams()[:4] == (2, 2, RATE, N)
    assert track.readframes(N) == pcm.tobytes()
print(f"{N/RATE:.1f} s, {RATE} Hz, peak {np.max(abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS")
