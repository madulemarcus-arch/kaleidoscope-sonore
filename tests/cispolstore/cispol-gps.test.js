// Installations: the GPS field reads decimal coordinates, Google Maps links, degrees (DMS) and Plus Codes, offline.
// Fictitious data only: the repository is public.
const BASE = process.env.BASE_URL || 'http://localhost:8774';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + String(x).replace(/\n/g, ' ⏎ ').slice(0, 400) : '')); if (!c) f++ };
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const ctx = await b.newContext({ ...devices['Pixel 5'] }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {});
  const G = s => p.evaluate(s => App.parseGps(s), s), near = (r, la, lo, e = 0.0002) => r && !r.err && Math.abs(r.lat - la) < e && Math.abs(r.lng - lo) < e;
  let r;
  r = await G(''); ok('empty = no position', r.v === '' && !r.err);
  r = await G('-4.3250, 15.3222'); ok('decimal with comma', r.v === '-4.325000, 15.322200', JSON.stringify(r));
  r = await G('(-4.3250 15.3222)'); ok('decimal with space and brackets', near(r, -4.325, 15.3222), JSON.stringify(r));
  r = await G('-4,3250; 15,3222'); ok('decimal with French commas', near(r, -4.325, 15.3222), JSON.stringify(r));
  r = await G('4°19\'30.0"S 15°19\'20.0"E'); ok('degrees S/E', near(r, -4.325, 15.322222), JSON.stringify(r));
  r = await G('15°19′20″E, 4°19′30″S'); ok('degrees in the other order with typographic marks', near(r, -4.325, 15.322222), JSON.stringify(r));
  r = await G('4°19\'30"S 15°19\'20"O'); ok('degrees with O for west', near(r, -4.325, -15.322222), JSON.stringify(r));
  r = await G('https://www.google.com/maps/place/Kinshasa/@-4.3,15.3,12z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d-4.325012!4d15.322201'); ok('long Google Maps link: exact place wins over the view', near(r, -4.325012, 15.322201, 1e-6), JSON.stringify(r));
  r = await G('https://maps.google.com/?q=-4.331,15.301'); ok('?q= link', near(r, -4.331, 15.301), JSON.stringify(r));
  r = await G('https://www.google.com/maps/@-4.3402,15.2811,17z'); ok('@lat,lng link', near(r, -4.3402, 15.2811), JSON.stringify(r));
  r = await G('https://maps.app.goo.gl/AbCdEf123'); ok('short link: clear error', r.err && /lien court/.test(r.err), JSON.stringify(r));
  r = await G('9C3W9QCJ+2VX'); ok('full Plus Code', near(r, 51.3701125, -1.217765625, 1e-6), JSON.stringify(r));
  r = await G('M62P+9C4 Kinshasa'); ok('short Plus Code with Kinshasa', r.lat > -4.6 && r.lat < -4.1 && r.lng > 15.1 && r.lng < 15.6, JSON.stringify(r));
  const kin = r;
  r = await G('M62P+9C4, Kinshasa, République démocratique du Congo'); ok('Plus Code copied from Maps with country', r.v === kin.v, JSON.stringify(r));
  r = await G('m62p+9c4 kinshasa'); ok('Plus Code in lower case', r.v === kin.v, JSON.stringify(r));
  r = await G('M62P+9C4'); ok('short Plus Code without a city: Kinshasa by default', r.v === kin.v, JSON.stringify(r));
  r = await G('M62P+9C4 Lubumbashi'); ok('short Plus Code follows the city', r.lat < -11 && r.lat > -12.2 && r.lng > 27 && r.lng < 28, JSON.stringify(r));
  r = await G('https://www.google.com/maps/search/M62P%2B9C4%20Kinshasa'); ok('Plus Code inside a link', r.v === kin.v, JSON.stringify(r));
  r = await G('P+9C'); ok('incomplete Plus Code refused', !!r.err, JSON.stringify(r));
  for (const bad of ['ici', '100, 200', '0, 0', '4°19\'30"S']) { r = await G(bad); ok('refused: ' + bad, !!r.err, JSON.stringify(r)); }
  // in the form: a pasted Plus Code is turned into coordinates and saved
  await p.evaluate(() => { window.confirm = () => true; App.db.clients.push({ id: 'c1', type: 'gere', name: 'Client Exemple', phone: '0811000061', created: App.today() }); App.save(); App.go('aiinst'); }); await p.waitForTimeout(150);
  await p.click('#view [data-act=newinst]'); await p.waitForTimeout(150);
  ok('form: help line', /Plus Code/.test(await p.textContent('dialog')));
  await p.selectOption('#f_c', 'c1'); await p.fill('#f_gps', 'M62P+9C4 Kinshasa'); await p.dispatchEvent('#f_gps', 'change'); await p.waitForTimeout(50);
  ok('form: field shows the coordinates', (await p.inputValue('#f_gps')) === kin.v, await p.inputValue('#f_gps'));
  await p.fill('#f_gps', 'https://maps.app.goo.gl/AbCdEf123'); await p.click('#dok'); await p.waitForTimeout(100);
  ok('form: short link refused', await p.evaluate(() => !(App.db.installs || []).length));
  await p.fill('#f_gps', '4°19\'30.0"S 15°19\'20.0"E'); await p.click('#dok'); await p.waitForTimeout(150);
  ok('form: degrees saved as decimals', await p.evaluate(() => (App.db.installs || [])[0] && App.db.installs[0].gps === '-4.325000, 15.322222'), await p.evaluate(() => JSON.stringify(App.db.installs)));
  // import: GPS column read the same way, unreadable text kept in the notes
  const R = await p.evaluate(() => { const R = App.instImport('Date;Client;Ville;GPS\n2024-03-01;Client A;Kinshasa;M62P+9C4\n2024-03-02;Client B;;https://www.google.com/maps/@-4.31,15.29,15z\n2024-03-03;Client C;;derrière l\'église'); return R; });
  ok('import: Plus Code with the city column', R.add && R.add[0].gps === kin.v, JSON.stringify(R));
  ok('import: link read', R.add && R.add[1].gps === '-4.310000, 15.290000', JSON.stringify(R.add && R.add[1]));
  ok('import: unreadable GPS kept in notes', R.add && R.add[2].gps === '' && /GPS non lu : derrière/.test(R.add[2].obs), JSON.stringify(R.add && R.add[2]));
  // map logo: shown only where the location is already known
  await p.evaluate(() => { const t = App.today(); App.db.clients.push({ id: 'c2', type: 'gere', name: 'Client Sans Lieu', phone: '0811000062', created: t }, { id: 'c3', type: 'gere', name: 'Client Adresse', phone: '0811000063', installAddr: 'Av. Exemple 5', created: t });
    App.db.installs.push({ id: 'i2', clientId: 'c2', date: t, kind: 'Installation Starlink', materials: [] }, { id: 'i3', clientId: 'c3', date: t, kind: 'Installation Starlink', materials: [] }); App.save(); App.go('installs'); }); await p.waitForTimeout(150);
  const tags = await p.evaluate(() => [...document.querySelectorAll('#view [data-act=instopen]')].map(e => [e.dataset.id, !!e.querySelector('.maptag'), (e.querySelector('.maptag') || {}).title || '']));
  const tg = id => tags.find(x => x[0] === id) || [];
  ok('map logo: GPS position', tg(await p.evaluate(() => App.db.installs[0].id))[1] && /GPS/.test(tg(await p.evaluate(() => App.db.installs[0].id))[2]), JSON.stringify(tags));
  ok('map logo: installation address', tg('i3')[1] && /Adresse/.test(tg('i3')[2]), JSON.stringify(tags));
  ok('map logo: nothing when no location', tg('i2').length && !tg('i2')[1], JSON.stringify(tags));
  await p.evaluate(() => App.go('client', { id: 'c3', tab: 'inst' })); await p.waitForTimeout(120);
  ok('map logo in the client file', await p.evaluate(() => !!document.querySelector('#view [data-act=instopen] .maptag')));
  await p.evaluate(() => App.go('installs')); await p.waitForTimeout(100); await p.click('#view [data-act=newinst]'); await p.waitForTimeout(150);
  const opts = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#f_c option')].map(o => [o.value, o.textContent])));
  ok('client list of the form: logo for located clients only', /^🗺️ /.test(opts.c1) && /^🗺️ /.test(opts.c3) && !/🗺️/.test(opts.c2), JSON.stringify(opts));
  await p.evaluate(() => App.close && App.close());
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); console.log(f ? `${f} FAILED` : 'ALL PASSED'); process.exit(f ? 1 : 0);
})();
