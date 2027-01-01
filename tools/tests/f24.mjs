import { setup, base } from './harness.mjs';
const UAS = { ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36',
  insta: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 300.0',
  desktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36' };
const mode = process.env.MODE;
const t = await setup(base(), { my_referrals: [], my_invite_code: 'AB12CD34EF567890' });
Object.defineProperty(t.w.navigator, 'userAgent', { get: () => UAS[mode.split('-')[0]], configurable: true });
if (process.env.LNG) {}
if (mode === 'ios-asked') localStorage.setItem('installAsked', '1');
if (mode === 'ios-installed') Object.defineProperty(t.w.navigator, 'standalone', { get: () => true });
let prompted = 0;
if (mode === 'android-event') { const e = new t.w.Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { prompted++; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); t.w.dispatchEvent(e); }
await t.tick(1700);
const d = t.doc.querySelector('dialog[open]');
console.log(mode, '| dialog:', d ? t.text(d) : 'NONE', '| asked flag:', localStorage.getItem('installAsked'));
if (d) { await t.submit(d); console.log('  after submit open:', !!t.doc.querySelector('dialog[open]'), '| prompted:', prompted, '| toast:', t.doc.getElementById('toast').textContent); }
await t.tick(200);
console.log('  asked again:', !!t.doc.querySelector('dialog[open]'));
await t.tab(4);
const b = [...t.app.querySelectorAll('button')].filter((x) => /Home Screen|ekranu/.test(x.textContent));
console.log('  profile button:', b.length);
if (b.length && mode === 'ios') { b[0].click(); await t.tick(); console.log('  reopened from profile:', !!t.doc.querySelector('dialog[open]')); }
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
