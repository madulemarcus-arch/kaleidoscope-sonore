// Openings: parametric doors, windows and arches (arcades, voids) with types from the library (doc.lib), level lintel alignment,
// plan symbols, 3D components (frame, leaves, glazing, handles, sills) and elevation previews.
// An opening item { t:'door'|'window'|'arch', wall, pos, w, h, sill, flip, mirror, ot (type id), aln (top aligned on the level lintel) } sits in a wall.
(function () {
  const A = window.App, X = A.openx = {}, r3 = v => Math.round(v * 1000) / 1000, cm = v => Math.round(v * 1000) / 10, rad = d => d * Math.PI / 180;

  // ---------- geometry ----------
  // Arch shape: height above the sill of the intrados at offset x from the opening axis (-w/2..w/2). hp = height of the springs (piédroits).
  X.archGeom = o => { const k = o.ak || 'plein', w = o.w, hp = o.hp != null ? o.hp : o.h, a = Math.max(20, Math.min(180, o.ang || 180)); let R, f, yc, y;
    if (k === 'vide') { R = Infinity; f = 0; y = () => hp; }
    else if (k === 'brise') { R = w; f = Math.sqrt(R * R - w * w / 4); y = x => hp + Math.sqrt(Math.max(0, R * R - Math.pow(Math.abs(x) + w / 2, 2))); }
    else { const th = k === 'plein' ? Math.PI : rad(a); R = (w / 2) / Math.sin(th / 2); f = R * (1 - Math.cos(th / 2)); yc = hp - R * Math.cos(th / 2); y = x => yc + Math.sqrt(Math.max(0, R * R - x * x)); }
    return { kind: k, R, f, hp, h: r3(hp + f), y, angle: k === 'plein' ? 180 : k === 'brise' ? 120 : a }; };
  // Default dimensions of a new opening from the active library type
  X.defaults = kind => { const s = A.lib && A.lib.active(kind), o = { ot: s ? s.id : undefined };
    if (kind === 'door') Object.assign(o, { w: s ? s.w : 0.9, h: s ? s.h : 2.1, sill: 0 });
    else if (kind === 'window') Object.assign(o, { w: s ? s.w : 1.2, h: s ? s.h : 1.2, sill: s ? s.sill : 0.9 });
    else if (kind === 'arch') { Object.assign(o, { w: s ? s.w : 1.5, hp: s ? s.hp : 2.0, ang: s ? s.ang : 180, ak: s ? s.kind : 'plein', sill: s ? s.sill : 0 }); o.h = X.archGeom(o).h; }
    else return { w: 1.2, h: 1.2, sill: 0.9 };
    if (o.ot === undefined) delete o.ot; return o; };
  // Copy a library type onto an opening (keeps its position, side and hinge)
  X.apply = (o, s) => { if (s.f === 'door') { o.w = s.w; o.h = s.h; o.sill = 0; } else if (s.f === 'window') { o.w = s.w; o.h = s.h; o.sill = s.sill; } else if (s.f === 'arch') { o.w = s.w; o.hp = s.hp; o.ang = s.ang; o.ak = s.kind; o.sill = s.sill; o.h = X.archGeom(o).h; } if (o.aln) X.align(A.doc, o); };
  // Top of the opening on the lintel of the level of its wall
  X.align = (d, o) => { const w = d.items.find(i => i.id === o.wall), lv = w && w.lv ? w.lv[0] : 0, lint = A.levelLint(lv); if (o.t === 'door') { o.h = r3(lint); o.sill = 0; } else if (o.t === 'window' || o.t === 'arch') o.sill = r3(Math.max(0, lint - o.h)); };
  X.alignAll = d => d.items.forEach(o => { if (A.isOpening(o) && o.aln) X.align(d, o); });

  // ---------- plan symbols (called by A.render for every opening) ----------
  X.plan = (ctx, o, r, v, c, H) => { const { seg, poly } = H, { u, n, h } = r.g, q = o.w / 2, P = (s, k) => [r.w.a[0] + u[0] * (r.c + s * q) + n[0] * k, r.w.a[1] + n[1] * k + u[1] * (r.c + s * q)], s0 = A.lib && o.ot ? A.lib.sec(o.ot) : null, kind = s0 ? s0.kind : null, side = o.flip ? -1 : 1, sg = o.mirror ? 1 : -1;
    const arc = (hinge, closed, tip, rr) => { const H0 = A.toScreen(hinge, v), C0 = A.toScreen(closed, v), T0 = A.toScreen(tip, v), a1 = Math.atan2(C0[1] - H0[1], C0[0] - H0[0]), a2 = Math.atan2(T0[1] - H0[1], T0[0] - H0[0]); let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; ctx.beginPath(); ctx.arc(H0[0], H0[1], rr * v.s, a1, a2, d < 0); ctx.stroke(); };
    const leaf = (hs, len) => { const hinge = P(hs, 0), closed = P(-hs, 0), tip = [hinge[0] + n[0] * side * len, hinge[1] + n[1] * side * len]; seg(ctx, hinge, tip, v); arc(hinge, [hinge[0] - hs * u[0] * len, hinge[1] - hs * u[1] * len], tip, len); void closed; };
    if (o.t === 'arch') { seg(ctx, P(-1, h), P(-1, -h), v); seg(ctx, P(1, h), P(1, -h), v); ctx.setLineDash([8, 4, 2, 4]); seg(ctx, P(-1, 0), P(1, 0), v); ctx.setLineDash([]); return; }
    if (o.t === 'window') { const dash = f => { ctx.setLineDash([4, 3]); f(); ctx.setLineDash([]); };
      if (kind === 'coulissante') { seg(ctx, P(-1, h * 0.5), P(0.1, h * 0.5), v); seg(ctx, P(-0.1, -h * 0.5), P(1, -h * 0.5), v); seg(ctx, P(-1, 0), P(1, 0), v); }
      else if (kind === 'jalousie' || kind === 'guillotine') { [-1, 0, 1].forEach(k => seg(ctx, P(-1, k * h * 0.66), P(1, k * h * 0.66), v)); for (let s = -0.8; s < 1; s += 0.4) seg(ctx, P(s, h * 0.4), P(s, -h * 0.4), v); }
      else { [-1, 0, 1].forEach(k => seg(ctx, P(-1, k * h * 0.66), P(1, k * h * 0.66), v)); if (kind === 'battant1' || kind === 'oscillo') dash(() => { const hs = sg > 0 ? 1 : -1, hinge = P(hs, 0), tip = [hinge[0] + n[0] * side * o.w, hinge[1] + n[1] * side * o.w]; seg(ctx, hinge, tip, v); arc(hinge, [hinge[0] - hs * u[0] * o.w, hinge[1] - hs * u[1] * o.w], tip, o.w); });
        else if (kind === 'battant2') dash(() => { [-1, 1].forEach(hs => { const hinge = P(hs, 0), tip = [hinge[0] + n[0] * side * o.w / 2, hinge[1] + n[1] * side * o.w / 2]; seg(ctx, hinge, tip, v); arc(hinge, [hinge[0] - hs * u[0] * o.w / 2, hinge[1] - hs * u[1] * o.w / 2], tip, o.w / 2); }); }); }
      seg(ctx, P(-1, h), P(-1, -h), v); seg(ctx, P(1, h), P(1, -h), v); return; }
    seg(ctx, P(-1, h), P(-1, -h), v); seg(ctx, P(1, h), P(1, -h), v);
    if (kind === 'coulissante') { seg(ctx, P(-1, h * 0.4), P(0.1, h * 0.4), v); seg(ctx, P(-0.1, -h * 0.4), P(1, -h * 0.4), v); }
    else if (kind === 'pliante') { ctx.beginPath(); const N = Math.max(4, Math.round(o.w / 0.2)); for (let i = 0; i <= N; i++) { const p = A.toScreen(P(-1 + 2 * i / N, (i % 2 ? 1 : -1) * h * 0.5), v); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.stroke(); }
    else if (kind === 'garage') { ctx.setLineDash([10, 4]); seg(ctx, P(-1, 0), P(1, 0), v); ctx.setLineDash([]); }
    else if (kind === 'double') { leaf(-1, o.w / 2); leaf(1, o.w / 2); }
    else leaf(sg, o.w); };

  // ---------- wall cut for arches (used by A.wallPieces) ----------
  X.archPieces = (o, s0, s1, wallH, boxes) => { const g = X.archGeom(o), N = 24, cc = (s0 + s1) / 2; if (o.sill > 1e-4) boxes.push({ s0, s1, y0: 0, y1: Math.min(o.sill, wallH) });
    for (let j = 0; j < N; j++) { const a = s0 + j * (s1 - s0) / N, b = a + (s1 - s0) / N, y = o.sill + g.y((a + b) / 2 - cc); if (y < wallH - 1e-4) boxes.push({ s0: a, s1: b, y0: Math.max(0, y), y1: wallH }); } };

  // ---------- 3D components ----------
  // H = { box, quad, solid, glass, GLASS, rgba, st, yo }; w = wall (effective height), g = wall geometry
  X.mesh = (o, w, g, H) => { const s = A.lib && o.ot ? A.lib.sec(o.ot) : null; if (!s || o.t === 'arch') return false; const { box, quad, solid, glass, GLASS, rgba, st, yo } = H, cc = A.openPos(o, w), s0 = cc - o.w / 2, s1 = cc + o.w / 2, y0 = o.sill, y1 = Math.min(w.h, o.sill + o.h);
    const c = s.cadre || 0.06, T = 2 * g.h, fd = Math.min(T - 0.02, 0.08), emb = s.emb || 'centre', k0 = emb === 'ext' ? g.h - fd : emb === 'int' ? -g.h : -fd / 2, k1 = k0 + fd, kc = (k0 + k1) / 2, col = rgba(A.lib.color(s.mat)), dark = [col[0] * 0.72, col[1] * 0.72, col[2] * 0.72, 1], metal = [0.35, 0.36, 0.38, 1], hingeAt = o.mirror ? 1 : -1;
    const B = (a0, a1, yb, yt, kk0, kk1, cl) => { if (a1 - a0 > 1e-4 && yt - yb > 1e-4) box(solid, w.a, g.u, g.n, a0, a1, kk0, kk1, yb, yt, cl || col); };
    const GL = (a0, a1, yb, yt, kk) => { if (a1 - a0 < 1e-3 || yt - yb < 1e-3) return; const P = (t, y) => [w.a[0] + g.u[0] * t + g.n[0] * kk, y + yo, -(w.a[1] + g.u[1] * t + g.n[1] * kk)], nn = [g.n[0], 0, -g.n[1]]; quad(glass, [P(a0, yb), P(a1, yb), P(a1, yt), P(a0, yt)], nn, GLASS); quad(glass, [P(a1, yb), P(a0, yb), P(a0, yt), P(a1, yt)], nn.map(x => -x), GLASS); };
    const handle = (a, yy, kk) => { B(a - 0.06, a + 0.06, yy - 0.01, yy + 0.01, kk - 0.03, kk + 0.03, metal); };
    // frame (dormant): jambs and head, plus a sill rail for windows
    B(s0, s0 + c, y0, y1, k0, k1); B(s1 - c, s1, y0, y1, k0, k1); B(s0, s1, y1 - c, y1, k0, k1);
    if (o.t === 'window') B(s0, s1, y0, y0 + c, k0, k1); else B(s0, s1, y0, y0 + 0.02, -g.h, g.h, rgba(A.lib.color('pierre')));
    const ix0 = s0 + c, ix1 = s1 - c, iy0 = o.t === 'window' ? y0 + c : y0 + 0.02, iy1 = y1 - c, lt = 0.04, lk0 = kc - lt / 2, lk1 = kc + lt / 2;
    if (o.t === 'door') { const kind = s.kind, des = s.design;
      // one leaf between a0 and a1 (free side = the one opposite to the hinge)
      const leaf = (a0, a1, hs, kk0, kk1) => { const kk = (kk0 + kk1) / 2, hw = 0.07, free = hs > 0 ? a0 : a1, handleX = free + (hs > 0 ? 0.09 : -0.09);
        if (des === 'pleine') B(a0, a1, iy0, iy1, kk0, kk1);
        else if (des === 'panneaux') { B(a0, a1, iy0, iy1, kk0, kk1); const cols = a1 - a0 > 0.7 ? 2 : 1, pw = (a1 - a0 - 0.2 - (cols - 1) * 0.08) / cols, hh = iy1 - iy0; for (let i = 0; i < cols; i++) { const x = a0 + 0.1 + i * (pw + 0.08); B(x, x + pw, iy0 + 0.12, iy0 + hh * 0.42, kk0 - 0.012, kk1 + 0.012, dark); B(x, x + pw, iy0 + hh * 0.48, iy1 - 0.12, kk0 - 0.012, kk1 + 0.012, dark); } }
        else if (des === 'persienne') { B(a0, a0 + hw, iy0, iy1, kk0, kk1); B(a1 - hw, a1, iy0, iy1, kk0, kk1); for (let y = iy0 + 0.05; y < iy1 - 0.06; y += 0.055) B(a0 + hw, a1 - hw, y, y + 0.025, kk0 - 0.012, kk1 + 0.012, dark); }
        else if (des === 'vitree') { const sp = iy0 + (iy1 - iy0) * 0.5; B(a0, a1, iy0, sp, kk0, kk1); B(a0, a0 + hw, sp, iy1, kk0, kk1); B(a1 - hw, a1, sp, iy1, kk0, kk1); B(a0 + hw, a1 - hw, iy1 - hw, iy1, kk0, kk1); B(a0 + hw, a1 - hw, sp, sp + hw, kk0, kk1); GL(a0 + hw, a1 - hw, sp + hw, iy1 - hw, kk); }
        else { B(a0, a0 + hw, iy0, iy1, kk0, kk1); B(a1 - hw, a1, iy0, iy1, kk0, kk1); B(a0 + hw, a1 - hw, iy1 - hw, iy1, kk0, kk1); B(a0 + hw, a1 - hw, iy0, iy0 + 0.12, kk0, kk1); GL(a0 + hw, a1 - hw, iy0 + 0.12, iy1 - hw, kk); }
        if (kind !== 'garage') handle(handleX, iy0 + 1.0, kk); };
      if (kind === 'double') { const m = (ix0 + ix1) / 2; leaf(ix0, m - 0.002, -1, lk0, lk1); leaf(m + 0.002, ix1, 1, lk0, lk1); }
      else if (kind === 'coulissante') { const m = (ix0 + ix1) / 2; leaf(ix0, m + 0.05, -1, lk0 - 0.03, lk1 - 0.03); leaf(m - 0.05, ix1, 1, lk0 + 0.03, lk1 + 0.03); }
      else if (kind === 'pliante') { const n = Math.max(4, Math.round((ix1 - ix0) / 0.2)), pw = (ix1 - ix0) / n; for (let i = 0; i < n; i++) { const a = ix0 + i * pw, off = i % 2 ? 0.015 : -0.015; B(a + 0.002, a + pw - 0.002, iy0, iy1, lk0 + off, lk1 + off); for (let y = iy0 + 0.1; y < iy1 - 0.1; y += 0.08) B(a + 0.01, a + pw - 0.01, y, y + 0.02, lk0 + off - 0.01, lk1 + off + 0.01, dark); } }
      else if (kind === 'garage') { const n = 4, dy = (iy1 - iy0) / n; for (let i = 0; i < n; i++) B(ix0, ix1, iy0 + i * dy + 0.004, iy0 + (i + 1) * dy - 0.004, lk0, lk1, i % 2 ? col : dark); }
      else if (kind === 'portefen') { const m = (ix0 + ix1) / 2, hw = 0.06; [[ix0, m - 0.002], [m + 0.002, ix1]].forEach(([a0, a1], i) => { B(a0, a0 + hw, iy0, iy1, lk0, lk1); B(a1 - hw, a1, iy0, iy1, lk0, lk1); B(a0 + hw, a1 - hw, iy1 - hw, iy1, lk0, lk1); B(a0 + hw, a1 - hw, iy0, iy0 + 0.12, lk0, lk1); GL(a0 + hw, a1 - hw, iy0 + 0.12, iy1 - hw, kc); handle(i ? a0 + 0.09 : a1 - 0.09, iy0 + 1.0, kc); }); }
      else leaf(ix0, ix1, hingeAt, lk0, lk1);
      st.doors = (st.doors || 0) + 1; return true; }
    // window: sashes with glazing, traverses, handles; sill stone
    const kind = s.kind, sw = 0.045, tr = Math.max(0, Math.min(4, s.trav || 0)), sash = (a0, a1, b0, b1, kk, hs) => { B(a0, a0 + sw, b0, b1, kk - 0.02, kk + 0.02); B(a1 - sw, a1, b0, b1, kk - 0.02, kk + 0.02); B(a0 + sw, a1 - sw, b1 - sw, b1, kk - 0.02, kk + 0.02); B(a0 + sw, a1 - sw, b0, b0 + sw, kk - 0.02, kk + 0.02);
      GL(a0 + sw, a1 - sw, b0 + sw, b1 - sw, kk); for (let i = 1; i <= tr; i++) { const yy = b0 + sw + (b1 - b0 - 2 * sw) * i / (tr + 1); B(a0 + sw, a1 - sw, yy - 0.01, yy + 0.01, kk - 0.015, kk + 0.015); } if (hs) handle(hs > 0 ? a1 - sw / 2 : a0 + sw / 2, (b0 + b1) / 2, kk); };
    if (kind === 'fixe') { B(ix0, ix1, iy0, iy0 + 0.02, kc - 0.015, kc + 0.015); B(ix0, ix1, iy1 - 0.02, iy1, kc - 0.015, kc + 0.015); B(ix0, ix0 + 0.02, iy0, iy1, kc - 0.015, kc + 0.015); B(ix1 - 0.02, ix1, iy0, iy1, kc - 0.015, kc + 0.015); GL(ix0 + 0.02, ix1 - 0.02, iy0 + 0.02, iy1 - 0.02, kc); for (let i = 1; i <= tr; i++) { const yy = iy0 + (iy1 - iy0) * i / (tr + 1); B(ix0, ix1, yy - 0.01, yy + 0.01, kc - 0.015, kc + 0.015); } }
    else if (kind === 'battant2') { const m = (ix0 + ix1) / 2; sash(ix0, m, iy0, iy1, kc, 0); sash(m, ix1, iy0, iy1, kc, 0); handle(m - 0.03, (iy0 + iy1) / 2, kc); handle(m + 0.03, (iy0 + iy1) / 2, kc); }
    else if (kind === 'coulissante') { const m = (ix0 + ix1) / 2; sash(ix0, m + 0.03, iy0, iy1, kc - 0.02, 0); sash(m - 0.03, ix1, iy0, iy1, kc + 0.02, 0); handle(m - 0.01, (iy0 + iy1) / 2, kc + 0.02); }
    else if (kind === 'guillotine') { const m = (iy0 + iy1) / 2; sash(ix0, ix1, iy0, m + 0.02, kc + 0.02, 0); sash(ix0, ix1, m - 0.02, iy1, kc - 0.02, 0); handle((ix0 + ix1) / 2, m, kc + 0.02); }
    else if (kind === 'jalousie') { for (let y = iy0 + 0.02; y < iy1 - 0.06; y += 0.075) B(ix0, ix1, y, y + 0.008, kc - 0.035, kc + 0.035, [0.62, 0.80, 0.92, 1]); B(ix0, ix0 + 0.02, iy0, iy1, kc - 0.035, kc + 0.035); B(ix1 - 0.02, ix1, iy0, iy1, kc - 0.035, kc + 0.035); }
    else sash(ix0, ix1, iy0, iy1, kc, o.mirror ? 1 : -1);
    if (s.appui !== false) B(s0 - 0.03, s1 + 0.03, y0 - 0.035, y0, -g.h, g.h + 0.04, rgba(A.lib.color('pierre')));
    st.windows = (st.windows || 0) + 1; st.panes++; return true; };

  // ---------- previews (elevation) for the library ----------
  const K = () => A.lib.svgk;
  const doorSVG = s => { const k = K(), W = 260, sc = Math.min(150 / Math.max(s.h, 1.5), 130 / Math.max(s.w, 0.7)), w = s.w * sc, h = s.h * sc, x = 130 - w / 2, y = 20, c = Math.max(3, s.cadre * sc), col = k.rgb(A.lib.color(s.mat)), dk = `rgba(0,0,0,.25)`; let b = k.R(x - 3, y - 3, w + 6, h + 3, '#d8cdb8', 'currentColor', 0.8) + k.R(x, y, w, h, '#0e1420', 'none');
    const leaf = (a0, a1) => { let t = ''; const hh = h - c; if (s.design === 'pleine') t += k.R(a0, y + c, a1 - a0, hh, col); else if (s.design === 'panneaux') { t += k.R(a0, y + c, a1 - a0, hh, col); const cols = a1 - a0 > 0.7 * sc ? 2 : 1, pw = (a1 - a0 - 16 - (cols - 1) * 6) / cols; for (let i = 0; i < cols; i++) { const px = a0 + 8 + i * (pw + 6); t += k.R(px, y + c + 8, pw, hh * 0.36, dk, '#00000055', 0.6) + k.R(px, y + c + hh * 0.46, pw, hh * 0.46, dk, '#00000055', 0.6); } }
      else if (s.design === 'persienne') { t += k.R(a0, y + c, a1 - a0, hh, col); for (let yy = y + c + 6; yy < y + h - 6; yy += 6) t += k.Ln(a0 + 5, yy, a1 - 5, yy + 2, '#00000066', 1); }
      else if (s.design === 'vitree') { t += k.R(a0, y + c, a1 - a0, hh, col) + k.R(a0 + 6, y + c + 6, a1 - a0 - 12, hh * 0.45, 'rgba(150,200,235,.55)', '#00000066', 0.8); }
      else t += k.R(a0, y + c, a1 - a0, hh, col) + k.R(a0 + 6, y + c + 6, a1 - a0 - 12, hh - 22, 'rgba(150,200,235,.55)', '#00000066', 0.8); return t; };
    if (s.kind === 'double' || s.kind === 'portefen') b += leaf(x + c, x + w / 2 - 1) + leaf(x + w / 2 + 1, x + w - c) + k.R(x + w / 2 - 4, y + h * 0.5, 2, 12, '#333', 'none') + k.R(x + w / 2 + 2, y + h * 0.5, 2, 12, '#333', 'none');
    else if (s.kind === 'coulissante') b += leaf(x + c, x + w / 2 + 6) + leaf(x + w / 2 - 6, x + w - c) + `<path d="M${x + w * 0.3},${y + h + 12} h${w * 0.4} m-6,-4 l6,4 l-6,4" fill="none" stroke="#e5b044" stroke-width="1.4"/>`;
    else if (s.kind === 'garage') { for (let i = 0; i < 4; i++) b += k.R(x + c, y + c + i * (h - c) / 4, w - 2 * c, (h - c) / 4 - 1, i % 2 ? col : dk); }
    else if (s.kind === 'pliante') { const n = Math.max(4, Math.round(s.w / 0.2)), pw = (w - 2 * c) / n; for (let i = 0; i < n; i++) b += k.R(x + c + i * pw, y + c, pw - 1, h - c, col) + k.Ln(x + c + i * pw + pw / 2, y + c + 4, x + c + i * pw + pw / 2, y + h - 4, '#00000055', 1); }
    else b += leaf(x + c, x + w - c) + k.R(x + w - c - 12, y + h * 0.5, 8, 4, '#333', 'none');
    b += k.dimH(x, x + w, y + h + 26, cm(s.w) + ' cm') + k.dimV(x - 12, y, y + h, cm(s.h) + ' cm') + k.T(130, y + h + 42, A.lib.mat(s.mat).n, 'middle', '#8fa0bb', 10); return k.svg(W, y + h + 52, b); };
  const winSVG = s => { const k = K(), W = 260, sc = Math.min(120 / Math.max(s.h, 1), 150 / Math.max(s.w, 0.6)), w = s.w * sc, h = s.h * sc, x = 130 - w / 2, y = 24, c = Math.max(3, s.cadre * sc), col = k.rgb(A.lib.color(s.mat)), gl = 'rgba(150,200,235,.55)', gy = y + h + s.sill * sc;
    let b = `<line x1="10" y1="${gy}" x2="250" y2="${gy}" stroke="currentColor" stroke-width="1.4"/>` + k.R(x - 2, y - 2, w + 4, h + 4, col, '#00000066', 1) + k.R(x + c, y + c, w - 2 * c, h - 2 * c, gl, '#00000066', 0.8);
    const tr = Math.max(0, Math.min(4, s.trav || 0)), ix = x + c, iw = w - 2 * c, iy = y + c, ih = h - 2 * c, bar = (a0, a1) => { let t = ''; for (let i = 1; i <= tr; i++) t += k.Ln(a0, iy + ih * i / (tr + 1), a1, iy + ih * i / (tr + 1), col, 2); return t; };
    if (s.kind === 'battant2') b += k.Ln(ix + iw / 2, iy, ix + iw / 2, iy + ih, col, 3) + bar(ix, ix + iw) + `<path d="M${ix},${iy} L${ix + iw / 2},${iy + ih / 2} L${ix},${iy + ih} M${ix + iw},${iy} L${ix + iw / 2},${iy + ih / 2} L${ix + iw},${iy + ih}" fill="none" stroke="#e5b044" stroke-width="1" stroke-dasharray="4 3"/>`;
    else if (s.kind === 'battant1' || s.kind === 'oscillo') b += bar(ix, ix + iw) + `<path d="M${ix},${iy} L${ix + iw},${iy + ih / 2} L${ix},${iy + ih}${s.kind === 'oscillo' ? ` M${ix},${iy + ih} L${ix + iw / 2},${iy} L${ix + iw},${iy + ih}` : ''}" fill="none" stroke="#e5b044" stroke-width="1" stroke-dasharray="4 3"/>`;
    else if (s.kind === 'coulissante') b += k.Ln(ix + iw / 2, iy, ix + iw / 2, iy + ih, col, 3) + bar(ix, ix + iw) + `<path d="M${ix + iw * 0.15},${iy + ih / 2} h${iw * 0.25} m-5,-4 l5,4 l-5,4" fill="none" stroke="#e5b044" stroke-width="1.4"/>`;
    else if (s.kind === 'guillotine') b += k.Ln(ix, iy + ih / 2, ix + iw, iy + ih / 2, col, 3) + bar(ix, ix + iw);
    else if (s.kind === 'jalousie') { for (let yy = iy + 3; yy < iy + ih - 2; yy += 7) b += k.Ln(ix, yy, ix + iw, yy + 3, col, 1.4); }
    else b += bar(ix, ix + iw);
    b += k.dimH(x, x + w, y - 10, cm(s.w) + ' cm') + k.dimV(x - 12, y, y + h, cm(s.h) + ' cm') + k.dimV(x - 12, y + h, gy, 'allège ' + cm(s.sill)) + k.T(130, gy + 16, 'haut (linteau) : ' + cm(s.sill + s.h) + ' cm', 'middle', '#8fa0bb', 10); return k.svg(W, gy + 26, b); };
  const archSVG = s => { const k = K(), g = X.archGeom({ ak: s.kind, w: s.w, hp: s.hp, ang: s.ang }), W = 260, sc = Math.min(140 / Math.max(g.h, 1.5), 170 / Math.max(s.w, 0.8)), w = s.w * sc, x = 130 - w / 2, base = 24 + g.h * sc; let d = `M${x},${base} L${x},${base - g.hp * sc}`; const N = 40; for (let i = 0; i <= N; i++) { const xx = -s.w / 2 + s.w * i / N; d += ` L${130 + xx * sc},${base - g.y(xx) * sc}`; } d += ` L${x + w},${base}`;
    let b = k.R(x - 14, 14, w + 28, g.h * sc + 10 + 14, '#d8cdb8', 'none') + `<path d="${d} Z" fill="#0e1420" stroke="currentColor" stroke-width="1.4"/><line x1="10" y1="${base}" x2="250" y2="${base}" stroke="currentColor" stroke-width="1.4"/>`;
    if (s.kind !== 'vide') b += `<line x1="${x}" y1="${base - g.hp * sc}" x2="${x + w}" y2="${base - g.hp * sc}" stroke="#e5b044" stroke-dasharray="4 3"/>` + k.T(x + w + 4, base - g.hp * sc + 4, 'naissance', 'start', '#e5b044', 9);
    b += k.dimH(x, x + w, base + 18, cm(s.w) + ' cm') + k.dimV(x - 18, base - g.h * sc, base, cm(g.h) + ' cm') + k.T(130, base + 34, s.kind === 'vide' ? 'Vide rectangulaire' : `R = ${cm(g.R)} cm · flèche ${cm(g.f)} cm · ${Math.round(g.angle)}°`, 'middle', '#8fa0bb', 10); return k.svg(W, base + 42, b); };
  X.registerPreviews = () => { if (!A.lib || !A.lib.preview) return; A.lib.preview.door = doorSVG; A.lib.preview.window = winSVG; A.lib.preview.arch = archSVG; };
  X.registerPreviews();

  // ---------- properties of the selected opening (called by the Properties panel) ----------
  X.props = (box, it, field) => { if (it.t === 'claustra') return; const L = A.lib, fam = it.t, mk = (label, html, fn) => { const r = document.createElement('label'); r.className = 'row'; r.innerHTML = `<span>${label}</span>` + html; r.querySelector('select,input').onchange = e => fn(e.target); box.appendChild(r); return r; };
    const upd = fn => A.edit(d => { const x = d.items.find(i => i.id === it.id); fn(x); if (x.aln) X.align(d, x); });
    const opts = L.sec ? A.doc.lib.sec.filter(s => s.f === fam).map(s => `<option value="${s.id}"${s.id === it.ot ? ' selected' : ''}>${s.n.replace(/</g, '&lt;')}</option>`).join('') : '';
    mk('Type', `<select>${it.ot ? '' : '<option value="" selected>Libre</option>'}${opts}</select>`, t => { if (t.value) upd(x => { x.ot = t.value; X.apply(x, L.sec(t.value)); }); });
    if (it.t === 'arch') { const g = X.archGeom(it);
      box.appendChild(field('Largeur (m)', it.w, 0.05, (v, d) => { const x = d.items.find(i => i.id === it.id); x.w = v; x.h = X.archGeom(x).h; })); box.appendChild(field('Piédroits (m)', it.hp, 0.05, (v, d) => { const x = d.items.find(i => i.id === it.id); x.hp = v; x.h = X.archGeom(x).h; }));
      mk('Forme', `<select>${[['vide', 'Vide'], ['plein', 'Plein cintre'], ['segment', 'Segmentaire'], ['brise', 'Brisé']].map(([v, n]) => `<option value="${v}"${v === (it.ak || 'plein') ? ' selected' : ''}>${n}</option>`).join('')}</select>`, t => upd(x => { x.ak = t.value; x.h = X.archGeom(x).h; }));
      if ((it.ak || 'plein') === 'segment') box.appendChild(field('Angle d\'ouverture (°)', it.ang || 120, 5, (v, d) => { const x = d.items.find(i => i.id === it.id); x.ang = Math.max(20, Math.min(180, v)); x.h = X.archGeom(x).h; }, 20));
      box.appendChild(field('Allège (m)', it.sill || 0, 0.05, (v, d) => { d.items.find(i => i.id === it.id).sill = v; }, 0));
      const p = document.createElement('p'); p.className = 'muted'; p.textContent = it.ak === 'vide' ? `Vide de ${A.fmt(it.w)} × ${A.fmt(it.h)} m.` : `Rayon ${A.fmt(g.R)} m, flèche ${A.fmt(g.f)} m, hauteur totale ${A.fmt(g.h)} m.`; box.appendChild(p); }
    else { box.appendChild(field('Haut / linteau (m)', it.sill + it.h, 0.05, (v, d) => { const x = d.items.find(i => i.id === it.id); x.sill = Math.max(0, r3(v - x.h)); delete x.aln; }, 0.3));
      const lv = A.doc.items.find(i => i.id === it.wall); const lvi = lv && lv.lv ? lv.lv[0] : 0, lint = A.levelLint(lvi);
      mk('Haut sur le linteau du niveau', `<input type="checkbox"${it.aln ? ' checked' : ''}>`, t => upd(x => { if (t.checked) x.aln = true; else delete x.aln; })).title = `Aligne le haut de l'ouverture sur la hauteur de linteau du niveau (${A.fmt(lint)} m)`; }
    mk('Ouvre vers', `<select><option value="int"${!it.flip ? ' selected' : ''}>le côté du tracé (+)</option><option value="ext"${it.flip ? ' selected' : ''}>l'autre côté (−)</option></select>`, t => upd(x => { x.flip = t.value === 'ext'; }));
    const s = it.ot ? L.sec(it.ot) : null; if (s) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = s.n + ' · ' + L.mat(s.mat).n; box.appendChild(p); } };
})();
