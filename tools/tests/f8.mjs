import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><html><body><div id="app" class="app"></div><div id="toast"></div></body></html>', { url: 'https://example.test/habits/', pretendToBeVisual: true });
const w = dom.window;
for (const k of ['document','localStorage','location','history','navigator','FormData','URLSearchParams','HTMLElement','Node']) { try { globalThis[k] = w[k]; } catch { Object.defineProperty(globalThis, k, { value: w[k], configurable: true }); } }
globalThis.window = w; w.scrollTo = () => {};
if (!w.HTMLDialogElement.prototype.showModal) { w.HTMLDialogElement.prototype.showModal = function(){ this.setAttribute('open',''); }; w.HTMLDialogElement.prototype.close = function(){ this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); }; }
const errors = []; process.on('unhandledRejection', (e) => errors.push('unhandled: ' + (e && e.stack || e)));
const calls = []; let authCb; let failUpdate = false;
const q = () => { const o = { select(){return o;}, eq(){return o;}, neq(){return o;}, is(){return o;}, gte(){return o;}, order(){return o;}, range(){return o;}, maybeSingle(){ o.single = true; return o;}, then(res, rej){ return Promise.resolve({ data: o.single ? { id: 'me', display_name: 'Raf', share_progress: false } : [], error: null }).then(res, rej); } }; return o; };
globalThis.__sb = { from: q, rpc: () => Promise.resolve({ data: [], error: null }), auth: {
  onAuthStateChange: (cb) => { authCb = cb; }, signOut: async () => {},
  resetPasswordForEmail: async (email, opts) => { calls.push(['reset', email, opts]); return { error: null }; },
  updateUser: async (attrs) => { calls.push(['updateUser', Object.keys(attrs)]); return { error: failUpdate ? { message: 'New password should be different from the old password.' } : null }; } } };
const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));
await import('./app.js');
const app = w.document.getElementById('app'); const text = (el = app) => el.textContent.replace(/\s+/g, ' ').trim();
const submit = async (form) => { form.dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await tick(100); };
authCb('INITIAL_SESSION', null); await tick();
[...app.querySelectorAll('button')].find((b) => b.textContent === 'Forgot password?').click(); await tick();
console.log('FORGOT:', text());
app.querySelector('[name=email]').value = 'raf@example.test'; await submit(app.querySelector('form'));
console.log('AFTER SEND:', text(app.querySelector('.notice')), '| back on sign-in:', !!app.querySelector('[name=password]'));
console.log('create-account tab has no forgot link:', (() => { [...app.querySelectorAll('.switch button')][1].click(); return ![...app.querySelectorAll('button')].some((b) => b.textContent === 'Forgot password?'); })());
// return from the email link
authCb('PASSWORD_RECOVERY', { user: { id: 'me', email: 'raf@example.test' } }); await tick(150);
let dlg = w.document.querySelector('dialog'); console.log('RECOVERY DIALOG:', dlg ? text(dlg) : 'none');
dlg.querySelector('[name=password]').value = 'aaaaaaaa'; dlg.querySelector('[name=again]').value = 'bbbbbbbb'; await submit(dlg.querySelector('form'));
console.log('mismatch:', text(dlg.querySelector('.error')), '| still open:', dlg.hasAttribute('open'));
failUpdate = true; dlg.querySelector('[name=again]').value = 'aaaaaaaa'; await submit(dlg.querySelector('form'));
console.log('server error shown:', text(dlg.querySelector('.error')));
failUpdate = false; await submit(dlg.querySelector('form')); await tick(150);
console.log('closed:', !w.document.querySelector('dialog'), '| app shows:', text().slice(0, 40));
// a later token refresh must not reopen it
authCb('TOKEN_REFRESHED', { user: { id: 'me', email: 'raf@example.test' } }); await tick(100);
console.log('no dialog after refresh:', !w.document.querySelector('dialog'));
[...app.querySelectorAll('.tab')][3].click(); await tick();
console.log('change password button on Group:', [...app.querySelectorAll('button')].some((b) => b.textContent === 'Change password'));
console.log('CALLS:', JSON.stringify(calls)); console.log('ERRORS:', errors.length ? errors : 'none');
