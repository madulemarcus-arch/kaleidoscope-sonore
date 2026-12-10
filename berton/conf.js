// Berton conference room: spaces, conferences, floor queue (raise hand) and live audio through LiveKit.
// The server (Supabase) decides who may speak; this file only shows it and asks. All text goes through textContent.
(() => {
  'use strict';
  if (!window.BertonApp) return;
  const A = window.BertonApp, $ = A.$, el = A.el, toast = A.toast, B = A.B, cfg = window.BERTON_CONFIG || {};
  let sb = null, me = null, myName = '', rt = null, lk = null, joined = null;
  const loaded = {};
  const loadScript = src => loaded[src] || (loaded[src] = new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('load ' + src)); document.head.append(s); }));
  const un = ({ data, error }) => { if (error) throw error; return data; };
  const msg = e => ({ not_admin: 'Réservé au modérateur.', not_live: 'La conférence n’a pas commencé.', not_in_queue: 'Cette personne n’est plus dans la file.', invalid_code: 'Code inconnu.' })[e && e.message] || (e && e.message) || 'Erreur.';
  const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(msg(e)); } };
  const body = () => $('confBody');
  const screen = (title, back, ...nodes) => { $('confTitle').textContent = title; $('confBack').onclick = back; body().replaceChildren(...nodes); A.showConf(); };
  const btn = (txt, cls, fn) => { const b = el('button', 'btn ' + (cls || ''), txt); b.addEventListener('click', guard(fn)); return b; };
  const field = (ph, type) => { const i = el('input', 'field'); i.placeholder = ph; if (type) i.type = type; return i; };
  const wrap = (...n) => { const d = el('div', 'cwrap'); d.append(...n); return d; };

  async function client() {
    if (sb) return sb;
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) throw new Error('Serveur non configuré.');
    await loadScript('vendor/supabase.js');
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'berton-auth' } });
    return sb;
  }
  const home = () => { leave(); location.hash = ''; A.home(); };

  // ---------- Sign in (same accounts as the other apps: phone digits + password) ----------
  async function open() {
    try { await client(); } catch (e) { return screen(B.name, home, wrap(el('p', 'banner', 'Le serveur de conférence n’est pas encore configuré.'))); }
    const { data } = await sb.auth.getSession();
    me = data.session ? data.session.user : null;
    if (me) spaces(); else login();
  }
  function login() {
    const ph = field('Numéro de téléphone', 'tel'), pw = field('Mot de passe', 'password'), nm = field('Votre nom (nouveau compte)');
    const creds = () => {
      const digits = ph.value.replace(/\D/g, '');
      if (digits.length < 6) throw new Error('Numéro trop court.');
      if (!pw.value) throw new Error('Écrivez le mot de passe.');
      return { email: digits + '@tel.elongo.app', password: pw.value.length < 6 ? pw.value + '#elongo' : pw.value };
    };
    const ok = u => { me = u; myName = nm.value.trim(); spaces(); };
    screen('Conférence', home, wrap(
      el('p', 'banner', 'Connectez-vous avec votre numéro de téléphone.'), ph, pw,
      btn('Se connecter', '', async () => ok(un(await sb.auth.signInWithPassword(creds())).user)),
      el('p', 'hint', 'Première fois ? Écrivez aussi votre nom puis créez le compte.'), nm,
      btn('Créer mon compte', 'alt', async () => {
        if (nm.value.trim().length < 2) throw new Error('Écrivez votre nom.');
        const d = un(await sb.auth.signUp(creds())); if (!d.session) throw new Error('Compte créé : connectez-vous.'); ok(d.user);
      })));
  }

  // ---------- Spaces ----------
  const myLabel = () => myName || (A.me() && A.me().name) || 'Membre';
  async function spaces() {
    const mem = un(await sb.from('berton_members').select('space_id, role, approved, name').eq('user_id', me.id));
    const ids = mem.filter(m => m.approved).map(m => m.space_id);
    const sps = ids.length ? un(await sb.from('berton_spaces').select('id, name, code, brand').in('id', ids).eq('brand', B.id)) : [];
    const list = el('div');
    sps.forEach(s => { const r = el('button', 'room'); r.append(el('div', 'av', s.name.slice(0, 1).toUpperCase()), (() => { const m = el('div', 'mid'); m.append(el('b', '', s.name), el('div', 'pv', mem.find(x => x.space_id === s.id).role === 'admin' ? 'Modérateur · code ' + s.code : 'Membre')); return m; })()); r.addEventListener('click', guard(() => space(s, mem.find(x => x.space_id === s.id).role))); list.append(r); });
    const pending = mem.filter(m => !m.approved).length;
    const nm = field('Nom de l’espace'), code = field('Code d’invitation');
    screen('Conférence', home, list,
      pending ? el('p', 'banner', 'Demande en attente d’acceptation par le modérateur.') : el('span'),
      wrap(el('h3', '', 'Créer un espace'), nm, btn('Créer', '', async () => {
        if (nm.value.trim().length < 2) throw new Error('Donnez un nom.');
        un(await sb.rpc('berton_create_space', { p_brand: B.id, p_name: nm.value.trim(), p_user_name: myLabel() })); spaces();
      }), el('h3', '', 'Rejoindre un espace'), code, btn('Demander à entrer', 'alt', async () => {
        un(await sb.rpc('berton_join', { p_code: code.value.trim(), p_user_name: myLabel() })); toast('Demande envoyée au modérateur.'); spaces();
      }), btn('Se déconnecter', 'alt', async () => { await sb.auth.signOut(); me = null; login(); })));
  }

  // ---------- One space: conferences and members ----------
  async function space(s, role) {
    const admin = role === 'admin';
    const confs = un(await sb.from('berton_conferences').select('*').eq('space_id', s.id).order('created_at', { ascending: false }));
    const list = el('div');
    confs.forEach(c => { const r = el('button', 'room'); const m = el('div', 'mid'); m.append(el('b', '', c.title), el('div', 'pv', { planned: 'Prévue', live: '🔴 En direct', ended: 'Terminée' }[c.status])); r.append(el('div', 'av', '🎙'), m); r.addEventListener('click', guard(() => room(c, s, role))); list.append(r); });
    const nodes = [list];
    if (admin) {
      const t = field('Titre de la conférence');
      nodes.push(wrap(el('h3', '', 'Nouvelle conférence'), t, btn('Créer', '', async () => {
        if (t.value.trim().length < 2) throw new Error('Donnez un titre.');
        un(await sb.rpc('berton_create_conference', { p_space: s.id, p_title: t.value.trim(), p_planned: null })); space(s, role);
      })));
      const mem = un(await sb.from('berton_members').select('user_id, name, approved').eq('space_id', s.id));
      const wait = mem.filter(m => !m.approved);
      if (wait.length) {
        const w = wrap(el('h3', '', 'Demandes d’entrée'));
        wait.forEach(m => { const row = el('div', 'prow'); row.append(el('span', '', m.name), btn('Accepter', '', async () => { un(await sb.rpc('berton_decide', { p_space: s.id, p_user: m.user_id, p_ok: true })); space(s, role); }), btn('Refuser', 'alt', async () => { un(await sb.rpc('berton_decide', { p_space: s.id, p_user: m.user_id, p_ok: false })); space(s, role); })); w.append(row); });
        nodes.push(w);
      }
    }
    screen(s.name, guard(spaces), ...nodes);
  }

  // ---------- Conference room ----------
  function leave() {
    if (rt) { sb.removeChannel(rt); rt = null; }
    if (lk) { try { lk.disconnect(); } catch (e) {} lk = null; }
    document.querySelectorAll('audio[data-lk]').forEach(a => a.remove()); joined = null;
  }
  async function room(c0, s, role) {
    leave();
    const admin = role === 'admin', st = { c: c0, floor: [], canPublish: false, audio: false };
    const status = el('p', 'banner'), cur = el('div', 'speaker'), queue = el('div'), acts = el('div', 'acts'), audioBtn = el('div');
    const refresh = async () => {
      st.c = un(await sb.from('berton_conferences').select('*').eq('id', c0.id).single());
      st.floor = un(await sb.from('berton_floor').select('*').eq('conference_id', c0.id).in('status', ['queued', 'speaking']).order('requested_at'));
      draw(); await sync();
    };
    const mine = () => st.floor.find(f => f.user_id === me.id);
    const call = (fn, args) => guard(async () => { un(await sb.rpc(fn, args)); await refresh(); })();
    function draw() {
      const c = st.c, sp = st.floor.find(f => f.status === 'speaking'), q = st.floor.filter(f => f.status === 'queued'), m = mine();
      status.textContent = c.status === 'live' ? '🔴 En direct' : c.status === 'planned' ? 'Pas encore commencée' : 'Conférence terminée';
      cur.textContent = sp ? '🎤 ' + sp.name + (sp.user_id === me.id ? ' (vous)' : '') + ' a la parole' : 'Personne ne parle';
      queue.replaceChildren(...(q.length ? [el('h3', '', 'Mains levées')] : []), ...q.map(f => { const r = el('div', 'prow'); r.append(el('span', '', f.name)); if (admin) { r.append(btn('Donner la parole', '', () => call('berton_give_floor', { p_conf: c.id, p_user: f.user_id })), btn('Refuser', 'alt', () => call('berton_decline_floor', { p_conf: c.id, p_user: f.user_id }))); } return r; }));
      const a = [];
      if (admin && c.status === 'planned') a.push(btn('Démarrer la conférence', '', () => call('berton_set_conference', { p_conf: c.id, p_status: 'live' })));
      if (admin && c.status === 'live') { a.push(btn('Terminer la conférence', 'bad', () => call('berton_set_conference', { p_conf: c.id, p_status: 'ended' }))); if (sp) a.push(btn('Reprendre la parole', 'alt', () => call('berton_give_floor', { p_conf: c.id, p_user: null }))); }
      if (c.status === 'live') {
        if (m && m.status === 'speaking') a.push(btn('Rendre la parole', 'alt', () => call('berton_release_floor', { p_conf: c.id })));
        else if (m) a.push(btn('✋ Baisser la main', 'alt', () => call('berton_withdraw', { p_conf: c.id })));
        else a.push(btn('✋ Lever la main', '', () => call('berton_ask_floor', { p_conf: c.id })));
      }
      acts.replaceChildren(...a);
      audioBtn.replaceChildren(...(c.status !== 'ended' && (c.status === 'live' || admin) && !joined ? [btn('Rejoindre l’audio', '', () => connect())] : []));
    }
    // Reconnect when the right to speak changes: the server fixes it inside the token.
    async function sync() {
      if (!joined || st.c.status === 'ended') { if (joined && st.c.status === 'ended') { leave(); toast('La conférence est terminée.'); draw(); } return; }
      const m = mine(), want = !!(m && m.status === 'speaking');
      if (want !== st.canPublish) await connect();
    }
    async function connect() {
      if (lk) { try { lk.disconnect(); } catch (e) {} lk = null; }
      const { data: ses } = await sb.auth.getSession();
      const r = await fetch(cfg.supabaseUrl + '/functions/v1/berton-token', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + ses.session.access_token }, body: JSON.stringify({ conference_id: c0.id }) });
      const j = await r.json();
      if (!r.ok) { joined = null; draw(); return toast({ server_not_configured: 'Le serveur d’appel n’est pas encore activé.', not_live: 'La conférence n’a pas commencé.', ended: 'Conférence terminée.' }[j.error] || 'Impossible de rejoindre l’audio.'); }
      await loadScript('vendor/livekit-client.umd.js');
      const L = window.LivekitClient, room = new L.Room({ adaptiveStream: false, dynacast: true });
      room.on(L.RoomEvent.TrackSubscribed, (t, p, pub) => { if (t.kind === 'audio') { const a = t.attach(); a.dataset.lk = '1'; document.body.append(a); } });
      room.on(L.RoomEvent.TrackUnsubscribed, t => t.detach().forEach(a => a.remove()));
      await room.connect(j.url, j.token);
      st.canPublish = j.canPublish; joined = true; lk = room;
      if (j.canPublish) { try { await room.localParticipant.setMicrophoneEnabled(true); } catch (e) { toast('Microphone refusé : autorisez-le dans le navigateur.'); } }
      draw();
    }
    screen(c0.title, () => { leave(); space(s, role); }, wrap(status, cur, acts, audioBtn, queue));
    rt = sb.channel('berton-conf-' + c0.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'berton_floor', filter: 'conference_id=eq.' + c0.id }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'berton_conferences', filter: 'id=eq.' + c0.id }, () => refresh())
      .subscribe();
    await refresh();
  }

  window.BertonConf = { open };
})();
