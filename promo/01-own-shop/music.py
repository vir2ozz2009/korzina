"""Original score and sync for Korzina 01."""
import numpy as np
import wave
from pathlib import Path

sr=48000
mix=np.zeros((20*sr,2))
rng=np.random.default_rng(2012)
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
def sweep(at,d,v):
    t=time(d)
    s=np.convolve(rng.normal(0,1,len(t)),np.hanning(40)/20,'same')
    put(at,s*np.sin(pi*t/d)**3*v,-.3)
    put(at+.016,s*np.sin(pi*t/d)**3*v,.3)
# Nine bars at 108 BPM. Sync the chord change with the macro shot.
chords=[(38,[57,60,64,65]),(34,[53,57,60,62]),(41,[57,60,64,67]),(36,[55,60,62,64])]
beat=60/108
for bar in range(9):
    root,notes=chords[bar%4 if bar<8 else 2]
    a=bar*4*beat
    for i,n in enumerate(notes):
        t=time(2.37)
        env=np.minimum(1,t*9)*np.minimum(1,(2.37-t)*2.8)*np.exp(-t*.85)
        put(a,env*.036*(np.sin(hz(n)*2*pi*t)+.65*np.sin(hz(n+.07)*2*pi*t)),i*.43-.65)
    for j in range(4):
        at=a+j*beat
        if at<1.9 or at>18.95:continue
        kick(at)
        if j%2:
            t=time(.15)
            put(at,.075*rng.normal(size=len(t))*np.exp(-26*t)*(1-.6*np.cos(t*440)))
            tone(at,55,.06,.14,0,21)
        tick(at+beat/2,.021,(-1)**j*.42)
        if j==3:tick(at+beat*.75,.011,.4)
    for j,n in enumerate([0,1,3,2,1]):
        p=notes[n]+12
        if bar%2:p=notes[3-n]+12
        if bar==8 and j>2:break
        tone(a+[0,.75,1.5,2.5,3.25][j]*beat,p,.082,1,(-1)**j*.3,5)
        tone(a+[0,.75,1.5,2.5,3.25][j]*beat+.25,p,.019,.7,(-1)**(j+1)*.6)
    if bar:
        for j in [0,1.5,2.75]:
            tone(a+j*beat,root,.19,.6,0,3.9)
for i in range(18):
    at=.22+i*.073
    tick(at,.035,.15,.03)
    tone(at,78+i%4,.035,.05,0,65)
for at in [1.83,6.16,9.92]:
    tick(at,.085,0,.04)
    tone(at,81,.14,.12,0,29)
    tone(at+.036,74,.105,.13,0,24)
for at in [3.73,11.47,16.54]:
    tone(at,84,.092,1.3,-.2,4)
    tone(at+.12,88,.067,1.4,.2,4)
for a,d in [(1.69,.64),(3.02,.69),(4.72,.49),(6.15,.57),(9.86,.84),(15.72,.87)]:
    sweep(a,d,.17)
t=time(20)
mix*=np.minimum(1,(20-t)*1.45)[:,None]
mix=np.tanh(mix*1.62)
mix*=.89/np.max(np.abs(mix))
Path('frames').mkdir(exist_ok=True)
with wave.open('frames/track.wav','wb') as w:
    w.setparams((2,2,sr,0,'NONE',''))
    w.writeframes((mix*32767).astype('<i2').tobytes())
