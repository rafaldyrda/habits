import { setup, base } from './harness.mjs';
const fx = base();
const sharing = process.env.SHARE === '1';
fx.profiles = [{ id: 'me', display_name: 'Raf', share_progress: sharing, avatar_path: null, invite_code: 'AB12CD34EF' }];
if (!process.env.NOGROUPS) { fx.groups = [{ id: 'g1', name: 'Joined Crew', owner_id: 'x', invite_code: 'gjoined' }, { id: 'g2', name: 'My Crew', owner_id: 'me', invite_code: 'gmine' }];
  fx.group_members = [{ group_id: 'g1', user_id: 'me' }, { group_id: 'g2', user_id: 'me' }]; }
const offer = process.env.OFFER ? JSON.parse(process.env.OFFER) : [];
const t = await setup(fx, { group_progress: [], group_streaks: [], my_referrals: [], group_offer: offer });
let copied; Object.defineProperty(t.w.navigator, 'clipboard', { value: { writeText: async (x) => { copied = x; } }, configurable: true });
const dlg = t.doc.querySelector('dialog[open]');
console.log('DIALOG:', dlg ? t.text(dlg) : 'none', '| toast:', t.doc.getElementById('toast').textContent);
if (dlg && process.env.ANSWER) {
  if (process.env.ANSWER === 'join') await t.submit(dlg); else { [...dlg.querySelectorAll('button')].find((b) => b.textContent === 'Not now').click(); await t.tick(100); }
  console.log('after:', 'joined=' + t.calls.some((c) => c[1] === 'join_group'), 'pending=' + t.w.localStorage.length, 'activeTab=' + (t.app.querySelector('.tab[aria-current], .tab.active')?.textContent || '?'), 'toast:', t.doc.getElementById('toast').textContent);
}
if (process.env.PROFILE) {
  await t.tab(4);
  const card = () => [...t.app.querySelectorAll('section.card')].find((c) => c.textContent.includes('Invite people'));
  const sel = card().querySelector('select');
  console.log('SELECT:', sel ? [...sel.options].map((o) => (o.selected ? '*' : '') + o.textContent).join(' | ') : 'none', '| hint:', [...card().querySelectorAll('.hint')].map((x) => x.textContent).slice(1).join(' / '));
  [...card().querySelectorAll('button')].find((b) => b.textContent === 'Copy invite').click(); await t.tick();
  console.log('LINK:', copied.split('\n').pop());
  if (sel) { sel.value = 'none'; sel.dispatchEvent(new t.w.Event('change')); await t.tick();
    [...card().querySelectorAll('button')].find((b) => b.textContent === 'Copy invite').click(); await t.tick(); console.log('LINK none:', copied.split('\n').pop());
    const s2 = card().querySelector('select'); s2.value = 'g1'; s2.dispatchEvent(new t.w.Event('change')); await t.tick();
    [...card().querySelectorAll('button')].find((b) => b.textContent === 'Copy invite').click(); await t.tick(); console.log('LINK g1:', copied.split('\n').pop()); }
}
if (process.env.NAMES) {
  await t.tab(3);
  const chips = () => [...t.app.querySelectorAll('form .chips .chip')];
  console.log('IDEAS:', chips().map((c) => c.textContent).join(' | '));
  chips()[1].click(); await t.tick();
  console.log('input:', t.app.querySelector('input[name=name]').value);
  chips().at(-1).click(); await t.tick(); console.log('MORE:', chips().map((c) => c.textContent).join(' | '));
  chips()[0].click(); const form = t.app.querySelector('input[name=name]').closest('form'); form.dispatchEvent(new t.w.Event('submit', { cancelable: true, bubbles: true })); await t.tick(100);
  console.log('created:', JSON.stringify(t.calls.find((c) => c[0] === 'insert' && c[1] === 'groups')));
}
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
