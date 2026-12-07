// Secret code: set, lock on reload, wrong code, unlock, change, remove; the code never appears in clear in the storage.
const { check, launch } = require('./helper');
(async () => {
  const t = await launch(), p = t.page;
  const pin = async c => { for (const d of c) await p.click(`#pad [data-d="${d}"]`); await p.waitForTimeout(700); };
  const locked = () => p.evaluate(() => document.documentElement.classList.contains('locked'));
  await p.click('#settingsBtn'); await p.click('#pinSet'); await pin('1234'); await pin('1234');
  check('code activé', await p.evaluate(() => !!localStorage.getItem('esengo-pin-v1')));
  check('le code n’est pas stocké en clair', !(await p.evaluate(() => localStorage.getItem('esengo-pin-v1'))).includes('1234'));
  await p.reload(); check('au rechargement l’écran est verrouillé', await locked() && await p.isVisible('#lock'));
  await pin('0000'); check('mauvais code refusé', await locked() && /Code incorrect/.test(await p.innerText('#lockMsg')), await p.innerText('#lockMsg'));
  await pin('1234'); check('bon code : l’application s’ouvre', !(await locked()) && !(await p.isVisible('#lock')));
  await p.click('#settingsBtn'); await p.click('#pinSet'); await pin('1234'); await pin('5678'); await pin('5678');
  await p.reload(); await pin('1234'); check('ancien code refusé après changement', await locked());
  await pin('5678'); check('nouveau code accepté', !(await locked()));
  await p.click('#settingsBtn'); await p.click('#pinOff'); await pin('5678');
  check('code retiré', await p.evaluate(() => !localStorage.getItem('esengo-pin-v1')));
  await p.reload(); check('plus de verrouillage', !(await locked()));
  // 5 wrong codes in a row = a wait
  await p.click('#settingsBtn'); await p.click('#pinSet'); await pin('1111'); await pin('1111');
  await p.reload(); for (let i = 0; i < 5; i++) await pin('2222');
  check('5 mauvais codes : temps d’attente', /Réessayez dans \d+ s/.test(await p.innerText('#lockMsg')), await p.innerText('#lockMsg'));
  check('aucune erreur JS', t.errors.length === 0, t.errors.join(' | '));
  await t.browser.close();
})().catch(e => { console.log('FAIL exception → ' + e.message); process.exit(1); });
