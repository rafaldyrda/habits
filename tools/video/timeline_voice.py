import json,subprocess,re
src=open('timeline.py').read().split("WPS=")[0]; exec(src)
def probe(f):
    d=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout)
    out=subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af','silencedetect=noise=-38dB:d=0.2','-f','null','-'],capture_output=True,text=True).stderr
    st=[float(x) for x in re.findall(r'silence_start: ([0-9.]+)',out)]; en=[float(x) for x in re.findall(r'silence_end: ([0-9.]+)',out)]
    return d,list(zip(st,en))
V='voice/'
clips=[('01 - intro.mp3',None),('02 - goals.mp3',1),('03 - today page.mp3',2),('04 - calendar.mp3',3),('04 - groups.mp3',4),('05 - profile.mp3',5),('06 - closing.mp3',None)]
# words spoken while each screen is up, in order
WORDS={0:[16,13],1:[48,9],2:[25,9,7,3,10,9,13,3,7],3:[25,17],4:[16,20,6,14,11,13],5:[16,13]}
LEAD=0.35; GAP=0.75
# screen changes placed on the pauses between the matching sentences
FIXED={2:[7.4,10.3,13.2,14.5,18.2,21.7,25.0,26.4],4:[5.2,11.4,13.6,18.7,22.4]}
def bounds(d,sil,words,a=0.0,b=None):
    b=d if b is None else b
    inner=[(s,e) for s,e in sil if s>a+0.2 and e<b-0.2]
    tot=sum(words); acc=0; out=[]
    for w in words[:-1]:
        acc+=w; tgt=a+(b-a)*acc/tot
        best=min(inner,key=lambda se:abs((se[0]+se[1])/2-tgt),default=None)
        t=(best[0]+best[1])/2 if best and abs((best[0]+best[1])/2-tgt)<1.3 else tgt
        if out and t-out[-1]<1.45: t=out[-1]+1.45
        out.append(t)
    return out
tl=[]; audio=[]; t=0.0
d0,sil0=probe(V+clips[0][0])
split=min(sil0,key=lambda se:abs((se[0]+se[1])/2-d0*27/56)); cut=(split[0]+split[1])/2
# intro card, then section 1, both spoken by the first clip
intro_d=LEAD+cut+0.1; tl.append(dict(kind='intro',t=0.0,dur=round(intro_d,2),narration=INTRO)); audio.append((clips[0][0],LEAD))
t=intro_d
def add_section(si,start,clip_start,d,sil,a=0.0):
    global t
    label,narr,steps=S[si]; bs=[x-a for x in (FIXED.get(si) or bounds(d,sil,WORDS[si],a,d))]
    edges=[0.0]+[clip_start-start+x-0.12 for x in bs]+[clip_start-start+(d-a)+GAP]
    for k,(img,cap,sub,w,tap) in enumerate(steps):
        tl.append(dict(kind='step',t=round(start+edges[k],2),dur=round(edges[k+1]-edges[k],2),section=si,label=label,img=img,cap=cap,sub=sub,tap=R.get(tap) if tap else None,narration=narr if k==0 else None))
    t=start+edges[-1]
add_section(0,t,LEAD+cut-0.1+0.1,d0,sil0,a=cut)   # the first clip keeps playing across the cut
for name,si in clips[1:-1]:
    d,sil=probe(V+name); audio.append((name,round(t+LEAD,2))); add_section(si,t,t+LEAD,d,sil)
d,sil=probe(V+clips[-1][0]); audio.append((clips[-1][0],round(t+LEAD+0.3,2)))
tl.append(dict(kind='outro',t=round(t,2),dur=round(max(d+LEAD+0.3+2.2,11.5),2),narration=OUTRO)); t+=tl[-1]['dur']
json.dump(dict(total=round(t,2),sections=[s[0] for s in S],items=tl,audio=audio),open('tl.json','w'),indent=1)
print('total',round(t,1))
for x in tl: print(x['t'],x['dur'],x.get('img',x['kind']))
print(audio)
