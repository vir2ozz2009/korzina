"""Original score and sync for Korzina 01."""
import numpy as np
import wave
from pathlib import Path

sr=48000
mix=np.zeros((round(21.7*sr),2))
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

# Bar one of the confirmation phrase lands on the cut, 12.8 seconds.
beat=60/110
def note(at,*args):
    if 0<=at<21.7:tone(at,*args)
chords=[(38,[57,60,64,65]),(34,[53,57,60,62]),(41,[57,60,64,67]),(36,[55,60,62,64])]
for bar in range(-6,5):
    a=12.8+bar*beat*4
    root,notes=chords[(bar+2)%4 if bar<4 else 2]
    for i,n in enumerate(notes):
        t=time(beat*4.3)
        env=np.minimum(1,t*11)*np.minimum(1,(t[-1]-t)*3.1)*np.exp(-t*.85)
        sample=env*.039*(np.sin(hz(n)*2*pi*t)+.54*np.sin(hz(n+.06)*2*pi*t))
        put(max(a,0),sample[max(0,round(-a*sr)):],i*.43-.65)
    for j in range(4):
        at=a+j*beat
        if 0<=at<21.2:
            kick(at)
            if j%2:
                t=time(.15)
                put(at,.053*rng.normal(size=len(t))*np.exp(-26*t)*(1-.6*np.cos(t*440)))
                tone(at,55,.046,.14,0,21)
            tick(at+beat*.5,.013,(-1)**j*.42)
    for j,n in enumerate([0,1,3,2,1]):
        p=notes[n if bar%2==0 else 3-n]+12
        at=a+[0,.75,1.5,2.5,3.25][j]*beat
        note(at,p,.079,1,(-1)**j*.3,5)
        note(at+.24,p,.019,.65,(-1)**(j+1)*.6)
    for j in [0,1.5,2.75]:
        note(a+j*beat,root,.175,.6,0,3.9)
for action in [3.2,6.6,9.2,9.8,10.4,11.2,14.2]:
    at=1.2+action
    tick(at,.039,0,.037)
    tone(at,81,.08,.085,0,37)
for action in [.3,.8,1.3,1.8,2.3,12.3]:
    at=1.2+action
    tone(at,86,.068,.37,-.15,11)
    tone(at+.064,93,.048,.41,.15,10)
t=time(21.7)
mix*=(np.minimum(1,t*50)*np.minimum(1,(21.7-t)*1.45))[:,None]
mix=np.tanh(mix*1.62)
mix*=.89/np.max(np.abs(mix))
Path('frames').mkdir(exist_ok=True)
with wave.open('frames/track.wav','wb') as w:
    w.setparams((2,2,sr,0,'NONE',''))
    w.writeframes((mix*32767).astype('<i2').tobytes())
