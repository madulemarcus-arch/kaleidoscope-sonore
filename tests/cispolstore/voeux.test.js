// End-of-year greetings: one WhatsApp message per client (first name and company filled in), list of clients already greeted.
// Fictitious data only: the repository is public.
const BASE = process.env.BASE_URL || 'http://localhost:8774';
const { chromium, devices } = require('playwright'); let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' ' + String(x).replace(/\n/g, ' ⏎ ').slice(0, 400) : '')); if (!c) f++ };
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); const ctx = await b.newContext({ ...devices['Pixel 5'] }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/index.html'); await p.waitForTimeout(500); await p.click('[data-lk=skip]').catch(() => {});
  await p.evaluate(() => { window.__open = []; window.open = u => { window.__open.push(u); return null; }; window.confirm = () => true;
    const t = App.today(), db = App.db; db.settings.company.name = 'Entreprise Exemple';
    db.clients.push({ id: 'a', type: 'gere', first: 'Alice', last: 'Exemple', name: 'Alice Exemple', phone: '0811000081', created: t, subs: [] },
      { id: 'b', type: 'mat', first: 'Bruno', last: 'Exemple', name: 'Bruno Exemple', phone: '0811000082', created: t, subs: [] },
      { id: 'b2', type: 'gere', first: 'Bruno', last: 'Kit 2', name: 'Bruno Kit 2', phone: '+243 811 000 082', created: t, subs: [] },
      { id: 'c', type: 'install', first: 'Carine', last: 'Sans Numero', name: 'Carine Sans Numero', phone: '', created: t, subs: [] });
    App.save(); App.go('more'); }); await p.waitForTimeout(150);
  ok('Plus menu: greetings entry', await p.evaluate(() => !!document.querySelector('#view [data-act=go][data-v=voeux]')));
  await p.click('#view [data-act=go][data-v=voeux]'); await p.waitForTimeout(150);
  let t = await p.textContent('#view');
  ok('counter: one entry per phone, clients without phone left out', /0 \/ 2 client\(s\) remercié\(s\)/.test(t), t.slice(0, 200));
  const msg = await p.evaluate(() => App.voeuxText(App.client('a')));
  ok('message: first name and company filled in', /^Bonjour Alice,/.test(msg) && /toute l'équipe Entreprise Exemple tient/.test(msg) && /L'équipe Entreprise Exemple$/.test(msg) && /Matondo mingi ! Bonne et heureuse année 2027/.test(msg) && !/\{/.test(msg), msg);
  ok('broadcast copy: no first name', await p.evaluate(() => /^Bonjour,\n/.test(App.voeuxText(null))));
  await p.click('#view [data-act=vx_send][data-id=a]'); await p.waitForTimeout(150);
  let o = await p.evaluate(() => window.__open.slice());
  ok('WhatsApp opened with the message', o.length === 1 && /wa\.me|whatsapp/.test(o[0]) && decodeURIComponent(o[0]).includes('Bonjour Alice'), o[0]);
  ok('client marked as greeted and logged', await p.evaluate(() => App.voeuxSent(App.client('a')) && App.client('a').voeuxAt === App.today()));
  t = await p.textContent('#view');
  ok('counter moves and the client leaves the to-send list', /1 \/ 2/.test(t) && !/Alice Exemple/.test(await p.textContent('#view .list')), t.slice(0, 200));
  await p.click('#view [data-act=vx_next]'); await p.waitForTimeout(150);
  o = await p.evaluate(() => window.__open.slice());
  ok('next client: Bruno (once for both kits)', o.length === 2 && decodeURIComponent(o[1]).includes('Bonjour Bruno'), o[1]);
  t = await p.textContent('#view');
  ok('all greeted: message shown', /2 \/ 2/.test(t) && /Tous les clients ont reçu vos vœux/.test(t) && !/Envoyer au client suivant/.test(t));
  await p.click('#view [data-act=vx_f][data-f=sent]'); await p.waitForTimeout(100); t = await p.textContent('#view .list');
  ok('sent filter lists who was greeted and when', /Alice Exemple/.test(t) && /Bruno Exemple/.test(t) && /envoyé le/.test(t));
  await p.fill('#vx_q', 'alice'); await p.waitForTimeout(100); t = await p.textContent('#view .list');
  ok('search', /Alice/.test(t) && !/Bruno/.test(t));
  await p.fill('#vx_q', ''); await p.waitForTimeout(80);
  await p.click('#view [data-act=vx_undo][data-id=b]'); await p.waitForTimeout(100);
  ok('undo', await p.evaluate(() => !App.voeuxSent(App.client('b'))));
  ok('a message sent before November counts for last season only', await p.evaluate(() => { const c = { voeuxAt: App.addDays(App.voeuxStart(), -1) }; return !App.voeuxSent(c); }));
  // edit the message
  await p.click('#view [data-act=vx_f][data-f=all]'); await p.waitForTimeout(80);
  await p.evaluate(() => App.actions.vx_edit()); await p.waitForTimeout(100);
  await p.fill('#vx_t', 'Bonne année {prenom} ! {entreprise}'); await p.click('#dok'); await p.waitForTimeout(100);
  ok('edited message used', await p.evaluate(() => App.voeuxText(App.client('a')) === 'Bonne année Alice ! Entreprise Exemple'));
  await p.evaluate(() => App.actions.vx_edit()); await p.waitForTimeout(100); await p.click('#vx_reset'); await p.click('#dok'); await p.waitForTimeout(100);
  ok('original message back', await p.evaluate(() => /Matondo mingi/.test(App.voeuxText(App.client('a')))));
  await p.evaluate(() => App.go('settings')); await p.waitForTimeout(150);
  ok('message also editable in Settings', await p.evaluate(() => !!document.getElementById('m_voeux')));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); console.log(f ? `${f} FAILED` : 'ALL PASSED'); process.exit(f ? 1 : 0);
})();
