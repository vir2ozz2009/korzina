"""Korzina 16, edit 6 — original instrumental in A major, 110 BPM, no samples."""
import wave
from pathlib import Path
import numpy as np

SR, FPS, SECONDS = 48_000, 30, 53.2
BEAT, TAU = 60 / 110, 2 * np.pi
TAPS = (333, 420, 486, 534, 810, 918, 936, 960, 978, 1011, 1032, 1056, 1092, 1128, 1207)
BRAND = 1506
PICKUP = BRAND / FPS / BEAT - 91
CUTS = ((72.75 + PICKUP, 1207), (78 + PICKUP, 1293), (91 + PICKUP, BRAND))
rng = np.random.default_rng(161042)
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


# Two bars introduce the star and the price. The original melody follows.
bars = [
 (33,[52,57,59,61],[(0,73),(1,76),(2.5,81),(3.5,76)]),
 (38,[54,57,61,64],[(0,78),(.75,76),(1.5,73),(2.5,69),(3.5,71)]),
 (33,[52,56,59,61],[(0,73),(1,76),(1.75,71),(2.5,69)]),
 # Two bars for the home page, leaving room for the tap at 11.10 s.
 (35,[54,57,61,62],[(0,71),(1,74),(1.75,76),(2.5,78)]),
 (40,[52,56,59,62],[(0,76),(.75,74),(1.5,71),(2.5,68)]),
 # A short upward phrase accompanies the selection cue at 12.02 s.
 (38,[54,57,61,64],[(0,69),(1,73),(1.75,76),(2.5,78)]),
 (33,[52,57,59,61],[(0,76),(1.5,73),(2.25,71),(3.5,69)]),
 (37,[52,56,59,64],[(0,76),(1.5,73),(2.25,71),(3.5,68)]),
 # Bring the melody back at 19.11 s and resolve onto the new price.
 (42,[52,57,61,64],[(0,69),(1,71),(2,73),(3,76)]),
 (38,[54,57,61,64],[(0,81),(1.5,78),(2.5,76)]),
 (33,[52,57,59,61],[(0,73),(.75,71),(1.5,69),(3,73)]),
 (35,[54,57,61,62],[(.5,74),(1.5,73),(2,71),(3,66)]),
 (40,[52,56,59,62],[(0,68),(.75,71),(1.5,74),(3,76)]),
 (33,[52,56,59,61],[(0,73),(1,76),(1.75,71),(2.5,69),(3.5,68)]),
 (42,[52,57,61,64],[(0,69),(1.25,73),(2,76),(3,81)]),
 (38,[54,57,61,64],[(0,78),(1,76),(2.5,74),(3.25,73)]),
 (35,[54,57,61,62],[(0,71),(.75,69),(1.5,66),(2.5,69)]),
 # The seller reviews the offer, then publishes it during a short break.
 (40,[52,56,59,62],[(0,68),(1.5,71),(2.5,74),(3,76)]),
 (33,[52,57,59,61],[(0,76),(1.5,73),(2,71),(3,69)]),
 # Reprise over the basket after the descending bass pickup.
 (42,[52,57,61,64],[(0,69),(1,71),(2.5,73),(3.25,76)]),
 (38,[54,57,61,64],[(0,81),(1.25,78),(2,76),(3,73)]),
]
keys(0,[52,57,61,64],.039,.73)
lead(0,64,.057,-.25)
assert len(bars) * 4 + 3 + 4 == 91
pulse(PICKUP-1,.228)
bass(PICKUP-1,33,.135,.61)
lead(PICKUP-.5,69,.066,.19)

for i,(root,chord,melody) in enumerate(bars):
    a=4*i+PICKUP
    if i == 18:
        # Three beats of space for the final tap. Resolve as the active status appears.
        keys(a,[52,56,59,62],.037,.69)
        bass(a,40,.131,.56)
        pulse(a,.217)
        lead(a+.75,71,.048,-.16)
        lead(a+1.25,73,.059,.19)
        lead(a+1.75,76,.067,-.18)
        keys(a+2,[52,57,59,61],.043,.67)
        bass(a+2,33,.14,.51)
        lead(a+2,81,.066,.17,.29)
    if i >= 18:
        a += 3
    keys(a,chord,.048,1.16)
    keys(a+2.5,chord,.032,.72)
    bass(a,root,.172,.71)
    bass(a+1.5,root+12,.078,.28)
    if i == 18:
        bass(a+3,32,.12,.46)
    else:
        bass(a+2.5,root,.129,.48)
    for j in range(4):
        beat=a+j
        if i==4 and j==3: continue  # Keep the home page tap clear of the backbeat.
        if i or j%2==0: pulse(beat,[.334,.218,.283,.199][j])
        if j%2 and i!=0: clap(beat)
        hat(beat+.50,.013,.38*(-1)**j)
        if j in (1,3) and i in (6,10,12,13,15): hat(beat+.755,.006,-.38,.014)
    for j,(offset,note) in enumerate(melody):
        lead(a+offset,note,.086 if not j else .071,.18*(-1)**j,.23)
# Four beats of E7, with a pause before the brand enters on A.
a=87+PICKUP
keys(a,[52,57,59,62],.046,1.14)
bass(a,40,.168,.75)
lead(a,76,.074,.18)
lead(a+.75,74,.063,-.18)
pulse(a,.316)
pulse(a+1,.193)
clap(a+1)
hat(a+.5,.013,-.3)
hat(a+1.5,.012,.26)
a+=2
bass(a,40,.172,.78)
keys(a,[52,57,59,62],.048,.72)
keys(a+1,[52,56,59,62],.04,.58)
pulse(a,.29)
lead(a,74,.079,.22)
lead(a+1,71,.069,-.17)
a=91+PICKUP
for j,key in enumerate([73,76,71,69]):
    d=[0,.75,1.5,3][j]
    lead(a+d,key,.081,.12*(-1)**j,.31 if j==3 else .22)
for j in range(4):
    pulse(a+j,[.343,.201,.217,.242][j])
    if j<3:hat(a+j+.5,.011,.21*(-1)**j)
bass(a,33,.181,.91)
keys(a,[52,56,59,61],.052,1.31)
bass(a+1.5,40,.115,.57)
bass(a+3,33,.172,1.17)
keys(a+3,[52,57,59,61],.047,1.27)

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
