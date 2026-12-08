// Editing an invoice or a pro forma after it was issued: lines, date, client and note can change, the number stays.
// The stock, the installation record and the negotiated price follow; a change that would leave the client overpaid is refused.
// Every change is kept on the document (i.edits) and shows in the activity journal.
(() => {
  'use strict';
  const App = window.App, $ = App.$, esc = App.esc, F = App.f;
  const r2 = n => Math.round(n * 100) / 100;
  let ed = null;   // the document being edited: { kind: 'inv' | 'pro', doc, lines, ... }

  const pfs = () => App.db.proformas || [];
  const lineRow = (l, k, cur) => `<div class="card" style="margin:0 0 8px;padding:10px" data-ln="${k}"><div class="row"><div style="flex:3;min-width:0"><label class="l">Désignation</label><input data-f="desc" data-i="${k}" value="${esc(l.desc)}"></div><div style="flex:none;align-self:end"><button type="button" class="btn sm del" data-act="ie_rm" data-i="${k}">✕</button></div></div>
    <div class="row"><div><label class="l">Quantité</label><input data-f="qty" data-i="${k}" type="number" inputmode="decimal" min="0" step="any" value="${l.qty}"></div><div><label class="l">Prix unitaire (${esc(cur)})</label><input data-f="price" data-i="${k}" type="number" inputmode="decimal" min="0" step="any" value="${l.price}"></div><div style="align-self:end;text-align:right"><b data-sub="${k}">${App.fmt(l.qty * l.price, cur)}</b></div></div>${l.pid ? `<small class="mut">Article du stock : ${esc((App.prod(l.pid) || { name: '?' }).name)}</small>` : ''}</div>`;
  const total = () => ed.lines.reduce((a, l) => a + (+l.qty || 0) * (+l.price || 0), 0);
  const drawLines = () => { $('ie_lines').innerHTML = ed.lines.map((l, k) => lineRow(l, k, ed.cur)).join('') || '<p class="mut">Aucune ligne : ajoutez-en une.</p>'; sum(); };
  // what the new total means for the client: paid so far, what is left, and whether it is allowed
  const sum = () => {
    const t = total(), box = $('ie_sum'); if (!box) return;
    if (ed.kind === 'pro') { box.className = 'mut'; box.innerHTML = `Nouveau total : <b>${App.fmt(t, ed.cur)}</b> (ancien : ${App.fmt(ed.oldTotal, ed.cur)})`; return; }
    const paid = App.invPaid(ed.doc), agreed = ed.doc.agreed > 0 && ed.doc.agreed < t - 0.004 ? +ed.doc.agreed : t, left = r2(agreed - paid);
    box.className = left < -0.004 ? 'bad' : 'ok';
    box.innerHTML = `Nouveau total : <b>${App.fmt(t, ed.cur)}</b> (ancien : ${App.fmt(ed.oldTotal, ed.cur)})<br>Déjà reçu : ${App.fmt(paid, ed.cur)} · ${left < -0.004 ? `⚠️ le client aurait trop payé de ${App.fmt(-left, ed.cur)} : refusé` : left > 0.004 ? `reste à payer ${App.fmt(left, ed.cur)}` : '✓ soldée'}`;
  };

  const form = (kind, doc) => {
    const cur = doc.currency, pending = kind === 'inv' && doc.pending;
    ed = { kind, doc, cur, lines: doc.lines.map(l => ({ ...l })), oldLines: doc.lines.map(l => ({ ...l })), oldTotal: App.invTotal(doc) };
    const shut = kind === 'inv' && doc.renew;   // a renewal is tied to the client: it stays
    const info = kind === 'inv' ? (pending ? "Facture en attente : le stock n'a pas encore bougé, il ne bougera pas." : 'Le stock des articles suit les nouvelles quantités. Les paiements déjà reçus ne changent pas.')
      : (doc.status === 'open' ? 'Ce pro forma n\'est pas encore une facture.' : `Ce pro forma est déjà devenu la facture ${esc((App.invoice(doc.invoiceId) || {}).number || '')} : la facture ne change pas.`);
    App.modal((kind === 'inv' ? 'Modifier la facture ' : 'Modifier le pro forma ') + doc.number,
      `<p class="mut" style="margin-top:0;font-size:13px">${info} Le numéro ne change pas ; la modification est notée sur le document et dans le journal.</p>
       ${kind === 'inv' && App.invPaid(doc) > 0 ? `<p class="warn" style="font-size:13px">Déjà reçu : <b>${App.fmt(App.invPaid(doc), cur)}</b>. Le nouveau total ne peut pas être plus bas.</p>` : ''}
       ${shut ? '<p class="mut" style="font-size:13px">Cette facture a renouvelé l\'abonnement : les dates de la période ne sont pas recalculées et le client ne peut pas changer.</p>' : ''}
       ${F.sel('ie_cl', 'Client', App.clientOpts('Client de passage', null, ''), doc.clientId || '', shut ? 'disabled' : '')}
       ${F.date('ie_date', 'Date', doc.date)}${F.text('ie_note', 'Note', doc.note || '')}
       <h2 class="sec">Lignes</h2><div id="ie_lines"></div>
       <div class="card" style="margin-top:8px">${F.sel('ie_prod', 'Ajouter un article du stock', [['', '— Ligne libre —'], ...App.db.products.map(p => [p.id, p.name + (App.tracked(p) ? ` (${App.nf(p.qty, 2)}${p.unit === 'm' ? ' m' : ''})` : '')])], '')}
         ${F.text('ie_desc', 'Désignation', '')}<div class="row">${F.num('ie_qty', 'Quantité', 1, 'min="0"')}${F.num('ie_price', 'Prix unitaire', '')}<div style="flex:none;min-width:auto;align-self:end"><button type="button" class="btn" id="ie_add">Ajouter</button></div></div></div>
       <div id="ie_sum" style="margin-top:10px;font-weight:700"></div><p id="ie_msg" class="warn"></p>`,
      () => save());
    drawLines();
    const dlg = $('dlg');
    dlg.oninput = e => { const el = e.target, k = el.dataset && el.dataset.i; if (!el.dataset || !el.dataset.f || k == null) return; const l = ed.lines[+k]; if (!l) return;
      l[el.dataset.f] = el.dataset.f === 'desc' ? el.value : (el.value === '' ? '' : +el.value);
      const s = dlg.querySelector(`[data-sub="${k}"]`); if (s) s.textContent = App.fmt((+l.qty || 0) * (+l.price || 0), ed.cur); sum(); };
    $('ie_prod').onchange = () => { const p = App.prod($('ie_prod').value); if (p) { $('ie_desc').value = p.name; $('ie_price').value = r2(App.conv(p.price || 0, 'USD', ed.cur, App.rateOf(ed.doc))); } };
    $('ie_add').onclick = () => {
      const p = App.prod($('ie_prod').value), desc = App.v('ie_desc') || (p && p.name), qty = App.n('ie_qty');
      if (!desc || !(qty > 0)) return App.toast('Désignation et quantité requises');
      ed.lines.push({ pid: p ? p.id : '', desc, qty, price: App.n('ie_price'), cost: p ? App.conv(p.cost, 'USD', ed.cur, App.rateOf(ed.doc)) : 0, unit: p ? (p.unit === 'm' ? 'm' : '') : '' });
      $('ie_prod').value = ''; $('ie_desc').value = ''; $('ie_price').value = ''; $('ie_qty').value = 1; drawLines();
    };
  };
  App.actions.ie_rm = d => { if (!ed) return; ed.lines.splice(+d.i, 1); drawLines(); };

  const who = () => { const m = App.me && App.me(); return m ? m.name : ''; };
  const save = () => {
    const doc = ed.doc, msg = $('ie_msg'), say = t => { msg.textContent = t; return false; };
    const lines = ed.lines.map(l => ({ ...l, desc: String(l.desc || '').trim(), qty: +l.qty || 0, price: +l.price || 0 }));
    if (!lines.length) return say('Ajoutez au moins une ligne');
    if (lines.some(l => !l.desc)) return say('Chaque ligne a besoin d\'une désignation');
    if (lines.some(l => l.qty <= 0)) return say('Chaque quantité doit être supérieure à zéro');
    if (lines.some(l => l.price < 0)) return say('Un prix ne peut pas être négatif');
    const date = App.v('ie_date') || doc.date, cid = ed.kind === 'inv' && doc.renew ? doc.clientId : App.v('ie_cl'), note = App.v('ie_note');
    if (date > App.today() && ed.kind === 'inv') return say('La date ne peut pas être dans le futur');
    if (date.slice(0, 4) !== doc.date.slice(0, 4)) return say('Le numéro contient l\'année : gardez une date de la même année');
    const tot = lines.reduce((a, l) => a + l.qty * l.price, 0), oldTot = ed.oldTotal;
    if (ed.kind === 'inv') {
      if (App.closedGuard && (App.closedGuard(doc.date) || (date !== doc.date && App.closedGuard(date)))) return false;
      const agreed = doc.agreed > 0 && doc.agreed < tot - 0.004 ? +doc.agreed : 0, due = (agreed || tot) - App.invPaid(doc);
      if (due < -0.004) return say(`Le client a déjà payé ${App.fmt(App.invPaid(doc), doc.currency)} : le nouveau total ne peut pas être plus bas.`);
      if (App.capGate && tot > oldTot + 0.004 && !App.capGate(App.conv(tot, doc.currency, 'USD', App.rateOf(doc)), 'une facture', () => $('dok').click())) return false;
      // stock: only for a real sale, by the difference per article
      const delta = {}; if (!doc.pending) { lines.forEach(l => { if (l.pid) delta[l.pid] = (delta[l.pid] || 0) + l.qty; }); ed.oldLines.forEach(l => { if (l.pid) delta[l.pid] = (delta[l.pid] || 0) - l.qty; }); }
      const short = Object.entries(delta).filter(([pid, q]) => { const p = App.prod(pid); return p && App.tracked(p) && q > 0 && q > p.qty + 1e-9; }).map(([pid]) => App.prod(pid).name);
      if (short.length && !App.confirm(`Stock insuffisant pour : ${short.join(', ')}. Continuer quand même ?`)) return false;
      const what = []; if (JSON.stringify(lines.map(l => [l.desc, l.qty, l.price, l.pid])) !== JSON.stringify(ed.oldLines.map(l => [l.desc, l.qty, l.price, l.pid]))) what.push('lignes'); if (date !== doc.date) what.push('date'); if ((cid || '') !== (doc.clientId || '')) what.push('client'); if ((note || '') !== (doc.note || '')) what.push('note');
      if (!what.length) { App.close(); return App.toast('Aucun changement'); }
      Object.entries(delta).forEach(([pid, q]) => { if (Math.abs(q) > 1e-9) App.move({ pid, qty: -q, invoiceId: doc.id, clientId: cid, date: App.today(), note: 'Modification ' + doc.number }); });
      const before = doc.clientId;
      doc.lines = lines; doc.date = date; doc.clientId = cid || ''; doc.note = note; if (!agreed) delete doc.agreed;
      App.costSubLines(doc);
      if (cid !== before) { App.db.payments.forEach(p => { if (p.invoiceId === doc.id) p.clientId = cid || ''; }); App.db.installs.forEach(x => { if (x.invoiceId === doc.id) x.clientId = cid || ''; }); }
      App.db.installs.forEach(x => { if (x.invoiceId === doc.id && App.instFee(doc) > 0) x.price = App.conv(App.instFee(doc), doc.currency, 'USD', App.rateOf(doc)); });
      (doc.edits = doc.edits || []).push({ ts: Date.now(), date: App.today(), by: who(), from: r2(oldTot), to: r2(tot), what });
      App.log(doc.clientId, `Facture ${doc.number} modifiée (${what.join(', ')}) : ${App.fmt(oldTot, doc.currency)} → ${App.fmt(tot, doc.currency)}`);
    } else {
      const what = []; if (JSON.stringify(lines.map(l => [l.desc, l.qty, l.price, l.pid])) !== JSON.stringify(ed.oldLines.map(l => [l.desc, l.qty, l.price, l.pid]))) what.push('lignes'); if (date !== doc.date) what.push('date'); if ((cid || '') !== (doc.clientId || '')) what.push('client'); if ((note || '') !== (doc.note || '')) what.push('note');
      if (!what.length) { App.close(); return App.toast('Aucun changement'); }
      doc.lines = lines; doc.date = date; doc.clientId = cid || ''; doc.note = note;
      (doc.edits = doc.edits || []).push({ ts: Date.now(), date: App.today(), by: who(), from: r2(oldTot), to: r2(tot), what });
      App.log(doc.clientId, `Pro forma ${doc.number} modifié (${what.join(', ')}) : ${App.fmt(oldTot, doc.currency)} → ${App.fmt(tot, doc.currency)}`);
    }
    App.save(); App.close(); App.toast((ed.kind === 'inv' ? 'Facture ' : 'Pro forma ') + doc.number + ' modifié'); ed = null; App.refresh();
  };

  const allowed = () => { if (App.can('finance')) return true; App.toast('Modifier un document établi est réservé au gérant ou au comptable'); return false; };
  App.actions.inved = d => { const i = App.invoice(d.id); if (!i || !allowed()) return; form('inv', i); };
  App.actions.pro_edit = d => { const p = pfs().find(x => x.id === d.id); if (!p || !allowed()) return; App.close(); setTimeout(() => form('pro', p), 40); };
  // « Modifiée le … par … » for the detail screens
  App.editsLine = doc => { const e = doc.edits && doc.edits[doc.edits.length - 1]; if (!e) return ''; return `<p class="mut noprint" style="font-size:12px;margin:0 0 8px">✏️ Modifiée ${doc.edits.length > 1 ? doc.edits.length + ' fois' : ''}${doc.edits.length > 1 ? ', dernière fois' : ''} le ${App.fdate(e.date)}${e.by ? ' par ' + esc(e.by) : ''} (${esc(e.what.join(', '))} : ${App.fmt(e.from, doc.currency)} → ${App.fmt(e.to, doc.currency)})</p>`; };
})();
