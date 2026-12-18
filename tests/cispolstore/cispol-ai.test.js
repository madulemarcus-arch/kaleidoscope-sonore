const BASE = process.env.BASE_URL || 'http://localhost:8774';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++ };
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const ctx = await b.newContext({ ...devices['Pixel 5'] }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {});
  // empty data: every screen opens without error
  for (const v of ['ai', 'aifin', 'aicom', 'aiexp', 'aiprofit', 'airep']) { await p.evaluate(v => App.go(v), v); await p.waitForTimeout(150); ok(`${v} opens with no data`, (await p.textContent('#view')).length > 20); }
  await p.evaluate(() => {
    const t = App.today(), old = App.addDays(t, -120);
    App.db.clients.push({ id: 'a1', type: 'gere', name: 'Alpha SARL', code: 'CL-A1', phone: '0811' }, { id: 'a2', type: 'gere', name: 'Beta Kin', code: 'CL-A2' });
    App.createInvoice({ type: 'materiel', clientId: 'a1', currency: 'USD', payMode: 'Cash', lines: [{ desc: 'Kit Starlink', qty: 2, price: 600, cost: 450 }, { desc: 'Câble', qty: 1, price: 20, cost: 30 }] }, 1220);
    const i2 = App.createInvoice({ type: 'materiel', clientId: 'a2', currency: 'USD', payMode: 'Cash', lines: [{ desc: 'Routeur', qty: 1, price: 100, cost: 0 }] }, 0); i2.date = old;
    App.db.expenses.push({ id: 'e1', date: t, label: 'Loyer', cat: 'Loyer', amount: 300, currency: 'USD' }, { id: 'e2', date: t, label: 'Carburant', cat: 'Transport', amount: 50, currency: 'USD' }); App.save(); });
  await p.evaluate(() => App.go('more')); await p.waitForTimeout(200);
  ok('Plus menu shows CISPOL AI', /CISPOL AI/.test(await p.textContent('#view')) && !!(await p.$('[data-v=ai]')));
  await p.click('[data-v=ai]'); await p.waitForTimeout(200);
  ok('hub lists the 5 assistants', (await p.$$('#view [data-act=go][data-v^=ai]')).length === 5);
  await p.evaluate(() => App.go('aifin')); await p.waitForTimeout(150); let t = await p.textContent('#view');
  ok('financier: CA, impayé of Beta, old invoice tip', /1[\s ]?220/.test(t) && /Beta Kin/.test(t) && /plus de 30 jours/.test(t), t.slice(0, 200));
  await p.evaluate(() => App.go('aicom')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('commercial: best client Alpha, Beta sleeping', /Alpha SARL/.test(t) && /n'achètent plus/.test(t) && /Beta Kin/.test(t));
  await p.evaluate(() => App.go('aiexp')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('dépenses: total 350, Loyer dominant', /350/.test(t) && /Loyer/.test(t) && /Transport/.test(t));
  await p.evaluate(() => App.go('aiprofit')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('bénéfices: loss on Câble, best product Kit', /Vendu à perte/.test(t) && /Câble/.test(t) && /meilleur produit est « Kit Starlink »/.test(t), t.slice(-300));
  const rep = await p.evaluate(() => App.aiReport());
  ok('rapport: text with CA, net, unpaid', /Chiffre d'affaires : 1[\s ]?220/.test(rep) && /Bénéfice net/.test(rep) && /Reste à encaisser : 100/.test(rep), rep);
  // seller profile sees the hub but only the commercial assistant
  ok('roles: seller sees ai + aicom only', await p.evaluate(() => { const v = App.ROLES.vendeur.views; return v.includes('ai') && v.includes('aicom') && !v.includes('aifin'); }));
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0) })();
