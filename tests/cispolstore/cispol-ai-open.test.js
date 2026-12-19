// CISPOL AI open assistant: questions about any client, invoice, product, counts, actions and "how to"
const BASE = process.env.BASE_URL || 'http://localhost:8774';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++ };
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const ctx = await b.newContext({ ...devices['Pixel 5'] }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {});
  const nums = await p.evaluate(() => {
    const t = App.today();
    App.db.clients.push({ id: 'm1', type: 'gere', name: 'Marie Kabila', code: 'CL-0101', phone: '0812345678', plan: 'Résidentiel', price: 70, start: App.addDays(t, -25), period: 30, grace: 15, acc: 'ACC-998877', address: 'Av. Lumumba', city: 'Kinshasa' },
      { id: 'm2', type: 'mat', name: 'Paul Mbala', code: 'CL-0102', phone: '0899000111' },
      { id: 'm3', type: 'mat', name: 'Jean Ilunga', code: 'CL-0103' }, { id: 'm4', type: 'mat', name: 'Jean Tshibanda', code: 'CL-0104' });
    App.db.products.push({ id: 'k1', name: 'Kit Mini', cat: 'Kits Starlink', qty: 3, min: 2, cost: 300, price: 450, unit: 'pièce' }, { id: 'k2', name: 'Routeur TP-Link', cat: 'Routeurs', qty: 0, min: 1, cost: 20, price: 45, unit: 'pièce' });
    const i1 = App.createInvoice({ type: 'materiel', clientId: 'm2', currency: 'USD', payMode: 'Cash', lines: [{ pid: 'k1', desc: 'Kit Mini', qty: 1, price: 450, cost: 300 }] }, 200);
    const i2 = App.createInvoice({ type: 'abonnement', clientId: 'm1', currency: 'USD', payMode: 'Cash', lines: [{ desc: 'Abonnement Résidentiel', qty: 1, price: 70, cost: 64 }] }, 70);
    App.db.deliveries.push({ id: 'd1', clientId: 'm2', date: t, items: 'Kit Mini', status: 'todo' });
    App.save(); return [i1.number, i2.number];
  });
  const A = q => p.evaluate(q => { const a = App.aiAnswer(q); return typeof a === 'object' ? a.t + ' ¦ ' + (a.links || []).map(x => x[0] + ':' + x[2]).join(' ¦ ') : a; }, q);
  let a;
  a = await A('Abonnement de Marie Kabila'); ok('subscription of a named client', /Abonnement de Marie Kabila : Actif/.test(a) && /Résidentiel/.test(a) && /ACC-998877/.test(a) && /client:/.test(a), a);
  a = await A("quand expire l'abonnement de marie ?"); ok('subscription with first name only', /Abonnement de Marie Kabila/.test(a) && /dans 5 j/.test(a), a);
  a = await A('Combien doit Paul Mbala ?'); ok('debt of a client', /Paul Mbala doit/.test(a) && /250/.test(a) && new RegExp(nums[0]).test(a), a);
  a = await A('marie doit combien'); ok('client who owes nothing', /ne doit rien/.test(a), a);
  a = await A('Factures de Paul'); ok('invoices of a client', /1 facture\(s\) de Paul Mbala/.test(a) && /invoice:/.test(a), a);
  a = await A('dernière facture de Paul'); ok('last invoice of a client = details', /Facture FAC-/.test(a) && /Kit Mini/.test(a) && /reste/.test(a), a);
  a = await A('paiements de Marie'); ok('payments of a client', /Paiements de Marie Kabila \(1\)/.test(a) && /70/.test(a), a);
  a = await A('téléphone de Paul Mbala'); ok('contact of a client', /0899000111/.test(a) && /CL-0102/.test(a), a);
  a = await A('adresse de marie kabila'); ok('address of a client', /Av\. Lumumba, Kinshasa/.test(a), a);
  a = await A('livraisons de Paul'); ok('deliveries of a client', /Livraisons de Paul Mbala/.test(a) && /à livrer/.test(a), a);
  a = await A('Paul Mbala'); ok('client name alone = summary', /Paul Mbala · CL-0102/.test(a) && /reste à payer/.test(a), a);
  a = await A('0899000111'); ok('client by phone number', /Paul Mbala/.test(a), a);
  a = await A('CL-0101'); ok('client by code', /Marie Kabila/.test(a), a);
  a = await A('abonnement de jean'); ok('two clients with the same name: choose', /Plusieurs clients/.test(a) && /Jean Ilunga/.test(a) && /Jean Tshibanda/.test(a), a);
  a = await A('facture ' + nums[0]); ok('invoice by full number', new RegExp('Facture ' + nums[0]).test(a) && /Paul Mbala/.test(a) && /payé : \$?200|200/.test(a) && /Partielle/.test(a), a);
  a = await A(nums[1].toLowerCase().replace(/-/g, ' ')); ok('invoice number written with spaces', new RegExp('Facture ' + nums[1]).test(a) && /Payée/.test(a), a);
  a = await A('facture n° ' + String(+nums[0].slice(-4))); ok('invoice by short number', new RegExp('Facture ' + nums[0]).test(a), a);
  a = await A('Prix du Kit Mini'); ok('product price and stock', /Kit Mini/.test(a) && /450/.test(a) && /Stock : 2/.test(a), a);
  a = await A('stock routeur'); ok('product by one word, sold out', /Routeur TP-Link/.test(a) && /ÉPUISÉ/.test(a), a);
  a = await A('Combien de clients ?'); ok('count clients', /4 client\(s\), dont 1 client\(s\) géré/.test(a), a);
  a = await A("Combien d'abonnés actifs ?"); ok('count subscribers', /1 actif/.test(a), a);
  a = await A('combien de factures ce mois'); ok('count invoices', /2 facture\(s\) ce mois/.test(a), a);
  a = await A('combien de livraisons'); ok('count deliveries', /1 livraison\(s\) à faire/.test(a), a);
  a = await A('dernières factures'); ok('latest invoices', /dernières factures/.test(a) && /Marie Kabila/.test(a) && /Paul Mbala/.test(a), a);
  a = await A("paiements d'aujourd'hui"); ok('payments of the day', /2 paiement\(s\) aujourd'hui/.test(a) && /270/.test(a), a);
  a = await A('livraisons à faire'); ok('deliveries to do', /1 livraison\(s\) à faire/.test(a) && /Paul Mbala/.test(a), a);
  a = await A('Comment créer un devis ?'); ok('how-to: quote', /Nouveau devis/.test(a) && /quotes:/.test(a), a);
  a = await A('où sont les contrats ?'); ok('how-to: where is a screen', /contracts:/.test(a), a);
  a = await A('comment faire une sauvegarde'); ok('how-to: backup', /Paramètres/.test(a), a);
  a = await A('ouvre les devis'); await p.waitForTimeout(600); ok('open any screen by name', /J'ouvre/.test(a) && await p.evaluate(() => App.state.view) === 'quotes', a);
  a = await A('ouvre la fiche de Paul Mbala'); await p.waitForTimeout(600); ok('open a client file', /fiche de Paul Mbala/.test(a) && await p.evaluate(() => App.state.view === 'client' && App.state.params.id === 'm2'), a);
  await p.evaluate(() => App.go('aiask')); await p.waitForTimeout(200);
  a = await A('nouvelle facture pour Marie Kabila'); await p.waitForTimeout(700); ok('action: new invoice for a client opens the form', /formulaire pour une facture de Marie Kabila/.test(a) && !!(await p.$('.modal, #modal, dialog[open], .sheet')), a);
  await p.evaluate(() => App.close()); await p.waitForTimeout(200);
  a = await A('nouveau client'); await p.waitForTimeout(700); ok('action: new client opens the form', /nouveau client/.test(a) && !!(await p.$('.modal, #modal, dialog[open], .sheet')), a);
  await p.evaluate(() => App.close()); await p.waitForTimeout(200);
  a = await A('ACC-998877'); ok('unknown phrasing: search finds the client by Starlink account', /Marie Kabila/.test(a), a);
  a = await A('xyz blabla'); ok('still says it did not understand', /pas compris/.test(a), a);
  a = await A('aide'); ok('help lists the new kinds of questions', /Abonnement de Marie/.test(a) && /Nouvelle facture pour/.test(a) && /Comment créer/.test(a), a);
  // the old questions keep working
  ok('old question: qui me doit', /Paul Mbala/.test(await A("Qui me doit de l'argent ?")));
  ok('old question: ventes', /Chiffre d'affaires ce mois/.test(await A("Combien j'ai vendu ce mois ?")));
  ok('old question: quoi commander', /Routeur TP-Link/.test(await A('Quoi commander ?')));
  // seller: no costs, no forbidden action
  const seller = await p.evaluate(() => { const c = App.can, g = App.guard, cv = App.canView; App.can = k => (k === 'finance' || k === 'costs') ? false : c(k); App.guard = act => act === 'newexp' ? false : g(act); const r = [App.aiAnswer('prix du kit mini'), App.aiAnswer('nouvelle dépense'), App.aiAnswer('bénéfice du mois')]; App.can = c; App.guard = g; return r.map(x => typeof x === 'object' ? x.t : x); });
  ok('seller: no cost shown, action refused, no finance', !/coût/.test(seller[0]) && /ne peut pas/.test(seller[1]) && /pas accès/.test(seller[2]), seller.join(' | '));
  // in the chat screen, multi-line answers and links are shown
  await p.evaluate(() => App.go('aiask')); await p.waitForTimeout(200); await p.fill('#ai_q', 'Abonnement de Marie Kabila'); await p.click('[data-act=ai_send]:not([data-q])'); await p.waitForTimeout(300);
  const t = await p.textContent('#view'); ok('chat shows the answer and the link to the client', /Abonnement de Marie Kabila : Actif/.test(t) && !!(await p.$('#ai_chat [data-act=go][data-v=client][data-id=m1]')));
  await p.screenshot({ path: 'cispol-ai-open.png' });
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0) })();
