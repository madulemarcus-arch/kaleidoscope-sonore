// CISPOL AI: ventes à faire, prix conseillés, caisse du soir, dettes anciennes, semaine, calendrier de commande, publicité
const BASE = process.env.BASE_URL || 'http://localhost:8774';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + String(x).replace(/\n/g, ' ⏎ ').slice(0, 400) : '')); if (!c) f++ };
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const ctx = await b.newContext({ ...devices['Pixel 5'] }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {});
  await p.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); return null; }; });
  const V = ['aiupsell', 'aiprice', 'aieve', 'aiaging', 'aiweek', 'aiorder', 'aiads', 'aiadtext'];
  for (const v of V) { await p.evaluate(v => App.go(v), v); await p.waitForTimeout(120); ok(`${v} opens with no data`, (await p.textContent('#view')).length > 20); }
  let t;
  await p.evaluate(() => {
    const t = App.today(), d = n => App.addDays(t, -n), db = App.db;
    db.clients.push({ id: 'm1', type: 'mat', name: 'Kit Sans Abo', created: d(30), phone: '0811000030' },
      { id: 'g1', type: 'gere', name: 'Ancien Abonne', created: d(200), phone: '0811000031', start: d(120), grace: 5 },
      { id: 'o1', type: 'mat', name: 'Vieux Client', created: d(400), phone: '0811000032' },
      { id: 'n1', type: 'mat', name: 'Nouveau Facebook', created: d(5), phone: '0811000033', src: 'Facebook', quarter: 'Gombe' },
      { id: 'n2', type: 'mat', name: 'Nouveau TikTok', created: d(4), phone: '0811000034', src: 'TikTok', quarter: 'Gombe' },
      { id: 'n3', type: 'mat', name: 'Sans Source', created: d(3), quarter: 'Limete' });
    db.products.push({ id: 'p1', name: 'Kit Mini', cat: 'Kits Starlink', qty: 3, min: 1, cost: 300, price: 450 }, { id: 'p2', name: 'Routeur', cat: 'Accessoires', qty: 20, min: 1, cost: 60, price: 55 }, { id: 'p3', name: 'Câble 30 m', cat: 'Accessoires', qty: 50, min: 1, cost: 40, price: 44 }, { id: 'p4', name: 'Support mural', cat: 'Accessoires', qty: 8, min: 1, cost: 10, price: 25 });
    const inv = (date, cid, lines, paid) => App.createInvoice({ type: 'materiel', clientId: cid, date, currency: 'USD', payMode: 'Cash', lines }, paid);
    inv(d(30), 'm1', [{ pid: 'p1', desc: 'Kit Mini', qty: 1, price: 450, cost: 300 }], 450);
    inv(d(200), 'o1', [{ pid: 'p4', desc: 'Support mural', qty: 1, price: 25, cost: 10 }], 25);
    for (let k = 0; k < 9; k++) inv(d(k * 10 + 1), 'm1', [{ pid: 'p1', desc: 'Kit Mini', qty: 1, price: 400, cost: 300 }], 400);
    inv(d(100), 'o1', [{ pid: 'p2', desc: 'Routeur', qty: 1, price: 55, cost: 60 }], 0);
    inv(d(70), 'm1', [{ pid: 'p3', desc: 'Câble', qty: 1, price: 44, cost: 40 }], 0);
    inv(d(2), 'n1', [{ pid: 'p4', desc: 'Support mural', qty: 4, price: 25, cost: 10 }], 100);
    inv(t, 'n2', [{ pid: 'p4', desc: 'Support mural', qty: 2, price: 25, cost: 10 }], 20);
    db.settings.campaigns = [{ id: 'k1', name: 'Promo Facebook', ch: 'Facebook', start: d(10), end: '', budget: 20, note: '' }];
    App.save();
  });
  // ventes à faire
  await p.evaluate(() => App.go('aiupsell')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('upsell: material buyer without subscription', /Proposer l'abonnement géré/.test(t) && /Kit Sans Abo/.test(t), t.slice(0, 600));
  ok('upsell: former subscriber to win back', /Faire revenir un ancien abonné · 1/.test(t) && /Ancien Abonne/.test(t), t.slice(0, 900));
  ok('upsell: client not coming back (last buy 100 days)', /Clients qui ne reviennent plus · 1/.test(t) && /Vieux Client/.test(t) && /100 jours/.test(t));
  await p.click('#view [data-act=ai_up][data-k="back:g1"]'); await p.waitForTimeout(200);
  const op = await p.evaluate(() => window.__opened); ok('upsell: WhatsApp opened with the message', op.length === 1 && /811000031/.test(op[0]) && /r%C3%A9activer|reactiver|réactiver/.test(decodeURIComponent(op[0])), op[0]);
  ok('upsell: line marked sent and logged', !!(await p.$('#view [data-act=ai_up][data-k="back:g1"].sec')) && await p.evaluate(() => App.db.log.some(l => l.clientId === 'g1' && /Proposition WhatsApp/.test(l.text))));
  // prix conseillés
  await p.evaluate(() => App.go('aiprice')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('price: product sold at a loss', /Vendus à perte · 1/.test(t) && /Routeur/.test(t), t.slice(0, 600));
  ok('price: low margin with suggested price', /Marge trop faible/.test(t) && /Câble 30 m/.test(t) && /conseillé/.test(t), t.slice(0, 1000));
  ok('price: sold below displayed price (−11 %)', /Vendus sous le prix affiché/.test(t) && /−1[01] %/.test(t), t.slice(0, 1400));
  ok('price: suggested price keeps the target margin', await p.evaluate(() => { const K = App.aiPrice(), x = K.L.find(y => y.p.id === 'p3'); return x.sug === Math.ceil(40 / (1 - K.target / 100)); }));
  await p.click('#view [data-act=ai_target]'); await p.waitForTimeout(200); await p.fill('#mt_v', '40'); await p.click('#dok'); await p.waitForTimeout(200);
  ok('price: target margin saved', await p.evaluate(() => App.db.settings.marginTarget === 40 && App.aiPrice().target === 40));
  // caisse du soir
  await p.evaluate(() => App.go('aieve')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('evening: sold, cashed and still due today', /Factures du jour\s*1/.test(t) && /Reste à encaisser sur les ventes du jour\s*30/.test(t), t.slice(0, 700));
  ok('evening: per person from the journal', /Par personne/.test(t) && /Administrateur/.test(t) && /paiement/.test(t), t.slice(0, 900));
  ok('evening: payment journal entries carry the payment id', await p.evaluate(() => (App.db.audit || []).some(e => e.kind === 'pay' && e.oid && App.db.payments.some(x => x.id === e.oid))));
  ok('evening: closing invitation', /Clôturer la journée/.test(t));
  // dettes anciennes
  await p.evaluate(() => App.go('aiaging')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('aging: buckets and over 90 days', /Plus de 90 jours/.test(t) && /dont 55\D?\$? de plus de 90 jours|dont 55/.test(t) && /61-90 jours/.test(t), t.slice(0, 700));
  ok('aging: firmer message for old debts', await p.evaluate(() => { const x = App.aiAging().D.find(y => y.c.id === 'o1'); return x && /échéancier/.test(x.msg) && x.age === 100; }));
  await p.click('#view [data-act=ai_debt][data-k="debt:o1"]'); await p.waitForTimeout(200);
  ok('aging: WhatsApp opened', (await p.evaluate(() => window.__opened)).some(u => /811000032/.test(u)));
  // semaine
  await p.evaluate(() => App.go('aiweek')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('week: comparison and text', /La semaine/.test(t) && /sem\. passée/.test(t) && /Texte à envoyer/.test(t) && /Nouveaux clients : 3/.test(t), t.slice(0, 900));
  await p.click('#view [data-act=ai_weekwa]'); await p.waitForTimeout(150);
  ok('week: shared on WhatsApp', (await p.evaluate(() => window.__opened)).some(u => /^https:\/\/wa\.me\/\?text=/.test(u)));
  // calendrier
  await p.evaluate(() => App.go('aiorder')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('order: Kit Mini to order now (3 left, 10 sold in 90 days)', /À commander maintenant/.test(t) && /Kit Mini/.test(t) && /aujourd'hui/.test(t), t.slice(0, 700));
  await p.click('#view [data-act=ai_lead]'); await p.waitForTimeout(150); await p.fill('#ld_v', '3'); await p.click('#dok'); await p.waitForTimeout(150);
  ok('order: lead time saved', await p.evaluate(() => App.db.settings.leadDays === 3 && App.aiOrder().lead === 3));
  ok('aujourd\'hui: order today and old debts', await p.evaluate(() => { const M = App.aiMorning().items.map(x => x.t).join('|'); return /À commander aujourd'hui/.test(M) && /Dettes de plus de 90 jours/.test(M); }));
  // publicité
  await p.evaluate(() => App.go('aiads')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('ads: campaign result (1 client, 100 $ sales for 20 $)', /Promo Facebook/.test(t) && /en cours/.test(t) && /Nouveaux clients\s*1/.test(t) && /Coût par client\s*20/.test(t) && /5 \$ pour 1 \$ dépensé/.test(t), t.slice(0, 900));
  ok('ads: where clients come from, missing source tip', /D'où viennent les nouveaux clients/.test(t) && /TikTok/.test(t) && /Non renseigné/.test(t) && /sans « Comment nous a-t-il connu/.test(t), t.slice(0, 1500));
  await p.click('#view [data-act=ai_camp]:not([data-id])'); await p.waitForTimeout(200);
  await p.fill('#cp_name', 'Radio Okapi'); await p.selectOption('#cp_ch', 'Radio / TV'); await p.fill('#cp_budget', '80'); await p.click('#dok'); await p.waitForTimeout(200);
  ok('ads: new campaign saved', await p.evaluate(() => App.db.settings.campaigns.length === 2 && App.db.settings.campaigns.some(k => k.name === 'Radio Okapi' && k.budget === 80 && k.ch === 'Radio / TV')));
  await p.evaluate(() => { App.confirm = () => true; }); const kid = await p.evaluate(() => App.db.settings.campaigns.find(k => k.name === 'Radio Okapi').id);
  await p.click(`#view [data-act=ai_campdel][data-id="${kid}"]`); await p.waitForTimeout(150);
  ok('ads: campaign deleted', await p.evaluate(() => App.db.settings.campaigns.length === 1));
  // client form: source field
  await p.evaluate(() => App.go('client', { id: 'n3' })); await p.waitForTimeout(200);
  ok('client form has the source select', await p.evaluate(() => App.SOURCES.includes('Facebook')));
  // textes de pub
  await p.evaluate(() => App.go('aiadtext')); await p.waitForTimeout(150);
  await p.selectOption('#ad_pid', 'p1'); await p.selectOption('#ad_ch', 'TikTok'); await p.fill('#ad_promo', 'Installation offerte'); await p.click('#view [data-act=ai_adgen]'); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('ad text: product, price, offer and phone', /Kit Mini/.test(t) && /450/.test(t) && /Installation offerte/.test(t) && /#fyp/.test(t) && t.includes(await p.evaluate(() => App.db.settings.company.phone)), t.slice(0, 900));
  ok('ad text: targeting advice (quarter, star product)', /Quartiers à cibler/.test(t) && /Gombe/.test(t) && /Produit star/.test(t), t.slice(-900));
  ok('ad text: copy button', !!(await p.$('#view [data-act=copy]')));
  // questions
  const ask = q => p.evaluate(q => { const a = App.aiAnswer(q); return typeof a === 'string' ? a : a.t + ' ¦ ' + (a.links || []).map(x => x[0]).join(','); }, q);
  let a;
  a = await ask('Écris une pub Facebook'); ok('question: écris une pub', /aiadtext/.test(a) && /Starlink/.test(a), a);
  a = await ask('Mes campagnes rapportent ?'); ok('question: campagnes', /aiads/.test(a) && /Promo Facebook/.test(a), a);
  a = await ask('Ventes à faire'); ok('question: ventes à faire', /aiupsell/.test(a), a);
  a = await ask('Prix conseillés'); ok('question: prix', /Routeur/.test(a) && /aiprice/.test(a), a);
  a = await ask('Dettes anciennes'); ok('question: dettes', /Plus de 90 jours/.test(a), a);
  a = await ask('Rapport de la semaine'); ok('question: semaine', /Semaine du/.test(a), a);
  a = await ask('Quand commander ?'); ok('question: quand commander', /Kit Mini/.test(a) && /aiorder/.test(a), a);
  a = await ask('Caisse du soir'); ok('question: caisse du soir', /aieve/.test(a), a);
  a = await ask("Combien j'ai en caisse ?"); ok('question: caisse still answered', /aicash/.test(a), a);
  // placement and roles
  await p.evaluate(() => App.go('ai')); await p.waitForTimeout(150);
  ok('hub: Publicité group', !!(await p.$('#view [data-act=ai_group][data-g=ads]')));
  await p.click('#view [data-act=ai_group][data-g=ads]'); await p.waitForTimeout(200);
  ok('Publicité: 2 tabs and its own question bar', (await p.$$eval('#view [data-act=ai_tab]', l => l.map(x => x.dataset.v))).join() === 'aiads,aiadtext' && (await p.getAttribute('#view #ai_gform', 'data-g')) === 'ads');
  await p.evaluate(() => { App.db.settings.users = [{ id: 'v', name: 'Vic', role: 'vendeur', active: true, salt: 's', hash: 'h' }]; App.user = App.db.settings.users[0]; App.applyRole(); });
  ok('vendeur: upsell, order, ad texts but no money views', await p.evaluate(() => App.canView('aiupsell') && App.canView('aiorder') && App.canView('aiadtext') && !App.canView('aiads') && !App.canView('aiprice') && !App.canView('aieve') && !App.canView('aiaging')));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); console.log(f ? `${f} FAILED` : 'ALL OK'); process.exit(f ? 1 : 0);
})();
