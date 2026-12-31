// Cutting at intersections (tool W) and Robot-style axis offsets.
const { check, launch } = require('./helper');
(async () => {
  const { browser, page, click, items, errors } = await launch(), key = k => page.keyboard.press(k);
  // beams: a long one crossed by two others
  await page.evaluate(() => { App.edit(d => { d.items.push({ id: 'b1', t: 'beam', a: [0, 0], b: [10, 0], layer: d.layers[0].id }, { id: 'b2', t: 'beam', a: [3, -2], b: [3, 2], layer: d.layers[0].id }, { id: 'b3', t: 'beam', a: [7, -2], b: [7, 2], layer: d.layers[0].id }); }); });
  check('outil Couper dans la barre', await page.locator('[data-tool=cut]').count() === 1);
  await key('w'); check('touche W : outil Couper', (await page.evaluate(() => App.tool)) === 'cut');
  await click(5, 0);
  let it = (await items()).filter(i => i.t === 'beam' && i.a[1] === 0 && i.b[1] === 0);
  check('poutre coupée en 3 morceaux', it.length === 3, JSON.stringify(it.map(i => [i.a, i.b])));
  const xs = it.map(i => [i.a[0], i.b[0]]).sort((p, q) => p[0] - q[0]);
  check('coupes en x = 3 et x = 7', xs[0][1] === 3 && xs[1][0] === 3 && xs[1][1] === 7 && xs[2][0] === 7 && xs[2][1] === 10, JSON.stringify(xs));
  check('le morceau cliqué est sélectionné', (await page.evaluate(() => { const s = App.item(App.sel[0]); return App.sel.length === 1 && s.a[0] === 3 && s.b[0] === 7; })));
  await key('Delete'); it = (await items()).filter(i => i.t === 'beam' && i.a[1] === 0 && i.b[1] === 0);
  check('on supprime le morceau du milieu, on garde le reste', it.length === 2);
  await key('Control+z'); await key('Control+z');
  check('annulation de la suppression et de la coupe', (await items()).filter(i => i.t === 'beam').length === 3);
  // wall with a door: opening goes with its piece
  await page.evaluate(() => App.setDoc(App.newDoc()));
  await page.evaluate(() => App.edit(d => { const l = d.layers[0].id; d.items.push({ id: 'w1', t: 'wall', a: [0, 0], b: [10, 0], th: 0.2, h: 2.8, layer: l }, { id: 'w2', t: 'wall', a: [4, 0], b: [4, 5], th: 0.2, h: 2.8, layer: l }, Object.assign({ id: 'd1', t: 'door', wall: 'w1', pos: 8, flip: false, mirror: false, layer: l }, App.openx.defaults('door'))); }));
  await click(1, 0); const w = (await items()).filter(i => i.t === 'wall' && i.a[1] === 0 && i.b[1] === 0), door = (await items()).find(i => i.t === 'door'), host = w.find(x => x.id === door.wall);
  check('mur coupé en 2 à la jonction', w.length === 2, String(w.length));
  check('la porte suit son morceau (x = 8 reste à 8)', host && host.a[0] === 4 && Math.abs(host.a[0] + door.pos - 8) < 1e-6, JSON.stringify([host && host.a, door.pos]));
  // no intersection: cut at the click
  await page.evaluate(() => App.setDoc(App.newDoc())); await page.evaluate(() => App.edit(d => { d.items.push({ id: 'l1', t: 'line', a: [0, 0], b: [8, 0], layer: d.layers[0].id }); }));
  await key('w'); await click(2, 0); check('sans intersection : coupé au clic', (await items()).filter(i => i.t === 'line').length === 2);
  // Robot-style offsets
  const r = await page.evaluate(() => { App.setDoc(App.newDoc()); const a = App.axes.addOffsets('x', '3x4 ; 2,5', true), b = App.axes.addOffsets('y', '2x4', true), bad = App.axes.addOffsets('x', 'abc', false), g = App.doc.grid; return { a, b, bad, x: g.x.map(q => q.p), xn: g.x.map(q => q.n), y: g.y.map(q => q.p), yn: g.y.map(q => q.n) }; });
  check('décalages 3x4 ; 2,5 : axes à 0, 4, 8, 12, 14,5', JSON.stringify(r.x) === '[0,4,8,12,14.5]' && r.a === true, JSON.stringify(r.x));
  check('numérotation X 1..5 et Y A..C', r.xn.join() === '1,2,3,4,5' && r.yn.join() === 'A,B,C' && JSON.stringify(r.y) === '[0,4,8]', r.xn.join() + ' | ' + r.yn.join());
  check('saisie invalide refusée sans rien changer', r.bad === false && r.x.length === 5);
  const r2 = await page.evaluate(() => { App.axes.addOffsets('x', '3', false); return App.doc.grid.x.map(q => q.p); });
  check('« Ajouter à la suite » prolonge la grille', JSON.stringify(r2) === '[0,4,8,12,14.5,17.5]', JSON.stringify(r2));
  const r3 = await page.evaluate(() => { App.axes.addOffsets('r', '3x2,5', true); App.axes.addOffsets('a', '4x90', true); const c = App.doc.grid.cyl; return { r: c.r.map(q => q.v), a: c.a.map(q => q.v) }; });
  check('anneaux 2,5 / 5 / 7,5 et angles 0, 90, 180, 270, 360', JSON.stringify(r3.r) === '[2.5,5,7.5]' && JSON.stringify(r3.a) === '[0,90,180,270,360]', JSON.stringify(r3));
  // panel
  await page.evaluate(() => { App.setDoc(App.newDoc()); App.setMode('axes'); });
  await page.fill('[data-q=offx]', '3x5'); await page.click('[data-off=x][data-mode=rep]');
  check('panneau : décalages saisis appliqués', JSON.stringify(await page.evaluate(() => App.doc.grid.x.map(q => q.p))) === '[0,5,10,15]');
  check('aucune erreur', errors.length === 0, errors.join(' | '));
  await browser.close();
})();
