import { setup, base, dayAgo } from './harness.mjs';
const mode = process.env.MODE;
const fx = base();
fx.profiles = [{ id: 'me', display_name: 'Raf', share_progress: true, avatar_path: null }, { id: 'u2', display_name: 'Maya', share_progress: true, avatar_path: null }];
fx.groups = [{ id: 'g2', name: 'The 1% Club', owner_id: mode === 'owner' ? 'me' : 'u2', invite_code: 'g' }];
fx.group_members = ['me', 'u2'].map((u) => ({ group_id: 'g2', user_id: u }));
const all = [0,1,2,3,4,5,6];
const up = mode !== 'running';
const ch = { id: 'c1c1c1c1-0000-0000-0000-000000000001', group_id: 'g2', name: '30 days of reading', habit_title: 'Read 10 pages', days: [1,2,3,4,5], length_days: 30, start_day: dayAgo(up ? -3 : 4), end_day: dayAgo(up ? -32 : -25), created_by: mode === 'creator' || mode === 'running' ? 'me' : 'u2', status: up ? 'upcoming' : 'running', day_number: up ? 0 : 5, total_days: 22, joinable: false,
  me: { habit_id: 'hc', has_left: false, closed: false }, members: [{ user_id: 'u2', days_done: 3, today_done: true, last7: ['d','d','d'] }, { user_id: 'me', days_done: 2, today_done: false, last7: ['d','d','t'] }] };
const t = await setup(fx, { group_progress: [], group_streaks: [], my_referrals: [], my_invite_code: 'X', challenge_board: [ch] });
localStorage.setItem('installAsked', '1');
const btn = (root, re) => [...root.querySelectorAll('button')].find((b) => re.test(b.textContent));
await t.tab(3);
const card = t.app.querySelector('.challenge');
const e = btn(card, /^Edit$/), d = btn(card, /^Delete$/);
console.log(mode, '| edit:', !!e, 'delete:', !!d);
if (e) { e.click(); await t.tick(); const dlg = t.doc.querySelector('dialog[open]'); console.log('  dialog:', t.text(dlg).slice(0, 300));
  dlg.querySelector('input[name=name]').value = 'Reading month';
  if (process.env.DEL) { btn(dlg, /Delete group challenge/).click(); await t.tick(120); } else await t.submit(dlg);
  console.log('  calls:', JSON.stringify(t.calls.filter((c) => /challenge$/.test(c[1]) && c[1] !== 'challenge_board')), '|', t.doc.getElementById('toast').textContent, '| open:', !!t.doc.querySelector('dialog[open]')); }
if (d) { d.click(); await t.tick(120); console.log('  calls:', JSON.stringify(t.calls.filter((c) => c[1] === 'delete_challenge')), '|', t.doc.getElementById('toast').textContent); }
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
