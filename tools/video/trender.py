import sys,subprocess,os,time,json
from playwright.sync_api import sync_playwright
fmt=sys.argv[1]; W,H=(1080,1920) if fmt=='v' else (1920,1080)
TLN=sys.argv[2] if len(sys.argv)>2 else 'tl.json'; SHOTS=sys.argv[3] if len(sys.argv)>3 else 'shots'; TAG=sys.argv[4] if len(sys.argv)>4 else 'tut'
total=json.load(open(TLN))['total']; n=round(total*30)
tmp=f'{TAG}_{fmt}.tmp.mp4'
ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-c:v','libx264','-crf','19','-preset','veryfast','-pix_fmt','yuv420p','-r','30','-g','60',tmp],stdin=subprocess.PIPE)
t0=time.time(); shots=0
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',args=['--no-sandbox']); pg=b.new_page(viewport={'width':W,'height':H})
    pg.goto(f'http://localhost:8767/stage.html?fmt={fmt}&tl={TLN}&shots={SHOTS}')
    for _ in range(200):
        if pg.evaluate('window.ready===true'): break
        pg.wait_for_timeout(100)
    last=None; data=None
    for i in range(n):
        sig=pg.evaluate(f'setT({(i+0.5)/30})')
        if sig!=last or data is None: data=pg.screenshot(type='jpeg',quality=92); shots+=1; last=sig
        ff.stdin.write(data)
        if i%600==0: print(fmt,i,n,shots,round(time.time()-t0),flush=True)
    b.close()
ff.stdin.close()
if ff.wait()==0: os.replace(tmp,f'{TAG}_{fmt}.mp4'); print(fmt,'done',n,'frames',shots,'drawn',round(time.time()-t0),'s',flush=True)
else: print(fmt,'FAILED',flush=True)
