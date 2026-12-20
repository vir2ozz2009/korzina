"""Original score and sync for Korzina 03."""
import numpy as np
import wave
from pathlib import Path

sr=48000
mix=np.zeros((round(44.0*sr),2))
rng=np.random.default_rng(2026121903)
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

# Downbeat with the return of the brand mark at 41.0 s.
beat=60/110
def note(at,*args):
    if 0<=at<44.0:tone(at,*args)
chords=[(36,[55,59,62,64]),(40,[55,59,62,67]),(33,[55,60,64,69]),(41,[57,60,64,67])]
for bar in range(-19,2):
    a=41.0+bar*beat*4
    root,notes=chords[bar%4 if bar<1 else 0]
    for i,n in enumerate(notes):
        t=time(beat*4.3)
        env=np.minimum(1,t*11)*np.minimum(1,(t[-1]-t)*3.1)*np.exp(-t*.85)
        sample=env*.039*(np.sin(hz(n)*2*pi*t)+.54*np.sin(hz(n+.06)*2*pi*t))
        put(max(a,0),sample[max(0,round(-a*sr)):],i*.43-.65)
    for j in range(4):
        at=a+j*beat
        if 0<=at<43.6:
            kick(at)
            if j%2:
                t=time(.15)
                put(at,.053*rng.normal(size=len(t))*np.exp(-26*t)*(1-.6*np.cos(t*440)))
                tone(at,55,.046,.14,0,21)
            tick(at+beat*.5,.013,(-1)**j*.42)
    for j,n in enumerate([1,3,2,0,2]):
        p=notes[n if bar%2==0 else 3-n]+12
        at=a+[0,.5,1.75,2.25,3.5][j]*beat
        note(at,p,.069,1,(-1)**j*.3,5)
        note(at+.24,p,.019,.65,(-1)**(j+1)*.6)
    for j in [0,1.5,2.75]:
        note(a+j*beat,root,.175,.6,0,3.9)
for action in [5.6, 7.6, 10.6, 11.4, 15.4, 18.7, 22.6, 23, 23.4, 23.8, 24.2, 24.8, 25.6, 27, 27.5, 28, 28.5, 29.3, 30.1, 31.6, 32.2, 32.8, 35.6, 36.4, 37.2]:
    at=action
    tick(at,.039,0,.037)
    tone(at,81,.08,.085,0,37)
t=time(44.0)
mix*=(np.minimum(1,t*50)*np.minimum(1,(44.0-t)*1.45))[:,None]
mix=np.tanh(mix*1.62)
mix*=.89/np.max(np.abs(mix))
Path('frames').mkdir(exist_ok=True)
with wave.open('frames/track.wav','wb') as w:
    w.setparams((2,2,sr,0,'NONE',''))
    w.writeframes((mix*32767).astype('<i2').tobytes())
