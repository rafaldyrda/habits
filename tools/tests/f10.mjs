import { setup, base } from './harness.mjs';
const fx = base();
fx.profiles = [{ id: 'me', display_name: 'Raf', share_progress: true, avatar_path: 'me/avatar-1.jpg' }, { id: 'u2', display_name: 'Maria', avatar_path: null }];
fx.groups = [{ id: 'g1', name: 'Family', invite_code: 'abc', owner_id: 'me' }];
fx.group_members = [{ group_id: 'g1', user_id: 'me' }, { group_id: 'g1', user_id: 'u2' }];
const t = await setup(fx, { group_progress: [], group_streaks: [] });
await t.tab(4);
const btn = (label) => [...t.app.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || b.textContent) === label);
// email: needs confirmation
btn('Change email').click(); await t.tick();
let dlg = t.doc.querySelector('dialog'); console.log('EMAIL DIALOG:', t.text(dlg));
dlg.querySelector('[name=email]').value = 'R@example.test'; dlg.querySelector('form').dispatchEvent(new t.w.Event('submit', { cancelable: true, bubbles: true })); await t.tick(80);
console.log('same address:', t.text(dlg.querySelector('.error')));
dlg.querySelector('[name=email]').value = 'new@example.test'; await t.submit(dlg);
console.log('pending -> toast:', t.doc.getElementById('toast').textContent, '| shown email:', t.text().match(/Email(\S+?)Change/)[1]);
// email: immediate
globalThis.__updateUser = (attrs) => ({ data: { user: { id: 'me', email: attrs.email } }, error: null });
btn('Change email').click(); await t.tick(); dlg = t.doc.querySelector('dialog'); dlg.querySelector('[name=email]').value = 'new@example.test'; await t.submit(dlg);
console.log('immediate -> toast:', t.doc.getElementById('toast').textContent, '| shown email:', t.text().match(/Email(\S+?)Change/)[1]);
// delete account
btn('Delete my account').click(); await t.tick();
dlg = t.doc.querySelector('dialog'); console.log('DELETE DIALOG:', t.text(dlg));
dlg.querySelector('[name=confirm]').value = 'delete it'; dlg.querySelector('form').dispatchEvent(new t.w.Event('submit', { cancelable: true, bubbles: true })); await t.tick(80);
console.log('wrong word:', t.text(dlg.querySelector('.error')), '| nothing deleted yet:', !t.calls.some((c) => c[1] === 'delete_my_account'));
dlg.querySelector('[name=confirm]').value = 'delete'; await t.submit(dlg); await t.tick(150);
console.log('after delete, screen:', t.text().slice(0, 60), '| toast:', t.doc.getElementById('toast').textContent);
console.log('CALLS:', JSON.stringify(t.calls.filter((c) => ['updateUser', 'removeFile', 'rpc', 'signOut'].includes(c[0]) && c[1] !== 'group_progress' && c[1] !== 'group_streaks')));
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
