// CISPOL AI: budget, simulation "et si… ?", équipe, messages prêts, écarts d'inventaire, tendances
const BASE = process.env.BASE_URL || 'http://localhost:8774';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + String(x).replace(/\n/g, ' ⏎ ').slice(0, 400) : '')); if (!c) f++ };
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const ctx = await b.newContext({ ...devices['Pixel 5'] }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); await ctx.exposeFunction('noop', () => {});
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {});
  await p.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); return null; }; });
  for (const v of ['aibudget', 'aisim', 'aiteam', 'aimsg', 'aidrift', 'aitrend']) { await p.evaluate(v => App.go(v), v); await p.waitForTimeout(150); ok(`${v} opens with no data`, (await p.textContent('#view')).length > 20); }
  let t;
  await p.evaluate(() => App.go('aibudget')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('budget: empty state', /Aucun budget fixé/.test(t) && !!(await p.$('#view [data-act=ai_budget]')));
  ok('team: single profile message', await p.evaluate(() => { App.go('aiteam'); return /Un seul profil/.test(document.querySelector('#view').textContent); }));
  ok('drift: no inventory message', await p.evaluate(() => { App.go('aidrift'); return /Aucun inventaire terminé/.test(document.querySelector('#view').textContent); }));
  await p.evaluate(() => {
    const t = App.today(), d = n => App.addDays(t, -n), db = App.db;
    db.clients.push({ id: 'c1', type: 'gere', name: 'Sami Abonne', created: d(40), phone: '0811000020', start: App.addDays(t, -((db.settings.period || 30) - 2)) },
      { id: 'c2', type: 'mat', name: 'Dette Longue', created: d(60), phone: '0811000021' }, { id: 'c3', type: 'mat', name: 'Livre Moi', created: d(5), phone: '0811000022' });
    db.expenses.push({ id: 'e1', date: t, cat: 'Loyer', amount: 450, currency: 'USD', label: 'Loyer' }, { id: 'e2', date: t, cat: 'Transport', amount: 90, currency: 'USD', label: 'Taxi' }, { id: 'e3', date: t, cat: 'Marketing', amount: 20, currency: 'USD', label: 'Flyers' });
    db.settings.budgets = { Loyer: 400, Transport: 100, Marketing: 200 };
    db.products.push({ id: 'p1', name: 'Kit Mini', cat: 'Kits Starlink', qty: 5, min: 1, cost: 300, price: 450 }, { id: 'p2', name: 'Câble 30 m', cat: 'Accessoires', qty: 10, min: 1, cost: 20, price: 50 });
    const inv = (date, cid, lines, paid) => { const i = App.createInvoice({ type: 'materiel', clientId: cid, date, currency: 'USD', payMode: 'Cash', lines }, paid); return i; };
    for (let k = 0; k < 6; k++) inv(d(k * 7 + 1), 'c3', [{ pid: 'p1', desc: 'Kit Mini', qty: 1, price: 450, cost: 300 }], 450);
    inv(d(20), 'c2', [{ pid: 'p2', desc: 'Câble 30 m', qty: 2, price: 50, cost: 20 }], 0);
    db.counts = [{ id: 'k1', status: 'done', date: d(60), no: 'INV-1', lines: [{ pid: 'p2', theo: 10, counted: 8 }, { pid: 'p1', theo: 5, counted: 5 }] }, { id: 'k2', status: 'done', date: d(10), no: 'INV-2', lines: [{ pid: 'p2', theo: 12, counted: 9 }, { pid: 'p1', theo: 4, counted: 5 }] }];
    db.deliveries.push({ id: 'dl1', clientId: 'c3', date: t, status: 'todo', items: 'Kit Mini', address: 'Gombe' });
    App.save();
  });
  // budget
  await p.evaluate(() => App.go('aibudget')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('budget: over budget category', /Loyer/.test(t) && /Dépassé de 50/.test(t) && /Loyer : budget dépassé/.test(t), t.slice(0, 700));
  ok('budget: near the ceiling (90 %)', /Transport \(90 %\)/.test(t) && /Reste 10/.test(t), t.slice(0, 900));
  await p.click('#view [data-act=ai_budget]'); await p.waitForTimeout(200);
  const ids = await p.$$eval('dialog input[id^=bg_]', l => l.map(x => x.id)); ok('budget: one field per category', ids.length >= 8, ids.length);
  await p.fill('#bg_2', '600'); await p.click('#dok'); await p.waitForTimeout(250);
  ok('budget: saved from the form', await p.evaluate(() => App.db.settings.budgets.Loyer === 600), JSON.stringify(await p.evaluate(() => App.db.settings.budgets)));
  await p.evaluate(() => { App.db.settings.budgets.Loyer = 400; App.save(); App.go('aimorning'); }); await p.waitForTimeout(150);
  ok('aujourd\'hui: budget exceeded alert', /Budget dépassé/.test(await p.textContent('#view')) && /Loyer : 450/.test(await p.textContent('#view')));
  // simulation
  await p.evaluate(() => App.go('aisim')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('simulation: base month from 3 months', /Votre mois moyen/.test(t) && /Chiffre d'affaires\s*\D?9\d\d/.test(t), t.slice(0, 500));
  await p.selectOption('#sm_pid', '*'); await p.fill('#sm_pct', '10'); await p.fill('#sm_cost', '100'); await p.click('#view [data-act=ai_sim]'); await p.waitForTimeout(200); t = await p.textContent('#view');
  const base = await p.evaluate(() => App.aiSimBase()), exp = base.P.reduce((a, x) => a + x.rev, 0) / 3 * 0.1;
  ok('simulation: price effect and new cost', /Résultat :/.test(t) && /Effet du prix/.test(t) && /Nouvelle dépense/.test(t) && Math.abs(await p.evaluate(() => App.aiSim().priceGain) - exp) < 0.01, t.slice(-900));
  ok('simulation: values kept in the form', (await p.inputValue('#sm_pct')) === '10' && (await p.inputValue('#sm_pid')) === '*');
  await p.fill('#sm_pct', '-5'); await p.click('#view [data-act=ai_sim]'); await p.waitForTimeout(150);
  ok('simulation: negative price change', await p.evaluate(() => App.aiSim().priceGain < 0));
  await p.click('#view [data-act=ai_simreset]'); await p.waitForTimeout(150); ok('simulation: reset', !/Résultat :/.test(await p.textContent('#view')));
  // messages
  await p.evaluate(() => App.go('aimsg')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('messages: subscription, unpaid and delivery', /Abonnés/.test(t) && /Sami Abonne/.test(t) && /Impayés/.test(t) && /Dette Longue/.test(t) && /Livraisons/.test(t) && /Livre Moi/.test(t), t.slice(0, 900));
  const n0 = (await p.$$('#view [data-act=ai_msg]')).length; ok('messages: buttons', n0 >= 3, n0);
  await p.click('#view [data-act=ai_msg][data-k^="sub:"]'); await p.waitForTimeout(250);
  const op = await p.evaluate(() => window.__opened); ok('messages: WhatsApp opened with the text', op.length === 1 && /wa\.me|whatsapp/.test(op[0]) && /2430?811000020|0811000020|811000020/.test(op[0]), op[0]);
  ok('messages: subscriber marked reminded', await p.evaluate(() => App.db.clients.find(c => c.id === 'c1').lastRemind === App.today()));
  ok('messages: line shown as sent', !!(await p.$('#view [data-act=ai_msg][data-k^="sub:"].sec')));
  ok('aujourd\'hui: messages ready item', await p.evaluate(() => { App.go('aimorning'); return /Messages prêts à envoyer/.test(document.querySelector('#view').textContent) || App.aiMsgs().filter(x => !x.sent).length < 3; }));
  // drift
  await p.evaluate(() => App.go('aidrift')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('drift: repeated loss flagged with value', /Manquants au comptage · 1/.test(t) && /Câble 30 m/.test(t) && /2 fois/.test(t) && /à surveiller/.test(t) && /−5/.test(t) && /100/.test(t), t.slice(0, 700));
  ok('drift: surplus listed', /En trop au comptage/.test(t) && /Kit Mini/.test(t) && /\+1/.test(t));
  // trends
  await p.evaluate(() => App.go('aitrend')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('trends: weekday, hour and months', /Par jour de la semaine/.test(t) && /Meilleur jour/.test(t) && /Par heure/.test(t) && /Heure de pointe/.test(t) && /6 derniers mois/.test(t), t.slice(0, 700));
  // team (two profiles, journal)
  await p.evaluate(() => {
    const db = App.db, t = App.today(), I = db.invoices.filter(i => i.clientId === 'c3');
    db.settings.users = [{ id: 'u1', name: 'Chef', role: 'admin', active: true, salt: 's', hash: 'h' }, { id: 'u2', name: 'Vic Vente', role: 'vendeur', active: true, salt: 's', hash: 'h' }];
    App.user = db.settings.users[0]; App.applyRole();
    I[0].agreed = 400; db.audit = [];
    I.slice(0, 4).forEach(i => db.audit.push({ ts: Date.now(), date: t, t: '10:00', by: 'Vic Vente', role: 'vendeur', uid: 'u2', kind: 'add', coll: 'invoices', text: `a créé la facture ${i.number} (Livre Moi · 450 $)` }));
    db.audit.push({ ts: Date.now(), date: t, t: '11:00', by: 'Chef', role: 'admin', uid: 'u1', kind: 'add', coll: 'invoices', text: `a créé la facture ${I[4].number} (Livre Moi · 450 $)` }, { ts: Date.now(), date: t, t: '11:00', by: 'Chef', role: 'admin', uid: 'u1', kind: 'del', coll: 'clients', text: 'a supprimé le client X' });
    App.save();
  });
  await p.evaluate(() => App.go('aiteam')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('team: seller of the month', /Vendeur du mois/.test(t) && /Vic Vente : 1\D?750/.test(t) && /4 facture/.test(t), t.slice(0, 600));
  ok('team: discounts and deletions', /Remises accordées\s*50/.test(t) && /Suppressions\s*1/.test(t), t.slice(0, 1200));
  // questions
  const ask = q => p.evaluate(q => { const a = App.aiAnswer(q); return typeof a === 'string' ? a : a.t; }, q);
  ok('question: budget du mois', /Dépassé : Loyer/.test(await ask('Budget du mois')), await ask('Budget du mois'));
  ok('question: et si j\'augmente mes prix de 10 %', /augmentez tous vos prix de 10 %/.test(await ask('Et si j\'augmente mes prix de 10 % ?')), await ask('Et si j\'augmente mes prix de 10 % ?'));
  ok('question: messages à envoyer', /message\(s\) WhatsApp prêts/.test(await ask('Messages à envoyer')), await ask('Messages à envoyer'));
  ok('question: écarts d\'inventaire', /Câble 30 m : −5 \(2 fois\)/.test(await ask('Écarts d\'inventaire')), await ask('Écarts d\'inventaire'));
  ok('question: meilleur jour de vente', /Meilleur jour : le/.test(await ask('Meilleur jour de vente')), await ask('Meilleur jour de vente'));
  ok('question: vendeur du mois', /Vendeur du mois : Vic Vente/.test(await ask('Vendeur du mois')), await ask('Vendeur du mois'));
  ok('question: caisse still answered', /caisse/i.test(await ask('Combien j\'ai en caisse ?')));
  ok('question: abonnement de X not caught by trends', !/Meilleur jour/.test(await ask('Quel jour expire l\'abonnement de Sami ?')));
  // placement
  const tabs = async g => { await p.evaluate(() => App.go('ai')); await p.waitForTimeout(150); await p.click(`#view [data-act=ai_group][data-g=${g}]`); await p.waitForTimeout(200); return p.$$eval('#view [data-act=ai_tab]', l => l.map(x => x.dataset.v)); };
  let T = await tabs('money'); ok('Argent: budget, simulation, team tabs', ['aibudget', 'aisim', 'aiteam'].every(v => T.includes(v)) && T.length === 12, T.join());
  T = await tabs('people'); ok('Clients: messages tab second', T[1] === 'aimsg', T.join());
  T = await tabs('aistock'); ok('Stock: écarts tab', T.includes('aidrift'), T.join());
  T = await tabs('airep'); ok('Rapport: tendances tab', T.includes('aitrend'), T.join());
  // roles
  await p.evaluate(() => { App.db.settings.users.push({ id: 'u3', name: 'Awa', role: 'comptable', active: true, salt: 's', hash: 'h' }); App.user = App.db.settings.users[2]; App.applyRole(); });
  ok('comptable: no team, sees budget', await p.evaluate(() => !App.canView('aiteam') && App.canView('aibudget') && App.canView('aimsg')));
  await p.evaluate(() => { App.user = App.db.settings.users[1]; App.applyRole(); });
  ok('vendeur: messages only', await p.evaluate(() => App.canView('aimsg') && !App.canView('aibudget') && !App.canView('aisim') && !App.canView('aiteam') && !App.canView('aidrift')));
  await p.evaluate(() => App.go('aimsg')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('vendeur: no unpaid amounts in messages', !/Impayés/.test(t) && /Livraisons/.test(t), t.slice(0, 500));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); console.log(f ? `${f} FAILED` : 'ALL OK'); process.exit(f ? 1 : 0);
})();
