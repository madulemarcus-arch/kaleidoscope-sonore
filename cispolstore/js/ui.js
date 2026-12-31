// UI shell: toast, modal, form helpers, router, theme, PIN lock, global search, quick actions.
(() => {
  'use strict';
  const App = window.App, $ = App.$, esc = App.esc;
  const dbs = () => App.db.settings;

  // ---------- Toast ----------
  let tt;
  App.toast = msg => {
    let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 2800);
  };

  // ---------- Modal ----------
  const dlg = $('dlg');
  App.modal = (title, body, onOk, okLabel = 'Enregistrer') => {
    dlg.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3>${body}<div class="end"><button type="button" class="btn sec" id="dcancel">${onOk ? 'Annuler' : 'Fermer'}</button>${onOk ? `<button class="btn" id="dok">${okLabel}</button>` : ''}</div></form>`;
    $('dcancel').onclick = () => dlg.close();
    if (onOk) dlg.querySelector('form').onsubmit = e => { e.preventDefault(); if (onOk() !== false) dlg.close(); };
    else dlg.querySelector('form').onsubmit = e => e.preventDefault();
    if (!dlg.open) dlg.showModal();
  };
  App.close = () => { if (dlg.open) dlg.close(); };
  App.confirm = msg => window.confirm(msg);

  // ---------- Form helpers ----------
  App.opts = (list, sel) => list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  // collapsible section: closed by default, and it stays as the user left it when the screen redraws
  const folds = {};
  document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('fold')) folds[e.target.dataset.fold] = e.target.open; }, true);
  App.foldOpen = id => { folds[id] = true; };
  App.fold = (id, title, body) => `<details class="fold" data-fold="${id}"${folds[id] ? ' open' : ''}><summary>${title}</summary>${body}</details>`;
  App.f = {
    text: (id, label, val = '', x = '') => `<div class="fld"><label class="l" for="${id}">${label}</label><input id="${id}" value="${esc(val)}" ${x}></div>`,
    num: (id, label, val = '', x = '') => `<div class="fld"><label class="l" for="${id}">${label}</label><input id="${id}" type="number" inputmode="decimal" step="any" min="0" value="${esc(val)}" ${x}></div>`,
    date: (id, label, val = '', x = '') => `<div class="fld"><label class="l" for="${id}">${label}</label><input id="${id}" type="date" value="${esc(val)}" ${x}></div>`,
    sel: (id, label, list, sel = '', x = '') => `<div class="fld"><label class="l" for="${id}">${label}</label><select id="${id}" ${x}>${App.opts(list, sel)}</select></div>`,
    area: (id, label, val = '', x = '') => `<div class="fld"><label class="l" for="${id}">${label}</label><textarea id="${id}" rows="2" ${x}>${esc(val)}</textarea></div>`,
    list: (id, items) => `<datalist id="${id}">${items.map(i => `<option value="${esc(i)}">`).join('')}</datalist>`
  };
  App.v = id => ($(id) ? $(id).value.trim() : '');
  App.n = id => parseFloat(String($(id) ? $(id).value : '').replace(',', '.')) || 0;
  // client list for a <select>; with a search text q only the matching clients (name, ACC, phone, code, accents ignored)
  const nrm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  App.clientMatch = (c, q) => { const n = nrm(q).trim(); return !n || nrm([App.cname(c), c.acc, c.phone, c.phone2, c.code, c.actName].join(' ')).includes(n); };
  App.clientOpts = (withNone, only, q) => [...(withNone ? [['', withNone]] : []), ...App.db.clients.filter(c => (!only || only.includes(c.type)) && App.clientMatch(c, q)).map(c => [c.id, `${App.cname(c)}${c.acc ? ' · ' + c.acc : ''}`])];
  // search box above a client <select>: App.clientFinder(id) gives the HTML, App.wireClientFinder(id, build) connects it once the dialog exists
  App.clientFinder = id => `<div class="fld"><label class="l" for="${id}_q">Rechercher un client</label><input id="${id}_q" placeholder="Nom, téléphone, compte ACC ou code" autocomplete="off" enterkeyhint="search"><div class="mut" id="${id}_n" style="font-size:12px;margin-top:4px"></div></div>`;
  App.wireClientFinder = (id, build) => { const q = $(id + '_q'), s = $(id); if (!q || !s) return;
    q.oninput = () => { const cur = s.value, list = build(q.value), n = list.filter(o => o[0]).length; s.innerHTML = App.opts(list, cur);
      if ($(id + '_n')) $(id + '_n').textContent = !q.value.trim() ? '' : n ? `${n} client${n > 1 ? 's' : ''} trouvé${n > 1 ? 's' : ''}${n > 1 ? ' : choisissez dans la liste' : ''}` : 'Aucun client trouvé'; if (cur && [...s.options].some(o => o.value === cur)) s.value = cur;
      else if (q.value.trim() && s.options.length === 2) s.selectedIndex = 1; // a single match is chosen right away
      if (s.value !== cur) s.dispatchEvent(new Event('change')); }; };

  // ---------- Router ----------
  App.state = { view: 'home', params: {} };
  const render = keepScroll => {
    const y = window.scrollY, fn = App.views[App.state.view] || App.views.home;
    const r = fn(App.state.params) || {};
    $('title').innerHTML = r.sub ? `${esc(r.title)}<small>${esc(r.sub)}</small>` : esc(r.title || '');
    $('view').innerHTML = (App.bkBanner ? App.bkBanner(App.state.view) : '') + (r.html || '');
    const dom = { client: 'clients', clients: 'clients', importc: 'clients', finance: 'finance', daily: 'finance', payments: 'finance', expenses: 'finance', impayes: 'finance', reports: 'finance', rapportmois: 'finance', stock: 'stock', product: 'stock', deposits: 'finance', starlink: 'finance', mine: 'finance', quotes: 'invoices', contracts: 'invoices', letters: 'invoices', journal: 'finance', clientstats: 'clients', payeurs: 'clients', inventory: 'stock', invcount: 'stock', reorder: 'stock', relances: 'subs', rappels: 'subs', suppliers: 'stock', supplier: 'stock', purchase: 'stock', installs: 'stock', subs: 'subs', rappels: 'subs', invoices: 'invoices', invoice: 'invoices', importf: 'invoices' }[App.state.view];
    if (dom) document.documentElement.dataset.dom = dom; else delete document.documentElement.dataset.dom;
    $('backBtn').hidden = !r.back; $('backBtn').dataset.to = r.back || '';
    $('logo').hidden = !!r.back;
    document.querySelectorAll('#bottom [data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === (r.nav || App.state.view)));
    const sideKey = { client: 'clients', invoice: 'invoices', supplier: 'suppliers', technician: 'technicians' }[App.state.view] || App.state.view;
    document.querySelectorAll('#side [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === sideKey));
    if (App.fx) App.fx.paint();
    if (App.photo) App.photo.hero();
    if (App.sky) App.sky();
    if (r.after) r.after();
    window.scrollTo(0, keepScroll ? y : 0);
  };
  App.refresh = () => render(true);
  App.go = (view, params = {}, replace = false) => {
    App.state = { view, params };
    try { history[replace ? 'replaceState' : 'pushState']({ view, params }, ''); } catch (e) {}
    render(false);
  };
  window.addEventListener('popstate', e => { App.close(); App.state = e.state || { view: 'home', params: {} }; render(false); });
  $('backBtn').onclick = () => { const to = $('backBtn').dataset.to; if (to) App.go(to); else history.back(); };

  // ---------- "Annuler" bar after a deletion ----------
  let undoTimer = null;
  App.undoBar = (msg, fn, btn = 'Annuler') => {
    const old = $('undo'); if (old) old.remove(); clearTimeout(undoTimer);
    const d = document.createElement('div'); d.id = 'undo'; d.innerHTML = `<span>${esc(msg)}</span><button class="btn sm" id="undogo">${esc(btn)}</button><button class="ib" id="undox" aria-label="Fermer">✕</button>`;
    document.body.appendChild(d); const close = () => { d.remove(); clearTimeout(undoTimer); };
    $('undogo').onclick = () => { close(); fn(); }; $('undox').onclick = close; undoTimer = setTimeout(close, 12000);
  };

  // ---------- New version banner ----------
  App.showUpdate = () => {
    if ($('upd')) return;
    const d = document.createElement('div'); d.id = 'upd';
    d.innerHTML = '<span>Nouvelle version disponible</span><button class="btn sm" id="updgo">Actualiser</button><button class="ib" id="updx" aria-label="Plus tard">✕</button>';
    document.body.appendChild(d);
    $('updgo').onclick = () => location.reload();
    $('updx').onclick = () => d.remove();
  };

  // ---------- Side menu (wide screens; hidden on phones by CSS) ----------
  // ['-', title] is a group title (hidden when no entry below it is allowed for the profile); « Dû à Starlink » is left out on purpose
  const SIDE = [['home', '🏠', 'Accueil'], ['clients', '👥', 'Clients'], ['subs', '📡', 'Abonnements'], ['relances', '💬', 'Relances du jour'], ['clientstats', '📊', 'Statistiques clients'], ['payeurs', '🎁', 'Gros clients'],
    ['-', 'Ventes et paiements'], ['invoices', '🧾', 'Factures'], ['quotes', '📝', 'Devis'], ['contracts', '📄', 'Contrats'], ['letters', '✉️', 'Lettres'], ['payments', '💰', 'Paiements'], ['deposits', '💼', 'Fonds en attente'], ['impayes', '⏳', 'Impayés'], ['importc', '📥', 'Importer des clients'], ['importf', '📥', 'Importer des factures'],
    ['-', 'Terrain et stock'], ['stock', '📦', 'Stock'], ['inventory', '📋', 'Inventaire'], ['reorder', '🛒', 'À commander'], ['livraisons', '🚚', 'Livraisons'], ['installs', '🔧', 'Installations'], ['technicians', '🧰', 'Techniciens'], ['suppliers', '🏭', 'Fournisseurs'],
    ['-', 'Gestion'], ['finance', '🏦', 'Finance'], ['mine', '💼', 'Part de l\'entreprise'], ['daily', '🌙', 'Clôture du jour'], ['expenses', '💸', 'Dépenses'], ['reports', '📊', 'Rapports'], ['rapportmois', '📑', 'Rapport mensuel'], ['journal', '🕵️', "Journal d'activité"],
    ['-', 'Application'], ['profile', '👤', 'Mon profil'], ['settings', '⚙️', 'Paramètres']];
  $('side').innerHTML = `<div class="sbrand"><img id="slogo" src="logo.png" alt="CISPOLstore"><b>CISPOLstore<small>Manager</small></b></div>
    <button class="btn full" data-act="quick">＋ Action rapide</button>
    <nav>${SIDE.map(([v, i, t]) => v === '-' ? `<h4 class="sgrp">${i}</h4>` : `<button data-act="go" data-v="${v}"><span>${App.icon(v) || i}</span>${t}</button>`).join('')}</nav>
    <div class="sfoot"><button data-act="keys">⌨ Raccourcis clavier <kbd>?</kbd></button><button data-act="shareapp">📤 Partager l'application</button></div>`;

  // ---------- Click delegation ----------
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const fn = App.actions[el.dataset.act];
    if (fn) { e.preventDefault(); if (App.guard && !App.guard(el.dataset.act)) return App.toast('Action non autorisée pour votre profil'); fn(el.dataset, el, e); }
  });
  App.actions.go = d => { App.close(); App.go(d.v, d.p ? JSON.parse(d.p) : d.id ? { id: d.id } : {}); };

  // ---------- Theme ----------
  const darkNow = () => dbs().theme === 'dark' || dbs().theme === 'black' || (dbs().theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  App.applyTheme = () => {
    const dark = darkNow();
    const de = document.documentElement, th = dbs().theme, ac = dbs().accent;
    de.dataset.theme = dark ? 'dark' : 'light'; if (th === 'black') de.dataset.black = '1'; else delete de.dataset.black;
    if (ac && ac !== 'orange') de.dataset.accent = ac; else delete de.dataset.accent;
    const mt = document.querySelector('meta[name=theme-color]'); if (mt) mt.content = th === 'black' ? '#05101c' : dark ? '#0c2542' : '#12365d';
    $('themeBtn').textContent = dark ? '☀️' : '🌙';
    const co = dbs().company; $('logo').src = co.logo || 'logo.png'; if ($('slogo')) $('slogo').src = co.logo || 'logo.png';
  };
  $('themeBtn').onclick = () => { dbs().theme = darkNow() ? 'light' : 'dark'; App.save(); App.applyTheme(); };

  // ---------- PIN lock ----------
  const lockEl = $('lock');
  let buf = '', first = '', mode = 'enter', flow = 'unlock', lastActive = Date.now(), hiddenAt = 0;
  App.locked = false;
  const hash = async s => {
    try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
    catch (e) { let h = 5381; for (const ch of s) h = ((h << 5) + h + ch.charCodeAt(0)) | 0; return 'x' + h; }
  };
  App.hash = hash;
  let recTarget = null, recCode = '', recWho = '';
  // printable / PDF sheet of the recovery code: the code is only shown once, so the sheet is made from the screen that shows it and nothing is kept
  App.recoveryDoc = (code, who, logo) => { const K = App.docKit, e = esc, co = App.db.settings.company, NAVY = '#12365d', ORG = '#d5522f';
    return `<div class="paper" data-fit="1" style="position:relative">${K.head(co, logo)}
      <div style="text-align:center;margin:18px 0 4px;font:700 22px/1.2 Georgia,serif;color:${NAVY}">Code de récupération du PIN</div>
      <div style="text-align:center;color:#555;margin-bottom:14px">${e(co.name || 'CISPOLstore Manager')}${who ? ' · ' + e(who) : ''} · ${App.fdate(App.today())}</div>
      <div style="text-align:center;margin:18px auto;padding:20px 10px;border:2px solid ${NAVY};border-radius:10px;max-width:420px"><div style="font:700 40px/1.1 'Courier New',monospace;letter-spacing:6px;color:${NAVY}">${e(code)}</div></div>
      <p>Ce code permet de choisir un nouveau code PIN si vous l'oubliez. Il n'est montré qu'une seule fois : l'application n'en garde pas le texte et ne peut pas le réafficher.</p>
      <div style="margin:16px 0;padding:12px 14px;border-left:5px solid ${ORG};background:#fdf2ee"><b style="color:${ORG}">Document secret.</b> Quiconque possède cette fiche peut changer le code PIN. Rangez-la sous clé, ne la photographiez pas, ne l'envoyez à personne (ni WhatsApp, ni e-mail) et détruisez-la si vous changez de code.</div>
      <p style="margin-top:22px">Mot de passe de l'application (si le chiffrement est activé), à écrire à la main : <span style="display:inline-block;border-bottom:1px solid #333;width:260px">&nbsp;</span></p></div>`; };
  const TITLES = { enter: 'Entrez votre code PIN', new1: 'Choisissez un code PIN à 6 chiffres', new2: 'Confirmez le code PIN' };
  // PIN length: new codes have 6 digits (`len` stored with the code); older codes without `len` keep their 4 digits until they are changed
  const NEWLEN = 6, pinLen = p => (p && p.len) || 4;
  App.pinLen = pinLen; App.PINLEN = NEWLEN;
  const lens = () => {   // lengths a code typed at the unlock screen can have
    const multi = App.multi && App.multi(), L = (multi && flow === 'unlock' ? App.users().filter(x => x.active !== false && x.pin).map(x => pinLen(x.pin)) : [pinLen(multi ? App.user && App.user.pin : dbs().pin)]);
    return [...new Set(L.length ? L : [4])].sort();
  };
  const curLen = () => mode === 'enter' ? Math.max(...lens()) : NEWLEN, mixed = () => mode === 'enter' && lens().length > 1;
  // wrong codes are counted in localStorage (a reload does not reset them): free for 2 tries, then 30 s, 1 min, 2 min... up to 1 h
  const FAILK = 'cispol.pinfail';
  const failGet = () => { try { return JSON.parse(localStorage.getItem(FAILK)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } };
  const failSet = o => { try { if (o) localStorage.setItem(FAILK, JSON.stringify(o)); else localStorage.removeItem(FAILK); } catch (e) {} };
  const blockLeft = () => Math.max(0, Math.ceil((failGet().until - Date.now()) / 1000));
  const waitTxt = s => s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
  const failAdd = () => { const f = failGet(), n = f.n + 1, until = n >= 3 ? Date.now() + Math.min(3600, 30 * 2 ** (n - 3)) * 1000 : 0; failSet({ n, until }); return n; };
  let blockTimer = null;
  const blockTick = () => { clearInterval(blockTimer); blockTimer = null; const m = $('lmsg'); if (!m || blockLeft() <= 0) { if (m && /^Trop/.test(m.textContent)) m.textContent = ''; return; } m.textContent = `Trop d'essais : patientez ${waitTxt(blockLeft())}`; blockTimer = setInterval(() => { const l = blockLeft(), e = $('lmsg'); if (!e || l <= 0) { clearInterval(blockTimer); blockTimer = null; if (e && /^Trop/.test(e.textContent)) e.textContent = ''; } else e.textContent = `Trop d'essais : patientez ${waitTxt(l)}`; }, 1000); };
  // the code can be typed on the keyboard (default) instead of tapping the on-screen pad: less visible to someone looking over the shoulder
  const KBK = 'cispol.lockkb', kbOn = () => { try { return localStorage.getItem(KBK) !== '0'; } catch (e) { return true; } };
  const paintDots = () => document.querySelectorAll('#dots i').forEach((d, i) => d.classList.toggle('f', i < buf.length));
  const wireKb = () => { const inp = $('lkin'); if (!inp) return;
    inp.oninput = () => { inp.value = inp.value.replace(/\D/g, '').slice(0, curLen()); buf = inp.value; paintDots(); if (buf.length === curLen()) submitPin(); };
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (buf.length >= Math.min(...(mode === 'enter' ? lens() : [NEWLEN]))) submitPin(); } };
    setTimeout(() => { try { inp.focus(); } catch (e) {} }, 60); };
  const drawLock = (msg = '') => {
    lockEl.hidden = false; document.body.style.overflow = 'hidden';
    if (mode === 'recover') {
      lockEl.innerHTML = `<img src="logo.png" alt=""><h1>Code PIN oublié</h1><p>Saisissez le code de récupération remis à la création du PIN.</p><input id="rec" placeholder="XXXX-XXXX" autocapitalize="characters" autocomplete="off"><p class="warn" id="lmsg">${msg}</p><button class="btn" data-lk="recok">Valider</button><button class="lnk" data-lk="back">Retour</button>`; return;
    }
    if (mode === 'showrec') {
      lockEl.innerHTML = `<img src="logo.png" alt=""><h1>Code de récupération</h1><p>Notez-le dans un endroit sûr. Il permet de changer le PIN si vous l'oubliez et ne sera plus affiché.</p><h1 style="letter-spacing:4px;color:var(--acc2)">${esc(msg)}</h1><div class="bar" style="justify-content:center"><button class="btn sec" data-lk="recpdf">📄 Télécharger en PDF</button><button class="btn sec" data-lk="recprint">🖨 Imprimer</button></div><p class="warn" style="font-size:13px">Document secret : gardez-le sous clé, ne l'envoyez à personne.</p><button class="btn" data-lk="recdone">J'ai noté le code</button>`; return;
    }
    const dots = Array.from({ length: curLen() }, (_, i) => i).map(i => `<i class="${i < buf.length ? 'f' : ''}"></i>`).join('');
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', mixed() ? '✓' : '', '0', '⌫'].map(k => k ? `<button data-k="${k}">${k}</button>` : '<i></i>').join('');
    const cancel = flow !== 'unlock' ? '<button class="lnk" data-lk="cancel">Annuler</button>' : '';
    lockEl.innerHTML = `<img src="logo.png" alt=""><h1>CISPOLstore Manager</h1><p>Gérez votre activité en toute simplicité</p><p><b>${TITLES[mode]}</b></p><div class="dots" id="dots">${dots}</div><p class="warn" id="lmsg">${msg}</p>${kbOn() ? `<input id="lkin" class="lkin" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="${curLen()}" aria-label="Code PIN"><p class="mut" style="font-size:13px;margin:0">Tapez le code avec le clavier${mixed() ? ' puis Entrée' : ''}</p>` : `<div class="pad">${keys}</div>`}<button class="lnk" data-lk="kbtoggle">${kbOn() ? '🔢 Utiliser le pavé à l\'écran' : '⌨️ Saisir avec le clavier'}</button>${mode === 'enter' && flow === 'unlock' && App.bio && App.bio.on() ? '<button class="btn sm sec" data-lk="bio">👆 Utiliser l\'empreinte</button>' : ''}${mode === 'enter' && flow === 'unlock' ? '<button class="lnk" data-lk="forgot">Code PIN oublié ?</button>' : ''}${mode === 'new1' && flow === 'setup' ? '<button class="lnk" data-lk="skip">Plus tard</button>' : ''}${cancel}`;
    wireKb();
  };
  const unlock = () => { if (App.locked) { const nf = failGet().n; failSet(null); if (nf > 0 && App.secLog) App.secLog(`Ouverture réussie après ${nf} mauvais essai(s) de code`, { by: 'Écran de verrouillage', role: 'lock' }); }   // only a real opening clears the counter (never a cancel)
    lockEl.hidden = true; lockEl.innerHTML = ''; document.body.style.overflow = ''; App.locked = false; lastActive = Date.now(); };
  App.unlockNow = unlock;
  App.showLock = (m = 'enter', f = 'unlock') => { buf = ''; first = ''; mode = m; flow = f; App.locked = f === 'unlock'; drawLock(); if (f === 'unlock' && m === 'enter' && App.bio && App.bio.on()) setTimeout(() => App.bio.prompt(), 300); };
  App.hasPin = () => !!(App.multi && App.multi()) || !!dbs().pin;
  const newPin = async pin => {
    const multi = App.multi && App.multi(), target = recTarget || (multi ? App.user : null);
    if (multi && target) for (const o of App.users()) if (o.id !== target.id && o.pin && await hash(o.pin.salt + pin) === o.pin.hash) { buf = ''; first = ''; mode = 'new1'; return drawLock('Ce code est déjà utilisé par un autre profil'); }
    const salt = App.uid(), rec = Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
    const np = { salt, hash: await hash(salt + pin), len: NEWLEN };
    if (!multi || (target && target.role === 'admin')) np.rec = await hash(salt + rec);
    if (target) {
      if (App.secLog) App.secLog(recTarget ? `a changé le code PIN de ${target.name} avec le code de récupération` : `a changé le code PIN de ${target.name}`);
      target.pin = np; dbs().users = App.users().map(x => x.id === target.id ? target : x); App.user = target; recTarget = null; App.save();
      if (np.rec) { recCode = rec.slice(0, 4) + '-' + rec.slice(4); recWho = target.name || ''; mode = 'showrec'; return drawLock(rec.slice(0, 4) + '-' + rec.slice(4)); }
      unlock(); App.toast('Code PIN modifié'); if (App.applyRole) App.applyRole(); return;
    }
    dbs().pin = np; if (App.secLog) App.secLog(flow === 'change' ? 'a changé le code PIN' : 'a défini le code PIN'); App.save();
    recCode = rec.slice(0, 4) + '-' + rec.slice(4); recWho = ''; mode = 'showrec'; drawLock(rec.slice(0, 4) + '-' + rec.slice(4));
  };
  const submitPin = async () => {
    const p = App.multi && App.multi() ? (App.user && App.user.pin) : dbs().pin;
    if (mode === 'enter') {
      if (blockLeft() > 0) { buf = ''; drawLock(); return blockTick(); }
      if (App.multi && App.multi() && flow === 'unlock') {
        let found = null; for (const x of App.users()) if (x.active !== false && x.pin && await hash(x.pin.salt + buf) === x.pin.hash) { found = x; break; }
        if (found) { unlock(); App.me_login(found); return; }
      }
      if ((!(App.multi && App.multi()) || flow !== 'unlock') && p && await hash(p.salt + buf) === p.hash) {
        if (flow !== 'unlock') failSet(null);   // an opening (flow unlock) clears it in unlock(), after logging it
        if (flow === 'remove') { dbs().pin = null; if (App.secLog) App.secLog('a désactivé le code PIN'); App.save(); unlock(); App.toast('PIN désactivé'); if (App.state.view === 'settings') App.refresh(); return; }
        if (flow === 'change') { buf = ''; mode = 'new1'; return drawLock(); }
        if (flow === 'bio') { unlock(); App.bio.enroll(); return; }
        return unlock();
      }
      buf = ''; const n = failAdd(); if (App.secLog) App.secLog(`Code PIN incorrect (essai ${n}${n >= 3 ? ', blocage ' + waitTxt(Math.min(3600, 30 * 2 ** (n - 3))) : ''})`, { by: 'Écran de verrouillage', role: 'lock', fail: 1 }); drawLock(n < 3 ? `Code incorrect (${3 - n} essai(s) avant blocage)` : 'Code incorrect'); const d = $('dots'); if (d) d.classList.add('shake'); blockTick(); return;
    }
    if (mode === 'new1') { first = buf; buf = ''; mode = 'new2'; return drawLock(); }
    if (mode === 'new2') {
      if (buf === first) return newPin(buf);
      buf = ''; first = ''; mode = 'new1'; drawLock('Les deux codes ne correspondent pas');
    }
  };
  // typing starts at once: while the lock screen is up, a key pressed anywhere goes to the code (no need to tap the field or the pad first)
  document.addEventListener('keydown', e => {
    if (lockEl.hidden || e.ctrlKey || e.metaKey || e.altKey || mode === 'recover' || mode === 'showrec') return;
    const act = document.activeElement, inp = $('lkin'); if (act === inp && inp) return;                    // the field is already focused: it takes the key itself
    if (act && act !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(act.tagName)) return;
    if (inp) { if (/^\d$/.test(e.key) || e.key === 'Backspace' || e.key === 'Enter') inp.focus(); return; }   // keyboard mode: focus, the key then lands in the field
    const b = /^\d$/.test(e.key) ? e.key : e.key === 'Backspace' ? '⌫' : e.key === 'Enter' ? '✓' : '';     // pad mode: the same as tapping the key
    const k = b && lockEl.querySelector(`[data-k="${b}"]`); if (k) { e.preventDefault(); k.click(); }
  });
  lockEl.addEventListener('click', async e => {
    const k = e.target.closest('[data-k]'), l = e.target.closest('[data-lk]');
    if (!k && !l && kbOn() && $('lkin')) { $('lkin').focus(); return; }   // a tap anywhere brings the keyboard back
    if (k) {
      if (mode === 'enter' && blockLeft() > 0) return blockTick();
      if (k.dataset.k === '✓') { if (buf.length >= Math.min(...lens())) submitPin(); return; }
      if (k.dataset.k === '⌫') buf = buf.slice(0, -1); else if (buf.length < curLen()) buf += k.dataset.k;
      const msg = ($('lmsg') || {}).textContent || ''; drawLock(buf.length ? '' : msg);
      if (buf.length === curLen()) submitPin();
      return;
    }
    if (!l) return;
    const a = l.dataset.lk;
    if (a === 'bio') App.bio.prompt(true);
    else if (a === 'kbtoggle') { try { localStorage.setItem(KBK, kbOn() ? '0' : '1'); } catch (e) {} buf = ''; drawLock(); }
    else if (a === 'forgot') { mode = 'recover'; drawLock(); blockTick(); }
    else if (a === 'back') { App.showLock('enter', 'unlock'); }
    else if (a === 'skip' || a === 'cancel') unlock();
    else if (a === 'recpdf' || a === 'recprint') {
      const K = App.docKit; if (!K || !recCode) return; const html = App.recoveryDoc(recCode, recWho, await K.logoData());
      if (a === 'recpdf') await App.sharePdf('Code-de-recuperation-PIN.pdf', html); else K.print('Code de récupération du PIN', html);
    }
    else if (a === 'recdone') { recCode = ''; recWho = ''; unlock(); App.toast('PIN enregistré'); if (App.multi && App.multi() && App.user) { App.me_login(App.user); } else if (App.state.view === 'settings') App.refresh(); }
    else if (a === 'recok') {
      if (blockLeft() > 0) return blockTick(); const code = ($('rec').value || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase(), multi = App.multi && App.multi();
      let who = null; if (multi) { for (const x of App.users()) if (x.role === 'admin' && x.pin && x.pin.rec && await hash(x.pin.salt + code) === x.pin.rec) { who = x; break; } }
      const p = dbs().pin;
      if (multi ? who : (p && await hash(p.salt + code) === p.rec)) { recTarget = who; buf = ''; first = ''; mode = 'new1'; flow = 'unlock'; drawLock('Choisissez un nouveau PIN'); }
      else { const n = failAdd(); if (App.secLog) App.secLog(`Code de récupération incorrect (essai ${n})`, { by: 'Écran de verrouillage', role: 'lock', fail: 1 }); drawLock('Code de récupération incorrect'); blockTick(); }
    }
  });
  $('lockBtn').onclick = () => { if (App.hasPin()) App.showLock('enter', 'unlock'); else App.showLock('new1', 'setup'); };

  // Auto-lock after inactivity / when the app was in the background
  ['click', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));
  const idleLimit = () => (+dbs().lockMin || 0) * 60000;
  setInterval(() => { if (App.hasPin() && !App.locked && idleLimit() && Date.now() - lastActive > idleLimit()) App.showLock('enter', 'unlock'); }, 10000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (App.hasPin() && !App.locked && idleLimit() && Date.now() - hiddenAt > idleLimit()) App.showLock('enter', 'unlock');
  });

  // ---------- Global search ----------
  const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const match = (hay, q) => { const h = norm(hay); return q.split(/\s+/).filter(Boolean).every(t => h.includes(t)); };
  App.searchAll = raw => {
    const q = norm(raw).trim(), db = App.db; if (!q) return [];
    const g = [];
    const cl = db.clients.filter(c => match([App.cname(c), c.first, c.last, c.code, c.acc, c.phone, c.phone2, c.address, c.city, c.quarter, c.installAddr, c.serial, c.kit, c.plan, c.article, c.actName, c.actDoc].join(' '), q));
    const ok = v => !App.canView || App.canView(v);
    if (cl.length && ok('clients')) g.push(['Clients', cl.slice(0, 8).map(c => ({ v: 'client', id: c.id, t: App.cname(c), s: [App.typeName(c), c.acc, c.phone, c.actName ? '🪪 ' + c.actName : ''].filter(Boolean).join(' · ') }))]);
    const inv = db.invoices.filter(i => match([i.number, App.cname(App.client(i.clientId)), i.lines.map(l => l.desc).join(' ')].join(' '), q));
    if (inv.length && ok('invoices')) g.push(['Factures', inv.slice(-8).reverse().map(i => ({ v: 'invoice', id: i.id, t: i.number, s: `${App.cname(App.client(i.clientId))} · ${App.fmt(App.invTotal(i), i.currency)}` }))]);
    const pr = db.products.filter(p => match([p.name, p.ref, p.cat].join(' '), q));
    if (pr.length && ok('stock')) g.push(['Stock', pr.slice(0, 8).map(p => ({ v: 'stock', id: p.id, t: p.name, s: `${p.cat} · ${App.tracked(p) ? p.qty + ' ' + p.unit : 'sans stock'}` }))]);
    const su = db.suppliers.filter(s => match([s.name, s.phone, s.goods].join(' '), q));
    if (su.length && ok('suppliers')) g.push(['Fournisseurs', su.slice(0, 8).map(s => ({ v: 'supplier', id: s.id, t: s.name, s: s.phone || '' }))]);
    const te = (db.technicians || []).filter(t => match([t.name, t.phone, t.role, t.zone, t.spec].join(' '), q));
    if (te.length && ok('technicians')) g.push(['Techniciens', te.slice(0, 8).map(t => ({ v: 'technician', id: t.id, t: t.name, s: [t.role, t.phone].filter(Boolean).join(' · ') }))]);
    return g;
  };
  const resultsHtml = q => {
    const g = App.searchAll(q);
    if (!q.trim()) return '<p class="empty">Tapez un nom, un numéro ACC, un téléphone, une facture (FAC-2026-…), un numéro de série ou un matériel.</p>';
    if (!g.length) return '<p class="empty">Aucun résultat.</p>';
    return g.map(([t, items]) => `<h2 class="sec">${t}</h2><div class="list">${items.map(r => `<button class="item" data-act="sgo" data-v="${r.v}" data-id="${esc(r.id)}"><div class="grow"><b>${esc(r.t)}</b><small>${esc(r.s)}</small></div></button>`).join('')}</div>`).join('');
  };
  App.search = () => {
    App.modal('Recherche', `<div class="search"><input id="gq" placeholder="Rechercher client, ACC, facture, matériel…" autocomplete="off"></div><div id="gres">${resultsHtml('')}</div>`);
    $('gq').oninput = () => { $('gres').innerHTML = resultsHtml($('gq').value); };
    setTimeout(() => $('gq').focus(), 50);
  };
  App.actions.search = () => App.search();
  App.actions.keys = () => App.shortcutsHelp();
  App.actions.sgo = d => { App.close(); App.go(d.v === 'stock' ? 'stock' : d.v, { id: d.id, q: d.v === 'stock' ? $('gq')?.value : undefined }); };
  $('searchBtn').onclick = () => App.search();
  // the ⋯ menu holds the secondary actions (synchronisation, theme)
  $('menuBtn').onclick = e => { e.stopPropagation(); $('topmenu').hidden = !$('topmenu').hidden; };
  document.addEventListener('click', () => { $('topmenu').hidden = true; });

  // ---------- Quick actions (+) ----------
  const q = (act, ico, t, s) => `<button class="opt" data-act="${act}"><span class="ico">${ico}</span><span><b>${t}</b><small>${s}</small></span></button>`;
  App.actions.quick = () => App.modal('Action rapide',
    q('q_client', '👤', 'Nouveau client', 'Géré, matériel ou installation') +
    q('q_renew', '📡', 'Renouveler un abonnement', 'Prolonger un client géré') +
    q('q_invoice', '🧾', 'Nouvelle facture', 'Matériel, abonnement, installation…') +
    (App.can('finance') ? q('q_deposit', '💼', 'Nouveau dépôt client', 'Argent reçu, à payer plus tard pour le client') : '') +
    q('q_sale', '🛒', 'Nouvelle vente', 'Facture de matériel') +
    q('q_stockin', '📥', 'Entrée de stock', 'Réception de matériel') +
    (App.can('costs') ? q('q_buy', '🛍️', 'Nouvel achat', 'Ce que vous avez acheté, chez qui, à combien') : '') +
    q('q_install', '🔧', 'Installation', 'Enregistrer une intervention'));
  const after = fn => () => { App.close(); setTimeout(fn, 30); };
  App.actions.q_client = after(() => App.clientForm());
  App.actions.q_renew = after(() => App.renewPicker());
  App.actions.q_invoice = after(() => App.invoiceStart());
  App.actions.q_sale = after(() => App.invoiceForm('materiel'));
  App.actions.q_stockin = after(() => App.stockInForm());
  App.actions.q_install = after(() => App.installForm());
  App.actions.q_buy = after(() => App.actions.newbuy());

  // ---------- "Plus" menu ----------
  const DOM = { ai: '#6d28d9', subs: '#7c5cff', invoices: '#e4572e', payments: '#1f9d55', relances: '#7c5cff', voeux: '#d5522f', deposits: '#0ea5a4', starlink: '#2f7de1', mine: '#1f9d55', quotes: '#e4572e', contracts: '#0f766e', letters: '#0f766e', journal: '#6366f1', clientstats: '#2f7de1', payeurs: '#e4572e', inventory: '#f08a24', invcount: '#f08a24', reorder: '#f08a24', impayes: '#e5a11f', importc: '#2f7de1', importf: '#2f7de1', livraisons: '#0ea5a4', installs: '#6366f1', technicians: '#0ea5a4', suppliers: '#b45309', finance: '#1f9d55', daily: '#4f46e5', expenses: '#d64545', reports: '#7c5cff', rapportmois: '#7c5cff', settings: '#64748b', users: '#64748b' };
  // permanent entry for the end-of-service thank-you (Plus menu), with the number of clients still to thank
  const thxItem = () => !App.canView('relances') ? '' : `<button class="item" data-act="thx_go"><span class="ico avatar" style="background:linear-gradient(135deg,#e0457b,#ff8fb1)">💛</span><div class="grow"><b>Message de fin de service</b><small>${App.thanksCount && App.thanksCount() ? App.thanksCount() + ' client(s) à remercier' : 'Remercier un client après son service'}</small></div><span class="mut">›</span></button>`;
  const item = (v, ico, t, s) => !App.canView(v) ? '' : `<button class="item" data-act="go" data-v="${v}"><span class="ico avatar" style="background:linear-gradient(135deg,${DOM[v] || 'var(--navy)'},color-mix(in srgb,${DOM[v] || 'var(--navy)'} 65%,#fff))">${ico}</span><div class="grow"><b>${t}</b><small>${s}</small></div><span class="mut">›</span></button>`;
  App.views.more = () => {
    const grp = (t, items) => { const h = items.join(''); return h ? `<h2 class="sec">${t}</h2><div class="list">${h}</div>` : ''; };
    const share = `<button class="item" data-act="shareapp"><span class="ico avatar" style="background:var(--navy)">📤</span><div class="grow"><b>Partager l'application</b><small>Envoyer le lien par WhatsApp, SMS…</small></div><span class="mut">›</span></button>`;
    return {
      title: 'Plus', nav: 'more',
      html: App.profileHero(true) + grp('CISPOL AI', [item('aimorning', '☀️', 'Briefing du matin', 'Les choses à faire aujourd\'hui'), item('ai', '🤖', 'CISPOL AI', 'Argent, clients, abonnés, stock, rapport, questions')]) + grp('Ventes et clients', [item('relances', '💬', 'Relances du jour', 'Abonnements, impayés et pénalités à relancer'), thxItem(), item('voeux', '🎉', 'Vœux de fin d\'année', 'Remercier tous les clients sur WhatsApp'), item('clientstats', '📊', 'Statistiques clients', 'Meilleurs clients, départs, valeur moyenne'), item('payeurs', '🎁', 'Gros clients', 'Payeurs de kits : politiciens, organisations…'), item('subs', '📡', 'Abonnements', 'Calendrier et renouvellements'), item('invoices', '🧾', 'Factures', 'Créer, imprimer, exporter'), item('quotes', '📝', 'Devis', 'Proposer un prix, puis le transformer en facture'), item('contracts', '📄', 'Contrats', 'Abonnement, Starlink, matériel, travail, contrat libre'), item('letters', '✉️', 'Lettres', 'Mise en demeure, attestation, suspension… à remplir vite'), item('payments', '💰', 'Paiements', 'Encaissements et modes de paiement'), item('deposits', '💼', 'Fonds en attente', 'Versements reçus, à payer pour les clients'), item('starlink', '📡', 'Dû à Starlink', 'Abonnements encaissés à reverser'), item('mine', '💼', 'Part de ' + App.mineName(), 'Ce qui vous revient, mois par mois'), item('impayes', '⏳', 'Impayés', 'Factures à encaisser et relances'), item('importc', '📥', 'Importer des clients', 'Depuis un fichier Excel ou CSV'), item('importf', '📥', 'Importer des factures', 'Depuis des fichiers Word ou PDF')])
        + grp('Terrain et stock', [item('livraisons', '🚚', 'Livraisons', 'Livraisons à effectuer et suivi'), item('installs', '🔧', 'Installations', 'Historique des interventions'), item('technicians', '🧰', 'Techniciens', 'Techniciens et collaborateurs Starlink'), item('suppliers', '🏭', 'Fournisseurs', 'Gérer vos fournisseurs'), item('inventory', '📋', 'Inventaire', 'Compter le stock et voir les écarts'), item('reorder', '🛒', 'À commander', 'Stock bas et bons de commande')])
        + grp('Gestion', [item('finance', '🏦', 'Finance', 'Entrées, sorties et caisse'), item('daily', '🌙', 'Clôture du jour', 'Récapitulatif et caisse de la journée'), item('expenses', '💸', 'Dépenses', 'Toutes les dépenses de l\'activité'), item('reports', '📊', 'Rapports', 'Ventes, bénéfices, stock…'), item('rapportmois', '📑', 'Rapport mensuel', 'Résumé du mois'), item('settings', '⚙️', 'Paramètres', 'Entreprise, taux, PIN, sauvegarde'), item('journal', '🕵️', 'Journal d\'activité', 'Qui a créé, modifié ou supprimé quoi')])
        + App.appearanceCard() + App.photoCard()
        + grp('Application', [App.multi() ? item('profile', '👤', 'Mon profil', (App.user ? App.user.name : '') + ' · code PIN, changer de profil') : '', share])
        + `<p class="mut" style="text-align:center;margin-top:18px">CISPOLstore Manager · version 2.0 · build ${App.BUILD}</p>`
    };
  };
})();
