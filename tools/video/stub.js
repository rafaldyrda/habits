// Stand-in for the backend, so the real app can be filmed with made-up data.
(() => {
  const fx = window.__fx, rpc = window.__rpc;
  function query(table) { let rows = (fx[table] || []).slice(), single = false, returning = false, op = 'select';
    const q = { select(){return q;}, insert(v){op='insert';return q;}, update(v){op='update';return q;}, upsert(v){op='upsert';return q;}, delete(){op='delete';return q;},
      eq(c,v){ if(op==='select') rows=rows.filter((r)=>!(c in r)||r[c]===v); return q;}, neq(){return q;}, is(){return q;}, gte(){return q;}, lte(){return q;}, in(){return q;}, order(){return q;}, range(){return q;}, limit(){return q;}, maybeSingle(){single=true;return q;}, single(){single=true;returning=true;return q;},
      then(res,rej){ return Promise.resolve({ data: op==='select' ? (single ? (rows[0]||null) : rows) : (returning ? { id: 'new-id' } : null), error: null }).then(res,rej); } }; return q; }
  const storage = { from: () => ({ createSignedUrls: async (paths) => ({ data: paths.map(() => null), error: null }), upload: async () => ({ error: null }), remove: async () => ({ error: null }) }) };
  const sb = { storage, from: query, rpc: (name) => Promise.resolve({ data: rpc[name] ?? [], error: null }), functions: { invoke: async () => ({ data: {}, error: null }) },
    auth: { onAuthStateChange: (cb) => { window.__auth = cb; return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => {}, updateUser: async () => ({ data: {}, error: null }), getSession: async () => ({ data: { session: null } }),
      signUp: async () => ({ data: {}, error: null }), signInWithPassword: async () => ({ data: {}, error: null }), resetPasswordForEmail: async () => ({ error: null }) } };
  window.supabase = { createClient: () => sb };
})();
