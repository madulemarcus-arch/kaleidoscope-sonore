// Berton: one code base, three versions (see brands.js). Step 1 = local mode: everything stays on this device.
// Text lives in localStorage, photos / audio / video in IndexedDB. Sharing between phones comes with the server step.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const B = window.BERTON_BRAND;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const VIEWS = ['vChoose', 'vName', 'vRooms', 'vRoom', 'vConf'];
  const view = id => VIEWS.forEach(v => { $(v).hidden = v !== id; });
  let toastTimer;
  const toast = msg => { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3500); };

  // ---------- Version chooser ----------
  if (!B) {
    for (const b of Object.values(window.BRANDS)) {
      const a = el('a', 'card'); a.href = '?v=' + b.id; a.style.textDecoration = 'none';
      const img = el('img'); img.src = b.logo; img.alt = '';
      const t = el('div'); t.append(el('b', '', b.name), el('span', '', b.tagline));
      a.append(img, t); $('cards').append(a);
    }
    view('vChoose'); return;
  }
  try { localStorage.setItem('berton-brand', B.id); } catch (e) {}
  document.title = B.name;

  // ---------- Store (one separate storage per version) ----------
  const KEY = 'berton-' + B.id + '-v1', MAX_FILE = 200 * 1024 * 1024;
  let D = null;
  try { D = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!D) D = { me: null, rooms: [{ id: 'general', name: 'Général', t: Date.now() }], msgs: {} };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { toast('La mémoire de l’appareil est pleine.'); } };

  // Media blobs are kept apart from the text, keyed by message id.
  const idb = () => new Promise((ok, ko) => { const r = indexedDB.open('berton-' + B.id, 1); r.onupgradeneeded = () => r.result.createObjectStore('media'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const mediaPut = (k, blob) => idb().then(db => new Promise((ok, ko) => {
    const t = db.transaction('media', 'readwrite'); t.objectStore('media').put(blob, k);
    t.oncomplete = () => { db.close(); ok(); }; t.onerror = t.onabort = () => { db.close(); ko(t.error); };
  }));
  const mediaDel = k => idb().then(db => new Promise(ok => {
    const t = db.transaction('media', 'readwrite'); t.objectStore('media').delete(k);
    t.oncomplete = t.onerror = t.onabort = () => { db.close(); ok(); };
  })).catch(() => {});
  const mediaGet = k => idb().then(db => new Promise((ok, ko) => { const r = db.transaction('media').objectStore('media').get(k); r.onsuccess = () => { db.close(); ok(r.result); }; r.onerror = () => { db.close(); ko(r.error); }; }));

  // ---------- Helpers ----------
  const hhmm = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const dayKey = t => new Date(t).toDateString();
  const dayLabel = t => {
    const d = new Date(t), n = new Date(), y = new Date(); y.setDate(n.getDate() - 1);
    return d.toDateString() === n.toDateString() ? 'Aujourd’hui' : d.toDateString() === y.toDateString() ? 'Hier' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  };
  const dur = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const size = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko';
  const preview = m => !m ? 'Aucun message' : m.kind === 'text' ? m.text : m.kind === 'image' ? '📷 Photo' : m.kind === 'video' ? '🎬 Vidéo'
    : m.kind === 'audio' ? (m.media.voice ? '🎤 Message vocal ' + dur(m.media.dur) : '🎵 ' + m.media.name) : '📎 ' + m.media.name;

  // ---------- Sheet ----------
  const closeSheet = () => { $('shade').hidden = true; $('sheet').replaceChildren(); };
  $('shade').addEventListener('click', e => { if (e.target === $('shade')) closeSheet(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeSheet(); $('viewer').hidden = true; } });
  const openSheet = (title, ...nodes) => { $('sheet').replaceChildren(el('h3', '', title), ...nodes); $('shade').hidden = false; };

  // ---------- Modules (the screens of a version, listed in brands.js) ----------
  // Only the discussions exist for now; later modules register here and the versions turn them on in brands.js.
  const MODULES = { chat: { title: 'Discussions', open: showRooms }, conf: { title: 'Conférence', open: () => window.BertonConf && window.BertonConf.open() } };
  const home = () => { const id = B.modules.find(m => MODULES[m]); if (id) MODULES[id].open(); };
  window.BertonApp = { $, el, toast, B, me: () => D.me, home: () => showRooms(), showConf: () => view('vConf') };

  // ---------- First launch ----------
  $('nameLogo').src = B.logo; $('nameTitle').textContent = B.name; $('nameWelcome').textContent = B.welcome;
  const askName = () => {
    const name = $('nameIn').value.trim().replace(/\s+/g, ' ');
    if (name.length < 2) return toast('Écrivez votre nom (2 lettres au moins).');
    D.me = { id: D.me ? D.me.id : uid(), name }; save(); route();
  };
  $('nameGo').addEventListener('click', askName);
  $('nameIn').addEventListener('keydown', e => { if (e.key === 'Enter') askName(); });

  // ---------- Discussions list ----------
  $('topLogo').src = B.logo; $('topTitle').textContent = B.name;
  const lastMsg = id => (D.msgs[id] || []).slice(-1)[0];
  const hue = n => { let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const avatar = name => { const a = el('div', 'av', name.trim()[0].toUpperCase()); a.style.background = 'hsl(' + hue(name) + ',45%,38%)'; return a; };
  function showRooms() {
    view('vRooms');
    const list = $('rooms'); list.replaceChildren();
    const q = $('roomSearch').value.trim().toLowerCase();
    const hit = r => !q || r.name.toLowerCase().includes(q) || (D.msgs[r.id] || []).some(m => m.kind === 'text' && m.text.toLowerCase().includes(q));
    const rooms = D.rooms.filter(hit).sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || ((lastMsg(b.id) || b).t) - ((lastMsg(a.id) || a).t));
    if (!rooms.length) list.append(el('p', 'empty', q ? 'Aucun résultat.' : 'Aucun groupe pour le moment. Touchez + pour en créer un.'));
    for (const r of rooms) {
      const m = lastMsg(r.id), b = el('div', 'room'); b.dataset.room = r.id; b.tabIndex = 0;
      const mid = el('div', 'mid'); mid.append(el('b', '', (r.pin ? '📌 ' : '') + r.name), el('div', 'pv', (m && m.from !== D.me.id ? m.name + ' : ' : '') + preview(m)));
      b.append(avatar(r.name), mid);
      if (m) b.append(el('time', '', hhmm(m.t)));
      const more = el('button', 'rmore', '⋮'); more.setAttribute('aria-label', 'Options de ' + r.name);
      more.addEventListener('click', e => { e.stopPropagation(); roomActions(r); });
      b.append(more);
      b.addEventListener('click', () => { location.hash = '#/room/' + r.id; });
      b.addEventListener('keydown', e => { if (e.key === 'Enter') location.hash = '#/room/' + r.id; });
      list.append(b);
    }
  }
  $('roomSearch').addEventListener('input', showRooms);
  const refresh = () => { if (cur) openRoom(cur); else showRooms(); };
  const act = (label, cls, fn) => { const b = el('button', 'btn ' + cls, label); b.addEventListener('click', fn); return b; };
  const cancel = () => act('Annuler', 'alt', closeSheet);
  function roomActions(r) {
    openSheet(r.name,
      act(r.pin ? 'Désépingler' : '📌 Épingler en haut', 'alt', () => { r.pin = !r.pin; save(); closeSheet(); refresh(); }),
      act('✏️ Renommer', 'alt', () => renameRoom(r)),
      ...(cur === r.id ? [act('🔎 Rechercher dans la discussion', 'alt', () => { closeSheet(); toggleFind(true); })] : []),
      act('🧹 Vider la discussion', 'alt', () => clearRoom(r)),
      act('🗑 Supprimer le groupe', 'bad', () => deleteRoom(r)),
      el('small', '', (D.msgs[r.id] || []).length + ' message(s) dans ce groupe'), cancel());
  }
  function renameRoom(r) {
    const inp = el('input', 'field'); inp.value = r.name; inp.maxLength = 40; inp.setAttribute('aria-label', 'Nom du groupe');
    const go = () => {
      const name = inp.value.trim().replace(/\s+/g, ' ');
      if (!name) return toast('Donnez un nom au groupe.');
      if (D.rooms.some(x => x.id !== r.id && x.name.toLowerCase() === name.toLowerCase())) return toast('Un groupe porte déjà ce nom.');
      r.name = name; save(); closeSheet(); refresh();
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    openSheet('Renommer le groupe', inp, act('Enregistrer', '', go), cancel()); inp.focus();
  }
  function clearRoom(r) {
    if (!confirm('Vider « ' + r.name + ' » ? Tous ses messages seront supprimés.')) return;
    (D.msgs[r.id] || []).forEach(m => { if (m.kind !== 'text') mediaDel(m.id); });
    D.msgs[r.id] = []; save(); closeSheet(); refresh();
  }
  function deleteRoom(r) {
    if (!confirm('Supprimer « ' + r.name + ' » et tous ses messages ?')) return;
    (D.msgs[r.id] || []).forEach(m => { if (m.kind !== 'text') mediaDel(m.id); });
    D.rooms = D.rooms.filter(x => x.id !== r.id); delete D.msgs[r.id]; save(); closeSheet();
    if (cur === r.id) location.hash = ''; else showRooms();
  }
  $('newRoom').addEventListener('click', () => {
    const inp = el('input', 'field'); inp.placeholder = 'Nom du groupe'; inp.maxLength = 40; inp.setAttribute('aria-label', 'Nom du groupe');
    const ok = el('button', 'btn', 'Créer le groupe');
    const go = () => {
      const name = inp.value.trim().replace(/\s+/g, ' ');
      if (!name) return toast('Donnez un nom au groupe.');
      if (D.rooms.some(r => r.name.toLowerCase() === name.toLowerCase())) return toast('Un groupe porte déjà ce nom.');
      const r = { id: uid(), name, t: Date.now() }; D.rooms.push(r); save(); closeSheet(); location.hash = '#/room/' + r.id;
    };
    ok.addEventListener('click', go); inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    openSheet('Nouveau groupe', inp, ok); inp.focus();
  });
  $('confBtn').hidden = !B.modules.includes('conf');
  $('confBtn').addEventListener('click', () => MODULES.conf.open());
  // Install: one tap when the browser offers it, short instructions otherwise.
  let deferred = null;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  const install = async () => {
    if (deferred) { deferred.prompt(); try { await deferred.userChoice; } catch (e) {} deferred = null; return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    openSheet('Installer l’application', el('p', '', ios ? 'Touchez le bouton Partager (le carré avec une flèche), puis « Sur l’écran d’accueil ».' : 'Ouvrez le menu ⋮ du navigateur, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».'), act('Compris', '', closeSheet));
  };
  $('installBar').hidden = !!standalone; $('installBar').addEventListener('click', install);
  const backup = () => {
    const data = { app: B.id, date: new Date().toISOString(), me: D.me, rooms: D.rooms, messages: Object.fromEntries(Object.entries(D.msgs).map(([k, v]) => [k, v.map(m => m.kind === 'text' ? m : { ...m, media: { name: m.media.name } })])) };
    const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })); a.download = 'sauvegarde-' + B.id + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const wipe = async () => {
    if (!confirm('Effacer toutes vos discussions et fichiers sur cet appareil ? Cette action est définitive.')) return;
    try { localStorage.removeItem(KEY); } catch (e) {}
    await new Promise(ok => { const r = indexedDB.deleteDatabase('berton-' + B.id); r.onsuccess = r.onerror = r.onblocked = ok; });
    location.hash = ''; location.reload();
  };
  $('setBtn').addEventListener('click', () => {
    const inp = el('input', 'field'); inp.value = D.me.name; inp.maxLength = 40; inp.setAttribute('aria-label', 'Votre nom');
    const nMsg = Object.values(D.msgs).reduce((n, v) => n + v.length, 0);
    openSheet('Réglages', el('small', '', 'Votre nom'), inp,
      act('Enregistrer', '', () => {
        const name = inp.value.trim().replace(/\s+/g, ' ');
        if (name.length < 2) return toast('Écrivez votre nom (2 lettres au moins).');
        D.me.name = name; save(); closeSheet(); toast('Nom enregistré.');
      }),
      ...(standalone ? [] : [act('📲 Installer l’application', 'alt', () => { closeSheet(); install(); })]),
      ...(B.modules.includes('conf') ? [act('🎙 Salle de conférence', 'alt', () => { closeSheet(); MODULES.conf.open(); })] : []),
      act('💾 Sauvegarder mes discussions', 'alt', backup),
      act('Effacer toutes mes données', 'bad', wipe),
      el('small', '', B.name + ' · ' + D.rooms.length + ' groupe(s), ' + nMsg + ' message(s), gardés sur cet appareil.'));
  });

  // ---------- One discussion ----------
  let cur = null, urls = [], lastDay = '', rec = null;
  const nearBottom = () => { const s = $('scroll'); return s.scrollHeight - s.scrollTop - s.clientHeight < 160; };
  const toBottom = () => { const s = $('scroll'); s.scrollTop = s.scrollHeight; };
  const withUrl = (key, cb) => mediaGet(key).then(b => { if (!b) return; const u = URL.createObjectURL(b); urls.push(u); cb(u); }).catch(() => {});

  function msgEl(m) {
    const mine = m.from === D.me.id, row = el('div', 'row ' + (mine ? 'mine' : 'theirs')), b = el('div', 'bubble');
    row.dataset.id = m.id;
    if (!mine) b.append(el('div', 'who', m.name));
    if (m.reply) { const q = el('div', 'quote'); q.append(el('b', '', m.reply.name), el('span', '', m.reply.text)); q.addEventListener('click', e => { e.stopPropagation(); const t = $('msgs').querySelector('[data-id="' + m.reply.id + '"]'); if (t) t.scrollIntoView({ block: 'center' }); else toast('Le message d’origine a été supprimé.'); }); b.append(q); }
    if (m.kind === 'text') b.append(el('div', 'txt', m.text));
    else if (m.kind === 'image') { const i = el('img', 'pic'); i.alt = m.media.name; withUrl(m.id, u => { i.src = u; }); i.addEventListener('click', e => { e.stopPropagation(); $('viewer').firstElementChild.src = i.src; $('viewer').hidden = false; }); b.append(i); }
    else if (m.kind === 'video') { const v = el('video'); v.controls = true; v.preload = 'metadata'; v.playsInline = true; withUrl(m.id, u => { v.src = u; }); v.addEventListener('click', e => e.stopPropagation()); b.append(v); }
    else if (m.kind === 'audio') {
      b.append(el('div', 'cap', m.media.voice ? '🎤 Message vocal · ' + dur(m.media.dur) : '🎵 ' + m.media.name));
      const a = el('audio'); a.controls = true; a.preload = 'metadata'; withUrl(m.id, u => { a.src = u; }); a.addEventListener('click', e => e.stopPropagation()); b.append(a);
    } else {
      const a = el('a', 'file', '📎 ' + m.media.name + ' (' + size(m.media.size) + ')'); a.download = m.media.name; withUrl(m.id, u => { a.href = u; }); a.addEventListener('click', e => e.stopPropagation()); b.append(a);
    }
    b.append(el('div', 'meta', (m.edited ? 'modifié · ' : '') + hhmm(m.t)));
    b.addEventListener('click', () => msgActions(m));
    row.append(b); return row;
  }
  function appendMsg(m) {
    if (dayKey(m.t) !== lastDay) { lastDay = dayKey(m.t); $('msgs').append(el('div', 'day', dayLabel(m.t))); }
    $('msgs').append(msgEl(m));
  }
  let replyTo = null;
  const snippet = m => m.kind === 'text' ? m.text.slice(0, 80) : preview(m);
  const setReply = m => { replyTo = m ? { id: m.id, name: m.name, text: snippet(m) } : null; $('replyBar').hidden = !m; if (m) { $('replyWho').textContent = m.name; $('replyTxt').textContent = snippet(m); $('txt').focus(); } };
  $('replyX').addEventListener('click', () => setReply(null));
  function msgActions(m) {
    const mine = m.from === D.me.id, btns = [act('↩ Répondre', 'alt', () => { closeSheet(); setReply(m); })];
    if (m.kind === 'text') btns.push(act('📋 Copier', 'alt', async () => { closeSheet(); try { await navigator.clipboard.writeText(m.text); toast('Message copié.'); } catch (e) { toast('Copie impossible sur ce navigateur.'); } }));
    if (mine && m.kind === 'text') btns.push(act('✏️ Modifier', 'alt', () => editMsg(m)));
    btns.push(act('🗑 Supprimer', 'bad', () => { closeSheet(); if (confirm('Supprimer ce message ?')) delMsg(m); }));
    openSheet('Message de ' + (mine ? 'vous' : m.name) + ' · ' + hhmm(m.t), ...btns, cancel());
  }
  function editMsg(m) {
    const inp = el('textarea', 'field'); inp.value = m.text; inp.rows = 3; inp.setAttribute('aria-label', 'Message');
    openSheet('Modifier le message', inp, act('Enregistrer', '', () => {
      const t = inp.value.trim(); if (!t) return toast('Le message est vide.');
      if (t !== m.text) { m.text = t; m.edited = true; save(); }
      closeSheet(); refresh();
    }), cancel()); inp.focus();
  }
  function toggleFind(on) {
    $('findBar').hidden = !on; $('findIn').value = '';
    document.querySelectorAll('#msgs .row').forEach(r => { r.hidden = false; });
    if (on) $('findIn').focus();
  }
  $('findIn').addEventListener('input', () => {
    const q = $('findIn').value.trim().toLowerCase();
    document.querySelectorAll('#msgs .row').forEach(r => { r.hidden = !!q && !r.textContent.toLowerCase().includes(q); });
  });
  $('findX').addEventListener('click', () => toggleFind(false));
  function delMsg(m) {
    D.msgs[m.room] = (D.msgs[m.room] || []).filter(x => x.id !== m.id); save();
    if (m.kind !== 'text') mediaDel(m.id);
    openRoom(cur); // simplest way to also drop a day label that became empty
  }
  function openRoom(id) {
    const r = D.rooms.find(x => x.id === id);
    if (!r) { location.hash = ''; return; }
    leaveRoom(); cur = id; lastDay = ''; setReply(null); toggleFind(false);
    $('roomTitle').textContent = r.name; $('msgs').replaceChildren(); $('txt').value = ''; syncComposer();
    view('vRoom');
    for (const m of D.msgs[id] || []) appendMsg(m);
    toBottom();
  }
  function leaveRoom() {
    if (rec) stopRec(false);
    urls.forEach(u => URL.revokeObjectURL(u)); urls = []; cur = null;
  }
  $('back').addEventListener('click', () => { location.hash = ''; });
  $('roomMenu').addEventListener('click', () => roomActions(D.rooms.find(x => x.id === cur)));

  // ---------- Sending ----------
  function addMsg(part) {
    const m = { id: uid(), room: cur, from: D.me.id, name: D.me.name, t: Date.now(), ...(replyTo ? { reply: replyTo } : {}), ...part };
    setReply(null);
    if (!D.msgs[cur]) D.msgs[cur] = [];
    D.msgs[cur].push(m); save(); appendMsg(m); toBottom(); return m;
  }
  async function sendBlob(blob, o) {
    const mime = blob.type || 'application/octet-stream';
    if (blob.size > MAX_FILE) return toast('Fichier trop lourd (' + size(blob.size) + '). Maximum : 200 Mo.');
    const kind = o.voice ? 'audio' : mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : 'file';
    const id = uid();
    try { await mediaPut(id, blob); } catch (e) { return toast('Impossible de garder ce fichier sur l’appareil.'); }
    addMsg({ id, kind, media: { name: o.name, mime, size: blob.size, dur: o.dur || 0, voice: !!o.voice } });
  }
  const sendText = () => { const t = $('txt').value.trim(); if (!t) return; addMsg({ kind: 'text', text: t }); $('txt').value = ''; syncComposer(); };
  function syncComposer() {
    const has = $('txt').value.trim() !== '';
    $('send').hidden = !has; $('mic').hidden = has;
    $('txt').style.height = 'auto'; $('txt').style.height = Math.min($('txt').scrollHeight, 120) + 'px';
  }
  $('txt').addEventListener('input', syncComposer);
  $('txt').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) sendText(); });
  $('send').addEventListener('click', sendText);
  $('fileIn').addEventListener('change', async e => { const fs = [...e.target.files]; e.target.value = ''; for (const f of fs) await sendBlob(f, { name: f.name }); });

  // ---------- Voice messages (low bitrate: little mobile data) ----------
  async function startRec() {
    if (!navigator.mediaDevices || !window.MediaRecorder) return toast('Ce navigateur ne sait pas enregistrer la voix.');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return toast('Microphone refusé : autorisez-le dans les réglages du navigateur.'); }
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t));
    const mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 });
    const r = { mr, stream, chunks: [], t0: Date.now(), type: mr.mimeType || type || 'audio/webm' };
    mr.ondataavailable = e => { if (e.data.size) r.chunks.push(e.data); };
    r.timer = setInterval(() => { $('recTime').textContent = dur((Date.now() - r.t0) / 1000); }, 250);
    rec = r; $('recTime').textContent = '0:00'; $('composer').hidden = true; $('recBar').hidden = false; mr.start();
  }
  function stopRec(send) {
    const r = rec; if (!r) return;
    rec = null; clearInterval(r.timer); $('recBar').hidden = true; $('composer').hidden = false;
    const roomAtStart = cur, seconds = (Date.now() - r.t0) / 1000;
    r.mr.onstop = () => {
      r.stream.getTracks().forEach(t => t.stop());
      if (!send) return;
      if (seconds < 1) return toast('Message vocal trop court.');
      if (cur === roomAtStart) sendBlob(new Blob(r.chunks, { type: r.type }), { name: 'Message vocal', voice: true, dur: seconds });
    };
    if (r.mr.state !== 'inactive') r.mr.stop(); else r.mr.onstop();
  }
  $('mic').addEventListener('click', startRec);
  $('recCancel').addEventListener('click', () => stopRec(false));
  $('recSend').addEventListener('click', () => stopRec(true));

  $('viewer').addEventListener('click', () => { $('viewer').hidden = true; });

  // ---------- Routing ----------
  function route() {
    closeSheet();
    if (!D.me) { leaveRoom(); view('vName'); return; }
    const m = location.hash.match(/^#\/room\/(.+)$/);
    if (m) openRoom(m[1]); else { leaveRoom(); home(); }
  }
  window.addEventListener('hashchange', route);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  route();
})();
