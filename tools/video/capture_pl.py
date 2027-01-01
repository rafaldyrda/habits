import json, sys, datetime
from playwright.sync_api import sync_playwright
from fixtures_pl import build, NOW, ago
BASE='http://localhost:8766/'
STUB=open('stub.js').read()
CLOCK="(()=>{const R=Date,f=new R(%d).getTime();window.Date=class extends R{constructor(...a){if(a.length)super(...a);else super(f)}static now(){return f}}})();" % int(NOW.replace(tzinfo=datetime.timezone.utc).timestamp()*1000)
UA='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
rects={}
def ready(pg):
    for _ in range(60):
        if pg.evaluate('typeof window.__auth')=='function': return
        pg.wait_for_timeout(100)
    raise Exception('app did not start')
def session(p, fx, rpc, ls=None, signed=True, url=BASE):
    b=p.chromium.launch(channel='chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=3,user_agent=UA,has_touch=True,is_mobile=True,bypass_csp=True)
    def handle(r):
        u=r.request.url
        if 'vendor/supabase' in u: r.fulfill(body=STUB,content_type='text/javascript')
        elif u.startswith('http://localhost:8766'): r.continue_()
        else: r.abort()
    ctx.route('**/*', handle)
    ls=dict({'installAsked':'1','cheersSeen':json.dumps(['c1']),'lang':'pl'}, **(ls or {}))
    ctx.add_init_script(CLOCK+"window.__fx=%s;window.__rpc=%s;const L=%s;for(const k in L)try{localStorage.setItem(k,L[k])}catch{}" % (json.dumps(fx), json.dumps(rpc), json.dumps(ls)))
    pg=ctx.new_page(); pg.on('pageerror',lambda e:print('PAGEERR',str(e)[:200]))
    pg.goto(url); ready(pg)
    pg.evaluate("window.__auth(%s, %s)" % (json.dumps('SIGNED_IN' if signed else 'INITIAL_SESSION'), json.dumps({'user':{'id':'me','email':'kasia@example.com'}} if signed else None)))
    pg.wait_for_timeout(700)
    return b,pg
def snap(pg,name,wait=350):
    pg.wait_for_timeout(wait); pg.screenshot(path=f'shots_pl/{name}.png'); print('shot',name)
def rect(pg,name,loc):
    bb=loc.bounding_box(); rects[name]=[bb['x']+bb['width']/2, bb['y']+bb['height']/2]; return loc
TABS=['Today','Goals','Calendar','Group','Profile']
def tab(pg,label): pg.locator('nav .tab').nth(TABS.index(label)).click(); pg.wait_for_timeout(300)
def scroll_to(pg,loc,top=110):
    loc.evaluate("(e,top)=>window.scrollTo(0, e.getBoundingClientRect().top+window.scrollY-top)", top); pg.wait_for_timeout(200)
only=set(sys.argv[1:])
def want(k): return not only or k in only
with sync_playwright() as p:
    if want('join'):
        fx,rpc=build(); b,pg=session(p,fx,rpc,signed=False,url=BASE+'?invite=DEMO123456&join=demo1234abcd'); snap(pg,'join'); b.close()
        b,pg=session(p,fx,rpc,ls={'installAsked':''}); pg.evaluate("localStorage.removeItem('installAsked')"); pg.reload(); ready(pg); pg.evaluate("window.__auth('SIGNED_IN',{user:{id:'me',email:'kasia@example.com'}})"); pg.wait_for_timeout(2600); snap(pg,'install'); b.close()
    if want('goals'):
        fx,rpc=build(); b,pg=session(p,fx,rpc); rect(pg,'tab_goals',pg.locator('nav .tab').nth(TABS.index('Goals'))); tab(pg,'Goals'); snap(pg,'goals')
        add=pg.get_by_role('button',name='Dodaj cel').first
        if add.count()==0: add=pg.locator('button',has_text='cel').first
        scroll_to(pg,add,600); rect(pg,'goal_add',add); snap(pg,'goals_add'); add.click(); snap(pg,'goal_dialog',500)
        print('DIALOG:',pg.locator('dialog[open]').inner_text()[:400].replace('\n',' | ')); b.close()
    if want('today'):
        fx,rpc=build(today_done=()); b,pg=session(p,fx,rpc); snap(pg,'today_start')
        rect(pg,'tick_read',pg.locator('.habit',has_text='Przeczytaj 10 stron').first).click(); snap(pg,'celebrate_first',1400)
        pg.mouse.click(195,420); pg.wait_for_timeout(600); snap(pg,'today_one')
        rect(pg,'water_plus',pg.get_by_role('button',name='O jeden więcej: Pij wodę')).click(); snap(pg,'today_water')
        rect(pg,'menu_btn',pg.get_by_role('button',name='Więcej opcji: Biegaj 20 minut')).click(); snap(pg,'habit_menu',450)
        rect(pg,'menu_pause',pg.locator('dialog[open] button',has_text='Wstrzymaj ten nawyk')).click(); snap(pg,'pause_dialog',450)
        pg.locator('dialog[open] button',has_text='Anuluj').click(); pg.wait_for_timeout(300)
        rect(pg,'reorder_btn',pg.get_by_role('button',name='Zmień kolejność')).click(); snap(pg,'reorder',450); b.close()
        fx,rpc=build(today_done=('h1','h2','h5','h6'),water=8); b,pg=session(p,fx,rpc,ls={'celebrated':json.dumps({'day':ago(0),'first':True})}); snap(pg,'today_almost')
        rect(pg,'tick_run',pg.locator('.habit',has_text='Biegaj 20 minut').first).click(); snap(pg,'celebrate_all',1700)
        pg.mouse.click(195,420); pg.wait_for_timeout(600); snap(pg,'today_done'); b.close()
    if want('calendar'):
        fx,rpc=build(today_done=('h1','h2')); b,pg=session(p,fx,rpc); rect(pg,'tab_calendar',pg.locator('nav .tab').nth(TABS.index('Calendar'))); tab(pg,'Calendar'); snap(pg,'calendar')
        h=pg.evaluate('document.documentElement.scrollHeight'); print('calendar height',h)
        pg.evaluate('window.scrollTo(0,620)'); snap(pg,'calendar2'); pg.evaluate('window.scrollTo(0,1300)'); snap(pg,'calendar3'); b.close()
    if want('group'):
        fx,rpc=build(today_done=('h1','h2')); b,pg=session(p,fx,rpc); rect(pg,'tab_group',pg.locator('nav .tab').nth(TABS.index('Group'))); tab(pg,'Group'); snap(pg,'group')
        print('group height',pg.evaluate('document.documentElement.scrollHeight'))
        ch=pg.locator('.challenge').first; scroll_to(pg,ch,90); snap(pg,'group_challenge')
        mem=pg.locator('.member').first; scroll_to(pg,mem,90); snap(pg,'group_members')
        idx=pg.evaluate("(()=>{const top=document.querySelector('.member').getBoundingClientRect().top;const bs=[...document.querySelectorAll('button')];return bs.findIndex(b=>/Kibicuj/.test(b.textContent)&&b.getBoundingClientRect().top>top)})()")
        cheer=pg.locator('button').nth(idx); rect(pg,'cheer_btn',cheer); cheer.click(); snap(pg,'group_cheer_after',500); pg.wait_for_timeout(4200)
        st=pg.get_by_role('button',name='Zacznij wyzwanie grupy').first; scroll_to(pg,st,520); rect(pg,'start_challenge',st); snap(pg,'group_start_btn'); st.click(); snap(pg,'challenge_dialog',450)
        pg.locator('dialog[open] button',has_text='Anuluj').click(); pg.wait_for_timeout(300)
        sees=pg.locator('text=Co widzi Twoja grupa').first; scroll_to(pg,sees,90); snap(pg,'group_privacy')
        inv=pg.get_by_role('button',name='Zaproś osoby do grupy Klub 1%'); scroll_to(pg,inv,200); rect(pg,'group_invite',inv); inv.click(); snap(pg,'group_invite_dialog',450); b.close()
    if want('profile'):
        fx,rpc=build(today_done=('h1','h2')); b,pg=session(p,fx,rpc); rect(pg,'tab_profile',pg.locator('nav .tab').nth(TABS.index('Profile'))); tab(pg,'Profile'); snap(pg,'profile')
        print('profile height',pg.evaluate('document.documentElement.scrollHeight'))
        print('CARDS:',pg.evaluate("[...document.querySelectorAll('section.card')].map(c=>(c.querySelector('h2')||c).textContent.trim().slice(0,40)+' @'+Math.round(c.getBoundingClientRect().top+scrollY))"))
        for name,txt in (('profile_reminder','Codzienne przypomnienie'),('profile_invite','Zaproś osoby')):
            c=pg.locator('section.card',has_text=txt).first
            if c.count(): scroll_to(pg,c,90); snap(pg,name)
        b.close()
json.dump(rects,open('shots_pl/rects_%s.json' % ('_'.join(sorted(only)) or 'all'),'w'))
