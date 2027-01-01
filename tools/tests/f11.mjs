import { setup, base } from './harness.mjs';
for (const share of [true, false]) {
  const fx = base();
  fx.profiles = [{ id: 'me', display_name: 'Raf', share_progress: share, avatar_path: null }];
  const t = await setup(fx, { group_progress: [{ user_id: 'me', display_name: 'Raf', day_pct: 50, week_pct: 60, month_pct: null }], group_streaks: [] });
  await t.tab(3);
  const card = [...t.app.querySelectorAll('section.card')].find((c) => c.textContent.includes('What your group sees'));
  console.log(`SHARING ${share}:`, t.text(card).slice(t.text(card).indexOf('What your group sees')));
  console.log('ERRORS:', t.errors.length ? t.errors : 'none');
}
