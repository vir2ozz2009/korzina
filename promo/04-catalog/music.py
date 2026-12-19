"""Original score and sync for Korzina 04."""
import numpy as np
import wave
from pathlib import Path

sr=48000
mix=np.zeros((round(26.2*sr),2))
rng=np.random.default_rng(4191226)
pi=np.pi
def time(d):
    return np.arange(round(d*sr))/sr
def hz(n):
    return 440*2**((n-69)/12)
def put(at,signal,pan=0):
    k=round(at*sr)
    m=min(len(signal),len(mix)-k)
    if m>0:
        mix[k:k+m]+=signal[:m,None]*np.sqrt([1-pan,1+pan])
def tone(at,n,vol,d=.7,pan=0,decay=5):
    t=time(d)
    phase=2*pi*hz(n)*t
    env=(1-np.exp(-t*260))*np.exp(-t*decay)*np.minimum(1,(d-t)*25)
    put(at,vol*env*(np.sin(phase+.52*np.exp(-14*t)*np.sin(2*phase))+.19*np.sin(phase*2.002)+.053*np.sin(phase*3.01)),pan)
def kick(at):
    t=time(.38)
    put(at,.34*(1-np.exp(-t*800))*np.exp(-11*t)*np.sin(2*pi*(51*t+2.65*(1-np.exp(-t*48)))))
def tick(at,vol=.03,pan=0,d=.09):
    t=time(d)
    put(at,np.diff(rng.standard_normal(len(t)+1))*np.exp(-t*6/d)*vol,pan)

# A 12-bar instrumental. Bar 11 starts with the closing title.
beat=60/110
def note(at,*args):
    if 0<=at<26.2:tone(at,*args)
chords=[(38,[57,61,64,66]),(42,[57,61,64,68]),(35,[54,57,61,62]),(33,[52,57,59,61])]
for bar in range(12):
    a=.1818181818+bar*beat*4
    root,notes=chords[bar%4 if bar<10 else (3 if bar==10 else 0)]
    for i,n in enumerate(notes):
        t=time(beat*4.38)
        env=np.minimum(1,t*9)*np.minimum(1,(t[-1]-t)*2.6)*np.exp(-t*.81)
        signal=env*.042*(np.sin(hz(n)*2*pi*t)+.52*np.sin(hz(n+.065)*2*pi*t))
        put(a,signal,i*.43-.65)
    for j in range(4):
        at=a+j*beat
        if at<25.5 and not (bar==10 and j<2):
            kick(at)
            if j%2:
                t=time(.15)
                put(at,.047*rng.normal(size=len(t))*np.exp(-29*t)*(1-.61*np.cos(t*440)))
                note(at,55,.04,.14,0,21)
            tick(at+beat*.5,.012,(-1)**j*.42)
            if 2<=bar<10 and j%2:tick(at+beat*.75,.005,.24,.05)
    melody=[2,1,0,2,3] if bar%2==0 else [3,1,2,1,0]
    for j,n in enumerate(melody):
        if bar in (3,7,10) and j in (1,3) or bar==11 and j>2:continue
        p=notes[n]+12
        at=a+[0,.75,1.5,2.5,3.25][j]*beat
        note(at,p,.08,1,(-1)**j*.29,5.3)
        note(at+beat*.5,p,.017,.73,(-1)**(j+1)*.62,5.6)
    for j in ([0] if bar in (10,11) else [0,1.5,2.75]):
        note(a+j*beat,root,.178,.77,0,3.8)
for at in [2.6,3.2,3.5,3.8,4.2,13.6]:
    tick(at,.036,0,.037)
    tone(at,81,.074,.085,0,37)
t=time(26.2)
mix*=(np.minimum(1,t*50)*np.minimum(1,(26.2-t)*1.25))[:,None]
mix=np.tanh(mix*1.62)
mix*=.88/np.max(np.abs(mix))
Path('frames').mkdir(exist_ok=True)
with wave.open('frames/track.wav','wb') as w:
    w.setparams((2,2,sr,0,'NONE',''))
    w.writeframes((mix*32767).astype('<i2').tobytes())
