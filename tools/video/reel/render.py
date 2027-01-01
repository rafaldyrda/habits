import sys,subprocess,os,time
from playwright.sync_api import sync_playwright
name,a,b=sys.argv[1],float(sys.argv[2]),float(sys.argv[3])
n=round((b-a)*30)
tmp=f'{name}.tmp.mp4'
ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-c:v','libx264','-crf','18','-preset','veryfast','-pix_fmt','yuv420p','-r','30',tmp],stdin=subprocess.PIPE)
t0=time.time()
with sync_playwright() as p:
    br=p.chromium.launch(channel='chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=br.new_page(viewport={'width':1080,'height':1920})
    pg.goto('http://localhost:8765/reel.html'); pg.wait_for_function('window.ready===true',timeout=20000); pg.wait_for_timeout(400)
    for i in range(n):
        pg.evaluate(f'setT({a+(i+0.5)/30})'); ff.stdin.write(pg.screenshot(type='jpeg',quality=92))
    br.close()
ff.stdin.close()
if ff.wait()==0: os.replace(tmp,f'{name}.mp4'); print(name,n,'frames',round(time.time()-t0),'s')
else: print(name,'FAILED')
