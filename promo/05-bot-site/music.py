"""Original score and sync for Korzina 05."""
import numpy as np
import wave
from pathlib import Path

sr=48000
mix=np.zeros((round(23.2*sr),2))
rng=np.random.default_rng(5191226)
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

# A restrained pickup under the three notifications, then a four-bar answer.
beat=60/110
end=19.2
changes=[(38,[57,61,64,66]), (33,[56,59,61,64]), (35,[57,61,62,66]), (31,[55,59,62,69])]
for bar,index in enumerate([0,3,0,1,2,3,0,1,3,0,0]):
    a=end+(bar-9)*4*beat
    root,chord=changes[index]
    # Stereo electric keys.
    for i,n in enumerate(chord):
        t=time(4.34*beat)
        phase=2*pi*hz(n)*t
        env=np.minimum(1,14*t)*np.exp(-t*.83)*np.minimum(1,(t[-1]-t)*3.7)
        sound=.046*env*(np.sin(phase)+.47*np.sin(phase*1.004)+.06*np.sin(2*phase))
        put(max(a,0),sound[max(0,round(-a*sr)):],i*.44-.66)
    for j in range(4):
        at=a+j*beat
        if at<0 or at>22.23:continue
        if bar>1 or not j%2:kick(at)
        if j%2 and bar>1:
            t=time(.14)
            put(at,.045*rng.normal(size=len(t))*np.exp(-27*t)*(1-.55*np.cos(t*505)),.05)
            tone(at,53,.041,.126,0,18)
        tick(at+beat*.5,.011 if bar>1 else .006,(-1)**j*.39)
        if j in (1,3) and bar in (3,4,6,7):tick(at+beat*.75,.005,.28,.045)
    for j in ([0] if bar in (0,1,10) else [0,1.5,2.75]):
        at=a+j*beat
        if at>=0:tone(at,root,.17,.72,0,3.3)
    # Short plucked phrases. Leave the last chord ringing.
    phrase=([2,3,1,2,0],[3,2,0,1,2],[0,1,3,2,0],[1,2,3,1,2])[index]
    for j,n in enumerate(phrase):
        if bar<2 and j in (1,2,4) or bar in (4,8) and j==3 or bar==10 and j>1:continue
        at=a+[0,.75,1.5,2.5,3.25][j]*beat
        if at<0:continue
        pitch=chord[n]+12 if bar>1 else chord[n]
        if bar==10:pitch=[78,74][j]
        tone(at,pitch,.078,.94,(-1)**j*.26,4.75)
        tone(at+beat*.5,pitch,.016,.85,(-1)**(j+1)*.6,5.5)
# Three quiet pings and one touch. Times include the 1.2 second opening.
for at in [1.5,2.3,3.1]:
    tone(at,86,.077,.39,-.1,10.6)
    tone(at+.066,93,.053,.4,.11,9.8)
tick(4.6,.03,0,.036)
tone(4.6,81,.077,.08,0,37)
t=time(23.2)
mix*=(np.minimum(1,t*40)*np.minimum(1,(23.2-t)*1.32))[:,None]
mix=np.tanh(mix*1.65)
mix*=.88/np.max(np.abs(mix))
Path('frames').mkdir(exist_ok=True)
with wave.open('frames/track.wav','wb') as w:
    w.setparams((2,2,sr,0,'NONE',''))
    w.writeframes((mix*32767).astype('<i2').tobytes())
