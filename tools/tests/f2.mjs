import { setup, dayAgo, base } from './harness.mjs';
const fx = base();
fx.habits = [
 { id: 'h1', user_id: 'me', goal_id: null, title: 'Run', cue: 'After coffee', kind: 'build', replacement: null, days: [0,1,2,3,4,5,6], start_date: dayAgo(5), created_at: new Date().toISOString() },
 { id: 'q1', user_id: 'me', goal_id: null, title: 'No phone in bed', cue: null, kind: 'quit', replacement: 'Read 5 pages', days: [0,1,2,3,4,5,6], start_date: dayAgo(3), created_at: new Date().toISOString() }];
fx.checkins = [{ habit_id: 'q1', day: dayAgo(3), status: 'done' }];
const t = await setup(fx, { group_progress: [{ user_id: 'me', display_name: 'Raf', day_pct: 0, week_pct: 0, month_pct: 0 }] });
console.log('TODAY:', t.text().slice(0, 260));
console.log('sections:', [...t.app.querySelectorAll('h2.label')].map((e) => e.textContent).join(' | '));
t.app.querySelectorAll('.habit')[1].click(); await t.tick();
console.log('quit row pressed:', t.app.querySelectorAll('.habit')[1].getAttribute('aria-pressed'), '| aria:', t.app.querySelectorAll('.habit')[1].getAttribute('aria-label'), '| count:', t.app.querySelector('.count').textContent);
await t.tab(1);
console.log('GOALS:', t.text().slice(0, 200));
[...t.app.querySelectorAll('button')].find((b) => b.textContent.includes('Add a habit without')).click(); await t.tick();
let dlg = t.doc.querySelector('dialog');
const fields = () => [...dlg.querySelectorAll('.field')].filter((f) => !f.hidden).map((f) => (f.querySelector('label,.legend') || {}).textContent).join(' | ');
console.log('new form fields:', fields());
const quitRadio = dlg.querySelector('[name=kind][value=quit]'); quitRadio.checked = true; quitRadio.dispatchEvent(new t.w.Event('change', { bubbles: true }));
console.log('after choosing Quit:', fields(), '| placeholder:', dlg.querySelector('[name=title]').placeholder);
dlg.querySelector('[name=title]').value = 'No sugar'; dlg.querySelector('[name=replacement]').value = 'Fruit'; dlg.querySelector('[name=cue]').value = 'ignored';
await t.submit(dlg);
console.log('CALLS:', JSON.stringify(t.calls.filter((c) => c[0] !== 'rpc')));
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
