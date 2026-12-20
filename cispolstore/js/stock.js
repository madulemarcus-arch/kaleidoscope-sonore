// Stock (products, in/out movements, cable in metres) and suppliers.
(() => {
  'use strict';
  const App = window.App, $ = App.$, esc = App.esc, F = App.f;
  const unitLabel = p => p.unit === 'm' ? 'm' : '';
  const qtyText = p => App.tracked(p) ? `${App.nf(p.qty, 2)}${p.unit === 'm' ? ' m' : ''}` : '∞';
  const stClass = p => !App.tracked(p) ? '' : p.qty <= 0 ? 'bad' : p.qty <= (p.min || 0) ? 'warn' : 'ok';
  const supOpts = () => [['', '— Aucun —'], ...App.db.suppliers.map(s => [s.id, s.name])];
  const prodOpts = (only) => App.db.products.filter(p => !only || App.tracked(p)).sort((a, b) => a.name.localeCompare(b.name)).map(p => [p.id, `${p.name}${App.tracked(p) ? ` (${qtyText(p)})` : ''}`]);

  // ---------- Stock list ----------
  const st = { cat: 'all', q: '', f: 'all', byVal: false };
  // value of a product in stock: quantity x purchase price (sale price when the costs are hidden), same basis as the total on top of the screen
  const stockVal = p => App.tracked(p) ? (+p.qty || 0) * (App.can('costs') ? +p.cost || 0 : +p.price || 0) : 0;
  const FILT = { all: ['Tous', () => true], stock: ['En stock', p => App.tracked(p) && p.qty > 0], low: ['Stock bas', p => App.tracked(p) && p.qty <= (p.min || 0)], out: ['Épuisés', p => App.tracked(p) && p.qty <= 0], nostock: ['Sans stock', p => !App.tracked(p)] };
  const drawList = () => {
    const q = st.q.toLowerCase();
    const l = App.db.products.filter(p => (st.cat === 'all' || p.cat === st.cat) && FILT[st.f][1](p) && (!q || (p.name + ' ' + p.ref + ' ' + p.cat).toLowerCase().includes(q))).sort((a, b) => st.byVal ? stockVal(b) - stockVal(a) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name));
    const total = App.db.products.reduce((a, x) => a + stockVal(x), 0);
    $('plist').innerHTML = l.length ? `<div class="list">${l.map(p => {
      const sup = App.supplier(p.supplierId);
      return `<div class="item" role="button" tabindex="0" data-act="go" data-v="product" data-id="${p.id}"><div class="grow"><b>${esc(p.name)}</b><small>${esc(p.cat)}${p.ref ? ' · ' + esc(p.ref) : ''}${sup ? ' · ' + esc(sup.name) : ''}</small><small>${App.can('costs') ? 'Achat : ' + App.fmt(p.cost) + ' | ' : ''}Vente : ${App.fmt(p.price)}${p.unit === 'm' ? ' / m' : ''}</small>${st.byVal && App.tracked(p) ? `<small><b>Valeur : ${App.fmt(stockVal(p))}</b> · ${total > 0 ? Math.round(stockVal(p) / total * 1000) / 10 : 0} % du stock</small>` : ''}</div>
        <div class="end"><span class="pill ${stClass(p)}" style="font-size:13px">${App.tracked(p) ? 'En stock : ' + qtyText(p) : 'Sans stock'}</span>
        ${App.can('stockedit') ? `<span><button class="btn sm sec" data-act="stin" data-id="${p.id}">＋</button> <button class="btn sm sec" data-act="stout" data-id="${p.id}">－</button> <button class="btn sm sec" data-act="editprod" data-id="${p.id}">✎</button></span>` : ''}</div></div>`;
    }).join('')}</div>` : '<div class="empty">Aucun produit. Ajoutez par exemple « Starlink Mini », « Câble Cat6 (m) », « Routeur »…</div>';
  };
  App.views.stock = p => {
    if (p && p.q != null && p.q !== st.q) st.q = p.q;
    if (p && p.f && FILT[p.f]) { st.f = p.f; st.cat = 'all'; st.q = ''; }
    if (p && p.cat) { st.cat = p.cat; st.f = 'all'; st.q = ''; }
    const db = App.db, low = db.products.filter(x => App.tracked(x) && x.qty <= (x.min || 0));
    const moves = db.moves.slice(-12).reverse(), val = db.products.filter(x => App.tracked(x)).reduce((a, x) => a + (+x.qty || 0) * (App.can('costs') ? +x.cost || 0 : +x.price || 0), 0);
    return {
      title: 'Stock', sub: `${db.products.length} produit(s)`, nav: 'stock',
      html: `<section class="hero shero"><div class="hero-top"><div><small>📦 Valeur du stock${App.can('costs') ? ' (prix d\'achat)' : ' (prix de vente)'}</small><div class="hero-num" data-count="${val}">${App.fmt(val)}</div></div></div>
          <div class="cstats"><button data-act="stfilt" data-f="all"><b data-count="${db.products.length}" data-int="1">${db.products.length}</b><small>produits</small></button><button class="${low.length ? 'bad' : ''}" data-act="stfilt" data-f="low"><b>${low.length}</b><small>stock bas</small></button><button data-act="stfilt" data-f="stock"><b>${db.products.filter(x => App.tracked(x) && x.qty > 0).length}</b><small>en stock</small></button><button class="${db.products.some(x => App.tracked(x) && x.qty <= 0) ? 'bad' : ''}" data-act="stfilt" data-f="out"><b>${db.products.filter(x => App.tracked(x) && x.qty <= 0).length}</b><small>épuisés</small></button></div></section>
        <div class="search"><input id="pq" placeholder="Rechercher un produit, une référence…" value="${esc(st.q)}" autocomplete="off"></div>
        <div class="chips"><button class="chip ${st.cat === 'all' ? 'on' : ''}" data-act="stcat" data-c="all">Tous</button>${App.CATS.filter(c => db.products.some(p => p.cat === c)).map(c => `<button class="chip ${st.cat === c ? 'on' : ''}" data-act="stcat" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
        <div class="chips" id="stf">${Object.entries(FILT).map(([k, [t]]) => `<button class="chip ${st.f === k ? 'on' : ''}" data-act="stfilt" data-f="${k}">${t}</button>`).join('')}<button class="chip ${st.byVal ? 'on' : ''}" data-act="stsort" aria-pressed="${st.byVal}">💰 Trier par valeur</button></div>
        ${low.length && st.f === 'all' ? `<div class="card" style="margin-bottom:10px"><b class="warn">⚠ Stock bas :</b> ${low.map(x => esc(x.name) + ' (' + qtyText(x) + ')').join(', ')}</div>` : ''}
        <div id="plist"></div>
        <div class="bar" style="margin-top:14px"><button class="btn" data-act="newprod">+ Produit</button><button class="btn sec" data-act="stin">📥 Entrée</button><button class="btn sec" data-act="stout">📤 Sortie</button><button class="btn sec" data-csv="produits">CSV</button></div>
        <div class="bar">${App.canView('inventory') ? '<button class="btn sec" data-act="go" data-v="inventory">📋 Inventaire</button><button class="btn sec" data-act="go" data-v="reorder">🛒 À commander' + (App.reorderCount() ? ' (' + App.reorderCount() + ')' : '') + '</button>' : ''}</div>
        ${moves.length ? `<h2 class="sec">Mouvements récents</h2><div class="list">${moves.map(m => { const p = App.prod(m.pid), c = App.client(m.clientId), i = App.invoice(m.invoiceId); return `<div class="item"><div class="grow"><b>${esc(p ? p.name : '?')}</b><small>${App.fdate(m.date)}${i ? ' · ' + esc(i.number) : ''}${c ? ' · ' + esc(App.cname(c)) : ''}${m.note ? ' · ' + esc(m.note) : ''}</small></div><b class="${m.qty >= 0 ? 'ok' : 'bad'}">${m.qty > 0 ? '+' : ''}${App.nf(m.qty, 2)}${p && p.unit === 'm' ? ' m' : ''}</b></div>`; }).join('')}</div>` : ''}`,
      after: () => { drawList(); $('pq').oninput = e => { st.q = e.target.value; drawList(); }; }
    };
  };

  // ---------- Product report: stock, sales and movements of one product ----------
  const pr = { tab: 'all' };
  App.actions.prtab = d => { pr.tab = d.t; App.refresh(); };
  App.views.product = p => {
    const x = App.prod(p.id); if (!x) return { title: 'Produit', back: 'stock', nav: 'stock', html: '<div class="empty">Produit introuvable.</div>' };
    const db = App.db, tr = App.tracked(x), costs = App.can('costs'), u = x.unit === 'm' ? ' m' : '';
    const sales = []; db.invoices.filter(i => App.live(i)).forEach(i => i.lines.forEach(l => { if (l.pid === x.id) sales.push({ i, l, usd: App.conv(l.qty * l.price, i.currency, 'USD', App.rateOf(i)) }); }));
    sales.sort((a, b) => b.i.date.localeCompare(a.i.date) || b.i.number.localeCompare(a.i.number));
    const moves = db.moves.filter(m => m.pid === x.id).slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')), qin = moves.filter(m => m.qty > 0).reduce((a, m) => a + m.qty, 0), qout = -moves.filter(m => m.qty < 0).reduce((a, m) => a + m.qty, 0);
    const sold = sales.reduce((a, s) => a + s.l.qty, 0), rev = sales.reduce((a, s) => a + s.usd, 0), unitM = (+x.price || 0) - (+x.cost || 0);
    const cls = stClass(x), now = new Date(), months = [], M = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
    for (let k = 5; k >= 0; k--) { const d = new Date(now.getFullYear(), now.getMonth() - k, 1), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; months.push({ key, l: M[d.getMonth()], v: sales.filter(s => s.i.date.startsWith(key)).reduce((a, s) => a + s.l.qty, 0) }); }
    const supp = App.supplier(x.supplierId);
    const sRows = sales.map(({ i, l, usd }) => { const c = App.client(i.clientId); return `<button class="item" data-act="go" data-v="invoice" data-id="${i.id}"><div class="grow"><b>${esc(i.number)}</b><small>${App.fdate(i.date)}${c ? ' · ' + esc(App.cname(c)) : ''}</small></div><div class="end"><b>${App.nf(l.qty, 2)}${u || ' ×'}</b><span class="mut">${App.fmt(usd)}</span></div></button>`; });
    const mRows = moves.map(m => { const c = App.client(m.clientId), i = App.invoice(m.invoiceId), sp = App.supplier(m.supplierId); return `<div class="item"><span class="avatar ${m.qty > 0 ? 'ok' : 'warn'}">${m.qty > 0 ? '＋' : '－'}</span><div class="grow"><b>${m.qty > 0 ? 'Entrée' : 'Sortie'} · ${App.nf(Math.abs(m.qty), 2)}${u}</b><small>${App.fdate(m.date)}${i ? ' · ' + esc(i.number) : ''}${c ? ' · ' + esc(App.cname(c)) : ''}${sp ? ' · ' + esc(sp.name) : ''}${m.note ? ' · ' + esc(m.note) : ''}</small></div></div>`; });
    const tab = pr.tab, tabs = [['all', 'Résumé'], ['sales', `Ventes (${sales.length})`], ['moves', `Mouvements (${moves.length})`]];
    return {
      title: x.name, sub: 'Rapport du produit', back: 'stock', nav: 'stock',
      html: `<section class="hero shero"><div class="hero-top"><div><small>${esc(x.cat)}${x.ref ? ' · ' + esc(x.ref) : ''}${supp ? ' · ' + esc(supp.name) : ''}</small><div class="hero-date" style="text-transform:none">${esc(x.name)}</div></div>${tr ? `<span class="pill ${cls}">${x.qty <= 0 ? 'Épuisé' : cls === 'warn' ? 'Stock bas' : 'En stock'}</span>` : '<span class="pill">Sans stock</span>'}</div>
          <div class="hero-num">${tr ? App.nf(x.qty, 2) + (u || '') : '∞'}</div><small>${tr ? `en stock · minimum ${App.nf(x.min || 0, 2)}${u}` : 'ce produit ne se compte pas en stock'}</small>
          <div class="cstats"><div><b>${App.nf(sold, 2)}${u}</b><small>vendu</small></div><div><b>${App.fmt(rev)}</b><small>chiffre d'affaires</small></div>${costs ? `<div><b>${App.fmt(unitM)}</b><small>marge / ${x.unit === 'm' ? 'mètre' : 'unité'}</small></div>` : `<div><b>${App.fmt(x.price || 0)}</b><small>prix de vente</small></div>`}</div>
          ${App.can('stockedit') ? `<div class="ctiles"><button data-act="stin" data-id="${x.id}"><span>📥</span>Entrée</button><button data-act="stout" data-id="${x.id}"><span>📤</span>Sortie</button><button data-act="editprod" data-id="${x.id}"><span>✎</span>Modifier</button></div>` : ''}</section>
        <div class="tabs">${tabs.map(([k, t]) => `<button class="${tab === k ? 'on' : ''}" data-act="prtab" data-t="${k}">${t}</button>`).join('')}</div>
        ${tab === 'all' ? `${tr ? `<div class="grid two"><div class="stat"><small>📥 Total entré</small><b>${App.nf(qin, 2)}${u}</b></div><div class="stat"><small>📤 Total sorti</small><b>${App.nf(qout, 2)}${u}</b></div></div>` : ''}
          ${sold > 0 ? App.chart.bars(months.map(m => ({ l: m.l, v: m.v })), { title: 'Quantités vendues', sub: '6 derniers mois', fmt: v => App.nf(v, 2) + (u || ' ×') }) : ''}
          <div class="card"><dl class="kv"><dt>Prix de vente</dt><dd>${App.fmt(x.price || 0)}${x.unit === 'm' ? ' / m' : ''}</dd>${costs ? `<dt>Prix d'achat</dt><dd>${App.fmt(x.cost || 0)}</dd><dt>Valeur du stock</dt><dd>${App.fmt((x.qty || 0) * (x.cost || 0))}</dd>` : ''}<dt>Date d'entrée</dt><dd>${App.fdate(x.entry)}</dd><dt>Fournisseur</dt><dd>${supp ? esc(supp.name) : '—'}</dd></dl></div>
          ${sales.length ? `<h2 class="sec">Dernières ventes<button class="more" data-act="prtab" data-t="sales">Tout voir</button></h2><div class="list">${sRows.slice(0, 5).join('')}</div>` : ''}` : ''}
        ${tab === 'sales' ? (sRows.length ? `<div class="list">${sRows.join('')}</div>` : '<div class="empty">Aucune vente de ce produit.</div>') : ''}
        ${tab === 'moves' ? (mRows.length ? `<div class="list">${mRows.join('')}</div>` : '<div class="empty">Aucun mouvement.</div>') : ''}`
    };
  };
  App.actions.stcat = d => { st.cat = d.c; App.refresh(); };
  App.actions.stsort = () => { st.byVal = !st.byVal; App.refresh(); };
  App.actions.stfilt = d => { st.f = d.f; App.refresh(); const el = $('plist'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  App.actions.newprod = () => App.productForm();
  App.actions.editprod = d => App.productForm(App.prod(d.id));

  // ---------- Product form ----------
  App.productForm = p => {
    const isNew = !p;
    p = p || { name: '', cat: 'Kits Starlink', ref: '', unit: 'pièce', qty: 0, cost: '', price: '', supplierId: '', min: 1, entry: App.today() };
    App.modal(isNew ? 'Nouveau produit' : 'Modifier le produit',
      `${F.text('f_name', 'Nom', p.name, 'required')}
       <div class="row">${F.sel('f_cat', 'Catégorie', App.CATS, p.cat)}${F.text('f_ref', 'Référence', p.ref)}</div>
       <div class="row">${F.sel('f_unit', 'Unité', [['pièce', 'Pièce'], ['m', 'Mètre (m)']], p.unit)}${F.num('f_qty', isNew ? 'Quantité initiale' : 'Quantité en stock', p.qty)}${F.num('f_min', 'Stock minimum', p.min)}</div>
       <div class="row">${F.num('f_cost', "Prix d'achat ($)", p.cost)}${F.num('f_price', 'Prix de vente ($)', p.price)}</div>
       ${F.sel('f_sup', 'Fournisseur', supOpts(), p.supplierId)}${F.date('f_entry', "Date d'entrée", p.entry)}`,
      () => {
        if (!App.v('f_name')) { App.toast('Nom requis'); return false; }
        const o = { name: App.v('f_name'), cat: App.v('f_cat'), ref: App.v('f_ref'), unit: App.v('f_unit'), min: App.n('f_min'), cost: App.n('f_cost'), price: App.n('f_price'), supplierId: App.v('f_sup'), entry: App.v('f_entry') };
        const q = App.n('f_qty');
        if (isNew) { Object.assign(p, o, { id: App.uid(), qty: App.NO_STOCK.includes(o.cat) ? 0 : q }); App.db.products.push(p); if (q > 0 && App.tracked(p)) App.db.moves.push({ id: App.uid(), date: App.today(), pid: p.id, qty: q, type: 'in', cost: o.cost, supplierId: o.supplierId, invoiceId: '', clientId: '', note: 'Stock initial' }); }
        else { if (App.tracked({ cat: o.cat }) && Math.abs(q - p.qty) > 1e-9) App.db.moves.push({ id: App.uid(), date: App.today(), pid: p.id, qty: q - p.qty, type: q > p.qty ? 'in' : 'out', cost: o.cost, supplierId: '', invoiceId: '', clientId: '', note: 'Correction de stock' }); Object.assign(p, o, { qty: App.NO_STOCK.includes(o.cat) ? 0 : q }); }
        App.save(); App.toast('Produit enregistré'); App.refresh();
      });
    if (!isNew) {
      const del = document.createElement('button'); del.type = 'button'; del.className = 'btn del sm'; del.textContent = 'Supprimer'; del.style.marginRight = 'auto';
      del.onclick = () => { if (App.db.invoices.some(i => i.lines.some(l => l.pid === p.id))) return App.toast('Produit utilisé dans des factures : suppression impossible'); if (!App.confirm('Supprimer ce produit ?')) return; App.db.products = App.db.products.filter(x => x !== p); App.db.moves = App.db.moves.filter(m => m.pid !== p.id); App.save(); App.close(); App.refresh(); };
      document.querySelector('#dlg .end').prepend(del);
    }
  };

  // ---------- Stock in / out ----------
  App.stockInForm = id => {
    const l = prodOpts(true); if (!l.length) return App.toast("Ajoutez d'abord un produit");
    const p = App.prod(id) || App.prod(l[0][0]);
    App.modal('Entrée de stock',
      `${F.sel('f_p', 'Produit', l, p.id)}<div class="row">${F.num('f_q', 'Quantité reçue', '', 'min="0"')}${F.num('f_c', "Prix d'achat unitaire ($)", p.cost)}</div>
       ${F.sel('f_s', 'Fournisseur', supOpts(), p.supplierId)}${F.date('f_d', 'Date', App.today())}${F.text('f_n', 'Note / n° de bon', '')}`,
      () => {
        const q = App.n('f_q'); if (q <= 0) { App.toast('Quantité invalide'); return false; }
        App.move({ pid: App.v('f_p'), qty: q, cost: App.n('f_c'), supplierId: App.v('f_s'), date: App.v('f_d'), purchase: true, note: App.v('f_n') || 'Entrée de stock' });
        App.save(); App.toast('Stock mis à jour'); App.refresh();
      }, 'Ajouter au stock');
    $('f_p').onchange = () => { const x = App.prod($('f_p').value); $('f_c').value = x.cost; $('f_s').value = x.supplierId || ''; };
  };
  App.actions.stin = d => App.stockInForm(d.id);
  App.stockOutForm = id => {
    const l = prodOpts(true); if (!l.length) return App.toast("Ajoutez d'abord un produit");
    const p = App.prod(id) || App.prod(l[0][0]);
    App.modal('Sortie de stock',
      `${F.sel('f_p', 'Produit', l, p.id)}${F.num('f_q', 'Quantité sortie', '', 'min="0"')}
       ${F.sel('f_r', 'Motif', ['Vente', 'Installation', 'Perte / casse', 'Usage interne', 'Autre'], 'Installation')}
       ${F.sel('f_c', 'Client concerné', App.clientOpts('— Aucun —'))}${F.date('f_d', 'Date', App.today())}${F.text('f_n', 'Note', '')}`,
      () => {
        const q = App.n('f_q'), x = App.prod(App.v('f_p')); if (q <= 0) { App.toast('Quantité invalide'); return false; }
        if (q > x.qty && !App.confirm(`Stock insuffisant (${x.qty}). Continuer quand même ?`)) return false;
        App.move({ pid: x.id, qty: -q, clientId: App.v('f_c'), date: App.v('f_d'), note: [App.v('f_r'), App.v('f_n')].filter(Boolean).join(' · ') });
        if (App.v('f_c')) App.log(App.v('f_c'), `Sortie de stock : ${q} ${x.unit === 'm' ? 'm' : '×'} ${x.name}`);
        App.save(); App.toast('Sortie enregistrée'); App.refresh();
      }, 'Enregistrer la sortie');
  };
  App.actions.stout = d => App.stockOutForm(d.id);

  // ---------- Suppliers ----------
  App.views.suppliers = () => {
    const l = App.db.suppliers.slice().sort((a, b) => a.name.localeCompare(b.name));
    return {
      title: 'Fournisseurs', back: 'more', nav: 'more',
      html: `<div class="bar"><button class="btn" data-act="newsup">+ Fournisseur</button></div>` + (l.length ? `<div class="list">${l.map(s => `<button class="item" data-act="go" data-v="supplier" data-id="${s.id}"><span class="avatar">🚚</span><div class="grow"><b>${esc(s.name)}</b><small>${esc(s.phone || '')}${s.goods ? ' · ' + esc(s.goods) : ''}</small></div><span class="mut">›</span></button>`).join('')}</div>` : '<div class="empty">Aucun fournisseur.</div>')
    };
  };
  App.actions.newsup = () => App.supplierForm();
  App.supplierForm = s => {
    const isNew = !s; s = s || { name: '', phone: '', address: '', goods: '', notes: '' };
    App.modal(isNew ? 'Nouveau fournisseur' : 'Modifier le fournisseur', `${F.text('f_name', 'Nom', s.name)}${F.text('f_phone', 'Téléphone', s.phone, 'type="tel"')}${F.text('f_addr', 'Adresse', s.address)}${F.text('f_goods', 'Matériel fourni', s.goods)}${F.area('f_notes', 'Notes', s.notes)}`, () => {
      if (!App.v('f_name')) { App.toast('Nom requis'); return false; }
      Object.assign(s, { name: App.v('f_name'), phone: App.v('f_phone'), address: App.v('f_addr'), goods: App.v('f_goods'), notes: App.v('f_notes') });
      if (isNew) { s.id = App.uid(); App.db.suppliers.push(s); }
      App.save(); App.toast('Fournisseur enregistré'); App.refresh();
    });
  };
  App.views.supplier = p => {
    const s = App.supplier(p.id); if (!s) return { title: 'Fournisseur', back: 'suppliers', html: '<div class="empty">Introuvable.</div>' };
    const buys = App.db.moves.filter(m => m.supplierId === s.id && m.qty > 0).slice().reverse(), others = (App.db.purchases || []).filter(b => b.supplierId === s.id).sort((a, b) => b.date.localeCompare(a.date));
    const total = buys.reduce((a, m) => a + m.qty * m.cost, 0), prods = App.db.products.filter(x => x.supplierId === s.id);
    return {
      title: s.name, sub: 'Fournisseur', back: 'suppliers', nav: 'more',
      html: `<div class="card"><dl class="kv"><dt>Téléphone</dt><dd>${App.tel(s.phone)}</dd><dt>Adresse</dt><dd>${esc(s.address || '—')}</dd><dt>Matériel fourni</dt><dd>${esc(s.goods || '—')}</dd><dt>Notes</dt><dd>${esc(s.notes || '—')}</dd></dl>
        <div class="bar" style="margin-top:12px"><button class="btn sec" data-act="editsup" data-id="${s.id}">Modifier</button><button class="btn del" data-act="delsup" data-id="${s.id}">Supprimer</button></div></div>
        ${prods.length ? `<h2 class="sec">Produits</h2><div class="list">${prods.map(x => `<div class="item"><div class="grow"><b>${esc(x.name)}</b></div><span>Achat : ${App.fmt(x.cost)}</span></div>`).join('')}</div>` : ''}
        <h2 class="sec">Historique des achats <span class="more">Total ${App.fmt(total)}</span></h2>
        ${buys.length ? `<div class="list">${buys.map(m => { const x = App.prod(m.pid); return `<div class="item"><div class="grow"><b>${esc(x ? x.name : '?')}</b><small>${App.fdate(m.date)} · ${App.nf(m.qty, 2)} × ${App.fmt(m.cost)}</small></div><b>${App.fmt(m.qty * m.cost)}</b></div>`; }).join('')}</div>` : (others.length ? '' : '<div class="empty">Aucun achat enregistré. Utilisez « Entrée de stock » en choisissant ce fournisseur, ou Factures → Achats.</div>')}
        ${others.length ? `<h2 class="sec">Achats enregistrés (Factures → Achats)</h2><div class="list">${others.map(b => `<button class="item" data-act="go" data-v="purchase" data-id="${b.id}"><div class="grow"><b>${esc(App.purchaseLabel(b).replace(/^Achat · /, ''))}</b><small>${App.fdate(b.date)}</small></div><b>${App.fmt(App.purchaseTotal(b), b.currency)}</b></button>`).join('')}</div>` : ''}`
    };
  };
  App.actions.editsup = d => App.supplierForm(App.supplier(d.id));
  App.actions.delsup = d => { if (!App.confirm('Supprimer ce fournisseur ?')) return; const s = App.supplier(d.id); App.db.suppliers = App.db.suppliers.filter(x => x !== s); App.db.products.forEach(p => { if (p.supplierId === s.id) p.supplierId = ''; }); App.save(); App.go('suppliers', {}, true); };

  // ---------- Installations ----------
  // An installation is recorded for a CISPOLstore client (clientId) or for anyone else (extName, extPhone):
  // a client sent by another company (src: "UAC"…) or a private person. "planned" = booked, not done yet.
  App.instClient = x => (x && x.clientId && App.client(x.clientId)) || null;
  App.instWho = x => { const c = App.instClient(x); return c ? App.cname(c) : ((x && x.extName) || 'Client non nommé'); };
  App.instPhone = x => (x && x.extPhone) || (App.instClient(x) || {}).phone || '';
  App.instAddr = x => (x && x.addr) || (c => c ? (c.installAddr || c.address || '') : '')(App.instClient(x));
  App.instQuarter = x => (x && x.quarter) || (App.instClient(x) || {}).quarter || '';
  App.instCity = x => (x && x.city) || (App.instClient(x) || {}).city || '';
  App.instZone = x => [App.instQuarter(x), App.instCity(x)].filter(Boolean).join(', ');
  App.instSrc = x => (x && x.src) || (x && x.clientId ? 'CISPOLstore' : 'Non précisée');
  App.instDone = x => !!x && !x.planned;
  App.instMap = x => { const q = (x && x.gps) || [App.instAddr(x), App.instZone(x)].filter(Boolean).join(', '); return q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : ''; };
  App.instSources = () => [...new Set(['CISPOLstore', ...App.db.installs.map(x => x.src).filter(Boolean)])];
  const instItem = x => `<button class="item" data-act="instopen" data-id="${x.id}"><span class="avatar">${x.planned ? '📅' : '🔧'}</span><div class="grow"><b>${esc(App.instWho(x))}${App.instSrc(x) !== 'CISPOLstore' ? ` <span class="pill blue">${esc(App.instSrc(x))}</span>` : ''}</b><small>${App.fdate(x.date)}${x.time ? ' ' + esc(x.time) : ''} · ${esc(x.kind || 'Installation')}${App.instZone(x) ? ' · ' + esc(App.instZone(x)) : ''} · ${esc(x.tech || '—')}</small></div>${x.planned ? `<span class="pill ${x.date < App.today() ? 'bad' : 'warn'}">${x.date < App.today() ? 'en retard' : 'prévue'}</span>` : `<b>${App.fmt(x.price || 0)}</b>`}</button>`;
  App.instItem = instItem;
  App.views.installs = () => {
    const l = App.db.installs.slice().sort((a, b) => (b.planned ? 1 : 0) - (a.planned ? 1 : 0) || b.date.localeCompare(a.date));
    return {
      title: 'Installations', back: 'more', nav: 'more',
      html: `<div class="bar"><button class="btn" data-act="newinst">+ Installation</button>${App.canView('aiinst') ? '<button class="btn sec" data-act="go" data-v="aiinst">🔧 Registre des installations</button>' : ''}</div>` + (l.length ? `<div class="list">${l.map(instItem).join('')}</div>` : '<div class="empty">Aucune installation enregistrée.</div>')
    };
  };
  App.actions.newinst = d => App.installForm(null, { clientId: d.cid, tech: d.tech });
  App.actions.instopen = d => App.instDetail(d.id);
  App.actions.instedit = d => { const x = App.db.installs.find(i => i.id === d.id); if (x) App.installForm(x); };
  App.actions.instdone = d => { const x = App.db.installs.find(i => i.id === d.id); if (x) App.installForm(x, { done: true }); };
  App.actions.instdel = d => {
    const x = App.db.installs.find(i => i.id === d.id); if (!x || !App.confirm(`Supprimer l'installation de ${App.instWho(x)} du ${App.fdate(x.date)} ?${(x.materials || []).length ? ' Le matériel utilisé revient en stock.' : ''}`)) return;
    (x.materials || []).forEach(m => App.prod(m.pid) && App.move({ pid: m.pid, qty: +m.qty, clientId: x.clientId || '', date: App.today(), note: 'Installation supprimée' }));
    App.db.installs = App.db.installs.filter(i => i !== x); if (x.clientId) App.log(x.clientId, `Installation supprimée : ${x.kind || ''} du ${App.fdate(x.date)}`);
    App.save(); App.close(); App.toast('Installation supprimée'); App.refresh();
  };
  App.instDetail = id => {
    const x = App.db.installs.find(i => i.id === id); if (!x) return;
    const ph = App.instPhone(x), map = App.instMap(x), kv = [['Client', App.instWho(x)], ['Entreprise d\'origine', App.instSrc(x)], ['Statut', x.planned ? (x.date < App.today() ? '📅 Prévue, en retard' : '📅 Prévue') : '✅ Faite'], ['Date', App.fdate(x.date) + (x.time ? ' à ' + x.time : '') + (x.guess ? ' (date à vérifier)' : '')], ['Type', x.kind], ['Technicien', x.tech], ['Téléphone', ph], ['Adresse', App.instAddr(x)], ['Quartier, ville', App.instZone(x)], ['Repère GPS', x.gps], ['N° de série du kit', x.serial || (App.instClient(x) || {}).serial], ['Compte Starlink', x.acc || (App.instClient(x) || {}).acc], ['Prix', x.price ? App.fmt(x.price) : ''], ['Facture', x.invoiceId && App.invoice(x.invoiceId) ? App.invoice(x.invoiceId).number : ''], ['Matériel', (x.materials || []).map(m => `${(App.prod(m.pid) || {}).name || '?'} × ${m.qty}`).join(', ')], ['Observations', x.obs]].filter(r => r[1]);
    const lk = (h, t) => `<a class="btn sm sec" href="${esc(h)}" target="_blank" rel="noopener" style="text-decoration:none">${t}</a>`;
    App.modal('Installation', `<dl class="kv">${kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <div class="bar" style="flex-wrap:wrap;margin-top:10px">${x.planned ? `<button type="button" class="btn sm" data-act="instdone" data-id="${x.id}">✅ Marquer faite</button>` : ''}<button type="button" class="btn sm sec" data-act="instedit" data-id="${x.id}">✏️ Modifier</button>${ph ? lk('tel:' + String(ph).replace(/[^+\d]/g, ''), '📞 Appeler') + lk(App.waUrl(ph, `Bonjour ${App.instWho(x)}, ${App.db.settings.company.name || 'CISPOLstore'} : ${x.planned ? `nous confirmons votre installation du ${App.fdate(x.date)}${x.time ? ' à ' + x.time : ''}.` : 'tout fonctionne bien depuis votre installation ?'}`), '💬 WhatsApp') : ''}${map ? lk(map, '🗺️ Itinéraire') : ''}${x.clientId && App.canView('client') ? `<button type="button" class="btn sm sec" data-act="go" data-v="client" data-id="${x.clientId}">👤 Fiche client</button>` : ''}${App.can('finance') ? `<button type="button" class="btn sm del" data-act="instdel" data-id="${x.id}">Supprimer</button>` : ''}</div>`);
  };
  App.installForm = (x, pre = {}) => {
    if (x && !x.id) { pre = x; x = null; } // older call: App.installForm({ clientId })
    const isNew = !x, was = x || {}, EXT = '__ext', wasPlan = !!was.planned;
    const cl = App.clientOpts('— Choisir —', ['gere', 'install', 'mat']);
    cl.splice(1, 0, [EXT, '➕ Autre client (UAC, autre entreprise…)']);
    const mats = [], cid0 = isNew ? (pre.clientId || '') : (was.clientId || (was.extName ? EXT : ''));
    const st0 = pre.done ? 'done' : isNew ? 'done' : (was.planned ? 'plan' : 'done'), matsOk = isNew || was.planned;
    const draw = () => { const e = $('mlist'); if (e) e.innerHTML = mats.length ? mats.map((m, i) => `<div class="item"><div class="grow"><b>${esc(App.prod(m.pid).name)}</b></div><b>${m.qty} ${esc(App.prod(m.pid).unit === 'm' ? 'm' : '×')}</b><button type="button" class="btn sm del" data-act="rmmat" data-i="${i}">✕</button></div>`).join('') : '<small class="mut">Aucun matériel utilisé</small>'; };
    App.actions.rmmat = d => { mats.splice(+d.i, 1); draw(); };
    App.modal(isNew ? 'Nouvelle installation' : pre.done ? 'Installation faite' : 'Modifier l\'installation',
      `${F.sel('f_c', 'Client', cl, cid0)}
       <div id="f_extb"><div class="row">${F.text('f_en', 'Nom du client', was.extName || '')}${F.text('f_ep', 'Téléphone', was.extPhone || '', 'type="tel" inputmode="tel"')}</div></div>
       ${F.text('f_src', 'Entreprise d\'origine (qui envoie ce client)', was.src || '', 'list="srclist" autocomplete="off" placeholder="CISPOLstore, UAC, autre revendeur…"')}${F.list('srclist', App.instSources())}
       <div class="row">${F.sel('f_st', 'Statut', [['done', '✅ Faite'], ['plan', '📅 Prévue']], st0)}${F.date('f_d', 'Date', pre.done && was.date > App.today() ? App.today() : (was.date || App.today()))}${F.text('f_h', 'Heure', was.time || '', 'type="time"')}</div>
       <div class="row">${F.sel('f_k', "Type d'installation", ['Installation Starlink', 'Installation WiFi / réseau', 'Déplacement de kit', 'Dépannage', 'Maintenance', 'Autre'], was.kind || 'Installation Starlink')}${F.text('f_t', 'Technicien', was.tech || pre.tech || '', 'list="techlist" autocomplete="off"' + (pre.tech ? ' readonly' : ''))}${F.list('techlist', App.techNames())}</div>
       ${F.text('f_ad', 'Adresse ou repère (avenue, n°, à côté de…)', was.addr || '')}
       <div class="row">${F.text('f_qt', 'Quartier', was.quarter || '')}${F.text('f_ci', 'Ville / commune', was.city || '')}</div>
       <div class="row" style="align-items:flex-end">${F.text('f_gps', 'Position GPS', was.gps || '', 'placeholder="-4.3250, 15.3222" inputmode="decimal"')}<button type="button" class="btn sm sec" id="f_gpsb" style="margin-bottom:10px">📍 Ma position</button></div>
       <div class="row">${F.text('f_se', 'N° de série du kit', was.serial || '')}${F.text('f_ac', 'Compte Starlink', was.acc || '')}${F.num('f_p', "Prix ($)", was.price || '')}</div>
       ${matsOk ? `<div id="f_matb"><label class="l">Matériel utilisé (sort du stock quand l'installation est faite)</label><div class="row"><select id="f_mp" style="flex:3">${App.opts(prodOpts(true))}</select><input id="f_mq" type="number" step="any" min="0" value="1" style="flex:1"><button type="button" class="btn sm" id="f_madd" style="flex:1">Ajouter</button></div><div id="mlist" class="list" style="margin-top:8px"></div></div>` : ''}
       ${F.area('f_o', 'Observations', was.obs || '')}`,
      () => {
        const c = App.v('f_c'), ext = c === EXT, st = App.v('f_st'), date = App.v('f_d') || App.today();
        if (!c) { App.toast('Choisissez un client'); return false; }
        if (ext && !App.v('f_en')) { App.toast('Nom du client requis'); return false; }
        if (st === 'done' && date > App.today()) { App.toast('Une installation faite ne peut pas être dans le futur : choisissez « Prévue »'); return false; }
        const gps = App.v('f_gps').replace(/\s+/g, ' ').trim();
        if (gps && !/^-?\d{1,2}(\.\d+)?\s*[,; ]\s*-?\d{1,3}(\.\d+)?$/.test(gps)) { App.toast('Position GPS : deux nombres, par exemple -4.3250, 15.3222'); return false; }
        const o = isNew ? { id: App.uid(), invoiceId: '', materials: [] } : was;
        Object.assign(o, { clientId: ext ? '' : c, extName: ext ? App.v('f_en') : '', extPhone: ext ? App.v('f_ep') : '', src: App.v('f_src'), planned: st === 'plan', date, time: App.v('f_h'), kind: App.v('f_k'), tech: App.v('f_t'), techId: App.techId(App.v('f_t')), addr: App.v('f_ad'), quarter: App.v('f_qt'), city: App.v('f_ci'), gps, serial: App.v('f_se'), acc: App.v('f_ac'), price: App.n('f_p'), obs: App.v('f_o') });
        delete o.guess;
        if (!o.planned && mats.length) { mats.forEach(m => App.move({ pid: m.pid, qty: -m.qty, clientId: o.clientId, date: o.date, note: 'Installation' })); o.materials = (o.materials || []).concat(mats); }
        if (isNew) App.db.installs.push(o);
        if (o.clientId) App.log(o.clientId, `${o.planned ? 'Installation prévue' : isNew || wasPlan ? 'Installation' : 'Installation modifiée'} : ${o.kind}${o.tech ? ' (' + o.tech + ')' : ''}`);
        App.save(); App.toast(o.planned ? 'Installation prévue enregistrée' : 'Installation enregistrée'); App.refresh();
      });
    const sync = () => { $('f_extb').hidden = $('f_c').value !== EXT; const mb = $('f_matb'); if (mb) mb.hidden = $('f_st').value !== 'done'; };
    $('f_c').onchange = () => { sync(); const c = App.client($('f_c').value); if (c) [['f_ad', c.installAddr || c.address], ['f_qt', c.quarter], ['f_ci', c.city], ['f_se', c.serial], ['f_ac', c.acc]].forEach(([k, v]) => { if (v && !$(k).value) $(k).value = v; }); };
    $('f_st').onchange = () => { sync(); if ($('f_st').value === 'done' && $('f_d').value > App.today()) $('f_d').value = App.today(); };
    $('f_gpsb').onclick = () => { if (!navigator.geolocation) return App.toast('La position n\'est pas disponible sur cet appareil'); App.toast('📍 Recherche de la position…'); navigator.geolocation.getCurrentPosition(p => { $('f_gps').value = `${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`; App.toast('Position ajoutée'); }, () => App.toast('Position refusée ou introuvable : activez la localisation'), { enableHighAccuracy: true, timeout: 15000 }); };
    const add = $('f_madd'); if (add) add.onclick = () => { const q = App.n('f_mq'); if (q > 0 && $('f_mp').value) { mats.push({ pid: $('f_mp').value, qty: q }); draw(); } };
    sync(); draw(); if (isNew && cid0 && cid0 !== EXT) $('f_c').onchange();
  };

  // ---------- CSV ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-csv="produits"]'); if (!b) return;
    App.download(`cispolstore-stock-${App.today()}.csv`, App.csv([['Nom', 'Catégorie', 'Référence', 'Unité', 'Quantité', 'Prix achat', 'Prix vente', 'Fournisseur', 'Stock min'], ...App.db.products.map(p => [p.name, p.cat, p.ref, p.unit, p.qty, p.cost, p.price, (App.supplier(p.supplierId) || {}).name || '', p.min])]), 'text/csv');
  });
})();
