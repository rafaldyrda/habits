# Original "we won" track, made from scratch. 120 BPM so every cut lands on a beat.
import numpy as np, wave
from scipy.signal import butter, lfilter
sr=44100; L=22.0; N=int(sr*L); rs=np.random.RandomState(5)
bus={k:np.zeros((N,2)) for k in('drums','music','fx')}
def add(b,sig,t,gain=1.0,pan=0.0):
    i=int(t*sr); n=min(len(sig),N-i)
    if n<=0 or i<0: return
    bus[b][i:i+n,0]+=sig[:n]*gain*(1-max(0,pan)); bus[b][i:i+n,1]+=sig[:n]*gain*(1+min(0,pan))
f=lambda m:440*2**((m-69)/12)
T=lambda d:np.arange(int(d*sr))/sr
def lp(x,fc,o=2): b,a=butter(o,fc/(sr/2)); return lfilter(b,a,x)
def hp(x,fc,o=2): b,a=butter(o,fc/(sr/2),'high'); return lfilter(b,a,x)
def saw(freq,t,vib=0.0):
    ph=2*np.pi*freq*t+vib*np.sin(2*np.pi*5.5*t); s=np.zeros(len(t))
    for k in range(1,int(min(28,9000/freq))+1): s+=np.sin(k*ph)/k
    return s
def brass(ms,dur,bright=1.0):
    t=T(dur); s=np.zeros(len(t))
    for m in ms:
        for det in(-0.09,0.0,0.1): s+=saw(f(m+det),t,0.25)
    s/=len(ms)*1.6
    e=np.minimum(t/0.025,1)*np.minimum((dur-t)/0.06,1)*(0.75+0.25*np.exp(-t*5))
    return (lp(s,900)*(1-0.7*bright*np.exp(-t*3)-0.3*bright)+lp(s,3800)*(0.7*bright*np.exp(-t*3)+0.3*bright))*e
def pluck(m,dur=0.3):
    t=T(dur); return lp(saw(f(m),t),3000)*np.minimum(t/0.003,1)*np.exp(-t/0.09)
def bell(m,dur=0.9):
    t=T(dur); w=f(m); return (np.sin(2*np.pi*w*t)+0.4*np.sin(2*np.pi*w*2.76*t)*np.exp(-t*6))*np.minimum(t/0.002,1)*np.exp(-t/0.3)
def bassn(m,dur):
    t=T(dur); return (np.sin(2*np.pi*f(m)*t)+0.5*lp(saw(f(m),t),500))*np.minimum(t/0.006,1)*np.minimum((dur-t)/0.02,1)*(0.6+0.4*np.exp(-t*8))
def kick():
    t=T(0.36); ph=2*np.pi*(46*t+(150/32)*(1-np.exp(-t*32))); return np.tanh((np.sin(ph)*np.exp(-t*9)+0.5*hp(rs.randn(len(t)),3000)*np.exp(-t*220))*1.8)
def clap():
    t=T(0.28); x=hp(lp(rs.randn(len(t)),5000),900); e=np.zeros(len(t))
    for d in(0,0.011,0.023): e+=np.where(t>=d,np.exp(-(t-d)*(38 if d==0.023 else 160)),0)
    return x*e
def snare(v=1.0):
    t=T(0.18); return (hp(rs.randn(len(t)),1500)*np.exp(-t*28)+0.6*np.sin(2*np.pi*190*t)*np.exp(-t*40))*v
def hat(op=False):
    t=T(0.22 if op else 0.05); return hp(rs.randn(len(t)),7000,4)*np.exp(-t*(16 if op else 90))
def tom(m):
    t=T(0.5); w=f(m); return np.sin(2*np.pi*(w*t+(w*0.5/14)*(1-np.exp(-t*14))))*np.exp(-t*7)
def crash():
    t=T(2.6); return hp(rs.randn(len(t)),4500,2)*np.exp(-t*1.7)
chords=[([60,64,67],36),([59,62,67],43),([57,60,64],45),([57,60,65],41)]
kicks=[]
# ---- intro (0-4 s): stomp, clap and a rising note
for bar in range(2):
    t0=bar*2.0; ms,root=chords[bar]
    for b in(0,0.5,1.0,1.5): add('drums',kick(),t0+b,0.8); kicks.append(t0+b)
    for b in(0.5,1.5): add('drums',clap(),t0+b,0.5)
    for i in range(8): add('music',bassn(root,0.22),t0+i*0.25,0.34)
    add('music',brass([m for m in ms],0.22,0.6),t0,0.3); add('music',brass([m for m in ms],0.22,0.6),t0+0.75,0.26)
for i,b in enumerate((3.0,3.25,3.5,3.625,3.75,3.875)): add('drums',snare(0.5+0.08*i),b,0.5)
# ---- groove (4-16 s)
stab=[0,0.75,1.5]
for bar in range(2,8):
    t0=bar*2.0; ms,root=chords[bar%4]
    for b in(0,0.5,1.0,1.5): add('drums',kick(),t0+b,0.9); kicks.append(t0+b)
    for b in(0.5,1.5): add('drums',clap(),t0+b,0.55); add('drums',snare(0.8),t0+b,0.35)
    for i in range(16): add('drums',hat(),t0+i*0.125,0.10 if i%2 else 0.16,0.25)
    for b in(0.25,0.75,1.25,1.75): add('drums',hat(True),t0+b,0.13,-0.25)
    for i in range(8): add('music',bassn(root+(12 if i%2 else 0),0.23),t0+i*0.25,0.36)
    for b in stab: add('music',brass([m+12 for m in ms]+[ms[0]],0.2 if b else 0.34,0.9),t0+b,0.32)
    arp=[ms[0],ms[1],ms[2],ms[0]+12,ms[2],ms[1]]
    for i in range(16): add('music',pluck(arp[i%6]+24),t0+i*0.125,0.10,0.6 if i%2 else -0.6)
# build into the win (14-16 s): snare roll speeds up, riser, toms
t=14.0; step=0.25
while t<16.0-1e-6:
    add('drums',snare(0.5+0.5*(t-14)/2),t,0.55); step=0.25 if t<15 else(0.125 if t<15.5 else 0.0625); t+=step
n=int(2.0*sr); r=hp(rs.randn(n),2000)*(np.arange(n)/n)**2; add('fx',r,14.0,0.16)
tt=T(2.0); add('fx',np.sin(2*np.pi*(300*tt+350*tt**2))*(tt/2)**2,14.0,0.10)
for i,(b,m) in enumerate(((15.5,55),(15.625,52),(15.75,48),(15.875,43))): add('drums',tom(m),b,0.6)
# ---- the win (16-22 s): fanfare, crash, crowd
add('drums',crash(),16.0,0.32); add('drums',crash(),20.0,0.26)
win=[([60,64,67,72],36),([60,65,69,72],41),([62,67,71,74],43)]   # C, then F and G, back to C for the last hit
for bar,(t0,(ms,root)) in enumerate(((16.0,win[0]),(18.0,win[1]),(19.0,win[2]))):
    dur=2.0 if bar==0 else 1.0
    for i in range(int(dur*4)): add('music',bassn(root+(12 if i%2 else 0),0.23),t0+i*0.25,0.38)
for bt in np.arange(16.0,20.0,0.5): add('drums',kick(),bt,0.95); kicks.append(bt)
for bt in np.arange(16.5,20.0,1.0): add('drums',clap(),bt,0.6); add('drums',snare(),bt,0.4)
for i in range(32): add('drums',hat(i%2==1 and i%4==1),16.0+i*0.125,0.13,0.25)
# fanfare tune: so-do-mi-SO, held, then an answer and the final chord
for t0,ms,d in((16.0,[67,55],0.2),(16.25,[72,60],0.2),(16.5,[76,64],0.2),(16.75,[79,67,72,76],1.15),
               (18.0,[77,65,69,72],0.42),(18.5,[77,69,72],0.2),(18.75,[77,69,72],0.2),(19.0,[79,67,71,74],0.42),(19.5,[83,71,74,79],0.42),
               (20.0,[84,72,76,79,60],1.9)):
    add('music',brass(ms,d,1.0),t0,0.5 if len(ms)>2 else 0.42)
add('drums',kick(),20.0,1.0); kicks.append(20.0); add('drums',clap(),20.0,0.6); add('music',bassn(36,1.8),20.0,0.45)
for bt in(20.0,20.25,20.5): add('drums',tom(48),bt+0.75,0.0)
# crowd: shaped noise that swells at the win
n=int(6.0*sr); c=lp(hp(rs.randn(n),500),3200); mod=lp(rs.randn(n),6)*18; mod=0.75+0.25*mod/np.abs(mod).max()
ct=np.arange(n)/sr; c=c*mod*np.minimum(ct/0.25,1)*np.exp(-ct/3.2); add('fx',c,16.0,0.16,0.2); add('fx',np.roll(c,9000),16.0,0.16,-0.2)
# taps and ticks in time with the picture
for tk in(5.45,6.15,6.85): add('fx',bell(84,0.3),tk,0.22)
for tk,m in((9.5,88),(10.2,91),(10.9,96),(13.0,88),(13.5,91),(14.2,96)): add('fx',bell(m),tk,0.3,0.3)
# pump the music under every kick, mix, limit, fade
duck=np.ones(N)
for k in kicks:
    i=int(k*sr); n=min(int(0.22*sr),N-i); duck[i:i+n]=np.minimum(duck[i:i+n],0.35+0.65*(np.arange(n)/int(0.22*sr))**1.5)
out=bus['drums']*0.9+bus['music']*duck[:,None]*1.0+bus['fx']
d=int(0.375*sr); wet=np.zeros_like(bus['music']); wet[d:]=(bus['music']+bus['fx'])[:-d][:,::-1]*0.16; out+=wet
print("peak before limit",round(float(np.abs(out).max()),2),"p99",round(float(np.percentile(np.abs(out),99)),2)); out=np.tanh(out*0.9)/np.tanh(0.9)
fade=np.ones(N); k=int(0.5*sr); fade[-k:]=np.linspace(1,0,k)**1.5; out*=fade[:,None]
out=out/np.abs(out).max()*0.9
w=wave.open('music.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((out*32767).astype('<i2').tobytes()); w.close()
seg=lambda a,b:round(float(20*np.log10(np.sqrt((out[int(a*sr):int(b*sr)]**2).mean()))),1)
print('rms dB  intro',seg(0,4),'groove',seg(4,14),'build',seg(14,16),'win',seg(16,20),'end',seg(20,22))
