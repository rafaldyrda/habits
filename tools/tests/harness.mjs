import { JSDOM } from 'jsdom';
// Optional fixed "now" for tests: FAKE_NOW=2027-01-03T10:00:00
if (process.env.FAKE_NOW) {
  const RealDate = Date; const fixed = new RealDate(process.env.FAKE_NOW).getTime();
  globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(fixed); } static now() { return fixed; } };
}
export async function setup(fx, rpc = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="app" class="app"></div><div id="toast"></div></body></html>', { url: process.env.URL || 'https://example.test/habits/', pretendToBeVisual: true });
  const w = dom.window;
  for (const k of ['document','localStorage','location','history','navigator','FormData','URLSearchParams','HTMLElement','Node']) { try { globalThis[k] = w[k]; } catch { Object.defineProperty(globalThis, k, { value: w[k], configurable: true }); } }
  globalThis.window = w; globalThis.confirm = () => true; w.scrollTo = () => {};
  if (!w.HTMLDialogElement.prototype.showModal) { w.HTMLDialogElement.prototype.showModal = function(){ this.setAttribute('open',''); }; w.HTMLDialogElement.prototype.close = function(){ this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); }; }
  const errors = []; process.on('unhandledRejection', (e) => errors.push('unhandled: ' + (e && e.stack || e)));
  w.addEventListener('error', (e) => errors.push('error: ' + e.message));
  const calls = [];
  function query(table) { let rows = (fx[table] || []).slice(), single = false, returning = false, op = 'select';
    const q = { select(){return q;}, insert(v){op='insert';calls.push(['insert',table,v]);return q;}, update(v){op='update';calls.push(['update',table,v]);return q;}, upsert(v){op='upsert';calls.push(['upsert',table,v]);return q;}, delete(){op='delete';calls.push(['delete',table]);return q;},
      eq(c,v){ if(op==='select') rows=rows.filter((r)=>!(c in r)||r[c]===v); return q;}, neq(){return q;}, is(){return q;}, gte(){return q;}, lte(){return q;}, in(){return q;}, order(){return q;}, range(){return q;}, maybeSingle(){single=true;return q;}, single(){single=true;returning=true;return q;},
      then(res,rej){ return Promise.resolve({ data: op==='select' ? (single ? (rows[0]||null) : rows) : (returning ? { id: 'new-id' } : null), error: null }).then(res,rej); } }; return q; }
  let authCb;
  const storage = { from: () => ({
    createSignedUrls: async (paths) => { calls.push(['signedUrls', paths]); return { data: paths.map((p) => ({ signedUrl: 'https://files.test/' + p })), error: null }; },
    upload: async (path, blob, opts) => { calls.push(['upload', path.replace(/\d{10,}/, 'TIME'), opts, blob && blob.type]); return { error: null }; },
    remove: async (paths) => { calls.push(['removeFile', paths]); return { error: null }; } }) };
  globalThis.__sb = { storage, from: query, rpc: (name, args) => { calls.push(['rpc', name, args]); return Promise.resolve({ data: rpc[name] ?? [], error: null }); }, auth: { onAuthStateChange: (cb) => { authCb = cb; }, signOut: async (o) => { calls.push(['signOut', o || null]); },
      updateUser: async (attrs, opts) => { calls.push(['updateUser', attrs, opts]); return globalThis.__updateUser ? globalThis.__updateUser(attrs) : { data: { user: { id: 'me', email: 'r@example.test', new_email: attrs.email } }, error: null }; } } };
  const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
  globalThis.supabase = { createClient: () => globalThis.__sb };
  await import('./app.js?' + Math.random());
  const app = w.document.getElementById('app');
  authCb('SIGNED_IN', { user: { id: 'me', email: 'r@example.test' } }); await tick(120);
  const text = (el = app) => el.textContent.replace(/\s+/g, ' ').trim();
  const tab = async (i) => { [...app.querySelectorAll('.tab')][i].click(); await tick(); };
  const submit = async (dlg) => { dlg.querySelector('form').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await tick(100); };
  return { w, app, tick, calls, errors, text, tab, submit, doc: w.document };
}
const now = new Date(); const pad = (n) => String(n).padStart(2,'0');
export const dayAgo = (n) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
export const base = () => ({ profiles: [{ id: 'me', display_name: 'Raf', share_progress: false }], goals: [], notes: [], groups: [], group_members: [], habits: [], checkins: [], reviews: [] });
