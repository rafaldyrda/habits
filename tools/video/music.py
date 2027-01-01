# Original, calm backing track for the tutorial (made from scratch). 100 BPM, C - Am - F - G.
import numpy as np, wave, json
sr=44100; import sys; L=json.load(open(sys.argv[1] if len(sys.argv)>1 else 'tl.json'))['total']; OUT=sys.argv[2] if len(sys.argv)>2 else 'music.wav'; N=int(sr*L); out=np.zeros((N,2))
def add(sig,t,gain=1.0,pan=0.0):
    i=int(t*sr); n=min(len(sig),N-i)
    if n<=0: return
    out[i:i+n,0]+=sig[:n]*gain*(1-max(0,pan)); out[i:i+n,1]+=sig[:n]*gain*(1+min(0,pan))
f=lambda m:440*2**((m-69)/12)
T=lambda d:np.arange(int(d*sr))/sr
def pluck(m,dur=0.7):
    t=T(dur); w=f(m); return (np.sin(2*np.pi*w*t)+0.3*np.sin(4*np.pi*w*t)*np.exp(-t*8))*np.minimum(t/0.005,1)*np.exp(-t/0.22)
def pad(ms,dur):
    t=T(dur); s=np.zeros(len(t))
    for m in ms:
        for det in(-0.05,0.06): s+=np.sin(2*np.pi*f(m+det)*t)+0.2*np.sin(4*np.pi*f(m+det)*t)
    return s/len(ms)*np.minimum(t/0.5,1)*np.minimum((dur-t)/0.6,1)
def bass(m,dur):
    t=T(dur); return np.sin(2*np.pi*f(m)*t)*np.minimum(t/0.01,1)*np.exp(-t/0.6)
def kick():
    t=T(0.3); return np.sin(2*np.pi*(50*t+(90/30)*(1-np.exp(-t*30))))*np.exp(-t*12)
def shaker():
    t=T(0.05); x=np.random.RandomState(1).randn(len(t)); return np.diff(np.diff(x,prepend=0),prepend=0)*np.exp(-t*80)
beat=0.6; bar=beat*4
chords=[([60,64,67],36),([57,60,64],33),([53,57,60],41),([55,59,62],43)]
nb=int(L/bar)+1
for b in range(nb):
    t0=b*bar; ms,root=chords[b%4]; phrase=(b//8)%3   # the arrangement changes every 8 bars so it doesn't feel looped
    add(pad(ms+[ms[0]+12],bar+0.3),t0,0.11)
    add(bass(root,bar*0.9),t0,0.30)
    if phrase!=0 or b>=8:
        add(bass(root,0.5),t0+beat*2.5,0.18)
    if b>=2 and phrase!=2:
        for k in(0,2): add(kick(),t0+k*beat,0.42)
        for k in range(8): add(shaker(),t0+k*beat/2+beat/4,0.035,0.3)
    pat=[[0,2,1,2],[0,1,2,1,0,2,1,2],[2,1,0,1]][phrase]; step=bar/len(pat)
    for i,p in enumerate(pat):
        add(pluck(ms[p]+12+(12 if (i+b)%4==3 else 0)),t0+i*step,0.17,0.45 if i%2 else -0.45)
d=int(0.45*sr); wet=np.zeros_like(out); wet[d:]=out[:-d][:,::-1]*0.25; out+=wet
fade=np.ones(N); a=int(1.0*sr); k=int(3.0*sr); fade[:a]=np.linspace(0,1,a); fade[-k:]=np.linspace(1,0,k)**1.4; out*=fade[:,None]
out=np.tanh(out*1.1); out=out/np.abs(out).max()*0.5     # quiet: it sits under a voice later
w=wave.open(OUT,'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((out*32767).astype('<i2').tobytes()); w.close()
print('music',round(L,1),'s, rms dB',round(float(20*np.log10(np.sqrt((out**2).mean()))),1))
