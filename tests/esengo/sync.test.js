// Shared registry with the demo backend (two people, one "server" in localStorage + BroadcastChannel):
// sign-up, create / join with approval, live changes both ways, offline edits sent later, refusal of non-members.
const { check, launch } = require('./helper');
(async () => {
  const t = await launch({ keepWelcome: true, config: true }), ctx = t.ctx, errors = t.errors;
  // Demo server instead of Supabase: the test config is empty and the demo flag is on
  await ctx.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'window.ESENGO_CONFIG = {};' }));
  await ctx.addInitScript(() => { try { localStorage.setItem('esengo.demoSync', '1'); } catch (e) {} });
  const open = async () => { const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto(process.env.BASE_URL + '/index.html'); return p; };
  const srv = p => p.evaluate(() => JSON.parse(localStorage.getItem('esengo-demo-srv') || '{}'));
  await t.page.close();

  // ---- A signs up and creates the registry
  const A = await open();
  await A.waitForSelector('#gate:not([hidden])');
  check('registre partagé : écran de connexion affiché', /Se connecter/.test(await A.innerText('#gateBody')));
  await A.click('#gUp'); await A.fill('#gTel', '+243 810 000 001'); await A.fill('#gPw', '1234'); await A.click('#gGo');
  await A.waitForSelector('#gNew');
  check('compte créé : choix créer / rejoindre', /Créer le registre/.test(await A.innerText('#gateBody')) && /code d’invitation/i.test(await A.innerText('#gateBody')));
  await A.click('[data-gs=esengo]'); await A.fill('#gName', 'Alice'); await A.click('#gNew .primary');
  await A.waitForSelector('#gate', { state: 'hidden' });
  await A.waitForSelector('#welcomeGo'); await A.click('#welcomeGo');
  check('registre créé : pastille « En direct »', /En direct/.test(await A.innerText('#syncPill')));

  // A adds a dossier, then a prospect
  await A.click('#fab'); await A.fill('#f_client', 'Client Alice'); await A.fill('#f_dateVente', '2026-11-02'); await A.fill('#f_prixKit', '500'); await A.click('#dsv'); await A.waitForSelector('#sheet', { state: 'hidden' });
  await A.click('[data-tab=dossiers]');
  await A.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('esengo-demo-srv')).items.some(i => i.kind === 'dos'); } catch (e) { return false; } }, null, { timeout: 8000 }).catch(() => {});
  let s = await srv(A);
  check('le dossier est enregistré sur le serveur', s.items.some(i => i.kind === 'dos' && i.data.client === 'Client Alice'));
  check('le journal est enregistré aussi', s.items.some(i => i.kind === 'jou'));

  // ---- B signs up and asks to join with A's code
  await A.click('#settingsBtn'); await A.waitForSelector('.code');
  const code = (await A.innerText('.code')).trim();
  check('l’administrateur voit le code d’invitation', code.length >= 6);
  await A.click('#sheet .sheet-head [data-close-panel]');
  const B = await open();
  await B.waitForSelector('#gUp'); await B.click('#gUp'); await B.fill('#gTel', '0810000002'); await B.fill('#gPw', 'abcd'); await B.click('#gGo');
  await B.waitForSelector('#gJoin');
  await B.click('[data-gs=cispol]'); await B.fill('#gName', 'Bob'); await B.fill('#gCode', code); await B.click('#gJoin button');
  await B.waitForSelector('#gRef');
  check('demande en attente de validation', /Demande envoyée/.test(await B.innerText('#gateBody')));
  check('un membre en attente ne lit rien', (await B.evaluate(() => 1)) && !/Client Alice/.test(await B.innerText('body')));

  // A accepts
  await A.click('#settingsBtn'); await A.waitForSelector('[data-shok]');
  check('A voit la demande de Bob', /Bob/.test(await A.innerText('#sheetBody')));
  await A.click('[data-shok]'); await A.waitForSelector('[data-shok]', { state: 'detached' }); await A.click('#sheet .sheet-head [data-close-panel]');
  await B.click('#gRef'); await B.waitForSelector('#gate', { state: 'hidden' });
  await B.locator('#welcomeGo').click({ timeout: 1500 }).catch(() => {});   // already seen in the other tab (same browser storage)
  await B.click('[data-tab=dossiers]');
  check('B voit le dossier d’Alice', /Client Alice/.test(await B.innerText('#view')));
  check('B est rattaché à CISPOLSTORE', /CISPOLSTORE/.test(await B.innerText('#sidePill')));

  // ---- Live: B adds a dossier, A sees it without doing anything
  const toastP = A.waitForSelector('.toast:has-text("Bob")', { timeout: 8000 }).then(() => true, () => false);
  await B.click('#fab'); await B.fill('#f_client', 'Client Bob'); await B.fill('#f_dateVente', '2026-11-05'); await B.fill('#f_prixKit', '300'); await B.click('#dsv'); await B.waitForSelector('#sheet', { state: 'hidden' });
  await A.click('[data-tab=dossiers]');
  await A.waitForFunction(() => /Client Bob/.test(document.getElementById('view').innerText), null, { timeout: 8000 });
  check('A voit en direct le dossier saisi par B', true);
  check('A est prévenue de la modification de Bob', await toastP);

  // ---- Live editing of an existing dossier: A cancels Bob's sale, B sees the change
  await A.click('li.dos:has-text("Client Bob")'); await A.click('#dAnn'); await A.fill('#askT', 'Test'); await A.click('#askForm .primary'); await A.waitForSelector('#sheet', { state: 'hidden' });
  await B.waitForFunction(() => /annul/i.test(document.getElementById('view').innerText), null, { timeout: 8000 });
  check('B voit en direct l’annulation faite par A', true);

  // ---- Offline: B edits while disconnected, then reconnects
  await ctx.setOffline(true); await B.evaluate(() => window.dispatchEvent(new Event('offline')));
  s = await srv(A); const before = s.items.length;
  await B.click('[data-tab=prospects]'); await B.fill('#pn', 'Prospect hors ligne'); await B.fill('#pl', '2026-12-01'); await B.click('#fp .primary');
  await ctx.setOffline(false);
  await B.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('esengo-demo-srv')).items.some(i => i.kind === 'pro'); } catch (e) { return false; } }, null, { timeout: 8000 });
  check('un ajout fait dans B arrive sur le serveur', (await srv(A)).items.length > before);
  await A.click('[data-tab=prospects]'); await A.waitForFunction(() => /Prospect hors ligne/.test(document.getElementById('view').innerText), null, { timeout: 8000 });
  check('A voit le prospect ajouté par B', true);

  // ---- Two people editing two different items never overwrite each other
  const itemsA = (await srv(A)).items.filter(i => i.kind === 'dos').length;
  check('chaque dossier est une ligne distincte du serveur', itemsA === 2, String(itemsA));

  // ---- Sign-out then back in keeps the registry
  await B.click('#settingsBtn'); await B.waitForSelector('#shOut'); B.once('dialog', d => d.accept()); await B.click('#shOut');
  await B.waitForSelector('#gate:not([hidden])');
  check('déconnexion : retour à l’écran de connexion', /Se connecter/.test(await B.innerText('#gateBody')));
  await B.fill('#gTel', '+243810000002'); await B.fill('#gPw', 'abcd'); await B.click('#gGo');
  await B.waitForSelector('#gate', { state: 'hidden' });
  await B.click('[data-tab=dossiers]');
  check('reconnexion : le registre est retrouvé', /Client Alice/.test(await B.innerText('#view')));

  check('aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
  await t.browser.close();
})().catch(e => { console.log('FAIL exception → ' + e.message); process.exit(1); });
