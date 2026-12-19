"""Korzina 18 v3. Fresh berries, original F major theme, no samples."""
import wave
from pathlib import Path
import numpy as np

SR, FPS, SECONDS = 48_000, 30, 30
BEAT, TAU = 60 / 110, 2 * np.pi
INTRO = 8
TAPS = (33, 84, 135, 252, 330, 354, 399, 468, 489, 636, 717)
NOTICE = 18.9
rng = np.random.default_rng(181228)
score = np.zeros((SR * SECONDS, 2))
effects = np.zeros_like(score)


def clock(seconds):
    return np.arange(round(SR * seconds)) / SR


def phase(midi, t):
    return 440 * 2 ** ((midi - 69) / 12) * TAU * t


def envelope(t, attack, decay, release):
    return (1 - np.exp(-t / attack)) * np.exp(-t / decay) * np.minimum(1, (t[-1] - t) / release)


def play(seconds, samples, pan=0, bus=score):
    # Beat 35 coincides with the logo at 27.000 seconds.
    if bus is score:
        seconds += INTRO + 19 - 35 * BEAT
    if seconds < 0:
        samples = samples[round(-seconds * SR):]
        seconds = 0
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



# The three separate replies use the same three-beat figure in different
# harmonic settings. Its last note falls close to each send tap.
theme_rng = rng
rng = np.random.default_rng(181803)
for turn, (root, chord) in enumerate([
    (38, [53, 57, 60, 64]),
    (34, [53, 57, 60, 62]),
    (41, [57, 60, 62, 67]),
]):
    start = -14.5 + 3 * turn
    keys(start, chord, .046, 1.22)
    bass(start, root, .15, .81)
    bass(start + 1.5, root + 12, .078, .34)
    pulse(start, .268)
    pulse(start + 2, .167)
    for j, note in enumerate([69, 72, 74, 69]):
        lead(start + (.25, .75, 1.5, 2)[j], note, .072, .13 * (-1)**j, .18)
    hat(start + .51, .012, -.28)
    hat(start + 1.51, .009, .31)
    hat(start + 2.51, .010, -.26)

# Drop the repeated figure under the question, then resolve Gm9–C13 to F.
keys(-5.5, [53, 57, 58, 62], .042, 1.73)
bass(-5.5, 43, .125, .97)
pulse(-5.5, .21)
lead(-5.25, 67, .066, -.14, .34)
lead(-4.5, 72, .055, .12, .39)
keys(-3, [52, 58, 62, 69], .036, 1.58)
bass(-3, 36, .106, 1.02)
lead(-2.5, 67, .044, -.09, .35)
lead(-1, 64, .047, .13, .25)
hat(-.5, .010, -.22)
hat(-.25, .012, .18)
rng = theme_rng

# F6/9, Dm9, Bbmaj9, Am7, Dm9, Gm9, Am7, C13 and a short turnaround to F6/9.
bars = [
    (41,[57,60,62,67],[(.25,69),(.75,72),(1.5,76),(2.75,74),(3.5,72)]),
    (38,[53,57,60,64],[(0,69),(1.5,65),(2,69),(2.75,72),(3.25,76)]),
    (34,[53,57,60,62],[(.5,77),(1,76),(1.75,74),(2.5,72),(3,69)]),
    (45,[55,57,60,64],[(0,72),(.75,69),(1.5,67),(2.75,72),(3.5,76)]),
    (38,[53,57,60,64],[(0,74),(1.25,72),(1.75,69),(2.5,65),(3,64)]),
    (43,[53,57,58,62],[(1.5,67),(2.25,69),(3.5,74)]),
    (45,[55,57,60,64],[(0,76),(.75,72),(1.5,69),(2.75,72),(3.25,74)]),
    (36,[52,58,62,69],[(0,76),(.75,74),(1.5,72),(2.75,67),(3.5,64)]),
]
for j,(root,voicing,melody) in enumerate(bars):
    b=j*4
    keys(b,voicing,.052,1.04)
    keys(b+2.5,voicing,.039,.68)
    bass(b,root,.17,.7)
    bass(b+1.5,root+12,.09,.28)
    bass(b+2.5,root,.14,.55)
    for k,(offset,key) in enumerate(melody):
        lead(b+offset,key,.081 if k else .091,.21*(-1)**k,.235)
    for k in range(4):
        if j==5 and k in (0,1): continue
        pulse(b+k,[.32,.18,.26,.21][k])
        hat(b+k+.51,.012,.37*(-1)**k)
        if k%2: clap(b+k)
        if k%2 and j in [1,2,4]: hat(b+k+.77,.007,-.34,.017)
# Three beats under the visible cart total.
pulse(32,.286)
bass(32,34,.142,.76)
keys(32,[53,57,60,62],.042,1.05)
lead(32.25,65,.074,-.14,.21)
lead(32.75,69,.065,.12,.21)
hat(32.5,.010,-.27)
pulse(33,.176)
clap(33)
keys(33.5,[52,58,62,69],.051,.76)
bass(33.5,36,.143,.7)
lead(33.5,67,.072,-.08,.21)
lead(34.25,64,.071,.09,.29)
hat(34.5,.012,.29)
pulse(35,.34)
keys(35,[57,60,62,67],.056,1.74)
bass(35,41,.175,.91)
for k,key in enumerate([69,72,76]):
    lead(35+k*.75,key,.086,.13*(-1)**k,.26)
    hat(35.5+k,.009,.24*(-1)**k)
pulse(36,.18)
pulse(37,.21)
bass(37,48,.12,.49)
keys(38,[57,60,65,69],.049,1.23)
pulse(38,.255)
bass(38,41,.16,1.16)
lead(38,77,.090,0,.32)

def rms(signal):
    return np.sqrt(np.mean(signal ** 2))

# Single notification at 18.900 s. Light, two resonating partials.
t=clock(.53)
chime=(np.sin(phase(86,t))+.44*np.sin(phase(93,t))+.13*np.sin(phase(98,t))) * envelope(t,.002,.115,.075)
k=round(NOTICE*SR)
chime*=min(.081,.59*rms(score[k:k+len(t)])/rms(chime))
play(NOTICE, chime, .08, effects)
print("notification vs music",20*np.log10(rms(effects[k:k+len(t)])/rms(score[k:k+len(t)])))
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

master = np.tanh((score + effects) * 1.84)
master *= .875 / np.max(np.abs(master))
master[-24480:] *= np.cos(np.linspace(0, np.pi / 2, 24480))[:, None] ** 2
Path("frames").mkdir(exist_ok=True)
with wave.open("frames/track.wav", "wb") as f:
    f.setparams((2, 2, SR, 0, "NONE", ""))
    f.writeframes(np.rint(master * 32767).astype("<i2").tobytes())
print(f"{SECONDS} s, {SR} Hz, peak {np.max(np.abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS")
