// Openings (doors, windows, arches), level heights and lintels, furnishing catalogue.
const { check, launch } = require('./helper');
const near = (a, b, tol) => Math.abs(a - b) <= tol;
(async () => {
  const { browser, page, click, errors } = await launch(), key = k => page.keyboard.press(k), ev = (f, a) => page.evaluate(f, a);
  // ---- library defaults
  const d = await ev(() => { const s = f => App.doc.lib.sec.filter(x => x.f === f); return { door: s('door').map(x => [x.kind, x.w, x.h, x.design, x.mat]), win: s('window').map(x => [x.kind, x.w, x.h, x.sill]), arch: s('arch').map(x => [x.kind, x.w, x.hp, x.ang]), act: [App.doc.lib.act.door, App.doc.lib.act.window, App.doc.lib.act.arch] }; });
  check('portes : 9 types (battante, double, coulissante, pliante, garage, porte-fenêtre) en bois massif, acier, aluminium, PVC', d.door.length === 9 && ['battant', 'double', 'coulissante', 'pliante', 'garage', 'portefen'].every(k => d.door.some(x => x[0] === k)) && ['boism', 'acierp', 'alu', 'pvc'].every(m => d.door.some(x => x[4] === m)), JSON.stringify(d.door));
  check('porte par défaut 90 × 210 ; fenêtre par défaut 120 × 120, allège 90', d.door[0][1] === 0.9 && d.door[0][2] === 2.1 && d.win[0][1] === 1.2 && d.win[0][2] === 1.2 && d.win[0][3] === 0.9);
  check('fenêtres : 7 types (battant 1 ou 2 vantaux, coulissante, fixe, oscillo-battante, jalousie, guillotine) ; exemple 1 m de haut, allège 1,10 m', d.win.length === 7 && d.win.some(x => x[2] === 1.0 && x[3] === 1.1) && ['battant1', 'battant2', 'coulissante', 'fixe', 'oscillo', 'jalousie', 'guillotine'].every(k => d.win.some(x => x[0] === k)), JSON.stringify(d.win));
  check('arcades et vides : vide, plein cintre, segmentaire, brisé', d.arch.map(x => x[0]).join() === 'vide,plein,segment,brise');
  // ---- arch geometry by hand
  const g = await ev(() => { const G = App.openx.archGeom; return { plein: G({ ak: 'plein', w: 1.5, hp: 2.0 }), seg: G({ ak: 'segment', w: 2, hp: 2, ang: 120 }), brise: G({ ak: 'brise', w: 1.2, hp: 1.8 }), vide: G({ ak: 'vide', w: 1.5, hp: 2.1 }), y: [G({ ak: 'plein', w: 1.5, hp: 2 }).y(0), G({ ak: 'plein', w: 1.5, hp: 2 }).y(0.75), G({ ak: 'segment', w: 2, hp: 2, ang: 120 }).y(0), G({ ak: 'segment', w: 2, hp: 2, ang: 120 }).y(1), G({ ak: 'brise', w: 1.2, hp: 1.8 }).y(0), G({ ak: 'brise', w: 1.2, hp: 1.8 }).y(0.6)] }; });
  check('plein cintre de 1,50 m : rayon 0,75 m, flèche 0,75 m, hauteur totale 2,00 + 0,75 = 2,75 m', near(g.plein.R, 0.75, 1e-9) && near(g.plein.f, 0.75, 1e-9) && near(g.plein.h, 2.75, 1e-9) && near(g.y[0], 2.75, 1e-9) && near(g.y[1], 2.0, 1e-9), JSON.stringify([g.plein.R, g.plein.f, g.plein.h, g.y[0], g.y[1]]));
  const R120 = 1 / Math.sin(Math.PI / 3);
  check('arc segmentaire de 2 m, angle d\'ouverture 120° : R = 1/sin 60° = 1,155 m, flèche R(1 − cos 60°) = 0,577 m, naissance à 2,00 m', near(g.seg.R, R120, 1e-9) && near(g.seg.f, R120 * 0.5, 1e-9) && near(g.y[2], 2 - R120 * 0.5 + R120, 1e-9) && near(g.y[3], 2, 1e-9), JSON.stringify([g.seg.R, g.seg.f, g.y[2], g.y[3]]));
  check('arc brisé équilatéral de 1,20 m : rayon 1,20 m, flèche √(1,44 − 0,36) = 1,039 m, retombée sur les piédroits', near(g.brise.R, 1.2, 1e-9) && near(g.brise.f, Math.sqrt(1.08), 1e-9) && near(g.y[4], 1.8 + Math.sqrt(1.08), 1e-9) && near(g.y[5], 1.8, 1e-9));
  check('vide rectangulaire : hauteur = piédroits, pas de flèche', g.vide.h === 2.1 && g.vide.f === 0);
  // ---- level heights and lintels
  await ev(() => { App.edit(d => { d.struct.p.nlev = 3; [[0, 0, 8, 0], [8, 0, 8, 5], [8, 5, 0, 5], [0, 5, 0, 0]].forEach(([a, b, c, e], i) => d.items.push({ id: 'w' + i, t: 'wall', a: [a, b], b: [c, e], th: 0.2, h: 2.8, layer: 'mur' })); }); });
  const l0 = await ev(() => App.levels().map(l => [l.h, l.lint, l.z]));
  check('niveaux par défaut : 2,80 m chacun, linteau à h − 0,50 arrondi (2,30), cotes 0 / 2,80 / 5,60', JSON.stringify(l0) === JSON.stringify([[2.8, 2.3, 0], [2.8, 2.3, 2.8], [2.8, 2.3, 5.6]]), JSON.stringify(l0));
  await key('1'); await page.fill('[data-k="lh:1"]', '3'); await page.keyboard.press('Tab'); await page.fill('[data-k="lt:0"]', '2.5'); await page.keyboard.press('Tab');
  const l1 = await ev(() => ({ lv: App.levels().map(l => [l.h, l.lint, l.z]), tot: App.totalH(), walls: App.doc.items.filter(i => i.t === 'wall').map(w => w.h) }));
  check('niveau R+1 à 3,00 m (linteau 2,50 par défaut), RDC avec linteau saisi à 2,50 : cotes 0 / 2,80 / 5,80, hauteur totale 8,60 m', JSON.stringify(l1.lv) === JSON.stringify([[2.8, 2.5, 0], [3, 2.5, 2.8], [2.8, 2.3, 5.8]]) && near(l1.tot, 8.6, 1e-9), JSON.stringify(l1));
  check('les murs à la hauteur d\'étage suivent la plus grande hauteur de leurs niveaux (3,00 m)', l1.walls.every(h => h === 3), JSON.stringify(l1.walls));
  check('tableau des niveaux dans l\'onglet Axes : trois lignes avec cotes +0,00 / +2,80 / +5,80', (await page.$$('#panelAx [data-k^="lh:"]')).length === 3 && /\+5,80/.test(await page.textContent('#panelAx')));
  const m1 = await ev(() => { const r = App.buildMesh(App.doc); let mx = 0; for (let i = 1; i < r.solid.length; i += 10) mx = Math.max(mx, r.solid[i]); return { h: r.stats.height, mx }; });
  check('3D : niveaux empilés avec leurs hauteurs propres, sommet à 8,60 m', near(m1.h, 8.6, 1e-9) && near(m1.mx, 8.6, 0.1), JSON.stringify(m1));
  await ev(() => App.axes.setStoreyH(2.8)); const l2 = await ev(() => App.levels().map(l => l.h).join()); check('« Hauteur d\'étage, tous » remet tous les niveaux à 2,80 m', l2 === '2.8,2.8,2.8', l2);
  // ---- opening tools use the active type
  await page.click('#mode2'); await ev(() => { App.lib.setActive('door', App.doc.lib.sec.find(x => x.f === 'door' && x.kind === 'double').id); });
  await key('d'); await click(4, 0); await key('Escape'); await key('v');
  const door = await ev(() => App.doc.items.find(i => i.t === 'door'));
  check('outil Porte : porte à deux vantaux 160 × 220 posée avec le type actif', door && door.w === 1.6 && door.h === 2.2 && !!door.ot, JSON.stringify(door));
  await ev(() => { App.lib.setActive('window', App.doc.lib.sec.find(x => x.f === 'window' && x.kind === 'battant1').id); });
  await key('f'); await click(2, 0); await key('Escape'); await key('v');
  const win = await ev(() => App.doc.items.find(i => i.t === 'window'));
  check('outil Fenêtre : fenêtre 80 × 100, allège 1,10 m, haut à 2,10 m (exemple de la demande)', win && win.w === 0.8 && win.h === 1.0 && win.sill === 1.1 && near(win.sill + win.h, 2.1, 1e-9), JSON.stringify(win));
  await ev(() => { App.lib.setActive('arch', App.doc.lib.sec.find(x => x.f === 'arch' && x.kind === 'plein').id); });
  await key('a'); await click(6, 0); await key('Escape'); await key('v');
  const arch = await ev(() => App.doc.items.find(i => i.t === 'arch'));
  check('outil Arcade : arcade plein cintre posée, hauteur totale calculée 2,75 m', arch && arch.ak === 'plein' && near(arch.h, 2.75, 1e-9) && arch.w === 1.5, JSON.stringify(arch));
  check('porte posée dans le mur : trois ouvertures dans le mur', (await ev(() => App.openings(App.doc.items.find(i => i.id === 'w0')).length)) === 3);
  // ---- type edit reaches the openings; lintel alignment
  await ev(() => { const id = App.doc.items.find(i => i.t === 'window').ot; App.lib.update(id, 'w', 1.0); App.lib.update(id, 'sill', 1.0); });
  const w2 = await ev(() => App.doc.items.find(i => i.t === 'window')); check('modifier le type de fenêtre (largeur 1 m, allège 1 m) met à jour les fenêtres posées', w2.w === 1 && w2.sill === 1, JSON.stringify(w2));
  await ev(() => { App.edit(d => { d.items.find(i => i.t === 'window').aln = true; App.openx.alignAll(d); }); });
  const a1 = await ev(() => { const w = App.doc.items.find(i => i.t === 'window'); return [w.sill, w.sill + w.h]; });
  check('haut calé sur le linteau du RDC (2,50 m saisi plus haut) : allège = 2,50 − 1,00 = 1,50 m', near(a1[0], 1.5, 1e-9) && near(a1[1], 2.5, 1e-9), JSON.stringify(a1));
  await ev(() => App.axes.setLevel(0, 'lint', 2.3)); const a2 = await ev(() => { const w = App.doc.items.find(i => i.t === 'window'); return w.sill + w.h; });
  check('changer le linteau du niveau déplace les ouvertures calées dessus (haut à 2,30 m)', near(a2, 2.3, 1e-9), String(a2));
  await ev(() => { App.edit(d => { const o = d.items.find(i => i.t === 'door'); o.aln = true; App.openx.alignAll(d); }); }); const dh = await ev(() => App.doc.items.find(i => i.t === 'door').h); check('porte calée sur le linteau : hauteur = linteau (2,30 m)', near(dh, 2.3, 1e-9), String(dh));
  // ---- selection panel
  await ev(() => { App.sel = [App.doc.items.find(i => i.t === 'window').id]; App.emit(); });
  const pr = await page.textContent('#props'); check('propriétés de la fenêtre : type, largeur, hauteur, allège, haut (linteau), calage, sens d\'ouverture', /Type/.test(pr) && /Largeur/.test(pr) && /Allège/.test(pr) && /Haut \/ linteau/.test(pr) && /linteau du niveau/.test(pr) && /Ouvre vers/.test(pr), pr.slice(0, 200));
  check('le premier champ numérique reste la largeur', (await page.inputValue('#props input[type=number] >> nth=0')) === '1');
  await ev(() => { App.sel = [App.doc.items.find(i => i.t === 'arch').id]; App.emit(); }); const pa = await page.textContent('#props'); check('propriétés de l\'arcade : forme, piédroits, rayon et flèche calculés', /Forme/.test(pa) && /Piédroits/.test(pa) && /Rayon 0,75 m, flèche 0,75 m, hauteur totale 2,75 m/.test(pa), pa.slice(0, 220));
  // ---- 3D components
  const m = await ev(() => { App.edit(d => { d.items.find(i => i.t === 'door').aln = false; }); const r = App.buildMesh(App.doc); return { ...r.stats, boxes: r.stats.boxes }; });
  check('3D : une porte et une fenêtre en composants (cadre, vantaux, vitrage), un mur découpé en arc', m.doors === 3 && m.windows === 3 && m.panes === 3 && m.boxes > 40, JSON.stringify(m));
  const pcs = await ev(() => { const w = App.doc.items.find(i => i.id === 'w0'), r = App.wallPieces(Object.assign({}, w, { h: 2.8 })); return r.boxes.length; }); check('découpe en arc : colonnes de mur au-dessus de l\'arcade', pcs > 24, String(pcs));
  const allTypes = await ev(() => { const bad = []; ['door', 'window'].forEach(f => App.doc.lib.sec.filter(s => s.f === f).forEach(s => { App.edit(d => { d.items = d.items.filter(i => !App.isOpening(i)); const o = { id: 'o' + s.id, t: f, wall: 'w0', pos: 3, flip: false, mirror: false, layer: 'mur', ot: s.id }; App.openx.apply(o, s); d.items.push(o); }); try { const r = App.buildMesh(App.doc); if (!(r.solid.length > 0)) bad.push(s.id); } catch (e) { bad.push(s.id + ':' + e.message); } })); return bad; });
  check('3D : les 16 types de portes et de fenêtres se construisent', allTypes.length === 0, JSON.stringify(allTypes));
  // ---- plan symbols for every type, no exception
  const sym = await ev(() => { const bad = [], c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d'); ['door', 'window', 'arch'].forEach(f => App.doc.lib.sec.filter(s => s.f === f).forEach(s => { App.edit(d => { d.items = d.items.filter(i => !App.isOpening(i)); const o = { id: 'o', t: f, wall: 'w0', pos: 3, flip: false, mirror: false, layer: 'mur', ot: s.id, ak: s.kind }; App.openx.apply(o, s); d.items.push(o); }); try { App.render(x, 300, 200, { s: 40, ox: 10, oy: 150 }, 'screen', { grid: true }); } catch (e) { bad.push(s.id + ':' + e.message); } })); return bad; });
  check('plan : symboles de tous les types (battant, double, coulissant, pliant, garage, jalousie, arc…) sans erreur', sym.length === 0, JSON.stringify(sym));
  // ---- library tab previews
  await page.click('#mode5'); for (const f of ['door', 'window', 'arch']) { await page.click(`[data-nav=${f}]`); if (!/<svg/.test(await page.innerHTML('.libprev'))) check('aperçu ' + f, false); }
  await page.click('[data-nav=door]'); check('onglet Éléments : portes, fenêtres, arcades avec aperçu en élévation coté', /220 cm/.test(await page.innerHTML('.libprev')) && /160 cm/.test(await page.innerHTML('.libprev')) && errors.length === 0, errors.join('|'));
  // ---- furnishing catalogue
  const fu = await ev(() => { const F = App.FURN, cats = {}; Object.keys(F).forEach(k => { cats[F[k][5]] = (cats[F[k][5]] || 0) + 1; }); const bad = []; Object.keys(F).forEach(k => { try { const r = App.buildMesh((() => { const d = App.newDoc(); d.items.push({ id: 'wa', t: 'wall', a: [0, 0], b: [4, 0], th: 0.2, h: 2.8, layer: 'mur' }, { id: 'f', t: 'furn', kind: k, p: [2, 2], w: F[k][1], d: F[k][2], h: F[k][3], rot: 30, layer: 'meu' }); return d; })()); if (r.stats.furn !== 1 || r.solid.length < 200) bad.push(k); } catch (e) { bad.push(k + ':' + e.message); } }); return { n: Object.keys(F).length, cats, bad, car: F.voiture.slice(1, 4), tr: F.tableronde[6].round }; });
  check('catalogue d\'aménagement : au moins 45 pièces en 8 catégories (salon, salle à manger, chambre, cuisine, sanitaires, bureau, véhicules, extérieur)', fu.n >= 45 && Object.keys(fu.cats).length === 8, JSON.stringify(fu.cats));
  check('voiture berline 4,50 × 1,80 × 1,45 m ; table ronde dessinée en cercle', fu.car.join() === '4.5,1.8,1.45' && fu.tr === true);
  check('chaque pièce a un modèle 3D composé (plusieurs volumes) sans erreur', fu.bad.length === 0, JSON.stringify(fu.bad));
  await page.click('#mode2'); check('sélecteur de meubles groupé par catégorie (8 groupes)', (await page.$$('#furnSel optgroup')).length === 8);
  const pl = await ev(() => { const bad = [], c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d'); App.edit(d => { d.items = []; Object.keys(App.FURN).forEach((k, i) => d.items.push({ id: 'f' + i, t: 'furn', kind: k, p: [(i % 8) * 3, Math.floor(i / 8) * 3], w: App.FURN[k][1], d: App.FURN[k][2], h: App.FURN[k][3], rot: 0, layer: 'meu' })); }); try { App.render(x, 300, 200, { s: 10, ox: 10, oy: 190 }, 'screen', { grid: true }); } catch (e) { bad.push(e.message); } return bad; });
  check('plan : tous les meubles se dessinent (formes rondes, détails)', pl.length === 0, JSON.stringify(pl));
  check('aucune erreur JS', errors.length === 0, errors.join(' | '));
  await browser.close();
})().catch(e => { console.log('FAIL exception → ' + e.stack); process.exit(1); });
