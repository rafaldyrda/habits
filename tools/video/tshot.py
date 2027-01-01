import sys
from playwright.sync_api import sync_playwright
from PIL import Image
fmt=sys.argv[1]; ts=[float(x) for x in sys.argv[2:]]
W,H=(1080,1920) if fmt=='v' else (1920,1080)
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',args=['--no-sandbox']); pg=b.new_page(viewport={'width':W,'height':H}); pg.on('pageerror',lambda e:print('ERR',e))
    pg.goto(f'http://localhost:8767/stage.html?fmt={fmt}&tl=tl_pl.json&shots=shots_pl')
    for _ in range(100):
        if pg.evaluate('window.ready===true'): break
        pg.wait_for_timeout(100)
    ims=[]
    for t in ts:
        pg.evaluate(f'setT({t})'); pg.screenshot(path='/tmp/f.jpg',type='jpeg',quality=85); ims.append(Image.open('/tmp/f.jpg').resize((W*2//5 if fmt=='v' else W//3,H*2//5 if fmt=='v' else H//3)).copy())
    b.close()
w,h=ims[0].size; cols=5 if fmt=='v' else 3; rows=(len(ims)+cols-1)//cols
o=Image.new('RGB',((w+6)*cols,(h+6)*rows),'#888')
for i,im in enumerate(ims): o.paste(im,((i%cols)*(w+6),(i//cols)*(h+6)))
o.save(f'/tmp/stage_{fmt}.jpg',quality=85)
