import { setup, dayAgo, base } from './harness.mjs';
const fx = base(); const iso = new Date().toISOString();
const mk = (id, title, extra = {}) => ({ id, user_id: 'me', goal_id: null, title, cue: null, kind: 'build', replacement: null, days: [0,1,2,3,4,5,6], start_date: dayAgo(9), created_at: iso, target_count: null, unit: null, times_per_week: null, ...extra });
fx.habits = [mk('a', 'Run'), mk('c', 'Water', { target_count: 8, unit: 'glasses' }), mk('w', 'Swim', { times_per_week: 2 })];
fx.checkins = [{ habit_id: 'a', day: dayAgo(1), status: 'done', amount: null }, { habit_id: 'a', day: dayAgo(2), status: 'skipped', amount: null }, { habit_id: 'c', day: dayAgo(1), status: 'partial', amount: 3 }, { habit_id: 'c', day: dayAgo(3), status: 'done', amount: 8 }, { habit_id: 'w', day: dayAgo(4), status: 'done', amount: null }];
const t = await setup(fx, { group_progress: [{ user_id: 'me', display_name: 'Raf', day_pct: 0, week_pct: 0, month_pct: 0 }] });
console.log('tabs:', [...t.app.querySelectorAll('.tab')].map((b) => b.textContent).join(','));
await t.tab(2);
console.log('MONTH:', t.text().slice(0, 420));
for (const strip of t.app.querySelectorAll('.strip:not(.nums)')) { const cls = [...strip.children].map((c) => c.className.replace('c ', '')[0]).join(''); console.log(strip.getAttribute('aria-label'), '=>', cls); }
console.log('prev enabled:', !t.app.querySelector('[aria-label="Previous month"]').disabled, '| next disabled:', t.app.querySelector('[aria-label="Next month"]').disabled);
t.app.querySelector('[aria-label="Previous month"]').click(); await t.tick();
console.log('PREV MONTH title:', t.app.querySelector('.title').textContent, '| prev now disabled:', t.app.querySelector('[aria-label="Previous month"]').disabled);
[...t.app.querySelectorAll('.switch button')][1].click(); await t.tick();
console.log('YEAR view:', t.text().slice(0, 140));
await t.tab(1);
[...t.app.querySelectorAll('button')].find((b) => b.textContent.includes('Add a habit without')).click(); await t.tick();
console.log('FORM hints:', [...t.doc.querySelectorAll('dialog .hint')].map((p) => p.textContent).filter((x) => /^(Build|Quit|Done or not|A number):/.test(x)).join(' // '));
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
