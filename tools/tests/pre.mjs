globalThis.supabase = { createClient: () => globalThis.__sb };
const si = globalThis.setInterval;
globalThis.setInterval = (...a) => { const t = si(...a); if (t && t.unref) t.unref(); return t; };
