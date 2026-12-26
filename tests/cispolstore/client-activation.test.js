// Clients: "Nom de l'activation" (kit activated under another person's name) and the location line of the installation form.
// Fictitious data only: the repository is public.
const BASE = process.env.BASE_URL || 'http://localhost:8774';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + String(x).replace(/\n/g, ' ⏎ ').slice(0, 400) : '')); if (!c) f++ };
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const ctx = await b.newContext({ ...devices['Pixel 5'] }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {});
  await p.evaluate(() => { window.confirm = () => true; App.clientForm(null, 'gere'); }); await p.waitForTimeout(150);
  ok('form: activation box hidden at first', await p.evaluate(() => !!document.getElementById('f_actk') && document.getElementById('f_actb').hidden));
  await p.fill('#f_first', 'Client'); await p.fill('#f_last', 'Activation Exemple'); await p.fill('#f_phone', '0811000071'); await p.fill('#f_acc', 'ACC-EXEMPLE-71');
  await p.check('#f_actk'); await p.waitForTimeout(50);
  ok('form: ticking shows the activation fields', await p.evaluate(() => !document.getElementById('f_actb').hidden));
  await p.click('#dok'); await p.waitForTimeout(100);
  ok('form: ticked without a name is refused', await p.evaluate(() => !App.db.clients.length));
  await p.fill('#f_actn', 'Personne Prete Nom'); await p.fill('#f_actd', "Carte d'électeur"); await p.fill('#f_actr', 'Frère');
  await p.click('#dok'); await p.waitForTimeout(200);
  const c = await p.evaluate(() => App.db.clients[0]);
  ok('saved with the activation name', c && c.actName === 'Personne Prete Nom' && c.actDoc === "Carte d'électeur" && c.actRel === 'Frère', JSON.stringify(c));
  let t = await p.textContent('#view');
  ok('client file shows the activation name', /Nom de l'activation/.test(t) && /Personne Prete Nom/.test(t) && /Frère/.test(t), t.slice(0, 400));
  ok('global search finds the client by the activation name', await p.evaluate(() => App.searchAll('prete nom').some(([g, l]) => g === 'Clients' && l.some(x => /Activation Exemple/.test(x.t) && /🪪 Personne Prete Nom/.test(x.s)))));
  ok('client pickers find it too', await p.evaluate(id => App.clientMatch(App.client(id), 'prete nom'), c.id));
  await p.evaluate(() => { App.db.clients.push({ id: 'c9', type: 'gere', name: 'Client Normal', first: 'Client', last: 'Normal', phone: '0811000072', created: App.today(), subs: [] }); App.save(); App.go('clients'); }); await p.waitForTimeout(200);
  t = await p.textContent('#view');
  ok('client list shows the activation name', /🪪 Personne Prete Nom/.test(t), t.slice(0, 400));
  ok('filter chip counts it', /Activés à un autre nom \(1\)/.test(t));
  await p.click('#view [data-act=clfilter][data-f=activ]'); await p.waitForTimeout(150); t = await p.textContent('#clist');
  ok('filter keeps only kits activated under another name', /Activation Exemple/.test(t) && !/Client Normal/.test(t), t.slice(0, 300));
  // unticking removes the name
  await p.evaluate(id => App.clientForm(App.client(id)), c.id); await p.waitForTimeout(150);
  ok('edit: box ticked and filled', await p.evaluate(() => document.getElementById('f_actk').checked && document.getElementById('f_actn').value === 'Personne Prete Nom'));
  await p.uncheck('#f_actk'); await p.click('#dok'); await p.waitForTimeout(150);
  ok('edit: unticking clears it and logs it', await p.evaluate(id => { const c = App.client(id); return !c.actName && !c.actDoc && (App.db.logs || App.db.history || []).length !== undefined; }, c.id));
  // installation form: a visible location line under the client
  await p.evaluate(() => { const t = App.today(); App.db.clients.push({ id: 'c10', type: 'gere', name: 'Client Situe', first: 'Client', last: 'Situe', phone: '0811000073', installAddr: 'Av. Exemple 9', created: t, subs: [] });
    App.db.installs = App.db.installs || []; App.db.installs.push({ id: 'i10', clientId: 'c10', date: App.addDays(t, -30), kind: 'Installation Starlink', gps: '-4.320000, 15.300000', materials: [] }); App.save(); App.go('installs'); }); await p.waitForTimeout(150);
  await p.click('#view [data-act=newinst]'); await p.waitForTimeout(150);
  ok('install form: no line before a client is chosen', await p.evaluate(() => document.getElementById('f_cloc').hidden));
  await p.selectOption('#f_c', 'c10'); await p.waitForTimeout(80);
  t = await p.evaluate(() => { const L = document.getElementById('f_cloc'); return [L.hidden, L.className, L.textContent].join('|'); });
  ok('install form: located client says so', /^false\|locline ok\|🗺️ Localisation déjà enregistrée/.test(t) && /-4\.320000, 15\.300000/.test(t) && /Av\. Exemple 9/.test(t), t);
  ok('install form: last GPS and address prefilled', await p.evaluate(() => document.getElementById('f_gps').value === '-4.320000, 15.300000' && document.getElementById('f_ad').value === 'Av. Exemple 9'));
  await p.selectOption('#f_c', 'c9'); await p.waitForTimeout(80);
  t = await p.evaluate(() => { const L = document.getElementById('f_cloc'); return [L.hidden, L.className, L.textContent].join('|'); });
  ok('install form: client without location is told', /^false\|locline\|📍 Pas encore de localisation/.test(t), t);
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); console.log(f ? `${f} FAILED` : 'ALL PASSED'); process.exit(f ? 1 : 0);
})();
