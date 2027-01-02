import { setup, base, dayAgo } from './harness.mjs';
import fs from 'node:fs';
const mode = process.env.MODE || 'running';
const fx = base();
fx.profiles = [{ id: 'me', display_name: 'Raf', share_progress: true, avatar_path: null }, { id: 'u2', display_name: 'Maya', share_progress: true, avatar_path: null }, { id: 'u3', display_name: 'Rob', share_progress: true, avatar_path: null }, { id: 'u4', display_name: 'Sam', share_progress: false, avatar_path: null }];
fx.groups = [{ id: 'g2', name: 'The 1% Club', owner_id: 'u2', invite_code: 'gmine' }];
fx.group_members = ['me', 'u2', 'u3', 'u4'].map((u) => ({ group_id: 'g2', user_id: u }));
const all = [0,1,2,3,4,5,6];
fx.habits = [{ id: 'h1', user_id: 'me', goal_id: null, title: 'Run 20 minutes', cue: 'After coffee', days: all, archived_at: null, created_at: dayAgo(40) + 'T08:00:00Z', start_date: dayAgo(40), kind: 'build', replacement: null, target_count: null, unit: null, times_per_week: null },
  { id: 'hc', user_id: 'me', goal_id: null, title: 'Read 10 pages', cue: null, days: all, archived_at: null, created_at: dayAgo(11) + 'T08:00:00Z', start_date: dayAgo(11), kind: 'build', replacement: null, target_count: null, unit: null, times_per_week: null }];
const m = (id, done, today, last7) => ({ user_id: id, days_done: done, today_done: today, last7 });
const ch = { id: 'c1c1c1c1-0000-0000-0000-000000000001', group_id: 'g2', name: '30 days of reading', habit_title: 'Read 10 pages', days: all, length_days: 30, start_day: dayAgo(11), end_day: dayAgo(-18), created_by: 'u2', status: 'running', day_number: 12, total_days: 30, joinable: false,
  me: { habit_id: 'hc', has_left: false, closed: false }, members: [m('u2', 12, true, ['d','d','d','d','d','d','d']), m('me', 11, true, ['d','d','d','m','d','d','d']), m('u3', 10, true, ['d','d','m','d','d','d','d']), m('u4', 7, false, ['d','m','m','d','d','m','t'])] };
let board = [ch];
if (mode === 'invite') board = [{ ...ch, start_day: dayAgo(-3), end_day: dayAgo(-32), status: 'upcoming', day_number: 0, joinable: true, me: null, members: [{ user_id: 'u2' }, { user_id: 'u3' }] }];
if (mode === 'ended') board = [{ ...ch, start_day: dayAgo(31), end_day: dayAgo(2), status: 'ended', day_number: 30, members: [m('u2', 30, false, []), m('me', 28, false, []), m('u3', 26, false, []), m('u4', 20, false, [])] }];
if (mode === 'none') board = [];
if (mode === 'soon') { board = [{ ...ch, start_day: dayAgo(-3), end_day: dayAgo(-32), status: 'upcoming', day_number: 0, members: [{ user_id: 'u2', days_done: 0, today_done: false, last7: [] }, { user_id: 'me', days_done: 0, today_done: false, last7: [] }] }]; fx.habits[1].start_date = dayAgo(-3); }
const t = await setup(fx, { group_progress: [], group_streaks: [], my_referrals: [], my_invite_code: 'X', challenge_board: board, start_challenge_with: 'c9c9c9c9-0000-0000-0000-000000000009' });
globalThis.__sb.functions = { invoke: async (name, o) => { t.calls.push(['invoke', name, o.body]); return { data: { sent: 1 }, error: null }; } };
localStorage.setItem('installAsked', '1');
const btn = (root, re) => [...root.querySelectorAll('button')].find((b) => re.test(b.textContent));
if (mode === 'running' || mode === 'soon') console.log('TODAY:', t.text().slice(0, 260));
await t.tab(3);
const card = t.app.querySelector('.challenge');
console.log(mode, '| card:', card ? t.text(card).slice(0, 520) : 'NONE');
fs.writeFileSync(`/tmp/ch_app_${mode}.html`, t.app.innerHTML);
if (mode === 'invite') { btn(card, /Join challenge/).click(); await t.tick(100); console.log('  join:', JSON.stringify(t.calls.filter((c) => c[1] === 'join_challenge')), t.doc.getElementById('toast').textContent); }
if (mode === 'ended') { btn(card, /Archive it/).click(); await t.tick(120); console.log('  archive:', JSON.stringify(t.calls.filter((c) => c[1] === 'close_challenge' || (c[0] === 'update' && c[1] === 'habits'))).slice(0, 300), t.doc.getElementById('toast').textContent); }
if (mode === 'none') {
  btn(t.app, /Start a group challenge/).click(); await t.tick(); const d = t.doc.querySelector('dialog[open]');
  console.log('  dialog:', t.text(d).slice(0, 420));
  btn(d, /Daily walk/).click(); await t.submit(d);
  console.log('  start:', JSON.stringify(t.calls.filter((c) => c[1] === 'start_challenge_with' || c[0] === 'invoke')), '|', t.doc.getElementById('toast').textContent);
}
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
