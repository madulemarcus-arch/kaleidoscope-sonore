// Box selection (window / crossing) and deletion, including stale structure results.
const { check, launch } = require('./helper');
(async () => {
  const { browser, page, click, at, items, errors } = await launch(), key = k => page.keyboard.press(k);
  const box = async (a, b) => { const [x0, y0] = await at(...a), [x1, y1] = await at(...b); await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await page.mouse.move(x1, y1, { steps: 4 }); await page.mouse.up(); };
  await key('r'); await click(-3, -2); await click(3, 2); await key('v');
  const sel = () => page.evaluate(() => App.sel.length);
  // window: left → right, only whole items
  await box([-3.5, 2.5], [0, -2.5]); check('fenêtre : un mur entier seulement (gauche)', (await sel()) === 1, String(await sel()));
  await key('Escape'); await box([-3.5, 2.5], [3.5, -2.5]); check('fenêtre englobante : 4 murs', (await sel()) === 4, String(await sel()));
  await key('Escape');
  // crossing: right → left, touching is enough
  await box([0.5, 0.5], [-0.5, -0.5]); check('capture vide : rien', (await sel()) === 0, String(await sel()));
  await box([1, 2.5], [-1, 1]); check('capture : un seul mur touché', (await sel()) === 1, String(await sel()));
  await key('Escape'); await box([4, 3], [-4, -3]); check('capture large : 4 murs', (await sel()) === 4, String(await sel()));
  // delete everything, structure results cleared
  await page.evaluate(() => { App.struct.autoColumns(); App.struct.run(); });
  await box([-4, 3], [4, -3]); await key('Delete');
  const left = await page.evaluate(() => ({ n: App.doc.items.length, res: !!App.doc.struct.result }));
  check('tout supprimé, y compris le calcul', left.n === 0 && !left.res, JSON.stringify(left));
  check('aucune erreur', errors.length === 0, errors.join(' | '));
  await browser.close();
})();
