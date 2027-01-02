// A challenge's habit has the same choices as a habit of your own: build or quit, a number, set days or times a week.
import { setup, base, dayAgo } from './harness.mjs';
const fx = base();
fx.profiles = [{ id: 'me', display_name: 'Raf', share_progress: true, avatar_path: null }, { id: 'u2', display_name: 'Maya', share_progress: true, avatar_path: null }];
fx.groups = [{ id: 'g2', name: 'The 1% Club', owner_id: 'me', invite_code: 'gmine' }];
fx.group_members = ['me', 'u2'].map((u) => ({ group_id: 'g2', user_id: u }));
const day = (n) => dayAgo(-n);
const member = (id, done, today) => ({ user_id: id, days_done: done, today_done: today, last7: ['r', 'd', 't'] });
const weekly = { id: 'c1', group_id: 'g2', name: 'Gym month', habit_title: 'Gym', kind: 'build', cue: null, replacement: null, target_count: null, unit: null, times_per_week: 3, days: [0,1,2,3,4,5,6], length_days: 28, start_day: day(-3), end_day: day(24), created_by: 'me', status: 'running', day_number: 4, total_days: 12, joinable: false, me: { habit_id: 'h1', has_left: false, closed: false }, members: [member('me', 1, true), member('u2', 2, false)] };
const upcoming = { id: 'c2', group_id: 'g2', name: 'Water', habit_title: 'Drink water', kind: 'build', cue: 'With breakfast', replacement: null, target_count: 8, unit: 'glasses', times_per_week: null, days: [1,3,5], length_days: 30, start_day: day(5), end_day: day(34), created_by: 'me', status: 'upcoming', day_number: 0, total_days: 13, joinable: false, me: { habit_id: 'h2', has_left: false, closed: false }, members: [member('me', 0, false)] };
const mode = process.env.MODE || 'start';
const t = await setup(fx, { group_progress: [], group_streaks: [], my_referrals: [], my_invite_code: 'X', start_challenge_with: 'new-id', update_challenge_with: null, challenge_board: mode === 'start' ? [] : [weekly, upcoming] });
localStorage.setItem('installAsked', '1');
await t.tab(3); await t.tick();
const btn = (root, re) => [...root.querySelectorAll('button')].find((b) => re.test(b.textContent.trim()));
const Ev = t.doc.defaultView.Event;
const pick = (el) => { el.checked = true; el.dispatchEvent(new Ev('change', { bubbles: true })); };
const sent = (name) => t.calls.filter((c) => c[1] === name).map((c) => c[2]);
const radio = (form, name, value) => form.querySelector(`input[name="${name}"][value="${value}"]`);
const shown = (form, name) => !form.querySelector(`[name="${name}"]`).closest('.field, .row').hidden && !(form.querySelector(`[name="${name}"]`).closest('.row') || {}).hidden;
if (mode === 'start') {
  btn(t.app, /^Start a group challenge$/).click(); await t.tick();
  const form = t.doc.querySelector('dialog[open] form'); const f = form.elements;
  console.log('at first -> cue:', shown(form, 'cue'), '| instead:', shown(form, 'replacement'), '| target:', shown(form, 'target'), '| days:', shown(form, 'days'), '| times:', shown(form, 'times'), '| day boxes:', form.querySelectorAll('input[name="days"]').length);
  f.namedItem('name').value = 'Water'; f.habit.value = 'Drink water'; f.cue.value = 'With breakfast';
  if (process.env.KIND === 'quit') {
    pick(radio(form, 'measure', 'number')); pick(radio(form, 'frequency', 'weekly')); pick(radio(form, 'kind', 'quit'));
    console.log('quit -> cue:', shown(form, 'cue'), '| instead:', shown(form, 'replacement'), '| measure:', shown(form, 'measure'), '| target:', shown(form, 'target'), '| how often:', shown(form, 'frequency'), '| days:', shown(form, 'days'));
    f.replacement.value = 'Read';
  } else if (process.env.KIND === 'weekly') {
    pick(radio(form, 'frequency', 'weekly')); f.times.value = '4';
    console.log('weekly -> days:', shown(form, 'days'), '| times:', shown(form, 'times'));
  } else if (process.env.KIND === 'nodays') {
    form.querySelectorAll('input[name="days"]').forEach((box) => { box.checked = false; });
  } else {
    pick(radio(form, 'measure', 'number')); f.target.value = '8'; f.unit.value = 'glasses';
    form.querySelectorAll('input[name="days"]').forEach((box) => { box.checked = ['1', '3', '5'].includes(box.value); });
    console.log('number -> target:', shown(form, 'target'));
  }
  form.requestSubmit(); await t.tick(80);
  const p = sent('start_challenge_with')[0];
  console.log('sent:', p ? JSON.stringify(p.p_habit) : 'nothing', '| old call used:', sent('start_challenge').length, '| message:', (t.doc.querySelector('dialog[open] .error, dialog[open] [role="alert"]') || { textContent: '-' }).textContent);
} else {
  const text = t.app.textContent;
  console.log('weekly card:', /Gym · 3 times a week/.test(text), '| counts times:', /1 of 12 times/.test(text), /Finish line: 10 of 12 times/.test(text), '| rest square:', t.app.querySelectorAll('.dots .r').length, '| number card:', /Drink water · 8 glasses · Mon, Wed, Fri/.test(text));
  const edits = [...t.app.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Edit');
  if (mode === 'running') {
    edits[0].click(); await t.tick();
    const form = t.doc.querySelector('dialog[open] form');
    console.log('running edit has only names:', !form.querySelector('[name="kind"]'), !form.querySelector('[name="times"]'), form.elements.habit.value);
    form.elements.habit.value = 'Gym session'; form.requestSubmit(); await t.tick(80);
    console.log('sent:', JSON.stringify(sent('update_challenge_with')[0].p_habit));
  } else {
    edits[1].click(); await t.tick();
    const form = t.doc.querySelector('dialog[open] form'); const f = form.elements;
    console.log('edit opens with:', radio(form, 'kind', 'build').checked, radio(form, 'measure', 'number').checked, f.target.value, f.unit.value, f.cue.value, [...form.querySelectorAll('input[name="days"]:checked')].map((b) => b.value).sort().join(''), '| times hidden:', !shown(form, 'times'));
    pick(radio(form, 'frequency', 'weekly')); f.times.value = '2';
    form.requestSubmit(); await t.tick(80);
    console.log('sent:', JSON.stringify(sent('update_challenge_with')[0].p_habit));
  }
}
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
