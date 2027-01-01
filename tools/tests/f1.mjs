import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><html><body><div id="app" class="app"></div><div id="toast"></div></body></html>', { url: 'https://example.test/habits/', pretendToBeVisual: true });
const w = dom.window;
for (const k of ['document','localStorage','location','history','navigator','FormData','URLSearchParams','HTMLElement','Node']) { try { globalThis[k] = w[k]; } catch { Object.defineProperty(globalThis, k, { value: w[k], configurable: true }); } }
globalThis.window = w; globalThis.confirm = () => true; w.scrollTo = () => {};
if (!w.HTMLDialogElement.prototype.showModal) { w.HTMLDialogElement.prototype.showModal = function(){ this.setAttribute('open',''); }; w.HTMLDialogElement.prototype.close = function(){ this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); }; }
const errors = []; process.on('unhandledRejection', (e) => errors.push('unhandled: ' + (e && e.stack || e)));
const now = new Date(); const pad = (n) => String(n).padStart(2,'0');
const dayAgo = (n) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
const fx = {
  profiles: [{ id: 'me', display_name: 'Raf', share_progress: false }],
  goals: [], reviews: [], notes: [{ day: dayAgo(1), body: 'Yesterday note' }], groups: [], group_members: [],
  habits: [{ id: 'h1', user_id: 'me', goal_id: null, title: 'Run', cue: 'After coffee', days: [0,1,2,3,4,5,6], start_date: dayAgo(5), created_at: now.toISOString() },
           { id: 'h2', user_id: 'me', goal_id: null, title: 'Stretch', cue: null, days: [0,1,2,3,4,5,6], start_date: dayAgo(0), created_at: now.toISOString() }],
  checkins: [{ habit_id: 'h1', day: dayAgo(2), status: 'done' }, { habit_id: 'h1', day: dayAgo(1), status: 'skipped' }],
};
const calls = [];
function query(table) { let rows = (fx[table] || []).slice(), single = false, op = 'select';
  const q = { select(){return q;}, insert(v){op='insert';calls.push(['insert',table,v]);return q;}, update(v){op='update';calls.push(['update',table,v]);return q;}, upsert(v){op='upsert';calls.push(['upsert',table,v]);return q;}, delete(){op='delete';calls.push(['delete',table]);return q;},
    eq(c,v){ if(op==='select') rows=rows.filter((r)=>!(c in r)||r[c]===v); return q;}, neq(){return q;}, is(){return q;}, gte(){return q;}, order(){return q;}, range(){return q;}, maybeSingle(){single=true;return q;},
    then(res,rej){ return Promise.resolve({ data: op==='select' ? (single ? (rows[0]||null) : rows) : null, error: null }).then(res,rej); } }; return q; }
let authCb;
globalThis.__sb = { from: query, rpc: () => Promise.resolve({ data: [{ user_id: 'me', display_name: 'Raf', day_pct: 0, week_pct: 0, month_pct: 0 }], error: null }), auth: { onAuthStateChange: (cb) => { authCb = cb; }, signOut: async () => {} } };
const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
await import('./app.js');
const app = w.document.getElementById('app'); const text = () => app.textContent.replace(/\s+/g, ' ').trim();
authCb('SIGNED_IN', { user: { id: 'me', email: 'r@example.test' } }); await tick(100);
console.log('TODAY:', text().slice(0, 230));
console.log('rows today:', [...app.querySelectorAll('.habit')].map((b) => b.textContent.trim()).join(' | '));
// previous day: only Run (Stretch starts today), shows Skipped + its note
app.querySelector('[aria-label="Previous day"]').click(); await tick();
console.log('YESTERDAY:', text().slice(0, 200));
console.log('rows:', [...app.querySelectorAll('.habit')].map((b) => b.className + ':' + b.textContent.trim()).join(' | '), '| note:', app.querySelector('#note').value, '| next enabled:', !app.querySelector('[aria-label="Next day"]').disabled);
// tap skipped row -> done
app.querySelector('.habit').click(); await tick();
console.log('after tap:', app.querySelector('.habit').getAttribute('aria-pressed'), app.querySelector('.habit').className, '| count:', app.querySelector('.count').textContent);
// menu: skip it again
app.querySelector('.more').click(); await tick();
let dlg = w.document.querySelector('dialog'); console.log('MENU:', dlg.textContent.replace(/\s+/g,' '));
dlg.querySelector('button').click(); await tick();
console.log('after skip:', app.querySelector('.habit').className, '| menu closed:', !w.document.querySelector('dialog'), '| count shown:', !!app.querySelector('.count'));
// two days ago via week strip or prev
app.querySelector('[aria-label="Previous day"]').click(); await tick();
console.log('2 DAYS AGO rows:', [...app.querySelectorAll('.habit')].map((b) => b.getAttribute('aria-pressed') + ':' + b.textContent.trim()).join(' | '));
app.querySelector('.backtoday').click(); await tick();
console.log('back:', app.querySelector('.title').textContent, '| next disabled:', app.querySelector('[aria-label="Next day"]').disabled, '| future weekdays disabled:', [...app.querySelectorAll('.weekday')].filter((b) => b.disabled).length);
// habit form has start date
[...app.querySelectorAll('.tab')][1].click(); await tick();
app.querySelector('.line').click(); await tick();
dlg = w.document.querySelector('dialog'); console.log('start field:', dlg.querySelector('[name=start]').value, 'max', dlg.querySelector('[name=start]').max);
dlg.querySelector('form').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await tick(80);
[...app.querySelectorAll('.tab')][2].click(); await tick();
console.log('YEAR:', text().slice(0, 120), '| skipped cells:', app.querySelectorAll('.year .c.skipped').length, 'done:', app.querySelectorAll('.year .c.done').length);
console.log('CALLS:', JSON.stringify(calls));
console.log('ERRORS:', errors.length ? errors : 'none');
