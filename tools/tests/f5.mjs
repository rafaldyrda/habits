import { setup, base } from './harness.mjs';
const fx = base();
fx.profiles = [{ id: 'me', display_name: 'Raf', share_progress: true }, { id: 'u2', display_name: 'Maria' }];
fx.groups = [{ id: 'g1', name: 'Family', invite_code: 'abc123def456', owner_id: 'me' }, { id: 'g2', name: 'Solo', invite_code: 'zzz', owner_id: 'me' }];
fx.group_members = [{ group_id: 'g1', user_id: 'me' }, { group_id: 'g1', user_id: 'u2' }, { group_id: 'g2', user_id: 'me' }];
const t = await setup(fx, {
  group_progress: [{ user_id: 'me', display_name: 'Raf', day_pct: 50, week_pct: 60, month_pct: 70 }, { user_id: 'u2', display_name: 'Maria', day_pct: 100, week_pct: 80, month_pct: 90 }],
  group_streaks: [{ group_id: 'g1', current_streak: 5, best_streak: 12, kept_today: 1, sharing_today: 2 }, { group_id: 'g2', current_streak: 0, best_streak: 0, kept_today: 0, sharing_today: 1 }],
});
await t.tab(3);
for (const card of [...t.app.querySelectorAll('section.card')].slice(0, 2)) console.log('CARD:', t.text(card).slice(0, 260));
console.log('rpc calls:', t.calls.filter((c) => c[0] === 'rpc').map((c) => c[1]).join(','));
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
