// Shared registry (live sync). Same idea as Elongo: one server, accounts, rows shared in real time.
//  - Supabase backend (production): used when config.js is filled in.
//  - Demo backend (localStorage + BroadcastChannel): for tests only, enabled by localStorage 'esengo.demoSync' = '1'.
//  - Neither: ESync.mode is null and ESENGO stays a local registry.
// Data model on the server: one row per item (kind dos / pro / sav / jou / rel / P) so two people editing different
// items never overwrite each other. The app keeps its single `data` object; this module diffs it and applies remote changes.
(function () {
  const cfg = window.ESENGO_CONFIG || {};
  let demo = false; try { demo = localStorage.getItem('esengo.demoSync') === '1'; } catch (e) { /* storage blocked */ }
  const KINDS = ['dos', 'pro', 'sav', 'jou'], SEP = '\u0001', SNAPKEY = 'esengo-snap-v1';
  const err = (message, code) => Object.assign(new Error(message), { code });

  // ---------- Pure helpers (exported for tests) ----------
  const canon = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, kk) => (o[kk] = x[kk], o), {}) : x);
  const key = (kind, id) => kind + SEP + id;
  const flat = d => {
    const m = new Map();
    KINDS.forEach(k => (d[k] || []).forEach(x => { if (x && x.id != null) m.set(key(k, x.id), canon(x)); }));
    Object.entries(d.rel || {}).forEach(([ym, v]) => m.set(key('rel', ym), canon(v)));
    m.set(key('P', 'P'), canon(d.P || {}));
    return m;
  };
  const split = k => { const i = k.indexOf(SEP); return [k.slice(0, i), k.slice(i + 1)]; };
  // What changed from `prev` to `cur` (both Maps from flat). Journal entries are never deleted (the server refuses it too).
  const diff = (prev, cur) => ({
    up: [...cur].filter(([k, v]) => prev.get(k) !== v).map(([k, v]) => { const [kind, id] = split(k); return { kind, id, data: JSON.parse(v) }; }),
    del: [...prev.keys()].filter(k => !cur.has(k) && !k.startsWith('jou' + SEP)).map(k => { const [kind, id] = split(k); return { kind, id }; })
  });
  // Apply one remote item to `d` (data = null deletes it).
  const applyItem = (d, kind, id, data) => {
    if (kind === 'P') { if (data) d.P = Object.assign(d.P || {}, data); return; }
    if (kind === 'rel') { d.rel = d.rel || {}; if (data) d.rel[id] = data; else delete d.rel[id]; return; }
    const a = d[kind] || (d[kind] = []), i = a.findIndex(x => String(x.id) === String(id));
    if (!data) { if (i >= 0) a.splice(i, 1); return; }
    if (i >= 0) a[i] = data; else a.push(data);
    if (kind === 'jou') a.sort((x, y) => String(y.le).localeCompare(String(x.le)));
  };
  const label = (kind, x) => !x ? '' : kind === 'dos' ? (x.client || '') : kind === 'pro' ? (x.nom || '') : kind === 'sav' ? (x.probleme || '') : '';

  // ---------- Supabase backend ----------
  function supabaseBackend() {
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'esengo-auth' } });
    const un = ({ data, error }) => { if (error) throw error; return data; };
    const B = { mode: 'supabase', user: null };
    const setUser = s => { B.user = s && s.user ? { id: s.user.id, email: s.user.email } : null; };
    B.init = async () => { let s = null; try { s = un(await sb.auth.getSession()).session; } catch (e) { s = null; } setUser(s); sb.auth.onAuthStateChange((ev, ss) => { if (!ss && navigator.onLine === false && ev !== 'SIGNED_OUT') return; setUser(ss); }); };
    B.signUp = async (email, password) => { const d = un(await sb.auth.signUp({ email, password })); if (!d.session) throw err('confirm_email', 'confirm_email'); setUser(d.session); };
    B.signIn = async (email, password) => { const d = un(await sb.auth.signInWithPassword({ email, password })); setUser(d.session); };
    B.signOut = async () => { await sb.auth.signOut(); B.user = null; };
    B.mine = async () => {
      const rows = un(await sb.from('esengo_members').select('*').eq('user_id', B.user.id).order('created_at', { ascending: true }).limit(1));
      if (!rows.length) return null;
      const m = rows[0], r = m.approved ? un(await sb.from('esengo_registres').select('*').eq('id', m.registre_id)) : [];
      return { member: m, registre: r[0] || { id: m.registre_id, name: '', code: '' } };
    };
    B.rpc = async (name, args) => un(await sb.rpc(name, args));
    B.members = async rid => un(await sb.from('esengo_members').select('*').eq('registre_id', rid).order('created_at', { ascending: true }));
    B.items = async rid => {
      const all = []; for (let from = 0; ; from += 1000) { const p = un(await sb.from('esengo_items').select('kind,id,data,updated_by').eq('registre_id', rid).order('updated_at', { ascending: true }).range(from, from + 999)); all.push(...p); if (p.length < 1000) break; }
      return all;
    };
    B.upsert = async (rid, rows) => { for (let i = 0; i < rows.length; i += 200) un(await sb.from('esengo_items').upsert(rows.slice(i, i + 200).map(r => ({ registre_id: rid, kind: r.kind, id: String(r.id), data: r.data })), { onConflict: 'registre_id,kind,id' })); };
    B.remove = async (rid, rows) => { for (const r of rows) un(await sb.from('esengo_items').delete().eq('registre_id', rid).eq('kind', r.kind).eq('id', String(r.id))); };
    B.subscribe = (rid, onItem, onMembers, onUp) => {
      const ch = sb.channel('esengo-' + rid + '-' + Math.random().toString(36).slice(2, 6));
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'esengo_items', filter: 'registre_id=eq.' + rid }, p => onItem(p.eventType === 'DELETE' ? { kind: p.old.kind, id: p.old.id, data: null } : { kind: p.new.kind, id: p.new.id, data: p.new.data, by: p.new.updated_by }));
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'esengo_members', filter: 'registre_id=eq.' + rid }, () => onMembers());
      let first = true; ch.subscribe(st => { if (st === 'SUBSCRIBED') { onUp(!first); first = false; } });
      return () => { sb.removeChannel(ch); };
    };
    return B;
  }

  // ---------- Demo backend (tests) ----------
  function demoBackend() {
    const KEY = 'esengo-demo-srv', SKEY = 'esengo-demo-user', bc = 'BroadcastChannel' in window ? new BroadcastChannel('esengo-demo') : null;
    const uuid = () => crypto.randomUUID();
    const B = { mode: 'demo', user: null }, subs = new Set();
    const load = () => { try { return Object.assign({ users: [], registres: [], members: [], items: [] }, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { return { users: [], registres: [], members: [], items: [] }; } };
    const save = d => localStorage.setItem(KEY, JSON.stringify(d));
    const me = () => { if (!B.user) throw err('not_signed_in'); return B.user.id; };
    const ok = (d, rid) => d.members.some(m => m.registre_id === rid && m.user_id === me() && m.approved);
    const fire = ev => { subs.forEach(s => s.rid === ev.rid && (ev.t === 'm' ? s.onMembers() : s.onItem(ev.item))); if (bc) bc.postMessage(ev); };
    if (bc) bc.onmessage = e => { const ev = e.data; subs.forEach(s => s.rid === ev.rid && (ev.t === 'm' ? s.onMembers() : s.onItem(ev.item))); };
    B.init = async () => { try { const id = sessionStorage.getItem(SKEY), u = load().users.find(x => x.id === id); B.user = u ? { id: u.id, email: u.email } : null; } catch (e) { B.user = null; } };
    B.signUp = async (email, password) => { const d = load(); if (d.users.some(u => u.email === email)) throw err('User already registered'); const u = { id: uuid(), email, password }; d.users.push(u); save(d); sessionStorage.setItem(SKEY, u.id); B.user = { id: u.id, email }; };
    B.signIn = async (email, password) => { const u = load().users.find(x => x.email === email && x.password === password); if (!u) throw err('Invalid login credentials'); sessionStorage.setItem(SKEY, u.id); B.user = { id: u.id, email }; };
    B.signOut = async () => { sessionStorage.removeItem(SKEY); B.user = null; };
    B.mine = async () => { const d = load(), m = d.members.find(x => x.user_id === me()); return m ? { member: m, registre: m.approved ? d.registres.find(r => r.id === m.registre_id) : { id: m.registre_id, name: '', code: '' } } : null; };
    B.rpc = async (name, a) => {
      const d = load(), uid = me();
      if (name === 'esengo_create') { const r = { id: uuid(), name: a.p_name, code: Math.random().toString(36).slice(2, 10), created_by: uid }; d.registres.push(r); d.members.push({ registre_id: r.id, user_id: uid, name: a.p_user_name, side: a.p_side || '', role: 'admin', approved: true }); save(d); return r.id; }
      if (name === 'esengo_join') { const r = d.registres.find(x => x.code === String(a.p_code).trim().toLowerCase()); if (!r) throw err('bad_code'); if (!d.members.some(m => m.registre_id === r.id && m.user_id === uid)) d.members.push({ registre_id: r.id, user_id: uid, name: a.p_user_name, side: a.p_side || '', role: 'member', approved: false }); save(d); fire({ t: 'm', rid: r.id }); return r.id; }
      if (name === 'esengo_decide') { const adm = d.members.some(m => m.registre_id === a.p_registre && m.user_id === uid && m.role === 'admin' && m.approved); if (!adm) throw err('not_admin'); if (a.p_ok) d.members.forEach(m => { if (m.registre_id === a.p_registre && m.user_id === a.p_user) m.approved = true; }); else d.members = d.members.filter(m => !(m.registre_id === a.p_registre && m.user_id === a.p_user)); save(d); fire({ t: 'm', rid: a.p_registre }); return null; }
      throw err('unknown rpc');
    };
    B.members = async rid => { const d = load(); if (!ok(d, rid)) return d.members.filter(m => m.registre_id === rid && m.user_id === me()); return d.members.filter(m => m.registre_id === rid); };
    B.items = async rid => { const d = load(); if (!ok(d, rid)) return []; return d.items.filter(i => i.registre_id === rid).map(i => ({ kind: i.kind, id: i.id, data: i.data, updated_by: i.updated_by })); };
    B.upsert = async (rid, rows) => { const d = load(); if (!ok(d, rid)) throw err('new row violates row-level security policy', '42501'); rows.forEach(r => { const id = String(r.id), i = d.items.findIndex(x => x.registre_id === rid && x.kind === r.kind && x.id === id), row = { registre_id: rid, kind: r.kind, id, data: r.data, updated_by: me() }; if (i >= 0) d.items[i] = row; else d.items.push(row); }); save(d); rows.forEach(r => fire({ t: 'i', rid, item: { kind: r.kind, id: String(r.id), data: r.data, by: me() } })); };
    B.remove = async (rid, rows) => { const d = load(); if (!ok(d, rid)) throw err('new row violates row-level security policy', '42501'); rows.forEach(r => { d.items = d.items.filter(x => !(x.registre_id === rid && x.kind === r.kind && x.id === String(r.id))); }); save(d); rows.forEach(r => fire({ t: 'i', rid, item: { kind: r.kind, id: String(r.id), data: null } })); };
    B.subscribe = (rid, onItem, onMembers, onUp) => { const s = { rid, onItem, onMembers }; subs.add(s); setTimeout(() => onUp(false), 0); return () => subs.delete(s); };
    return B;
  }

  // ---------- Engine ----------
  const mode = cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase ? 'supabase' : (demo ? 'demo' : null);
  const S = { mode, active: false, status: 'off', user: null, member: null, registre: null, members: [], error: '' };
  const handlers = new Set(), emit = (t, p) => handlers.forEach(f => f(t, p));
  S.on = f => { handlers.add(f); };
  let B = null, snap = new Map(), data = null, unsub = null, pushing = Promise.resolve(), timer = 0;
  const setStatus = s => { if (S.status !== s) { S.status = s; emit('status', s); } };
  const nameOf = uid => { const m = S.members.find(x => x.user_id === uid); return m ? m.name : ''; };
  const saveSnap = () => { try { localStorage.setItem(SNAPKEY, JSON.stringify({ rid: S.registre && S.registre.id, items: [...snap] })); } catch (e) { /* storage full: next start just re-syncs */ } };
  const loadSnap = rid => { try { const s = JSON.parse(localStorage.getItem(SNAPKEY)); return s && s.rid === rid ? new Map(s.items) : null; } catch (e) { return null; } };

  // Restore the session and say where the person stands: signedout / noregistre / pending / ready.
  S.boot = async () => {
    if (!mode) return 'off';
    if (!B) { B = mode === 'supabase' ? supabaseBackend() : demoBackend(); await B.init(); }
    S.user = B.user;
    if (!B.user) return 'signedout';
    try { const m = await B.mine(); S.member = m && m.member; S.registre = m && m.registre; } catch (e) { if (navigator.onLine === false) { setStatus('offline'); return S.registre ? 'ready' : 'signedout'; } throw e; }
    if (!S.member) return 'noregistre';
    return S.member.approved ? 'ready' : 'pending';
  };
  S.signUp = async (email, pw) => { await B.signUp(email, pw); S.user = B.user; };
  S.signIn = async (email, pw) => { await B.signIn(email, pw); S.user = B.user; };
  S.signOut = async () => { S.stop(); await B.signOut(); S.user = S.member = S.registre = null; S.members = []; try { localStorage.removeItem(SNAPKEY); } catch (e) { /* nothing to remove */ } };
  S.create = (name, side, userName) => B.rpc('esengo_create', { p_name: name, p_side: side, p_user_name: userName });
  S.join = (code, side, userName) => B.rpc('esengo_join', { p_code: code, p_side: side, p_user_name: userName });
  S.decide = async (userId, ok) => { await B.rpc('esengo_decide', { p_registre: S.registre.id, p_user: userId, p_ok: ok }); await S.refreshMembers(); };
  S.refreshMembers = async () => { if (!S.registre) return; try { S.members = await B.members(S.registre.id); const mine = S.members.find(x => x.user_id === B.user.id); if (mine) S.member = mine; emit('members'); } catch (e) { /* offline */ } };
  S.isAdmin = () => !!(S.member && S.member.role === 'admin' && S.member.approved);

  // Connect `d` (the app's data object) to the shared registry. `uploadLocal` decides what happens to items that only exist locally.
  S.start = async (d, { uploadLocal } = {}) => {
    data = d; const rid = S.registre.id;
    await S.refreshMembers();
    const remoteRows = await B.items(rid), remote = new Map();
    remoteRows.forEach(r => remote.set(key(r.kind, r.id), canon(r.data)));
    let base = loadSnap(rid), pending;
    const local = flat(data);
    if (base) pending = diff(base, local);                       // reconnecting: what was edited offline since the last sync
    else if (uploadLocal) { pending = diff(remote, local); pending.del = []; }   // first connection and the person chose to send the local registry
    else pending = { up: [], del: [] };
    // Rebuild `data` from the server, then put the offline edits back on top
    KINDS.forEach(k => { data[k] = []; }); data.rel = {};
    remoteRows.forEach(r => applyItem(data, r.kind, r.id, r.data));
    pending.up.forEach(u => applyItem(data, u.kind, u.id, u.data));
    pending.del.forEach(x => applyItem(data, x.kind, x.id, null));
    snap = new Map(remote);
    S.active = true; setStatus('sync');
    unsub = B.subscribe(rid, onRemote, () => S.refreshMembers(), again => { setStatus('live'); if (again) S.resync(); });
    if (pending.up.length || pending.del.length) await S.flush(true);
    saveSnap(); setStatus('live'); emit('loaded');
  };
  S.stop = () => { if (unsub) unsub(); unsub = null; S.active = false; setStatus('off'); };

  function onRemote(ev) {
    const k = key(ev.kind, ev.id), val = ev.data == null ? null : canon(ev.data);
    if ((val === null && !snap.has(k)) || (val !== null && snap.get(k) === val)) return;   // echo of our own change
    if (val === null) snap.delete(k); else snap.set(k, val);
    const before = ev.kind !== 'P' && ev.kind !== 'rel' ? (data[ev.kind] || []).find(x => String(x.id) === String(ev.id)) : null;
    applyItem(data, ev.kind, ev.id, ev.data); saveSnap();
    emit('remote', { kind: ev.kind, id: ev.id, deleted: val === null, by: nameOf(ev.by), label: label(ev.kind, ev.data || before) });
  }
  // After a reconnection: fetch again and apply what we missed
  S.resync = async () => {
    if (!S.active) return;
    try {
      const rows = await B.items(S.registre.id), seen = new Set();
      rows.forEach(r => { const k = key(r.kind, r.id); seen.add(k); onRemote({ kind: r.kind, id: r.id, data: r.data, by: r.updated_by }); });
      [...snap.keys()].filter(k => !seen.has(k)).forEach(k => { const [kind, id] = split(k); if (kind !== 'P') onRemote({ kind, id, data: null }); });   // deleted by someone else while we were away
      await S.flush(true);
    } catch (e) { setStatus('offline'); }
  };

  // Send what changed since the last successful sync (serialized, retried on the next save or when the network returns)
  S.flush = (now) => {
    if (!S.active) return Promise.resolve();
    clearTimeout(timer);
    const run = () => {
      const d = diff(snap, flat(data));
      if (!d.up.length && !d.del.length) return Promise.resolve();
      setStatus('sync');
      return (async () => {
        if (d.up.length) await B.upsert(S.registre.id, d.up);
        if (d.del.length) await B.remove(S.registre.id, d.del);
        d.up.forEach(u => snap.set(key(u.kind, u.id), canon(u.data))); d.del.forEach(x => snap.delete(key(x.kind, x.id)));
        saveSnap(); setStatus('live'); S.error = '';
      })().catch(e => { S.error = e && e.message || 'erreur'; setStatus('offline'); emit('error', e); });
    };
    if (now) { pushing = pushing.then(run); return pushing; }
    timer = setTimeout(() => { pushing = pushing.then(run); }, 250);
    return Promise.resolve();
  };
  S.push = () => S.flush(false);
  window.addEventListener('online', () => { if (S.active) S.resync(); });
  S.helpers = { canon, flat, diff, applyItem };
  window.ESync = S;
})();
