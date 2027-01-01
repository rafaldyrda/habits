import { setup, base, dayAgo } from './harness.mjs';
const fx = base();
const mk = (id, title, n, extra = {}) => ({ id, user_id: 'me', goal_id: null, title, cue: null, days: [0,1,2,3,4,5,6], archived_at: null, created_at: dayAgo(40 - n) + 'T08:00:00Z', start_date: dayAgo(40), kind: 'build', replacement: null, target_count: null, unit: null, times_per_week: null, sort_order: null, ...extra });
fx.habits = process.env.ONE ? [mk('h1', 'Alpha', 1)] : [mk('h1', 'Alpha', 1), mk('h2', 'Bravo', 2), mk('h3', 'Charlie', 3, { sort_order: 1 }), mk('h4', 'Delta', 4, { kind: 'quit' })];
const t = await setup(fx, { my_referrals: [], my_invite_code: 'X', set_habit_order: process.env.FAIL ? { __error: 'nope' } : null });
localStorage.setItem('installAsked', '1');
const btn = (root, re) => [...root.querySelectorAll('button')].find((b) => re.test(b.textContent.trim()));
const names = () => [...t.app.querySelectorAll('.habit .name')].map((n) => n.textContent).join(', ');
console.log('today order:', names());
const r = btn(t.app, /^Reorder$/); console.log('reorder button:', !!r);
if (r) {
  r.click(); await t.tick();
  const d = t.doc.querySelector('dialog[open]');
  const list = () => [...d.querySelectorAll('.order-row .strong')].map((n) => n.textContent).join(', ');
  console.log('dialog:', list(), '| first up disabled:', d.querySelectorAll('.order-row .more')[0].disabled, '| last down disabled:', [...d.querySelectorAll('.order-row .more')].pop().disabled);
  d.querySelector('[data-move="h2:-1"]').click(); d.querySelector('[data-move="h2:-1"]').click();   // Bravo to the top
  d.querySelector('[data-move="h3:1"]').click();                                                       // Charlie down one
  console.log('after moves:', list(), '| focus on:', t.doc.activeElement && t.doc.activeElement.getAttribute('aria-label'));
  if (process.env.CANCEL) btn(d, /^Cancel$/).click(); else btn(d, /^Save order$/).click();
  await t.tick(100);
  console.log('rpc:', JSON.stringify(t.calls.filter((c) => JSON.stringify(c).includes('set_habit_order'))), '| toast:', t.doc.getElementById('toast').textContent, '| dialog open:', !!t.doc.querySelector('dialog[open]'));
  console.log('today order now:', names());
}
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
