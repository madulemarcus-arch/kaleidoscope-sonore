// The three versions: chooser, identity of each one, separate storage.
const { check, launch, signIn, send } = require('./helper');
const openGeneral = async p => { await p.click('[data-room=general]'); await p.waitForSelector('#vRoom:not([hidden])'); };
(async () => {
  let t = await launch(null);
  const p = t.page;
  check('sélecteur : trois cartes avec les noms des versions', JSON.stringify(await p.locator('.card b').allInnerTexts()) === JSON.stringify(['Kisaala Meet', 'Bosenga Family Meet', 'Kisaala Construction']));
  await p.click('a[href="?v=bosenga"]'); await p.waitForSelector('#vName:not([hidden])');
  check('choisir une version la garde pour la prochaine ouverture', await p.evaluate(() => localStorage.getItem('berton-brand')) === 'bosenga');
  await t.browser.close();

  const want = { kisaala: ['Kisaala Meet', '#2f2a6b', 'manifest-kisaala.webmanifest'], bosenga: ['Bosenga Family Meet', '#1b2f66', 'manifest-bosenga.webmanifest'], construction: ['Kisaala Construction', '#1f3a5f', 'manifest-construction.webmanifest'] };
  for (const [id, [name, color, man]] of Object.entries(want)) {
    t = await launch(id); const q = t.page;
    check(id + ' : titre de l’onglet, couleur du thème, manifeste', await q.title() === name && await q.getAttribute('#tc', 'content') === color && await q.locator('link[rel=manifest]').getAttribute('href') === man);
    check(id + ' : écran d’accueil à son nom et à son logo', await q.innerText('#nameTitle') === name && (await q.getAttribute('#nameLogo', 'src')).includes('logo-' + id));
    await signIn(q, 'Marc');
    check(id + ' : en-tête à son nom et couleur appliquée', await q.innerText('#topTitle') === name && await q.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--main').trim().toLowerCase().replace(/^#(..)(..)(..)$/, (m, r, g, bl) => 'rgb(' + parseInt(r, 16) + ', ' + parseInt(g, 16) + ', ' + parseInt(bl, 16) + ')')) === 'rgb(' + parseInt(color.slice(1, 3), 16) + ', ' + parseInt(color.slice(3, 5), 16) + ', ' + parseInt(color.slice(5, 7), 16) + ')');
    check(id + ' : aucune erreur dans la console', t.errors.length === 0, t.errors.join(' | '));
    await t.browser.close();
  }

  // Storage is separate per version: a message written in one never shows in another (same browser, same origin).
  t = await launch('kisaala'); const k = t.page;
  await signIn(k, 'Marc'); await openGeneral(k); await send(k, 'secret du parlement'); await k.waitForSelector('.txt');
  await k.goto(process.env.BASE_URL + '/index.html?v=bosenga');
  check('autre version : on redemande le nom (mémoire séparée)', await k.isVisible('#vName'));
  await signIn(k, 'Marc'); await openGeneral(k);
  check('autre version : le message de la première n’apparaît pas', (await k.locator('.txt').count()) === 0);
  await k.goto(process.env.BASE_URL + '/index.html?v=kisaala'); await openGeneral(k);
  check('retour à la première : le message est toujours là', (await k.locator('.txt').allInnerTexts()).join() === 'secret du parlement');
  check('plusieurs versions : aucune erreur dans la console', t.errors.length === 0, t.errors.join(' | '));
  await t.browser.close();
})().catch(e => { console.log('FAIL exception → ' + e.message); process.exit(1); });
