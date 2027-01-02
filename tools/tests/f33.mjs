// A challenge can run for a preset number of days or until an end date the starter picks.
import { setup, base, dayAgo } from './harness.mjs';
const fx = base();
fx.profiles = [{ id: 'me', display_name: 'Raf', share_progress: true, avatar_path: null }, { id: 'u2', display_name: 'Maya', share_progress: true, avatar_path: null }];
fx.groups = [{ id: 'g2', name: 'The 1% Club', owner_id: 'me', invite_code: 'gmine' }];
fx.group_members = ['me', 'u2'].map((u) => ({ group_id: 'g2', user_id: u }));
const day = (n) => dayAgo(-n);
const upcoming = { id: 'c1', group_id: 'g2', name: 'Spring reading', habit_title: 'Read 10 pages', days: [0,1,2,3,4,5,6], length_days: 44, start_day: day(5), end_day: day(48), created_by: 'me', status: 'upcoming', day_number: 0, total_days: 44, joinable: true, me: { habit_id: 'h9', has_left: false, closed: false }, members: [{ user_id: 'me', days_done: 0, today_done: false, last7: [] }] };
const t = await setup(fx, { group_progress: [], group_streaks: [], my_referrals: [], my_invite_code: 'X', start_challenge_with: 'new-id', update_challenge_with: null, challenge_board: process.env.EDIT ? [upcoming] : [] });
localStorage.setItem('installAsked', '1');
await t.tab(3); await t.tick();
const btn = (root, re) => [...root.querySelectorAll('button')].find((b) => re.test(b.textContent.trim()));
const fire = (el, value) => { el.value = value; el.dispatchEvent(new t.doc.defaultView.Event('change', { bubbles: true })); };
const sent = (name) => t.calls.filter((c) => c[1] === name).map((c) => c[2]);
if (process.env.EDIT) {
  btn(t.app, /^Edit$/).click(); await t.tick();
  const d = t.doc.querySelector('dialog[open]'); const f = d.querySelector('form').elements; const form = d.querySelector('form');
  console.log('edit opens on:', f.namedItem('length').value, '| end shown:', !f.end.closest('.field').hidden, f.end.value === day(48), '|', f.end.closest('.field').querySelector('.hint').textContent);
  fire(f.end, day(14)); console.log('note:', f.end.closest('.field').querySelector('.hint').textContent);
  form.requestSubmit(); await t.tick(80);
  console.log('update sent length:', sent('update_challenge_with').map((p) => p.p_length).join());
} else {
  btn(t.app, /^Start a group challenge$/).click(); await t.tick();
  const d = t.doc.querySelector('dialog[open]'); const f = d.querySelector('form').elements; const form = d.querySelector('form');
  f.name.value = 'Reading sprint'; f.habit.value = 'Read 10 pages';
  console.log('options:', [...f.namedItem('length').options].map((o) => o.textContent).join(' / '), '| end hidden at first:', f.end.closest('.field').hidden, '| required:', f.end.required);
  fire(f.start, day(2)); fire(f.namedItem('length'), 'date');
  console.log('date chosen -> end shown:', !f.end.closest('.field').hidden, '| default end is 30 days:', f.end.value === day(31), '| min/max:', f.end.min === day(4), f.end.max === day(732), '|', f.end.closest('.field').querySelector('.hint').textContent);
  if (process.env.BAD) { f.end.min = ''; fire(f.end, day(3)); console.log('note:', f.end.closest('.field').querySelector('.hint').textContent); form.requestSubmit(); await t.tick(80); console.log('sent:', sent('start_challenge_with').length, '| error:', d.querySelector('.error').textContent, '| still open:', !!t.doc.querySelector('dialog[open]')); }
  else if (process.env.PRESET) { fire(f.namedItem('length'), '14'); console.log('end hidden again:', f.end.closest('.field').hidden, f.end.required); form.requestSubmit(); await t.tick(80); console.log('sent length:', sent('start_challenge_with').map((p) => p.p_length).join()); }
  else { fire(f.end, day(45)); console.log('note:', f.end.closest('.field').querySelector('.hint').textContent); form.requestSubmit(); await t.tick(80); const p = sent('start_challenge_with')[0]; console.log('sent:', p && [p.p_length, p.p_start === day(2)].join(), '| toast:', t.doc.getElementById('toast').textContent); }
}
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
