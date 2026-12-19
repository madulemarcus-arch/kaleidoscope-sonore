// CISPOL AI: caisse et trésorerie, devis à relancer, contrôle et anomalies, matériel des abonnés, sécurité, clôture du mois
const BASE = process.env.BASE_URL || 'http://localhost:8774';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + String(x).replace(/\n/g, ' ⏎ ').slice(0, 400) : '')); if (!c) f++ };
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const ctx = await b.newContext({ ...devices['Pixel 5'] }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {});
  for (const v of ['aicash', 'aiquotes', 'aicheck', 'aigear', 'aiclose']) { await p.evaluate(v => App.go(v), v); await p.waitForTimeout(150); ok(`${v} opens with no data`, (await p.textContent('#view')).length > 20); }
  await p.evaluate(() => {
    const t = App.today(), d = n => App.addDays(t, -n), db = App.db;
    db.clients.push({ id: 'g1', type: 'gere', name: 'Gaby Complet', acc: 'ACC-1', serial: 'SN-001', kit: 'Starlink Mini', phone: '0811000001', start: d(10), period: 30 },
      { id: 'g2', type: 'gere', name: 'Gina Sans', phone: '0811000002', start: d(5), period: 30 },
      { id: 'g3', type: 'gere', name: 'Gus Double', acc: 'ACC-3', serial: 'sn-001', kit: 'Starlink Standard', start: d(5), period: 30 },
      { id: 'q1', type: 'mat', name: 'Quentin Devis', phone: '0899111222' });
    db.products.push({ id: 'p1', name: 'Kit Mini', cat: 'Kits Starlink', qty: 5, min: 1, cost: 300, price: 450 });
    const i1 = App.createInvoice({ type: 'materiel', clientId: 'q1', currency: 'USD', payMode: 'Cash', lines: [{ pid: 'p1', desc: 'Kit Mini', qty: 1, price: 250, cost: 300 }] }, 100);
    const i2 = App.createInvoice({ type: 'materiel', clientId: 'g1', currency: 'USD', payMode: 'Cash', lines: [{ desc: 'Routeur', qty: 1, price: 100, cost: 0 }] }, 0); i2.agreed = 70;
    db.deliveries.push({ id: 'd1', clientId: 'q1', invoiceId: i1.id, date: d(1), status: 'done', doneAt: d(1), collect: true });
    db.caisse = [{ id: 'c1', ts: 1, date: d(6), usd: 500, cdf: 0, by: 'Admin' }, { id: 'c2', ts: 2, date: d(4), usd: 480, cdf: 0, by: 'Awa', expected: { USD: 500, CDF: 0 }, diff: { USD: -20 } }];
    db.quotes = [{ id: 'qa', no: 'DEV-2026-0001', date: d(8), until: d(1), status: 'open', clientId: 'q1', currency: 'USD', lines: [{ desc: 'Kit complet', qty: 1, price: 900 }] }, { id: 'qb', no: 'DEV-2026-0002', date: t, status: 'open', name: 'Passant', currency: 'USD', lines: [{ desc: 'Câble', qty: 1, price: 30 }] }];
    db.proformas = [{ id: 'pa', number: 'PRO-2026-0001', date: d(5), status: 'open', clientId: 'g2', currency: 'USD', lines: [{ desc: 'Abonnement', qty: 1, price: 70 }] }];
    db.audit = (db.audit || []).concat([{ ts: 3, date: d(2), t: '23:40', by: 'Awa', role: 'vendeur', kind: 'del', coll: 'payments', text: 'a supprimé un paiement de 50 $' }, { ts: 4, date: d(1), t: '10:00', by: 'Awa', kind: 'sec', coll: 'security', text: 'Mauvais code PIN', fail: true }]);
    App.save();
  });
  let t;
  await p.evaluate(() => App.go('aicash')); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('caisse: estimated cash from last count + cash moves', /Caisse estimée maintenant/.test(t) && /580/.test(t), t.slice(0, 500));
  ok('caisse: gap listed as missing', /Écarts de caisse \(30 jours\) · 1/.test(t) && /manque/.test(t) && /Awa/.test(t));
  ok('caisse: by payment mode, to pay, to receive', /par mode de paiement/.test(t) && /Cash/.test(t) && /Dû à Starlink/.test(t) && /Impayés à encaisser/.test(t));
  ok('caisse: count button present', !!(await p.$('#view [data-act=caisse_set]')));
  await p.evaluate(() => App.go('aiquotes')); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('devis: 3 open, 2 to follow up, oldest first', /Devisetproformaouverts3/.test(t.replace(/\s/g, '')) && /À relancer \(3 jours et plus\)\s*2/.test(t) && t.indexOf('DEV-2026-0001') < t.indexOf('PRO-2026-0001'), t.slice(0, 400));
  ok('devis: expired quote flagged, WhatsApp pre-written', /Expiré/.test(t) && !!(await p.$('#view a[href*="wa.me"][href*="DEV-2026-0001"]')) && !!(await p.$('#view [data-act=quote_open][data-id=qa]')));
  await p.evaluate(() => App.go('aicheck')); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('contrôle: below cost, big discount, delivered unpaid', /sous le prix de revient \(90 jours\) · 1/.test(t) && /Grosses remises.*· 1/.test(t) && /−30 %/.test(t) && /Livrées mais pas encaissées · 1/.test(t), t.slice(0, 600));
  ok('contrôle: deletions, night activity, failed codes', /Suppressions \(30 jours\) · 1/.test(t) && /Activité de nuit.*· 1/.test(t) && /Fausses connexions.*· 1/.test(t) && /Awa/.test(t));
  await p.evaluate(() => App.go('aigear')); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('matériel: kits counted, missing account and serial', /Starlink Mini/.test(t) && /Sans compte Starlink · 1/.test(t) && /Sans n° de série · 1/.test(t) && /Gina Sans/.test(t), t.slice(0, 500));
  ok('matériel: same serial on two clients', /Même n° de série sur plusieurs clients · 1/.test(t) && /Gaby Complet/.test(t) && /Gus Double/.test(t));
  await p.evaluate(() => App.go('aiclose')); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('clôture: checklist with progress', /points en ordre/.test(t) && /Chaque journée clôturée/.test(t) && /Caisse comptée/.test(t) && /Starlink reversé/.test(t) && /Factures du mois encaissées/.test(t) && /Dépenses saisies/.test(t) && /Inventaire du stock/.test(t) && /%/.test(t));
  ok('clôture: unpaid and no expenses are flagged', /facture\(s\) du mois pas encore payées/.test(t) && /Aucune dépense saisie/.test(t));
  await p.click('#view [data-v=aiclose][data-p*="1"]'); await p.waitForTimeout(200);
  ok('clôture: last month tab', await p.evaluate(() => App.state.params && App.state.params.m === 1) && /points en ordre/.test(await p.textContent('#view')));
  await p.evaluate(() => App.go('aimorning')); await p.waitForTimeout(200); t = await p.textContent('#view');
  ok('briefing: security items (backup, PIN, wrong codes)', /Faire une sauvegarde/.test(t) && /Mettre un code PIN/.test(t) && /Mauvais codes tapés/.test(t), t.slice(0, 600));
  await p.evaluate(() => { App.db.settings.lastBackup = App.today(); App.save(); }); await p.evaluate(() => App.go('aimorning')); await p.waitForTimeout(200);
  ok('briefing: no backup item once a backup is done', !/Faire une sauvegarde/.test(await p.textContent('#view')));
  // placement in the 6 assistants
  await p.evaluate(() => App.go('ai')); await p.waitForTimeout(200);
  ok('hub still has 6 assistants', (await p.$$('#view [data-act=ai_group]')).length === 6);
  const tabs = async g => { await p.evaluate(() => App.go('ai')); await p.waitForTimeout(150); await p.click(`#view [data-act=ai_group][data-g=${g}]`); await p.waitForTimeout(200); return p.$$eval('#view [data-act=ai_tab]', l => l.map(x => x.dataset.v)); };
  let T = await tabs('money'); ok('Argent: Caisse and Contrôle tabs', T.includes('aicash') && T.includes('aicheck'), T.join());
  T = await tabs('people'); ok('Clients: Devis à relancer tab', T.includes('aiquotes'), T.join());
  T = await tabs('subs'); ok('Abonnés: Matériel tab', T.includes('aigear'), T.join());
  T = await tabs('airep'); ok('Rapport du mois: Clôture tab', T.includes('aiclose') && T.includes('airep'), T.join());
  // questions
  const A = q => p.evaluate(q => { const a = App.aiAnswer(q); return typeof a === 'object' ? a.t + ' ¦ ' + (a.links || []).map(x => x[0] + ':' + x[2]).join(' ¦ ') : a; }, q);
  let a = await A("Combien j'ai en caisse ?"); ok('question: caisse', /Caisse estimée/.test(a) && /aicash:/.test(a), a);
  a = await A('devis à relancer'); ok('question: devis à relancer', /3 devis \/ pro forma en attente/.test(a) && /Quentin Devis/.test(a), a);
  a = await A('y a-t-il des anomalies ?'); ok('question: anomalies', /point\(s\) à vérifier/.test(a) && /sous le coût/.test(a), a);
  a = await A('matériel des abonnés'); ok('question: matériel', /1 sans compte Starlink/.test(a) && /en double/.test(a), a);
  a = await A('sauvegarde'); ok('question: sécurité', /PIN/.test(a) || /en ordre/.test(a), a);
  a = await A('clôture du mois'); ok('question: clôture', /points en ordre/.test(a) && /aiclose:/.test(a), a);
  // roles: seller sees quotes and gear, not caisse or contrôle; accountant has caisse but not contrôle
  const r = await p.evaluate(() => { const R = App.ROLES; return { v: ['aiquotes', 'aigear', 'aicash', 'aicheck'].map(x => R.vendeur.views.includes(x)), c: ['aicash', 'aicheck', 'aiclose'].map(x => R.comptable.views.includes(x)) }; });
  ok('roles: seller = devis + matériel only; accountant = caisse + clôture, no contrôle', r.v.join() === 'true,true,false,false' && r.c.join() === 'true,false,true', JSON.stringify(r));
  await p.evaluate(() => App.go('aicheck')); await p.waitForTimeout(200); await p.screenshot({ path: 'cispol-ai-gestion.png' });
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0) })();
