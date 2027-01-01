import { setup, dayAgo, base } from './harness.mjs';
const fx = base(); const iso = new Date().toISOString();
const mk = (id, title, extra = {}) => ({ id, user_id: 'me', goal_id: null, title, cue: null, kind: 'build', replacement: null, days: [0,1,2,3,4,5,6], start_date: dayAgo(20), created_at: iso, target_count: null, unit: null, times_per_week: null, ...extra });
fx.habits = [mk('a', 'Run'), mk('b', 'Read'), mk('c', 'Stretch')];
// today is a fake Sunday 2027-01-03; week = Dec 28 .. Jan 3
for (const n of [6,5,4,3,2,1]) { fx.checkins.push({ habit_id: 'a', day: dayAgo(n), status: 'done', amount: null }); if (n > 2) fx.checkins.push({ habit_id: 'b', day: dayAgo(n), status: 'done', amount: null }); }
fx.notes = [{ day: dayAgo(2), body: 'Slept badly' }];
fx.reviews = [{ week_start: dayAgo(13), worked: 'Mornings', blocked: null, next_change: 'Earlier bedtime' }];
const t = await setup(fx, { group_progress: [{ user_id: 'me', display_name: 'Raf', day_pct: 0, week_pct: 0, month_pct: 0 }] });
console.log('TODAY:', t.text().slice(0, 330));
console.log('week strip classes:', [...t.app.querySelectorAll('.week .c')].map((c) => c.className.replace('c ', '').replace(/^c$/, '-') + ':' + c.textContent).join(' '));
[...t.app.querySelectorAll('button')].find((b) => b.textContent === 'Start the review').click(); await t.tick();
let dlg = t.doc.querySelector('dialog'); console.log('REVIEW:', t.text(dlg));
dlg.querySelector('[name=worked]').value = 'Coffee cue'; dlg.querySelector('[name=next_change]').value = 'Shoes by the door';
dlg.querySelector('[name="reset-b"]').value = 'shrink'; dlg.querySelector('[name="reset-c"]').value = 'drop';
await t.submit(dlg);
dlg = t.doc.querySelector('dialog'); console.log('AFTER SAVE, shrink opens habit form:', dlg ? t.text(dlg).slice(0, 60) : 'no dialog', '| title value:', dlg && dlg.querySelector('[name=title]').value);
dlg.querySelector('.actions .btn.ghost:not(.left)').click(); await t.tick(120);
console.log('no more dialogs:', !t.doc.querySelector('dialog'));
await t.tab(2);
console.log('YEAR:', t.text().slice(0, 150)); console.log('YEAR reviews:', t.text(t.app.querySelector('section.card')));
console.log('kept cells:', t.app.querySelectorAll('.year .c.done').length, 'not kept:', t.app.querySelectorAll('.year .c.missed').length, '| chips:', [...t.app.querySelectorAll('.chip')].map((c) => c.textContent + (c.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(','));
console.log('CALLS:', JSON.stringify(t.calls.filter((c) => c[0] !== 'rpc')));
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
