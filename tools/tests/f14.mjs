import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><html><body><div id="app" class="app"></div><div id="toast"></div></body></html>', { url: 'https://example.test/habits/?join=grp1&invite=ab12cd34ef', pretendToBeVisual: true });
const w = dom.window;
for (const k of ['document','localStorage','location','history','navigator','FormData','URLSearchParams','HTMLElement','Node']) { try { globalThis[k] = w[k]; } catch { Object.defineProperty(globalThis, k, { value: w[k], configurable: true }); } }
globalThis.window = w; w.scrollTo = () => {};
const errors = []; process.on('unhandledRejection', (e) => errors.push('unhandled: ' + (e && e.stack || e)));
const calls = []; let authCb; let valid = false; let signUpError = null;
globalThis.__sb = { from: () => ({}), rpc: async (name, args) => { calls.push(['rpc', name, args]); return { data: name === 'check_invite' ? valid : [], error: null }; }, auth: {
  onAuthStateChange: (cb) => { authCb = cb; },
  signUp: async (o) => { calls.push(['signUp', o.email, o.options.data]); return signUpError ? { data: {}, error: signUpError } : { data: { session: null }, error: null }; } } };
const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));
await import('./app.js');
const app = w.document.getElementById('app'); const text = (el = app) => el.textContent.replace(/\s+/g, ' ').trim();
const submit = async () => { app.querySelector('form').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await tick(100); };
authCb('INITIAL_SESSION', null); await tick();
console.log('opened on:', [...app.querySelectorAll('.switch button')].find((b) => b.getAttribute('aria-pressed') === 'true').textContent, '| code prefilled:', app.querySelector('[name=invite]').value, '| url cleaned:', w.location.search === '', '| group join remembered:', w.localStorage.getItem('pendingJoin'));
console.log('FORM:', [...app.querySelectorAll('.field label')].map((l) => l.textContent).join(' | '));
app.querySelector('[name=name]').value = 'Anna'; app.querySelector('[name=email]').value = 'a@example.test'; app.querySelector('[name=password]').value = 'x'.repeat(8);
await submit(); console.log('invalid code ->', text(app.querySelector('.error')), '| signUp called:', calls.some((c) => c[0] === 'signUp'), '| typed values kept:', app.querySelector('[name=email]').value);
valid = true; signUpError = { message: 'Database error saving new user' };
await submit(); console.log('database refusal ->', text(app.querySelector('.error')));
signUpError = null; app.querySelector('[name=invite]').value = ' ab12cd34ef ';
await submit(); console.log('success ->', text(app.querySelector('.notice')) , '| stored invite cleared:', w.localStorage.getItem('pendingInvite'));
[...app.querySelectorAll('.switch button')][0].click(); await tick();
console.log('sign-in form has no invite field:', !app.querySelector('[name=invite]'));
console.log('CALLS:', JSON.stringify(calls)); console.log('ERRORS:', errors.length ? errors : 'none');
