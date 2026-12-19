"""Korzina 05, cut 2. Original instrumental, 110 BPM. All cues include the opening title."""
from pathlib import Path
import wave
import numpy as np

SR = 48000
FPS = 30
LENGTH = 966 * (SR // FPS)
BEAT = 60 / 110
ANCHOR = 412 / FPS
TAPS = [324, 360, 384, 409, 425, 720, 736, 752]
NOTICES = [456, 498, 792]
rng = np.random.default_rng(5121926)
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


# Pickup, three variations on an eight-beat call and response, then ii–V–I.
chords = [
    (43, [55, 59, 62, 69]), (42, [57, 62, 64, 66]),
    (40, [55, 59, 62, 67]), (36, [55, 59, 62, 64]),
    (33, [55, 60, 64, 67]), (38, [54, 57, 60, 64]),
]
motifs = [
    [(0, 71), (.75, 74), (1.5, 76), (2.5, 74), (3.25, 69)],
    [(0, 69), (1, 66), (1.75, 69), (2.5, 74)],
    [(0, 71), (.75, 67), (1.5, 71), (2, 74), (3, 76)],
    [(.5, 74), (1.25, 72), (2, 71), (3, 67)],
    [(0, 72), (1, 71), (1.5, 69), (2.75, 64)],
    [(0, 66), (1, 69), (1.75, 72), (2.5, 74), (3.25, 69)],
]
pickup = ANCHOR - 25 * BEAT
pluck(pickup, 69, .095, -.22)
pluck(pickup + .5 * BEAT, 74, .077, .23)
for bar, index in enumerate([0, 1, 2, 3] * 3 + [4, 5]):
    start = ANCHOR + (bar - 6) * 4 * BEAT
    root, notes = chords[index]
    for j, key in enumerate(notes):
        pan = (j - 1.5) * .4
        piano(start + j * .006, key, .052, pan, 2.36 * BEAT)
        piano(start + BEAT * 2.5 + j * .006, key, .04, -pan, 1.48 * BEAT)
    for offset, step, level in [(0, 0, .176), (1.5, 0, .129), (2.5, 0, .161), (3.25, 12, .085)]:
        if bar in (0, 7, 13) and offset == 3.25:
            continue
        bass(start + offset * BEAT, root + step, level, (.95 if offset < 2 else .72) * BEAT)
    for j in range(4):
        at = start + j * BEAT
        strong = bar in (6, 11) and j < 2
        if not (bar == 13 and j == 3):
            drums(at, 1.11 if strong else [1, .81, .93, .81][j], j % 2 == 1)
            hat(at + .5 * BEAT, .0145, (-1) ** j * .38)
            if j % 2 and 2 <= bar < 12:
                hat(at + .76 * BEAT, .0065, -.27)
    for j, (offset, key) in enumerate(motifs[index]):
        if bar in (0, 4, 7, 11) and j in (1, 3):
            continue
        if bar in (8, 9) and j == 0:
            key += 12
        pluck(start + BEAT * offset, key, .088 if not j else .073, (-1) ** j * .19)

# Resolve on G6/9 with room for the sound to decay before the last frame.
final = ANCHOR + 32 * BEAT
drums(final, .87, False)
bass(final, 43, .16, .9)
for j, key in enumerate([55, 59, 62, 64, 69]):
    piano(final + .012 * j, key, .05, .31 * (j - 2), .94)
pluck(final, 79, .091, 0, 4.6)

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
for beat, frame in [(0, 412), (1, 428), (20, 739), (21, 755)]:
    assert abs((ANCHOR + beat * BEAT) * FPS - frame) < 1
master = np.tanh((score + effects) * 1.73)
master *= .88 / np.max(np.abs(master))
master[-12000:] *= np.cos(np.linspace(0, np.pi / 2, 12000))[:, None] ** 2
Path("frames").mkdir(exist_ok=True)
with wave.open("frames/track.wav", "wb") as f:
    f.setparams((2, 2, SR, 0, "NONE", ""))
    f.writeframes(np.rint(master * 32767).astype("<i2").tobytes())
print(f"{LENGTH/SR:.1f} s, {SR} Hz, peak {np.max(np.abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS")
