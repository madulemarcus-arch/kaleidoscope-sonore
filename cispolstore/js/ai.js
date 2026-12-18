// CISPOL AI: five "assistants" that read the app's own data and write plain-language findings and advice.
// Everything is computed on the device: no data leaves it, works offline, nothing is stored (all derived at display time).
(() => {
  'use strict';
  const App = window.App, esc = App.esc;
  const VIEWS = [
    ['aifin', '💰', 'Assistant financier', 'Chiffre d\'affaires, bénéfice, encaissements, impayés'],
    ['aicom', '🤝', 'Assistant commercial', 'Meilleurs clients, clients à relancer, produits phares'],
    ['aiexp', '💸', 'Analyse des dépenses', 'Où part l\'argent, hausses, poids des dépenses'],
    ['aiprofit', '📈', 'Analyse des bénéfices', 'Marge par produit, ventes à perte, marge du mois'],
    ['airep', '📝', 'Rapports intelligents', 'Résumé du mois rédigé, prêt à envoyer'],
    ['aiask', '🗣️', 'Assistant questions', 'Posez une question, à l\'écrit ou à la voix'],
    ['aisubs', '📡', 'Abonnements et alertes', 'Échéances proches, sursis, abonnés coupés'],
    ['aistock', '📦', 'Stock intelligent', 'Jours de stock restants, quoi commander, stock dormant'],
    ['aidup', '🔁', 'Paiements en double', 'Paiements saisis deux fois à vérifier'],
    ['aiforecast', '🔮', 'Prévisions', 'Fin du mois, renouvellements, encaissements attendus']
  ];
  const $u = n => App.fmt(Math.round(n * 100) / 100, 'USD');
  const pct = (a, b) => b > 0.004 ? Math.round(a / b * 100) : 0;
  // month range k months back (0 = this month)
  const month = k => { const t = App.today(), d = new Date(+t.slice(0, 4), +t.slice(5, 7) - 1 - k, 1), e = new Date(d.getFullYear(), d.getMonth() + 1, 0); const p = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; return [p(d), p(e)]; };
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const mname = r => MONTHS[+r[0].slice(5, 7) - 1] + ' ' + r[0].slice(0, 4);
  const last = days => [App.addDays(App.today(), -days + 1), App.today()];
  const live = r => App.db.invoices.filter(i => App.live(i) && App.inRange(i.date, r));
  const val = i => App.usd(App.invAgreed(i), i.currency, i);
  const trend = (now, before) => { if (before <= 0.004) return now > 0.004 ? '<span class="pill ok">nouveau</span>' : ''; const d = Math.round((now - before) / before * 100); return `<span class="pill ${d >= 0 ? 'ok' : 'bad'}">${d >= 0 ? '▲ +' : '▼ '}${d} %</span>`; };
  const trendInv = (now, before) => { if (before <= 0.004) return ''; const d = Math.round((now - before) / before * 100); return `<span class="pill ${d <= 0 ? 'ok' : 'bad'}">${d >= 0 ? '▲ +' : '▼ '}${d} %</span>`; };
  const row = (l, v, extra = '') => `<div class="spread" style="margin:6px 0"><span>${l}</span><span><b>${v}</b> ${extra}</span></div>`;
  const card = (t, body) => `<div class="card" style="margin-bottom:10px"><b style="font-size:16px">${t}</b><div style="margin-top:6px">${body}</div></div>`;
  const tips = a => { const l = a.filter(Boolean); return l.length ? card('💡 Conseils', `<ul style="margin:4px 0;padding-left:20px;line-height:1.6">${l.map(x => `<li>${x}</li>`).join('')}</ul>`) : ''; };
  const hero = (t, s) => `<section class="hero"><div class="hero-top"><div><small>CISPOL AI · analyse faite sur votre appareil</small><div class="hero-date" style="text-transform:none">${t}</div></div></div><p style="margin:6px 0 0;opacity:.9">${s}</p></section>`;
  const empty = () => App.db.invoices.length ? '' : '<div class="empty">Pas encore assez de données : créez quelques factures pour que CISPOL AI puisse les analyser.</div>';
  const fin = r => App.finance(r);
  // unpaid invoices, oldest first
  const unpaid = () => App.db.invoices.filter(i => App.live(i) && App.invDue(i) > 0.004).map(i => ({ i, due: App.usd(App.invDue(i), i.currency, i), age: App.diff(i.date, App.today()) })).sort((a, b) => b.age - a.age);
  // goods sold over a period, grouped by product (or description)
  const products = r => {
    const m = {};
    live(r).forEach(i => i.lines.forEach(l => {
      if (/^(abonnement|installation)/i.test(l.desc)) return;
      const k = l.pid || l.desc.toLowerCase(), p = l.pid && App.prod(l.pid), x = m[k] = m[k] || { name: p ? p.name : l.desc, qty: 0, rev: 0, cost: 0 };
      x.qty += +l.qty || 0; x.rev += App.usd(l.qty * l.price, i.currency, i); x.cost += App.usd(l.qty * (l.cost || 0), i.currency, i);
    }));
    return Object.values(m);
  };
  const byClient = r => { const m = {}; live(r).forEach(i => { if (!i.clientId) return; const x = m[i.clientId] = m[i.clientId] || { c: App.client(i.clientId), n: 0, v: 0 }; x.n++; x.v += val(i); }); return Object.values(m).filter(x => x.c).sort((a, b) => b.v - a.v); };
  const expCats = r => { const m = {}; App.db.expenses.filter(e => App.inRange(e.date, r)).forEach(e => { const k = e.cat || 'Autre'; m[k] = (m[k] || 0) + App.usd(e.amount, e.currency, e); }); return m; };

  App.views.ai = () => ({
    title: 'CISPOL AI', back: 'more', nav: 'more',
    html: hero('🤖 CISPOL AI', 'Vos assistants lisent vos factures, paiements, dépenses et stock, et vous disent ce qui compte. Tout est calculé ici : rien ne quitte votre appareil.')
      + `<div class="list">${VIEWS.filter(([v]) => App.canView(v)).map(([v, ico, t, s]) => `<button class="item" data-act="go" data-v="${v}"><span class="ico avatar" style="background:linear-gradient(135deg,#6d28d9,#a78bfa)">${ico}</span><div class="grow"><b>${t}</b><small>${s}</small></div><span class="mut">›</span></button>`).join('')}</div>`
  });

  // ---------- Assistant financier ----------
  App.views.aifin = () => {
    const r0 = month(0), r1 = month(1), a = fin(r0), b = fin(r1), up = unpaid(), totDue = up.reduce((s, x) => s + x.due, 0);
    const cash = rr => App.db.payments.filter(p => App.inRange(p.date, rr)).reduce((s, p) => s + App.usd(p.amount, p.currency, p), 0);
    const in0 = cash(r0), in1 = cash(r1), old = up.filter(x => x.age > 30);
    return {
      title: 'Assistant financier', back: 'ai', nav: 'more',
      html: hero('💰 Assistant financier', `Situation de ${mname(r0)} comparée à ${mname(r1)}.`) + empty()
        + card('Ce mois', row('Chiffre d\'affaires', $u(a.ca), trend(a.ca, b.ca)) + row('Dépenses', $u(a.exp), trendInv(a.exp, b.exp)) + row('Bénéfice net', `<span class="${a.net < 0 ? 'bad' : 'ok'}">${$u(a.net)}</span>`, trend(a.net, b.net)) + row('Argent encaissé', $u(in0), trend(in0, in1)))
        + card('Impayés', row('Reste à encaisser', `<span class="${totDue > 0 ? 'bad' : 'ok'}">${$u(totDue)}</span>`) + row('Factures impayées', up.length) + row('Dont plus de 30 jours', old.length)
          + (up.length ? `<div class="list" style="margin-top:8px">${up.slice(0, 5).map(x => `<button class="item" data-act="go" data-v="invoice" data-id="${x.i.id}"><div class="grow"><b>${esc(App.cname(App.client(x.i.clientId)))}</b><small>${esc(x.i.number)} · il y a ${x.age} j</small></div><b class="bad">${$u(x.due)}</b></button>`).join('')}</div>` : ''))
        + tips([
          a.net < 0 && `Ce mois est en perte de ${$u(-a.net)} : les dépenses dépassent la marge. Regardez l'Analyse des dépenses.`,
          b.ca > 0 && a.ca < b.ca * 0.8 && `Le chiffre d'affaires est en baisse de ${100 - pct(a.ca, b.ca)} % par rapport au mois dernier.`,
          a.ca > 0 && totDue > a.ca * 0.3 && `Les impayés (${$u(totDue)}) représentent ${pct(totDue, a.ca)} % du chiffre d'affaires du mois : relancez en priorité les plus anciens.`,
          old.length && `${old.length} facture(s) impayée(s) depuis plus de 30 jours : passez par « Relances du jour ».`,
          a.ca > 0 && a.net >= 0 && `Marge nette du mois : ${pct(a.net, a.ca)} % du chiffre d'affaires.`
        ])
    };
  };

  // ---------- Assistant commercial ----------
  App.views.aicom = () => {
    const r90 = last(90), top = byClient(r90).slice(0, 5), prods = products(r90).sort((a, b) => b.rev - a.rev).slice(0, 5);
    const t = App.today();
    const lastBuy = {}; App.db.invoices.filter(App.live).forEach(i => { if (i.clientId && (!lastBuy[i.clientId] || i.date > lastBuy[i.clientId])) lastBuy[i.clientId] = i.date; });
    const sleeping = Object.entries(lastBuy).filter(([, d]) => App.diff(d, t) > 90).map(([id, d]) => ({ c: App.client(id), d })).filter(x => x.c).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 5);
    const soon = App.db.clients.map(c => ({ c, s: App.sub(c) })).filter(x => x.s && x.s.status === 'actif' && x.s.left <= 7);
    const lapsed = App.db.clients.map(c => ({ c, s: App.sub(c) })).filter(x => x.s && x.s.status !== 'actif');
    const cl = x => `<button class="item" data-act="go" data-v="client" data-id="${x.c.id}"><div class="grow"><b>${esc(App.cname(x.c))}</b><small>${x.sub}</small></div>${x.end || ''}</button>`;
    return {
      title: 'Assistant commercial', back: 'ai', nav: 'more',
      html: hero('🤝 Assistant commercial', 'Sur les 90 derniers jours : qui achète, quoi, et qui relancer.') + empty()
        + card('🏆 Meilleurs clients', top.length ? `<div class="list">${top.map(x => cl({ c: x.c, sub: x.n + ' facture(s)', end: `<b>${$u(x.v)}</b>` })).join('')}</div>` : '<p class="mut">Aucune vente sur la période.</p>')
        + card('📦 Produits phares', prods.length ? prods.map(p => row(esc(p.name) + ` <small class="mut">× ${App.nf(p.qty, 0)}</small>`, $u(p.rev))).join('') : '<p class="mut">Aucun produit vendu sur la période.</p>')
        + card('😴 Clients qui n\'achètent plus (plus de 90 jours)', sleeping.length ? `<div class="list">${sleeping.map(x => cl({ c: x.c, sub: 'Dernier achat le ' + App.fdate(x.d) })).join('')}</div>` : '<p class="mut">Tous vos clients ont acheté récemment. 👍</p>')
        + tips([
          soon.length && `${soon.length} abonnement(s) arrivent à échéance dans les 7 jours : prévenez-les avant la coupure.`,
          lapsed.length && `${lapsed.length} abonné(s) en sursis ou inactif(s) : une relance peut les faire revenir.`,
          sleeping.length && `Envoyez une offre aux clients qui n'achètent plus : ce sont des ventes faciles à retrouver.`,
          top.length > 1 && byClient(r90).length && `Vos 5 meilleurs clients font ${pct(top.reduce((s, x) => s + x.v, 0), byClient(r90).reduce((s, x) => s + x.v, 0))} % des ventes : soignez-les.`
        ])
    };
  };

  // ---------- Analyse des dépenses ----------
  App.views.aiexp = () => {
    const r0 = month(0), r1 = month(1), c0 = expCats(r0), c1 = expCats(r1), tot0 = Object.values(c0).reduce((a, b) => a + b, 0), tot1 = Object.values(c1).reduce((a, b) => a + b, 0), ca = fin(r0).ca;
    const cats = Object.keys({ ...c0, ...c1 }).map(k => ({ k, a: c0[k] || 0, b: c1[k] || 0 })).sort((x, y) => y.a - x.a);
    const rise = cats.filter(x => x.b > 0 && x.a > x.b * 1.25 && x.a - x.b > 5).sort((x, y) => (y.a - y.b) - (x.a - x.b));
    const big = App.db.expenses.filter(e => App.inRange(e.date, r0)).map(e => ({ e, v: App.usd(e.amount, e.currency, e) })).sort((a, b) => b.v - a.v).slice(0, 5);
    return {
      title: 'Analyse des dépenses', back: 'ai', nav: 'more',
      html: hero('💸 Analyse des dépenses', `Où part l'argent en ${mname(r0)}.`)
        + card('Total', row('Dépenses du mois', $u(tot0), trendInv(tot0, tot1)) + row('Mois dernier', $u(tot1)) + (ca > 0 ? row('Part du chiffre d\'affaires', pct(tot0, ca) + ' %') : ''))
        + card('Par catégorie', cats.length ? cats.map(x => `<div style="margin:8px 0"><div class="spread"><span>${esc(x.k)}</span><span><b>${$u(x.a)}</b> ${trendInv(x.a, x.b)}</span></div><div class="pbar2"><i style="width:${Math.min(100, pct(x.a, tot0 || 1))}%"></i></div></div>`).join('') : '<p class="mut">Aucune dépense enregistrée.</p>')
        + (big.length ? card('Plus grosses dépenses du mois', big.map(x => row(esc(x.e.label || x.e.cat || 'Dépense') + ` <small class="mut">${App.fdate(x.e.date)}</small>`, $u(x.v))).join('')) : '')
        + tips([
          rise.length && `Hausse nette : ${rise.slice(0, 3).map(x => `${esc(x.k)} (+${$u(x.a - x.b)})`).join(', ')} par rapport au mois dernier.`,
          ca > 0 && tot0 > ca * 0.5 && `Les dépenses absorbent ${pct(tot0, ca)} % du chiffre d'affaires : c'est élevé, cherchez ce qui peut être réduit.`,
          cats[0] && tot0 > 0 && pct(cats[0].a, tot0) >= 50 && `« ${esc(cats[0].k)} » représente à lui seul ${pct(cats[0].a, tot0)} % des dépenses du mois.`,
          !tot0 && 'Aucune dépense ce mois-ci : pensez à les saisir pour que le bénéfice soit juste.'
        ])
    };
  };

  // ---------- Analyse des bénéfices ----------
  App.views.aiprofit = () => {
    const r0 = month(0), a = fin(r0), r90 = last(90), ps = products(r90).filter(p => p.rev > 0).map(p => ({ ...p, m: p.rev - p.cost, mp: pct(p.rev - p.cost, p.rev) }));
    const best = ps.slice().sort((x, y) => y.m - x.m).slice(0, 5), loss = ps.filter(p => p.cost > 0 && p.m < 0), weak = ps.filter(p => p.cost > 0 && p.m >= 0 && p.mp < 10), nocost = ps.filter(p => !p.cost);
    return {
      title: 'Analyse des bénéfices', back: 'ai', nav: 'more',
      html: hero('📈 Analyse des bénéfices', `Ce qui rapporte vraiment, en ${mname(r0)} et sur 90 jours.`) + empty()
        + card('Ce mois', row('Chiffre d\'affaires', $u(a.ca)) + row('Coût des marchandises', $u(a.cost)) + row('Marge brute', $u(a.margin), a.ca > 0 ? `<small class="mut">${pct(a.margin, a.ca)} %</small>` : '') + row('Dépenses', $u(a.exp)) + row('Bénéfice net', `<span class="${a.net < 0 ? 'bad' : 'ok'}">${$u(a.net)}</span>`))
        + card('Produits qui rapportent le plus (90 jours)', best.length ? best.map(p => row(esc(p.name), $u(p.m), `<small class="mut">${p.mp} %</small>`)).join('') : '<p class="mut">Aucune vente sur la période.</p>')
        + tips([
          loss.length && `Vendu à perte : ${loss.slice(0, 3).map(p => `${esc(p.name)} (${$u(p.m)})`).join(', ')}. Vérifiez le prix ou le coût d'achat.`,
          weak.length && `Marge faible (moins de 10 %) : ${weak.slice(0, 3).map(p => esc(p.name)).join(', ')}.`,
          nocost.length && `${nocost.length} produit(s) vendu(s) sans coût d'achat enregistré : leur marge est surestimée. Renseignez le coût dans le stock.`,
          best[0] && `Votre meilleur produit est « ${esc(best[0].name)} » : ${$u(best[0].m)} de marge en 90 jours.`
        ])
    };
  };

  // ---------- Rapports intelligents ----------
  App.aiReport = () => {
    const r0 = month(0), r1 = month(1), a = fin(r0), b = fin(r1), up = unpaid(), totDue = up.reduce((s, x) => s + x.due, 0), top = byClient(r0)[0], prod = products(r0).sort((x, y) => y.rev - x.rev)[0];
    const c0 = expCats(r0), topExp = Object.entries(c0).sort((x, y) => y[1] - x[1])[0], co = App.db.settings.company;
    const evo = (n, o) => o > 0.004 ? ` (${n >= o ? '+' : ''}${Math.round((n - o) / o * 100)} % par rapport à ${mname(r1)})` : '';
    const s = [
      `Rapport de ${mname(r0)}${co.name ? ' — ' + co.name : ''}`,
      '',
      `• Chiffre d'affaires : ${$u(a.ca)}${evo(a.ca, b.ca)}, sur ${a.inv.length} facture(s).`,
      `• Marge brute : ${$u(a.margin)}${a.ca > 0 ? ` (${pct(a.margin, a.ca)} %)` : ''}.`,
      `• Dépenses : ${$u(a.exp)}${topExp ? `, surtout « ${topExp[0]} » (${$u(topExp[1])})` : ''}.`,
      `• Bénéfice net : ${$u(a.net)}${a.net < 0 ? ' : le mois est en perte' : ''}.`,
      top ? `• Meilleur client : ${App.cname(top.c)} (${$u(top.v)}).` : '',
      prod ? `• Produit le plus vendu : ${prod.name} (${$u(prod.rev)}).` : '',
      `• Reste à encaisser : ${$u(totDue)} sur ${up.length} facture(s)${up.filter(x => x.age > 30).length ? `, dont ${up.filter(x => x.age > 30).length} de plus de 30 jours` : ''}.`,
      '',
      a.net < 0 ? 'À faire : réduire les dépenses et relancer les impayés.' : totDue > a.ca * 0.3 && a.ca > 0 ? 'À faire : relancer les impayés en priorité.' : 'Bonne continuation !'
    ];
    return s.filter((x, k) => x !== '' || k === 1 || k === s.length - 2).join('\n');
  };
  App.views.airep = () => {
    const txt = App.aiReport();
    return {
      title: 'Rapports intelligents', back: 'ai', nav: 'more',
      html: hero('📝 Rapport intelligent', 'Le résumé du mois, rédigé à partir de vos chiffres. Copiez-le ou envoyez-le.')
        + `<div class="card" style="margin-bottom:10px;white-space:pre-wrap;line-height:1.6" id="ai_rep">${esc(txt)}</div>`
        + `<div class="bar"><button class="btn" data-act="copy" data-t="${esc(txt)}">📋 Copier</button><a class="btn sec" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener" style="text-decoration:none">💬 WhatsApp</a>${App.canView('rapportmois') ? '<button class="btn sec" data-act="go" data-v="rapportmois">📑 Rapport mensuel détaillé</button>' : ''}</div>`
    };
  };
  // ---------- Abonnements et alertes d'expiration ----------
  const subs = () => App.db.clients.map(c => ({ c, s: App.sub(c) })).filter(x => x.s);
  App.aiSubs = () => { const l = subs(); return { soon: l.filter(x => x.s.status === 'actif' && x.s.left <= 7).sort((a, b) => a.s.left - b.s.left), grace: l.filter(x => x.s.status === 'sursis'), off: l.filter(x => x.s.status === 'inactif'), active: l.filter(x => x.s.status === 'actif') }; };
  App.views.aisubs = () => {
    const S = App.aiSubs(), li = (l, f) => l.length ? `<div class="list">${l.slice(0, 15).map(x => `<button class="item" data-act="go" data-v="client" data-id="${x.c.id}"><div class="grow"><b>${esc(App.cname(x.c))}</b><small>${f(x)}</small></div>${App.pill(x.s.status)}</button>`).join('')}</div>` : '<p class="mut">Aucun.</p>';
    return {
      title: 'Abonnements et alertes', back: 'ai', nav: 'more',
      html: hero('📡 Abonnements et alertes', `${S.active.length} abonnement(s) actif(s) sur ${subs().length}.`)
        + card(`⏰ Expirent dans les 7 jours (${S.soon.length})`, li(S.soon, x => x.s.left ? `Fin le ${App.fdate(x.s.end)} · dans ${x.s.left} j` : `Fin aujourd'hui (${App.fdate(x.s.end)})`))
        + card(`⚠️ En sursis (${S.grace.length})`, li(S.grace, x => `Coupure le ${App.fdate(x.s.gEnd)}`))
        + card(`⛔ Coupés / inactifs (${S.off.length})`, li(S.off, x => `Depuis le ${App.fdate(x.s.gEnd)}`))
        + tips([S.soon.length && `Prévenez les ${S.soon.length} abonné(s) dont l'abonnement finit cette semaine : « Relances du jour » prépare les messages.`, S.grace.length && `${S.grace.length} abonné(s) en sursis : sans paiement, ils seront coupés.`, S.off.length && `${S.off.length} ancien(s) abonné(s) coupé(s) : une offre de retour peut les faire revenir.`])
    };
  };

  // ---------- Gestion intelligente du stock ----------
  App.aiStock = () => {
    const r = last(90), sold = {};
    live(r).forEach(i => i.lines.forEach(l => { if (l.pid) sold[l.pid] = (sold[l.pid] || 0) + (+l.qty || 0); }));
    const lastSale = {}; App.db.invoices.filter(App.live).forEach(i => i.lines.forEach(l => { if (l.pid && (!lastSale[l.pid] || i.date > lastSale[l.pid])) lastSale[l.pid] = i.date; }));
    return App.db.products.filter(App.tracked).map(p => {
      const q = +p.qty || 0, perDay = (sold[p.id] || 0) / 90, days = perDay > 0 ? Math.floor(q / perDay) : Infinity, need = Math.max(0, Math.ceil(perDay * 30 - q), q <= (p.min || 0) && !perDay ? Math.max(1, (p.min || 0) - q + 1) : 0);
      return { p, q, sold: sold[p.id] || 0, perDay, days, need, last: lastSale[p.id] || '', value: q * (+p.cost || 0) };
    });
  };
  App.views.aistock = () => {
    const L = App.aiStock(), urgent = L.filter(x => x.need > 0 && (x.days <= 14 || x.q <= (x.p.min || 0))).sort((a, b) => a.days - b.days), dormant = L.filter(x => x.q > 0 && !x.sold).sort((a, b) => b.value - a.value), costs = App.can('costs');
    const dz = x => x.days === Infinity ? 'pas de vente' : x.days <= 0 ? '<b class="bad">épuisé</b>' : `${x.days} j de stock`;
    return {
      title: 'Stock intelligent', back: 'ai', nav: 'more',
      html: hero('📦 Stock intelligent', 'Calculé sur les ventes des 90 derniers jours.')
        + card(`🛒 À commander (${urgent.length})`, urgent.length ? urgent.map(x => row(esc(x.p.name) + ` <small class="mut">reste ${App.nf(x.q, 0)} · ${dz(x)}</small>`, `+${App.nf(x.need, 0)}`)).join('') + '<p class="mut" style="margin-top:6px">Quantité conseillée pour tenir 30 jours au rythme actuel.</p>' : '<p class="mut">Rien d\'urgent à commander. 👍</p>')
        + card('📊 Rythme des ventes', L.filter(x => x.sold).sort((a, b) => b.perDay - a.perDay).slice(0, 8).map(x => row(esc(x.p.name), `${App.nf(x.sold, 0)} en 90 j`, `<small class="mut">${dz(x)}</small>`)).join('') || '<p class="mut">Aucune vente de produit suivi en stock sur 90 jours.</p>')
        + card(`💤 Stock dormant (${dormant.length})`, dormant.length ? dormant.slice(0, 8).map(x => row(esc(x.p.name) + ` <small class="mut">${App.nf(x.q, 0)} en stock${x.last ? ' · dernière vente ' + App.fdate(x.last) : ' · jamais vendu'}</small>`, costs ? $u(x.value) : '')).join('') : '<p class="mut">Tout le stock se vend.</p>')
        + tips([urgent.length && `${urgent.length} produit(s) risquent la rupture : passez par « À commander » pour préparer le bon de commande.`, dormant.length && costs && `${$u(dormant.reduce((a, x) => a + x.value, 0))} immobilisés dans du stock qui ne s'est pas vendu depuis 90 jours : pensez à une promotion.`])
    };
  };

  // ---------- Paiements en double ----------
  App.aiDups = () => {
    const g = {}, out = [];
    App.db.payments.forEach(p => { const k = [p.invoiceId || '', p.clientId || '', Math.round(+p.amount * 100), p.currency].join('|'); (g[k] = g[k] || []).push(p); });
    Object.values(g).forEach(l => { if (l.length < 2) return; l.sort((a, b) => (a.date || '').localeCompare(b.date || '')); for (let k = 1; k < l.length; k++) if (App.diff(l[k - 1].date, l[k].date) <= 2) { const last = out[out.length - 1]; if (last && last.includes(l[k - 1])) last.push(l[k]); else out.push([l[k - 1], l[k]]); } });
    const byRef = {}; App.db.payments.filter(p => (p.ref || '').trim().length >= 4 && !/^livraison$/i.test(p.ref)).forEach(p => { const k = p.ref.trim().toLowerCase() + '|' + (p.mode || ''); (byRef[k] = byRef[k] || []).push(p); });
    Object.values(byRef).forEach(l => { if (l.length > 1 && !out.some(gr => l.every(p => gr.includes(p)))) out.push(l); });
    return out;
  };
  App.views.aidup = () => {
    const D = App.aiDups();
    return {
      title: 'Paiements en double', back: 'ai', nav: 'more',
      html: hero('🔁 Paiements en double', 'Même montant pour la même facture à moins de 2 jours d\'écart, ou même référence de transaction.')
        + (D.length ? D.map(gr => { const i = App.invoice(gr[0].invoiceId), c = App.client(gr[0].clientId || (i && i.clientId)); return card(`⚠️ ${esc(App.cname(c))}${i ? ' · ' + esc(i.number) : ''}`, gr.map(p => row(`${App.fdate(p.date)} · ${esc(p.mode || '')}${p.ref ? ' · réf. ' + esc(p.ref) : ''}`, App.fmt(p.amount, p.currency))).join('') + (i ? `<div class="bar" style="margin-top:6px"><button class="btn sm sec" data-act="go" data-v="invoice" data-id="${i.id}">Voir la facture</button></div>` : '')); }).join('')
          + tips(['Vérifiez chaque groupe : si le client n\'a payé qu\'une fois, supprimez le paiement en trop depuis la facture.']) : card('✅ Aucun doublon', '<p class="mut">Aucun paiement suspect trouvé.</p>'))
    };
  };

  // ---------- Prévisions simples ----------
  App.aiForecast = () => {
    const r0 = month(0), t = App.today(), day = +t.slice(8), dim = +r0[1].slice(8), mtd = fin([r0[0], t]).ca;
    const avg3 = [1, 2, 3].map(k => fin(month(k)).ca).reduce((a, b) => a + b, 0) / 3;
    const proj = day > 0 ? mtd / day * dim : 0;
    const ren = subs().filter(x => App.diff(t, x.s.end) >= 0 && App.diff(t, x.s.end) <= 30), renV = ren.reduce((a, x) => a + (+x.c.price || 0), 0);
    const due = unpaid().reduce((a, x) => a + x.due, 0), expAvg = [1, 2, 3].map(k => fin(month(k)).exp).reduce((a, b) => a + b, 0) / 3;
    return { mtd, proj, avg3, ren, renV, due, expAvg, day, dim };
  };
  App.views.aiforecast = () => {
    const F = App.aiForecast();
    return {
      title: 'Prévisions', back: 'ai', nav: 'more',
      html: hero('🔮 Prévisions simples', 'Estimations faites à partir de votre rythme actuel : ce ne sont pas des certitudes.') + empty()
        + card('Fin du mois', row(`Ventes à ce jour (${F.day}/${F.dim})`, $u(F.mtd)) + row('Estimation fin de mois', $u(F.proj), F.avg3 > 0 ? trend(F.proj, F.avg3) : '') + row('Moyenne des 3 derniers mois', $u(F.avg3)) + row('Dépenses habituelles (moyenne)', $u(F.expAvg)))
        + card('30 prochains jours', row('Renouvellements attendus', F.ren.length) + row('Valeur des renouvellements', $u(F.renV)) + row('Impayés à récupérer', $u(F.due)))
        + tips([F.avg3 > 0 && F.proj < F.avg3 * 0.85 && `Au rythme actuel, le mois finirait ${100 - pct(F.proj, F.avg3)} % sous votre moyenne : relancez les ventes.`, F.avg3 > 0 && F.proj > F.avg3 * 1.15 && `Bon rythme : le mois pourrait finir ${pct(F.proj, F.avg3) - 100} % au-dessus de la moyenne.`, F.ren.length && `${F.ren.length} renouvellement(s) dans 30 jours : relancez-les à temps pour encaisser ${$u(F.renV)}.`])
    };
  };

  // ---------- Assistant questions (local, written or spoken) ----------
  const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');
  const chat = [];
  const period = q => /aujourd|du jour|ce jour/.test(q) ? ['day', "aujourd'hui"] : /semaine/.test(q) ? ['week', 'cette semaine'] : /mois (dernier|passe|precedent)/.test(q) ? ['last', 'le mois dernier'] : /annee|\ban\b/.test(q) ? ['year', 'cette année'] : ['month', 'ce mois'];
  const rangeOf = k => k === 'last' ? month(1) : App.range(k);
  const GO = [['facture', 'invoices'], ['client', 'clients'], ['stock', 'stock'], ['depense', 'expenses'], ['relance', 'relances'], ['abonnement', 'subs'], ['livraison', 'livraisons'], ['rapport', 'reports'], ['parametre', 'settings'], ['finance', 'finance'], ['caisse', 'daily']];
  App.aiAnswer = raw => {
    const q = norm(raw).trim(), money = App.can('finance'), noFin = 'Votre profil n\'a pas accès aux chiffres financiers.';
    if (!q) return 'Posez votre question.';
    const nav = q.match(/^(ouvre|ouvrir|va a|aller a|affiche|montre)\s+(les |la |le |l )?(.*)$/);
    if (nav) { const hit = GO.find(([k]) => nav[3].includes(k)); if (hit && App.canView(hit[1])) { setTimeout(() => App.go(hit[1]), 400); return `J'ouvre ${hit[1] === 'subs' ? 'les abonnements' : '« ' + nav[3] + ' »'}.`; } }
    if (/^(aide|help|que sais|quoi demander|exemple)/.test(q)) return 'Exemples : « Combien j\'ai vendu ce mois ? », « Bénéfice du mois dernier », « Dépenses de la semaine », « Qui me doit de l\'argent ? », « Abonnements qui expirent », « Quoi commander ? », « Paiements en double », « Prévision fin du mois », « Cherche Marie », « Rapport du mois », « Ouvre les factures ».';
    const find = q.match(/(cherche|trouve|recherche|client|numero de)\s+(.{2,})$/);
    if (find && !/(meilleur|qui|combien)/.test(q)) {
      const k = norm(find[2]).replace(/^(le |la |les |client )/, '').trim(), d = k.replace(/\D/g, '');
      const res = App.db.clients.filter(c => norm(App.cname(c) + ' ' + (c.code || '')).includes(k) || (d.length >= 4 && String(c.phone || '').replace(/\D/g, '').includes(d))).slice(0, 5);
      return res.length ? { t: `${res.length} client(s) trouvé(s) :`, links: res.map(c => ['client', c.id, App.cname(c) + (c.phone ? ' · ' + c.phone : '') + (c.code ? ' · ' + c.code : '')]) } : `Aucun client ne correspond à « ${find[2]} ».`;
    }
    if (/benefice|profit|gagne|marge/.test(q)) { if (!money) return noFin; const [k, l] = period(q), f = fin(rangeOf(k)); return `Bénéfice net ${l} : ${$u(f.net)} (chiffre d'affaires ${$u(f.ca)}, marge brute ${$u(f.margin)}, dépenses ${$u(f.exp)}).`; }
    if (/depense|sorti|charges/.test(q)) { if (!money) return noFin; const [k, l] = period(q), r = rangeOf(k), c = expCats(r), tot = Object.values(c).reduce((a, b) => a + b, 0), top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return `Dépenses ${l} : ${$u(tot)}${top ? `, surtout « ${top[0]} » (${$u(top[1])})` : ''}.`; }
    if (/doit|impaye|encaisser|dette|credit/.test(q)) { if (!money) return noFin; const up = unpaid(); return up.length ? { t: `Reste à encaisser : ${$u(up.reduce((a, x) => a + x.due, 0))} sur ${up.length} facture(s). Les plus anciennes :`, links: up.slice(0, 5).map(x => ['invoice', x.i.id, `${App.cname(App.client(x.i.clientId))} · ${x.i.number} · ${$u(x.due)} · ${x.age} j`]) } : 'Personne ne vous doit d\'argent. 👍'; }
    if (/vend|chiffre|recette|\bca\b|vente/.test(q)) { if (!money) return noFin; const [k, l] = period(q), f = fin(rangeOf(k)); return `Chiffre d'affaires ${l} : ${$u(f.ca)} sur ${f.inv.length} facture(s).`; }
    if (/abonn|expir|renouvel|sursis|coupe/.test(q)) { const S = App.aiSubs(); return { t: `${S.soon.length} abonnement(s) expirent dans 7 jours, ${S.grace.length} en sursis, ${S.off.length} coupé(s).`, links: S.soon.concat(S.grace).slice(0, 6).map(x => ['client', x.c.id, `${App.cname(x.c)} · fin ${App.fdate(x.s.end)}`]) }; }
    if (/stock|commander|rupture|reapprovision/.test(q)) { const L = App.aiStock().filter(x => x.need > 0 && (x.days <= 14 || x.q <= (x.p.min || 0))); return L.length ? `À commander : ${L.slice(0, 6).map(x => `${x.p.name} (+${App.nf(x.need, 0)})`).join(', ')}.` : 'Rien d\'urgent à commander.'; }
    if (/double|doublon/.test(q)) { if (!money) return noFin; const D = App.aiDups(); return D.length ? `${D.length} groupe(s) de paiements à vérifier : ouvrez « Paiements en double ».` : 'Aucun paiement en double trouvé.'; }
    if (/prevision|prevoir|fin du mois|estimation/.test(q)) { if (!money) return noFin; const F = App.aiForecast(); return `Estimation fin de mois : ${$u(F.proj)} (moyenne habituelle ${$u(F.avg3)}). ${F.ren.length} renouvellement(s) attendus dans 30 jours (${$u(F.renV)}).`; }
    if (/meilleur client|top client/.test(q)) { if (!money) return noFin; const b = byClient(last(90))[0]; return b ? `Votre meilleur client sur 90 jours : ${App.cname(b.c)} (${$u(b.v)}).` : 'Pas encore de ventes sur 90 jours.'; }
    if (/rapport|resume|bilan/.test(q)) { if (!money) return noFin; return App.aiReport(); }
    if (/bonjour|salut|bonsoir/.test(q)) return 'Bonjour ! Demandez-moi par exemple « Combien j\'ai vendu ce mois ? » ou dites « aide ».';
    return 'Je n\'ai pas compris. Dites « aide » pour voir les questions possibles.';
  };
  const bubble = m => { if (typeof m.a === 'object') return `<div class="card" style="margin:6px 0 6px 0;max-width:92%">${esc(m.a.t)}<div class="list" style="margin-top:6px">${m.a.links.map(([v, id, l]) => `<button class="item" data-act="go" data-v="${v}" data-id="${id}"><div class="grow"><b>${esc(l)}</b></div><span class="mut">›</span></button>`).join('')}</div></div>`; return `<div class="card" style="margin:6px 0;max-width:92%;white-space:pre-wrap">${esc(m.a)}</div>`; };
  App.views.aiask = () => ({
    title: 'Assistant questions', back: 'ai', nav: 'more',
    html: hero('🗣️ Assistant questions', 'Écrivez ou dites votre question. Tout est calculé sur votre appareil, hors connexion.')
      + `<div id="ai_chat">${chat.length ? chat.map(m => `<div style="text-align:right"><span class="pill blue" style="display:inline-block;margin:8px 0 2px;white-space:normal;text-align:left">${esc(m.q)}</span></div>${bubble(m)}`).join('') : '<p class="mut">Dites « aide » pour voir des exemples.</p>'}</div>
       <form id="ai_form" class="bar" style="margin-top:10px" onsubmit="return false"><input id="ai_q" class="inp" style="flex:1;min-width:0" placeholder="Ex. : Combien j'ai vendu ce mois ?" autocomplete="off"><button type="button" class="btn sec" data-act="ai_mic" title="Parler">🎤</button><button type="submit" class="btn" data-act="ai_send">Envoyer</button></form>
       <div class="chips" style="flex-wrap:wrap;overflow:visible;margin-top:8px">${['Combien j\'ai vendu ce mois ?', 'Qui me doit de l\'argent ?', 'Abonnements qui expirent', 'Quoi commander ?', 'Prévision fin du mois'].map(x => `<button class="chip" data-act="ai_send" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>`
  });
  const ask = (q, spoken) => { q = String(q || '').trim(); if (!q) return; const a = App.aiAnswer(q); chat.push({ q, a }); if (chat.length > 30) chat.shift(); App.refresh(); setTimeout(() => { const e = document.getElementById('ai_q'); if (e) { e.scrollIntoView({ block: 'center' }); e.focus(); } }, 60);
    if (spoken && window.speechSynthesis && window.SpeechSynthesisUtterance) { try { const u = new SpeechSynthesisUtterance(typeof a === 'object' ? a.t : a); u.lang = 'fr-FR'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} } };
  App.actions.ai_send = d => { const e = document.getElementById('ai_q'); ask(d.q || (e && e.value)); };
  App.actions.ai_mic = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return App.toast('La reconnaissance vocale n\'est pas disponible sur ce navigateur');
    try { const r = new SR(); r.lang = 'fr-FR'; r.interimResults = false; r.maxAlternatives = 1; App.toast('🎤 Parlez…');
      r.onresult = ev => ask(ev.results[0][0].transcript, true); r.onerror = ev => App.toast(ev.error === 'network' ? 'Commande vocale : connexion nécessaire sur ce téléphone' : ev.error === 'not-allowed' ? 'Autorisez le micro pour l\'application' : 'Je n\'ai pas entendu, réessayez'); r.start(); } catch (e) { App.toast('Micro indisponible'); }
  };
  document.addEventListener('submit', e => { if (e.target && e.target.id === 'ai_form') { e.preventDefault(); App.actions.ai_send({}); } }, true);
})();
