// Editing an invoice or a pro forma after it was issued: lines, date, client, note; stock and installation follow; overpaying, closed months and rights are refused.
const BASE = process.env.BASE_URL || 'http://localhost:8774';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), ctx = await b.newContext({ ...devices['Pixel 5'] }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {});
  await p.evaluate(() => { const t = App.today();
    App.db.clients.push({ id: 'c1', code: 'CL-1', type: 'mat', first: 'Awa', last: 'K', name: 'Awa K', phone: '1', subs: [], created: t, note: '' }, { id: 'c2', code: 'CL-2', type: 'mat', first: 'Bob', last: 'M', name: 'Bob M', phone: '2', subs: [], created: t, note: '' });
    App.db.products.push({ id: 'p1', name: 'Routeur', cat: 'Accessoires', unit: 'pièce', qty: 10, cost: 5, price: 20, min: 1 }, { id: 'p2', name: 'Câble', cat: 'Accessoires', unit: 'pièce', qty: 10, cost: 2, price: 8, min: 1 });
    window.mk = (lines, o = {}) => App.createInvoice({ type: 'materiel', clientId: o.cid || 'c1', currency: 'USD', payMode: 'Cash', date: o.date || App.today(), lines, pending: o.pending, payAmount: o.pay }, 0);
    App.save(); });
  const qty = id => p.evaluate(id => App.prod(id).qty, id);
  const edit = async (id, fn) => { await p.evaluate(id => App.actions.inved({ id }), id); await p.waitForTimeout(300); await fn(); };
  const setIn = (sel, v) => p.evaluate(([s, v]) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  const save = async () => { await p.click('#dok'); await p.waitForTimeout(400); };

  // 1. change a quantity: total, stock, history, journal; the number stays
  const i1 = await p.evaluate(() => { const i = mk([{ pid: 'p1', desc: 'Routeur', qty: 2, price: 20, cost: 5 }], { pay: 40 }); return { id: i.id, no: i.number }; });
  ok('stock after the sale: 8', await qty('p1') === 8);
  await edit(i1.id, async () => {
    ok('editor opens with the invoice number and the lines', /Modifier la facture/.test(await p.innerText('#dlg')) && await p.locator('[data-f=qty]').count() === 1);
    await setIn('[data-f=qty][data-i="0"]', 3);
    ok('the sum updates live and says what is left', /Nouveau total : .*60/.test(await p.innerText('#ie_sum')) && /reste à payer/.test(await p.innerText('#ie_sum')), (await p.innerText('#ie_sum')).replace(/\n/g, ' | '));
    await save(); });
  let r = await p.evaluate(id => { const i = App.invoice(id); return { total: App.invTotal(i), no: i.number, edits: i.edits, status: App.invStatus(i), log: App.db.log.some(l => /modifiée \(lignes\)/.test(l.text)), mv: App.db.moves.filter(m => m.invoiceId === id).map(m => m.qty) }; }, i1.id);
  ok('total 60, same number, now partly paid', r.total === 60 && r.no === i1.no && r.status === 'part', JSON.stringify(r));
  ok('stock follows: one more router left the shop (7) with a « Modification » move', await qty('p1') === 7 && r.mv.join() === '-2,-1');
  ok('history kept on the invoice and a line in the journal', r.edits.length === 1 && r.edits[0].from === 40 && r.edits[0].to === 60 && r.edits[0].what.includes('lignes') && r.log);
  await p.evaluate(id => App.go('invoice', { id }), i1.id); await p.waitForTimeout(600);
  ok('the detail screen shows « Modifiée le … » and the button', /Modifiée/.test(await p.innerText('#view')) && await p.locator('[data-act=inved]').count() === 1);

  // 2. lower than what was paid: refused, nothing changes
  const i2 = await p.evaluate(() => mk([{ pid: '', desc: 'Pose', qty: 1, price: 100 }], { pay: 100 }).id);
  await edit(i2, async () => { await setIn('[data-f=price][data-i="0"]', 60); ok('live warning: overpaid', /trop payé/.test(await p.innerText('#ie_sum'))); await save();
    ok('refused with the reason, dialog stays open', /déjà payé/.test(await p.innerText('#ie_msg')) && await p.evaluate(() => document.getElementById('dlg').open)); });
  await p.evaluate(() => App.close());
  ok('invoice unchanged after the refusal', await p.evaluate(id => App.invTotal(App.invoice(id)) === 100 && !App.invoice(id).edits, i2));

  // 3. remove the product line, add a free line: stock comes back
  await edit(i1.id, async () => { await p.click('[data-act=ie_rm][data-i="0"]'); await p.fill('#ie_desc', 'Main d\'œuvre'); await p.fill('#ie_qty', '1'); await p.fill('#ie_price', '70'); await p.click('#ie_add'); await save(); });
  ok('removed product returns to stock (10) and the free line is there', await qty('p1') === 10 && await p.evaluate(id => App.invoice(id).lines.length === 1 && App.invoice(id).lines[0].desc === "Main d'œuvre", i1.id));
  ok('new total 70 (above the 40 already paid)', await p.evaluate(id => App.invTotal(App.invoice(id)) === 70, i1.id));
  await edit(i1.id, async () => { await setIn('[data-f=price][data-i="0"]', 15); await save(); ok('below what was paid (40): refused, as on any invoice', /déjà payé/.test(await p.innerText('#ie_msg'))); });
  await p.evaluate(() => App.close());

  // 4. add a stocked article to a paid invoice: stock leaves
  await edit(i2, async () => { await p.selectOption('#ie_prod', 'p2'); await p.waitForTimeout(150); ok('picking an article fills name and price', await p.inputValue('#ie_desc') === 'Câble' && await p.inputValue('#ie_price') === '8'); await p.fill('#ie_qty', '3'); await p.click('#ie_add'); await save(); });
  ok('cable x3 added: total 124 and stock 7', await p.evaluate(id => App.invTotal(App.invoice(id)) === 124, i2) && await qty('p2') === 7);

  // 5. pending invoice: nothing moves in stock
  const i3 = await p.evaluate(() => mk([{ pid: 'p1', desc: 'Routeur', qty: 1, price: 20, cost: 5 }], { pending: true }).id);
  const q0 = await qty('p1');
  await edit(i3, async () => { await setIn('[data-f=qty][data-i="0"]', 4); await save(); });
  ok('pending invoice: lines changed, stock untouched', await p.evaluate(id => App.invTotal(App.invoice(id)) === 80, i3) && await qty('p1') === q0);

  // 6. client and note: payments follow the client; closed number year rule; future date
  await edit(i2, async () => { await p.selectOption('#ie_cl', 'c2'); await p.fill('#ie_note', 'Corrigée à la demande du client'); await save(); });
  ok('client changed on the invoice and on its payments, note saved', await p.evaluate(id => App.invoice(id).clientId === 'c2' && App.db.payments.filter(x => x.invoiceId === id).every(x => x.clientId === 'c2') && App.invoice(id).note === 'Corrigée à la demande du client', i2));
  await edit(i2, async () => { await p.fill('#ie_date', (new Date().getFullYear() - 1) + '-06-01'); await save(); ok('another year refused (the number contains the year)', /même année/.test(await p.innerText('#ie_msg'))); });
  await p.evaluate(() => App.close());

  // 7. installation record follows the installation line
  const i4 = await p.evaluate(() => { const i = mk([{ pid: '', desc: 'Installation Starlink', qty: 1, price: 50 }], { pay: 50 }); App.db.installs.push({ id: 'in1', clientId: 'c1', date: App.today(), kind: 'Installation Starlink', tech: 'Marc', price: 50, invoiceId: i.id }); App.save(); return i.id; });
  await edit(i4, async () => { await setIn('[data-f=price][data-i="0"]', 80); await save(); });
  ok('installation price follows the line (80)', await p.evaluate(() => App.db.installs.find(x => x.id === 'in1').price === 80));

  // 8. negotiated price: kept while below the total, dropped when the total falls to it
  const i5 = await p.evaluate(() => { const i = mk([{ pid: '', desc: 'Kit', qty: 1, price: 300 }], { pay: 250 }); i.agreed = 250; App.save(); return i.id; });
  await edit(i5, async () => { await setIn('[data-f=price][data-i="0"]', 280); await save(); });
  ok('agreed price 250 kept (still below 280)', await p.evaluate(id => App.invoice(id).agreed === 250, i5));
  await edit(i5, async () => { await setIn('[data-f=price][data-i="0"]', 250); await save(); });
  ok('agreed price dropped when the total reaches it', await p.evaluate(id => App.invoice(id).agreed === undefined && App.invTotal(App.invoice(id)) === 250, i5));

  // 9. closed month
  const i6 = await p.evaluate(() => mk([{ pid: '', desc: 'Divers', qty: 1, price: 10 }], {}).id);
  await p.evaluate(() => { App.db.mcloses = [{ id: 'mc', month: App.today().slice(0, 7), date: App.today(), by: 'x', mine: 0, net: 0 }]; });
  await edit(i6, async () => { await setIn('[data-f=price][data-i="0"]', 12); await save(); });
  ok('closed month: refused', await p.evaluate(id => App.invTotal(App.invoice(id)) === 10, i6));
  await p.evaluate(() => { App.close(); App.db.mcloses = []; });

  // 10. rights: a seller cannot open the editor
  await p.evaluate(() => { App.db.settings.users = [{ id: 'v', name: 'Vic', role: 'vendeur', active: true, salt: 's', hash: 'h' }]; App.user = App.db.settings.users[0]; });
  await p.evaluate(id => App.actions.inved({ id }), i6); await p.waitForTimeout(300);
  ok('seller: editor not opened', !(await p.evaluate(() => document.getElementById('dlg').open && /Modifier la facture/.test(document.getElementById('dlg').innerText))));
  await p.evaluate(() => { App.db.settings.users = []; App.user = null; });

  // 11. pro forma: editable open and after it became an invoice
  const pf = await p.evaluate(() => { const o = { id: 'pf1', number: 'PRO-' + App.today().slice(0, 4) + '-0001', date: App.today(), ts: Date.now(), type: 'materiel', clientId: 'c1', currency: 'USD', rate: App.rate(), lines: [{ pid: '', desc: 'Antenne', qty: 1, price: 100 }], note: '', status: 'open', invoiceId: '' }; (App.db.proformas = App.db.proformas || []).push(o); App.save(); return o.id; });
  await p.evaluate(id => App.actions.pro_open({ id }), pf); await p.waitForTimeout(300);
  ok('pro forma window has a « Modifier » button', await p.locator('[data-act=pro_edit]').count() === 1);
  await p.click('[data-act=pro_edit]'); await p.waitForTimeout(500);
  ok('pro forma editor opens (no payment sentence)', /Modifier le pro forma/.test(await p.innerText('#dlg')) && !/Déjà reçu/.test(await p.innerText('#dlg')));
  await setIn('[data-f=price][data-i="0"]', 90); await save();
  ok('pro forma changed (total 90, history, number kept)', await p.evaluate(() => { const o = App.db.proformas.find(x => x.id === 'pf1'); return App.invTotal(o) === 90 && o.edits.length === 1 && /-0001$/.test(o.number); }));
  await p.evaluate(() => { const o = App.db.proformas.find(x => x.id === 'pf1'); o.status = 'invoiced'; o.invoiceId = App.db.invoices[0].id; App.save(); });
  await p.evaluate(id => App.actions.pro_open({ id }), pf); await p.waitForTimeout(300); await p.click('[data-act=pro_edit]'); await p.waitForTimeout(500);
  ok('invoiced pro forma: still editable, with a notice that the invoice does not change', /la facture ne change pas/.test(await p.innerText('#dlg')));
  await p.evaluate(() => App.close());
  // 12. no change: nothing recorded
  await edit(i1.id, async () => { await save(); });
  ok('saving without any change records nothing', await p.evaluate(id => App.invoice(id).edits.length === 2, i1.id));
  ok('no page errors', errs.length === 0, errs.join('|'));
  await b.close(); process.exit(f ? 1 : 0);
})();
