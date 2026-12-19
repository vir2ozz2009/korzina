"""Korzina 12 — original instrumental in D major, 110 BPM, no samples."""
import wave
from pathlib import Path
import numpy as np

SR, FPS, SECONDS = 48_000, 30, 45.0
BEAT, TAU = 60 / 110, 2 * np.pi
TAPS = (119, 225, 276, 317, 351, 385, 440, 500, 661, 706, 749, 858, 1069)
rng = np.random.default_rng(121042)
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


# The first eight bars match the approved opening. After the phrase break,
# eleven more bars lead to the closing card at 42 seconds.
PICKUP = 35.0 - 64 * BEAT
bars = [
 (40,[55,59,62,66],[(.5,71),(1,74),(2.5,78)]),
 (45,[55,59,61,64],[(0,76),(.75,73),(2.5,69)]),
 (38,[54,57,61,64],[(0,74),(1.5,76),(2.25,78),(3,73)]),
 (35,[54,57,59,62],[(.5,71),(1,74),(2,76),(3.5,69)]),
 (40,[55,59,62,66],[(0,71),(.75,74),(2.5,71)]),
 (45,[55,57,61,64],[(0,73),(1,76),(1.75,78),(3,76)]),
 (38,[54,57,61,64],[(0,74),(.75,69),(1.5,66),(2.5,69)]),
 (42,[57,61,64,69],[(0,73),(.75,71),(1.5,69),(3,73)]),
 (43,[55,59,62,66],[(0,74),(1.5,78),(2.5,76)]),
 (40,[55,59,62,66],[(0,71),(.75,74),(1.5,76),(3,74)]),
 (45,[55,59,61,64],[(0,73),(1,69),(1.75,71),(3,73)]),
 (38,[54,57,61,64],[(0,74),(1.5,69),(2.5,73),(3,74)]),
 (43,[55,59,62,66],[(0,71),(.75,74),(1.5,78),(2.75,76)]),
 (42,[54,57,61,64],[(.5,69),(1,73),(2,76),(3,73)]),
 (40,[55,59,62,66],[(0,71),(1.5,74),(2,78),(3.5,76)]),
 (45,[55,57,61,64],[(0,73),(1,69),(1.75,71),(3,73)])
]
bars[8:8] = [
 (38,[54,57,61,64],[(0,74),(1.5,76),(3,78)]),
 (43,[55,59,62,66],[(0,79),(1,78),(2.5,74)]),
 (45,[55,59,61,64],[(.5,73),(2,69),(3,73)])
]
out=42.0/BEAT
lead(0,66,.076,-.16,.34)
for i,(root,chord,notes) in enumerate(bars):
    bar = (4*i + PICKUP/BEAT) if i < 8 else out - (len(bars)-i)*4
    quiet = i in (0,1,7,8,14,16)
    keys(bar,chord,.044 if quiet else .049,1.12)
    bass(bar,root,.16,.63)
    if i!=len(bars)-1:
        keys(bar+2.5,chord,.035,.67)
        bass(bar+2.5,root,.14,.44)
        if not quiet: bass(bar+1.5,root+12,.077,.26)
    for b in range(4):
        if quiet and b%2: continue
        pulse(bar+b,[.324,.19,.253,.204][b])
        if b%2: clap(bar+b)
        hat(bar+b+.505,.014,.28*(-1)**b)
    for j,(beat,note) in enumerate(notes):
        lead(bar+beat,note,.081,.14*(-1)**j,.23)
for i,note in enumerate([74,78,81,78]):
    pulse(out+i,.31 if not i else .23)
    if i!=3: hat(out+i+.5,.011,-.2)
    lead(out+i,note,.080,.08,.24)
keys(out,[54,57,61,64],.056,1.26)
bass(out,38,.162,1.04)
keys(out+2,[55,59,62,66],.046,.92)
bass(out+2,43,.147,.76)
keys(out+4,[54,57,59,64],.053,.8)
pulse(out+4,.287)
bass(out+4,38,.162,.73)
lead(out+4,74,.093,0,.24)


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

# Match sounds to the three opening questions, the replacement request and the reply.
NOTICES = (26,55,84,417,1162)
for j,frame in enumerate(NOTICES):
    t=clock(.37)
    tone = [83,86,88,86,86][j]
    bell=(np.sin(phase(tone,t))+.46*np.sin(phase(tone+7,t))+.13*np.sin(phase(tone+12,t)))*envelope(t,.003,.119,.06)
    k=frame*(SR//FPS)
    bed=score[k:k+len(t)]
    bell*=min(.071,.42*rms(bed)/rms(bell))
    play(frame/FPS,bell,bus=effects)
    assert rms(effects[k:k+len(t)]) < .45*rms(bed)
assert abs((bar+4)*BEAT*FPS - 1260)<.001
master = np.tanh((score + effects) * 1.84)
master *= .875 / np.max(np.abs(master))
master[-24480:] *= np.cos(np.linspace(0, np.pi / 2, 24480))[:, None] ** 2
Path("frames").mkdir(exist_ok=True)
with wave.open("frames/track.wav", "wb") as f:
    f.setparams((2, 2, SR, 0, "NONE", ""))
    f.writeframes(np.rint(master * 32767).astype("<i2").tobytes())
print(f"{SECONDS} s, {SR} Hz, peak {np.max(np.abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS")
