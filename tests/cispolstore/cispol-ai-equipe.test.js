// CISPOL AI: objectifs du mois, techniciens et installations, fournisseurs et prix d'achat, taux de change, livraisons
const BASE = process.env.BASE_URL || 'http://localhost:8774';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + String(x).replace(/\n/g, ' ⏎ ').slice(0, 400) : '')); if (!c) f++ };
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const ctx = await b.newContext({ ...devices['Pixel 5'] }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {});
  for (const v of ['aigoal', 'aitech', 'aisupply', 'aideliv']) { await p.evaluate(v => App.go(v), v); await p.waitForTimeout(150); ok(`${v} opens with no data`, (await p.textContent('#view')).length > 20); }
  await p.evaluate(() => App.go('aifin')); await p.waitForTimeout(150); ok('résumé: no rate card without francs', !/Taux de change/.test(await p.textContent('#view')));
  await p.evaluate(() => App.go('aigoal')); await p.waitForTimeout(150); let t = await p.textContent('#view');
  ok('objectifs: empty state invites to set goals', /Aucun objectif fixé/.test(t) && !!(await p.$('#view [data-act=goal_ai]')));
  await p.evaluate(() => {
    const t = App.today(), d = n => App.addDays(t, -n), db = App.db;
    db.clients.push({ id: 'a1', type: 'gere', name: 'Abel Nouveau', created: t, phone: '0811000010' }, { id: 'a2', type: 'mat', name: 'Bea Install', created: t, phone: '0811000011' }, { id: 'a3', type: 'mat', name: 'Cyril Livre', created: d(40) });
    db.technicians.push({ id: 't1', name: 'Tito Pose', ctype: 'pct', cval: 20, active: true }, { id: 't2', name: 'Moko Rapide', ctype: 'fixed', cval: 15, active: true }, { id: 't3', name: 'Lazy Dormeur', ctype: 'none', active: true });
    db.installs.push({ id: 'n1', clientId: 'a1', date: t, techId: 't1', price: 100 }, { id: 'n2', clientId: 'a3', date: d(3), techId: 't2', price: 80 }, { id: 'n3', clientId: 'a3', date: d(20), techId: 't2', price: 80, techPaid: true, techComm: 15 }, { id: 'n4', clientId: 'a3', date: d(4), tech: '' });
    App.createInvoice({ type: 'materiel', clientId: 'a2', date: d(9), currency: 'USD', payMode: 'Cash', lines: [{ desc: 'Installation Starlink', qty: 1, price: 100, cost: 0 }] }, 100);
    App.createInvoice({ type: 'materiel', clientId: 'a3', currency: 'USD', payMode: 'Cash', lines: [{ desc: 'Câble', qty: 1, price: 400, cost: 100 }] }, 400);
    App.createInvoice({ type: 'materiel', clientId: 'a3', currency: 'CDF', payMode: 'Cash', lines: [{ desc: 'Routeur', qty: 1, price: 260000, cost: 0 }] }, 260000);
    db.suppliers.push({ id: 's1', name: 'Grossiste Kin' }, { id: 's2', name: 'Petit Fournisseur' });
    db.products.push({ id: 'p1', name: 'Kit Mini', cat: 'Kits Starlink', qty: 5, min: 1, cost: 360, price: 450 });
    db.moves.push({ id: 'm1', date: d(200), pid: 'p1', qty: 5, type: 'in', cost: 300, supplierId: 's1', purchase: true }, { id: 'm2', date: d(20), pid: 'p1', qty: 5, type: 'in', cost: 360, supplierId: 's1', purchase: true });
    db.purchases = [{ id: 'b1', date: d(30), supplierId: 's1', currency: 'USD', items: [{ desc: 'Kits', qty: 10, price: 90 }] }, { id: 'b2', date: d(10), supplierId: 's2', currency: 'USD', items: [{ desc: 'Câbles', qty: 1, price: 100 }] }];
    db.settings.rate = 2600; db.settings.rates = [{ date: d(30), ts: 1, rate: 2500 }, { date: d(12), ts: 2, rate: 2600 }];
    db.users = db.users || [];
    db.deliveries.push({ id: 'd1', clientId: 'a3', date: d(5), status: 'done', doneAt: d(3), driverName: 'Jo Moto', collected: 50, collectedCur: 'USD' },
      { id: 'd2', clientId: 'a3', date: d(2), status: 'done', doneAt: d(2), driverName: 'Jo Moto' }, { id: 'd3', clientId: 'a3', date: d(6), status: 'failed', driverName: 'Max Lent' },
      { id: 'd4', clientId: 'a2', date: d(3), status: 'todo', items: 'Kit Mini', driverName: 'Max Lent' });
    db.payments.push({ id: 'y1', date: d(3), clientId: 'a3', amount: 50, currency: 'USD', mode: 'Cash', ref: 'Livraison' });
    App.save();
  });
  await p.evaluate(() => { App.go('aigoal'); }); await p.waitForTimeout(150); await p.click('#view [data-act=goal_ai]'); await p.waitForTimeout(200);
  await p.fill('#g_goal', '2000'); await p.fill('#g_subs', '4'); await p.click('#dok'); await p.waitForTimeout(300);
  ok('objectifs: saved from the form', await p.evaluate(() => App.db.settings.goal === 2000 && App.db.settings.goalSubs === 4), JSON.stringify(await p.evaluate(() => [App.db.settings.goal, App.db.settings.goalSubs])));
  await p.evaluate(() => App.go('aigoal')); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('objectifs: sales progress, per day, projection', /Chiffre d'affaires \(kits et matériel\)/.test(t) && /sur 2\D?000/.test(t) && /Par jour/.test(t) && /fin du mois/.test(t), t.slice(0, 600));
  ok('objectifs: new subscribers 1 of 4', /Nouveaux abonnés/.test(t) && /1 sur 4/.test(t), t.slice(0, 800));
  await p.evaluate(() => { App.db.settings.goal = 10; App.save(); App.go('aigoal'); }); await p.waitForTimeout(150);
  ok('objectifs: congratulations when reached', /Bravo, objectif atteint/.test(await p.textContent('#view')));
  await p.evaluate(() => App.go('aitech')); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('techniciens: sold but not done installation', /Installations vendues pas encore faites · 1/.test(t) && /Bea Install/.test(t) && /en retard/.test(t), t.slice(0, 500));
  ok('techniciens: most active ranking and commissions due', /Les plus actifs/.test(t) && t.indexOf('Moko Rapide') < t.indexOf('Tito Pose') && /Commissions à payer · 35/.test(t.replace(/\s/g, ' ')), t.slice(0, 900));
  ok('techniciens: install without technician, idle technician', /Installations sans technicien · 1/.test(t) && /Lazy Dormeur n'a fait aucune installation/.test(t));
  await p.evaluate(() => App.go('aisupply')); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('fournisseurs: rising purchase price +20 %', /Prix d'achat en hausse · 1/.test(t) && /Kit Mini/.test(t) && /\+20 %/.test(t), t.slice(0, 500));
  ok('fournisseurs: sale price to review keeps old margin', /Prix de vente à revoir · 1/.test(t) && /marge 33 % → 20 %/.test(t) && /540/.test(t), t.slice(0, 900));
  ok('fournisseurs: dependence on one supplier (90 %)', /Achats par fournisseur/.test(t) && /Grossiste Kin/.test(t) && /90 %/.test(t) && /Gardez un deuxième fournisseur/.test(t));
  await p.evaluate(() => App.go('aideliv')); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('livraisons: summary, late, average delay', /Livraisons\s*4/.test(t) && /En retard · 1/.test(t) && /Bea Install/.test(t) && /Délai moyen\s*1 j/.test(t), t.slice(0, 600));
  ok('livraisons: drivers reliability', /Livreurs/.test(t) && t.indexOf('Jo Moto') < t.lastIndexOf('Max Lent') && /100 %/.test(t));
  ok('livraisons: cash collected on an unclosed day', /journée pas encore clôturée · 50/.test(t.replace(/\s/g, ' ')) && /Jo Moto/.test(t), t.slice(0, 900));
  await p.evaluate(() => App.go('aifin')); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('résumé: exchange rate line', /Taux de change/.test(t) && /1 \$ = 2\D?600 CDF/.test(t) && /il y a 12 j/.test(t) && /Ventes du mois en francs/.test(t), t.slice(0, 1200));
  await p.evaluate(() => { App.db.settings.goal = 99999; App.save(); App.go('aimorning'); }); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('aujourd\'hui: goal progress and rate reminder', /Objectif du mois :/.test(t) && /par jour/.test(t) && /Mettre à jour le taux de change/.test(t) && /il y a 12 jours/.test(t), t.slice(0, 900));
  await p.evaluate(() => { App.setRate(2650); App.save(); App.go('aimorning'); }); await p.waitForTimeout(150);
  ok('aujourd\'hui: no rate reminder once updated today', !/Mettre à jour le taux/.test(await p.textContent('#view')));
  // placement
  await p.evaluate(() => App.go('ai')); await p.waitForTimeout(200);
  ok('hub has 8 assistants', (await p.$$('#view [data-act=ai_group]')).length === 8);
  const tabs = async g => { await p.evaluate(() => App.go('ai')); await p.waitForTimeout(150); await p.click(`#view [data-act=ai_group][data-g=${g}]`); await p.waitForTimeout(200); return p.$$eval('#view [data-act=ai_tab]', l => l.map(x => x.dataset.v)); };
  let T = await tabs('money'); ok('Argent: Objectifs tab second', T[1] === 'aigoal', T.join());
  T = await tabs('people'); ok('Clients: Livraisons tab', T.includes('aideliv'), T.join());
  T = await tabs('subs'); ok('Abonnés: Techniciens tab', T.includes('aitech'), T.join());
  T = await tabs('aistock'); ok('Stock: Fournisseurs tab', T.join() === 'aistock,aiorder,aiprice,aisupply,aidrift', T.join());
  // questions
  const A = q => p.evaluate(q => { const a = App.aiAnswer(q); return typeof a === 'object' ? a.t + ' ¦ ' + (a.links || []).map(x => x[0] + ':' + x[2]).join(' ¦ ') : a; }, q);
  let a = await A('Où en est mon objectif du mois ?'); ok('question: objectif', /sur 99\D?999/.test(a) && /aigoal:/.test(a), a);
  a = await A('commissions des techniciens'); ok('question: techniciens', /Commissions à payer/.test(a) && /Bea Install/.test(a) && /aitech:/.test(a), a);
  a = await A("prix d'achat en hausse"); ok('question: fournisseurs', /Kit Mini \+20 %/.test(a) && /Grossiste Kin/.test(a), a);
  a = await A('quel est le taux ?'); ok('question: taux', /1 \$ = 2\D?650 CDF/.test(a) && /aujourd'hui/.test(a), a);
  a = await A('taux de renouvellement'); ok('question: taux de renouvellement still goes to churn', !/CDF/.test(a), a);
  a = await A('livraisons en retard'); ok('question: livraisons', /1 livraison\(s\) en retard/.test(a) && /Jo Moto/.test(a), a);
  const r = await p.evaluate(() => { const R = App.ROLES; return { v: ['aitech', 'aideliv', 'aigoal', 'aisupply'].map(x => R.vendeur.views.includes(x)), c: ['aigoal', 'aitech', 'aisupply', 'aideliv'].map(x => R.comptable.views.includes(x)) }; });
  ok('roles: seller = techniciens + livraisons; accountant = all four', r.v.join() === 'true,true,false,false' && r.c.join() === 'true,true,true,true', JSON.stringify(r));
  ok('goalSubs is shared by sync', await p.evaluate(() => fetch('js/sync.js').then(r => r.text()).then(s => /'goalSubs'/.test(s))));
  await p.evaluate(() => App.go('aisupply')); await p.waitForTimeout(200); await p.screenshot({ path: 'cispol-ai-equipe.png' });
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0) })();
