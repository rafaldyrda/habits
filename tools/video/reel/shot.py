import sys
from playwright.sync_api import sync_playwright
from PIL import Image
ts=[float(x) for x in sys.argv[1:]]
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':1080,'height':1920})
    pg.on('console',lambda m:print('LOG',m.text)); pg.on('pageerror',lambda e:print('ERR',e))
    pg.goto('http://localhost:8765/reel.html'); pg.wait_for_function('window.ready===true',timeout=20000)
    ims=[]
    for t in ts:
        pg.evaluate(f'setT({t})'); pg.screenshot(path='/tmp/f.jpg',type='jpeg',quality=85); ims.append(Image.open('/tmp/f.jpg').resize((432,768)).copy())
    b.close()
o=Image.new('RGB',(442*len(ims),768),'#888')
for i,im in enumerate(ims): o.paste(im,(i*442,0))
o.save('/tmp/test.jpg',quality=85)
