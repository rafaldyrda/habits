import { setup, base, dayAgo } from './harness.mjs';
const fx = base();
const mk = (id, title, extra = {}) => ({ id, user_id: 'me', goal_id: null, title, cue: null, days: [0,1,2,3,4,5,6], archived_at: null, created_at: dayAgo(40) + 'T08:00:00Z', start_date: dayAgo(40), kind: 'build', replacement: null, target_count: null, unit: null, times_per_week: null, ...extra });
fx.habits = [mk('h1', 'Read 10 pages'), mk('h2', 'Stretch'), mk('h3', 'Gym', { times_per_week: 3 })];
// h1 done every day up to 6 days ago, then paused for 5 days (5..1 days ago), nothing since
for (let i = 6; i <= 20; i++) fx.checkins.push({ habit_id: 'h1', user_id: 'me', day: dayAgo(i), status: 'done', amount: null });
if (process.env.PAUSED) fx.habit_pauses = [{ id: 'p1', habit_id: 'h1', user_id: 'me', start_day: dayAgo(5), end_day: process.env.PAUSED === 'open' ? null : dayAgo(1) }];
const t = await setup(fx, { my_referrals: [], my_invite_code: 'X' });
localStorage.setItem('installAsked', '1');
const btn = (root, re) => [...root.querySelectorAll('button')].find((b) => re.test(b.textContent));
console.log('today:', t.text().slice(0, 330));
await t.tab(2); await t.tick();
console.log('calendar:', t.text().match(/Current streak[^A-Z]*|streak[^.]{0,60}/i)?.[0], '|', (t.text().match(/\d+ day streak|\d+ days?/g) || []).slice(0, 6).join(', '));
await t.tab(0);
if (!process.env.PAUSED) {
  btn(t.app, /^$/) ; const more = [...t.app.querySelectorAll('button.more')][0]; more.click(); await t.tick();
  let d = t.doc.querySelector('dialog[open]'); console.log('menu:', t.text(d));
  btn(d, /Pause this habit/).click(); await t.tick(); d = t.doc.querySelector('dialog[open]');
  console.log('pause dialog:', t.text(d).slice(0, 260));
  d.querySelector('input[name=all]').checked = true;
  await t.submit(d);
  console.log('insert:', JSON.stringify(t.calls.filter((c) => c[0] === 'insert' && c[1] === 'habit_pauses')).slice(0, 420), '| toast:', t.doc.getElementById('toast').textContent);
} else {
  const r = btn(t.app, /^Resume$/); console.log('resume button:', !!r);
  if (r) { r.click(); await t.tick(100); console.log('update:', JSON.stringify(t.calls.filter((c) => c[1] === 'habit_pauses' && c[0] === 'update')), '| toast:', t.doc.getElementById('toast').textContent); }
}
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
