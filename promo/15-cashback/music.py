"""Korzina 15 v2. Original instrumental, 110 BPM. Two credited purchases, four taps."""
from pathlib import Path
import wave
import numpy as np

SR = 48000
FPS = 30
INTRO_FRAMES = 66
INTRO = INTRO_FRAMES / FPS
LENGTH = (INTRO_FRAMES + 696) * (SR // FPS)
BEAT = 60 / 110
ANCHOR = INTRO + 20.2 - 37 * BEAT
TAPS = [INTRO_FRAMES + n for n in (102, 234, 390, 432)]
NOTICES = [INTRO_FRAMES + n for n in (9, 36)]
rng = np.random.default_rng(151042)
score = np.zeros((LENGTH, 2))
effects = np.zeros_like(score)
tau = 2 * np.pi


def times(duration):
    return np.arange(round(duration * SR)) / SR


def phase(key, t):
    return tau * 440 * 2 ** ((key - 69) / 12) * t


def play(at, signal, pan=0, bus=None):
    if bus is None:
        bus = score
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



# C major, one beat pickup. The last full bar begins on the logo.
chords = [
    (41, [57,60,64,67]), (43, [55,59,62,69]),
    (33, [55,60,64,71]), (40, [55,59,64,67]),
    (38, [53,57,60,64]), (36, [55,60,64,69]),
]
motifs = [
    [(0,72),(.75,76),(1.5,79),(2.5,76),(3.25,72)],
    [(0,71),(1,74),(1.5,79),(2.25,81),(3.5,79)],
    [(0,76),(.75,72),(1.5,69),(2,72),(3,71)],
    [(0,67),(.75,71),(1,74),(1.75,76),(3,79)],
    [(0,69),(.5,72),(1.5,76),(2.5,77),(3.25,76)],
    [(0,72),(.5,76),(1.25,79),(2,81),(3,79)]
]
pluck(ANCHOR,64,.082,-.15)
bass(ANCHOR,36,.148,.4)
drums(ANCHOR,.92,False)
for i,key in enumerate([55,60,64,67]):
    piano(ANCHOR+i*.01,key,.044,-.3+i*.2,.48)
for bar,h in enumerate([0,1,2,3,0,1,2,4,1,5]):
    start = ANCHOR + (1 + bar*4) * BEAT
    root, notes = chords[h]
    for j,key in enumerate(notes):
        pan = (j-1.5)*.38
        piano(start+j*.006,key,.056,pan,2.45*BEAT)
        if bar != 8:
            piano(start+2.5*BEAT+j*.006,key,.036,-pan,1.4*BEAT)
    for offset,step,level in [(0,0,.166),(1.5,0,.14),(2.5,0,.123),(3.25,12,.075)]:
        if bar==8 and offset>=2.5 or bar==9 and offset>3: continue
        bass(start+offset*BEAT,root+step,level,(1.1 if offset<2 else .66)*BEAT)
    for j in range(4):
        if bar==8 and j>=2 or bar==9 and j==3: continue
        at=start+j*BEAT
        drums(at,[1.04,.71,.9,.81][j],j%2==1)
        hat(at+.5*BEAT,.013,(-1)**j*.44)
        if j%2 and bar in (3,4,5,6):
            hat(at+.75*BEAT,.005,-.28)
    for j,(offset,key) in enumerate(motifs[h]):
        if (bar==0 and j<2) or (bar in (2,4,6) and j in (1,3)) or (bar==8 and j in (1,2,4)): continue
        pluck(start+offset*BEAT,key,.083 if j==0 else .064,(-1)**j*.24)
final = ANCHOR + 41*BEAT
drums(final,.82,False)
bass(final,36,.145,.74)
for j,key in enumerate([55,60,64,67,74]):
    piano(final+j*.01,key,.048,.28*(j-2),.8)
pluck(final,84,.078,0,5.25)

for frame in TAPS:
    t=times(.045)
    body=np.sin(phase(85,t))+.41*np.sin(phase(95,t))
    texture=.19*np.diff(rng.standard_normal(len(t)+1))
    play(frame/FPS,.079*envelope(t,3900,88,.01)*(body+texture),bus=effects)
for frame,key in zip(NOTICES,[84,88]):
    t=times(.48)
    for k, delay,gain in [(key,0,.094),(key+7,.07,.065)]:
        bell=np.sin(phase(k,t))+.16*np.sin(phase(k+12,t))
        play(frame/FPS+delay,gain*envelope(t,530,9.4,.07)*bell,bus=effects)

# Four beats before the original pickup. Drawing the intro last keeps
# the original groove and tap textures reproducible, sample for sample.
original = score
score = np.zeros_like(original)
start = ANCHOR - 4 * BEAT
for beat, notes, root, level in [(0, [55, 60, 64, 69], 36, .046), (2, [55, 59, 62, 69], 43, .045)]:
    at = start + beat * BEAT
    bass(at, root, .123, 1.53 * BEAT)
    drums(at, .70 + .03 * beat, False)
    for j, key in enumerate(notes):
        piano(at + j * .011, key, level, (j - 1.5) * .34, 1.83 * BEAT)
for j, (beat, key) in enumerate([(0, 72), (.5, 76), (1.25, 79), (2, 81), (2.75, 79), (3.25, 74)]):
    pluck(start + beat * BEAT, key, .082 if beat in (0, 2) else .067, (-1)**j * .18, 6.2)
for beat in (.5, 1.5, 2.5, 3.5):
    hat(start + beat * BEAT, .009, .24 if beat < 2 else -.24)
cut = INTRO_FRAMES * (SR // FPS)
# Taper only the tail of the new phrase before the original pickup.
score[cut - 4800:cut] *= np.cos(np.linspace(0, np.pi / 2, 4800))[:, None] ** 2

original[:cut] += score[:cut]
score = original

def rms(signal):
    return np.sqrt(np.mean(signal**2))

for frame in TAPS+NOTICES:
    k=frame*(SR//FPS)
    window=slice(k,k+int(.1*SR))
    cue=slice(k,k+int((.56 if frame in NOTICES else .06)*SR))
    effects[cue]*=min(1,.55*rms(score[window])/rms(effects[window]))
    print(frame,round(20*np.log10(rms(effects[window])/rms(score[window])),1),'dB relative')
    assert rms(effects[window])<rms(score[window])
master=np.tanh((score+effects)*1.78)
master*=.88/np.max(abs(master))
master[-12000:]*=np.cos(np.linspace(0,np.pi/2,12000))[:,None]**2
Path("frames").mkdir(exist_ok=True)
with wave.open('frames/track.wav','wb') as f:
    f.setparams((2,2,SR,0,'NONE',''))
    f.writeframes(np.rint(master*32767).astype('<i2').tobytes())
print(f"{LENGTH/SR:.1f} s, {SR} Hz, peak {np.max(np.abs(master)):.3f}, RMS {20*np.log10(rms(master)):.1f} dBFS")
