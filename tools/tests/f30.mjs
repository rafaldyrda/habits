import { setup, base, dayAgo } from './harness.mjs';
const fx = base(); const all = [0,1,2,3,4,5,6];
const n = Number(process.env.N || 3);
fx.habits = Array.from({ length: n }, (_, i) => ({ id: 'h' + i, user_id: 'me', goal_id: null, title: 'Habit ' + i, cue: null, days: all, archived_at: null, created_at: dayAgo(5) + 'T08:00:00Z', start_date: dayAgo(5), kind: 'build', replacement: null, target_count: null, unit: null, times_per_week: null }));
const t = await setup(fx, { my_referrals: [], my_invite_code: 'X' });
localStorage.setItem('installAsked', '1');
const rows = () => [...t.app.querySelectorAll('.habit-row .habit')];
const shown = () => { const c = t.doc.querySelector('.celebrate'); const x = c ? t.text(c) : 'none'; if (c) c.click(); return x; };
for (let i = 0; i < n; i++) { rows()[i].click(); await t.tick(60); console.log(`tick ${i + 1}:`, shown()); }
rows()[0].click(); await t.tick(60); rows()[0].click(); await t.tick(60); console.log('untick and retick:', shown());
// a past day never celebrates
t.app.querySelector('[aria-label="Previous day"]').click(); await t.tick(); rows()[0].click(); await t.tick(60); console.log('past day:', shown());
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
