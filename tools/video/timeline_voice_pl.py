import json,subprocess
from timeline_pl import S,R,INTRO,OUTRO,STRINGS
def dur(f): return float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout)
V='voice_pl/'
CL=['01 - wstep.mp3','02 - na start.mp3','03 - cele.mp3','04 - dzis.mp3','05 - kalendarz.mp3','06 - grupa.mp3','07 - profil.mp3','08 - zakonczenie.mp3']
# screen changes, placed on the pauses between the matching sentences of each clip
B={0:[6.5],1:[16.7],2:[8.2,11.3,14.7,16.0,20.5,24.2,28.4,29.8],3:[8.7],4:[5.4,12.3,14.6,20.4,24.4],5:[6.3]}
LEAD=0.35; GAP=0.75
tl=[]; audio=[]; t=0.0
d=dur(V+CL[0]); tl.append(dict(kind='intro',t=0.0,dur=round(LEAD+d+0.6,2),narration=INTRO)); audio.append((CL[0],LEAD)); t=tl[0]['dur']
for si,(label,narr,steps) in enumerate(S):
    d=dur(V+CL[si+1]); audio.append((CL[si+1],round(t+LEAD,2)))
    edges=[0.0]+[LEAD+x-0.12 for x in B[si]]+[LEAD+d+GAP]; assert len(edges)==len(steps)+1
    for k,(img,cap,sub,w,tap) in enumerate(steps):
        tl.append(dict(kind='step',t=round(t+edges[k],2),dur=round(edges[k+1]-edges[k],2),section=si,label=label,img=img,cap=cap,sub=sub,tap=R.get(tap) if tap else None,narration=narr if k==0 else None))
    t+=edges[-1]
d=dur(V+CL[-1]); off=LEAD+0.3; audio.append((CL[-1],round(t+off,2)))
tl.append(dict(kind='outro',t=round(t,2),dur=round(d+off+2.4,2),narration=OUTRO,cues=[round(off+x-0.15,2) for x in (1.8,5.3,7.7,9.9,11.9)])); t+=tl[-1]['dur']
json.dump(dict(total=round(t,2),sections=[s[0] for s in S],items=tl,audio=audio,strings=STRINGS),open('tl_pl.json','w'),indent=1,ensure_ascii=False)
print('total',round(t,1)); print([(x.get('img',x['kind']),x['dur']) for x in tl if x['dur']<1.5])
