// Changing the sync passphrase: the manager changes it (server token + data re-encrypted in one step), the other phones are refused until the new
// passphrase is typed on each, a phone that only knows the old one is locked out; a fake Supabase in memory.
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8774';
let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + x : '')); if (!c) f++; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), store = {}, errs = []; let noRekey = true;
  const server = async route => {
    const fn = route.request().url().split('/rpc/')[1], q = JSON.parse(route.request().postData() || '{}'), r = store[q.p_ws], json = (o, st = 200) => route.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(o) });
    if (fn === 'cispol_rekey') {
      if (noRekey) return json({ message: 'Could not find the function' }, 404);
      if (!r || r.token !== q.p_old_token) return json({ message: 'forbidden' }, 400);
      if (r.version !== q.p_base) return json({ ok: false, version: r.version });
      r.token = q.p_new_token; r.blob = q.p_blob; r.version++; return json({ ok: true, version: r.version });
    }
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
  const OLD = 'ancienne-phrase-123', NEW = 'nouvelle-phrase-456';
  const conn = (p, pass = OLD) => p.evaluate(pw => App.sync.connect({ url: 'https://fake.supabase.co', anon: 'sb_publishable_test', ws: 'espace', pass: pw }), pass);
  const A = await phone(), B = await phone(), D = await phone();
  await A.evaluate(() => { App.db.clients.push({ id: 'k1', code: 'K1', first: 'Awa', last: 'K', name: 'Awa K', phone: '1', subs: [], type: 'mat', created: App.today(), note: '' }); App.save(); });
  await conn(A); await conn(B); await conn(D); await A.evaluate(() => App.sync.now());
  ok('three phones synchronised on the old passphrase', await B.evaluate(() => App.db.clients.length === 1) && await D.evaluate(() => App.db.clients.length === 1));
  const rk = (p, o, n) => p.evaluate(([o, n]) => App.sync.rekey(o, n).then(r => 'ok:' + r, e => 'err:' + e.message), [o, n]);
  // refusals
  ok('server without the new SQL function: clear message to update the script', /^err:.*script SQL/.test(await rk(A, OLD, NEW)));
  noRekey = false;
  ok('wrong old passphrase refused', /^err:.*ancienne phrase secrète est incorrecte/.test(await rk(A, 'pas-la-bonne-123', NEW)));
  ok('new passphrase too short refused', /^err:.*8 caractères/.test(await rk(A, OLD, 'court')));
  ok('same passphrase refused', /^err:.*différente/.test(await rk(A, OLD, OLD)));
  ok('nothing changed on the server by the refusals', store.espace.version >= 1 && await B.evaluate(() => App.sync.now().then(() => App.sync.status === 'idle')));
  // the change
  const tokBefore = store.espace.token, blobBefore = store.espace.blob;
  ok('the manager changes the passphrase', await rk(A, OLD, NEW) === 'ok:Phrase secrète changée');
  ok('server: new token and re-encrypted data', store.espace.token !== tokBefore && store.espace.blob !== blobBefore);
  ok('the manager phone keeps synchronising with the new passphrase', await A.evaluate(() => App.sync.now().then(() => App.sync.status === 'idle')));
  ok('the journal says it (without the passphrase)', await A.evaluate(() => App.db.audit.some(e => /a changé la phrase secrète de synchronisation/.test(e.text)) && !JSON.stringify(App.db.audit).includes('nouvelle-phrase')));
  ok('the new passphrase is not stored anywhere in clear', await A.evaluate(() => !JSON.stringify(localStorage).includes('nouvelle-phrase') && !localStorage.getItem('cispolstore-sync').includes('nouvelle-phrase')));
  // another phone is refused, says so and offers the fix
  await B.evaluate(() => { App.db.clients.push({ id: 'k2', code: 'K2', first: 'Bob', last: 'M', name: 'Bob M', phone: '2', subs: [], type: 'mat', created: App.today(), note: '' }); App.save(); });
  await B.evaluate(() => App.sync.now()); await B.waitForTimeout(300);
  ok('B is refused: "phrase secrète incorrecte ou changée"', await B.evaluate(() => App.sync.status === 'error' && /phrase secrète incorrecte ou changée/.test(App.sync.error) && App.sync.forbidden === true));
  await B.evaluate(() => App.go('settings')); await B.waitForTimeout(600);
  ok('B shows "Saisir la nouvelle" in the sync card', await B.evaluate(() => { const el = document.querySelector('[data-act=syncrepass]'); return !!el; }));
  ok('B keeps its own data meanwhile', await B.evaluate(() => App.db.clients.length === 2));
  await B.evaluate(() => App.actions.syncrepass()); await B.waitForTimeout(300);
  await B.fill('#f_np', 'pas-la-bonne-999'); await B.click('#dok'); await B.waitForTimeout(900);
  ok('wrong new passphrase on B is refused and the dialog says so', /Phrase secrète incorrecte/.test(await B.innerText('#dlg')) && await B.evaluate(() => App.sync.forbidden === true));
  await B.fill('#f_np', NEW); await B.click('#dok'); await B.waitForTimeout(1500);
  ok('B accepts the new passphrase, merges and is up to date', await B.evaluate(() => App.sync.status === 'idle' && App.sync.forbidden === false));
  await A.evaluate(() => App.sync.now()); await A.waitForTimeout(400);
  ok('what B wrote while locked out reaches A (nothing lost)', await A.evaluate(() => App.db.clients.length === 2 && App.db.clients.some(c => c.id === 'k2')));
  // the phone that only knows the old passphrase is locked out for good
  await D.evaluate(() => { App.db.clients.push({ id: 'k3', code: 'K3', first: 'Eve', last: 'Z', name: 'Eve Z', phone: '3', subs: [], type: 'mat', created: App.today(), note: '' }); App.save(); });
  await D.evaluate(() => App.sync.now());
  ok('D (old passphrase) can neither read nor write', await D.evaluate(() => App.sync.status === 'error' && App.sync.forbidden === true) && await A.evaluate(() => App.sync.now().then(() => !App.db.clients.some(c => c.id === 'k3'))));
  // the dialog itself
  await A.evaluate(() => App.go('settings')); await A.waitForTimeout(500);
  await A.evaluate(() => App.actions.syncpass()); await A.waitForTimeout(300);
  ok('dialog explains: revoke first, update the SQL script, other phones will be refused', /Révoquez d'abord/.test(await A.innerText('#dlg')) && /script SQL/.test(await A.innerText('#dlg')) && /sera refusé|refusé/.test(await A.innerText('#dlg')));
  await A.fill('#f_op', NEW); await A.fill('#f_np', 'troisieme-phrase-789'); await A.fill('#f_np2', 'autre-chose-000'); await A.click('#dok'); await A.waitForTimeout(400);
  ok('dialog: the two new passphrases must match', /ne sont pas identiques/.test(await A.innerText('#dlg')));
  await A.fill('#f_np2', 'troisieme-phrase-789'); await A.click('#dok'); await A.waitForTimeout(2500);
  ok('dialog: change done and closed', await A.evaluate(() => !document.getElementById('dlg').open && App.sync.status === 'idle') && await B.evaluate(() => App.sync.now().then(() => App.sync.forbidden === true)));
  // old passphrase unknown: this connected phone changes it with the manager's PIN (the old-phrase rule stays for the next changes)
  const NEW2 = 'quatrieme-phrase-321', NEW3 = 'cinquieme-phrase-654';
  await A.evaluate(async () => { const salt = 's1'; App.db.settings.pin = { salt, hash: await App.hash(salt + '123456'), len: 6 }; App.save(); });
  await A.evaluate(() => App.actions.syncpass()); await A.waitForTimeout(300);
  ok('dialog offers « Je ne connais pas l\'ancienne phrase »', /ne connais pas l'ancienne phrase/.test(await A.innerText('#dlg')) && await A.locator('#f_unk').count() === 1);
  await A.check('#f_unk'); await A.waitForTimeout(150);
  ok('ticking it hides the old-passphrase field', await A.evaluate(() => document.getElementById('f_opw').hidden === true));
  await A.fill('#f_np', NEW2); await A.fill('#f_np2', NEW2); await A.click('#dok'); await A.waitForTimeout(600);
  ok('the manager PIN is asked', await A.evaluate(() => document.getElementById('rkdlg') && document.getElementById('rkdlg').open) && /Code PIN de l'administrateur/.test(await A.innerText('#rkdlg')));
  await A.fill('#rk_pin', '000000'); await A.click('#rk_ok'); await A.waitForTimeout(500);
  ok('wrong PIN: refused, nothing changed, failure logged', /Code incorrect/.test(await A.innerText('#rkdlg')) && await A.evaluate(() => App.db.audit.some(e => /Code PIN incorrect lors du changement/.test(e.text))) && await A.evaluate(() => App.sync.status === 'idle'));
  const tokOld = store.espace.token;
  await A.fill('#rk_pin', '123456'); await A.click('#rk_ok'); await A.waitForTimeout(2500);
  ok('right PIN: passphrase changed without knowing the old one', store.espace.token !== tokOld && await A.evaluate(() => !document.getElementById('dlg').open && App.sync.status === 'idle'));
  ok('the journal says it was done without the old passphrase, with the PIN', await A.evaluate(() => App.db.audit.some(e => /sans l'ancienne \(confirmé par le code PIN\)/.test(e.text))));
  await A.evaluate(() => App.sync.now()); await A.waitForTimeout(300);
  ok('the manager phone still synchronises', await A.evaluate(() => App.sync.status === 'idle'));
  // from now on the usual rule: the (new) old passphrase is needed
  ok('next change: the old passphrase is required again (NEW2 works, a wrong one does not)', /ancienne phrase secrète est incorrecte/.test(await rk(A, 'pas-la-bonne-123', NEW3)) && await rk(A, NEW2, NEW3) === 'ok:Phrase secrète changée');
  ok('a phone that only has the very first passphrase is still locked out', await D.evaluate(() => App.sync.now().then(() => App.sync.forbidden === true)));
  // a device without any PIN: a plain confirmation instead
  await A.evaluate(() => { delete App.db.settings.pin; App.save(); });
  await A.evaluate(() => App.actions.syncpass()); await A.waitForTimeout(300);
  await A.check('#f_unk'); await A.fill('#f_np', 'sixieme-phrase-987'); await A.fill('#f_np2', 'sixieme-phrase-987'); await A.click('#dok'); await A.waitForTimeout(2500);
  ok('no PIN on the device: plain confirmation, then changed (no PIN dialog)', await A.evaluate(() => !document.getElementById('dlg').open && App.sync.status === 'idle' && !(document.getElementById('rkdlg') && document.getElementById('rkdlg').open)));
  // only the administrator
  await A.evaluate(() => { App.db.settings.users = [{ id: 'v', name: 'Vic', role: 'vendeur', active: true, salt: 's', hash: 'h' }]; App.user = App.db.settings.users[0]; });
  ok('a seller cannot change or re-enter the passphrase', await A.evaluate(() => App.guard('syncpass') === false && App.guard('syncrepass') === false));
  ok('no page errors', errs.length === 0, errs.join('|'));
  await b.close(); process.exit(f ? 1 : 0);
})();
