// Deliveries: who delivers what to whom, status, and cash collected on delivery. Delivery drivers only see their own.
(() => {
  'use strict';
  const App = window.App, $ = App.$, esc = App.esc, F = App.f;
  const ST = { todo: ['À livrer', 'warn'], route: ['En route', 'blue'], done: ['Livrée', 'ok'], failed: ['Échec', 'bad'] };
  const st = { f: 'open' };
  const drivers = () => App.users().filter(u => u.role === 'livreur' && u.active !== false);
  const mine = () => App.multi() && App.user && App.user.role === 'livreur';
  const visible = () => App.db.deliveries.filter(d => !mine() || d.driverId === App.user.id);
  const pill = s => `<span class="pill ${ST[s][1]}">${ST[s][0]}</span>`;
  const maps = a => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a);
  const tel = p => String(p || '').replace(/[^+\d]/g, '');

  App.views.livraisons = () => {
    const all = visible(), open = all.filter(d => d.status !== 'done');
    const l = (st.f === 'open' ? open : st.f === 'done' ? all.filter(d => d.status === 'done') : all).slice().sort((a, b) => (st.f === 'done' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
    const chips = (mine() ? [['open', `À faire (${open.length})`], ['done', 'Terminées']] : [['open', `À faire (${open.length})`], ['done', 'Livrées'], ['all', 'Toutes']]).map(([k, t]) => `<button class="chip ${st.f === k ? 'on' : ''}" data-act="dl_filter" data-f="${k}">${t}</button>`).join('');
    return {
      title: mine() ? 'Mes livraisons' : 'Livraisons', back: mine() ? '' : 'more', nav: 'more',
      html: `${mine() ? '' : '<div class="bar"><button class="btn" data-act="newdl">+ Livraison</button></div>'}<div class="chips">${chips}</div>` +
        (l.length ? l.map(card).join('') : `<div class="empty">${st.f === 'open' ? 'Aucune livraison à faire. 🎉' : 'Aucune livraison.'}</div>`) + (mine() ? App.soloFoot() : '')
    };
  };
  const cardSolo = d => {
    const c = App.client(d.clientId), inv = App.invoice(d.invoiceId), due = d.collect && inv ? App.invDue(inv) : 0, ph = d.phone || (c && c.phone) || '', active = d.status !== 'done';
    return `<div class="card"><div class="spread"><b style="font-size:18px">${esc(App.cname(c))}</b>${pill(d.status)}</div>
      <p style="font-size:16px;margin:10px 0 4px"><b>📍 ${esc(d.address || 'Adresse non renseignée')}</b></p>${inv ? `<p class="mut" style="margin:4px 0">📄 Bon de livraison <b>${esc(App.blNo(inv))}</b></p>` : ''}
      ${d.items ? `<p class="mut" style="margin:4px 0">📦 ${esc(d.items)}</p>` : ''}${due > 0.004 ? `<p style="margin:4px 0"><b class="warn">À encaisser : ${App.fmt(due, inv.currency)}</b></p>` : ''}${d.note ? `<p class="mut" style="margin:4px 0">📝 ${esc(d.note)}</p>` : ''}${d.status === 'done' ? `<p class="mut" style="margin:4px 0">Livrée le ${App.fdate(d.doneAt)}${d.collected ? ' · encaissé ' + App.fmt(d.collected, d.collectedCur) : ''}</p>` : ''}
      <div class="bar" style="margin-top:10px">${ph ? `<a class="btn sec" href="tel:${esc(tel(ph))}" style="text-decoration:none">📞 Appeler</a>` : ''}${d.address ? `<a class="btn sec" href="${maps(d.address)}" target="_blank" rel="noopener" style="text-decoration:none">🗺️ Itinéraire</a>` : ''}</div>
      ${active ? `<div class="bar" style="margin-top:8px"><button class="btn" data-act="dl_done" data-id="${d.id}" style="flex:1">✓ Livré</button><button class="btn del" data-act="dl_fail" data-id="${d.id}" style="flex:1">✗ Non livré</button></div>` : ''}</div>`;
  };
  const card = d => {
    if (mine()) return cardSolo(d);
    const c = App.client(d.clientId), inv = App.invoice(d.invoiceId), due = inv ? App.invDue(inv) : 0, active = d.status !== 'done', ph = d.phone || (c && c.phone) || '';
    const w = ph ? App.waUrl(ph, `Bonjour ${(c && c.first) || ''}, votre livraison CISPOLstore est en route.`) : '';
    return `<div class="card"><div class="spread"><b>${esc(App.cname(c))}</b>${pill(d.status)}</div>
      <div class="mut" style="margin:4px 0">${esc(d.items || '—')}</div>
      <dl class="kv"><dt>Adresse</dt><dd>${esc(d.address || '—')}</dd><dt>Date</dt><dd>${App.fdate(d.date)}${d.driverName ? ' · ' + esc(d.driverName) : ''}</dd>${inv ? `<dt>Bon</dt><dd><b>${esc(App.blNo(inv))}</b></dd><dt>Facture</dt><dd>${esc(inv.number)}${d.collect ? ' · encaissé par le livreur' : ''}${due > 0.004 ? ` · <b class="warn">à encaisser ${App.fmt(due, inv.currency)}</b>` : ' · réglée'}</dd>` : ''}${d.note ? `<dt>Note</dt><dd>${esc(d.note)}</dd>` : ''}${d.status === 'done' ? `<dt>Livrée le</dt><dd>${App.fdate(d.doneAt)}${d.collected ? ' · encaissé ' + App.fmt(d.collected, d.collectedCur) : ''}</dd>` : ''}</dl>
      <div class="bar" style="margin-top:8px">${ph ? `<a class="btn sm sec" href="tel:${esc(tel(ph))}" style="text-decoration:none">📞</a>` : ''}${w ? `<a class="btn sm sec" href="${w}" target="_blank" rel="noopener" style="text-decoration:none">💬</a>` : ''}${d.address ? `<a class="btn sm sec" href="${maps(d.address)}" target="_blank" rel="noopener" style="text-decoration:none">🗺️ Itinéraire</a>` : ''}
        ${active ? `${d.status === 'todo' || d.status === 'failed' ? `<button class="btn sm sec" data-act="dl_go" data-id="${d.id}">▶ En route</button>` : ''}<button class="btn sm" data-act="dl_done" data-id="${d.id}">✓ Livrée</button><button class="btn sm del" data-act="dl_fail" data-id="${d.id}">✗ Échec</button>` : ''}
        ${inv ? `<button class="btn sm sec" data-act="dl_note" data-id="${d.id}" title="Bon de livraison">📄 Bon</button>` : ''}${mine() ? '' : `<button class="btn sm sec" data-act="editdl" data-id="${d.id}">✏️</button>`}</div></div>`;
  };
  App.actions.dl_filter = d => { st.f = d.f; App.refresh(); };
  const find = id => App.db.deliveries.find(d => d.id === id);
  const who = () => (App.multi() && App.user ? App.user.name : 'Livreur');
  App.actions.dl_go = d => { const x = find(d.id); if (!x) return; x.status = 'route'; App.log(x.clientId, 'Livraison en route'); App.save(); App.refresh(); };
  App.actions.dl_fail = d => {
    const x = find(d.id); if (!x) return;
    App.modal('Colis non livré', `<p>${esc(App.cname(App.client(x.clientId)))}</p>${F.text('f_why', 'Motif', '', 'placeholder="Client absent, adresse introuvable…"')}`, () => {
      x.status = 'failed'; x.note = [x.note, App.v('f_why')].filter(Boolean).join(' · '); App.log(x.clientId, 'Livraison échouée : ' + (App.v('f_why') || 'sans motif')); App.save(); App.refresh();
    }, 'Enregistrer');
  };
  App.actions.dl_done = d => {
    const x = find(d.id); if (!x) return; const inv = App.invoice(x.invoiceId), due = inv && x.collect ? App.invDue(inv) : 0;
    App.modal('Colis livré', `<p>${esc(App.cname(App.client(x.clientId)))}</p>${due > 0.004 ? `<div class="row">${F.num('f_amt', `Montant encaissé (${inv.currency})`, Math.round(due * 100) / 100)}${F.sel('f_m', 'Mode', App.PAY_MODES, 'Cash')}</div><p class="mut">Mettez 0 si le client ne paie pas à la livraison.</p>` : '<p class="mut">Confirmer que le colis a bien été remis au client.</p>'}`, () => {
      const amt = due > 0.004 ? App.n('f_amt') : 0;
      x.status = 'done'; x.doneAt = App.today();
      if (amt > 0) { App.db.payments.push({ id: App.uid(), date: App.today(), clientId: x.clientId, invoiceId: inv.id, amount: amt, currency: inv.currency, mode: App.v('f_m') || 'Cash', ref: 'Livraison', comment: 'Encaissé à la livraison par ' + who() }); x.collected = amt; x.collectedCur = inv.currency; }
      App.log(x.clientId, `Livraison effectuée par ${who()}${amt > 0 ? ' · encaissé ' + App.fmt(amt, inv.currency) : ''}`);
      App.save(); App.toast('Livraison enregistrée'); App.refresh();
    }, 'Oui, livré');
  };

  App.actions.newdl = () => App.deliveryForm();
  App.actions.editdl = d => App.deliveryForm(find(d.id));
  App.actions.deldl = d => { const x = find(d.id); if (!x || !App.confirm('Supprimer cette livraison ?')) return; App.db.deliveries = App.db.deliveries.filter(y => y !== x); App.close(); App.save(); App.refresh(); };
  App.deliveryForm = (x, pre = {}) => {
    const isNew = !x; x = x || { clientId: pre.clientId || '', invoiceId: pre.invoiceId || '', address: '', phone: '', items: '', date: App.today(), driverId: '', driverName: '', status: 'todo', note: '', collect: false };
    if (!App.db.clients.length) return App.toast("Créez d'abord un client");
    const invOpts = cid => [['', '— Aucune —'], ...App.db.invoices.filter(i => i.clientId === cid).sort((a, b) => b.date.localeCompare(a.date)).map(i => [i.id, `${i.number} · ${App.fmt(App.invTotal(i), i.currency)}${App.invDue(i) > 0.004 ? ' · reste ' + App.fmt(App.invDue(i), i.currency) : ''}`])];
    const drv = drivers();
    App.modal(isNew ? 'Nouvelle livraison' : 'Modifier la livraison',
      `${F.sel('f_c', 'Client', App.clientOpts('— Choisir —'), x.clientId)}${F.sel('f_i', 'Facture liée', invOpts(x.clientId), x.invoiceId)}${F.sel('f_col', 'Le livreur encaisse la facture ?', [['0', 'Non'], ['1', 'Oui (montant restant)']], x.collect ? '1' : '0')}${F.area('f_it', 'À livrer', x.items)}
       ${F.text('f_ad', 'Adresse de livraison', x.address)}<div class="row">${F.text('f_ph', 'Téléphone', x.phone, 'type="tel"')}${F.date('f_d', 'Date', x.date)}</div>
       ${App.multi() ? F.sel('f_dr', 'Livreur', [['', '— Non assigné —'], ...drv.map(u => [u.id, u.name])], x.driverId) : F.text('f_drn', 'Livreur', x.driverName)}${isNew ? '' : F.sel('f_s', 'Statut', Object.entries(ST).map(([k, v]) => [k, v[0]]), x.status)}${F.area('f_n', 'Note', x.note)}
       ${isNew ? '' : `<div class="bar"><button type="button" class="btn sm del" data-act="deldl" data-id="${x.id}">Supprimer</button></div>`}`,
      () => {
        if (!App.v('f_c')) { App.toast('Choisissez un client'); return false; }
        const drId = App.multi() ? App.v('f_dr') : '', u = drv.find(z => z.id === drId);
        Object.assign(x, { clientId: App.v('f_c'), invoiceId: App.v('f_i'), items: App.v('f_it'), address: App.v('f_ad'), phone: App.v('f_ph'), date: App.v('f_d') || App.today(), driverId: drId, driverName: App.multi() ? (u ? u.name : '') : App.v('f_drn'), note: App.v('f_n'), collect: App.v('f_col') === '1' && !!App.v('f_i') });
        if (!isNew) x.status = App.v('f_s') || x.status;
        if (isNew) { x.id = App.uid(); App.db.deliveries.push(x); App.log(x.clientId, 'Livraison planifiée' + (x.driverName ? ' (' + x.driverName + ')' : '')); }
        App.save(); App.toast('Livraison enregistrée'); App.refresh();
      });
    const fill = () => {
      const c = App.client($('f_c').value); $('f_i').innerHTML = App.opts(invOpts($('f_c').value), '');
      if (c && !$('f_ad').value) $('f_ad').value = c.installAddr || c.address || ''; if (c && !$('f_ph').value) $('f_ph').value = c.phone || '';
    };
    $('f_c').onchange = () => { $('f_ad').value = ''; $('f_ph').value = ''; fill(); };
    $('f_i').onchange = () => { const i = App.invoice($('f_i').value); if (i && !$('f_it').value) $('f_it').value = i.lines.filter(l => !/^abonnement/i.test(l.desc)).map(l => `${l.qty} × ${l.desc}`).join(', '); };
    if (isNew && x.clientId) fill();
  };

  // ---------- Delivery note (bon de livraison): same header / boxes / footer as the invoice, no prices ----------
  // number derived from the invoice (FAC-2026-0002 -> BL-2026-0002): nothing extra to store
  App.blNo = i => 'BL-' + String(i.number).replace(/^[A-Z]+-/, '');
  App.blFileName = i => App.docName(App.cname(App.client(i.clientId)), 'Bon de livraison ' + App.blNo(i));
  App.deliveryNoteDoc = (i, logo, stamp) => {
    const K = App.docKit, co = App.db.settings.company, c = App.client(i.clientId);
    const dl = App.db.deliveries.filter(d => d.invoiceId === i.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
    let ls = i.lines.filter(l => !/^(abonnement|installation)/i.test(l.desc)); if (!ls.length) ls = i.lines;
    const qty = ls.reduce((a, l) => a + (+l.qty || 0), 0);
    const rows = ls.map((l, n) => { const pr = l.pid && App.prod(l.pid); return `<tr><td>${esc(l.ref || (pr && pr.ref) || App.lineRef(n))}</td><td>${esc(l.desc).replace(/ \(/, '<br>(')}</td><td class="r">${App.nf(l.qty, 2)}${l.unit ? ' ' + esc(l.unit) : ''}</td><td class="r">${App.nf(l.qty, 2)}${l.unit ? ' ' + esc(l.unit) : ''}</td><td style="text-align:center">☐</td></tr>`; }).join('');
    const adr = (dl && dl.address) || (c && (c.installAddr || c.address)) || '—', ph = (dl && dl.phone) || (c && c.phone) || '';
    const empty = `<div style="height:2.4cm"></div>`;
    return `<div class="paper">${K.head(co, logo)}
      ${K.boxes('BON DE LIVRAISON', [['Numéro', `<b>${esc(App.blNo(i))}</b>`], ['Date', App.fdate((dl && dl.date) || App.today())], ['Facture', esc(i.number) + ' du ' + App.fdate(i.date)], co.city && ['Lieu', esc(co.city)], dl && dl.driverName && ['Livreur', esc(dl.driverName)]], 'LIVRÉ À', [['Nom', `<b>${esc(App.cname(c))}</b>`], ['Code Client', esc(c ? c.code : '—')], ['Adresse de livraison', esc(adr)], ph && ['Téléphone', esc(ph)]])}
      <table class="items"><thead><tr><th style="width:14%">Référence</th><th>Désignation</th><th class="r" style="width:14%">Commandé</th><th class="r" style="width:14%">Livré</th><th style="width:11%;text-align:center">Conforme</th></tr></thead><tbody>${rows}</tbody></table>
      <table class="tots"><tr class="net"><td>TOTAL ARTICLES LIVRÉS :</td><td>${App.nf(qty, 2)}</td></tr></table>
      <div class="wb"><b>Observations : </b>${dl && dl.note ? esc(dl.note) : '<span style="color:#718096">Réserves éventuelles à porter ci-dessous avant signature.</span>'}<br><i>Le client reconnaît avoir reçu les articles ci-dessus, vérifiés en sa présence. Toute réserve doit être notée à la livraison.</i></div>
      <table class="sg"><tr><td class="s2">${empty}</td><td class="gp"></td><td class="s2"><img src="${esc(stamp || co.stamp || 'stamp.png')}" alt=""></td></tr><tr><td class="ln">Le client<br><small>Nom, date et signature — « Reçu en bon état »</small></td><td class="gp"></td><td class="ln">Le livreur · ${esc(co.name)}</td></tr></table>
      ${K.foot(stamp, true)}</div>`;
  };
  const blInv = id => App.invoice(id);
  App.actions.blprint = async d => { const i = blInv(d.id); if (i) App.docKit.print(App.blFileName(i), App.deliveryNoteDoc(i, await App.docKit.logoData(), await App.docKit.stampData())); };
  App.actions.blpdf = async d => { const i = blInv(d.id); if (i) App.sharePdf(`${App.blFileName(i)}.pdf`, App.deliveryNoteDoc(i, await App.docKit.logoData(), await App.docKit.stampData())); };
  App.actions.blword = async d => { const i = blInv(d.id); if (!i) return; const K = App.docKit;
    App.download(`${App.blFileName(i)}.doc`, `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(App.blFileName(i))}</title><style>body{margin:0}@page{size:A4;margin:1.4cm 1.5cm 1.1cm}${K.DOC_CSS()}</style></head><body>${App.deliveryNoteDoc(i, await K.logoData(), await K.stampData())}${K.made()}</body></html>`, 'application/msword'); };
  // from a delivery card: its linked invoice
  App.actions.dl_note = d => { const x = find(d.id); if (x && x.invoiceId) App.actions.blprint({ id: x.invoiceId }); };
  // shortcut from an invoice
  App.actions.dl_fromInv = d => { const i = App.invoice(d.id); App.deliveryForm(null, { clientId: i.clientId, invoiceId: i.id }); };
})();
