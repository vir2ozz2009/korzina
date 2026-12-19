"""Korzina 22 · original 110 BPM instrumental. Run with Python 3 and NumPy.
All the sounds, including drums and spatial reflections, are synthesized here.
"""
import math
from pathlib import Path
import wave
import numpy as np

RATE = 48000
N = 40 * RATE
BEAT = 60 / 110
PI = np.pi
TAU = PI * 2
rng = np.random.default_rng(220041)
music, rhythm, room, delay, cues = [np.zeros((N, 2)) for i in range(5)]
duck = np.ones(N)
clock = np.arange(N) / RATE
out = Path(__file__).resolve().parent / 'frames' / 'track.wav'


def grid(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def put(bus, sec, x, gain, pan=0):
    i = round(RATE * sec)
    end = min(i + len(x), N)
    if i >= end:
        return
    bus[i:end] += x[:end-i, None] * (gain * np.array([math.cos((pan + 1) * PI / 4),
                                                       math.sin((pan + 1) * PI / 4)]))


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def env(t, attack, duration, release):
    return (1 - np.exp(-t / attack)) * np.exp(-np.maximum(0, t - duration) / release)


def band(t, low, high):
    # Smooth band limits keep the percussion out of the very top octave.
    f = np.fft.rfftfreq(len(t), 1 / RATE)
    w = (1 - np.exp(-(f / low)**4)) * np.exp(-(f / high)**4)
    x = np.fft.irfft(np.fft.rfft(rng.normal(size=len(t))) * w, len(t))
    return x / x.std()


def kick(sec, level=1):
    t = grid(.47)
    p = TAU * (51*t + 1.56 * (1-np.exp(-t/.021)) + .23 * (1-np.exp(-t/.003)))
    x = np.sin(p) + .16*np.sin(2*p)*np.exp(-t/.056)
    x = np.tanh(1.48*x) * np.exp(-t/.106) * env(t, .0007, .28, .045)
    x += band(t, 1300, 4800) * .045 * np.exp(-t/.004) * (1-np.exp(-t/.0003))
    put(rhythm, sec, x, .72*level)
    i = round(sec * RATE)
    v = duck[i:i+len(t)]
    v[:] = np.minimum(v, 1-.31*level*env(t[:len(v)], .004, .042, .075))


def rim(sec, level):
    t = grid(.32)
    # Soft, layered backbeat.
    x = (.68*np.sin(TAU*(190*t+.34*(1-np.exp(-t/.008)))) +
         .21*np.sin(TAU*379*t)) * np.exp(-t/.045)
    x += band(t, 930, 6700) * (.26*np.exp(-t/.046)+.17*np.exp(-t/.008))
    x *= env(t, .0005, .2, .02)
    put(rhythm, sec, x, .35*level)
    for gap, place in [(.008, -.44), (.017, .44)]:
        y = band(t, 850, 5200) * np.exp(-t/.035) * env(t, .0007, .16, .022)
        put(rhythm, sec+gap, y, .069*level, place)
        put(room, sec+gap, y, .033*level, place)


def hat(sec, level, opened=False, pan=.22):
    t = grid(.38 if opened else .18)
    x = band(t, 5300, 13200) + .14*band(t, 2550, 7100)
    x *= env(t, .0016, .092 if opened else .045, .043 if opened else .016)
    x *= np.exp(-t/(.078 if opened else .021))
    put(rhythm, sec, x, .084*level, pan)


def bass(sec, key, length, level=.95):
    t = grid(length+.32)
    ph = TAU*hz(key)*(t+.00060*(1-np.exp(-t/.014)))
    x = np.sin(ph) + .37*np.sin(2*ph+.1) + .115*np.sin(3*ph)*np.exp(-t/.25)
    x += .10*np.sin(4*ph+.23)*np.exp(-t/.1)
    x = np.tanh(x) * env(t, .011, length, .051) * (.72+.28*np.exp(-t/.18))
    put(music, sec, x, .49*level)


def keys(sec, key, length, level, place, pad=False):
    t = grid(length + (1.9 if pad else .8))
    a = .096 if pad else .009
    f = hz(key)
    ph = TAU*f*t
    tone = np.zeros_like(t)
    for i, detune in enumerate((-.0031, .002, 0)):
        p = ph*(1+detune) + .042*np.sin(TAU*(3+.2*i)*t) + i*.54
        tone += .33 * (np.sin(p) + .23*np.sin(2*p+.26) +
                       (.072+.12*np.exp(-t/.12))*np.sin(3*p+.05) +
                       .057*np.sin(4*p+.6))
    if not pad:
        tone += .17*np.sin(2.004*ph+.4*np.sin(ph)) * np.exp(-t/.135)
    tone *= env(t, a, length, .31 if pad else .12) * (.66+.34*np.exp(-t/.28))
    put(music, sec, tone, level, 1.51*place)
    put(room, sec, tone, level*.29, place)


def pluck(sec, key, level=1, pan=0, length=1):
    # Original two-layer mallet lead with a damped wooden attack.
    t = grid(1.96*length)
    u = t/length
    p = TAU*hz(key)*(t+.000147*(1-np.exp(-t/.008))) + .026*np.sin(TAU*5.2*t)
    tone = .66*np.sin(p + .43*np.exp(-u/.075)*np.sin(2.003*p))
    tone += .33*np.sin(p*1.0028+.13) + .16*np.sin(2*p)*np.exp(-u/.15)
    tone += .13*np.sin(3.008*p+.3) * np.exp(-u/.11)
    tone += .04*np.sin(4.13*p) * np.exp(-u/.042)
    tone *= env(t, .003, 1.14*length, .11*length)*(.69*np.exp(-u/.224)+.31*np.exp(-u/.51))
    g = .226*level
    put(music, sec, tone, g, 1.69*pan)
    put(room, sec, tone, g*.24, -pan)
    put(delay, sec, tone, g, pan)


# Bass note and a separately voiced upper register. The melody has a rising
# three-note cell. The answer descends before the motif comes back at the logo.
chords = {
    'D': (38, [57, 61, 64, 66]), 'E': (40, [56, 59, 62, 66]),
    'A': (33, [52, 59, 61, 68]), 'C': (37, [56, 59, 64, 68]),
    'F': (30, [52, 57, 61, 68]), 'B': (35, [54, 57, 61, 64]),
    'S': (40, [57, 59, 62, 66]), 'R': (33, [52, 57, 61, 71]),
}


def chord(sec, name, lng, vol=1, pad=False):
    for i, note in enumerate(chords[name][1]):
        keys(sec+i*(.014 if pad else .006), note, lng, .112*vol, [-.51,.27,-.24,.53][i], pad)


def line(start, notes):
    for i, (offset, note, vol) in enumerate(notes):
        pluck(start+offset*BEAT, note, vol, [-.07, .12, -.15, .05][i%4], 1.15 if vol >= .9 else .8)


def bar(start, name, strength, duration=4):
    root, voicing = chords[name]
    chord(start, name, BEAT*(duration-.44), .59*strength, True)
    for k, dur, level in [(0,.53,1),(.77,.4,.49),(1.52,.48,.80),(2.53,.38,.61),(3.28,.29,.68)]:
        if k+.15 < duration:
            chord(start+k*BEAT, name, BEAT*dur, level*strength*.87)
    for k, add, dur, level in [(0,0,1.18,1),(1.53,12,.28,.62),(2,0,.73,.9),(3.28,7,.38,.72)]:
        if k+.19 < duration:
            bass(start+k*BEAT, root+add, BEAT*min(dur,duration-k-.12), level*strength)


def groove(start, count, strength, pickup=True):
    for i in range(count):
        sec = start + i*BEAT
        if i%2==0:
            kick(sec, strength*(1 if i%4==0 else .87))
        else:
            rim(sec+.006, strength*.91)
            if i%4==3 and pickup and i+1<count:
                kick(sec+.52*BEAT, strength*.54)
        hat(sec+.003, strength*.32, False, -.26)
        hat(sec+.519*BEAT, strength*(.86 if i%2 else .72), i%4==3, .29)
        if i%4 in (1,2):
            hat(sec+.771*BEAT, strength*.39, False, -.34)


# Opening, catalogue and second title. The cut at 3.2 is an anticipation.
chord(0, 'D', .83, .78, True)
kick(0,.77)
bass(0,38,.63,.72)
line(0,[(0,69,.99),(.5,73,.78),(.98,76,.84),(1.54,73,.57)])
bar(2*BEAT,'D',.86)
groove(2*BEAT,4,.77,False)
bar(3.2,'E',.89)
kick(3.2,.94)
for j in range(4):
    sec = (j+6)*BEAT
    if j==2: kick(sec,.79)
    if j%2: rim(sec+.008,.77)
    hat(sec+.52*BEAT,.70,j==3)
    hat(sec+.77*BEAT,.29,False,-.3)
bar(10*BEAT,'C',.93)
groove(10*BEAT,4,.85,False)
bar(14*BEAT,'F',.79,2.62)
kick(14*BEAT,.64)
line(2*BEAT,[(.52,66,.72),(1.28,69,.81),(1.78,73,.93),(2.55,76,.79),(3.26,73,.67)])
line(3.2,[(0,71,1.04),(.79,68,.70),(1.52,71,.91),(2.26,73,.64),(3.02,76,.85)])
line(10*BEAT,[(0,73,.9),(.53,68,.66),(1.02,71,.78),(1.78,73,.89),(2.51,76,.86),(3.56,71,.57)])
line(14*BEAT,[(0,69,.9),(.7,73,.98),(1.21,76,.8),(1.94,80,.58)])
# The first purchase, then the completed order on the seller's phone.
for k, name in enumerate(('D','E','F')):
    bar(9.2 + k*4*BEAT,name,.97)
groove(9.2,13,.965)
chord(9.2+12*BEAT,'S',.51,.80)
bass(9.2+12*BEAT,40,.48,.88)
line(9.2,[(0,69,1),(.52,73,.9),(1,76,1),(1.76,73,.67),(2.5,69,.8),(3.29,66,.65),
          (4,68,.92),(4.75,71,.86),(5.5,73,.86),(6.28,76,.79),(7,71,.83),(7.55,68,.56),
          (8,69,.94),(8.55,73,.77),(9,76,.91),(9.75,80,.73),(10.5,76,.91),
          (11.25,73,.67),(12,71,.85),(12.55,69,.52)])
bar(16.7,'A',1.02)
bar(16.7+4*BEAT,'B',.94)
bar(16.7+8*BEAT,'S',.75,2.2)
groove(16.7,9,.93,False)
line(16.7,[(0,76,1.04),(1.53,73,.82),(2.25,71,.87),(3.05,69,.82),(3.58,64,.61),
           (4,66,.9),(4.55,69,.73),(5.27,71,.86),(6,73,.92),(6.79,69,.63),
           (7.54,66,.59),(8,64,.86),(8.78,69,.81),(9.28,71,.71)])
chord(22,'E',.8,.74,True)
bass(22,40,.49,.63)
line(22,[(0,68,.82),(.5,71,.76),(1,76,.87),(1.53,80,.60)])
# Five longer product shots: sustain the 110 BPM hi-hat pulse, but let
# each cut trigger its own syncopated chord, kick, bass and mallet attack.
# Keep the same percussion voice count as the first mix so the procedural
# room impulse and the interface sounds before 22 s are sample identical.
for j in range(21):
    beat = 23.2+BEAT*j
    hat(beat+.516*BEAT,.77 if j<19 else .53,j in (2,4,7,9,12,16,18),.22)
    hat(beat+.766*BEAT,.34 if j<19 else .22,False,-.35)
hat(23.2+BEAT*21.52,.36,False,.2)
for j in (1,3,6,8,11,13,15):
    rim(23.2+BEAT*j+.007,.84 if j<14 else .74)
for j in (3.52,8.52,12.78,17.52):
    kick(23.2+BEAT*j,.49)
for s, name, notes in [
    (23.2,'D',[69,73,76,73,69,66]),
    (25.8,'E',[71,76,80,76,73,71]),
    (28.4,'C',[76,73,71,68,71,73]),
    (31.0,'F',[69,73,76,81,76,73])]:
    root = chords[name][0]
    chord(s,name,2.02,.68,True)
    chord(s,name,.26,.96)
    chord(s+BEAT*1.48,name,.18,.64)
    chord(s+BEAT*3.27,name,.17,.59)
    kick(s,1.01)
    kick(s+BEAT*2,.75)
    bass(s,root,.62,.98)
    bass(s+BEAT*1.51,root+12,.14,.7)
    bass(s+BEAT*2,root,.41,.88)
    bass(s+BEAT*3.28,root+7,.22,.62)
    line(s,list(zip([0,.52,1.48,2.27,3.04,3.78],notes,[1,.76,.89,.73,.74,.59])))
# The fifth cut lands on a suspended dominant. Let it resolve through
# two beats without drums before the four-second closing signature.
chord(33.5,'S',1.09,.91,True)
chord(33.5,'S',.27,.84)
bass(33.5,40,.87,.89)
kick(33.5,.94)
kick(33.5+2*BEAT,.62)
chord(33.5+2*BEAT,'E',.93,.78,True)
chord(33.5+2*BEAT,'E',.34,.62)
bass(33.5+2*BEAT,40,.70,.70)
line(33.5,[(0,71,.99),(.53,73,.72),(1,76,.86),(1.54,69,.73),
           (2,68,.84),(2.52,71,.73),(3.04,76,.91),(3.62,80,.62)])
kick(36,.96)
bass(36,33,1.86,.97)
chord(36,'R',1.55,.96)
chord(36,'R',2.17,.88,True)
line(36,[(0,69,.98),(.4,73,.81),(.96,76,.98),(1.49,81,.94)])
pluck(37.636,69,.57,-.13,1.46)
chord(37.636,'R',.52,.54)

# A dotted-eighth stereo echo and short, decorrelated synthetic early room.
for k,g in enumerate([.157,.080,.038,.019]):
    d = round(RATE*BEAT*.75*(k+1))
    music[d:] += delay[:-d,::-1]*g*np.array([.64,1] if k%2==0 else [1,.64])
for ch in range(2):
    time = grid(1.5)
    impulse = rng.normal(size=len(time))*np.exp(-time/.221)
    impulse[:round(RATE*(.031+.006*ch))] = 0
    impulse = np.convolve(impulse,np.hanning(15)/7,'same')
    impulse /= np.linalg.norm(impulse)
    size = 1 << (N+len(time)-1).bit_length()
    wet = np.fft.irfft(np.fft.rfft(room[:,ch],size)*np.fft.rfft(impulse,size),size)
    music[:,ch] += wet[:N]*.312
# Give the chord tones and lead some extra width while keeping the bass
# and kick centred. This preserves the mono sum on a phone speaker.
side = (music[:,0]-music[:,1])*.245
music[:,0] += side
music[:,1] -= side
music *= duck[:,None]
music += rhythm

# Interface accents are deliberately quieter than the musical attacks.
for s in (3.8,4.4,4.7,5,5.4,9.3,11.3,14.1,14.7,15.5,15.9,18.1,26.8,34.1):
    t = grid(.065)
    x = (np.sin(TAU*(870*t+.87*(1-np.exp(-t/.0034)))) + .32*band(t,900,4900))
    x *= np.exp(-t/.009)*env(t,.00048,.035,.004)
    put(cues,s,x,.108)
for s, note in [(17.2,88),(28.7,85),(29.6,88)]:
    t = grid(.62)
    p = TAU*hz(note)*t
    x = (np.sin(p)+.28*np.sin(2.006*p)+.10*np.sin(3.07*p))*np.exp(-t/.118)
    x *= env(t,.002,.38,.044)
    put(cues,s,x,.059)

# Subtle bus saturation, conservative headroom and a tail that fades to zero.
def rms(x):
    return np.sqrt(np.mean(x*x))


print('Music / cues, dB rms:', np.round(20*np.log10([rms(music),rms(cues)]),2))
x = np.tanh(1.48*(music+cues))
x *= 1.052685874622079  # Keep the reference master gain unchanged.
x *= np.sin(PI*.5*np.clip((40-clock)/1.19,0,1))[:,None]**2
x *= np.sin(PI*.5*np.clip(clock/.003,0,1))[:,None]**2
pcm = np.round(x*32767).astype('<i2')
out.parent.mkdir(exist_ok=True)
with wave.open(str(out),'wb') as w:
    w.setparams((2,2,RATE,0,'NONE','not compressed'))
    w.writeframes(pcm.tobytes())
with wave.open(str(out),'rb') as w:
    assert (w.getnframes(),w.getnchannels(),w.getsampwidth(),w.getframerate())==(N,2,2,RATE)
    check = np.frombuffer(w.readframes(N),dtype='<i2').reshape(-1,2)
    assert np.array_equal(pcm,check) and not check[-1].any() and np.abs(check).max()<30000
print('40s stereo 48 kHz 16-bit. Peak / RMS in dBFS', np.round(20*np.log10([np.max(np.abs(x)),rms(x)]),2))
print('Stereo correlation',round(np.corrcoef(x.T)[0,1],3))
print('2s RMS levels',np.round(20*np.log10(np.sqrt(np.mean(x.reshape(20,-1)**2,axis=1))),1))
