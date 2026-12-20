// CISPOL AI: une barre de questions dans chacun des 7 assistants, qui répond d'abord dans son domaine
const BASE = process.env.BASE_URL || 'http://localhost:8774';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + String(x).replace(/\n/g, ' ⏎ ').slice(0, 400) : '')); if (!c) f++ };
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const ctx = await b.newContext({ ...devices['Pixel 5'] }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {});
  await p.evaluate(() => {
    const t = App.today(), d = n => App.addDays(t, -n), db = App.db;
    db.clients.push({ id: 'c1', type: 'mat', name: 'Marie Kabila', phone: '0811000001' }, { id: 'c2', type: 'mat', name: 'Paul Grand', phone: '0811000002' });
    db.products.push({ id: 'p1', name: 'Kit Mini', cat: 'Kits Starlink', qty: 1, min: 2, cost: 300, price: 450 }, { id: 'p2', name: 'Vieux câble', cat: 'Accessoires', qty: 9, min: 0, cost: 5, price: 10 });
    App.createInvoice({ type: 'materiel', clientId: 'c1', date: d(5), currency: 'USD', payMode: 'Cash', lines: [{ pid: 'p1', desc: 'Kit Mini', qty: 2, price: 450, cost: 300 }] }, 900);
    App.createInvoice({ type: 'materiel', clientId: 'c2', date: d(40), currency: 'USD', payMode: 'Cash', lines: [{ desc: 'Routeur', qty: 1, price: 120, cost: 60 }] }, 20);
    App.save();
  });
  const groups = { aimorning: 4, money: 9, people: 7, subs: 4, aistock: 7, airep: 5, ads: 4 };
  for (const [g, n] of Object.entries(groups)) {
    await p.evaluate(() => App.go('ai')); await p.waitForTimeout(150); await p.click(`#view [data-act=ai_group][data-g=${g}]`); await p.waitForTimeout(200);
    const box = await p.$('#view #ai_gform'), chips = await p.$$('#view [data-act=ai_gsend][data-q]');
    ok(`${g}: question bar with ${n} domain suggestions`, !!box && chips.length === n && (await p.getAttribute('#view #ai_gform', 'data-g')) === g, chips.length);
    const v0 = await p.evaluate(() => App.state.view); await chips[0].click(); await p.waitForTimeout(250);
    const t = await p.textContent('#view #ai_gchat');
    ok(`${g}: a suggestion answers in place`, (await p.evaluate(() => App.state.view)) === v0 && t.length > 20 && !/Je n'ai pas compris/.test(t), t.slice(0, 200));
  }
  // typed question inside Argent, then a vague one, then one from another domain
  await p.evaluate(() => App.go('aifin')); await p.waitForTimeout(150); await p.click('#view [data-act=ai_gclear]'); await p.waitForTimeout(150);
  await p.fill('#ai_gq', 'Combien j\'ai vendu ce mois ?'); await p.press('#ai_gq', 'Enter'); await p.waitForTimeout(250);
  let t = await p.textContent('#view #ai_gchat'); ok('typed question answered (Enter)', (t.match(/Chiffre d'affaires ce mois/g) || []).length === 1 && (await p.evaluate(() => App.state.view)) === 'aifin', t.slice(0, 200));
  await p.fill('#ai_gq', 'quoi de neuf ?'); await p.click('#view [data-act=ai_gsend]:not([data-q])'); await p.waitForTimeout(250);
  t = await p.textContent('#view #ai_gchat'); ok('vague question gives the domain summary, newest first', /^\s*quoi de neuf/.test(t) && /Ce mois : chiffre d'affaires/.test(t) && /Impayés/.test(t), t.slice(0, 300));
  const A = (q, g) => p.evaluate(([q, g]) => { const a = App.aiAskIn(q, g); return typeof a === 'object' ? a.t + ' ¦ ' + (a.links || []).map(x => x[0]).join(',') : a; }, [q, g]);
  let a = await A('combien ?', 'subs'); ok('short question completed by the domain (abonnés)', /abonn/i.test(a) && !/pas compris/.test(a), a);
  a = await A('xyzzy blabla truc machin', 'aistock'); ok('unknown question: says so and shows the domain summary', /pas compris cette question ici/.test(a) && /commander/.test(a), a);
  a = await A('Abonnement de Marie', 'money'); ok('any app question still works from any assistant', /Marie Kabila/.test(a), a);
  a = await A('Meilleurs clients', 'people'); ok('meilleurs clients', /1\. Marie Kabila/.test(a), a);
  a = await A('Stock dormant', 'aistock'); ok('stock dormant', /Vieux câble/.test(a), a);
  a = await A('Que dois-je faire aujourd\'hui ?', 'aimorning'); ok('que dois-je faire', /à faire aujourd'hui/.test(a), a);
  a = await A('Qui risque de partir ?', 'subs'); ok('qui risque de partir', /départ|risquent|renouvellement/.test(a), a);
  a = await A('Résumé du mois', 'airep'); ok('résumé du mois', /chiffre d'affaires/.test(a) && /airep/.test(a), a);
  // history kept per assistant, clear button
  await p.evaluate(() => App.go('aiexp')); await p.waitForTimeout(150);
  ok('history shared by the tabs of one assistant', /quoi de neuf/.test(await p.textContent('#view #ai_gchat')));
  await p.evaluate(() => App.go('aistock')); await p.waitForTimeout(150);
  ok('each assistant has its own history', !/quoi de neuf/.test(await p.textContent('#view #ai_gchat')));
  await p.evaluate(() => App.go('aifin')); await p.waitForTimeout(150); await p.click('#view [data-act=ai_gclear]'); await p.waitForTimeout(150);
  ok('clear empties the history', (await p.textContent('#view #ai_gchat')).trim() === '');
  ok('bar placed under the hero', await p.evaluate(() => { const h = document.querySelector('#view .hero'), f = document.getElementById('ai_gform'); return !!(h && f && (h.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING)); }));
  // profile without the questions assistant: no bar
  ok('no bar without the aiask right', await p.evaluate(() => { const c = App.canView; App.canView = v => v !== 'aiask' && c(v); const h = App.views.aifin().html; App.canView = c; return !/ai_gform/.test(h); }));
  await p.evaluate(() => App.go('aistock')); await p.waitForTimeout(150); await p.click('#view [data-act=ai_gsend][data-q]'); await p.waitForTimeout(250); await p.screenshot({ path: 'cispol-ai-domaine.png' });
  ok('no page errors', errs.length === 0, errs.join('|')); await b.close(); process.exit(f ? 1 : 0) })();
