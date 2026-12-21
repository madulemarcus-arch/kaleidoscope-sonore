// CISPOL AI: registre des installations (clients CISPOLstore et clients d'autres entreprises), repères, anciennes installations, import, guide des assistants.
// Fictitious data only: the repository is public.
const BASE = process.env.BASE_URL || 'http://localhost:8774';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + String(x).replace(/\n/g, ' ⏎ ').slice(0, 400) : '')); if (!c) f++ };
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const ctx = await b.newContext({ ...devices['Pixel 5'] }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {});
  await p.evaluate(() => { window.confirm = () => true; window.__dl = []; App.download = (n, t) => window.__dl.push([n, t]); });
  for (const v of ['aiinst', 'aiinstzone', 'aiinstold', 'aiguide']) { await p.evaluate(v => App.go(v), v); await p.waitForTimeout(120); ok(`${v} opens with no data`, (await p.textContent('#view')).length > 20); }
  let t;
  const T = await p.evaluate(() => App.today()), plus = n => p.evaluate(n => App.addDays(App.today(), n), n);
  await p.evaluate(() => {
    const t = App.today(), d = n => App.addDays(t, -n), db = App.db;
    db.technicians.push({ id: 't1', name: 'Tech Exemple', active: true, ctype: 'fixed', cval: 10 });
    db.clients.push({ id: 'c1', type: 'gere', name: 'Client Maison', phone: '0811000041', quarter: 'Limete', city: 'Kinshasa', installAddr: 'Av. Exemple 1', created: d(300), start: d(250) },
      { id: 'c2', type: 'gere', name: 'Client Oublie', phone: '0811000042', created: d(400), start: d(380) },
      { id: 'c3', type: 'install', name: 'Client Facture', phone: '0811000043', created: d(200) });
    db.products.push({ id: 'p1', name: 'Câble 30 m', cat: 'Accessoires', qty: 10, min: 1, cost: 20, price: 30 });
    App.createInvoice({ type: 'installation', clientId: 'c3', date: d(150), currency: 'USD', payMode: 'Cash', lines: [{ desc: 'Installation Starlink', qty: 1, price: 60, cost: 0 }] }, 60);
    App.save();
  });
  // new installation for a client sent by another company
  await p.evaluate(() => App.go('aiinst')); await p.waitForTimeout(150);
  await p.click('#view [data-act=newinst]'); await p.waitForTimeout(150);
  ok('form: external client fields hidden at first', await p.evaluate(() => document.getElementById('f_extb').hidden));
  await p.selectOption('#f_c', '__ext'); await p.waitForTimeout(50);
  ok('form: external client fields shown', await p.evaluate(() => !document.getElementById('f_extb').hidden));
  await p.click('#dok'); await p.waitForTimeout(100);
  ok('form: external client without a name refused', await p.evaluate(() => document.querySelector('dialog').open && !App.db.installs.length));
  await p.fill('#f_en', 'Client UAC Exemple'); await p.fill('#f_ep', '0811000050'); await p.fill('#f_src', 'UAC'); await p.fill('#f_qt', 'Gombe'); await p.fill('#f_ci', 'Kinshasa'); await p.fill('#f_t', 'Tech Exemple'); await p.fill('#f_p', '40');
  await p.fill('#f_gps', 'ici'); await p.click('#dok'); await p.waitForTimeout(100);
  ok('form: invalid GPS refused', await p.evaluate(() => !App.db.installs.length));
  await p.fill('#f_gps', '-4.3100, 15.3100');
  await p.selectOption('#f_mp', 'p1'); await p.fill('#f_mq', '2'); await p.click('#f_madd');
  await p.click('#dok'); await p.waitForTimeout(150);
  let I = await p.evaluate(() => App.db.installs.slice());
  ok('external installation saved', I.length === 1 && I[0].clientId === '' && I[0].extName === 'Client UAC Exemple' && I[0].src === 'UAC' && I[0].gps === '-4.310000, 15.310000' && !I[0].planned && I[0].techId === 't1', JSON.stringify(I[0]));
  ok('materials left the stock', await p.evaluate(() => App.prod('p1').qty === 8));
  // planned installation: in the future, then today
  const d2 = await plus(2);
  await p.click('#view [data-act=newinst]'); await p.waitForTimeout(150);
  await p.selectOption('#f_c', 'c1'); await p.waitForTimeout(50);
  ok('form: client address prefilled', await p.evaluate(() => document.getElementById('f_ad').value === 'Av. Exemple 1' && document.getElementById('f_qt').value === 'Limete'));
  await p.fill('#f_d', d2); await p.click('#dok'); await p.waitForTimeout(100);
  ok('form: done installation in the future refused', await p.evaluate(() => App.db.installs.length === 1));
  await p.selectOption('#f_st', 'plan'); await p.fill('#f_h', '09:30'); await p.click('#dok'); await p.waitForTimeout(150);
  ok('planned installation saved', await p.evaluate(d2 => { const x = App.db.installs[1]; return x && x.planned && x.date === d2 && x.time === '09:30' && x.clientId === 'c1'; }, d2));
  await p.evaluate(t => { App.db.installs.push({ id: 'pt', clientId: '', extName: 'Rendez-vous Du Jour', extPhone: '', src: 'UAC', planned: true, date: t, time: '15:00', kind: 'Installation Starlink', tech: 'Tech Exemple', techId: 't1', price: 50, materials: [], invoiceId: '', obs: '' }); App.save(); }, T);
  await p.evaluate(() => App.go('aiinst')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('registry: counts in the header', /2 installation\(s\) enregistrée|1 installation\(s\) enregistrée/.test(t) && /2 prévue\(s\)/.test(t), t.slice(0, 300));
  ok('registry: upcoming card and UAC badge', /À venir · 2/.test(t) && /Client UAC Exemple\s*🗺️\s*UAC/.test(t), t.slice(0, 900));
  ok('registry: by company of origin', /Par entreprise d'origine/.test(t) && /UAC/.test(t));
  ok('planned jobs are not commissions', await p.evaluate(() => { const K = App.aiTech(); return K.L.find(x => x.x.id === 't1').n === 1 && Math.abs(K.due - 10) < 0.01; }));
  ok('morning: installation planned today', await p.evaluate(() => App.aiMorning().items.some(x => /Installations prévues aujourd'hui/.test(x.t) && /Rendez-vous Du Jour à 15:00/.test(x.d))));
  // search and filters
  await p.fill('#ii_q', 'gombe'); await p.click('#view [data-act=ii_find]'); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('search by district', /Client UAC Exemple/.test(t) && !/Client Maison/.test(t), t.slice(0, 700));
  await p.fill('#ii_q', ''); await p.click('#view [data-act=ii_f][data-f=plan]'); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('filter: planned only', /Client Maison/.test(t) && /Rendez-vous Du Jour/.test(t) && !/Client UAC Exemple/.test(t));
  // detail and marking a planned installation done
  await p.evaluate(() => App.go('aiinst')); await p.waitForTimeout(100);
  await p.evaluate(() => App.instDetail('pt')); await p.waitForTimeout(120); t = await p.textContent('dialog');
  ok('detail: origin, planned status and actions', /Entreprise d'origine\s*UAC/.test(t) && /Prévue/.test(t) && /Marquer faite/.test(t) && /Itinéraire|WhatsApp|Modifier/.test(t), t.slice(0, 500));
  await p.click('dialog [data-act=instdone]'); await p.waitForTimeout(150);
  ok('mark done: form opens as done', await p.evaluate(() => document.getElementById('f_st').value === 'done' && document.getElementById('f_c').value === '__ext' && document.getElementById('f_en').value === 'Rendez-vous Du Jour'));
  await p.click('#dok'); await p.waitForTimeout(150);
  ok('mark done: saved as done, same record', await p.evaluate(() => { const x = App.db.installs.find(i => i.id === 'pt'); return x && !x.planned && App.db.installs.length === 3; }));
  ok('done job now counts for the technician', await p.evaluate(() => App.aiTech().L.find(x => x.x.id === 't1').n === 2));
  // zones and export
  await p.evaluate(() => App.go('aiinstzone')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('zones: town and district', /Kinshasa · 1/.test(t) && /Gombe/.test(t) && /Ville non précisée/.test(t), t.slice(0, 700));
  ok('zones: GPS list with map link', /Positions GPS · 1/.test(t) && await p.evaluate(() => [...document.querySelectorAll('#view a')].some(a => /google\.com\/maps.*-4\.31/.test(decodeURIComponent(a.href)))));
  await p.click('#view [data-act=ii_csv]'); await p.waitForTimeout(100);
  const dl = await p.evaluate(() => window.__dl.pop());
  ok('export: CSV of the register', dl && /^installations-/.test(dl[0]) && /Entreprise d'origine/.test(dl[1]) && /Client UAC Exemple";"0811000050";"UAC"/.test(dl[1]) && /Prévue/.test(dl[1]), dl && dl[1].slice(0, 400));
  // old installations
  await p.evaluate(() => App.go('aiinstold')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('old: invoice with installation and no record', /Factures d'installation sans fiche · 1/.test(t) && /Client Facture/.test(t), t.slice(0, 700));
  ok('old: managed client never recorded', /Clients installés sans fiche d'installation · 1/.test(t) && /Client Oublie/.test(t) && !/Client Maison/.test(t.split('Clients installés')[1] || ''), t.slice(0, 900));
  await p.click('#view [data-act=ii_addall]'); await p.waitForTimeout(150);
  ok('old: all added with approximate dates', await p.evaluate(() => { const a = App.db.installs.find(x => x.clientId === 'c3'), b = App.db.installs.find(x => x.clientId === 'c2'); return a && b && a.guess && b.guess && a.invoiceId && a.price === 60 && b.date === App.db.clients.find(c => c.id === 'c2').start; }));
  t = await p.textContent('#view');
  ok('old: nothing left to add', /déjà dans le registre/.test(t));
  // import of an old file
  const csv = '\uFEFF"Date";"Client";"Téléphone";"Entreprise d\'origine";"Quartier";"Ville";"Technicien";"N° de série";"Prix ($)";"Statut"\n'
    + '14/03/2025;"Ancien, Client UAC";0811000060;UAC;Ngaliema;Kinshasa;Tech Exemple;SER1;"45";Faite\n'
    + '15/03/2025;Client Maison;+243 811 000 041;;Limete;Kinshasa;;;;\n'
    + '14/03/2025;"Ancien, Client UAC";0811000060;UAC;Ngaliema;Kinshasa;;;;\n'
    + '2025-03-20;Exemple Client;;;;;;;;\n'
    + ';Sans Date;;;;;;;;\n'
    + '32/13/2025;Mauvaise Date;;;;;;;;\n';
  const R = await p.evaluate(csv => { const r = App.instImport(csv); return r.err ? r : { n: r.add.length, skip: r.skip, a: r.add[0], b: r.add[1] }; }, csv);
  ok('import: rows read, duplicates and bad rows skipped', R.n === 2 && R.skip === 4, JSON.stringify(R).slice(0, 300));
  ok('import: quoted name, date and origin', R.a && R.a.extName === 'Ancien, Client UAC' && R.a.date === '2025-03-14' && R.a.src === 'UAC' && R.a.serial === 'SER1' && R.a.price === 45 && R.a.techId === 't1' && R.a.quarter === 'Ngaliema');
  ok('import: known client found by phone', R.b && R.b.clientId === 'c1' && R.b.extName === '');
  ok('import: wrong columns explained', await p.evaluate(() => /Colonnes/.test(App.instImport('Nom;Truc\nA;B').err)));
  await p.setInputFiles('#ii_file', { name: 'anciennes.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await p.click('#view [data-act=ii_import]'); await p.waitForTimeout(300);
  ok('import: added through the screen', await p.evaluate(() => App.db.installs.filter(x => x.imported).length === 2) && await p.evaluate(() => App.cur && App.cur.view === 'aiinst' || /Registre des installations/.test(document.getElementById('view').textContent)));
  await p.setInputFiles('#view #ii_file', []).catch(() => {});
  ok('import: same file again adds nothing', await p.evaluate(csv => App.instImport(csv).add.length === 0, csv));
  await p.click('#view [data-act=ii_model]').catch(() => {}); await p.evaluate(() => App.go('aiinstold')); await p.waitForTimeout(100); await p.click('#view [data-act=ii_model]'); await p.waitForTimeout(80);
  const md = await p.evaluate(() => window.__dl.pop());
  ok('model: template with the import columns', md && /modele-installations/.test(md[0]) && /"Date";"Heure";"Statut";"Client"/.test(md[1]) && await p.evaluate(t => App.instImport(t).add.length === 0, md[1]));
  // questions
  const A = async q => p.evaluate(q => { const a = App.aiAskIn(q, 'inst'); return typeof a === 'object' ? a.t : a; }, q);
  t = await A('installations UAC'); ok('ask: installations of a company', /3 installation\(s\) trouvée\(s\) pour « uac »/.test(t), t);
  t = await A('Installations prévues'); ok('ask: planned installations', /1 installation\(s\) prévue\(s\)/.test(t) && /Client Maison/.test(t), t);
  t = await A('installations à ngaliema'); ok('ask: by district', /1 installation\(s\) trouvée/.test(t) && /Ngaliema/.test(t), t);
  t = await A('Installations sans GPS'); ok('ask: without GPS', /sans position GPS/.test(t), t);
  t = await A('quoi de neuf'); ok('ask: brief of the group', /installation\(s\) enregistrée\(s\)/.test(t) && /UAC/.test(t), t);
  t = await A('commissions des techniciens'); ok('ask: technician question still goes to technicians', !/trouvée\(s\) pour/.test(t), t.slice(0, 200));
  // delete gives the materials back
  const uid = await p.evaluate(() => App.db.installs.find(x => x.extName === 'Client UAC Exemple').id);
  await p.evaluate(id => App.instDetail(id), uid); await p.waitForTimeout(100); await p.click('dialog [data-act=instdel]'); await p.waitForTimeout(150);
  ok('delete: record removed and stock back', await p.evaluate(id => !App.db.installs.some(x => x.id === id) && App.prod('p1').qty === 10, uid));
  // group, guide and other screens
  await p.evaluate(() => App.go('ai')); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('AI home: installations group and guide link', /Installations/.test(t) && /Guide des assistants/.test(t));
  await p.click('#view [data-act=go][data-v=aiguide]'); await p.waitForTimeout(150); t = await p.textContent('#view');
  ok('guide: every assistant described', await p.evaluate(() => App.aiGroups().every(g => g.tabs.every(([v]) => (App.aiGuide[v] || [])[0]))) && /Registre/.test(t) && /À remplir/.test(t) && /Textes de pub/.test(t), t.slice(0, 300));
  ok('guide: counts all assistants', await p.evaluate(() => { const n = App.aiGroups().reduce((a, g) => a + g.tabs.length, 0); return new RegExp(n + ' assistants dans ' + App.aiGroups().length + ' groupes').test(document.getElementById('view').textContent); }));
  await p.evaluate(() => App.go('installs')); await p.waitForTimeout(120); t = await p.textContent('#view');
  ok('installations screen lists external clients', /Ancien, Client UAC/.test(t) && /Registre des installations/.test(t));
  await p.evaluate(() => App.go('client', { id: 'c1', tab: 'inst' })); await p.waitForTimeout(120); t = await p.textContent('#view');
  ok('client file: planned installation shown', /prévue/.test(t), t.slice(0, 300));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); console.log(f ? `${f} FAILED` : 'ALL PASSED'); process.exit(f ? 1 : 0);
})();
