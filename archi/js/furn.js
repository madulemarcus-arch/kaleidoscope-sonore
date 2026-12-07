// Furnishing catalogue: living room, dining room, bedroom, kitchen, bathroom, office, vehicles, planting and outdoor items.
// Entry: id -> [label, w, d, h, rgb, category, options]. w = size along the piece (x), d = depth (y, the back is on +y), h = height (m).
// options.parts(w, d, h) -> boxes [x0, y0, z0, x1, y1, z1, rgb?] or prisms ['p', cx, cy, r, z0, z1, rgb?] in the local frame centred on the piece (3D model);
// options.round: plan drawn as an ellipse; options.deco: plan details, normalised to the piece (-0.5..0.5): ['l', x0, y0, x1, y1], ['r', x0, y0, x1, y1], ['c', cx, cy, r].
(function () {
  const A = window.App, W = [1, 1, 1], B = (cx, cy, z0, w, d, h, c) => [cx - w / 2, cy - d / 2, z0, cx + w / 2, cy + d / 2, z0 + h, c], Pr = (cx, cy, r, z0, z1, c) => ['p', cx, cy, r, z0, z1, c];
  const WOOD = [0.55, 0.38, 0.22], DARK = [0.12, 0.12, 0.14], STEEL = [0.72, 0.74, 0.77], GREEN = [0.25, 0.48, 0.24], GLASSC = [0.55, 0.72, 0.85], TOP = [0.30, 0.30, 0.32];
  const legs = (w, d, h, t, c, inset = 0.05) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => B(i * (w / 2 - inset - t / 2), j * (d / 2 - inset - t / 2), 0, t, t, h, c));
  const sofa = (w, d, h) => [[-w / 2, -d / 2, 0.1, w / 2, d / 2, 0.42], [-w / 2, d / 2 - 0.22, 0.42, w / 2, d / 2, h], [-w / 2, -d / 2, 0.42, -w / 2 + 0.2, d / 2 - 0.22, 0.66], [w / 2 - 0.2, -d / 2, 0.42, w / 2, d / 2 - 0.22, 0.66]];
  const corner = (w, d, h) => [[-w / 2, d / 2 - 0.95, 0.1, w / 2, d / 2, 0.42], [w / 2 - 0.95, -d / 2, 0.1, w / 2, d / 2 - 0.95, 0.42], [-w / 2, d / 2 - 0.22, 0.42, w / 2, d / 2, h], [w / 2 - 0.22, -d / 2, 0.42, w / 2, d / 2 - 0.22, h]];
  const bed = (w, d, h) => { const p = [[-w / 2, -d / 2, 0.1, w / 2, d / 2, 0.32], [-w / 2 + 0.03, -d / 2 + 0.03, 0.32, w / 2 - 0.03, d / 2 - 0.02, 0.55, [0.92, 0.92, 0.95]], [-w / 2, d / 2 - 0.08, 0.1, w / 2, d / 2, 0.95, WOOD]];
    if (w > 1.2) p.push([-w / 2 + 0.1, d / 2 - 0.5, 0.55, -0.03, d / 2 - 0.12, 0.66, W], [0.03, d / 2 - 0.5, 0.55, w / 2 - 0.1, d / 2 - 0.12, 0.66, W]); else p.push([-w / 2 + 0.12, d / 2 - 0.5, 0.55, w / 2 - 0.12, d / 2 - 0.12, 0.66, W]); return p; };
  const table = (w, d, h) => [[-w / 2, -d / 2, h - 0.04, w / 2, d / 2, h], ...legs(w, d, h - 0.04, 0.06, [0.45, 0.32, 0.2])];
  const chair = (w, d, h) => [[-w / 2, -d / 2, 0.42, w / 2, d / 2, 0.46], ...legs(w, d, 0.42, 0.04, [0.4, 0.28, 0.18], 0.01), [-w / 2, d / 2 - 0.04, 0.46, w / 2, d / 2, h]];
  const counter = (w, d, h, top = TOP) => [[-w / 2, -d / 2, 0, w / 2, d / 2, h - 0.05], [-w / 2 - 0.01, -d / 2 - 0.01, h - 0.05, w / 2 + 0.01, d / 2 + 0.01, h, top]];
  const car = (L, Wd, H, cab, lift) => { const wl = (x, y) => B(x, y, 0, 0.66, 0.22, 0.66, DARK), by = 0.28 + lift; return [[-L / 2, -Wd / 2 + 0.05, by, L / 2, Wd / 2 - 0.05, H * 0.56 + lift], [-L * cab[0], -Wd / 2 + 0.12, H * 0.56 + lift, -L * cab[0] + L * cab[1], Wd / 2 - 0.12, H, GLASSC], wl(L * 0.3, Wd / 2 - 0.11), wl(L * 0.3, -Wd / 2 + 0.11), wl(-L * 0.3, Wd / 2 - 0.11), wl(-L * 0.3, -Wd / 2 + 0.11)]; };
  const F = (label, w, d, h, c, cat, o) => [label, w, d, h, c, cat, o || {}];
  A.FURN = {
    // Salon
    canape2: F('Canapé 2 places', 1.6, 0.9, 0.85, [0.45, 0.50, 0.58], 'Salon', { parts: sofa, deco: [['l', -0.5, 0.28, 0.5, 0.28], ['l', 0, -0.5, 0, 0.28]] }),
    canape: F('Canapé 3 places', 2.0, 0.9, 0.85, [0.45, 0.50, 0.58], 'Salon', { parts: sofa, deco: [['l', -0.5, 0.28, 0.5, 0.28], ['l', -0.17, -0.5, -0.17, 0.28], ['l', 0.17, -0.5, 0.17, 0.28]] }),
    canapeangle: F('Canapé d\'angle', 2.6, 2.0, 0.85, [0.50, 0.46, 0.40], 'Salon', { parts: corner, deco: [['l', -0.5, 0.26, 0.5, 0.26], ['l', 0.26, -0.5, 0.26, 0.5]] }),
    fauteuil: F('Fauteuil', 0.85, 0.85, 0.85, [0.55, 0.40, 0.32], 'Salon', { parts: sofa, deco: [['l', -0.5, 0.25, 0.5, 0.25]] }),
    tablebasse: F('Table basse', 1.0, 0.6, 0.4, [0.62, 0.45, 0.28], 'Salon', { parts: table }),
    meubletv: F('Meuble TV', 1.6, 0.45, 0.5, [0.35, 0.28, 0.22], 'Salon', { parts: (w, d, h) => [[-w / 2, -d / 2, 0, w / 2, d / 2, h], [-w * 0.3, -0.02, h, w * 0.3, 0.02, h + 0.55, [0.06, 0.06, 0.08]]], deco: [['l', -0.5, 0.2, 0.5, 0.2]] }),
    bibliotheque: F('Bibliothèque', 1.0, 0.35, 2.0, [0.50, 0.36, 0.22], 'Salon', { parts: (w, d, h) => { const p = [[-w / 2, d / 2 - 0.02, 0, w / 2, d / 2, h], [-w / 2, -d / 2, 0, -w / 2 + 0.03, d / 2, h], [w / 2 - 0.03, -d / 2, 0, w / 2, d / 2, h]]; for (let i = 0; i <= 5; i++) p.push([-w / 2, -d / 2, i * (h - 0.03) / 5, w / 2, d / 2 - 0.02, i * (h - 0.03) / 5 + 0.03]); return p; }, deco: [['l', -0.5, 0, 0.5, 0]] }),
    pouf: F('Pouf', 0.5, 0.5, 0.4, [0.7, 0.4, 0.3], 'Salon', { round: true, parts: (w, d, h) => [Pr(0, 0, w / 2, 0.05, h)] }),
    // Salle à manger
    table: F('Table', 1.4, 0.8, 0.75, [0.62, 0.45, 0.28], 'Salle à manger', { parts: table }),
    table6: F('Table 6 personnes', 1.8, 0.9, 0.75, [0.60, 0.43, 0.26], 'Salle à manger', { parts: table }),
    table8: F('Table 8 personnes', 2.4, 1.0, 0.75, [0.60, 0.43, 0.26], 'Salle à manger', { parts: table }),
    tableronde: F('Table ronde', 1.2, 1.2, 0.75, [0.62, 0.45, 0.28], 'Salle à manger', { round: true, parts: (w, d, h) => [Pr(0, 0, w / 2, h - 0.04, h), Pr(0, 0, 0.07, 0, h - 0.04, [0.45, 0.32, 0.2])] }),
    chaise: F('Chaise', 0.45, 0.45, 0.9, [0.62, 0.45, 0.28], 'Salle à manger', { parts: chair, deco: [['l', -0.5, 0.42, 0.5, 0.42]] }),
    buffet: F('Buffet', 1.6, 0.45, 0.9, [0.50, 0.36, 0.22], 'Salle à manger', { parts: (w, d, h) => [[-w / 2, -d / 2, 0.08, w / 2, d / 2, h - 0.04], [-w / 2 - 0.01, -d / 2 - 0.01, h - 0.04, w / 2 + 0.01, d / 2 + 0.01, h, [0.4, 0.28, 0.18]]], deco: [['l', -0.17, -0.5, -0.17, 0.5], ['l', 0.17, -0.5, 0.17, 0.5]] }),
    // Chambre
    lit90: F('Lit 90', 0.9, 2.0, 0.95, [0.55, 0.65, 0.85], 'Chambre', { parts: bed, deco: [['r', -0.4, 0.3, 0.4, 0.46]] }),
    lit: F('Lit 160', 1.6, 2.0, 0.95, [0.55, 0.65, 0.85], 'Chambre', { parts: bed, deco: [['r', -0.46, 0.3, -0.04, 0.46], ['r', 0.04, 0.3, 0.46, 0.46]] }),
    lit140: F('Lit 140', 1.4, 2.0, 0.95, [0.55, 0.65, 0.85], 'Chambre', { parts: bed, deco: [['r', -0.46, 0.3, -0.04, 0.46], ['r', 0.04, 0.3, 0.46, 0.46]] }),
    lit180: F('Lit 180', 1.8, 2.0, 0.95, [0.55, 0.65, 0.85], 'Chambre', { parts: bed, deco: [['r', -0.46, 0.3, -0.04, 0.46], ['r', 0.04, 0.3, 0.46, 0.46]] }),
    chevet: F('Table de chevet', 0.45, 0.4, 0.5, [0.55, 0.40, 0.25], 'Chambre', { parts: (w, d, h) => [[-w / 2, -d / 2, 0.1, w / 2, d / 2, h], ...legs(w, d, 0.1, 0.04, WOOD, 0.01)] }),
    armoire: F('Armoire', 1.2, 0.6, 2.0, [0.55, 0.40, 0.25], 'Chambre', { parts: (w, d, h) => [[-w / 2, -d / 2, 0, w / 2, d / 2, h], [-0.01, -d / 2 - 0.01, 0.1, 0.01, -d / 2, h - 0.1, DARK]], deco: [['l', 0, -0.5, 0, 0.5]] }),
    commode: F('Commode', 1.2, 0.5, 0.85, [0.58, 0.42, 0.26], 'Chambre', { parts: (w, d, h) => [[-w / 2, -d / 2, 0.06, w / 2, d / 2, h], ...legs(w, d, 0.06, 0.05, WOOD, 0.02)], deco: [['l', -0.5, 0, 0.5, 0], ['l', 0, -0.5, 0, 0.5]] }),
    // Cuisine
    cuisine: F('Plan de cuisine', 2.4, 0.6, 0.9, [0.85, 0.85, 0.82], 'Cuisine', { parts: (w, d, h) => counter(w, d, h), deco: [['l', -0.17, -0.5, -0.17, 0.5], ['l', 0.17, -0.5, 0.17, 0.5]] }),
    evier: F('Évier', 1.2, 0.6, 0.9, [0.85, 0.85, 0.82], 'Cuisine', { parts: (w, d, h) => [...counter(w, d, h), [-w * 0.35, -d / 2 + 0.08, h, -w * 0.02, d / 2 - 0.08, h + 0.002, STEEL], [w * 0.05, -d / 2 + 0.08, h, w * 0.35, d / 2 - 0.08, h + 0.002, STEEL], [-0.02, d / 2 - 0.1, h, 0.02, d / 2 - 0.06, h + 0.25, STEEL]], deco: [['r', -0.4, -0.35, -0.05, 0.35], ['r', 0.05, -0.35, 0.4, 0.35]] }),
    cuisiniere: F('Cuisinière', 0.6, 0.6, 0.9, [0.92, 0.92, 0.92], 'Cuisine', { parts: (w, d, h) => [[-w / 2, -d / 2, 0, w / 2, d / 2, h], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => B(i * w * 0.22, j * d * 0.22, h, 0.16, 0.16, 0.01, DARK))], deco: [['c', -0.22, -0.22, 0.14], ['c', 0.22, -0.22, 0.14], ['c', -0.22, 0.22, 0.14], ['c', 0.22, 0.22, 0.14]] }),
    refrigerateur: F('Réfrigérateur', 0.7, 0.7, 1.8, [0.94, 0.94, 0.94], 'Cuisine', { parts: (w, d, h) => [[-w / 2, -d / 2, 0, w / 2, d / 2, h], [w / 2 - 0.08, -d / 2 - 0.02, h * 0.55, w / 2 - 0.05, -d / 2, h * 0.9, STEEL], [w / 2 - 0.08, -d / 2 - 0.02, h * 0.1, w / 2 - 0.05, -d / 2, h * 0.45, STEEL]], deco: [['l', -0.5, -0.2, 0.5, -0.2]] }),
    ilot: F('Îlot de cuisine', 2.0, 1.0, 0.9, [0.80, 0.80, 0.78], 'Cuisine', { parts: (w, d, h) => counter(w, d, h, [0.85, 0.85, 0.85]) }),
    lavelinge: F('Lave-linge', 0.6, 0.6, 0.85, [0.94, 0.94, 0.94], 'Cuisine', { parts: (w, d, h) => [[-w / 2, -d / 2, 0, w / 2, d / 2, h], [-0.2, -d / 2 - 0.01, 0.25, 0.2, -d / 2, 0.65, DARK]], deco: [['c', 0, -0.1, 0.32]] }),
    // Sanitaires
    wc: F('WC', 0.4, 0.7, 0.8, [0.95, 0.95, 0.95], 'Sanitaires', { parts: (w, d, h) => [[-w / 2, d / 2 - 0.2, 0, w / 2, d / 2, h], [-w * 0.42, -d / 2, 0, w * 0.42, d / 2 - 0.2, 0.4]], deco: [['r', -0.35, -0.45, 0.35, 0.1]] }),
    lavabo: F('Lavabo', 0.6, 0.5, 0.85, [0.95, 0.95, 0.95], 'Sanitaires', { parts: (w, d, h) => [[-0.06, -0.06, 0, 0.06, 0.06, h - 0.15], [-w / 2, -d / 2, h - 0.15, w / 2, d / 2, h]], deco: [['r', -0.35, -0.3, 0.35, 0.3]] }),
    lavemains: F('Lave-mains', 0.4, 0.3, 0.85, [0.95, 0.95, 0.95], 'Sanitaires', { parts: (w, d, h) => [[-0.04, -0.04, 0.3, 0.04, 0.04, h - 0.12], [-w / 2, -d / 2, h - 0.12, w / 2, d / 2, h]] }),
    bidet: F('Bidet', 0.4, 0.6, 0.4, [0.95, 0.95, 0.95], 'Sanitaires', { parts: (w, d, h) => [[-w * 0.45, -d / 2, 0, w * 0.45, d / 2, h]], deco: [['r', -0.3, -0.35, 0.3, 0.3]] }),
    douche: F('Douche', 0.9, 0.9, 2.0, [0.80, 0.90, 0.95], 'Sanitaires', { parts: (w, d, h) => [[-w / 2, -d / 2, 0, w / 2, d / 2, 0.06, [0.95, 0.95, 0.95]], [-0.05, d / 2 - 0.05, 1.9, 0.05, d / 2, 2.0, STEEL]], deco: [['l', -0.5, -0.5, 0.5, 0.5], ['l', -0.5, 0.5, 0.5, -0.5]] }),
    baignoire: F('Baignoire', 1.7, 0.75, 0.55, [0.95, 0.95, 0.95], 'Sanitaires', { parts: (w, d, h) => [[-w / 2, -d / 2, 0, w / 2, d / 2, h], [-w / 2 + 0.08, -d / 2 + 0.08, h, w / 2 - 0.08, d / 2 - 0.08, h + 0.002, [0.72, 0.86, 0.95]]], deco: [['r', -0.44, -0.38, 0.44, 0.38]] }),
    // Bureau
    bureau: F('Bureau', 1.4, 0.7, 0.75, [0.70, 0.58, 0.40], 'Bureau', { parts: table }),
    fauteuilbureau: F('Fauteuil de bureau', 0.6, 0.6, 1.0, [0.2, 0.2, 0.24], 'Bureau', { round: true, parts: (w, d, h) => [Pr(0, 0, w / 2, 0.42, 0.48), Pr(0, 0, 0.04, 0, 0.42), [-w * 0.4, d / 2 - 0.08, 0.48, w * 0.4, d / 2, h]] }),
    // Véhicules
    voiture: F('Voiture berline', 4.5, 1.8, 1.45, [0.55, 0.12, 0.12], 'Véhicules', { parts: (L, Wd, H) => car(L, Wd, H, [0.22, 0.46], 0), deco: [['r', -0.24, -0.42, 0.18, 0.42], ['l', 0.18, -0.4, 0.3, -0.3], ['l', 0.18, 0.4, 0.3, 0.3]] }),
    suv: F('4×4 / SUV', 4.7, 1.9, 1.75, [0.20, 0.30, 0.45], 'Véhicules', { parts: (L, Wd, H) => car(L, Wd, H, [0.30, 0.55], 0.12), deco: [['r', -0.3, -0.42, 0.25, 0.42]] }),
    pickup: F('Pick-up', 5.3, 1.9, 1.8, [0.80, 0.80, 0.80], 'Véhicules', { parts: (L, Wd, H) => { const wl = (x, y) => B(x, y, 0, 0.78, 0.25, 0.78, DARK); return [[-L / 2, -Wd / 2 + 0.05, 0.3, L * 0.06, Wd / 2 - 0.05, H * 0.5], [-L * 0.1, -Wd / 2 + 0.12, H * 0.5, L * 0.28, Wd / 2 - 0.12, H, GLASSC], [-L / 2, -Wd / 2 + 0.05, H * 0.5, -L * 0.1 - 0.02, -Wd / 2 + 0.1, H * 0.7], [-L / 2, Wd / 2 - 0.1, H * 0.5, -L * 0.1 - 0.02, Wd / 2 - 0.05, H * 0.7], [-L / 2, -Wd / 2 + 0.05, H * 0.5, -L / 2 + 0.06, Wd / 2 - 0.05, H * 0.7], wl(L * 0.3, Wd / 2 - 0.12), wl(L * 0.3, -Wd / 2 + 0.12), wl(-L * 0.3, Wd / 2 - 0.12), wl(-L * 0.3, -Wd / 2 + 0.12)]; }, deco: [['r', -0.5, -0.42, -0.05, 0.42], ['r', 0.02, -0.42, 0.3, 0.42]] }),
    moto: F('Moto', 2.1, 0.8, 1.1, [0.15, 0.15, 0.18], 'Véhicules', { parts: (L, Wd, H) => [B(L * 0.34, 0, 0, 0.62, 0.14, 0.62, DARK), B(-L * 0.34, 0, 0, 0.62, 0.14, 0.62, DARK), [-L * 0.3, -0.12, 0.35, L * 0.25, 0.12, 0.75], [L * 0.28, -Wd / 2 + 0.05, H * 0.85, L * 0.3 + 0.04, Wd / 2 - 0.05, H * 0.85 + 0.05, STEEL]], deco: [['l', -0.5, 0, 0.5, 0]] }),
    velo: F('Vélo', 1.8, 0.55, 1.0, [0.25, 0.25, 0.3], 'Véhicules', { parts: (L, Wd, H) => [B(L * 0.33, 0, 0, 0.66, 0.04, 0.66, DARK), B(-L * 0.33, 0, 0, 0.66, 0.04, 0.66, DARK), [-L * 0.28, -0.015, 0.4, L * 0.28, 0.015, 0.46], [L * 0.28, -Wd / 2 + 0.05, H * 0.9, L * 0.3 + 0.03, Wd / 2 - 0.05, H * 0.9 + 0.03, STEEL]], deco: [['l', -0.5, 0, 0.5, 0]] }),
    // Végétation et extérieur
    arbre: F('Arbre', 4.0, 4.0, 6.0, [0.25, 0.50, 0.25], 'Extérieur', { round: true, parts: (w, d, h) => [Pr(0, 0, 0.18, 0, h * 0.4, WOOD), Pr(0, 0, w / 2, h * 0.3, h * 0.62, GREEN), Pr(0, 0, w * 0.38, h * 0.62, h * 0.84, GREEN), Pr(0, 0, w * 0.22, h * 0.84, h, GREEN)] }),
    palmier: F('Palmier', 3.0, 3.0, 7.0, [0.30, 0.55, 0.25], 'Extérieur', { round: true, parts: (w, d, h) => [Pr(0, 0, 0.16, 0, h * 0.86, [0.50, 0.40, 0.28]), Pr(0, 0, w / 2, h * 0.86, h * 0.9, GREEN), B(0, 0, h * 0.9, w, 0.25, 0.05, GREEN), B(0, 0, h * 0.9, 0.25, w, 0.05, GREEN)] }),
    arbuste: F('Arbuste', 1.2, 1.2, 1.2, [0.28, 0.52, 0.28], 'Extérieur', { round: true, parts: (w, d, h) => [Pr(0, 0, w / 2, 0.1, h * 0.8, GREEN), Pr(0, 0, w * 0.3, h * 0.8, h, GREEN)] }),
    lampadaire: F('Lampadaire', 0.3, 0.3, 3.5, [0.3, 0.3, 0.32], 'Extérieur', { round: true, parts: (w, d, h) => [Pr(0, 0, 0.05, 0, h, DARK), [-0.3, -0.1, h - 0.1, 0.3, 0.1, h, [0.95, 0.9, 0.6]]] }),
    parasol: F('Table de jardin et parasol', 2.4, 2.4, 2.4, [0.8, 0.5, 0.3], 'Extérieur', { round: true, parts: (w, d, h) => [Pr(0, 0, 0.5, 0.7, 0.74, [0.7, 0.7, 0.7]), Pr(0, 0, 0.04, 0, h - 0.3, STEEL), Pr(0, 0, w / 2, h - 0.3, h - 0.2, [0.8, 0.5, 0.3]), Pr(0, 0, w * 0.2, h - 0.2, h, [0.8, 0.5, 0.3])] })
  };
  A.FURN_CATS = ['Salon', 'Salle à manger', 'Chambre', 'Cuisine', 'Sanitaires', 'Bureau', 'Véhicules', 'Extérieur'];
  // 3D model of a piece (called by the mesh builder with its helpers) and plan details (called by the renderer)
  A.furnMesh = (f, H) => { const k = A.FURN[f.kind] || A.FURN.table, o = k[6] || {}, a = (f.rot || 0) * Math.PI / 180, u = [Math.cos(a), Math.sin(a)], n = [-u[1], u[0]], rgba = H.rgba, base = rgba(k[4]), P = (cx, cy) => [f.p[0] + u[0] * cx + n[0] * cy, f.p[1] + u[1] * cx + n[1] * cy];
    if (!o.parts) { H.box(H.solid, f.p, u, n, -f.w / 2, f.w / 2, -f.d / 2, f.d / 2, 0, f.h, base); return; }
    o.parts(f.w, f.d, f.h).forEach(p => { if (p[0] === 'p') H.prism(H.solid, P(p[1], p[2]), p[3], p[4], p[5], p[6] ? rgba(p[6]) : base); else H.box(H.solid, f.p, u, n, p[0], p[3], p[1], p[4], p[2], p[5], p[6] ? rgba(p[6]) : base); }); };
  A.furnPlan = (ctx, f, v, color) => { const k = A.FURN[f.kind] || [], o = k[6] || {}, q = A.toScreen(f.p, v), s = v.s;
    if (o.round) { ctx.beginPath(); ctx.ellipse(q[0], q[1], f.w / 2 * s, f.d / 2 * s, 0, 0, 2 * Math.PI); ctx.globalAlpha = 0.14; ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = 1.2; ctx.stroke(); }
    if (!o.deco) return; ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(-(f.rot || 0) * Math.PI / 180); ctx.lineWidth = 0.9; ctx.globalAlpha = 0.7;
    o.deco.forEach(([t, a, b, c, d]) => { if (t === 'l') { ctx.beginPath(); ctx.moveTo(a * f.w * s, -b * f.d * s); ctx.lineTo(c * f.w * s, -d * f.d * s); ctx.stroke(); } else if (t === 'r') ctx.strokeRect(a * f.w * s, -d * f.d * s, (c - a) * f.w * s, (d - b) * f.d * s); else { ctx.beginPath(); ctx.arc(a * f.w * s, -b * f.d * s, c * Math.min(f.w, f.d) * s, 0, 2 * Math.PI); ctx.stroke(); } }); ctx.restore(); };
})();
