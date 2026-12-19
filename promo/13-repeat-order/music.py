"""Korzina 13 — original instrumental in A major, 110 BPM, no samples."""
import wave
from pathlib import Path
import numpy as np

SR, FPS = 48_000, 30
SECONDS = 1291 / FPS
BEAT, TAU = 60 / 110, 2 * np.pi
TAPS = (182, 237, 288, 481, 524, 674, 723, 777, 1005, 1055)
# The last cut falls 73 beats after the first arrival.
ORIGIN = .2
CUTS = ((51, 841), (73, 1201))
rng = np.random.default_rng(1301042)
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
        play(ORIGIN + beat * BEAT + j * .006, gain * env * (tine + reed), pan)


def lead(beat, key, gain, pan=0, sustain=.20):
    t = clock(1.2)
    p = phase(key, t)
    tone = np.sin(p + .77 * np.sin(2 * p) * np.exp(-30 * t))
    tone += .28 * np.sin(2.001 * p) + .11 * np.sin(3.999 * p) * np.exp(-15 * t)
    sample = gain * tone * envelope(t, .0016, sustain, .13)
    play(ORIGIN + beat * BEAT, sample, pan)
    play(ORIGIN + (beat + .75) * BEAT, .14 * sample, .64 if pan <= 0 else -.64)


def bass(beat, key, gain, hold):
    t = clock(hold)
    p = phase(key, t)
    body = np.sin(p) + .34 * np.sin(2 * p) + .11 * np.sin(3 * p)
    play(ORIGIN + beat * BEAT, gain * body * envelope(t, .016, .42, .09))


def pulse(beat, gain):
    t = clock(.4)
    pitch = TAU * (52 * t + 2.26 * (1 - np.exp(-54 * t)))
    play(ORIGIN + beat * BEAT, gain * np.sin(pitch) * envelope(t, .0009, .089, .05))


def clap(beat):
    t = clock(.18)
    rim = np.sin(phase(59, t)) * np.exp(-11 * t)
    noise = rng.normal(size=len(t))
    for i in range(3):
        tick = np.roll(noise, i * 201)
        color = tick + .64 * np.roll(tick, 1) - .48 * np.roll(tick, 3)
        signal = .037 * color + .042 * rim
        env = envelope(t, .0007, .012 if i < 2 else .046, .025)
        play(ORIGIN + beat * BEAT + .008 * i, signal * env, (i - 1) * .36)


def hat(beat, gain, pan, length=.026):
    t = clock(.15)
    signal = np.diff(rng.standard_normal(len(t) + 1))
    play(ORIGIN + beat * BEAT, gain * signal * envelope(t, .0012, length, .02), pan)



# A three-note figure returns in different voicings, like the three Fridays.
keys(-.36, [57,61,64,71], .043, 2.25)
bass(0, 45, .165, 1.1)
for i, key in enumerate([73,76,81]):
    pulse(i, .235 if i==0 else .183)
    lead(i, key, .087, .22*(i-1), .32)
keys(2.5, [56,61,64,71], .033, 1.10)
bass(2.5, 44, .12, .61)
hat(2.51, .011, .34)
lead(3.25, 76, .065)
bars = [
 (42,[57,61,64,68],[(0,73),(1,76),(2,81),(3.5,80)]),
 (38,[54,57,61,64],[(0,78),(.75,76),(2.25,73),(3,71)]),
 (40,[56,59,62,66],[(.5,71),(1,73),(2,76),(3.25,71)]),
 (45,[56,61,64,71],[(0,73),(1,76),(2,81),(3,80)]),
 (42,[57,61,64,68],[(0,76),(1.5,73),(2,69),(3,71)]),
 (38,[54,57,61,64],[(0,73),(1,76),(2,81),(3.5,78)]),
 (40,[56,59,62,66],[(0,76),(1,73),(2.5,71),(3,68)])]
bars += bars[3:7] + bars[3:7] + bars[5:7]
for bar,(root,chord,notes) in enumerate(bars):
    at=4+4*bar
    keys(at, chord, .047, 1.43)
    keys(at+2.5, chord, .035, .84)
    bass(at,root,.169,.59)
    bass(at+1.5,root,.140,.37)
    bass(at+2.5,root,.15,.36)
    if bar in (1,3,5): bass(at+3.25,root+12,.097,.25)
    for i in range(4):
        if bar==0 and i in (2,3): continue
        pulse(at+i,[.316,.215,.282,.209][i])
        if i%2:clap(at+i)
        hat(at+i+.51,.014,.4*(-1)**i)
        if bar in (2,4,6) and i==1: hat(at+i+.77,.007,-.28,.015)
    for j,(offset,key) in enumerate(notes):
        lead(at+offset,key,.08 if j else .087,.19*(-1)**j,.25)
pulse(72,.177)
bass(72,40,.11,.45)
keys(72,[56,59,62,64],.034,.68)
lead(72,71,.066)
# Logo, name, then the closing chord.
for i,key in enumerate([73,76,81]):
    pulse(73+i, .312-i*.061)
    lead(73+i,key,.088,.14*(i-1),.32)
    hat(73.51+i,.011,.25*(-1)**i)
bass(73,45,.182,1.05)
keys(73,[57,61,64,71],.05,1.42)
bass(75,45,.135,.57)
keys(75,[54,57,61,64],.035,.86)
pulse(76.5,.234)
keys(76.5,[57,61,64,71],.055,1.22)
bass(76.5,45,.162,1.08)
lead(76.5,69,.081,0,.37)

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

# Quiet bell as the reminder arrives.
t = clock(.57)
p = phase(85, t)
cue = (.042*np.sin(p)+.019*np.sin(1.5*p))*envelope(t,.0014,.128,.12)
play(890 / FPS, cue, bus=effects)
for beat, frame in CUTS:
    assert abs((ORIGIN + beat * BEAT) * FPS - frame) < .5
master = np.tanh((score + effects) * 1.84)
master *= .875 / np.max(np.abs(master))
master[-24480:] *= np.cos(np.linspace(0, np.pi / 2, 24480))[:, None] ** 2
Path("frames").mkdir(exist_ok=True)
with wave.open("frames/track.wav", "wb") as f:
    f.setparams((2, 2, SR, 0, "NONE", ""))
    f.writeframes(np.rint(master * 32767).astype("<i2").tobytes())
print(f"{SECONDS} s, {SR} Hz, peak {np.max(np.abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS")
