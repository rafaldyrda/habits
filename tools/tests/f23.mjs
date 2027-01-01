import { setup, base } from './harness.mjs';
const fx = base();
fx.profiles = [{ id: 'me', display_name: 'Raf', share_progress: true, avatar_path: null }, { id: 'u2', display_name: 'Maya', share_progress: true, avatar_path: null }];
fx.groups = [{ id: 'g2', name: 'The 1% Club', owner_id: process.env.MEMBER ? 'u2' : 'me', invite_code: 'gmine' }]; fx.group_members = [{ group_id: 'g2', user_id: 'me' }, { group_id: 'g2', user_id: 'u2' }];
const t = await setup(fx, { group_progress: [], group_streaks: [], my_referrals: [], my_invite_code: 'AB12CD34EF567890' });
const btn = (root, name) => [...root.querySelectorAll('button')].find((b) => b.textContent === name);
await t.tab(3);
console.log('remove button:', !!btn(t.app, 'Remove from group'));
if (btn(t.app, 'Remove from group')) { btn(t.app, 'Remove from group').click(); await t.tick(80); console.log('  ->', JSON.stringify(t.calls.filter((c) => c[0] === 'delete')), t.doc.getElementById('toast').textContent); }
btn(t.app, 'Invite').click(); await t.tick(); const d = t.doc.querySelector('dialog[open]');
console.log('new link button:', !!btn(d, 'Make a new invite link'));
if (btn(d, 'Make a new invite link')) { btn(d, 'Make a new invite link').click(); await t.tick(80); console.log('  ->', JSON.stringify(t.calls.filter((c) => c[1] === 'new_group_invite')), '| open:', !!t.doc.querySelector('dialog[open]')); } else { btn(d, 'Close').click(); await t.tick(); }
await t.tab(4);
console.log('code shown:', t.app.querySelector('.invite-code').textContent);
btn(t.app, 'Get a new code').click(); await t.tick(80); console.log('  ->', JSON.stringify(t.calls.filter((c) => c[1] === 'new_my_invite_code')), t.doc.getElementById('toast').textContent);
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
