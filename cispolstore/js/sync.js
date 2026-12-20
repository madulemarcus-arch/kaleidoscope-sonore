// Multi-device sync. The whole data set is encrypted on the phone (AES-GCM, key derived from a
// passphrase) and stored as one opaque row in the user's own Supabase project (see sync/supabase.sql).
// Devices merge record by record against the last synced snapshot (three-way merge), so offline edits
// made on several phones are combined instead of overwritten.
(() => {
  'use strict';
  const App = window.App, $ = App.$, esc = App.esc;
  const CKEY = 'cispolstore-sync';
  const COLL = ['clients', 'products', 'moves', 'suppliers', 'technicians', 'penalties', 'deliveries', 'invoices', 'payments', 'installs', 'expenses', 'purchases', 'deposits', 'slpays', 'slmail', 'quotes', 'proformas', 'contracts', 'letters', 'cmodels', 'counts', 'orders', 'caisse', 'closings', 'mcloses', 'devices', 'log'];
  const SHARED = ['company', 'rate', 'period', 'grace', 'msgs', 'plans', 'users', 'rates', 'instFromCash', 'subFromCash', 'goal', 'goalSubs', 'budgets', 'campaigns', 'leadDays', 'marginTarget', 'gmail']; // PIN, theme and auto-lock stay per device
  const js = JSON.stringify;

  let cfg = null; try { cfg = JSON.parse(localStorage.getItem(CKEY)); } catch (e) {}
  const saveCfg = () => { try { localStorage.setItem(CKEY, js(cfg)); } catch (e) {} };
  const S = App.sync = { status: cfg ? 'idle' : 'off', error: '', summary: '' };
  App.syncConfigured = () => !!cfg;

  // ---------- Crypto ----------
  const te = new TextEncoder(), td = new TextDecoder();
  const toB64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const derive = async (ws, pass) => {
    const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: te.encode('cispolstore:' + ws), iterations: 200000, hash: 'SHA-256' }, base, 512));
    return { key: toB64(bits.slice(0, 32)), token: [...bits.slice(32)].map(b => b.toString(16).padStart(2, '0')).join('') };
  };
  const aes = k => crypto.subtle.importKey('raw', fromB64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const seal = async (obj, key) => {
    const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(key || cfg.key), te.encode(js(obj))));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return toB64(out);
  };
  const open = async blob => { const u = fromB64(blob); return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, await aes(cfg.key), u.slice(12)))); };

  // ---------- Server calls ----------
  const rpc = async (fn, body) => {
    const h = { 'Content-Type': 'application/json', apikey: cfg.anon };
    if (cfg.anon.startsWith('eyJ')) h.Authorization = 'Bearer ' + cfg.anon;
    const r = await fetch(cfg.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: h, body: js(body) });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
    if (!r.ok) { const m = (j && (j.message || j.hint)) || t.slice(0, 160) || ('HTTP ' + r.status); const e = new Error(m); e.forbidden = /forbidden/.test(m); e.missing = r.status === 404; throw e; }
    return j;
  };
  const auth = () => ({ p_ws: cfg.ws, p_token: cfg.token });

  // ---------- Shared snapshot & merge ----------
  const keyOf = (name, x) => name === 'log' ? x.ts + '|' + x.clientId + '|' + x.text : x.id;
  const order = (name, a) => a.slice().sort((x, y) => ((x.ts || 0) - (y.ts || 0)) || String(keyOf(name, x)).localeCompare(String(keyOf(name, y))));
  const shared = d => {
    const o = {}; COLL.forEach(k => { o[k] = order(k, d[k] || []); });
    o.settings = {}; SHARED.forEach(k => { o.settings[k] = d.settings[k]; }); o.settings.invSeq = d.settings.invSeq || {}; o.settings.clientSeq = d.settings.clientSeq || 0;
    return o;
  };
  const canon = s => js(s);

  // Both sides changed the same record: keep remote, then re-apply the fields this device changed
  const conflict = (name, b, l, r) => {
    const o = { ...r };
    new Set([...Object.keys(l), ...Object.keys(b)]).forEach(k => { if (js(l[k]) !== js(b[k])) o[k] = l[k]; });
    if (name === 'products' && Number.isFinite(l.qty) && Number.isFinite(b.qty) && Number.isFinite(r.qty)) o.qty = Math.round((r.qty + (l.qty - b.qty)) * 1000) / 1000; // stock: add both devices' movements
    return o;
  };
  const mergeColl = (name, b, l, r, first) => {
    const mk = a => new Map((a || []).map(x => [keyOf(name, x), x])), mb = mk(b), ml = mk(l), mr = mk(r), out = [];
    for (const k of new Set([...mr.keys(), ...ml.keys(), ...mb.keys()])) {
      const eb = mb.get(k), el = ml.get(k), er = mr.get(k), sb = eb && js(eb), sl = el && js(el), sr = er && js(er);
      if (el && er) {
        if (sl === sr) out.push(el);
        else if (!eb) out.push(first ? er : el);           // new on both sides with different content
        else if (sr === sb) out.push(el);                  // only this device changed it
        else if (sl === sb) out.push(er);                  // only the other device changed it
        else out.push(conflict(name, eb, el, er));
      } else if (el) { if (!eb || sl !== sb) out.push(el); }   // new here, or edited here while deleted elsewhere
      else if (er) { if (!eb || sr !== sb) out.push(er); }     // new there, or edited there while deleted here
    }
    return order(name, out);
  };
  const mergeAll = (b, l, r, first) => {
    const o = { settings: {} };
    COLL.forEach(k => { o[k] = mergeColl(k, b && b[k], l[k], r[k], first); });
    SHARED.forEach(k => { const sb = b && js(b.settings[k]), sl = js(l.settings[k]), sr = js(r.settings[k]); o.settings[k] = sl === sr ? l.settings[k] : first ? r.settings[k] : sl === sb ? r.settings[k] : l.settings[k]; });
    o.settings.clientSeq = Math.max(l.settings.clientSeq || 0, r.settings.clientSeq || 0);
    o.settings.invSeq = { ...(r.settings.invSeq || {}) }; Object.entries(l.settings.invSeq || {}).forEach(([y, n]) => { o.settings.invSeq[y] = Math.max(n, o.settings.invSeq[y] || 0); });
    return o;
  };
  const apply = m => { const db = App.db; COLL.forEach(k => { db[k] = m[k]; }); Object.assign(db.settings, m.settings); if (App.auditReset) App.auditReset(); };

  // Two devices can issue the same invoice number / client code while offline: renumber the later one
  const fixDuplicates = () => {
    const db = App.db; let n = 0;
    const seen = new Map();
    order('invoices', db.invoices).forEach(i => { if (seen.has(i.number) && seen.get(i.number) !== i.id) { const old = i.number; i.number = App.nextInvNumber((i.date || App.today()).slice(0, 4)); App.log(i.clientId, `Facture ${old} renumérotée ${i.number} (doublon entre appareils)`); n++; } else seen.set(i.number, i.id); });
    const codes = new Map();
    order('clients', db.clients).forEach(c => { if (codes.has(c.code) && codes.get(c.code) !== c.id) { c.code = App.nextClientCode(); n++; } else codes.set(c.code, c.id); });
    return n;
  };

  // ---------- Devices: who is connected, and revoking a lost phone ----------
  // Each device is a record of the shared data (id kept on the phone, never exported). The manager can revoke one: the next time that phone synchronises it
  // sees it was revoked, tells the others it was wiped, and erases its own data. A phone that never goes online again is not reached (see the manager's screen).
  const DEVK = 'cispol.devid';
  const devId = () => { try { let v = localStorage.getItem(DEVK); if (!v) { v = App.uid(); localStorage.setItem(DEVK, v); } return v; } catch (e) { return 'x'; } };
  const guessName = () => { const u = navigator.userAgent || '', m = /Android[^;]*;\s*([^)]+?)\s*(?:Build|\))/.exec(u), os = /iPhone|iPad/.test(u) ? 'iPhone' : m ? m[1] : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'Appareil';
    const who = App.me && App.me() ? App.me().name : ''; return os + (who && who !== 'Administrateur' ? ' · ' + who : ''); };
  App.devices = () => (App.db.devices = App.db.devices || []);
  // how many phones are connected (seen in the last 24 h) and up to date (running the newest version known among the devices)
  const bnum = b => +String(b || '').replace(/\D/g, '') || 0;
  App.devStats = () => {
    const all = App.devices(), l = all.filter(d => !d.revoked), now = Date.now(), latest = Math.max(bnum(App.BUILD), ...l.map(d => bnum(d.build)));
    const upToDate = l.filter(d => bnum(d.build) === latest).length;
    return { total: l.length, revoked: all.length - l.length, active: l.filter(d => now - (d.seen || 0) < 24 * 3600e3).length, upToDate, late: l.length - upToDate, unknown: l.filter(d => !d.build).length, latest: 'v' + latest };
  };
  const ensureSelf = () => { const l = App.devices(), id = devId(); let d = l.find(x => x.id === id), ch = false;
    if (!d) { d = { id, name: guessName(), first: Date.now(), seen: Date.now(), revoked: 0, build: App.BUILD }; l.push(d); ch = true; }
    else { if (d.build !== App.BUILD) { d.build = App.BUILD; ch = true; } if (Date.now() - (d.seen || 0) > 6 * 3600e3) { d.seen = Date.now(); ch = true; } }
    return ch; };
  App.wipeDevice = () => {   // erase everything of this app on this phone, keep only the device id (so a revoked phone stays revoked)
    cfg = null; window.__wiped = true; App.save = () => {}; App.afterSave = () => {};
    try { if (window.__enc) { window.__enc.on = false; } } catch (e) {}
    try { Object.keys(localStorage).filter(k => /^cispol/.test(k) && k !== DEVK).forEach(k => Storage.prototype.removeItem.call(localStorage, k)); } catch (e) {}
    try { indexedDB.deleteDatabase('cispolstore'); } catch (e) {}
    document.body.innerHTML = '<div style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;background:#0c2542;color:#fff;font-family:sans-serif"><div style="font-size:42px">🔒</div><h1 style="font-size:22px">Appareil révoqué</h1><p style="max-width:320px">Le gérant a révoqué cet appareil. Les données de l\'application ont été effacées de ce téléphone.</p><button style="padding:12px 22px;border:0;border-radius:12px;font-size:16px" onclick="location.reload()">Fermer</button></div>';
  };
  // called by the sync engine with what the server holds: if this phone was revoked, say it was wiped (best effort) and erase it
  const revokedCheck = async (remote, version) => {
    const mine = (remote.devices || []).find(d => d.id === devId()); if (!mine || !mine.revoked) return false;
    try { mine.wiped = Date.now(); await rpc('cispol_push', { ...auth(), p_blob: await seal(remote), p_base: version }); } catch (e) {}
    App.wipeDevice(); return true;
  };

  // ---------- Sync engine ----------
  let busy = false, applying = false, dirty = true, timer = null;
  const ICONS = { off: ['☁️', 'Synchronisation non configurée'], idle: ['☁️', 'Synchronisé'], busy: ['🔄', 'Synchronisation…'], error: ['⚠️', 'Erreur de synchronisation'], offline: ['📴', 'Hors connexion'] };
  const setStatus = (st, err = '') => {
    S.status = st; S.error = err;
    const b = $('syncBtn'); if (!b) return;
    b.textContent = ICONS[st][0]; b.title = ICONS[st][1] + (err ? ' : ' + err : ''); b.style.opacity = st === 'off' ? .45 : 1;
  };
  S.last = () => (cfg && cfg.last) || 0;

  S.now = async () => {
    if (!cfg || busy) return S.summary;
    busy = true; setStatus('busy'); let changed = false;
    try {
      if (ensureSelf()) dirty = true;
      if (!navigator.onLine) { const e = new Error('Pas de connexion internet'); e.offline = true; throw e; }
      for (let attempt = 0; attempt < 4; attempt++) {
        const head = await rpc('cispol_head', auth());
        if (head.exists && !dirty && head.version === cfg.version) { S.summary = 'Déjà à jour'; break; } // nothing new on either side
        let remote = null, version = 0;
        if (head.exists) { const r = await rpc('cispol_pull', auth()); remote = await open(r.blob); version = r.version; }
        if (remote && await revokedCheck(remote, version)) return 'Appareil révoqué';   // nothing of this phone is sent, everything is erased
        const local = shared(App.db);
        if (remote) {
          const merged = mergeAll(cfg.base ? JSON.parse(cfg.base) : null, local, remote, !cfg.base);
          if (canon(merged) !== canon(local)) { applying = true; try { apply(merged); fixDuplicates(); App.save(); } finally { applying = false; } changed = true; }
        }
        const now = shared(App.db);
        if (remote && canon(now) === canon(remote)) { cfg.version = version; cfg.base = canon(now); S.summary = changed ? 'Données reçues' : 'Déjà à jour'; dirty = false; break; }
        const res = await rpc('cispol_push', { ...auth(), p_blob: await seal(now), p_base: version });
        if (res.ok) { cfg.version = res.version; cfg.base = canon(now); dirty = false; S.summary = changed ? 'Échangé avec les autres appareils' : 'Envoyé'; break; }
        if (attempt === 3) throw new Error('Un autre appareil synchronise en même temps, réessayez');
      }
      cfg.last = Date.now(); saveCfg(); S.forbidden = false; setStatus('idle');
      if (changed && !App.locked && !document.getElementById('dlg').open) App.refresh();
      else if (App.state.view === 'settings' && !document.getElementById('dlg').open) App.refresh();
    } catch (e) {
      S.forbidden = !!e.forbidden;
      setStatus(e.offline || !navigator.onLine ? 'offline' : 'error', e.forbidden ? 'phrase secrète incorrecte ou changée' : e.message);
      S.summary = ICONS[S.status][1] + (S.error ? ' : ' + S.error : '');
    } finally { busy = false; }
    return S.summary;
  };
  const schedule = ms => { if (!cfg) return; clearTimeout(timer); timer = setTimeout(() => S.now(), ms); };
  App.afterSave = () => { if (cfg && !applying) { dirty = true; schedule(4000); } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(600); });
  window.addEventListener('online', () => schedule(600));
  setInterval(() => { if (cfg && !document.hidden) { schedule(10); } }, 90000);

  // ---------- Connect / disconnect ----------
  S.connect = async ({ url, anon, ws, pass }) => {
    url = url.trim().replace(/\/+$/, ''); if (!/^https?:\/\//.test(url)) url = 'https://' + url;
    ws = ws.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!ws) throw new Error("Nom d'espace invalide");
    if (pass.length < 8) throw new Error('La phrase secrète doit contenir au moins 8 caractères');
    const keys = await derive(ws, pass), prev = cfg;
    cfg = { url, anon: anon.trim(), ws, key: keys.key, token: keys.token, base: null, version: 0, last: 0 };
    try { await rpc('cispol_head', auth()); }
    catch (e) { cfg = prev; if (e.forbidden) throw new Error('Cet espace existe déjà avec une autre phrase secrète'); if (e.missing) throw new Error("Le script SQL n'a pas été exécuté dans Supabase"); throw new Error(e.message === 'Failed to fetch' ? "Impossible de joindre l'adresse Supabase" : e.message); }
    saveCfg(); dirty = true; setStatus('idle');
    return S.now();
  };
  S.disconnect = () => { cfg = null; try { localStorage.removeItem(CKEY); } catch (e) {} setStatus('off'); S.summary = ''; };

  // ---------- Changing the passphrase ----------
  // The manager picks a new passphrase: the server replaces the access token and the data re-encrypted with the new key in one step (cispol_rekey, see sync/supabase.sql).
  // The other phones are then refused ("phrase secrète incorrecte ou changée") until someone types the new passphrase on each of them (S.repass).
  // A phone that only knows the old passphrase can no longer read or write anything.
  // opts.stored: the old passphrase is unknown (never noted): this phone is already connected, so its stored access key proves the right to change it (the caller asks for the manager's PIN first)
  S.rekey = async (oldPass, newPass, opts = {}) => {
    if (!cfg) throw new Error('Synchronisation non configurée');
    if (newPass.length < 8) throw new Error('La nouvelle phrase doit contenir au moins 8 caractères');
    if (!opts.stored && newPass === oldPass) throw new Error("La nouvelle phrase doit être différente de l'ancienne");
    if (!opts.stored && (await derive(cfg.ws, oldPass)).token !== cfg.token) throw new Error("L'ancienne phrase secrète est incorrecte");
    const sum = await S.now();                                           // freshest data first (and a revoked phone stops here)
    if (S.status !== 'idle') throw new Error(S.error || sum || 'Synchronisez d\'abord cet appareil');
    if (!cfg) throw new Error('Appareil révoqué');
    const nk = await derive(cfg.ws, newPass);
    busy = true;
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        const now = shared(App.db);
        let res;
        try { res = await rpc('cispol_rekey', { p_ws: cfg.ws, p_old_token: cfg.token, p_new_token: nk.token, p_blob: await seal(now, nk.key), p_base: cfg.version }); }
        catch (e) {
          if (e.missing) throw new Error('Le script SQL de Supabase doit être mis à jour : copiez-le (bouton « Copier le script SQL ») et exécutez-le dans SQL Editor');
          if (e.forbidden) throw new Error("L'ancienne phrase est refusée : elle a peut-être déjà été changée");
          throw e;
        }
        if (res.ok) {
          cfg.key = nk.key; cfg.token = nk.token; cfg.version = res.version; cfg.base = canon(now); cfg.last = Date.now(); saveCfg(); dirty = false; S.forbidden = false; setStatus('idle');
          if (App.secLog) App.secLog(opts.stored ? 'a changé la phrase secrète de synchronisation sans l\'ancienne (confirmé par le code PIN)' : 'a changé la phrase secrète de synchronisation');
          return 'Phrase secrète changée';
        }
        busy = false; const r = await S.now(); busy = true;                 // another phone sent something in the meantime: merge it and try again
        if (S.status !== 'idle') throw new Error(S.error || r);
      }
      throw new Error('Un autre appareil synchronise en même temps, réessayez');
    } finally { busy = false; }
  };
  // asks the manager's PIN again (3 wrong codes: waiting time that doubles); without any PIN on this device, a plain confirmation
  const RKF = 'cispol.rkfail', tmx = n => n >= 60 ? `${Math.floor(n / 60)} min ${String(n % 60).padStart(2, '0')} s` : `${n} s`;
  const rkGet = () => { try { return JSON.parse(localStorage.getItem(RKF)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } };
  const rkSet = o => { try { if (o) localStorage.setItem(RKF, js(o)); else localStorage.removeItem(RKF); } catch (e) {} };
  const pinHolders = () => App.multi && App.multi() ? App.users().filter(u => u.role === 'admin' && u.active !== false && u.pin) : (App.db.settings.pin ? [{ name: 'Administrateur', pin: App.db.settings.pin }] : []);
  const confirmPin = what => new Promise(res => {
    if (!pinHolders().length) return res(App.confirm(`Aucun code PIN n'est défini sur cet appareil. ${what}`));
    let d = $('rkdlg'); if (!d) { d = document.createElement('dialog'); d.id = 'rkdlg'; document.body.appendChild(d); }
    d.innerHTML = `<form method="dialog"><h3>Confirmez avec votre code PIN</h3><p>${esc(what)}</p>
      <div class="fld"><label class="l" for="rk_pin">Code PIN de l'administrateur</label><input id="rk_pin" type="password" inputmode="numeric" maxlength="8" autocomplete="off"></div><p class="warn" id="rk_msg"></p>
      <div class="end"><button type="button" class="btn sec" id="rk_no">Annuler</button><button class="btn" id="rk_ok">Confirmer</button></div></form>`;
    const msg = t => { $('rk_msg').textContent = t; }; let done = false; const fin = v => { if (!done) { done = true; res(v); } };
    d.addEventListener('close', () => fin(false), { once: true });
    $('rk_no').onclick = () => d.close();
    d.querySelector('form').onsubmit = async e => { e.preventDefault();
      const f = rkGet(), left = Math.ceil((f.until - Date.now()) / 1000); if (left > 0) return msg(`Trop d'essais : patientez ${tmx(left)}`);
      const pin = $('rk_pin').value; if (!pin) return; let ok = false;
      for (const u of pinHolders()) if (await App.hash(u.pin.salt + pin) === u.pin.hash) { ok = true; break; }
      if (!ok) { const n = f.n + 1; rkSet({ n, until: n >= 3 ? Date.now() + Math.min(3600, 30 * 2 ** (n - 3)) * 1000 : 0 }); if (App.secLog) App.secLog(`Code PIN incorrect lors du changement de la phrase secrète (essai ${n})`, { fail: 1 }); $('rk_pin').value = ''; return msg(n < 3 ? `Code incorrect (${3 - n} essai(s) avant blocage)` : 'Trop d\'essais : patientez un moment'); }
      rkSet(null); fin(true); d.close(); };
    d.showModal(); setTimeout(() => $('rk_pin') && $('rk_pin').focus(), 50);
  });
  // On another phone: type the new passphrase (the Supabase address, key and space name stay the same)
  S.repass = async pass => {
    if (!cfg) throw new Error('Synchronisation non configurée');
    const nk = await derive(cfg.ws, pass), prev = { ...cfg };
    cfg.key = nk.key; cfg.token = nk.token;
    try { await rpc('cispol_head', auth()); }
    catch (e) { cfg = prev; throw new Error(e.forbidden ? 'Phrase secrète incorrecte' : e.message === 'Failed to fetch' ? "Impossible de joindre l'adresse Supabase" : e.message); }
    saveCfg(); dirty = true; S.forbidden = false; setStatus('idle');
    return S.now();
  };

  // ---------- Settings screen ----------
  const SQL_URL = 'sync/supabase.sql';
  App.syncCard = () => {
    const when = cfg && cfg.last ? new Date(cfg.last).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'jamais';
    const st = { off: 'Non configurée', idle: 'Active', busy: 'En cours…', error: 'Erreur', offline: 'Hors connexion' }[S.status];
    const cls = { idle: 'ok', error: 'bad', offline: 'warn' }[S.status] || '';
    const row = (t, s, b) => `<div class="item"><div class="grow"><b>${t}</b><small style="white-space:normal">${s}</small></div>${b || ''}</div>`;
    return `<h2 class="sec">Synchronisation entre appareils</h2><div class="list">
      ${row('État', `<b class="${cls}">${st}</b>${S.error ? ' · ' + esc(S.error) : ''}${cfg ? `<br>Espace « ${esc(cfg.ws)} » · dernière synchronisation : ${when}` : '<br>Utilisez la même application sur plusieurs téléphones ou ordinateurs.'}`, cfg ? '<button class="btn sm" data-act="syncnow">Synchroniser</button>' : '<button class="btn sm" data-act="syncsetup">Configurer</button>')}
      ${cfg && S.forbidden ? row('⚠️ Phrase changée ?', 'Cet appareil n\'est plus accepté : la phrase secrète a probablement été changée. Saisissez la nouvelle (la même URL, la même clé et le même nom d\'espace).', '<button class="btn sm" data-act="syncrepass">Saisir la nouvelle</button>') : ''}
      ${cfg ? row('Appareils connectés', (() => { const v = App.devStats(), n = (t, c) => `<span style="font-weight:700${c ? ';color:var(--' + c + ')' : ''}">${t}</span>`; return `${n(v.total)} autorisé(s) · ${n(v.active)} vu(s) dans les dernières 24 h<br>${n(v.upToDate + ' à jour (' + v.latest + ')', 'ok')}${v.late ? ' · ' + n(v.late + ' à mettre à jour', 'warn') : ''}${v.revoked ? ' · ' + v.revoked + ' révoqué(s)' : ''}`; })(), '<button class="btn sm sec" data-act="syncdev">Gérer</button>') : ''}
      ${cfg ? row('Phrase secrète', 'À changer si elle a été vue par quelqu\'un qui ne doit plus accéder aux données (téléphone perdu, employé parti).', '<button class="btn sm sec" data-act="syncpass">Changer</button>') : ''}
      ${cfg ? row('Réglages', 'Données chiffrées avant l\'envoi. Chaque appareil garde son propre PIN.', '<button class="btn sm sec" data-act="syncshow">Afficher les paramètres</button><button class="btn sm del" data-act="syncoff">Déconnecter</button>') : ''}</div>`;
  };
  const ago = t => { if (!t) return 'jamais'; const m = Math.round((Date.now() - t) / 60000); return m < 2 ? 'à l\'instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`; };
  App.actions.syncdev = () => {
    const me = devId(), l = App.devices().slice().sort((a, b) => (b.seen || 0) - (a.seen || 0));
    const row = d => { const st = d.revoked ? (d.wiped ? `<span class="pill bad">Effacé le ${new Date(d.wiped).toLocaleDateString('fr-FR')}</span>` : '<span class="pill warn">Révoqué : sera effacé au prochain passage en ligne</span>') : '<span class="pill ok">Autorisé</span>';
      const acts = d.id === me ? '' : d.revoked ? (d.wiped ? '' : `<button class="btn sm sec" data-act="syncrestore" data-id="${d.id}">Rétablir</button>`) : `<button class="btn sm del" data-act="syncrevoke" data-id="${d.id}">Révoquer</button>`;
      const vs = App.devStats(), vp = d.revoked ? '' : !d.build ? '<span class="pill warn">Version inconnue · à mettre à jour</span>' : bnum(d.build) === bnum(vs.latest) ? `<span class="pill ok">${esc(d.build)} · à jour</span>` : `<span class="pill warn">${esc(d.build)} · à mettre à jour</span>`;
      return `<div class="card" style="margin:0 0 8px"><div class="spread"><b>${esc(d.name)}${d.id === me ? ' <small class="mut">(cet appareil)</small>' : ''}</b>${st}</div>${vp ? `<div style="margin:6px 0 0">${vp}</div>` : ''}<div class="mut" style="font-size:13px;margin:4px 0">Vu ${ago(d.seen)} · ajouté le ${new Date(d.first || 0).toLocaleDateString('fr-FR')}</div><div class="bar"><button class="btn sm sec" data-act="syncrename" data-id="${d.id}">Renommer</button>${acts}</div></div>`; };
    const vs0 = App.devStats();
    App.modal('Appareils connectés', `<div class="card" style="margin:0 0 10px"><div class="grid"><div class="stat"><small>Autorisés</small><b>${vs0.total}</b></div><div class="stat"><small>Vus dans les 24 h</small><b>${vs0.active}</b></div><div class="stat"><small>À jour (${vs0.latest})</small><b class="ok">${vs0.upToDate}</b></div><div class="stat"><small>À mettre à jour</small><b class="${vs0.late ? 'bad' : 'ok'}">${vs0.late}</b></div></div></div>${l.map(row).join('') || '<p class="mut">Aucun appareil enregistré.</p>'}
      <p class="mut" style="font-size:13px">Téléphone perdu ou volé : touchez <b>Révoquer</b>. Dès qu'il se reconnecte à internet, il efface ses données et plus rien n'est envoyé. <b>S'il reste hors connexion, il n'est pas atteint</b> : gardez alors le chiffrement par mot de passe activé sur chaque téléphone, et changez les codes PIN des profils concernés.</p>
      <p class="mut" style="font-size:13px">Tous les téléphones doivent être à jour pour que la révocation soit transmise.</p>`);
  };
  App.actions.syncrevoke = d => { const x = App.devices().find(v => v.id === d.id); if (!x || x.id === devId()) return;
    if (!App.confirm(`Révoquer « ${x.name} » ? Ses données seront effacées dès qu'il se reconnectera à internet.`)) return;
    x.revoked = Date.now(); x.by = (App.me() || {}).name || ''; if (App.secLog) App.secLog(`a révoqué l'appareil « ${x.name} »`); App.save(); App.actions.syncdev(); S.now(); };
  App.actions.syncrestore = d => { const x = App.devices().find(v => v.id === d.id); if (!x || x.wiped) return; x.revoked = 0; if (App.secLog) App.secLog(`a rétabli l'appareil « ${x.name} »`); App.save(); App.actions.syncdev(); S.now(); };
  App.actions.syncrename = d => { const x = App.devices().find(v => v.id === d.id); if (!x) return; const n = (window.prompt("Nom de l'appareil :", x.name) || '').trim(); if (!n) return; x.name = n.slice(0, 40); App.save(); App.actions.syncdev(); };
  App.actions.syncnow = async () => { App.toast('Synchronisation…'); App.toast(await S.now()); };
  // show what is needed to connect another device (the passphrase is never stored, so it cannot be shown)
  App.actions.syncshow = () => {
    if (!cfg) return;
    const row = (label, id, v) => `<label class="l" for="${id}">${label}</label><div class="bar"><input id="${id}" value="${esc(v)}" readonly style="flex:1" onclick="this.select()"><button type="button" class="btn sm sec" data-copy="${id}">Copier</button></div>`;
    App.modal('Paramètres de synchronisation',
      `<p class="mut" style="font-size:13px;margin-top:0">À saisir à l'identique sur chaque autre appareil (CISPOLstore Manager ou WiFi Zone Manager), avec votre phrase secrète.</p>
       ${row('URL du projet Supabase', 'sh_url', cfg.url)}${row('Clé publique (anon / publishable)', 'sh_anon', cfg.anon)}${row("Nom de l'espace", 'sh_ws', cfg.ws)}
       <p class="warn" style="font-size:13px">🔑 La <b>phrase secrète</b> n'est enregistrée nulle part : elle ne peut pas être affichée. Utilisez celle que vous avez notée.</p>
       <p class="mut" style="font-size:13px">Pour WiFi Zone Manager, gardez la même URL et la même clé, mais utilisez le nom d'espace <b>wifizone</b>.</p>`);
    document.querySelectorAll('#dlg [data-copy]').forEach(b => { b.onclick = () => { const el = $(b.dataset.copy); el.select(); try { navigator.clipboard.writeText(el.value).then(() => App.toast('Copié'), () => App.toast('Copiez le texte sélectionné')); } catch (e) { App.toast('Copiez le texte sélectionné'); } }; });
  };
  App.actions.syncoff = () => { if (App.confirm("Déconnecter la synchronisation ? Les données restent sur cet appareil.")) { S.disconnect(); App.refresh(); } };
  App.actions.syncsql = () => { fetch(SQL_URL).then(r => r.text()).then(t => { try { navigator.clipboard.writeText(t); App.toast('Script SQL copié'); } catch (e) { App.toast('Copie impossible'); } }).catch(() => App.toast('Script indisponible')); };
  App.actions.syncpass = () => {
    if (!cfg) return; const F = App.f;
    App.modal('Changer la phrase secrète',
      `<div class="card" style="font-size:14px"><b>Avant de commencer</b><ul style="margin:6px 0 0;padding-left:18px">
        <li>Révoquez d'abord le téléphone perdu (« Appareils connectés »).</li>
        <li>Une mise à jour du script SQL de Supabase est nécessaire une fois : <button type="button" class="btn sm sec" data-act="syncsql">📋 Copier le script SQL</button>, puis SQL Editor → collez → Run.</li>
        <li>Ensuite <b>chaque autre téléphone</b> sera refusé jusqu'à ce que vous y saisissiez la nouvelle phrase (Paramètres → Synchronisation entre appareils → « Saisir la nouvelle »).</li></ul></div>
       <div id="f_opw"><label class="l" for="f_op">Ancienne phrase secrète</label><input id="f_op" type="password" autocomplete="off"></div>
       <label class="l" style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" id="f_unk" style="width:auto;margin-top:3px"><span>Je ne connais pas l'ancienne phrase. Ce téléphone est déjà connecté : je confirme avec mon code PIN.</span></label>
       <label class="l" for="f_np">Nouvelle phrase secrète (8 caractères minimum)</label><input id="f_np" type="password" autocomplete="off">
       <label class="l" for="f_np2">Répétez la nouvelle phrase</label><input id="f_np2" type="password" autocomplete="off">
       <p class="warn" style="font-size:13px">🔑 <b>Notez la nouvelle phrase</b> : elle ne peut pas être récupérée. Le nom de l'espace ne change pas.</p>
       <p id="f_msg" class="warn"></p>`,
      () => {
        const msg = $('f_msg'), btn = $('dok'), unk = $('f_unk').checked; msg.textContent = '';
        if ($('f_np').value !== $('f_np2').value) { msg.textContent = 'Les deux nouvelles phrases ne sont pas identiques'; return false; }
        if ($('f_np').value.length < 8) { msg.textContent = 'La nouvelle phrase doit contenir au moins 8 caractères'; return false; }
        btn.disabled = true; btn.textContent = 'Changement…';
        (unk ? confirmPin('Changer la phrase secrète sans connaître l\'ancienne. Seul ce téléphone, déjà connecté, peut le faire.').then(ok => { if (!ok) throw new Error('Changement annulé'); return S.rekey('', $('f_np').value, { stored: true }); }) : S.rekey($('f_op').value, $('f_np').value))
          .then(r => { App.close(); App.toast(r); App.refresh(); })
          .catch(e => { msg.textContent = e.message; btn.disabled = false; btn.textContent = 'Changer'; });
        return false;
      }, 'Changer');
    const unkBox = $('f_unk'); if (unkBox) unkBox.onchange = () => { $('f_opw').hidden = unkBox.checked; };
  };
  App.actions.syncrepass = () => {
    if (!cfg) return;
    App.modal('Saisir la nouvelle phrase secrète',
      `<p class="mut" style="margin-top:0">La phrase secrète de cet espace a été changée. Saisissez la nouvelle : les données de ce téléphone sont gardées et fusionnées avec les autres.</p>
       <label class="l" for="f_np">Nouvelle phrase secrète</label><input id="f_np" type="password" autocomplete="off"><p id="f_msg" class="warn"></p>`,
      () => {
        const msg = $('f_msg'), btn = $('dok'); msg.textContent = ''; btn.disabled = true; btn.textContent = 'Vérification…';
        S.repass($('f_np').value).then(r => { App.close(); App.toast('Phrase acceptée : ' + r); App.refresh(); })
          .catch(e => { msg.textContent = e.message; btn.disabled = false; btn.textContent = 'Valider'; });
        return false;
      }, 'Valider');
  };
  App.actions.syncsetup = () => {
    const F = App.f;
    App.modal('Synchronisation',
      `<div class="card" style="font-size:14px"><b>À faire une seule fois (5 minutes)</b>
        <ol style="margin:8px 0 0;padding-left:18px">
          <li>Créez un compte gratuit sur <b>supabase.com</b>, puis un nouveau projet.</li>
          <li>Menu <b>SQL Editor</b> → New query → collez le script ci-dessous → <b>Run</b>.</li>
          <li>Menu <b>Project Settings → API</b> : copiez l'<b>URL du projet</b> et la clé <b>anon / publishable</b>.</li>
          <li>Saisissez-les ici avec un nom d'espace et une phrase secrète. Sur chaque autre appareil, saisissez <b>exactement les mêmes 4 valeurs</b>.</li></ol>
        <div class="bar"><button type="button" class="btn sm sec" data-act="syncsql">📋 Copier le script SQL</button></div></div>
       ${F.text('f_url', 'URL du projet Supabase', cfg ? cfg.url : '', 'placeholder="https://xxxx.supabase.co" autocapitalize="none" autocomplete="off"')}
       ${F.text('f_anon', 'Clé publique (anon / publishable)', cfg ? cfg.anon : '', 'autocapitalize="none" autocomplete="off"')}
       ${F.text('f_ws', "Nom de l'espace", cfg ? cfg.ws : 'cispolstore', 'autocapitalize="none" autocomplete="off"')}
       <label class="l" for="f_pass">Phrase secrète (8 caractères minimum)</label><input id="f_pass" type="password" autocomplete="off">
       <p class="mut" style="font-size:13px">Les données sont chiffrées avec cette phrase avant l'envoi : sans elle, personne (même Supabase) ne peut les lire. <b>Notez-la</b> : elle ne peut pas être récupérée.</p>
       <p id="f_msg" class="warn"></p>`,
      () => {
        const msg = $('f_msg'), btn = $('dok'); msg.textContent = ''; btn.disabled = true; btn.textContent = 'Connexion…';
        S.connect({ url: App.v('f_url'), anon: App.v('f_anon'), ws: App.v('f_ws'), pass: $('f_pass').value }).then(r => { App.close(); App.toast('Synchronisation activée : ' + r); App.refresh(); })
          .catch(e => { msg.textContent = e.message; btn.disabled = false; btn.textContent = 'Connecter'; });
        return false;
      }, 'Connecter');
  };

  // Header cloud button
  const btn = $('syncBtn');
  if (btn) { setStatus(S.status); btn.onclick = () => { if (!cfg) App.go('settings'); else App.actions.syncnow(); }; }
  if (cfg) schedule(1500);
})();
