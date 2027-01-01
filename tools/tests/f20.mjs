import { setup, base } from './harness.mjs';
const t = await setup(base(), { group_progress: [], group_streaks: [], my_referrals: [] });
await t.tab(1);
const open = async () => { [...t.app.querySelectorAll('button')].find((b) => b.textContent.includes('Add a goal')).click(); await t.tick(); return t.doc.querySelector('dialog[open]'); };
let dlg = await open();
const ex = [...dlg.querySelectorAll('.example')];
console.log('EXAMPLES:', ex.map((e) => t.text(e)).join(' || '));
ex[1].querySelector('button').click(); await t.tick();
const f = dlg.querySelector('form').elements;
console.log('filled:', f.title.value, '|', f.category.value, '|', f.target.value, f.unit.value, '| note:', t.text(dlg.querySelector('.notice')));
await t.submit(dlg);
console.log('CALLS:', JSON.stringify(t.calls.filter((c) => c[0] === 'insert')));
console.log('toast:', t.doc.getElementById('toast').textContent, '| open:', !!t.doc.querySelector('dialog[open]'));
// example chosen but habits unticked
t.calls.length = 0; dlg = await open();
dlg.querySelectorAll('.example')[0].querySelector('button').click(); await t.tick();
dlg.querySelector('input[name=withHabits]').checked = false; await t.submit(dlg);
console.log('NO HABITS:', JSON.stringify(t.calls.filter((c) => c[0] === 'insert')));
// plain goal
t.calls.length = 0; dlg = await open(); dlg.querySelector('input[name=title]').value = 'Learn piano'; await t.submit(dlg);
console.log('PLAIN:', JSON.stringify(t.calls.filter((c) => c[0] === 'insert')));
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
