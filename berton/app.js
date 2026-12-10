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
  function showRooms() {
    view('vRooms');
    const list = $('rooms'); list.replaceChildren();
    const rooms = [...D.rooms].sort((a, b) => ((lastMsg(b.id) || b).t) - ((lastMsg(a.id) || a).t));
    for (const r of rooms) {
      const m = lastMsg(r.id), b = el('button', 'room'); b.dataset.room = r.id;
      const mid = el('div', 'mid'); mid.append(el('b', '', r.name), el('div', 'pv', (m && m.from !== D.me.id ? m.name + ' : ' : '') + preview(m)));
      b.append(el('div', 'av', r.name.trim()[0].toUpperCase()), mid);
      if (m) b.append(el('time', '', hhmm(m.t)));
      b.addEventListener('click', () => { location.hash = '#/room/' + r.id; });
      list.append(b);
    }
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
  $('setBtn').addEventListener('click', () => {
    const inp = el('input', 'field'); inp.value = D.me.name; inp.maxLength = 40; inp.setAttribute('aria-label', 'Votre nom');
    const ok = el('button', 'btn', 'Enregistrer'), info = el('small', '', B.name + ' · mode local, sur cet appareil.');
    ok.addEventListener('click', () => {
      const name = inp.value.trim().replace(/\s+/g, ' ');
      if (name.length < 2) return toast('Écrivez votre nom (2 lettres au moins).');
      D.me.name = name; save(); closeSheet(); toast('Nom enregistré.');
    });
    openSheet('Réglages', el('small', '', 'Votre nom'), inp, ok, info);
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
    if (m.kind === 'text') b.append(el('div', 'txt', m.text));
    else if (m.kind === 'image') { const i = el('img', 'pic'); i.alt = m.media.name; withUrl(m.id, u => { i.src = u; }); i.addEventListener('click', e => { e.stopPropagation(); $('viewer').firstElementChild.src = i.src; $('viewer').hidden = false; }); b.append(i); }
    else if (m.kind === 'video') { const v = el('video'); v.controls = true; v.preload = 'metadata'; v.playsInline = true; withUrl(m.id, u => { v.src = u; }); v.addEventListener('click', e => e.stopPropagation()); b.append(v); }
    else if (m.kind === 'audio') {
      b.append(el('div', 'cap', m.media.voice ? '🎤 Message vocal · ' + dur(m.media.dur) : '🎵 ' + m.media.name));
      const a = el('audio'); a.controls = true; a.preload = 'metadata'; withUrl(m.id, u => { a.src = u; }); a.addEventListener('click', e => e.stopPropagation()); b.append(a);
    } else {
      const a = el('a', 'file', '📎 ' + m.media.name + ' (' + size(m.media.size) + ')'); a.download = m.media.name; withUrl(m.id, u => { a.href = u; }); a.addEventListener('click', e => e.stopPropagation()); b.append(a);
    }
    b.append(el('div', 'meta', hhmm(m.t)));
    if (mine) { const d = el('button', 'del', 'Supprimer'); d.addEventListener('click', e => { e.stopPropagation(); delMsg(m); }); b.append(d); }
    b.addEventListener('click', () => b.classList.toggle('sel'));
    row.append(b); return row;
  }
  function appendMsg(m) {
    if (dayKey(m.t) !== lastDay) { lastDay = dayKey(m.t); $('msgs').append(el('div', 'day', dayLabel(m.t))); }
    $('msgs').append(msgEl(m));
  }
  function delMsg(m) {
    D.msgs[m.room] = (D.msgs[m.room] || []).filter(x => x.id !== m.id); save();
    if (m.kind !== 'text') mediaDel(m.id);
    openRoom(cur); // simplest way to also drop a day label that became empty
  }
  function openRoom(id) {
    const r = D.rooms.find(x => x.id === id);
    if (!r) { location.hash = ''; return; }
    leaveRoom(); cur = id; lastDay = '';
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
  $('roomMenu').addEventListener('click', () => {
    const r = D.rooms.find(x => x.id === cur), del = el('button', 'btn bad', 'Supprimer ce groupe'), no = el('button', 'btn alt', 'Annuler');
    del.addEventListener('click', () => {
      if (D.rooms.length < 2) { closeSheet(); return toast('Gardez au moins un groupe.'); }
      if (!confirm('Supprimer « ' + r.name + ' » et tous ses messages ?')) return;
      (D.msgs[r.id] || []).forEach(m => { if (m.kind !== 'text') mediaDel(m.id); });
      D.rooms = D.rooms.filter(x => x.id !== r.id); delete D.msgs[r.id]; save(); closeSheet(); location.hash = '';
    });
    no.addEventListener('click', closeSheet); openSheet(r.name, del, no);
  });

  // ---------- Sending ----------
  function addMsg(part) {
    const m = { id: uid(), room: cur, from: D.me.id, name: D.me.name, t: Date.now(), ...part };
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
