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
  // PDF on headed paper with the stamp, like the thank-you
  const doc = await p.evaluate(() => App.voeuxDoc(App.client('a'), 'logo.png', 'stamp.png'));
  ok('PDF document: letterhead, VŒUX box, title, client name, stamp', /<table class="hd">/.test(doc) && /VŒUX/.test(doc) && /Vœux de fin d'année/.test(doc) && /Bonne année&nbsp;!/.test(doc) && /Alice Exemple/.test(doc) && /stamp\.png/.test(doc) && /Matondo mingi/.test(doc) && !/\{prenom\}|\{entreprise\}/.test(doc), doc.slice(0, 300));
  ok('thank-you document unchanged', await p.evaluate(() => { const h = App.thanksDoc(App.client('a'), '', ''); return /REMERCIEMENT/.test(h) && /Merci&nbsp;!/.test(h) && !/VŒUX/.test(h); }));
  await p.evaluate(() => { delete App.client('a').voeuxAt; delete App.client('b').voeuxAt; App.save(); App.go('voeux'); }); await p.waitForTimeout(150);
  ok('each client has a PDF button, and « PDF au client suivant »', await p.evaluate(() => !!document.querySelector('#view [data-act=vx_pdf][data-id=a]') && !!document.querySelector('#view [data-act=vx_nextpdf]')));
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click('#view [data-act=vx_pdf][data-id=a]')]);
  ok('PDF made with the client name in the file name', /Voeux/i.test(dl.suggestedFilename()) && /\.pdf$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  if (process.env.VX_PDF) await dl.saveAs(process.env.VX_PDF);
  await p.waitForTimeout(200);
  ok('the PDF counts as greetings sent', await p.evaluate(() => App.voeuxSent(App.client('a'))));
  // social networks, as in the thank-you: in the WhatsApp text and in the PDF
  await p.evaluate(() => { App.db.settings.company.socials = { facebook: 'https://facebook.com/exemple', tiktok: 'https://tiktok.com/@exemple' }; App.save(); });
  const nt = await p.evaluate(() => App.voeuxText(App.client('a')));
  ok('WhatsApp text ends with the social networks', /Faites un tour sur nos réseaux :\n📘 Facebook : https:\/\/facebook\.com\/exemple\n🎵 TikTok : https:\/\/tiktok\.com\/@exemple$/.test(nt), nt.slice(-200));
  ok('broadcast copy too', await p.evaluate(() => /Faites un tour sur nos réseaux/.test(App.voeuxText(null))));
  ok('PDF lists the networks with their logo', await p.evaluate(() => { const h = App.voeuxDoc(App.client('a'), '', ''); return /Faites un tour sur nos réseaux/.test(h) && /facebook\.com\/exemple/.test(h) && /<svg/.test(h); }));
  if (process.env.VX_PDF2) { await p.evaluate(() => App.go('voeux')); await p.waitForTimeout(150); const [d2] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click('#view [data-act=vx_pdf][data-id=b]')]); await d2.saveAs(process.env.VX_PDF2); }
  // in the client file, next to the thank-you (💛 Merci tab)
  await p.evaluate(() => { delete App.client('a').voeuxAt; App.save(); App.go('client', { id: 'a', tab: 'thx' }); }); await p.waitForTimeout(200);
  let ft = await p.textContent('#view');
  ok('client file Merci tab: greetings card with message and buttons', /Vœux de fin d'année/.test(ft) && /Pas encore envoyés/.test(ft) && await p.evaluate(() => ['vx_send', 'vx_pdf', 'vx_print'].every(a => !!document.querySelector(`#view [data-act=${a}][data-id=a]`))), ft.slice(0, 300));
  ok('the thank-you is still there', /Message de fin de service/.test(ft));
  await p.click('#view [data-act=vx_send][data-id=a]'); await p.waitForTimeout(150); ft = await p.textContent('#view');
  ok('sending from the client file marks it and shows the date', /Envoyés le/.test(ft) && await p.evaluate(() => App.voeuxSent(App.client('a'))));
  // the 💛 Merci window (button at the top of the client file) also offers the greetings
  await p.evaluate(() => App.thanksPreview(App.client('b'))); await p.waitForTimeout(150);
  ok('Merci window: greetings WhatsApp, PDF and print buttons', await p.evaluate(() => ['vx_send', 'vx_pdf', 'vx_print'].every(a => !!document.querySelector(`#dlg [data-act=${a}][data-id=b]`)) && !!document.querySelector('#dlg [data-act=thx_pdf]')));
  await p.evaluate(() => App.close());
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); console.log(f ? `${f} FAILED` : 'ALL PASSED'); process.exit(f ? 1 : 0);
})();
