// The list of connected devices shows how many are connected (seen in the last 24 h) and how many are up to date; a fake Supabase in memory.
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8774';
let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), store = {}, errs = [];
  const server = async route => {
    const fn = route.request().url().split('/rpc/')[1], q = JSON.parse(route.request().postData() || '{}'), r = store[q.p_ws], json = (o, st = 200) => route.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(o) });
    if (r && r.token !== q.p_token) return json({ message: 'forbidden' }, 400);
    if (fn === 'cispol_head') return json(r ? { exists: true, version: r.version } : { exists: false });
    if (fn === 'cispol_pull') return json(r ? { exists: true, version: r.version, blob: r.blob } : { exists: false });
    if (fn === 'cispol_push') { if (!r) { store[q.p_ws] = { token: q.p_token, version: 1, blob: q.p_blob }; return json({ ok: true, version: 1 }); } if (r.version !== q.p_base) return json({ ok: false, version: r.version }); r.blob = q.p_blob; r.version++; return json({ ok: true, version: r.version }); }
    json({ message: 'unknown' }, 404);
  };
  const phone = async () => {
    const ctx = await b.newContext({ ...devices['Pixel 5'], serviceWorkers: 'block' }), p = await ctx.newPage(); await ctx.route('https://fake.supabase.co/**', server);
    p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {}); return p;
  };
  const conn = p => p.evaluate(() => App.sync.connect({ url: 'https://fake.supabase.co', anon: 'sb_publishable_test', ws: 'espace', pass: 'phrase-secrete-123' }));
  const A = await phone(), B = await phone(); await conn(A); await conn(B); await A.evaluate(() => App.sync.now());
  const build = await A.evaluate(() => App.BUILD);
  ok('every device records the version it runs', await A.evaluate(b => App.db.devices.length === 2 && App.db.devices.every(d => d.build === b), build));
  let s = await A.evaluate(() => App.devStats());
  ok('two phones: 2 connected, 2 up to date, none late', s.total === 2 && s.active === 2 && s.upToDate === 2 && s.late === 0 && s.latest === build, JSON.stringify(s));
  // an old phone (older version), a phone without version (old app) and a phone not seen for 3 days, plus a revoked one
  await A.evaluate(() => { const l = App.db.devices, id = x => x + Math.random();
    l.push({ id: id('old'), name: 'Vieux Samsung', first: Date.now() - 9e8, seen: Date.now() - 3 * 86400e3, revoked: 0, build: 'v150' });
    l.push({ id: id('unk'), name: 'Tablette sans version', first: Date.now() - 9e8, seen: Date.now() - 3600e3, revoked: 0 });
    l.push({ id: id('rev'), name: 'Perdu', first: Date.now() - 9e8, seen: Date.now() - 9e8, revoked: Date.now(), build: 'v100' }); });
  s = await A.evaluate(() => App.devStats());
  ok('counts: 4 authorised, 3 seen in 24 h, 2 up to date, 2 to update, 1 revoked', s.total === 4 && s.active === 3 && s.upToDate === 2 && s.late === 2 && s.unknown === 1 && s.revoked === 1, JSON.stringify(s));
  ok('a revoked phone is not counted as late', s.late === 2);
  // the settings card
  const card = await A.evaluate(() => { const d = document.createElement('div'); d.innerHTML = App.syncCard(); const el = d.querySelector('[data-act=syncdev]'); return el ? el.closest('.item').textContent : ''; });
  ok('settings card: counts in one line', /4\s*autorisé/.test(card) && /3\s*vu/.test(card) && /2 à jour/.test(card) && /2 à mettre à jour/.test(card) && /1 révoqué/.test(card), card.replace(/\n/g, ' | '));
  // the dialog
  await A.evaluate(() => App.actions.syncdev()); await A.waitForTimeout(400);
  const t = await A.innerText('#dlg');
  ok('dialog: the four numbers on top', /Autorisés/.test(t) && /Vus dans les 24 h/.test(t) && /À jour \(v\d+\)/.test(t) && /À mettre à jour/.test(t));
  ok('dialog: each phone shows its version and whether it is up to date', /v150 · à mettre à jour/.test(t) && /Version inconnue · à mettre à jour/.test(t) && new RegExp(build + ' · à jour').test(t));
  ok('dialog: the revoked phone shows no version badge', await A.evaluate(() => [...document.querySelectorAll('#dlg .card')].filter(c => /Perdu/.test(c.innerText)).every(c => !/à jour|à mettre/.test(c.innerText))));
  ok('no page errors', errs.length === 0, errs.join('|'));
  await b.close(); process.exit(f ? 1 : 0);
})();
