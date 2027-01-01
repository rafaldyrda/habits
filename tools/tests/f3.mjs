import { setup, dayAgo, base } from './harness.mjs';
const fx = base(); const iso = new Date().toISOString();
fx.habits = [
 { id: 'c1', user_id: 'me', goal_id: null, title: 'Water', cue: null, kind: 'build', replacement: null, days: [0,1,2,3,4,5,6], start_date: dayAgo(10), created_at: iso, target_count: 8, unit: 'glasses', times_per_week: null },
 { id: 'w1', user_id: 'me', goal_id: null, title: 'Run', cue: 'After work', kind: 'build', replacement: null, days: [0,1,2,3,4,5,6], start_date: dayAgo(30), created_at: iso, target_count: null, unit: null, times_per_week: 1 },
 { id: 'b1', user_id: 'me', goal_id: null, title: 'Read', cue: null, kind: 'build', replacement: null, days: [0,1,2,3,4,5,6], start_date: dayAgo(10), created_at: iso, target_count: null, unit: null, times_per_week: null }];
fx.checkins = [{ habit_id: 'c1', day: dayAgo(0), status: 'partial', amount: 7 }];
const t = await setup(fx, { group_progress: [{ user_id: 'me', display_name: 'Raf', day_pct: 0, week_pct: 0, month_pct: 0 }] });
const rows = () => [...t.app.querySelectorAll('.habit')].map((b) => `[${b.getAttribute('aria-pressed')}${b.classList.contains('met') ? ',met' : ''}] ${t.text(b)}`).join(' || ');
console.log('sections:', [...t.app.querySelectorAll('h2.label')].map((e) => e.textContent).join(' | '));
console.log('rows:', rows()); console.log('count:', t.text(t.app.querySelector('.count')));
// +1 on water -> reaches 8 -> done
t.app.querySelector('[aria-label="One more for Water"]').click(); await t.tick();
console.log('after +1:', rows().split(' || ')[0], '| count:', t.text(t.app.querySelector('.count')));
t.app.querySelector('[aria-label="One less for Water"]').click(); await t.tick();
console.log('after -1:', rows().split(' || ')[0]);
// type an amount
t.app.querySelector('.habit').click(); await t.tick();
let dlg = t.doc.querySelector('dialog'); console.log('AMOUNT DIALOG:', t.text(dlg));
dlg.querySelector('[name=amount]').value = '9.5'; await t.submit(dlg);
console.log('after typing 9.5 (fixture reload resets to 7):', rows().split(' || ')[0]);
// weekly: tap run -> done today, counts in hero
const run = [...t.app.querySelectorAll('.habit')].find((b) => b.textContent.includes('Run'));
run.click(); await t.tick();
console.log('after run:', rows().split(' || ').find((r) => r.includes('Run')), '| count:', t.text(t.app.querySelector('.count')));
// previous day: weekly target already met this week by today's run -> "Week done" (if yesterday is in the same week)
t.app.querySelector('[aria-label="Previous day"]').click(); await t.tick();
console.log('yesterday rows:', rows());
t.app.querySelector('.backtoday').click(); await t.tick();
// menu for weekly has no skip
[...t.app.querySelectorAll('.habit-row')].find((r) => r.textContent.includes('Run')).querySelector('[aria-label^="More options"]').click(); await t.tick();
dlg = t.doc.querySelector('dialog'); console.log('WEEKLY MENU:', t.text(dlg)); dlg.querySelector('.actions button').click(); await t.tick();
// form
await t.tab(1); console.log('GOALS:', t.text().slice(0, 170));
[...t.app.querySelectorAll('button')].find((b) => b.textContent.includes('Add a habit without')).click(); await t.tick();
dlg = t.doc.querySelector('dialog');
const vis = () => [...dlg.querySelectorAll('.field')].filter((f) => !f.hidden && !(f.closest('.row') && f.closest('.row').hidden)).map((f) => (f.querySelector('label,.legend') || {}).textContent).join(' | ');
console.log('form default:', vis());
const pick = (name, value) => { const el = dlg.querySelector(`[name=${name}][value=${value}]`); el.checked = true; el.dispatchEvent(new t.w.Event('change', { bubbles: true })); };
pick('measure', 'number'); pick('frequency', 'weekly'); console.log('number + weekly:', vis());
dlg.querySelector('[name=title]').value = 'Swim'; dlg.querySelector('[name=target]').value = '30'; dlg.querySelector('[name=unit]').value = 'minutes'; dlg.querySelector('[name=times]').value = '2';
await t.submit(dlg);
[...t.app.querySelectorAll('button')].find((b) => b.textContent.includes('Add a habit without')).click(); await t.tick();
dlg = t.doc.querySelector('dialog'); pick('frequency', 'weekly'); pick('kind', 'quit'); console.log('quit hides frequency:', vis());
dlg.querySelector('[name=title]').value = 'No sugar'; await t.submit(dlg);
await t.tab(2);
[...t.app.querySelectorAll('.switch button')][1].click(); await t.tick();
[...t.app.querySelectorAll('.chip')].find((c) => c.textContent === 'Run').click(); await t.tick();
console.log('YEAR weekly:', t.text(t.app.querySelector('.stats')));
console.log('CALLS:', JSON.stringify(t.calls.filter((c) => c[0] !== 'rpc')));
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
