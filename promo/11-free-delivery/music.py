"""Korzina 11 v2 · original F-major instrumental. Run from this folder with NumPy."""
from pathlib import Path
import wave
import numpy as np

SR, FPS, SECONDS = 48_000, 30, 24
BEAT, TAU = 60 / 110, 2 * np.pi
TAPS, FREE, LOGO = (353, 434), 437, 630
rng = np.random.default_rng(110257)
score = np.zeros((SR * SECONDS, 2))
effects = np.zeros_like(score)


def clock(seconds):
    return np.arange(round(SR * seconds)) / SR


def phase(midi, t):
    return 440 * 2 ** ((midi - 69) / 12) * TAU * t


def env(t, attack, decay, release):
    return -np.expm1(-t / attack) * np.exp(-t / decay) * np.minimum(1, (t[-1] - t) / release)


def play(beat, tone, pan=0, bus=score):
    k = round(beat * BEAT * SR)
    n = min(len(tone), len(bus) - k)
    if n > 0:
        bus[k:k+n] += tone[:n, None] * np.sqrt([1 - pan, 1 + pan])


def piano(beat, notes, amp, hold):
    t = clock(hold * BEAT)
    for j, note in enumerate(notes):
        p = phase(note, t)
        body = np.sin(p + .56 * np.sin(2.006 * p) * np.exp(-10 * t))
        body += .29 * np.sin(.997 * p) + .13 * np.sin(2.002 * p)
        tone = amp * env(t, .006, .72, .125) * body
        play(beat + .009 * j, tone, .28 * (j - 1.5))


def pluck(beat, note, amp=.112, length=.236, pan=-.1):
    # A round wooden attack, soft fundamental, and a short pitched tail.
    t = clock(1.50)
    p = phase(note, t) + .043 * (1 - np.exp(-45 * t))
    body = np.sin(p) + .20 * np.sin(2.002 * p) * np.exp(-6 * t)
    body += .32 * np.sin(3.01 * p) * np.exp(-28 * t)
    body += .10 * np.sin(4.23 * p) * np.exp(-51 * t)
    body += .09 * np.sin(phase(note - 12, t)) * np.exp(-11 * t)
    tone = amp * env(t, .00145, length, .10) * body
    play(beat, tone, pan)
    play(beat + .75, .12 * tone, .62 if pan < 0 else -.62)


def bass(beat, key, amp=.155, hold=.89):
    t = clock(hold * BEAT)
    p = phase(key, t)
    body = np.sin(p) + .39 * np.sin(2 * p) + .19 * np.sin(3 * p) + .055 * np.sin(4 * p)
    play(beat, amp * body * env(t, .011, .43, .078))


def kick(beat, amp=.29):
    t = clock(.38)
    p = TAU * (54 * t + 2.48 * (1 - np.exp(-51 * t)))
    play(beat, amp * np.sin(p) * env(t, .001, .095, .08))


def rim(beat, amp=1):
    t = clock(.18)
    snap = np.sin(phase(57, t)) + .25 * np.sin(phase(71, t))
    noise = rng.normal(size=len(t))
    for n in range(3):
        v = np.roll(noise, n * 443)
        v = v + .63 * np.roll(v, 1) - .38 * np.roll(v, 3)
        tone = .031 * v + .041 * snap * np.exp(-21 * t)
        play(beat + .014 * n, amp * tone * env(t, .0006, (.009, .014, .049)[n], .03), .35 * (n - 1))


def hat(beat, amp, pan):
    t = clock(.14)
    tone = np.diff(rng.standard_normal(len(t) + 1))
    play(beat, amp * tone * env(t, .0013, .024, .023), pan)


# The 11-beat prologue and 3½-beat pickup resolve to the original six-bar theme.
F9 = [57, 60, 64, 67]
Bb9 = [57, 60, 62, 65]
Am7 = [55, 60, 64, 69]
Dm9 = [53, 60, 64, 69]
Gm9 = [53, 58, 62, 69]
C9 = [58, 62, 64, 67]
F69 = [57, 60, 62, 67]
def at(frame):
    beat = frame / (FPS * BEAT)
    assert round(beat * BEAT * SR) == frame * (SR // FPS)
    return beat


FIRST, SECOND, PHONE, GAUGE, PACK, REVEAL = map(at, (34, 64, 153, 211, 356, FREE))
INTRO = 11
END = INTRO + 3.5 + 6 * 4
assert round(END * BEAT * SR) == LOGO * (SR // FPS)

# The two options use the same plucked melody, one step apart.
piano(0, F9, .052, 3.38)
kick(0, .305)
bass(0, 41, .164, 1.62)
pluck(0, 72, .119, .33)
pluck(.78, 69, .093, .187, .14)
pluck(1.53, 67, .076, .171)
hat(1.53, .009, -.28)
kick(2, .22)
bass(2, 41, .125, 1.12)
pluck(FIRST, 72, .135, .37, -.12)
piano(FIRST, F69, .032, 1.38)
hat(2.53, .009, .23)
pluck(3.03, 69, .083, .18, .15)
kick(4, .301)
piano(SECOND, Bb9, .049, 2.53)
bass(4, 34, .164, 1.59)
pluck(SECOND, 74, .134, .335, .12)
pluck(4.78, 72, .093, .212)
pluck(5.53, 69, .103, .231, .14)
rim(5, .83)
kick(5.53, .212)
kick(6, .267)
piano(6.53, Bb9, .042, 1.31)
bass(6.53, 41, .139, 1)
pluck(6.53, 65, .098, .31)
pluck(7.29, 69, .091, .192, .13)
for i in range(4):
    hat(4.53 + i, .011, .29 * (-1) ** i)

# Lift into the phone, then come to rest on the progress bar.
piano(8, C9, .055, 2.69)
kick(8, .314)
bass(8, 36, .164, 1.1)
pluck(8, 67, .111, .26)
hat(8.53, .011, -.28)
pluck(8.78, 70, .09, .21, .15)
rim(9, .82)
pluck(PHONE, 76, .119, .33)
bass(9.53, 36, .127, .78)
kick(9.53, .212)
kick(10, .244)
pluck(10.03, 74, .096, .225, .16)
hat(10.53, .008, .26)
piano(INTRO, F9, .049, 2.75)
kick(INTRO, .31)
bass(INTRO, 41, .158, 1.51)
pluck(INTRO, 72, .111, .34)
pluck(INTRO + .773, 69, .095, .18, .16)
pluck(INTRO + 1.524, 67, .085, .156)
kick(INTRO + 1.5, .21)
bass(INTRO + 1.54, 41, .113, .69)
hat(INTRO + 2.02, .008, .22)
hat(INTRO + 3.02, .011, -.27)
pluck(GAUGE, 77, .127, .332, .12)
piano(GAUGE, F69, .039, 1.41)
pluck(INTRO + 2.78, 72, .099, .26, -.12)

# Six bars. After the second tap, hold the downbeat until the new price appears.
bars = [
    (34, Bb9, [(0, 69), (.78, 72), (1.53, 74), (2.8, 72)]),
    (33, Am7, [(0, 76), (1.03, 72), (1.53, 69)]),
    (38, Dm9, [(0, 69), (.78, 72), (1.53, 74), (2.53, 76)]),
    (41, F9, [(0, 81), (.78, 79), (1.53, 77), (2.8, 72)]),
    (43, Gm9, [(0, 74), (.78, 77), (1.53, 79), (2.8, 77)]),
    (36, C9, [(0, 76), (1.03, 74), (1.53, 72), (2.53, 67)]),
]
for i, (root, chord, tune) in enumerate(bars):
    origin = INTRO + 3.5 + i * 4
    start = REVEAL if i == 3 else origin
    piano(start, chord, .052, 2.12)
    piano(origin + 2.52, chord, .052 if i == 2 else .039, 1.705 if i == 2 else 1.15)
    bass(start, root, .169, 1.16)
    bass(origin + 1.53, root, .122, .56)
    bass(origin + 2.52, root + (7 if i in (0, 4) else 0), .146, 1.65 if i == 2 else .86)
    if i in (0, 4):
        bass(origin + 3.27, root + 12, .083, .37)
    kick(start, .344 if i == 3 else .309)
    rim(origin + 1)
    kick(origin + 1.53, .201)
    kick(origin + 2, .266)
    if i == 1:
        pluck(PACK, 72, .103, .213, -.09)
    if i not in (2, 5):
        rim(origin + 3, .89)
    if i in (0, 4):
        kick(origin + 3.27, .16)
    for j in range(3 if i in (2, 5) else 4):
        hat(origin + j + .53, .013 if j % 2 else .011, .33 * (-1) ** j)
        if i in (0, 3, 4) and j % 2:
            hat(origin + j + .786, .006, -.17)
    for j, (offset, note) in enumerate(tune):
        when = origin + offset if j else start
        pluck(when, note, .114 if j == 0 else .099, .40 if (i, j) == (2, 3) else .293 if j == 0 else .203, .12 * (-1)**j)

# Resolve the hook with a short answer, then leave space for the chord to decay.
kick(END, .352)
piano(END, F9, .056, 2.45)
bass(END, 41, .175, 1.69)
pluck(END, 77, .129, .35)
hat(END + .53, .011, -.25)
rim(END + 1, .72)
pluck(END + .78, 72, .094, .211, .13)
pluck(END + 1.53, 69, .105, .286)
kick(END + 1.53, .208)
bass(END + 1.53, 36, .128, .94)
hat(END + 2.03, .009, .28)
piano(END + 2.52, F69, .046, 2.82)
pluck(END + 2.52, 77, .114, .375, .08)
kick(END + 2.52, .254)
bass(END + 2.52, 41, .159, 2.23)


def rms(x):
    return np.sqrt(np.mean(x ** 2))


# Only two touch cues. Each one sits under the local music bed.
for frame in TAPS:
    t = clock(.044)
    tap = np.sin(phase(86, t)) + .38 * np.sin(phase(94, t))
    tap += .145 * np.diff(rng.standard_normal(len(t) + 1))
    cue = .079 * tap * env(t, .00021, .011, .008)
    k = frame * (SR // FPS)
    bed = score[k:k+len(t)]
    cue *= min(1, .42 * rms(bed) / rms(cue))
    play(at(frame), cue, bus=effects)
    assert np.flatnonzero(effects[k:k+len(t), 0])[0] == 1
    assert rms(effects[k:k+len(t)]) <= .425 * rms(bed)
    print(f'Click at {frame} · {20*np.log10(rms(cue)/rms(bed)):.1f} dB relative to music')

master = np.tanh(1.91 * (score + effects))
master *= .87 / np.max(np.abs(master))
master[-26_400:] *= np.cos(np.linspace(0, np.pi/2, 26_400))[:, None] ** 2
assert master.shape == (720 * 1600, 2) and np.isfinite(master).all()
Path('frames').mkdir(exist_ok=True)
with wave.open('frames/track.wav', 'wb') as f:
    f.setparams((2, 2, SR, 0, 'NONE', ''))
    f.writeframes(np.rint(master * 32767).astype('<i2').tobytes())
print(f'{SECONDS} s, {SR} Hz, peak {np.max(np.abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS')
