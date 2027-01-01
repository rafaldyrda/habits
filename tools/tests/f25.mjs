import { setup, base } from './harness.mjs';
const mode = process.env.MODE || 'fresh';
const fx = base();
if (mode === 'existing') fx.reminder_settings = [{ user_id: 'me', enabled: true, remind_at: '07:30:00', tz: 'Europe/Warsaw', lang: 'en' }];
const t = await setup(fx, { my_referrals: [], my_invite_code: 'AB12CD34EF567890' });
const subscribed = { v: mode === 'existing' };
const sub = { toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'P'.repeat(87), auth: 'A'.repeat(22) } }) };
const reg = { pushManager: { getSubscription: async () => (subscribed.v ? sub : null), subscribe: async (o) => { t.calls.push(['subscribe', o.userVisibleOnly, o.applicationServerKey.length]); subscribed.v = true; return sub; } } };
if (mode !== 'unsupported') {
  Object.defineProperty(t.w.navigator, 'serviceWorker', { value: { register: async (u) => { t.calls.push(['register', u]); return reg; }, ready: Promise.resolve(reg) }, configurable: true });
  t.w.PushManager = function () {}; 
  t.w.Notification = { permission: mode === 'existing' ? 'granted' : 'default', requestPermission: async () => { const p = mode === 'denied' ? 'denied' : 'granted'; t.w.Notification.permission = p; return p; } };
  globalThis.Notification = t.w.Notification;
}
if (mode === 'iosbrowser') Object.defineProperty(t.w.navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1', configurable: true });
globalThis.__sb.functions = { invoke: async (name, o) => { t.calls.push(['invoke', name, o.body]); return { data: { sent: 1 }, error: null }; } };
localStorage.setItem('installAsked', '1');
await t.tab(4); await t.tick(200);
if (mode === 'existing') { await t.tab(0); await t.tab(4); }
const card = () => [...t.app.querySelectorAll('section.card')].find((c) => /Daily reminder/.test(c.textContent));
console.log(mode, '| card:', t.text(card()));
const box = card().querySelector('input[type=checkbox]');
if (box) {
  console.log('  checked at start:', box.checked, '| time:', card().querySelector('input[type=time]').value);
  if (!box.checked) { box.checked = true; box.dispatchEvent(new t.w.Event('change', { bubbles: true })); await t.tick(200); }
  console.log('  toast:', t.doc.getElementById('toast').textContent);
  console.log('  calls:', JSON.stringify(t.calls.filter((c) => ['subscribe', 'register', 'invoke'].includes(c[0]) || /reminder|push/.test(String(c[1])))));
  const c2 = card(); console.log('  now checked:', c2.querySelector('input[type=checkbox]').checked, '| test button:', !![...c2.querySelectorAll('button')].find((b) => /test/.test(b.textContent)));
  const tb = [...c2.querySelectorAll('button')].find((b) => /test/.test(b.textContent));
  if (tb) { tb.click(); await t.tick(100); console.log('  test toast:', t.doc.getElementById('toast').textContent); 
    const ti = card().querySelector('input[type=time]'); ti.value = '08:15'; ti.dispatchEvent(new t.w.Event('change', { bubbles: true })); await t.tick(100); console.log('  time toast:', t.doc.getElementById('toast').textContent, JSON.stringify(t.calls.filter((c) => c[0] === 'update' && c[1] === 'reminder_settings').slice(-1)));
    const b3 = card().querySelector('input[type=checkbox]'); b3.checked = false; b3.dispatchEvent(new t.w.Event('change', { bubbles: true })); await t.tick(150); console.log('  off toast:', t.doc.getElementById('toast').textContent, '| checked:', card().querySelector('input[type=checkbox]').checked); }
}
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
