import { setup, dayAgo, base } from './harness.mjs';
const fx = base(); const iso = new Date().toISOString();
fx.goals = [{ id: 'g1', user_id: 'me', title: 'Run a half marathon', category: 'Health', target_value: null, current_value: 0, unit: null }];
const mk = (id, title, goal, cue) => ({ id, user_id: 'me', goal_id: goal, title, cue, kind: 'build', replacement: null, days: [0,1,2,3,4,5,6], start_date: dayAgo(1), created_at: iso, target_count: null, unit: null, times_per_week: null });
fx.habits = [mk('a', 'Run 20 minutes', 'g1', 'After coffee'), mk('b', 'Floss', null, null), mk('c', 'Stretch', 'g1', null), mk('d', 'Old link', 'gone', 'x')];
const t = await setup(fx, { group_progress: [], group_streaks: [] });
for (const row of t.app.querySelectorAll('.habit')) console.log([...row.querySelectorAll('.name, .cue, .goal-tag')].map((e) => `${e.className}=${e.textContent}`).join(' | '));
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
