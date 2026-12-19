"""Korzina 24. Original score at 110 BPM. Light keys, muted bass and two orders."""
from pathlib import Path
import wave
import numpy as np

SR = 48000
FPS = 30
LENGTH = 990 * (SR // FPS)
BEAT = 60 / 110
ANCHOR = 30 - 54 * BEAT
NOTICES = [159, 678]
rng = np.random.default_rng(241042)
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


# Intro, fourteen four-beat phrases and a final chord.
chords = [
    (38, [54, 57, 61, 64]),   # Dmaj9
    (35, [54, 57, 61, 62]),   # Bm9
    (31, [55, 59, 62, 66]),   # Gmaj7
    (33, [55, 59, 62, 64]),   # A9sus
    (40, [55, 59, 62, 66]),   # Em9
    (33, [55, 57, 61, 64]),   # A7
]
motifs = [
   [(0, 69), (.75, 73), (1.5, 76), (3, 78)],
   [(0, 78), (1.5, 76), (2.5, 73), (3.5, 69)],
   [(0, 71), (1.5, 74), (2.25, 78), (3.5, 81)],
   [(.5, 76), (1.25, 74), (2.5, 71), (3, 69)],
   [(0, 67), (1, 71), (1.75, 74), (3, 78)],
   [(0, 76), (.75, 73), (2, 69), (3.5, 73)]
]
for j,key in enumerate([57,64,66]):
    piano(j*.02,key,.041,.25*(j-1),.48)
for bar,idx in enumerate([0,2,5,0,2,1,4,3,1,2,4,5,0,2,0]):
    start=ANCHOR+(bar*4-2)*BEAT
    length=2 if bar==0 else 4
    if bar==0: start=ANCHOR
    root,notes=chords[idx]
    night=bar in (5,6,7,8)
    for j,key in enumerate(notes):
        piano(start+j*.015,key,.047,(j-1.5)*.33,length*BEAT)
        if night:
            piano(start+(1.5+j*.13)*BEAT,key+12,.015,(1.5-j)*.45,1.1)
        elif length>2:
            piano(start+(2.5+j*.015)*BEAT,key,.028,(1.5-j)*.31,.74)
    for offset,level in [(0,.15),(1.5,.085),(2.5,.119),(3.5,.066)]:
        if offset>=length or (night and offset==1.5):continue
        bass(start+offset*BEAT,root+(12 if offset>3 else 0),level,(1.38 if not offset else .7)*BEAT)
    for j in range(length):
        at=start+j*BEAT
        drums(at, [.84,.46,.62,.42][j]*(.77 if night else 1),j%2==1)
        hat(at+.5*BEAT,.007 if night else .010,(-1)**j*.45)
        if j==3 and not night:hat(at+.75*BEAT,.005,-.37)
    for j,(offset,key) in enumerate(motifs[idx]):
        if offset>=length or (night and j==1) or (bar==11 and j<2): continue
        pluck(start+offset*BEAT,key,.060 if j==0 else .048,(-1)**j*.24,4.3 if night else 5.7)
final = 30 + 4 * BEAT
drums(final,.72,False)
bass(final,38,.151,.74)
for j,key in enumerate([54,57,61,64,69]):
    piano(final+j*.012,key,.044,.3*(j-2),.76)
pluck(final,74,.059,0,4.8)

for frame in NOTICES:
    t = times(.48)
    for key, delay, gain in [(86, 0, .071), (93, .07, .052)]:
        bell = np.sin(phase(key, t)) + .19 * np.sin(phase(key+12, t))
        play(frame / FPS + delay, gain * envelope(t, 530, 10.4, .07) * bell, bus=effects)

def rms(samples):
    return np.sqrt(np.mean(samples ** 2))


for frame in NOTICES:
    k = frame * (SR // FPS)
    window = slice(k, k + int(.1 * SR))
    # Keep the effect at least 5 dB below the accompaniment in quieter beats.
    cue = slice(k, k + int(.56 * SR))
    effects[cue] *= min(1, .55 * rms(score[window]) / rms(effects[window]))
    assert rms(effects[window]) < rms(score[window])
master = np.tanh((score + effects) * 1.73)
master *= .88 / np.max(np.abs(master))
master[-12000:] *= np.cos(np.linspace(0, np.pi / 2, 12000))[:, None] ** 2
Path("frames").mkdir(exist_ok=True)
with wave.open("frames/track.wav", "wb") as f:
    f.setparams((2, 2, SR, 0, "NONE", ""))
    f.writeframes(np.rint(master * 32767).astype("<i2").tobytes())
print(f"{LENGTH/SR:.1f} s, {SR} Hz, peak {np.max(np.abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS")
