// CISPOL AI: five "assistants" that read the app's own data and write plain-language findings and advice.
// Everything is computed on the device: no data leaves it, works offline, nothing is stored (all derived at display time).
(() => {
  'use strict';
  const App = window.App, esc = App.esc;
  const VIEWS = [
    ['aimorning', '☀️', 'Briefing du matin', 'Les choses à faire aujourd\'hui, sur un seul écran'],
    ['airisk', '🚨', 'Risque client', 'Bons payeurs, clients à surveiller, payé d\'avance seulement'],
    ['aichurn', '🔄', 'Fidélité et départs', 'Abonnés qui risquent de partir, taux de renouvellement'],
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
  // ---------- Open assistant: understands clients, invoices, products, counts, actions and "how to" questions ----------
  const STOP = new Set('les des une pour avec dans sur est son ses mon mes quel quelle quels quelles combien client clients facture factures abonnement abonnements abonne abonnes fiche voir montre affiche ouvre donne dis moi qui que quoi comment quand date fin prix stock produit produits paiement paiements numero telephone adresse doit reste mois jour semaine annee depuis dernier derniere dernieres derniers tout tous toute toutes cette celui ceux elle lui leur sont pas plus etat statut liste cherche trouve recherche nouvelle nouveau cree creer faire fais ajoute ajouter encaisse encaisser devis depense depenses livraison livraisons argent vendu vente ventes aujourd hui hier quoi commander rapport aide bonjour salut merci est-ce avoir quand reste combien'.split(' '));
  const esc2 = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hasW = (q, w) => new RegExp('(^|[^a-z0-9])' + esc2(w) + '($|[^a-z0-9])').test(q);
  const words = q => q.split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !STOP.has(w));
  const flat = s => norm(s).replace(/[^a-z0-9]/g, '');
  // clients named in the question: full name, code, phone, then a distinctive word of the name
  const findClients = q => {
    const C = App.db.clients;
    const full = C.filter(c => { const n = norm(App.cname(c)).trim(); return n.length >= 3 && hasW(q, n); });
    if (full.length) return full;
    const code = q.match(/\bcl-?\s?(\d{3,})\b/); if (code) { const r = C.filter(c => flat(c.code) === 'cl' + code[1]); if (r.length) return r; }
    const d = ((q.match(/\+?\d[\d\s.]{5,}\d/) || [''])[0]).replace(/\D/g, '');
    if (d.length >= 6) { const r = C.filter(c => [c.phone, c.phone2].some(p => { const x = String(p || '').replace(/\D/g, ''); return x.length >= 6 && (x.includes(d) || d.includes(x.slice(-9))); })); if (r.length) return r; }
    const W = words(q); if (!W.length) return [];
    let best = [], score = 0;
    C.forEach(c => { const tk = norm(App.cname(c)).split(/[^a-z0-9]+/).filter(t => t.length >= 3); const s = tk.filter(t => W.includes(t)).length; if (s > score) { score = s; best = [c]; } else if (s && s === score) best.push(c); });
    return best;
  };
  const findProducts = (q, loose) => {
    const P = App.db.products;
    const full = P.filter(p => { const n = norm(p.name).trim(); return n.length >= 3 && hasW(q, n); }).sort((a, b) => b.name.length - a.name.length);
    if (full.length || !loose) return full;
    const W = words(q); if (!W.length) return [];
    return P.filter(p => norm(p.name + ' ' + (p.ref || '')).split(/[^a-z0-9]+/).some(t => t.length >= 3 && W.includes(t)));
  };
  const findInvoice = q => {
    const I = App.db.invoices;
    const m = q.match(/\b(fac|pro|fp)\s?-?\s?(\d{4})\s?-?\s?(\d{1,5})\b/);
    if (m) { const k = m[1] + m[2] + m[3].padStart(4, '0'); const r = I.find(i => flat(i.number) === k) || I.find(i => flat(i.number).endsWith(m[2] + m[3].padStart(4, '0'))); if (r) return r; }
    const n = q.match(/facture\s*(n|no|numero|n°|#)?\s*(\d{1,5})\b/);
    if (n) { const tail = n[2].padStart(4, '0'), y = App.today().slice(0, 4); return I.find(i => flat(i.number) === 'fac' + y + tail) || I.slice().sort((a, b) => b.date.localeCompare(a.date)).find(i => flat(i.number).endsWith(tail)); }
    return null;
  };
  const invLbl = i => `${i.number} · ${App.fdate(i.date)} · ${App.fmt(App.invAgreed(i), i.currency)} · ${App.INV[App.invStatus(i)][0]}`;
  const seeInv = () => App.canView('invoice');
  const invInfo = i => {
    if (!seeInv()) return 'Votre profil n\'a pas accès aux factures.';
    const c = App.client(i.clientId), lines = (i.lines || []).slice(0, 6).map(l => `• ${App.nf(l.qty, 2)} × ${l.desc || (App.prod(l.pid) || {}).name || 'article'} : ${App.fmt(l.qty * l.price, i.currency)}`).join('\n');
    const t = `Facture ${i.number} du ${App.fdate(i.date)} · ${App.cname(c)}${i.type && App.invTypes[i.type] ? ' · ' + App.invTypes[i.type] : ''}\nTotal : ${App.fmt(App.invAgreed(i), i.currency)} · payé : ${App.fmt(App.invPaid(i), i.currency)} · reste : ${App.fmt(App.invDue(i), i.currency)} · ${App.INV[App.invStatus(i)][0]}${lines ? '\n' + lines : ''}${(i.lines || []).length > 6 ? `\n… et ${i.lines.length - 6} autre(s) ligne(s)` : ''}`;
    return { t, links: [['invoice', i.id, 'Ouvrir la facture ' + i.number]].concat(c ? [['client', c.id, 'Fiche de ' + App.cname(c)]] : []) };
  };
  const subTxt = c => {
    const s = App.sub(c);
    if (!s) return c.type === 'gere' ? `${App.cname(c)} n'a pas encore de date de début d'abonnement.` : `${App.cname(c)} n'a pas d'abonnement suivi (${App.typeName(c)}).`;
    const st = App.STATUS[s.status][0], when = s.status === 'actif' ? `se termine ${leftTxt(s.left)} (le ${App.fdate(s.end)})` : s.status === 'sursis' ? `en sursis, coupure ${leftTxt(s.left)} (le ${App.fdate(s.gEnd)})` : `coupé depuis le ${App.fdate(s.gEnd)}`;
    return `Abonnement de ${App.cname(c)} : ${st}, ${when}.\nForfait ${c.plan || '—'}${+c.price ? ' · ' + App.fmt(+c.price, 'USD') : ''} tous les ${s.days} j · début ${App.fdate(s.start)} · fin ${App.fdate(s.end)} · sursis jusqu'au ${App.fdate(s.gEnd)}${c.acc ? '\nCompte Starlink : ' + c.acc : ''}${c.slp && c.slp.due ? `\nPrélèvement Starlink le ${App.fdate(c.slp.due)}` : ''}`;
  };
  const cInvs = c => App.db.invoices.filter(i => i.clientId === c.id).sort((a, b) => b.date.localeCompare(a.date));
  const cDue = c => cInvs(c).filter(i => App.live(i) && App.invDue(i) > 0.004);
  const clientAnswer = (c, q) => {
    const fiche = ['client', c.id, 'Ouvrir la fiche de ' + App.cname(c)], N = App.cname(c);
    if (/abonn|expir|renouvel|sursis|coupe|forfait|fin de|actif|termine/.test(q)) return { t: subTxt(c), links: [fiche] };
    if (/telephone|numero|contact|adresse|appeler|joindre|whatsapp|habite|ou est|serie|kit|compte/.test(q)) {
      const L = [['Code', c.code], ['Type', App.typeName(c)], ['Téléphone', c.phone], ['Téléphone 2', c.phone2], ['Nom de l\'activation', c.actName ? c.actName + (c.actDoc || c.actRel ? ' (' + [c.actDoc, c.actRel].filter(Boolean).join(', ') + ')' : '') : ''], ['Adresse', [c.address, c.quarter, c.city].filter(Boolean).join(', ')], ['Lieu d\'installation', c.installAddr], ['Compte Starlink', c.acc], ['Kit', c.kit], ['N° de série', c.serial], ['Note', c.note]].filter(x => x[1]);
      return { t: `${N}\n` + L.map(x => `${x[0]} : ${x[1]}`).join('\n'), links: [fiche] };
    }
    if (!seeInv() && /facture|doit|reste|impaye|dette|paie|paye|verse|regle|achat|fonds|depot/.test(q)) return 'Votre profil n\'a pas accès aux factures de ce client.';
    if (/doit|reste|impaye|dette|solde|du\b/.test(q)) { const U = cDue(c), tot = U.reduce((a, i) => a + App.usd(App.invDue(i), i.currency, i), 0); return U.length ? { t: `${N} doit ${$u(tot)} sur ${U.length} facture(s) :`, links: U.slice(0, 6).map(i => ['invoice', i.id, `${i.number} · reste ${App.fmt(App.invDue(i), i.currency)} · ${App.diff(i.date, App.today())} j`]).concat([fiche]) } : { t: `${N} ne doit rien. 👍`, links: [fiche] }; }
    if (/paie|paye|verse|regle|encaiss|recu/.test(q)) { const P = App.db.payments.filter(p => p.clientId === c.id).sort((a, b) => b.date.localeCompare(a.date)); return P.length ? { t: `Paiements de ${N} (${P.length}) — le dernier le ${App.fdate(P[0].date)} :`, links: P.slice(0, 6).map(p => p.invoiceId ? ['invoice', p.invoiceId, `${App.fdate(p.date)} · ${App.fmt(p.amount, p.currency)} · ${p.mode || ''}`] : ['client', c.id, `${App.fdate(p.date)} · ${App.fmt(p.amount, p.currency)} · ${p.mode || ''}`]) } : { t: `Aucun paiement enregistré pour ${N}.`, links: [fiche] }; }
    if (/fonds|depot|attente/.test(q)) { const h = App.depHeldBy ? App.depHeldBy(c.id) : 0; return { t: h > 0.004 ? `${N} a ${$u(h)} en fonds en attente.` : `${N} n'a pas de fonds en attente.`, links: [fiche] }; }
    if (/livr/.test(q)) { const D = (App.db.deliveries || []).filter(d => d.clientId === c.id).sort((a, b) => (b.date || '').localeCompare(a.date || '')); return D.length ? { t: `Livraisons de ${N} :\n` + D.slice(0, 5).map(d => `• ${App.fdate(d.date)} · ${d.items || '—'} · ${d.status === 'done' ? 'livrée' : 'à livrer'}`).join('\n'), links: [['livraisons', '', 'Ouvrir les livraisons'], fiche] } : { t: `Aucune livraison pour ${N}.`, links: [fiche] }; }
    if (/facture|achat|achete|commande/.test(q)) { const I = cInvs(c); if (/derniere|recente/.test(q) && I[0]) return invInfo(I[0]); return I.length ? { t: `${I.length} facture(s) de ${N} :`, links: I.slice(0, 8).map(i => ['invoice', i.id, invLbl(i)]).concat([fiche]) } : { t: `${N} n'a pas encore de facture.`, links: [fiche] }; }
    // general summary of the client
    const s = App.sub(c), I = cInvs(c), U = cDue(c), P = App.db.payments.filter(p => p.clientId === c.id).sort((a, b) => b.date.localeCompare(a.date));
    const t = [`${N}${c.code ? ' · ' + c.code : ''} · ${App.typeName(c)}`, c.phone && `Téléphone : ${c.phone}`, s && `Abonnement : ${App.STATUS[s.status][0]} · fin ${App.fdate(s.end)}`, seeInv() && `Factures : ${I.length}${U.length ? ` · reste à payer ${$u(U.reduce((a, i) => a + App.usd(App.invDue(i), i.currency, i), 0))}` : ' · rien à payer'}`, seeInv() && P[0] && `Dernier paiement : ${App.fmt(P[0].amount, P[0].currency)} le ${App.fdate(P[0].date)}`].filter(Boolean).join('\n');
    return { t, links: [fiche].concat(seeInv() ? I.slice(0, 3).map(i => ['invoice', i.id, invLbl(i)]) : []) };
  };
  const prodAnswer = p => {
    const tr = App.tracked(p), cost = App.can('costs') && +p.cost ? ` · coût ${App.fmt(+p.cost, 'USD')} · marge ${App.fmt((+p.price || 0) - (+p.cost || 0), 'USD')}` : '';
    return { t: `${p.name}${p.cat ? ' (' + p.cat + ')' : ''}\nPrix : ${App.fmt(+p.price || 0, 'USD')}${cost}\n${tr ? `Stock : ${App.nf(+p.qty || 0, 2)} ${p.unit || ''}${p.min ? ` · alerte à ${p.min}` : ''}${p.qty <= 0 ? ' · ÉPUISÉ' : p.qty <= (p.min || 0) ? ' · stock bas' : ''}` : 'Pas de stock (service ou abonnement)'}`, links: [['product', p.id, 'Ouvrir ' + p.name]] };
  };
  const pick = (L, what, f) => ({ t: `Plusieurs ${what} correspondent, lequel ?`, links: L.slice(0, 8).map(f) });
  // views reachable by name ("ouvre …", "où sont …")
  const SCR = [['briefing', 'aimorning'], ['matin', 'aimorning'], ['proforma', 'invoices'], ['pro forma', 'invoices'], ['facture', 'invoices'], ['devis', 'quotes'], ['contrat', 'contracts'], ['lettre', 'letters'], ['paiement', 'payments'], ['encaissement', 'payments'], ['fonds', 'deposits'], ['depot', 'deposits'], ['du a starlink', 'starlink'], ['reverser', 'starlink'], ['e-mail', 'slmail'], ['email', 'slmail'], ['mail', 'slmail'], ['impaye', 'impayes'], ['relance', 'relances'], ['rappel', 'rappels'], ['abonnement', 'subs'], ['statistique', 'clientstats'], ['gros client', 'payeurs'], ['payeur', 'payeurs'], ['importer des clients', 'importc'], ['importer des factures', 'importf'], ['client', 'clients'], ['livraison', 'livraisons'], ['installation', 'installs'], ['technicien', 'technicians'], ['fournisseur', 'suppliers'], ['inventaire', 'inventory'], ['a commander', 'reorder'], ['bon de commande', 'reorder'], ['stock', 'stock'], ['produit', 'stock'], ['cloture', 'daily'], ['caisse', 'daily'], ['finance', 'finance'], ['depense', 'expenses'], ['rapport mensuel', 'rapportmois'], ['rapport du mois', 'rapportmois'], ['rapport', 'reports'], ['parametre', 'settings'], ['reglage', 'settings'], ['sauvegarde', 'settings'], ['journal', 'journal'], ['historique', 'journal'], ['utilisateur', 'users'], ['profil', 'profile'], ['part de', 'mine'], ['risque', 'airisk'], ['prevision', 'aiforecast'], ['fidelite', 'aichurn'], ['accueil', 'home'], ['ia', 'ai'], ['assistant', 'ai']];
  const viewOf = s => { const h = SCR.find(([k]) => hasW(s, k) || (k.length > 4 && s.includes(k))); return h && App.canView(h[1]) ? h[1] : null; };
  const HOW = [
    [/facture/, 'Pour créer une facture : Plus → Factures → « + Nouvelle facture » (ou le bouton 🧾 Facture sur la fiche du client). Vous pouvez aussi me dire « Nouvelle facture pour Marie ».', 'invoices'],
    [/pro ?forma/, 'Pour un pro forma : Plus → Factures → « 📋 Nouveau pro forma ». Il devient une vraie facture quand le client paie.', 'invoices'],
    [/devis/, 'Pour un devis : Plus → Devis → « + Nouveau devis », puis transformez-le en facture quand il est accepté.', 'quotes'],
    [/client/, 'Pour ajouter un client : Clients → « + Nouveau client ». Pour importer une liste : Plus → Importer des clients.', 'clients'],
    [/abonn|renouvel/, 'Pour renouveler un abonnement : ouvrez la fiche du client → 📡 Renouveler. Les échéances sont dans Plus → Abonnements.', 'subs'],
    [/paiement|encaiss|payer/, 'Pour enregistrer un paiement : ouvrez la facture → ajouter un paiement, ou Plus → Paiements.', 'payments'],
    [/depense/, 'Pour une dépense : Plus → Dépenses → « Nouvelle dépense ».', 'expenses'],
    [/livraison/, 'Pour une livraison : Plus → Livraisons → « Nouvelle livraison ».', 'livraisons'],
    [/contrat/, 'Pour un contrat : Plus → Contrats → « + Nouveau contrat ».', 'contracts'],
    [/lettre|mise en demeure|attestation/, 'Pour une lettre : Plus → Lettres → « + Nouvelle lettre ».', 'letters'],
    [/stock|produit/, 'Pour le stock : onglet Stock (ajouter un produit, entrée ou sortie de stock). Plus → Inventaire pour compter.', 'stock'],
    [/sauvegard|zip|export|restaur/, 'Pour sauvegarder ou restaurer : Plus → Paramètres → partie sauvegarde.', 'settings'],
    [/pin|mot de passe|code/, 'Pour changer le code PIN : Plus → Mon profil (ou Paramètres).', 'settings'],
    [/fonds|depot/, 'Pour un fonds en attente : Plus → Fonds en attente → « + Nouveau dépôt ».', 'deposits'],
    [/relance|rappel|whatsapp/, 'Pour relancer : Plus → Relances du jour, puis 💬 WhatsApp sur chaque client.', 'relances']];
  const ACTS = [[/client/, 'newclient', 'un nouveau client'], [/pro ?forma/, 'newpro', 'un pro forma'], [/facture/, 'newinv', 'une facture'], [/devis/, 'quote_new', 'un devis'], [/paiement|encaiss/, 'newpay', 'un paiement'], [/depense/, 'newexp', 'une dépense'], [/fonds|depot/, 'dep_new', 'un dépôt'], [/produit|article/, 'newprod', 'un produit']];
  const later = f => setTimeout(f, 450);
  const smart = q => {
    // 1. actions: "nouvelle facture pour Marie", "enregistre un paiement de Paul"
    if (/^(cree|creer|fais|faire|nouvelle|nouveau|nouvel|ajoute|ajouter|enregistre|enregistrer|etablis|prepare|encaisse)\b/.test(q)) {
      const a = ACTS.find(([re]) => re.test(q));
      if (a) {
        if (!App.guard(a[1]) || !App.actions[a[1]]) return 'Votre profil ne peut pas faire cette action.';
        const cl = a[1] === 'newclient' ? [] : findClients(q.replace(/\b(facture|devis|paiement|depense|depot|fonds|produit|nouvelle|nouveau|pour|de|du)\b/g, ' '));
        const c = cl.length === 1 ? cl[0] : null;
        later(() => App.actions[a[1]]({ cid: c ? c.id : '' }));
        return `J'ouvre le formulaire pour ${a[2]}${c ? ' de ' + App.cname(c) : ''}.`;
      }
    }
    // 2. "how to" questions
    if (/^(comment|ou (trouver|est|sont|se trouve|puis-je)|je veux|je voudrais|j aimerais|on fait comment|c est ou)/.test(q)) {
      const h = HOW.find(([re]) => re.test(q)); if (h) return App.canView(h[2]) ? { t: h[1], links: [[h[2], '', 'Y aller']] } : h[1];
      const v = viewOf(q); if (v) return { t: 'Voici l\'écran qui correspond :', links: [[v, '', 'Ouvrir']] };
    }
    // 3. navigation: "ouvre les devis"
    const nav = q.match(/^(ouvre|ouvrir|va a|va sur|aller a|affiche|montre|montre moi|emmene moi a)\s+(.*)$/);
    if (nav && !findInvoice(q)) { const v = viewOf(nav[2]); const cl = !v && findClients(nav[2]); if (v) { later(() => App.go(v)); return `J'ouvre « ${nav[2].replace(/^(les |la |le |l |mes )/, '')} ».`; } if (cl && cl.length === 1 && App.canView('client')) { later(() => App.go('client', { id: cl[0].id })); return `J'ouvre la fiche de ${App.cname(cl[0])}.`; } }
    // 4. an invoice number
    const inv = findInvoice(q); if (inv) return invInfo(inv);
    // 5. counts
    const cnt = q.match(/combien (de |d )\s*(clients?|abonnes?|factures?|produits?|articles?|livraisons?|devis|fournisseurs?|techniciens?|paiements?)/);
    if (cnt) {
      const k = cnt[2], D = App.db;
      if (/^client/.test(k)) { const g = D.clients.filter(c => c.type === 'gere').length; return `Vous avez ${D.clients.length} client(s), dont ${g} client(s) géré(s) avec abonnement.`; }
      if (/^abonne/.test(k)) { const S = D.clients.map(App.sub).filter(Boolean), n = st => S.filter(s => s.status === st).length; return `Abonnés : ${n('actif')} actif(s), ${n('sursis')} en sursis, ${n('inactif')} coupé(s) (${S.length} au total).`; }
      if (/^factur/.test(k)) { if (!seeInv()) return 'Votre profil n\'a pas accès aux factures.'; const [p, l] = period(q), L = D.invoices.filter(i => App.inRange(i.date, rangeOf(p))); return `${L.length} facture(s) ${l} (${D.invoices.length} au total).`; }
      if (/^(produit|article)/.test(k)) { const low = D.products.filter(p => App.tracked(p) && p.qty <= (p.min || 0)).length; return `${D.products.length} produit(s) dans le catalogue, dont ${low} en stock bas ou épuisé(s).`; }
      if (/^livraison/.test(k)) { const o = (D.deliveries || []).filter(d => d.status !== 'done').length; return `${o} livraison(s) à faire (${(D.deliveries || []).length} au total).`; }
      if (k === 'devis') { const o = (D.quotes || []).filter(x => x.status === 'open').length; return `${o} devis en cours (${(D.quotes || []).length} au total).`; }
      if (/^fournisseur/.test(k)) return `${D.suppliers.length} fournisseur(s).`;
      if (/^technicien/.test(k)) return `${D.technicians.length} technicien(s).`;
      if (/^paiement/.test(k)) { if (!seeInv()) return 'Votre profil n\'a pas accès aux paiements.'; const [p, l] = period(q), L = D.payments.filter(x => App.inRange(x.date, rangeOf(p))); return `${L.length} paiement(s) ${l}.`; }
    }
    // 6. lists of the day / latest
    if (/(dernieres|derniers|recentes) factures|factures (d aujourd|du jour|de la semaine|de ce mois|du mois)/.test(q) && !findClients(q).length) {
      if (!seeInv()) return 'Votre profil n\'a pas accès aux factures.';
      const lat = /dernier|recent/.test(q), [p, l] = period(q), L = App.db.invoices.filter(i => lat || App.inRange(i.date, rangeOf(p))).sort((a, b) => (b.date + (b.ts || 0)).localeCompare(a.date + (a.ts || 0)));
      return L.length ? { t: lat ? 'Les dernières factures :' : `${L.length} facture(s) ${l} :`, links: L.slice(0, 8).map(i => ['invoice', i.id, `${App.cname(App.client(i.clientId))} · ${invLbl(i)}`]) } : `Aucune facture ${l}.`;
    }
    if (/paiements? (d aujourd|du jour|de la semaine|de ce mois|du mois|recus)|(qui a|ont) paye/.test(q) && !findClients(q).length) {
      if (!seeInv()) return 'Votre profil n\'a pas accès aux paiements.';
      const [p, l] = period(q), L = App.db.payments.filter(x => App.inRange(x.date, rangeOf(p))).sort((a, b) => b.date.localeCompare(a.date)), tot = L.reduce((a, x) => a + App.usd(x.amount, x.currency, x), 0);
      return L.length ? { t: `${L.length} paiement(s) ${l} : ${$u(tot)}.`, links: L.slice(0, 8).map(x => [x.invoiceId ? 'invoice' : 'client', x.invoiceId || x.clientId, `${App.cname(App.client(x.clientId))} · ${App.fmt(x.amount, x.currency)} · ${App.fdate(x.date)}`]) } : `Aucun paiement ${l}.`;
    }
    if (/livraisons? (a faire|en cours|du jour|d aujourd|prevues)/.test(q) && App.canView('livraisons')) {
      const L = (App.db.deliveries || []).filter(d => d.status !== 'done').sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      return L.length ? { t: `${L.length} livraison(s) à faire :\n` + L.slice(0, 6).map(d => `• ${App.fdate(d.date)} · ${App.cname(App.client(d.clientId))} · ${d.items || '—'}`).join('\n'), links: [['livraisons', '', 'Ouvrir les livraisons']] } : 'Aucune livraison à faire.';
    }
    if (/devis (en cours|ouverts?|en attente)/.test(q) && App.canView('quotes')) { const L = (App.db.quotes || []).filter(x => x.status === 'open'); return { t: `${L.length} devis en cours.`, links: [['quotes', '', 'Ouvrir les devis']] }; }
    // 7. a client named in the question (subscription, invoices, debt, payments, contact…)
    const cl = findClients(q);
    if (cl.length === 1 && App.canView('client')) return clientAnswer(cl[0], q);
    if (cl.length > 1 && cl.length <= 12 && App.canView('client') && !/(meilleur|top)/.test(q)) return pick(cl, 'clients', c => ['client', c.id, App.cname(c) + (c.phone ? ' · ' + c.phone : '') + (c.code ? ' · ' + c.code : '')]);
    // 8. a product named in the question (price, stock)
    const pr = findProducts(q, /prix|stock|combien|reste|quantite|coute|vaut|tarif/.test(q));
    if (pr.length === 1 || (pr.length > 1 && hasW(q, norm(pr[0].name)))) return prodAnswer(pr[0]);
    if (pr.length > 1) return pick(pr, 'produits', p => ['product', p.id, `${p.name} · ${App.fmt(+p.price || 0, 'USD')}${App.tracked(p) ? ' · stock ' + App.nf(+p.qty || 0, 0) : ''}`]);
    return null;
  };
  // last resort: search every word in clients, products, invoices and screens
  const searchAll = q => {
    const W = words(q); if (!W.length) return null;
    const links = [];
    App.db.clients.filter(c => W.some(w => norm(App.cname(c) + ' ' + (c.code || '') + ' ' + (c.acc || '') + ' ' + (c.serial || '')).includes(w))).slice(0, 4).forEach(c => links.push(['client', c.id, '👤 ' + App.cname(c)]));
    App.db.products.filter(p => W.some(w => norm(p.name + ' ' + (p.ref || '')).includes(w))).slice(0, 3).forEach(p => links.push(['product', p.id, '📦 ' + p.name]));
    if (seeInv()) App.db.invoices.filter(i => W.some(w => flat(i.number).includes(w) || (i.lines || []).some(l => norm(l.desc).includes(w)))).slice(0, 3).forEach(i => links.push(['invoice', i.id, '🧾 ' + invLbl(i)]));
    const v = viewOf(q); if (v) links.push([v, '', '📂 Ouvrir l\'écran correspondant']);
    return links.length ? { t: 'Je n\'ai pas de réponse exacte, mais voici ce que j\'ai trouvé :', links: links.filter(l => l[0] !== 'client' || App.canView('client')) } : null;
  };
  App.aiAnswer = raw => {
    const q = norm(raw).trim(), money = App.can('finance'), noFin = 'Votre profil n\'a pas accès aux chiffres financiers.';
    if (!q) return 'Posez votre question.';
    if (/^(aide|help|que sais|quoi demander|exemple)/.test(q)) return 'Je réponds à toutes les questions sur l\'application. Exemples :\n• Clients : « Abonnement de Marie », « Combien doit Paul ? », « Factures de Alpha », « Téléphone de Jean », « Paiements de Marie »\n• Factures : « Facture FAC-2026-0012 », « Dernières factures », « Paiements du jour »\n• Argent : « Combien j\'ai vendu ce mois ? », « Bénéfice du mois dernier », « Qui me doit de l\'argent ? », « Dépenses de la semaine »\n• Stock : « Prix du Kit Mini », « Stock des routeurs », « Quoi commander ? »\n• Abonnés : « Abonnements qui expirent », « Combien d\'abonnés actifs ? », « Matériel des abonnés »\n• Gestion : « Combien j\'ai en caisse ? », « Devis à relancer », « Anomalies », « Sauvegarde », « Clôture du mois », « Objectif du mois », « Budget du mois », « Et si j\'augmente mes prix de 10 % ? », « Taux de change »\n• Équipe : « Commissions des techniciens », « Installations à faire », « Livraisons en retard », « Fournisseurs », « Prix d\'achat en hausse », « Écarts d\'inventaire », « Vendeur du mois », « Messages à envoyer », « Meilleur jour de vente », « Ventes à faire », « Dettes anciennes », « Prix conseillés », « Quand commander ? », « Rapport de la semaine », « Caisse du soir »\n• Publicité : « Mes campagnes rapportent ? », « Écris une pub Facebook », « D\'où viennent mes clients ? »\n• Actions : « Nouvelle facture pour Marie », « Nouveau client », « Ouvre les devis »\n• Aide : « Comment créer un devis ? », « Où sont les contrats ? »\n\nChaque assistant a aussi sa propre barre de questions : posez-y une question sur son domaine, ou « quoi de neuf ? » pour un résumé.';
    if (/\binstall/.test(q) && !/^(comment|ou )/.test(q) && !/technicien|commission|a faire|pas faites?|en attente|vendues?/.test(q) && App.canView('aiinst')) return App.aiInstAnswer(q);
    if (/\b(pub|pubs|publicite|campagne|annonce)s?\b|facebook|tiktok|instagram|marketing/.test(q) && !/^(comment|ou )/.test(q)) { if (/ecri|texte|redige|fais|propose|annonce/.test(q) && App.canView('aiadtext')) return { t: 'Choisissez le produit et le réseau dans « Textes de pub » : l\'annonce est écrite avec vos prix et votre numéro, prête à copier.\n\n' + App.aiAdText({ pid: '', ch: /tiktok/.test(q) ? 'TikTok' : /instagram/.test(q) ? 'Instagram' : /whatsapp/.test(q) ? 'WhatsApp' : 'Facebook', promo: '' }).texts[0], links: [['aiadtext', '', 'Ouvrir Textes de pub']] };
      if (App.canView('aiads')) { const K = App.aiAds(); return { t: (K.C.length ? `${K.C.length} campagne(s).` + (K.best && money ? ` La meilleure : « ${K.best.name} », ${App.nf(K.best.roi, 1)} $ de ventes pour 1 $ dépensé.` : '') : 'Aucune campagne enregistrée.') + (K.total ? `\nNouveaux clients sur 90 jours : ${K.CH.map(x => `${x.k || 'non renseigné'} ${x.n}`).join(', ')}.` : ''), links: [['aiads', '', 'Ouvrir Publicité']] }; } }
    if (/ventes? a faire|a qui (vendre|proposer)|clients? a (relancer pour|recontacter)|proposer (l )?abonnement|anciens? clients?/.test(q) && App.canView('aiupsell')) { const K = App.aiUpsell(); return { t: K.L.length ? `${K.L.length} client(s) à qui proposer quelque chose : ${K.abo.length} pour l'abonnement géré, ${K.back.length} anciens abonnés, ${K.old.length} clients qui ne reviennent plus.` : 'Aucune vente à proposer pour l\'instant.', links: [['aiupsell', '', 'Ouvrir Ventes à faire']] }; }
    if (/prix conseille|quel prix|a perte|marge (trop )?faible|augmenter (le|mes) prix de/.test(q) && App.canView('aiprice')) { if (!App.can('costs')) return noFin; const K = App.aiPrice(); return { t: `Marge visée : ${K.target} %.` + (K.loss.length ? `\nVendus à perte : ${K.loss.map(x => x.p.name).join(', ')}.` : '') + (K.low.length ? `\nMarge trop faible : ${K.low.map(x => `${x.p.name} (${x.m} %, conseillé ${$u(x.sug)})`).slice(0, 4).join(', ')}.` : '') + (!K.loss.length && !K.low.length ? '\nTous les prix couvrent bien leur coût. 👍' : ''), links: [['aiprice', '', 'Prix conseillés']] }; }
    if (/caisse du soir|fin de (la )?journee|cloture (de la|du) jour|bilan du jour/.test(q) && App.canView('aieve')) { if (!money) return noFin; const K = App.aiEve(); return { t: `Aujourd'hui : ${K.inv.length} facture(s), ${$u(K.sold)} vendus, ${$u(K.cin)} encaissés.` + (K.unpaidI.length ? `\nReste à encaisser sur les ventes du jour : ${$u(K.unpaidV)}.` : '') + (K.closing ? '\nJournée clôturée.' : '\nJournée pas encore clôturée.'), links: [['aieve', '', 'Caisse du soir']] }; }
    if (/dettes? (anciennes?|de plus)|plus de (60|90) jours|vieilles? dettes?|creances?/.test(q) && App.canView('aiaging')) { if (!money) return noFin; const K = App.aiAging(); return { t: K.tot ? `${$u(K.tot)} à encaisser :\n` + K.B.map(b => `• ${b.l} : ${$u(b.v)}`).join('\n') : 'Aucune facture impayée. 👍', links: [['aiaging', '', 'Dettes anciennes']] }; }
    if (/(rapport|resume|bilan) de la semaine|cette semaine|semaine derniere/.test(q) && App.canView('aiweek')) return { t: App.aiWeek().txt, links: [['aiweek', '', 'Rapport de la semaine']] };
    if (/quand commander|calendrier de commande|date de commande|rupture/.test(q) && App.canView('aiorder')) { const K = App.aiOrder(); return { t: K.L.length ? (K.now.length ? `À commander aujourd'hui : ${K.now.map(x => `${x.p.name} (${x.qty})`).join(', ')}.` : 'Rien à commander aujourd\'hui.') + (K.soon.length ? `\nDans les 2 semaines : ${K.soon.map(x => `${x.p.name} le ${App.fdate(x.by)}`).join(', ')}.` : '') : 'Pas encore assez de ventes pour prévoir les commandes.', links: [['aiorder', '', 'Calendrier de commande']] }; }
    if (/budget/.test(q) && !/^comment/.test(q) && App.canView('aibudget')) { if (!money) return noFin; const K = App.aiBudget(); return { t: !K.set.length ? `Aucun budget fixé. Dépenses de ${mname(K.r)} : ${$u(K.tot)}.` : `Budget de ${mname(K.r)} : ${$u(K.tot)} dépensés sur ${$u(K.totB)}.` + (K.over.length ? `\nDépassé : ${K.over.map(x => `${x.k} (${$u(x.s)} / ${$u(x.b)})`).join(', ')}.` : '') + (K.near.length ? `\nBientôt atteint : ${K.near.map(x => `${x.k} ${x.pc} %`).join(', ')}.` : '') + (!K.over.length && !K.near.length ? '\nTout est dans le budget. 👍' : ''), links: [['aibudget', '', 'Ouvrir le budget']] }; }
    { const m = q.match(/^(et )?si (j |on )?(augmente|baisse|monte|diminue)[a-z]* (mes |les |le )?prix (de )?(-?\d+(?:[.,]\d+)?) ?(%|pour ?cent)/); if (m && App.canView('aisim')) { if (!money) return noFin; const p = (/baisse|diminue/.test(m[3]) ? -1 : 1) * parseFloat(m[6].replace(',', '.')), S = App.aiSim({ pid: '*', pct: p }); return { t: `Si vous ${p >= 0 ? 'augmentez' : 'baissez'} tous vos prix de ${Math.abs(p)} % (et vendez autant) : bénéfice d'environ ${$u(S.net)} par mois au lieu de ${$u(S.B.net)}, soit ${S.diff >= 0 ? '+' : ''}${$u(S.diff)} par mois.`, links: [['aisim', '', 'Ouvrir la simulation']] }; } }
    if (/simulat|et si /.test(q) && App.canView('aisim')) return { t: 'Ouvrez « Et si… ? » : changez un prix, les ventes, les abonnés ou une dépense, et voyez l\'effet sur le bénéfice du mois. Exemple : « Et si j\'augmente mes prix de 10 % ? »', links: [['aisim', '', 'Ouvrir la simulation']] };
    if (/messages? (a envoyer|prets?|whatsapp|du jour)|qui (dois je|faut il) (contacter|relancer|appeler)|a qui (ecrire|envoyer)/.test(q) && App.canView('aimsg')) { const M = App.aiMsgs().filter(x => !x.sent); return { t: M.length ? `${M.length} message(s) WhatsApp prêts :\n` + M.slice(0, 6).map(x => `• ${x.name || App.cname(x.c)} : ${x.what}`).join('\n') : 'Aucun message à envoyer aujourd\'hui. 👍', links: [['aimsg', '', 'Ouvrir les messages prêts']] }; }
    if (/ecarts? d inventaire|pertes? (de|du|en) stock|\bvols?\b|manquants?|disparu|resultats? (de l|des) inventaire/.test(q) && !/^(comment|ou |ouvr|nouve|fai)/.test(q) && App.canView('aidrift')) { const K = App.aiDrift(), c = App.can('costs'); return { t: !K.C.length ? 'Aucun inventaire terminé sur 12 mois : faites un comptage du stock pour repérer les pertes.' : K.loss.length ? `${K.loss.length} produit(s) manquant(s) au comptage sur 12 mois${c ? ` (${$u(K.value)})` : ''} :\n` + K.loss.slice(0, 5).map(x => `• ${x.p.name} : −${App.nf(x.lossQ, 0)}${x.nL >= 2 ? ` (${x.nL} fois)` : ''}`).join('\n') : 'Aucun manquant aux inventaires. 👍', links: [['aidrift', '', 'Écarts d\'inventaire']] }; }
    if (/meilleurs? (jour|moment|heure|mois)( de (la )?vente)?$|meilleurs? (jour|moment|heure) (pour|de) vend|quel jour (je|on) vend|heure de pointe|tendance/.test(q) && App.canView('aitrend')) { const K = App.aiTrend(); return { t: !K.n ? 'Pas encore assez de ventes pour voir des tendances.' : [K.bestD && `Meilleur jour : le ${K.bestD.n} (${K.bestD.c} vente(s) en 6 mois).`, K.worstD && K.worstD !== K.bestD && `Jour le plus calme : le ${K.worstD.n}.`, K.bestH && `Heure de pointe : ${K.bestH.h} h – ${K.bestH.h + 1} h.`, money && K.up !== null && `3 derniers mois : ${K.up >= 0 ? '+' : ''}${K.up} % par rapport aux 3 précédents.`].filter(Boolean).join('\n'), links: [['aitrend', '', 'Ouvrir les tendances']] }; }
    if (/vendeur du mois|meilleur vendeur|equipe|qui (a|vend) (le )?plus|remises? (accordees|des vendeurs)/.test(q) && App.canView('aiteam')) { const K = App.aiTeam(); return { t: !K.multi ? 'Un seul profil utilise l\'application : créez un profil par personne pour suivre chacun.' : K.best ? `Vendeur du mois : ${K.best.name}, ${$u(K.best.sales)} sur ${K.best.n} facture(s).\n` + K.L.slice(0, 5).map(x => `• ${x.name} : ${$u(x.sales)}${x.nd ? `, remises ${$u(x.disc)}` : ''}`).join('\n') : 'Aucune vente enregistrée par les profils sur 30 jours.', links: [['aiteam', '', 'Ouvrir Équipe']] }; }
    if (/caisse|tresorerie|argent disponible|combien (j ai|il y a) en|ecart/.test(q) && !/comment|ouvre/.test(q) && App.canView('aicash')) { if (!money) return noFin; const K = App.aiCash(); return { t: `${K.cash ? `Caisse estimée : ${cur2(K.cash.e)} (comptée le ${App.fdate(K.cash.base.date)}).` : 'La caisse n\'a jamais été comptée.'} ${K.gaps.length ? K.gaps.length + ' écart(s) en 30 jours.' : 'Aucun écart en 30 jours.'}\nÀ payer : Starlink ${$u(K.sl)}, fonds en attente ${$u(K.dep)}. À recevoir : ${$u(K.inSubs + K.due)}.`, links: [['aicash', '', 'Ouvrir Caisse et trésorerie']] }; }
    if (/(devis|pro ?forma).*(relanc|reponse|attente|ouvert)|relanc.*(devis|pro ?forma)/.test(q) && App.canView('aiquotes')) { const D = App.aiQuotes(); return D.all.length ? { t: `${D.all.length} devis / pro forma en attente (${$u(D.tot)}), ${D.late.length} à relancer :`, links: D.all.slice(0, 6).map(x => ['aiquotes', '', `${x.name} · ${x.no} · ${$u(x.tot)} · ${x.age} j`]) } : 'Aucun devis ni pro forma en attente.'; }
    if (/anomali|suspect|controle|fraude|bizarre|anormal/.test(q) && App.canView('aicheck')) { const K = App.aiCheck(); return { t: K.n ? `${K.n} point(s) à vérifier : ${[K.dups.length && K.dups.length + ' doublon(s)', K.below.length && K.below.length + ' vente(s) sous le coût', K.disc.length && K.disc.length + ' grosse(s) remise(s)', K.delivered.length && K.delivered.length + ' livrée(s) non payée(s)', K.dels.length && K.dels.length + ' suppression(s)', K.night.length && K.night.length + ' action(s) de nuit', K.fails.length && K.fails.length + ' mauvais code(s)'].filter(Boolean).join(', ')}.` : 'Rien d\'anormal trouvé. 👍', links: [['aicheck', '', 'Ouvrir Contrôle et anomalies']] }; }
    if (/materiel des abonnes|numero de serie|n de serie|sans serie|sans compte starlink|kits? (des|chez les) abonnes/.test(q) && App.canView('aigear')) { const K = App.aiGear(); return { t: `${K.G.length} abonné(s) : ${K.noAcc.length} sans compte Starlink, ${K.noSer.length} sans n° de série${K.dup.length ? `, ${K.dup.length} n° de série en double` : ''}.`, links: [['aigear', '', 'Ouvrir Matériel des abonnés']] }; }
    if (/securite|sauvegarde|backup/.test(q) && !/^(comment|ou )/.test(q)) { const S = App.aiSecurity(); return S.length ? { t: 'À faire pour la sécurité :\n' + S.map(x => `• ${x.t} : ${x.d}`).join('\n'), links: S.filter(x => App.canView(x.v)).slice(0, 3).map(x => [x.v, '', x.t]) } : 'Sécurité et sauvegarde : tout est en ordre. 👍'; }
    if (/cloture du mois|cloturer le mois|fermer le mois|fin de mois.*(verif|pret)/.test(q) && App.canView('aiclose')) { const K = App.aiClose(0); return { t: `Clôture de ${mname(K.r)} : ${K.done} sur ${K.items.length} points en ordre.\n` + K.items.filter(x => !x.ok).map(x => `• ${x.t} : ${x.d}`).join('\n'), links: [['aiclose', '', 'Ouvrir la clôture du mois']] }; }
    if (/objectif/.test(q) && !/^comment/.test(q) && App.canView('aigoal')) { if (!money) return noFin; const G = App.aiGoal(), s = G.sales, b = G.subs; return { t: !s && !b ? `Aucun objectif fixé pour ${mname(G.r)}. Chiffre d'affaires réalisé : ${$u(G.real)}.` : [s && (s.done ? `Objectif de chiffre d'affaires atteint : ${$u(s.now)} sur ${$u(s.g)}. Bravo !` : `Chiffre d'affaires : ${$u(s.now)} sur ${$u(s.g)} (${s.pc} %). Il faut ${$u(s.perDay)} par jour pendant ${G.left} jour(s) ; à ce rythme : ${$u(s.proj)}.`), b && `Nouveaux abonnés : ${b.now} sur ${b.g}${b.done ? ' : atteint !' : ''}.`].filter(Boolean).join('\n'), links: [['aigoal', '', 'Objectifs du mois']] }; }
    if (/technicien|commission|installations? (a faire|pas faites?|en attente|vendues?)/.test(q) && !/^(comment|ou )/.test(q) && App.canView('aitech')) { const K = App.aiTech(), top = K.L.filter(x => x.n90)[0]; return { t: [`${K.monthN} installation(s) ce mois.`, K.todo.length ? `${K.todo.length} installation(s) vendue(s) pas encore faite(s) : ${K.todo.slice(0, 3).map(x => App.cname(x.c)).join(', ')}.` : 'Aucune installation vendue en attente.', money && K.due > 0.004 && `Commissions à payer : ${$u(K.due)} (${K.L.filter(x => x.due > 0.004).map(x => `${x.x.name} ${$u(x.due)}`).join(', ')}).`, top && `Le plus actif : ${top.x.name} (${top.n90} en 90 jours).`].filter(Boolean).join('\n'), links: [['aitech', '', 'Techniciens et installations']] }; }
    if (/fournisseur|prix d achat|cout d achat|achete plus cher/.test(q) && !/^(comment|ou |nouve|ajoute|cree)/.test(q) && App.canView('aisupply')) { if (!App.can('costs')) return noFin; const K = App.aiSupply(); return { t: [K.up.length ? `${K.up.length} produit(s) coûtent plus cher à l'achat : ${K.up.slice(0, 3).map(x => `${x.p.name} +${x.d} %`).join(', ')}.` : 'Aucune hausse de prix d\'achat sur 12 mois.', K.sups[0] && `Premier fournisseur : ${K.sups[0].name} (${K.sups[0].pc} % des achats, ${$u(K.sups[0].v)}).`].filter(Boolean).join('\n'), links: [['aisupply', '', 'Fournisseurs et prix d\'achat']] }; }
    if (/^(le )?taux( de change| du jour| du dollar)?\s*\??$|quel (est le )?taux( de change| du jour| du dollar)?\s*\??$|taux de change|taux du dollar|cours du dollar/.test(q) && !/^(comment|ou )/.test(q)) { const K = App.aiRate(); return { t: `1 $ = ${App.nf(K.rate, 0)} CDF${K.age === null ? ' (taux par défaut, jamais saisi)' : K.age === 0 ? ', mis à jour aujourd\'hui' : `, mis à jour il y a ${K.age} jour(s)`}.${K.cdf > 0 ? ` Ventes du mois en francs : ${K.cdfPc} %.` : ''}${K.age === null || K.age >= 7 ? '\nPensez à le mettre à jour.' : ''}`, links: App.canView('settings') ? [['settings', '', 'Changer le taux']] : [] }; }
    if (/livraison.*(retard|fiable|delai|livreur|encaiss)|livreurs?/.test(q) && !/^(comment|ou |nouve)/.test(q) && App.canView('aideliv')) { const K = App.aiDeliv(), best = K.drivers.find(x => x.rel !== null); return { t: [`${K.late.length} livraison(s) en retard.`, K.avg !== null && `Délai moyen : ${K.avg === 0 ? 'le jour même' : App.nf(K.avg, 1) + ' jour(s)'}.`, best && `Livreur le plus fiable : ${best.name} (${best.rel} % de réussite).`, K.pend.length && `Encaissé à la livraison, journée pas clôturée : ${$u(K.pend.reduce((a, x) => a + x.usd, 0))}.`].filter(Boolean).join('\n'), links: [['aideliv', '', 'Livraisons']] }; }
    if (/(que|qu est ce que) (dois|faut|je dois|il faut)[- ]?(je|il)? ?faire|quoi faire aujourd|a faire aujourd|programme du jour|taches? du jour/.test(q) && App.canView('aimorning')) { const M = App.aiMorning(); return { t: M.items.length ? `${M.items.length} chose(s) à faire aujourd'hui, la plus urgente en premier :\n` + M.items.slice(0, 6).map((x, k) => `${k + 1}. ${x.t} : ${x.d}`).join('\n') : 'Rien d\'urgent aujourd\'hui. 👍', links: M.items.filter(x => App.canView(x.v)).slice(0, 3).map(x => [x.v, '', x.t]) }; }
    if (/(meilleurs?|plus gros|top|plus fideles?) clients?|qui achete le plus/.test(q) && App.canView('aicom')) { if (!money) return noFin; const B = byClient(last(90)); return B.length ? { t: 'Meilleurs clients (90 jours) :\n' + B.slice(0, 5).map((x, k) => `${k + 1}. ${App.cname(x.c)} : ${$u(x.v)} (${x.n} facture(s))`).join('\n'), links: B.slice(0, 3).map(x => ['client', x.c.id, App.cname(x.c)]) } : { t: 'Aucune vente à un client sur les 90 derniers jours.', links: [] }; }
    if (/risqu(e|ent) de partir|risque de depart|vont partir|fidelite|taux de renouvellement|desabonn/.test(q) && App.canView('aichurn')) { const C = App.aiChurn(), R = C.risk.filter(x => x.pts >= 2); return { t: `${C.rate !== null ? `Taux de renouvellement : ${C.rate} %.\n` : ''}${R.length ? `${R.length} abonné(s) risquent de partir :\n` + R.slice(0, 5).map(x => `• ${App.cname(x.c)}${x.why && x.why.length ? ' : ' + [].concat(x.why).join(', ') : ''}`).join('\n') : 'Aucun abonné ne semble sur le départ.'}`, links: [['aichurn', '', 'Fidélité et départs']].concat(R.slice(0, 2).map(x => ['client', x.c.id, App.cname(x.c)])) }; }
    if (/stock (dormant|qui dort|mort)|ne se vend(ent)? (pas|plus)|invendus?/.test(q) && App.canView('aistock')) { const D = App.aiStock().filter(x => x.q > 0 && !x.sold).sort((a, b) => b.value - a.value); return { t: D.length ? `${D.length} produit(s) ne se sont pas vendus en 90 jours :\n` + D.slice(0, 6).map(x => `• ${x.p.name} : ${App.nf(x.q, 0)} en stock${App.can('costs') ? ' (' + $u(x.value) + ')' : ''}`).join('\n') : 'Aucun stock dormant : tout ce qui est en stock s\'est vendu en 90 jours.', links: [['aistock', '', 'Stock']] }; }
    if (/^(le )?(resume|rapport|bilan) (du|de ce) mois/.test(q) && App.canView('airep')) { if (!money) return noFin; const a = fin(month(0)), b = fin(month(1)); return { t: `${mname(month(0))} : chiffre d'affaires ${$u(a.ca)} (mois dernier ${$u(b.ca)}), dépenses ${$u(a.exp)}, bénéfice ${$u(a.net)}.`, links: [['airep', '', 'Rapport du mois à envoyer']] }; }
    const sm = smart(q); if (sm) return sm;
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
    if (/fonds|depot|attente/.test(q) && App.canView('deposits')) { const D = App.aiDepDue(); return D.length ? { t: `${D.length} dépôt(s) à payer pour des clients :`, links: D.slice(0, 6).map(x => ['airisk', '', `${App.cname(x.c)} · ${App.fmt(x.bal, x.d.currency)} · ${x.dl ? 'avant le ' + App.fdate(x.dl) + ' (' + leftTxt(x.left) + ')' : 'sans date limite'}`]) } : 'Aucun fonds en attente.'; }
    if (/mail|courriel|starlink/.test(q)) { const M = App.aiMail(); return (M.alerts.length || M.debits.length) ? { t: `${M.alerts.length} alerte(s) et ${M.debits.length} prélèvement(s) cette semaine :`, links: M.alerts.map(x => ['client', x.c.id, `${App.cname(x.c)} · ${x.label}`]).concat(M.debits.map(x => ['client', x.c.id, `${App.cname(x.c)} · prélèvement le ${App.fdate(x.due)}`])).slice(0, 8) } : 'Aucune alerte dans les e-mails Starlink.'; }
    if (/abonn|expir|renouvel|sursis|coupe/.test(q)) { const S = App.aiSubs(); return { t: `${S.soon.length} abonnement(s) expirent dans 7 jours, ${S.grace.length} en sursis, ${S.off.length} coupé(s).`, links: S.soon.concat(S.grace).slice(0, 6).map(x => ['client', x.c.id, `${App.cname(x.c)} · fin ${App.fdate(x.s.end)}`]) }; }
    if (/stock|commander|rupture|reapprovision/.test(q)) { const L = App.aiStock().filter(x => x.need > 0 && (x.days <= 14 || x.q <= (x.p.min || 0))); return L.length ? `À commander : ${L.slice(0, 6).map(x => `${x.p.name} (+${App.nf(x.need, 0)})`).join(', ')}.` : 'Rien d\'urgent à commander.'; }
    if (/double|doublon/.test(q)) { if (!money) return noFin; const D = App.aiDups(); return D.length ? `${D.length} groupe(s) de paiements à vérifier : ouvrez « Paiements en double ».` : 'Aucun paiement en double trouvé.'; }
    if (/prevision|prevoir|fin du mois|estimation/.test(q)) { if (!money) return noFin; const F = App.aiForecast(); return `Estimation fin de mois : ${$u(F.proj)} (moyenne habituelle ${$u(F.avg3)}). ${F.ren.length} renouvellement(s) attendus dans 30 jours (${$u(F.renV)}).`; }
    if (/meilleur client|top client/.test(q)) { if (!money) return noFin; const b = byClient(last(90))[0]; return b ? `Votre meilleur client sur 90 jours : ${App.cname(b.c)} (${$u(b.v)}).` : 'Pas encore de ventes sur 90 jours.'; }
    if (/rapport|resume|bilan/.test(q)) { if (!money) return noFin; return App.aiReport(); }
    if (/bonjour|salut|bonsoir/.test(q)) return 'Bonjour ! Demandez-moi par exemple « Combien j\'ai vendu ce mois ? » ou dites « aide ».';
    return searchAll(q) || 'Je n\'ai pas compris. Dites « aide » pour voir les questions possibles.';
  };
  const bubble = m => { if (typeof m.a === 'object') return `<div class="card" style="margin:6px 0 6px 0;max-width:92%"><div style="white-space:pre-wrap">${esc(m.a.t)}</div><div class="list" style="margin-top:6px">${(m.a.links || []).map(([v, id, l]) => `<button class="item" data-act="go" data-v="${v}" data-id="${id}"><div class="grow"><b>${esc(l)}</b></div><span class="mut">›</span></button>`).join('')}</div></div>`; return `<div class="card" style="margin:6px 0;max-width:92%;white-space:pre-wrap">${esc(m.a)}</div>`; };
  App.views.aiask = () => ({
    title: 'Assistant questions', back: 'ai', nav: 'more',
    html: hero('🗣️ Assistant questions', 'Posez n\'importe quelle question sur l\'application : un client, son abonnement, une facture, un produit, l\'argent, ou une action à faire. Tout reste sur votre appareil, hors connexion.')
      + `<div id="ai_chat">${chat.length ? chat.map(m => `<div style="text-align:right"><span class="pill blue" style="display:inline-block;margin:8px 0 2px;white-space:normal;text-align:left">${esc(m.q)}</span></div>${bubble(m)}`).join('') : '<p class="mut">Dites « aide » pour voir des exemples.</p>'}</div>
       <form id="ai_form" class="bar" style="margin-top:10px" onsubmit="return false"><input id="ai_q" class="inp" style="flex:1;min-width:0" placeholder="Ex. : Abonnement de Marie, facture FAC-2026-0012…" autocomplete="off"><button type="button" class="btn sec" data-act="ai_mic" title="Parler">🎤</button><button type="submit" class="btn" data-act="ai_send">Envoyer</button></form>
       <div class="chips" style="flex-wrap:wrap;overflow:visible;margin-top:8px">${['Combien j\'ai vendu ce mois ?', 'Qui me doit de l\'argent ?', 'Dernières factures', 'Abonnements qui expirent', 'Combien d\'abonnés actifs ?', 'Comment créer un devis ?', 'aide'].map(x => `<button class="chip" data-act="ai_send" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>`
  });
  const ask = (q, spoken) => { q = String(q || '').trim(); if (!q) return; const a = App.aiAnswer(q); chat.push({ q, a }); if (chat.length > 30) chat.shift(); if (App.state.view === 'aiask') App.refresh(); else App.go('aiask'); setTimeout(() => { const e = document.getElementById('ai_q'); if (e) { e.scrollIntoView({ block: 'center' }); e.focus(); } }, 60);
    if (spoken && window.speechSynthesis && window.SpeechSynthesisUtterance) { try { const u = new SpeechSynthesisUtterance(typeof a === 'object' ? a.t : a); u.lang = 'fr-FR'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} } };
  App.actions.ai_send = d => { const e = document.getElementById('ai_q'); ask(d.q || (e && e.value)); };
  App.actions.ai_mic = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return App.toast('La reconnaissance vocale n\'est pas disponible sur ce navigateur');
    try { const r = new SR(); r.lang = 'fr-FR'; r.interimResults = false; r.maxAlternatives = 1; App.toast('🎤 Parlez…');
      r.onresult = ev => ask(ev.results[0][0].transcript, true); r.onerror = ev => App.toast(ev.error === 'network' ? 'Commande vocale : connexion nécessaire sur ce téléphone' : ev.error === 'not-allowed' ? 'Autorisez le micro pour l\'application' : 'Je n\'ai pas entendu, réessayez'); r.start(); } catch (e) { App.toast('Micro indisponible'); }
  };
  document.addEventListener('submit', e => { if (e.target && e.target.id === 'ai_form') { e.preventDefault(); App.actions.ai_send({}); } }, true);
  // ---------- Risque client: payment behaviour of each client ----------
  // For each invoice: days from its date to the payment that settled it (or its age if still open).
  App.aiRisk = () => {
    const t = App.today(), pays = {};
    App.db.payments.forEach(p => { if (p.invoiceId) (pays[p.invoiceId] = pays[p.invoiceId] || []).push(p); });
    const by = {};
    App.db.invoices.filter(i => App.live(i) && i.clientId && App.invAgreed(i) > 0.004).forEach(i => {
      const r = by[i.clientId] = by[i.clientId] || { n: 0, late: 0, billed: 0, due: 0, oldest: 0, delays: [] };
      const tot = App.invAgreed(i), due = App.invDue(i); r.n++; r.billed += App.usd(tot, i.currency, i); r.due += App.usd(Math.max(0, due), i.currency, i);
      if (due > 0.004) { const age = App.diff(i.date, t); r.oldest = Math.max(r.oldest, age); if (age > 7) r.late++; }
      else { let cum = 0, when = i.date; (pays[i.id] || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || '')).some(p => { cum += +p.amount || 0; when = p.date || when; return cum >= tot - 0.01; }); const d = Math.max(0, App.diff(i.date, when)); r.delays.push(d); if (d > 7) r.late++; }
    });
    return Object.entries(by).map(([id, r]) => {
      const c = App.client(id); if (!c) return null;
      const avg = r.delays.length ? Math.round(r.delays.reduce((a, b) => a + b, 0) / r.delays.length) : 0;
      let score = 100 - Math.round(35 * r.late / r.n) - Math.min(40, Math.round(r.oldest / 2)) - Math.round(25 * (r.billed ? r.due / r.billed : 0));
      score = Math.max(0, Math.min(100, score));
      const level = score >= 75 ? 'good' : score >= 50 ? 'watch' : 'bad';
      return { c, ...r, avg, score, level };
    }).filter(Boolean).sort((a, b) => a.score - b.score);
  };
  const LV = { good: ['Bon payeur', 'ok', 'Crédit possible'], watch: ['À surveiller', 'warn', 'Demander un acompte'], bad: ['Risqué', 'bad', 'Payé d\'avance seulement'] };
  App.aiRiskOf = c => (App.aiRisk().find(x => x.c === c) || null);
  // Deposits ("fonds en attente") still to pay for a client, with the date to pay before:
  // the Starlink debit date read from the e-mails when there is one, otherwise the end of the client's grace period.
  App.aiDepDue = () => {
    const t = App.today();
    return (App.db.deposits || []).filter(d => App.depBalance && App.depBalance(d) > 0.004).map(d => {
      const c = App.client(d.clientId), s = c && App.sub(c), slp = c && c.slp && c.slp.due ? c.slp.due : '';
      const dl = [slp, s && s.gEnd].filter(Boolean).sort()[0] || '';
      return { d, c, bal: App.depBalance(d), dl, left: dl ? App.diff(t, dl) : null, src: dl && dl === slp ? 'prélèvement Starlink' : 'fin du sursis' };
    }).sort((a, b) => (a.left === null) - (b.left === null) || (a.left || 0) - (b.left || 0));
  };
  // Clients with a worrying Starlink e-mail, and the debits announced in the next 7 days
  const SLM = { echec: ['⚠️ Paiement échoué', 2], avis: ['⏳ Suspension imminente', 3], retard: ['⏰ Paiement en retard', 3], suspendu: ['⛔ Suspendu', 3] };
  App.aiMail = () => {
    const t = App.today(), alerts = [], debits = [];
    App.db.clients.forEach(c => {
      if (c.slm && SLM[c.slm.state]) alerts.push({ c, label: SLM[c.slm.state][0], w: SLM[c.slm.state][1], when: c.slm.ts });
      if (c.slp && c.slp.due) { const left = App.diff(t, c.slp.due); if (left >= 0 && left <= 7) debits.push({ c, due: c.slp.due, left, amount: c.slp.amount, cur: c.slp.cur || 'CDF', dep: App.depHeldBy ? App.depHeldBy(c.id) : 0 }); }
    });
    return { alerts: alerts.sort((a, b) => b.w - a.w || (b.when || 0) - (a.when || 0)), debits: debits.sort((a, b) => a.left - b.left) };
  };
  const tel = p => String(p || '').replace(/[^+\d]/g, '');
  const leftTxt = n => n === null ? 'sans date limite' : n < 0 ? `en retard de ${-n} j` : n === 0 ? 'aujourd\'hui' : n === 1 ? 'demain' : `dans ${n} j`;
  const leftPill = n => n === null ? '' : `<span class="pill ${n <= 1 ? 'bad' : n <= 3 ? 'warn' : 'ok'}">${n < 0 ? 'En retard' : n <= 1 ? 'Urgent' : leftTxt(n)}</span>`;
  // a client line with its action buttons: call, WhatsApp (pre-written message), plus extra buttons
  const actCard = (c, title, sub, pill, msg, extra = '') => {
    const ph = c && c.phone, w = ph && msg ? App.waUrl(ph, msg) : '';
    return `<div class="card" style="margin:8px 0;padding:12px"><button class="item" data-act="go" data-v="client" data-id="${c ? c.id : ''}" style="padding:0;border:0;background:none;width:100%"><div class="grow"><b>${title}</b><small>${sub}</small></div>${pill}</button>
      <div class="bar" style="margin-top:8px;flex-wrap:wrap">${ph ? `<a class="btn sm sec" href="tel:${esc(tel(ph))}" style="text-decoration:none">📞 Appeler</a>` : ''}${w ? `<a class="btn sm sec" href="${w}" target="_blank" rel="noopener" style="text-decoration:none">💬 WhatsApp</a>` : ''}${extra}</div></div>`;
  };
  const first = c => (c && (c.first || App.cname(c).split(' ')[0])) || '';
  App.views.airisk = () => {
    const L = App.aiRisk(), money = App.can('finance'), g = k => L.filter(x => x.level === k);
    const D = App.canView('deposits') ? App.aiDepDue() : [], M = App.aiMail(), urgent = D.filter(x => x.left !== null && x.left <= 3);
    const invOf = c => App.db.invoices.filter(i => App.live(i) && i.clientId === c.id && App.invDue(i) > 0.004).sort((a, b) => a.date.localeCompare(b.date))[0];
    const riskCard = x => { const i = invOf(x.c);
      return actCard(x.c, esc(App.cname(x.c)), `${x.n} facture(s) · ${x.late} en retard${x.delays.length ? (x.avg ? ` · paie en ${x.avg} j en moyenne` : ' · paie tout de suite') : ''}${x.due > 0.004 ? ` · doit ${$u(x.due)}` : ''}${x.oldest > 7 ? ` (depuis ${x.oldest} j)` : ''}`, `<span class="pill ${LV[x.level][1]}">${x.score}/100</span>`,
        x.due > 0.004 ? `Bonjour ${first(x.c)}, sauf erreur de notre part, il reste ${$u(x.due)} à régler chez CISPOLstore${i ? ` (facture ${i.number})` : ''}. Merci de nous faire signe pour le paiement.` : '',
        i ? `<button class="btn sm sec" data-act="go" data-v="invoice" data-id="${i.id}">📄 Facture</button>` : ''); };
    const summary = [urgent.length && `Fonds à payer sous 3 jours : ${urgent.map(x => `${App.cname(x.c)} (${App.fmt(x.bal, x.d.currency)}, ${leftTxt(x.left)})`).join(', ')}`, M.alerts.length && `Alertes e-mails : ${M.alerts.map(x => `${App.cname(x.c)} ${x.label.replace(/^\S+ /, '')}`).join(', ')}`, g('bad').length && `Clients risqués : ${g('bad').map(x => App.cname(x.c)).join(', ')}`].filter(Boolean).join('\n');
    return {
      title: 'Risque client', back: 'ai', nav: 'more',
      html: hero('🚨 Risque client', 'Fonds à payer avant la date limite, alertes des e-mails Starlink et note de paiement de chaque client.')
        + `<div class="bar" style="margin-bottom:10px;flex-wrap:wrap">${App.canView('slmail') ? '<button class="btn sm" data-act="slm_check">📧 Lire les e-mails maintenant</button>' : ''}${summary ? `<button class="btn sm sec" data-act="copy" data-t="${esc(summary)}">📋 Copier le résumé</button>` : ''}${App.canView('relances') ? '<button class="btn sm sec" data-act="go" data-v="relances">💬 Relances du jour</button>' : ''}</div>`
        + (App.canView('deposits') ? card(`💼 Fonds en attente : à payer avant la date limite (${D.length})`, D.length ? D.slice(0, 15).map(x => actCard(x.c, `${esc(App.cname(x.c))} · ${App.fmt(x.bal, x.d.currency)}`, `${esc(x.d.purpose || 'Dépôt')}${x.dl ? ` · à payer avant le ${App.fdate(x.dl)} (${x.src}) · ${leftTxt(x.left)}` : ' · sans date limite'}`, leftPill(x.left), '', `<button class="btn sm" data-act="dep_open" data-id="${x.d.id}">💳 Payer maintenant</button>`)).join('') : '<p class="mut">Aucun fonds en attente : rien à payer pour les clients.</p>') : '')
        + card(`📧 Alertes des e-mails Starlink (${M.alerts.length + M.debits.length})`, (M.alerts.length || M.debits.length ? M.alerts.slice(0, 15).map(x => actCard(x.c, esc(App.cname(x.c)), `${x.label}${x.when ? ' · e-mail du ' + App.fdate(App.iso(new Date(x.when))) : ''}`, `<span class="pill ${x.w >= 3 ? 'bad' : 'warn'}">${x.w >= 3 ? 'Urgent' : 'À voir'}</span>`, `Bonjour ${first(x.c)}, Starlink nous signale : ${x.label.replace(/^\S+ /, '').toLowerCase()} sur votre abonnement. Contactez CISPOLstore pour régulariser et éviter la coupure.`)).join('')
            + M.debits.map(x => actCard(x.c, esc(App.cname(x.c)), `Prélèvement Starlink le ${App.fdate(x.due)} (${leftTxt(x.left)})${x.amount ? ' · ' + App.nf(x.amount, 2) + ' ' + esc(x.cur) : ''}${App.canView('deposits') ? (x.dep > 0.004 ? ` · fonds reçus : ${$u(x.dep)}` : ' · aucun fonds reçu') : ''}`, leftPill(x.left), `Bonjour ${first(x.c)}, votre abonnement Starlink sera prélevé le ${App.fdate(x.due)}. Pensez à nous remettre le paiement avant cette date.`)).join('')
          : `<p class="mut">Aucune alerte.${App.canView('slmail') ? ' Touchez « Lire les e-mails maintenant » pour vérifier la boîte Gmail reliée (réglage dans Plus › E-mails Starlink).' : ''}</p>`))
        + card(`⛔ Risqués : payé d'avance seulement (${g('bad').length})`, g('bad').length ? g('bad').slice(0, 20).map(riskCard).join('') : '<p class="mut">Aucun.</p>')
        + card(`⚠️ À surveiller : demander un acompte (${g('watch').length})`, g('watch').length ? g('watch').slice(0, 20).map(riskCard).join('') : '<p class="mut">Aucun.</p>')
        + card(`✅ Bons payeurs : crédit possible (${g('good').length})`, g('good').length ? `<div class="list">${g('good').slice().reverse().slice(0, 20).map(x => `<button class="item" data-act="go" data-v="client" data-id="${x.c.id}"><div class="grow"><b>${esc(App.cname(x.c))}</b><small>${x.n} facture(s)${x.delays.length ? (x.avg ? ` · paie en ${x.avg} j en moyenne` : ' · paie tout de suite') : ''}</small></div><span class="pill ok">${x.score}/100</span></button>`).join('')}</div>` : '<p class="mut">Aucun.</p>')
        + card('Comment la note est calculée', '<p class="mut" style="margin:0;line-height:1.5">On part de 100. On retire des points pour les factures payées ou encore dues plus de 7 jours après leur date, pour l\'ancienneté de la plus vieille dette et pour la part du total encore impayée. 75 et plus : bon payeur ; 50 à 74 : à surveiller ; moins de 50 : risqué.</p>')
        + tips([urgent.length && `${urgent.length} dépôt(s) à payer pour des clients dans les 3 jours : payez-les avant la date pour éviter la coupure.`, M.debits.filter(x => !x.dep).length && App.canView('deposits') && `${M.debits.filter(x => !x.dep).length} client(s) seront prélevés par Starlink cette semaine sans avoir déposé de fonds : envoyez-leur un rappel.`, g('bad').length && `Ne faites plus crédit à ${g('bad').map(x => App.cname(x.c)).slice(0, 3).join(', ')}${g('bad').length > 3 ? '…' : ''} : demandez le paiement avant la livraison.`, money && g('bad').length && `${$u(g('bad').reduce((a, x) => a + x.due, 0))} sont dus par les clients risqués : relancez-les en priorité.`, g('good').length && `${g('good').length} client(s) paient bien : vous pouvez leur accorder un crédit court ou une petite remise de fidélité.`])
    };
  };

  // ---------- Fidélité et départs: renewals and subscribers at risk ----------
  const aboInv = i => App.live(i) && (i.type === 'abonnement' || i.type === 'complete');
  App.aiChurn = () => {
    const t = App.today(), cur = [App.addDays(t, -29), t], prev = [App.addDays(t, -59), App.addDays(t, -30)];
    const inR = r => new Set(App.db.invoices.filter(i => aboInv(i) && i.clientId && App.inRange(i.date, r)).map(i => i.clientId));
    const a = inR(prev), b = inR(cur), kept = [...a].filter(id => b.has(id)).length;
    const counts = {}; App.db.invoices.filter(aboInv).forEach(i => { counts[i.clientId] = (counts[i.clientId] || 0) + 1; });
    const owed = {}; App.db.invoices.filter(i => App.live(i) && i.clientId && App.invDue(i) > 0.004 && App.diff(i.date, t) > 7).forEach(i => { owed[i.clientId] = (owed[i.clientId] || 0) + App.usd(App.invDue(i), i.currency, i); });
    const L = subs();
    const risk = L.filter(x => x.s.status === 'sursis' || (x.s.status === 'actif' && x.s.left <= 7)).map(x => {
      const why = []; let pts = 0;
      if (x.s.status === 'sursis') { pts += 3; why.push('déjà en sursis'); } else { pts += 1; why.push(x.s.left ? `fin dans ${x.s.left} j` : 'fin aujourd\'hui'); }
      if (owed[x.c.id]) { pts += 2; why.push('a des impayés'); }
      if ((counts[x.c.id] || 0) <= 1) { pts += 1; why.push('nouvel abonné'); }
      return { ...x, pts, why };
    }).sort((p, q) => q.pts - p.pts);
    const lost = L.filter(x => x.s.status === 'inactif' && App.diff(x.s.gEnd, t) <= 90);
    return { a: a.size, kept, rate: a.size ? Math.round(kept / a.size * 100) : null, risk, lost, lostV: lost.reduce((s, x) => s + (+x.c.price || 0), 0), activeN: L.filter(x => x.s.status !== 'inactif').length, monthly: L.filter(x => x.s.status !== 'inactif').reduce((s, x) => s + (+x.c.price || 0), 0) };
  };
  App.views.aichurn = () => {
    const C = App.aiChurn(), money = App.can('finance');
    const lvl = p => p >= 4 ? ['Fort', 'bad'] : p >= 2 ? ['Moyen', 'warn'] : ['Faible', 'ok'];
    return {
      title: 'Fidélité et départs', back: 'ai', nav: 'more',
      html: hero('🔄 Fidélité et départs', 'L\'abonnement est votre revenu régulier : chaque abonné gardé compte.')
        + card('Vue d\'ensemble', row('Abonnés actifs ou en sursis', C.activeN) + (money ? row('Revenu mensuel des abonnements', $u(C.monthly)) : '') + row('Taux de renouvellement (30 derniers jours)', C.rate === null ? '—' : C.rate + ' %', C.rate === null ? '' : `<span class="pill ${C.rate >= 80 ? 'ok' : C.rate >= 60 ? 'warn' : 'bad'}">${C.kept}/${C.a}</span>`) + row('Abonnés perdus (90 derniers jours)', C.lost.length) + (money && C.lost.length ? row('Revenu perdu par mois', $u(C.lostV)) : ''))
        + card(`🎯 Risquent de partir (${C.risk.length})`, C.risk.length ? `<div class="list">${C.risk.slice(0, 20).map(x => `<button class="item" data-act="go" data-v="client" data-id="${x.c.id}"><div class="grow"><b>${esc(App.cname(x.c))}</b><small>${x.why.join(' · ')}</small></div><span class="pill ${lvl(x.pts)[1]}">${lvl(x.pts)[0]}</span></button>`).join('')}</div>` : '<p class="mut">Aucun abonné à risque cette semaine. 👍</p>')
        + card(`👋 Partis récemment (${C.lost.length})`, C.lost.length ? `<div class="list">${C.lost.slice(0, 15).map(x => `<button class="item" data-act="go" data-v="client" data-id="${x.c.id}"><div class="grow"><b>${esc(App.cname(x.c))}</b><small>Coupé le ${App.fdate(x.s.gEnd)}${money && x.c.price ? ' · ' + $u(+x.c.price) + ' / mois' : ''}</small></div><span class="mut">›</span></button>`).join('')}</div>` : '<p class="mut">Aucun départ ces 90 derniers jours.</p>')
        + tips([C.risk.filter(x => x.pts >= 4).length && `Appelez d'abord les ${C.risk.filter(x => x.pts >= 4).length} abonné(s) au risque fort : un appel convainc mieux qu'un message.`, C.rate !== null && C.rate < 80 && `Votre taux de renouvellement est de ${C.rate} % : envoyez le rappel 3 jours avant la fin, pas le jour même.`, C.lost.length && `Proposez une offre de retour aux ${C.lost.length} abonné(s) partis${money && C.lostV ? ` : c'est ${$u(C.lostV)} par mois à récupérer` : ''}.`])
    };
  };

  // ---------- Briefing du matin: today's to-do list from every assistant ----------
  App.aiMorning = () => {
    const t = App.today(), money = App.can('finance'), items = [];
    const S = App.aiSubs(), end0 = S.soon.filter(x => x.s.left === 0), soon3 = S.soon.filter(x => x.s.left > 0 && x.s.left <= 3);
    if (end0.length || S.grace.length || soon3.length) items.push({ ic: '📡', t: 'Relancer les abonnés', d: [end0.length && `${end0.length} finit aujourd'hui`, soon3.length && `${soon3.length} dans 3 jours`, S.grace.length && `${S.grace.length} en sursis`].filter(Boolean).join(' · '), v: App.canView('relances') ? 'relances' : 'aisubs', w: 3 });
    if (App.canView('deposits')) { const dd = App.aiDepDue().filter(x => x.left !== null && x.left <= 3); if (dd.length) items.push({ ic: '💼', t: 'Payer les fonds en attente avant la date limite', d: dd.slice(0, 3).map(x => `${App.cname(x.c)} (${leftTxt(x.left)})`).join(', ') + (dd.length > 3 ? ` et ${dd.length - 3} autre(s)` : ''), v: 'airisk', w: dd.some(x => x.left <= 1) ? 3 : 2 }); }
    { const ma = App.aiMail(); if (ma.alerts.length) items.push({ ic: '📧', t: 'Alertes des e-mails Starlink', d: ma.alerts.slice(0, 3).map(x => `${App.cname(x.c)} : ${x.label.replace(/^\S+ /, '').toLowerCase()}`).join(', '), v: 'airisk', w: ma.alerts.some(x => x.w >= 3) ? 3 : 2 }); }
    const dl = (App.db.deliveries || []).filter(d => d.status !== 'done' && (d.date || t) <= t), late = dl.filter(d => (d.date || t) < t);
    if (dl.length) items.push({ ic: '🚚', t: 'Livraisons à faire', d: `${dl.length} pour aujourd'hui${late.length ? `, dont ${late.length} en retard` : ''}`, v: 'livraisons', w: late.length ? 3 : 2 });
    if (money) { const up = unpaid(), old = up.filter(x => x.age > 30); if (up.length) items.push({ ic: '💰', t: 'Encaisser les impayés', d: `${$u(up.reduce((a, x) => a + x.due, 0))} sur ${up.length} facture(s)${old.length ? `, ${old.length} de plus de 30 jours` : ''}`, v: App.canView('impayes') ? 'impayes' : 'aifin', w: old.length ? 3 : 2 }); }
    const st = App.aiStock().filter(x => x.need > 0 && (x.days <= 14 || x.q <= (x.p.min || 0)));
    if (st.length) items.push({ ic: '📦', t: 'Commander du stock', d: st.slice(0, 3).map(x => x.p.name).join(', ') + (st.length > 3 ? ` et ${st.length - 3} autre(s)` : ''), v: 'aistock', w: st.some(x => x.days <= 3 || x.q <= 0) ? 3 : 1 });
    const ch = App.aiChurn().risk.filter(x => x.pts >= 4);
    if (ch.length) items.push({ ic: '🔄', t: 'Appeler les abonnés qui risquent de partir', d: ch.slice(0, 3).map(x => App.cname(x.c)).join(', '), v: 'aichurn', w: 2 });
    if (money) { const D = App.aiDups(); if (D.length) items.push({ ic: '🔁', t: 'Vérifier des paiements en double', d: `${D.length} groupe(s) suspect(s)`, v: 'aidup', w: 2 }); }
    items.sort((a, b) => b.w - a.w);
    let yest = null;
    if (money) { const y = App.addDays(t, -1), ca = fin([y, y]).ca, avg = fin([App.addDays(t, -30), y]).ca / 30; yest = { ca, avg }; }
    return { items, yest };
  };
  App.views.aimorning = () => {
    const M = App.aiMorning(), h = new Date().getHours(), hi = h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir', who = App.user && App.user.name ? ', ' + App.user.name : '';
    return {
      title: 'Briefing du matin', back: 'ai', nav: 'more',
      html: hero(`☀️ ${hi}${esc(who)}`, `${App.fdate(App.today())} · ${M.items.length ? `${M.items.length} chose(s) à faire aujourd'hui, la plus urgente en premier.` : 'Rien d\'urgent aujourd\'hui.'}`)
        + (M.items.length ? M.items.map((x, k) => `<button class="card item" data-act="go" data-v="${x.v}" style="width:100%;text-align:left;margin-bottom:10px;display:flex;gap:12px;align-items:center"><span style="font-size:26px">${x.ic}</span><div class="grow"><b>${k + 1}. ${esc(x.t)}</b><small style="display:block" class="mut">${esc(x.d)}</small></div>${x.w >= 3 ? '<span class="pill bad">Urgent</span>' : '<span class="mut">›</span>'}</button>`).join('') : card('🎉 Tout est à jour', '<p class="mut">Pas de relance, de livraison, d\'impayé ni de rupture de stock à traiter. Bonne journée !</p>'))
        + (M.yest ? card('Hier', row('Ventes d\'hier', $u(M.yest.ca), M.yest.avg > 0.004 ? trend(M.yest.ca, M.yest.avg) : '') + row('Moyenne par jour (30 jours)', $u(M.yest.avg))) : '')
        + `<div class="bar" style="margin:6px 0 10px"><button class="btn" data-act="go" data-v="${App.ROLES && App.user && App.ROLES[App.user.role] ? App.ROLES[App.user.role].home : 'home'}" style="flex:1">Commencer la journée →</button></div>`
        + `<label class="spread card" style="margin-bottom:10px;cursor:pointer"><span>☀️ Ouvrir ce briefing à la première ouverture de chaque jour</span><input type="checkbox" data-act="ai_briefauto" ${App.db.settings.briefAuto === false ? '' : 'checked'} style="width:22px;height:22px"></label>`
    };
  };
  // ---------- Briefing at the first opening of the day ----------
  // Remembered per device and per profile (localStorage, convenience only); switchable from the briefing screen.
  const BK = 'cispol.brief', bkey = () => App.today() + '|' + (App.user ? App.user.id : '');
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  App.briefDue = () => App.db.settings.briefAuto !== false && App.canView('aimorning') && lsGet(BK) !== bkey()
    && !(navigator.webdriver && !lsGet('cispol.forceBrief')) && !(App.multi() && !App.user);
  App.briefShow = () => { if (!App.briefDue()) return false; lsSet(BK, bkey()); App.go('aimorning', { auto: 1 }, true); return true; };
  App.actions.ai_briefauto = () => { App.db.settings.briefAuto = App.db.settings.briefAuto === false; App.save(); App.toast(App.db.settings.briefAuto ? 'Le briefing s\'ouvrira à la première ouverture de chaque jour' : 'Le briefing ne s\'ouvrira plus tout seul'); App.refresh(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) App.briefShow(); });
  // ---------- 6 assistants: the former ones become tabs of a group ----------
  // ---------- Caisse et trésorerie ----------
  const cur2 = o => [['USD', o.USD], ['CDF', o.CDF]].filter(([, v]) => Math.abs(+v || 0) > 0.004).map(([c, v]) => App.fmt(v, c)).join(' + ') || '0 $';
  const dayList = (a, b) => { const out = []; for (let d = a; d <= b; d = App.addDays(d, 1)) out.push(d); return out; };
  // days with money movements but no daily closing, between a and b
  const unclosed = (a, b) => { const L = App.ledger(), had = new Set(L.filter(r => r.date >= a && r.date <= b).map(r => r.date)), cl = new Set((App.db.closings || []).map(c => c.date)); return dayList(a, b).filter(d => had.has(d) && !cl.has(d)); };
  App.aiCash = () => {
    const t = App.today(), C = (App.db.caisse || []).slice().sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts), base = C[0], L = App.ledger();
    let cash = null;
    if (base) { const e = { USD: +base.usd || 0, CDF: +base.cdf || 0 }; L.filter(r => r.mode === 'Cash' && r.date > base.date).forEach(r => { e[r.cur] = (e[r.cur] || 0) + (r.kind === 'in' ? r.amt : -r.amt); }); cash = { base, e, age: App.diff(base.date, t) }; }
    const from = App.addDays(t, -30);
    const gaps = C.filter(x => x.date >= from && x.diff).map(x => ({ date: x.date, diff: x.diff, by: x.by, what: 'Comptage de caisse' }))
      .concat((App.db.closings || []).filter(x => x.date >= from && x.diff).map(x => ({ date: x.date, diff: x.diff, by: x.by, what: 'Clôture du jour' }))).sort((a, b) => b.date.localeCompare(a.date));
    const r0 = month(0), modes = {};
    L.filter(r => App.inRange(r.date, r0)).forEach(r => { const m = modes[r.mode] = modes[r.mode] || { in: 0, out: 0 }; m[r.kind] += r.usd; });
    const sl = App.slDue ? App.slDue() : 0, dep = App.depHeldUsd ? App.depHeldUsd() : 0, depSoon = App.canView('deposits') ? App.aiDepDue().filter(x => x.left !== null && x.left <= 7) : [];
    const S = subs().filter(x => App.diff(t, x.s.end) >= 0 && App.diff(t, x.s.end) <= 7), inSubs = S.reduce((a, x) => a + (+x.c.price || 0), 0), due = unpaid().reduce((a, x) => a + x.due, 0);
    return { cash, gaps, modes, sl, dep, depSoon, inSubs, nSubs: S.length, due, open: unclosed(App.addDays(t, -7), App.addDays(t, -1)) };
  };
  App.views.aicash = () => {
    const K = App.aiCash(), m = Object.entries(K.modes).sort((a, b) => b[1].in - a[1].in);
    return {
      title: 'Caisse et trésorerie', back: 'ai', nav: 'more',
      html: hero('💵 Caisse et trésorerie', 'L\'argent disponible, les écarts de caisse et ce qu\'il faudra payer bientôt.')
        + card('Caisse (espèces)', K.cash ? row('Caisse estimée maintenant', cur2(K.cash.e)) + row('Dernier comptage', `${cur2({ USD: K.cash.base.usd, CDF: K.cash.base.cdf })} le ${App.fdate(K.cash.base.date)}`, K.cash.age > 3 ? `<span class="pill warn">il y a ${K.cash.age} j</span>` : '') : '<p class="mut" style="margin:4px 0">Aucun comptage noté : comptez la caisse pour que l\'application suive les espèces.</p>')
          .replace(/<\/div><\/div>$/, `<div class="bar" style="margin-top:8px"><button class="btn sm" data-act="caisse_set">✏️ Noter le montant en caisse</button>${App.canView('daily') ? '<button class="btn sm sec" data-act="go" data-v="daily">🌙 Clôture du jour</button>' : ''}</div></div></div>`)
        + card(`Écarts de caisse (30 jours) · ${K.gaps.length}`, K.gaps.length ? K.gaps.slice(0, 8).map(g => row(`${App.fdate(g.date)} · ${g.what}${g.by ? ' · ' + esc(g.by) : ''}`, cur2(g.diff), `<span class="pill ${Object.values(g.diff).some(v => v < 0) ? 'bad' : 'warn'}">${Object.values(g.diff).some(v => v < 0) ? 'manque' : 'en trop'}</span>`)).join('') : '<p class="mut" style="margin:4px 0">Aucun écart : la caisse correspond à ce qui était attendu. 👍</p>')
        + card('Ce mois, par mode de paiement', m.length ? m.map(([k, v]) => row(esc(k), $u(v.in - v.out), `<small class="mut">+${$u(v.in)} / −${$u(v.out)}</small>`)).join('') : '<p class="mut" style="margin:4px 0">Aucun mouvement ce mois.</p>')
        + card('À payer bientôt', row('Dû à Starlink', $u(K.sl)) + row('Fonds en attente (à payer pour les clients)', $u(K.dep)) + (K.depSoon.length ? row('Dont à payer dans 7 jours', K.depSoon.length + ' dépôt(s)') : ''))
        + card('À recevoir bientôt', row(`Renouvellements dans 7 jours (${K.nSubs})`, $u(K.inSubs)) + row('Impayés à encaisser', $u(K.due)))
        + (K.open.length ? card(`Journées non clôturées · ${K.open.length}`, K.open.map(d => row(App.fdate(d), '<span class="pill warn">à clôturer</span>')).join('')) : '')
        + tips([!K.cash && 'Notez le montant en caisse aujourd\'hui : ensuite l\'application calcule la caisse toute seule.', K.cash && K.cash.age > 3 && `La caisse n'a pas été comptée depuis ${K.cash.age} jours : comptez-la pour repérer un écart tôt.`, K.gaps.some(g => Object.values(g.diff).some(v => v < 0)) && 'Il y a eu des manques en caisse : vérifiez qui tenait la caisse ces jours-là (Journal d\'activité).', K.open.length && `${K.open.length} journée(s) sans clôture cette semaine : faites la clôture chaque soir.`, K.sl > 0.004 && `Pensez à reverser ${$u(K.sl)} à Starlink.`])
    };
  };

  // ---------- Devis et pro forma à relancer ----------
  App.aiQuotes = () => {
    const t = App.today(), cn = x => x.clientId ? App.client(x.clientId) : null;
    const Q = (App.db.quotes || []).filter(q => q.status === 'open').map(q => ({ k: 'quote', x: q, no: q.no, c: cn(q), name: q.clientId ? App.cname(cn(q)) : (q.name || 'Client de passage'), phone: (cn(q) || {}).phone || q.phone || '', tot: App.usd(App.quoteTotal(q), q.currency, q), age: App.diff(q.date, t), exp: q.until && q.until < t }));
    const P = (App.db.proformas || []).filter(p => p.status === 'open').map(p => ({ k: 'pro', x: p, no: p.number, c: cn(p), name: App.cname(cn(p)), phone: (cn(p) || {}).phone || '', tot: App.usd(App.invTotal(p), p.currency, p), age: App.diff(p.date, t) }));
    const all = Q.concat(P).sort((a, b) => b.age - a.age);
    return { all, late: all.filter(x => x.age >= 3), tot: all.reduce((a, x) => a + x.tot, 0) };
  };
  App.views.aiquotes = () => {
    const D = App.aiQuotes(), co = App.db.settings.company.name;
    const qc = x => { const msg = `Bonjour ${x.c ? first(x.c) : x.name}, c'est ${co}. Avez-vous pu regarder notre ${x.k === 'quote' ? 'devis' : 'pro forma'} ${x.no} (${$u(x.tot)}) ? Nous restons disponibles pour toute question ou pour l'ajuster.`, w = x.phone ? App.waUrl(x.phone, msg) : '';
      return `<div class="card" style="margin:8px 0;padding:12px"><button class="item" data-act="${x.k === 'quote' ? 'quote_open' : 'pro_open'}" data-id="${x.x.id}" style="padding:0;border:0;background:none;width:100%"><div class="grow"><b>${esc(x.name)} · ${esc(x.no)}</b><small>${$u(x.tot)} · ${x.k === 'quote' ? 'devis' : 'pro forma'} du ${App.fdate(x.x.date)} · il y a ${x.age} j</small></div><span class="pill ${x.exp ? 'bad' : x.age >= 7 ? 'warn' : 'ok'}">${x.exp ? 'Expiré' : x.age >= 3 ? 'À relancer' : 'Récent'}</span></button>
        <div class="bar" style="margin-top:8px;flex-wrap:wrap">${x.phone ? `<a class="btn sm sec" href="tel:${esc(tel(x.phone))}" style="text-decoration:none">📞 Appeler</a>` : ''}${w ? `<a class="btn sm sec" href="${w}" target="_blank" rel="noopener" style="text-decoration:none">💬 WhatsApp</a>` : ''}<button class="btn sm sec" data-act="${x.k === 'quote' ? 'quote_open' : 'pro_open'}" data-id="${x.x.id}">📝 Ouvrir</button></div></div>`; };
    return {
      title: 'Devis à relancer', back: 'ai', nav: 'more',
      html: hero('📝 Devis et pro forma à relancer', 'Les propositions envoyées sans réponse, la plus ancienne en premier, avec le message déjà écrit.')
        + card('En attente', row('Devis et pro forma ouverts', D.all.length) + row('Valeur totale', $u(D.tot)) + row('À relancer (3 jours et plus)', D.late.length))
        + (D.all.length ? D.all.map(qc).join('') : '<div class="empty">Aucun devis ni pro forma en attente.</div>')
        + tips([D.late.length && `${D.late.length} proposition(s) attendent depuis 3 jours ou plus : un message aujourd'hui peut les transformer en facture.`, D.all.some(x => x.exp) && 'Des devis ont dépassé leur date de validité : refaites-les avec les prix du jour avant de relancer.'])
    };
  };

  // ---------- Contrôle et anomalies (administrator) ----------
  App.aiCheck = () => {
    const t = App.today(), r90 = last(90), from30 = App.addDays(t, -30), A = (App.db.audit || []).filter(e => e.date >= from30);
    const below = []; live(r90).forEach(i => i.lines.forEach(l => { if (l.pid && +l.cost > 0 && +l.price < +l.cost) below.push({ i, l }); }));
    const disc = live(r90).filter(i => +i.agreed > 0 && +i.agreed < App.invTotal(i) * 0.85).map(i => ({ i, pct: Math.round((1 - i.agreed / App.invTotal(i)) * 100) }));
    const dels = A.filter(e => e.kind === 'del' && ['invoices', 'payments', 'expenses', 'deposits', 'clients', 'products'].includes(e.coll));
    const payEdits = A.filter(e => e.kind === 'edit' && e.coll === 'payments');
    const night = A.filter(e => e.t && (e.t >= '22:00' || e.t < '05:00') && e.kind !== 'login' && e.kind !== 'sec');
    const fails = A.filter(e => e.kind === 'sec' && e.fail && e.date >= App.addDays(t, -7));
    const delivered = (App.db.deliveries || []).filter(d => d.status === 'done' && d.collect).map(d => ({ d, i: App.invoice(d.invoiceId) })).filter(x => x.i && App.invDue(x.i) > 0.004);
    const future = App.db.invoices.filter(i => i.date > t);
    const noInv = App.db.payments.filter(p => !p.invoiceId && p.date >= from30);
    const dups = App.aiDups();
    const n = below.length + disc.length + dels.length + payEdits.length + night.length + fails.length + delivered.length + future.length + dups.length;
    return { below, disc, dels, payEdits, night, fails, delivered, future, noInv, dups, n };
  };
  App.views.aicheck = () => {
    const K = App.aiCheck(), byWho = l => { const m = {}; l.forEach(e => { m[e.by] = (m[e.by] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([w, k]) => `${esc(w)} (${k})`).join(', '); };
    const lnk = (v, id, l, s) => `<button class="item" data-act="go" data-v="${v}" data-id="${id || ''}"><div class="grow"><b>${esc(l)}</b>${s ? `<small>${esc(s)}</small>` : ''}</div><span class="mut">›</span></button>`;
    const sec = (title, l, f, more) => l.length ? card(`${title} · ${l.length}`, `<div class="list">${l.slice(0, 6).map(f).join('')}</div>${more || ''}`) : '';
    const ev = e => `<div class="item"><div class="grow"><b>${esc(e.by || '—')} ${esc(e.text || '')}</b><small>${App.fdate(e.date)}${e.t ? ' à ' + e.t : ''}</small></div></div>`;
    return {
      title: 'Contrôle et anomalies', back: 'ai', nav: 'more',
      html: hero('🔎 Contrôle et anomalies', 'Ce qui sort de l\'ordinaire dans les ventes, la caisse et le journal d\'activité. Visible seulement par l\'administrateur.')
        + (K.n ? '' : '<div class="empty">Rien d\'anormal trouvé. 👍</div>')
        + sec('Paiements en double possibles', K.dups, g => lnk('aidup', '', `${g.length || ''} paiements semblables`, 'Ouvrez « Doublons » pour vérifier'))
        + sec('Fausses connexions (7 jours)', K.fails, ev)
        + sec('Vendus sous le prix de revient (90 jours)', K.below, x => lnk('invoice', x.i.id, `${x.i.number} · ${x.l.desc || (App.prod(x.l.pid) || {}).name}`, `vendu ${App.fmt(x.l.price, x.i.currency)} · coût ${App.fmt(x.l.cost, x.i.currency)} · ${App.cname(App.client(x.i.clientId))}`))
        + sec('Grosses remises (plus de 15 %, 90 jours)', K.disc, x => lnk('invoice', x.i.id, `${x.i.number} · −${x.pct} %`, `${App.cname(App.client(x.i.clientId))} · ${App.fmt(App.invTotal(x.i), x.i.currency)} → ${App.fmt(x.i.agreed, x.i.currency)}`))
        + sec('Livrées mais pas encaissées', K.delivered, x => lnk('invoice', x.i.id, `${x.i.number} · reste ${App.fmt(App.invDue(x.i), x.i.currency)}`, `${App.cname(App.client(x.i.clientId))} · livrée le ${App.fdate(x.d.doneAt)}`))
        + sec('Suppressions (30 jours)', K.dels, ev, `<p class="mut" style="margin:6px 0 0">Par : ${byWho(K.dels)}</p>`)
        + sec('Paiements modifiés (30 jours)', K.payEdits, ev)
        + sec('Activité de nuit, entre 22 h et 5 h (30 jours)', K.night, ev, `<p class="mut" style="margin:6px 0 0">Par : ${byWho(K.night)}</p>`)
        + sec('Factures datées dans le futur', K.future, i => lnk('invoice', i.id, `${i.number} · ${App.fdate(i.date)}`, App.cname(App.client(i.clientId))))
        + (K.noInv.length ? card('Paiements sans facture (30 jours)', row('Nombre', K.noInv.length) + '<small class="mut">Pas forcément une erreur, mais ils sont plus difficiles à suivre.</small>') : '')
        + (App.canView('journal') ? '<div class="bar" style="margin:6px 0 10px"><button class="btn sec" data-act="go" data-v="journal" style="flex:1">🕵️ Ouvrir le journal d\'activité</button></div>' : '')
    };
  };

  // ---------- Matériel des abonnés ----------
  App.aiGear = () => {
    const G = App.db.clients.filter(c => c.type === 'gere'), ser = {};
    G.forEach(c => { const s = String(c.serial || '').trim().toUpperCase(); if (s) (ser[s] = ser[s] || []).push(c); });
    const kits = {}; G.forEach(c => { const k = c.kit || 'Non précisé'; kits[k] = (kits[k] || 0) + 1; });
    const inst = new Set((App.db.installs || []).map(x => x.clientId));
    return { G, noAcc: G.filter(c => !c.acc), noSer: G.filter(c => !c.serial), noKit: G.filter(c => !c.kit), dup: Object.entries(ser).filter(([, l]) => l.length > 1), kits, noInst: G.filter(c => !inst.has(c.id)) };
  };
  App.views.aigear = () => {
    const K = App.aiGear(), cl = c => `<button class="item" data-act="go" data-v="client" data-id="${c.id}"><div class="grow"><b>${esc(App.cname(c))}</b><small>${esc([c.code, c.phone, c.kit, c.serial && 'n° ' + c.serial, c.acc].filter(Boolean).join(' · ') || '—')}</small></div><span class="mut">›</span></button>`;
    const sec = (t, l) => l.length ? card(`${t} · ${l.length}`, `<div class="list">${l.slice(0, 8).map(cl).join('')}</div>${l.length > 8 ? `<p class="mut" style="margin:6px 0 0">… et ${l.length - 8} autre(s)</p>` : ''}`) : '';
    return {
      title: 'Matériel des abonnés', back: 'ai', nav: 'more',
      html: hero('🛰️ Matériel des abonnés', 'Les kits de vos abonnés, et les fiches où il manque le compte Starlink ou le numéro de série.')
        + (K.G.length ? card('Kits chez les abonnés', Object.entries(K.kits).sort((a, b) => b[1] - a[1]).map(([k, n]) => row(esc(k), n)).join('') + row('Fiches complètes', `${K.G.length - new Set(K.noAcc.concat(K.noSer)).size} / ${K.G.length}`)) : '<div class="empty">Aucun abonné géré pour le moment.</div>')
        + (K.dup.length ? card(`⚠️ Même n° de série sur plusieurs clients · ${K.dup.length}`, K.dup.map(([s, l]) => `<p style="margin:6px 0"><b>${esc(s)}</b></p><div class="list">${l.map(cl).join('')}</div>`).join('')) : '')
        + sec('Sans compte Starlink', K.noAcc) + sec('Sans n° de série', K.noSer) + sec('Sans modèle de kit', K.noKit) + sec('Sans installation enregistrée', K.noInst)
        + tips([K.noAcc.length && 'Ajoutez le compte Starlink (ACC-…) sur chaque fiche : il sert pour les e-mails Starlink et les paiements.', K.noSer.length && 'Notez le n° de série du kit : en cas de panne ou de vol, vous saurez quel kit est chez qui.', K.dup.length && 'Un même n° de série sur deux fiches est presque toujours une erreur de saisie : corrigez-la.'])
    };
  };

  // ---------- Sécurité et sauvegarde (shown in Aujourd'hui only when something needs attention) ----------
  App.aiSecurity = () => {
    const out = [], t = App.today(); if (!App.guard('backup')) return out;
    const age = App.backupAge ? App.backupAge() : null, thr = App.db.settings.backupDays === undefined ? 3 : +App.db.settings.backupDays;
    if (thr > 0 && (age === null || age >= thr)) out.push({ ic: '💾', t: 'Faire une sauvegarde', d: age === null ? 'Aucune sauvegarde faite sur cet appareil' : `Dernière sauvegarde il y a ${age} jour(s)`, v: 'settings', w: age === null || age >= 7 ? 3 : 2 });
    if (App.multi()) { const np = App.users().filter(u => u.active !== false && !u.pin); if (np.length) out.push({ ic: '🔑', t: 'Profils sans code PIN', d: np.map(u => u.name).join(', '), v: 'users', w: 2 }); }
    else if (!App.db.settings.pin) out.push({ ic: '🔑', t: 'Mettre un code PIN', d: 'L\'application s\'ouvre sans code : n\'importe qui peut voir vos chiffres', v: 'settings', w: 2 });
    const fails = (App.db.audit || []).filter(e => e.kind === 'sec' && e.fail && e.date >= App.addDays(t, -1));
    if (fails.length) out.push({ ic: '🚨', t: 'Mauvais codes tapés', d: `${fails.length} essai(s) raté(s) depuis hier`, v: App.canView('journal') ? 'journal' : 'aicheck', w: 3 });
    if (App.syncConfigured && App.syncConfigured()) { const l = App.sync.last ? App.sync.last() : 0, d = l ? Math.floor((Date.now() - l) / 864e5) : null; if (App.sync.status === 'error' || d === null || d >= 2) out.push({ ic: '🔄', t: 'Synchronisation en retard', d: App.sync.status === 'error' ? 'La dernière synchronisation a échoué' : d === null ? 'Jamais synchronisé' : `Dernière synchronisation il y a ${d} jour(s)`, v: 'settings', w: 2 }); }
    if (App.bio && App.bio.ok() && !App.bio.mine()) out.push({ ic: '👆', t: 'Activer l\'empreinte', d: 'Ouverture plus rapide et plus sûre sur ce téléphone', v: App.multi() ? 'profile' : 'settings', w: 0 });
    return out;
  };
  { const m0 = App.aiMorning; App.aiMorning = () => { const M = m0(); M.items = M.items.concat(App.aiSecurity()).sort((a, b) => b.w - a.w); return M; }; }

  // ---------- Clôture du mois ----------
  App.aiClose = k => {
    const r = month(k || 0), t = App.today(), end = r[1] < t ? r[1] : t, mk = r[0].slice(0, 7), items = [];
    const add = (ok, t1, d, v, warn) => items.push({ ok, t: t1, d, v, warn });
    const open = unclosed(r[0], k ? end : App.addDays(t, -1));
    add(!open.length, 'Chaque journée clôturée', open.length ? `${open.length} journée(s) sans clôture : ${open.slice(0, 4).map(App.fdate).join(', ')}${open.length > 4 ? '…' : ''}` : 'Toutes les journées avec des mouvements sont clôturées', 'daily');
    const cnt = (App.db.caisse || []).filter(x => App.inRange(x.date, r)); add(cnt.length > 0, 'Caisse comptée', cnt.length ? `${cnt.length} comptage(s) ce mois` : 'Aucun comptage de caisse ce mois', 'aicash');
    const sl = App.slDue ? App.slDue() : 0; add(sl <= 0.004, 'Starlink reversé', sl > 0.004 ? `Il reste ${$u(sl)} à reverser` : 'Rien à reverser', 'starlink');
    const dd = App.canView('deposits') ? App.aiDepDue().filter(x => x.left !== null && x.left < 0) : []; add(!dd.length, 'Fonds en attente payés à temps', dd.length ? `${dd.length} dépôt(s) en retard` : 'Aucun dépôt en retard', 'deposits');
    const up = live(r).filter(i => App.invDue(i) > 0.004), upv = up.reduce((a, i) => a + App.usd(App.invDue(i), i.currency, i), 0); add(!up.length, 'Factures du mois encaissées', up.length ? `${up.length} facture(s) du mois pas encore payées : ${$u(upv)}` : 'Tout est encaissé', 'impayes', true);
    const exp = App.db.expenses.filter(e => App.inRange(e.date, r)); add(exp.length > 0, 'Dépenses saisies', exp.length ? `${exp.length} dépense(s) enregistrée(s)` : 'Aucune dépense saisie : loyer, transport, salaires…', 'expenses');
    const inv = (App.db.counts || []).filter(c => c.status === 'done' && App.inRange(c.date, r)); add(inv.length > 0, 'Inventaire du stock', inv.length ? 'Inventaire fait ce mois' : 'Pas d\'inventaire ce mois', 'inventory', true);
    if (App.canView('mine')) { const mc = (App.db.mcloses || []).some(c => c.month === mk); add(mc, 'Mois clôturé', mc ? 'Le mois est fermé aux modifications' : 'Fermez le mois une fois tout vérifié', 'mine', true); }
    return { r, items, done: items.filter(x => x.ok).length };
  };
  App.views.aiclose = (p = {}) => {
    const k = +(p.m || 0), K = App.aiClose(k), pc = Math.round(K.done / K.items.length * 100);
    return {
      title: 'Clôture du mois', back: 'ai', nav: 'more',
      html: hero('✅ Clôture du mois', `${mname(K.r)} · ${K.done} sur ${K.items.length} points en ordre.`)
        + `<div class="chips" style="margin-bottom:10px">${[[0, 'Ce mois'], [1, 'Mois dernier']].map(([v, l]) => `<button class="chip ${k === v ? 'on' : ''}" data-act="go" data-v="aiclose" data-p='{"m":${v}}'>${l}</button>`).join('')}</div>`
        + `<div class="card" style="margin-bottom:10px"><div class="spread"><b>Avancement</b><b>${pc} %</b></div><div style="height:10px;border-radius:6px;background:var(--line,#e5e7eb);margin-top:8px;overflow:hidden"><div style="height:100%;width:${pc}%;background:${pc === 100 ? 'var(--ok,#16a34a)' : 'var(--orange,#d5522f)'}"></div></div></div>`
        + K.items.map(x => `<button class="card item" data-act="go" data-v="${App.canView(x.v) ? x.v : 'aiclose'}" style="width:100%;text-align:left;margin-bottom:8px;display:flex;gap:12px;align-items:center"><span style="font-size:22px">${x.ok ? '✅' : x.warn ? '⚠️' : '⬜'}</span><div class="grow"><b>${esc(x.t)}</b><small style="display:block" class="mut">${esc(x.d)}</small></div><span class="mut">›</span></button>`).join('')
        + `<div class="bar" style="margin:6px 0 10px"><button class="btn" data-act="go" data-v="airep" style="flex:1">📝 Rapport du mois prêt à envoyer →</button></div>`
    };
  };
  // ---------- Objectifs du mois: real sales (kits and equipment, same figure as the home ring) and new subscribers ----------
  App.aiGoal = () => {
    const r = month(0), t = App.today(), S = App.db.settings, dim = +r[1].slice(8, 10), day = +t.slice(8, 10), left = dim - day + 1;
    const real = fin(r).real, goal = +S.goal || 0, gs = +S.goalSubs || 0;
    const subs = App.db.clients.filter(c => c.type === 'gere' && App.inRange(c.created || '', r)).length;
    const mk = (now, g) => g > 0 ? { now, g, pc: Math.min(100, Math.round(now / g * 100)), rest: Math.max(0, g - now), perDay: Math.max(0, g - now) / left, proj: now / day * dim, done: now >= g } : null;
    return { r, left, dim, day, sales: mk(real, goal), subs: mk(subs, gs), real, nsubs: subs, prev: fin(month(1)).real };
  };
  const bar = (pc, done) => `<div style="height:12px;border-radius:7px;background:var(--line,#e5e7eb);margin:8px 0;overflow:hidden"><div style="height:100%;width:${pc}%;background:${done ? 'var(--ok,#16a34a)' : pc >= 60 ? 'var(--orange,#d5522f)' : '#e5b044'}"></div></div>`;
  App.views.aigoal = () => {
    const G = App.aiGoal(), s = G.sales, b = G.subs, edit = App.guard('goal_ai');
    const block = (title, o, f, unit) => o ? card(`${o.done ? '🏆' : '🎯'} ${title}`, `<div class="spread"><span>${f(o.now)} sur ${f(o.g)}</span><b>${o.pc} %</b></div>${bar(o.pc, o.done)}`
      + (o.done ? `<p class="ok" style="margin:4px 0"><b>Bravo, objectif atteint !</b> ${o.now > o.g ? `Vous l'avez dépassé de ${f(o.now - o.g)}.` : ''}</p>`
        : row('Il reste', f(o.rest)) + row(`Par jour (${G.left} jour(s) restants)`, f(o.perDay)) + row('À ce rythme, fin du mois', `<span class="${o.proj >= o.g ? 'ok' : 'bad'}">${f(o.proj)}</span>`))) : '';
    const n0 = x => `${App.nf(Math.round(x * 10) / 10, x % 1 ? 1 : 0)}${unit0}`, unit0 = '';
    return {
      title: 'Objectifs du mois', back: 'ai', nav: 'more',
      html: hero('🎯 Objectifs du mois', `${mname(G.r)} · jour ${G.day} sur ${G.dim}.`)
        + (s || b ? '' : `<div class="empty">Aucun objectif fixé pour ce mois. Fixez un chiffre d'affaires à atteindre et un nombre de nouveaux abonnés : CISPOL AI vous dit chaque jour où vous en êtes.</div>`)
        + block('Chiffre d\'affaires (kits et matériel)', s, $u) + block('Nouveaux abonnés', b, n0)
        + (!s ? card('Chiffre d\'affaires du mois', row('Réalisé', $u(G.real)) + row('Mois dernier', $u(G.prev))) : '')
        + (!b ? card('Nouveaux abonnés du mois', row('Créés ce mois', G.nsubs)) : '')
        + (edit ? `<div class="bar" style="margin:6px 0 10px"><button class="btn" data-act="goal_ai" style="flex:1">🎯 ${s || b ? 'Modifier les objectifs' : 'Fixer les objectifs'}</button></div>` : '')
        + tips([
          s && !s.done && s.proj < s.g && `Au rythme actuel vous finirez à ${$u(s.proj)} : il manque ${$u(s.g - s.proj)}. Relancez les devis en attente et les impayés pour rattraper.`,
          s && !s.done && s.proj >= s.g && 'Vous êtes en avance : gardez le rythme.',
          b && !b.done && `Il faut ${App.nf(b.rest, 0)} nouvel(s) abonné(s) en ${G.left} jour(s) : proposez l'abonnement à chaque client qui achète un kit.`,
          !s && G.prev > 0 && `Idée d'objectif : ${$u(Math.ceil(G.prev * 1.1 / 10) * 10)}, soit 10 % de plus que le mois dernier.`
        ])
    };
  };
  App.actions.goal_ai = () => { const S = App.db.settings; App.modal('Objectifs du mois', `<p class="mut" style="margin-top:0">Chiffre d'affaires réel visé (kits et matériel, en dollars) : il s'affiche aussi en anneau sur l'accueil. Mettez 0 pour ne pas suivre un objectif.</p><div class="row">${App.f.num('g_goal', 'Chiffre d\'affaires ($)', S.goal || '', 'placeholder="Ex. 3000"')}${App.f.num('g_subs', 'Nouveaux abonnés', S.goalSubs || '', 'placeholder="Ex. 10"')}</div>`, () => { S.goal = Math.max(0, App.n('g_goal')); S.goalSubs = Math.max(0, Math.round(App.n('g_subs'))); App.save(); App.refresh(); }); };

  // ---------- Techniciens et installations ----------
  App.aiTech = () => {
    const r = month(0), t = App.today(), I = (App.db.installs || []).filter(x => !x.planned), T = App.db.technicians || [], nm = s => String(s || '').trim().toLowerCase();
    const jobsOf = x => I.filter(j => (j.techId && j.techId === x.id) || (!j.techId && nm(j.tech) && nm(j.tech) === nm(x.name)));
    const comm = (x, j) => j.techPaid ? (+j.techComm || 0) : x.ctype === 'pct' ? Math.round((+j.price || 0) * (+x.cval || 0)) / 100 : x.ctype === 'fixed' ? (+x.cval || 0) : 0;
    const L = T.map(x => { const J = jobsOf(x), due = J.filter(j => !j.techPaid).reduce((a, j) => a + comm(x, j), 0); return { x, n: J.length, month: J.filter(j => App.inRange(j.date, r)).length, n90: J.filter(j => j.date >= App.addDays(t, -89)).length, due, paid: J.filter(j => j.techPaid).reduce((a, j) => a + (+j.techComm || 0), 0), last: J.reduce((m, j) => j.date > m ? j.date : m, '') }; });
    const noTech = I.filter(j => !j.techId && !nm(j.tech)), monthN = I.filter(j => App.inRange(j.date, r)).length;
    // installation sold on an invoice (last 60 days) but no installation recorded for that client since
    const todo = App.db.invoices.filter(i => App.live(i) && i.clientId && i.date >= App.addDays(t, -59) && (i.lines || []).some(l => /^installation/i.test(l.desc || '')))
      .filter(i => !I.some(j => j.clientId === i.clientId && j.date >= i.date)).map(i => ({ i, c: App.client(i.clientId), age: App.diff(i.date, t) })).filter(x => x.c).sort((a, b) => b.age - a.age);
    return { L: L.sort((a, b) => b.n90 - a.n90 || b.n - a.n), noTech, todo, monthN, due: L.reduce((a, x) => a + x.due, 0) };
  };
  App.views.aitech = () => {
    const K = App.aiTech(), money = App.can('finance'), active = K.L.filter(x => x.n);
    return {
      title: 'Techniciens', back: 'ai', nav: 'more',
      html: hero('🧰 Techniciens et installations', `${K.monthN} installation(s) ce mois · ${K.L.length} technicien(s).`)
        + (K.todo.length ? card(`⏳ Installations vendues pas encore faites · ${K.todo.length}`, `<div class="list">${K.todo.slice(0, 8).map(x => `<button class="item" data-act="go" data-v="client" data-id="${x.c.id}"><div class="grow"><b>${esc(App.cname(x.c))}</b><small>${esc(x.i.number)} · facturée il y a ${x.age} j${x.c.phone ? ' · ' + esc(x.c.phone) : ''}</small></div><span class="pill ${x.age > 7 ? 'bad' : 'warn'}">${x.age > 7 ? 'en retard' : 'à faire'}</span></button>`).join('')}</div>`) : '')
        + (K.L.length ? card('🏅 Les plus actifs (90 jours)', active.length ? active.slice(0, 8).map((x, k) => row(`${['🥇', '🥈', '🥉'][k] || '•'} ${esc(x.x.name)} <small class="mut">${x.month} ce mois · ${x.n} en tout</small>`, `${x.n90} en 90 j`)).join('') : '<p class="mut">Aucune installation enregistrée pour vos techniciens.</p>') : '<div class="empty">Aucun technicien enregistré. Ajoutez-les dans Plus → Techniciens pour suivre leurs installations et leurs commissions.</div>')
        + (money && K.L.some(x => x.due > 0.004 || x.paid > 0.004) ? card(`💵 Commissions à payer · ${$u(K.due)}`, K.L.filter(x => x.due > 0.004 || x.paid > 0.004).sort((a, b) => b.due - a.due).map(x => `<button class="item" data-act="go" data-v="technician" data-id="${x.x.id}" style="width:100%"><div class="grow"><b>${esc(x.x.name)}</b><small>déjà payé ${$u(x.paid)}</small></div><b class="${x.due > 0.004 ? 'warn' : 'ok'}">${$u(x.due)}</b></button>`).join('')) : '')
        + (K.noTech.length ? card(`❔ Installations sans technicien · ${K.noTech.length}`, '<p class="mut" style="margin:0">Indiquez qui a fait chaque installation : sans cela, ni le classement ni les commissions ne sont justes.</p>') : '')
        + tips([K.todo.filter(x => x.age > 7).length && `${K.todo.filter(x => x.age > 7).length} installation(s) payée(s) attendent depuis plus d'une semaine : un client qui attend son installation risque de demander un remboursement.`, money && K.due > 0.004 && `Vous devez ${$u(K.due)} de commissions : payez-les depuis la fiche de chaque technicien pour garder leur confiance.`, K.L.some(x => x.x.active !== false && !x.n90) && `${K.L.filter(x => x.x.active !== false && !x.n90).map(x => x.x.name).join(', ')} n'a fait aucune installation en 90 jours.`])
    };
  };

  // ---------- Fournisseurs et prix d'achat ----------
  App.aiSupply = () => {
    const t = App.today(), from = App.addDays(t, -365), mv = (App.db.moves || []).filter(m => m.purchase && m.qty > 0 && +m.cost > 0 && m.date >= from).sort((a, b) => a.date.localeCompare(b.date));
    const by = {}; mv.forEach(m => (by[m.pid] = by[m.pid] || []).push(m));
    const rise = Object.entries(by).map(([pid, l]) => { const p = App.prod(pid); if (!p || l.length < 2) return null; const a = +l[0].cost, b = +l[l.length - 1].cost, d = Math.round((b - a) / a * 100), price = +p.price || 0;
      const m0 = price > 0 ? (price - a) / price : 0, m1 = price > 0 ? (price - b) / price : 0, sug = m0 > 0 && m0 < 0.95 ? Math.ceil(b / (1 - m0)) : 0;
      return { p, a, b, d, n: l.length, first: l[0].date, lastD: l[l.length - 1].date, price, m0: Math.round(m0 * 100), m1: Math.round(m1 * 100), sug, sups: new Set(l.map(x => x.supplierId).filter(Boolean)).size }; }).filter(Boolean);
    // spend by supplier over 12 months: purchases (bills) and stock entries tied to a supplier
    const sp = {}; (App.db.purchases || []).filter(b => b.date >= from).forEach(b => { const k = b.supplierId || b.supplierName || '?'; sp[k] = (sp[k] || 0) + App.usd(App.purchaseTotal(b), b.currency, b); });
    if (!Object.keys(sp).length) mv.filter(m => m.supplierId).forEach(m => { sp[m.supplierId] = (sp[m.supplierId] || 0) + m.qty * m.cost; });
    const tot = Object.values(sp).reduce((a, v) => a + v, 0), sups = Object.entries(sp).map(([k, v]) => ({ name: (App.supplier(k) || {}).name || k, id: App.supplier(k) ? k : '', v, pc: pct(v, tot) })).sort((a, b) => b.v - a.v);
    const single = Object.entries(by).filter(([, l]) => l.length >= 2 && new Set(l.map(x => x.supplierId).filter(Boolean)).size === 1).map(([pid]) => App.prod(pid)).filter(Boolean);
    return { up: rise.filter(x => x.d >= 5).sort((a, b) => b.d - a.d), down: rise.filter(x => x.d <= -5).sort((a, b) => a.d - b.d), all: rise, sups, tot, single, n: mv.length };
  };
  App.views.aisupply = () => {
    const K = App.aiSupply(), raise = K.up.filter(x => x.sug > x.price);
    return {
      title: 'Fournisseurs', back: 'ai', nav: 'more',
      html: hero('🏭 Fournisseurs et prix d\'achat', 'Calculé sur les entrées de stock et les achats des 12 derniers mois.')
        + (!K.n && !K.tot ? '<div class="empty">Pas encore assez d\'achats : enregistrez vos entrées de stock avec leur prix d\'achat et le fournisseur.</div>' : '')
        + (K.up.length ? card(`📈 Prix d'achat en hausse · ${K.up.length}`, K.up.slice(0, 8).map(x => row(`${esc(x.p.name)} <small class="mut">${$u(x.a)} → ${$u(x.b)} depuis ${App.fdate(x.first)}</small>`, `<span class="bad">+${x.d} %</span>`)).join('')) : '')
        + (raise.length ? card(`🏷️ Prix de vente à revoir · ${raise.length}`, raise.slice(0, 8).map(x => row(`${esc(x.p.name)} <small class="mut">vendu ${$u(x.price)} · marge ${x.m0} % → ${x.m1} %</small>`, `${$u(x.sug)}`, '<small class="mut">conseillé</small>')).join('') + '<p class="mut" style="margin:6px 0 0">Prix conseillé = celui qui garde votre marge d\'avant la hausse.</p>') : '')
        + (K.down.length ? card(`📉 Prix d'achat en baisse · ${K.down.length}`, K.down.slice(0, 5).map(x => row(`${esc(x.p.name)} <small class="mut">${$u(x.a)} → ${$u(x.b)}</small>`, `<span class="ok">${x.d} %</span>`)).join('')) : '')
        + (K.sups.length ? card(`🤝 Achats par fournisseur · ${$u(K.tot)}`, K.sups.slice(0, 8).map(x => row(x.id ? `<a href="#" data-act="go" data-v="supplier" data-id="${x.id}">${esc(x.name)}</a>` : esc(x.name), $u(x.v), `<span class="pill ${x.pc >= 70 ? 'bad' : 'ok'}">${x.pc} %</span>`)).join('')) : '')
        + tips([
          K.sups[0] && K.sups[0].pc >= 70 && K.tot > 0 && `${K.sups[0].pc} % de vos achats passent par ${esc(K.sups[0].name)} : s'il augmente ses prix ou tombe en rupture, toute votre activité s'arrête. Gardez un deuxième fournisseur.`,
          raise.length && `${raise.length} produit(s) coûtent plus cher qu'avant alors que vous les vendez au même prix : votre bénéfice baisse sans que vous le voyiez.`,
          K.single.length && `${K.single.length} produit(s) ne sont achetés que chez un seul fournisseur : ${K.single.slice(0, 3).map(p => esc(p.name)).join(', ')}${K.single.length > 3 ? '…' : ''}. Demandez un autre prix pour comparer.`,
          K.down.length && 'Des prix d\'achat ont baissé : c\'est le moment de faire du stock sur ces produits.'
        ])
    };
  };

  // ---------- Taux de change ----------
  App.aiRate = () => {
    const t = App.today(), h = (App.db.settings.rates || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.ts || 0) - (b.ts || 0)), lastR = h[h.length - 1];
    const age = lastR ? App.diff(lastR.date, t) : null, r = month(0), L = live(r), tot = L.reduce((a, i) => a + val(i), 0), cdf = L.filter(i => i.currency === 'CDF').reduce((a, i) => a + val(i), 0);
    const recent = App.db.invoices.some(i => i.currency === 'CDF' && i.date >= App.addDays(t, -30)) || App.db.payments.some(p => p.currency === 'CDF' && p.date >= App.addDays(t, -30));
    const prev = h.length > 1 ? +h[h.length - 2].rate : null;
    return { rate: App.rate(), age, set: !!lastR, cdfPc: pct(cdf, tot), cdf, recent, prev, change: prev ? Math.round((App.rate() - prev) / prev * 1000) / 10 : null };
  };
  { const f0 = App.views.aifin; App.views.aifin = p => { const r = f0(p), K = App.aiRate(); if (!K.recent && !K.set) return r;
    const c = card('💱 Taux de change', row('Taux actuel', `1 $ = ${App.nf(K.rate, 0)} CDF`, K.change ? `<span class="pill ${K.change > 0 ? 'warn' : 'ok'}">${K.change > 0 ? '+' : ''}${K.change} %</span>` : '') + row('Mis à jour', K.age === null ? '<span class="bad">jamais</span>' : K.age === 0 ? 'aujourd\'hui' : `<span class="${K.age >= 7 ? 'bad' : ''}">il y a ${K.age} j</span>`) + row('Ventes du mois en francs', `${K.cdfPc} %`)
      + (App.guard('rate_edit') ? `<div class="bar" style="margin-top:8px"><button class="btn sec" data-act="rate_edit" style="flex:1">Changer le taux</button></div>` : ''));
    const i = r.html.indexOf('<div class="card" style="margin-bottom:10px"><b style="font-size:16px">💡'); r.html = i > 0 ? r.html.slice(0, i) + c + r.html.slice(i) : r.html + c; return r; }; }

  // ---------- Livraisons ----------
  App.aiDeliv = () => {
    const t = App.today(), from = App.addDays(t, -89), D = (App.db.deliveries || []).filter(d => (d.date || t) >= from);
    const who = d => d.driverId ? ((App.users().find(u => u.id === d.driverId) || {}).name || d.driverName || '?') : (d.driverName || 'Non assigné');
    const done = D.filter(d => d.status === 'done'), failed = D.filter(d => d.status === 'failed'), late = (App.db.deliveries || []).filter(d => !['done', 'failed'].includes(d.status) && (d.date || t) < t).map(d => ({ d, c: App.client(d.clientId), age: App.diff(d.date, t) })).sort((a, b) => b.age - a.age);
    const delays = done.filter(d => d.doneAt && d.date).map(d => Math.max(0, App.diff(d.date, d.doneAt))), avg = delays.length ? Math.round(delays.reduce((a, v) => a + v, 0) / delays.length * 10) / 10 : null;
    const by = {}; D.forEach(d => { const k = who(d), x = by[k] = by[k] || { name: k, n: 0, done: 0, failed: 0, ontime: 0 }; x.n++; if (d.status === 'done') { x.done++; if (d.doneAt && d.doneAt <= d.date) x.ontime++; } if (d.status === 'failed') x.failed++; });
    const drivers = Object.values(by).map(x => ({ ...x, rel: x.done + x.failed ? Math.round(x.done / (x.done + x.failed) * 100) : null, on: x.done ? Math.round(x.ontime / x.done * 100) : null })).sort((a, b) => (b.rel ?? -1) - (a.rel ?? -1) || b.done - a.done);
    // cash collected on delivery in the last 30 days on a day that was not closed yet: money still in the driver's pocket
    const open = new Set(unclosed(App.addDays(t, -29), t));
    const cash = (App.db.deliveries || []).filter(d => d.status === 'done' && +d.collected > 0 && d.doneAt >= App.addDays(t, -29)).map(d => ({ d, name: who(d), usd: App.usd(+d.collected, d.collectedCur || 'USD'), open: open.has(d.doneAt), c: App.client(d.clientId) }));
    const pend = cash.filter(x => x.open), pendBy = {}; pend.forEach(x => { pendBy[x.name] = (pendBy[x.name] || 0) + x.usd; });
    return { n: D.length, done, failed, late, avg, drivers, cash, pend, pendBy, failPc: pct(failed.length, done.length + failed.length) };
  };
  App.views.aideliv = () => {
    const K = App.aiDeliv(), tot = K.cash.reduce((a, x) => a + x.usd, 0);
    return {
      title: 'Livraisons', back: 'ai', nav: 'more',
      html: hero('🚚 Livraisons', 'Les 90 derniers jours : délais, retards, livreurs les plus fiables, argent encaissé à la livraison.')
        + (!K.n && !K.late.length ? '<div class="empty">Aucune livraison sur les 90 derniers jours.</div>' : card('En bref', row('Livraisons', K.n) + row('Livrées', K.done.length) + row('Non livrées', K.failed.length, K.failed.length ? `<span class="pill ${K.failPc > 15 ? 'bad' : 'warn'}">${K.failPc} %</span>` : '') + row('Délai moyen', K.avg === null ? '—' : K.avg === 0 ? 'le jour même' : `${App.nf(K.avg, K.avg % 1 ? 1 : 0)} j`) + row('Encaissé à la livraison (30 j)', $u(tot))))
        + (K.late.length ? card(`⏰ En retard · ${K.late.length}`, `<div class="list">${K.late.slice(0, 8).map(x => `<button class="item" data-act="go" data-v="livraisons"><div class="grow"><b>${esc(App.cname(x.c))}</b><small>${esc(x.d.items || x.d.address || '')}${x.d.driverName ? ' · ' + esc(x.d.driverName) : ''}</small></div><span class="pill bad">${x.age} j</span></button>`).join('')}</div>`) : '')
        + (K.pend.length ? card(`💵 Argent encaissé, journée pas encore clôturée · ${$u(K.pend.reduce((a, x) => a + x.usd, 0))}`, Object.entries(K.pendBy).sort((a, b) => b[1] - a[1]).map(([n, v]) => row(esc(n), $u(v))).join('') + '<p class="mut" style="margin:6px 0 0">Vérifiez que le livreur a bien remis cet argent, puis clôturez la journée.</p>') : '')
        + (K.drivers.length ? card('🏅 Livreurs', K.drivers.map(x => row(`${esc(x.name)} <small class="mut">${x.done} livrée(s)${x.failed ? ` · ${x.failed} échec(s)` : ''}${x.on !== null ? ` · ${x.on} % à l'heure` : ''}</small>`, x.rel === null ? '—' : `${x.rel} %`, '<small class="mut">réussite</small>')).join('')) : '')
        + tips([K.late.length && `${K.late.length} livraison(s) auraient dû être faites : appelez le client pour fixer un nouveau jour.`, K.failPc > 15 && `${K.failPc} % des livraisons échouent : appelez le client avant de partir pour confirmer l'adresse et sa présence.`, K.pend.length && 'De l\'argent encaissé à la livraison n\'est pas encore passé par la clôture du jour : faites le point avec chaque livreur le soir même.', K.avg !== null && K.avg > 2 && `Une livraison prend en moyenne ${App.nf(K.avg, 1)} jours : prévoyez les livraisons dès la vente.`])
    };
  };
  // Aujourd'hui: goal progress and the exchange rate reminder
  { const m1 = App.aiMorning; App.aiMorning = () => { const M = m1(), more = [];
    if (App.can('finance') && App.canView('aigoal')) { const G = App.aiGoal(), s = G.sales;
      if (s) more.push(s.done ? { ic: '🏆', t: 'Objectif du mois atteint', d: `${$u(s.now)} sur ${$u(s.g)} : bravo !`, v: 'aigoal', w: 0 } : { ic: '🎯', t: `Objectif du mois : ${s.pc} %`, d: `Encore ${$u(s.rest)}, soit ${$u(s.perDay)} par jour pendant ${G.left} jour(s)`, v: 'aigoal', w: s.proj < s.g && G.left <= 10 ? 2 : 1 }); }
    { const K = App.aiRate(); if (K.recent && (K.age === null || K.age >= 7)) more.push({ ic: '💱', t: 'Mettre à jour le taux de change', d: K.age === null ? `Taux jamais saisi (1 $ = ${App.nf(K.rate, 0)} CDF par défaut)` : `Dernier taux saisi il y a ${K.age} jours : 1 $ = ${App.nf(K.rate, 0)} CDF`, v: App.canView('settings') ? 'settings' : 'aifin', w: K.age === null || K.age >= 14 ? 2 : 1 }); }
    M.items = M.items.concat(more).sort((a, b) => b.w - a.w); return M; }; }
  const GROUPS = [
    ['aimorning', '☀️', 'Aujourd\'hui', 'Ce qu\'il faut faire aujourd\'hui, le plus urgent en premier', [['aimorning', 'Aujourd\'hui']]],
    ['money', '💰', 'Argent', 'Objectifs, caisse, budget, bénéfices, simulation, contrôle, équipe', [['aifin', 'Résumé'], ['aigoal', 'Objectifs'], ['aicash', 'Caisse'], ['aiexp', 'Dépenses'], ['aibudget', 'Budget'], ['aieve', 'Caisse du soir'], ['aiprofit', 'Bénéfices'], ['aiforecast', 'Prévisions'], ['aisim', 'Et si… ?'], ['aidup', 'Doublons'], ['aicheck', 'Contrôle'], ['aiteam', 'Équipe']]],
    ['people', '👥', 'Clients', 'Messages prêts, ventes à faire, dettes, devis, livraisons', [['airisk', 'Risques et alertes'], ['aimsg', 'Messages prêts'], ['aiupsell', 'Ventes à faire'], ['aiaging', 'Dettes anciennes'], ['aiquotes', 'Devis à relancer'], ['aideliv', 'Livraisons'], ['aicom', 'Meilleurs clients']]],
    ['subs', '📡', 'Abonnés', 'Expirations, fidélité, départs, matériel, techniciens', [['aisubs', 'Expirations'], ['aichurn', 'Fidélité et départs'], ['aigear', 'Matériel'], ['aitech', 'Techniciens']]],
    ['inst', '🔧', 'Installations', 'Toutes les installations, aussi pour les clients d\'autres entreprises : registre, repères, anciennes', [['aiinst', 'Registre'], ['aiinstzone', 'Repères'], ['aiinstold', 'Anciennes']]],
    ['aistock', '📦', 'Stock', 'Quoi commander et quand, prix conseillés, fournisseurs, écarts', [['aistock', 'Stock'], ['aiorder', 'Calendrier'], ['aiprice', 'Prix conseillés'], ['aisupply', 'Fournisseurs'], ['aidrift', 'Écarts']]],
    ['airep', '📝', 'Rapport du mois', 'Semaine, résumé du mois, tendances, clôture', [['airep', 'Rapport'], ['aiweek', 'Semaine'], ['aitrend', 'Tendances'], ['aiclose', 'Clôture du mois']]],
    ['ads', '📣', 'Publicité', 'Campagnes, d\'où viennent les clients, textes de pub prêts', [['aiads', 'Campagnes'], ['aiadtext', 'Textes de pub']]]
  ];
  const hbar = (pc, color) => `<div style="height:10px;border-radius:6px;background:var(--line,#e5e7eb);margin:4px 0 8px;overflow:hidden"><div style="height:100%;width:${Math.max(0, Math.min(100, pc))}%;background:${color || 'var(--orange,#d5522f)'}"></div></div>`;

  // ---------- Budget: a monthly ceiling per expense category ----------
  App.aiBudget = () => {
    const r = month(0), t = App.today(), dim = +r[1].slice(8, 10), day = +t.slice(8, 10), B = App.db.settings.budgets || {}, spent = expCats(r), prev = expCats(month(1));
    const cats = [...new Set(App.EXP_CATS.concat(Object.keys(spent), Object.keys(B)))];
    const L = cats.map(k => { const b = +B[k] || 0, s = spent[k] || 0; return { k, b, s, prev: prev[k] || 0, pc: b ? Math.round(s / b * 100) : null, proj: s / day * dim }; }).filter(x => x.b || x.s);
    const set = L.filter(x => x.b), over = set.filter(x => x.s > x.b), near = set.filter(x => x.s <= x.b && x.pc >= 80);
    return { r, L: L.sort((a, b) => (b.pc ?? -1) - (a.pc ?? -1) || b.s - a.s), set, over, near, tot: L.reduce((a, x) => a + x.s, 0), totB: set.reduce((a, x) => a + x.b, 0), day, dim };
  };
  App.views.aibudget = () => {
    const K = App.aiBudget(), edit = App.guard('ai_budget');
    return {
      title: 'Budget', back: 'ai', nav: 'more',
      html: hero('🧾 Budget du mois', `${mname(K.r)} · ${$u(K.tot)} dépensés${K.totB ? ` sur ${$u(K.totB)} prévus` : ''}.`)
        + (!K.set.length ? '<div class="empty">Aucun budget fixé. Donnez un plafond à chaque catégorie de dépenses (loyer, transport, salaires…) : CISPOL AI vous prévient avant de le dépasser.</div>' : '')
        + (K.L.length ? card('Par catégorie', K.L.map(x => `<div style="margin:8px 0"><div class="spread"><span>${esc(x.k)}</span><b class="${x.b && x.s > x.b ? 'bad' : ''}">${$u(x.s)}${x.b ? ` / ${$u(x.b)}` : ''}</b></div>${x.b ? hbar(x.pc, x.s > x.b ? 'var(--bad,#dc2626)' : x.pc >= 80 ? 'var(--orange,#d5522f)' : 'var(--ok,#16a34a)') + `<small class="mut">${x.s > x.b ? `Dépassé de ${$u(x.s - x.b)}` : `Reste ${$u(x.b - x.s)}`}${x.proj > x.b && x.s <= x.b ? ` · à ce rythme ${$u(x.proj)} en fin de mois` : ''}</small>` : `<small class="mut">pas de budget · mois dernier ${$u(x.prev)}</small>`}</div>`).join('')) : '<div class="empty">Aucune dépense ce mois.</div>')
        + (edit ? `<div class="bar" style="margin:6px 0 10px"><button class="btn" data-act="ai_budget" style="flex:1">🧾 ${K.set.length ? 'Modifier les budgets' : 'Fixer les budgets'}</button></div>` : '')
        + tips([K.over.length && `${K.over.map(x => x.k).join(', ')} : budget dépassé. Reportez les dépenses non urgentes au mois prochain.`, K.near.length && `${K.near.map(x => `${x.k} (${x.pc} %)`).join(', ')} : bientôt au plafond.`, !K.set.length && K.L.length && 'Idée : prenez les dépenses du mois dernier comme budget de départ, puis baissez de 10 % là où c\'est possible.'])
    };
  };
  App.actions.ai_budget = () => { const B = App.db.settings.budgets || {}, prev = expCats(month(1)), cats = [...new Set(App.EXP_CATS.concat(Object.keys(B)))];
    App.modal('Budget par mois ($)', `<p class="mut" style="margin-top:0">Plafond de dépenses par mois pour chaque catégorie. Laissez vide pour ne pas suivre.</p>${cats.map((k, i) => App.f.num('bg_' + i, k, B[k] || '', `placeholder="${prev[k] ? 'mois dernier ' + Math.round(prev[k]) : 'Ex. 100'}"`)).join('')}`, () => { const o = {}; cats.forEach((k, i) => { const v = App.n('bg_' + i); if (v > 0) o[k] = v; }); App.db.settings.budgets = o; App.save(); App.refresh(); }); };

  // ---------- Simulation "et si… ?" on the last 3 months ----------
  let simP = { pid: '', pct: 0, vol: 0, lost: 0, gain: 0, cost: 0 };
  App.aiSimBase = () => {
    const r = last(90), f = fin(r), P = products(r), live3 = live(r);
    let subM = 0; live3.forEach(i => i.lines.forEach(l => { if (/^abonnement/i.test(l.desc || '')) subM += App.usd(l.qty * (l.price - (l.cost || 0)), i.currency, i); }));
    const act = App.aiSubs().active.length + App.aiSubs().grace.length, goods = P.reduce((a, x) => a + x.rev - x.cost, 0);
    return { ca: f.ca / 3, margin: f.margin / 3, exp: f.exp / 3, net: f.net / 3, P, goods: goods / 3, perSub: act ? subM / 3 / act : 0, act };
  };
  App.aiSim = (o = simP) => {
    const B = App.aiSimBase(), p = o.pid && o.pid !== '*' ? B.P.find(x => x.name === (App.prod(o.pid) || {}).name) : null;
    const priceGain = o.pid === '*' ? B.P.reduce((a, x) => a + x.rev, 0) / 3 * (+o.pct || 0) / 100 : p ? p.rev / 3 * (+o.pct || 0) / 100 : 0;
    const volGain = B.goods * (+o.vol || 0) / 100, subGain = ((+o.gain || 0) - (+o.lost || 0)) * B.perSub, cost = +o.cost || 0;
    const net = B.net + priceGain + volGain + subGain - cost;
    return { B, priceGain, volGain, subGain, cost, net, diff: net - B.net, any: !!(o.pct || o.vol || o.lost || o.gain || o.cost) };
  };
  App.views.aisim = () => {
    const S = App.aiSim(), B = S.B, P = App.db.products.slice().sort((a, b) => a.name.localeCompare(b.name)), o = simP;
    const line = (l, v) => Math.abs(v) > 0.004 ? row(l, `<span class="${v < 0 ? 'bad' : 'ok'}">${v > 0 ? '+' : ''}${$u(v)}</span>`) : '';
    return {
      title: 'Simulation', back: 'ai', nav: 'more',
      html: hero('🧮 Et si… ?', 'Changez un chiffre : CISPOL AI calcule l\'effet sur votre bénéfice d\'un mois, à partir de vos 3 derniers mois.')
        + card('Votre mois moyen (3 derniers mois)', row('Chiffre d\'affaires', $u(B.ca)) + row('Marge', $u(B.margin)) + row('Dépenses', $u(B.exp)) + row('Bénéfice net', `<span class="${B.net < 0 ? 'bad' : 'ok'}">${$u(B.net)}</span>`) + (B.act ? row('Marge par abonné et par mois', $u(B.perSub)) : ''))
        + `<div class="card" style="margin-bottom:10px"><b style="font-size:16px">Vos changements</b>
          ${App.f.sel('sm_pid', 'Changer le prix de', [['', '— Aucun produit —'], ['*', 'Tous les produits'], ...P.map(x => [x.id, x.name])], o.pid)}
          <div class="row">${App.f.text('sm_pct', 'Prix : + ou − %', o.pct || '', 'inputmode="decimal" placeholder="Ex. 10 ou -5"')}${App.f.text('sm_vol', 'Ventes : + ou − %', o.vol || '', 'inputmode="decimal" placeholder="Ex. 20 ou -10"')}</div>
          <div class="row">${App.f.num('sm_gain', 'Nouveaux abonnés', o.gain || '', 'placeholder="Ex. 5"')}${App.f.num('sm_lost', 'Abonnés perdus', o.lost || '', 'placeholder="Ex. 3"')}</div>
          ${App.f.num('sm_cost', 'Nouvelle dépense par mois ($)', o.cost || '', 'placeholder="Ex. 200 (salaire, loyer…)"')}
          <div class="bar" style="margin-top:8px"><button class="btn" data-act="ai_sim" style="flex:1">🧮 Calculer</button>${S.any ? '<button class="btn sec" data-act="ai_simreset">Effacer</button>' : ''}</div></div>`
        + (S.any ? card(`Résultat : ${$u(S.net)} de bénéfice par mois`, line('Effet du prix', S.priceGain) + line('Effet du volume de ventes', S.volGain) + line('Effet des abonnés', S.subGain) + line('Nouvelle dépense', -S.cost) + row('Différence', `<span class="${S.diff < 0 ? 'bad' : 'ok'}">${S.diff > 0 ? '+' : ''}${$u(S.diff)}</span>`, `<small class="mut">${S.diff > 0 ? '+' : ''}${$u(S.diff * 12)} sur un an</small>`)) : '')
        + tips([S.any && S.cost > 0 && B.perSub > 0 && `Pour payer cette dépense de ${$u(S.cost)}, il faut environ ${Math.ceil(S.cost / B.perSub)} abonné(s) de plus.`, S.any && S.diff < 0 && 'Ce changement fait baisser votre bénéfice : cherchez ce qui peut le compenser (prix, nouveaux abonnés, dépenses).', 'Le calcul suppose que vous vendez autant qu\'avant au nouveau prix : une forte hausse peut faire fuir des clients.'])
    };
  };
  App.actions.ai_sim = () => { simP = { pid: App.v('sm_pid'), pct: App.n('sm_pct'), vol: App.n('sm_vol'), gain: Math.round(App.n('sm_gain')), lost: Math.round(App.n('sm_lost')), cost: App.n('sm_cost') }; App.refresh(); };
  App.actions.ai_simreset = () => { simP = { pid: '', pct: 0, vol: 0, lost: 0, gain: 0, cost: 0 }; App.refresh(); };

  // ---------- Équipe: what each profile did over 30 days (journal) ----------
  App.aiTeam = () => {
    const t = App.today(), from = App.addDays(t, -29), A = (App.db.audit || []).filter(e => e.date >= from && e.by), m = {};
    const inv = txt => { const n = (txt.match(/facture (\S+)/) || [])[1]; return n && App.db.invoices.find(i => i.number === n); };
    A.forEach(e => { const x = m[e.by] = m[e.by] || { name: e.by, role: e.role, sales: 0, n: 0, disc: 0, nd: 0, pays: 0, del: 0, edits: 0, last: '' };
      if (e.date > x.last) x.last = e.date;
      if (e.coll === 'invoices' && e.kind === 'add') { const i = inv(e.text || ''); if (i && App.live(i)) { x.n++; x.sales += val(i); const tot = App.usd(App.invTotal(i), i.currency, i); if (tot - val(i) > 0.004) { x.nd++; x.disc += tot - val(i); } } }
      if (e.coll === 'payments' && (e.kind === 'pay' || e.kind === 'add')) x.pays++;
      if (e.kind === 'del') x.del++;
      if (e.coll === 'payments' && e.kind === 'edit') x.edits++; });
    const L = Object.values(m).sort((a, b) => b.sales - a.sales);
    return { L, best: L.find(x => x.sales > 0), multi: App.multi() };
  };
  App.views.aiteam = () => {
    const K = App.aiTeam();
    return {
      title: 'Équipe', back: 'ai', nav: 'more',
      html: hero('👥 Équipe et vendeurs', 'Ce que chaque profil a fait ces 30 derniers jours, d\'après le journal d\'activité.')
        + (!K.multi ? '<div class="empty">Un seul profil utilise l\'application. Créez un profil par personne (Plus → Profils) pour voir les ventes et les remises de chacun.</div>' : '')
        + (K.best ? card('🏆 Vendeur du mois', `<p style="margin:4px 0"><b>${esc(K.best.name)}</b> : ${$u(K.best.sales)} sur ${K.best.n} facture(s).</p>`) : '')
        + (K.L.length ? K.L.map(x => card(`${esc(x.name)} <small class="mut">${esc((App.ROLES[x.role] || {}).label || x.role || '')}</small>`, row('Ventes', `${$u(x.sales)}`, `<small class="mut">${x.n} facture(s)</small>`) + row('Remises accordées', x.nd ? `<span class="${x.disc > x.sales * 0.1 ? 'bad' : ''}">${$u(x.disc)}</span>` : '—', x.nd ? `<small class="mut">${x.nd} facture(s)</small>` : '') + row('Paiements saisis', x.pays) + row('Suppressions', x.del ? `<span class="bad">${x.del}</span>` : 0) + (x.edits ? row('Paiements modifiés', `<span class="bad">${x.edits}</span>`) : '') + row('Dernière activité', App.fdate(x.last)))).join('') : (K.multi ? '<div class="empty">Aucune activité enregistrée sur 30 jours.</div>' : ''))
        + tips([K.L.filter(x => x.sales > 0 && x.disc > x.sales * 0.1).map(x => `${x.name} accorde beaucoup de remises (${$u(x.disc)}) : fixez une remise maximale.`)[0], K.L.some(x => x.del >= 3) && 'Plusieurs suppressions par un même profil : vérifiez dans Contrôle et le journal.', K.best && `Félicitez ${K.best.name} : un mot d'encouragement motive toute l'équipe.`])
    };
  };

  // ---------- Messages prêts: today's WhatsApp messages, written in advance ----------
  const sentM = new Set();
  App.aiMsgs = () => {
    const out = [], co = App.db.settings.company.name, S = App.aiSubs();
    S.soon.filter(x => x.s.left <= 3).concat(S.grace).forEach(x => out.push({ k: 'sub', id: x.c.id, c: x.c, ic: '📡', what: x.s.status === 'sursis' ? 'Abonnement en sursis' : x.s.left === 0 ? 'Abonnement : fin aujourd\'hui' : `Abonnement : fin dans ${x.s.left} j`, phone: x.c.phone, msg: App.reminderText(x.c) }));
    if (App.can('finance')) unpaid().filter(x => x.age >= 7).slice(0, 15).forEach(x => { const c = App.client(x.i.clientId); if (c) out.push({ k: 'inv', id: x.i.id, c, ic: '💰', what: `Impayé ${x.i.number} · ${$u(x.due)} · ${x.age} j`, phone: c.phone, msg: App.unpaidText(x.i, c) }); });
    if (App.canView('aiquotes')) App.aiQuotes().late.forEach(x => out.push({ k: 'quote', id: x.x.id, c: x.c, name: x.name, ic: '📝', what: `${x.k === 'pro' ? 'Pro forma' : 'Devis'} ${x.no} · ${$u(x.tot)} · ${x.age} j`, phone: x.phone, msg: `Bonjour ${x.name}, je reviens vers vous au sujet de notre ${x.k === 'pro' ? 'pro forma' : 'devis'} ${x.no} (${$u(x.tot)}). Avez-vous pu y réfléchir ? Je reste disponible pour toute question. ${co}` }));
    const t = App.today(); (App.db.deliveries || []).filter(d => !['done', 'failed'].includes(d.status) && (d.date || t) <= t).forEach(d => { const c = App.client(d.clientId); if (c) out.push({ k: 'deliv', id: d.id, c, ic: '🚚', what: `Livraison ${d.date < t ? 'en retard' : 'aujourd\'hui'}${d.items ? ' · ' + d.items : ''}`, phone: d.phone || c.phone, msg: `Bonjour ${App.cname(c)}, ${d.date < t ? 'nous nous excusons pour le retard : ' : ''}votre livraison${d.items ? ' (' + d.items + ')' : ''} est prévue aujourd'hui. Merci de nous confirmer votre présence${d.address ? ' à ' + d.address : ''}. ${co}` }); });
    out.forEach(x => { x.key = x.k + ':' + x.id; x.sent = sentM.has(x.key) || (x.k === 'sub' && x.c.lastRemind === t); });
    return out;
  };
  App.views.aimsg = () => {
    const M = App.aiMsgs(), todo = M.filter(x => !x.sent), groups = [['sub', 'Abonnés'], ['inv', 'Impayés'], ['quote', 'Devis'], ['deliv', 'Livraisons']];
    const it = x => `<div class="item" style="${x.sent ? 'opacity:.55' : ''}"><span class="ico">${x.ic}</span><div class="grow"><b>${esc(x.name || App.cname(x.c))}</b><small>${esc(x.what)}</small><small class="mut" style="display:block;white-space:normal">${esc(x.msg.slice(0, 110))}${x.msg.length > 110 ? '…' : ''}</small></div>${x.phone ? `<button class="btn sm${x.sent ? ' sec' : ''}" data-act="ai_msg" data-k="${x.key}">${x.sent ? '✓ ' : ''}💬</button>` : '<span class="mut">pas de n°</span>'}</div>`;
    return {
      title: 'Messages prêts', back: 'ai', nav: 'more',
      html: hero('💬 Messages prêts', `${todo.length} message(s) WhatsApp à envoyer aujourd'hui, déjà écrits.`)
        + (M.length ? groups.map(([k, l]) => { const g = M.filter(x => x.k === k); return g.length ? card(`${l} · ${g.filter(x => !x.sent).length} / ${g.length}`, `<div class="list">${g.map(it).join('')}</div>`) : ''; }).join('') : '<div class="empty">Aucun message à envoyer aujourd\'hui. 👍</div>')
        + tips([todo.length && 'Touchez 💬 : WhatsApp s\'ouvre avec le message prêt, il ne reste qu\'à l\'envoyer. La ligne passe en gris une fois faite.', M.some(x => !x.phone) && 'Certains clients n\'ont pas de numéro : complétez leur fiche.', 'Les messages des abonnés se modifient dans Paramètres → Messages.'])
    };
  };
  App.actions.ai_msg = d => { const x = App.aiMsgs().find(m => m.key === d.k); if (!x || !x.phone) return App.toast('Pas de numéro de téléphone');
    window.open(App.waUrl(x.phone, x.msg), '_blank', 'noopener'); sentM.add(x.key);
    if (x.c) { if (x.k === 'sub') x.c.lastRemind = App.today(); App.log(x.c.id, 'Message WhatsApp ouvert : ' + x.what); App.save(); } App.refresh(); };

  // ---------- Écarts d'inventaire: products that are often short when counted ----------
  App.aiDrift = () => {
    const C = (App.db.counts || []).filter(c => c.status === 'done' && c.date >= App.addDays(App.today(), -365)), m = {};
    C.forEach(c => (c.lines || []).forEach(l => { if (l.counted == null) return; const d = l.counted - l.theo; if (Math.abs(d) < 1e-9) return; const p = App.prod(l.pid); if (!p) return;
      const x = m[l.pid] = m[l.pid] || { p, lossQ: 0, gainQ: 0, n: 0, nL: 0, last: '' }; x.n++; if (d < 0) { x.lossQ -= d; x.nL++; } else x.gainQ += d; if (c.date > x.last) x.last = c.date; }));
    const L = Object.values(m).map(x => ({ ...x, value: x.lossQ * (+x.p.cost || 0) })).sort((a, b) => b.value - a.value || b.lossQ - a.lossQ);
    return { C, L, loss: L.filter(x => x.lossQ > 0), repeat: L.filter(x => x.nL >= 2), value: L.reduce((a, x) => a + x.value, 0), last: C.reduce((a, c) => c.date > a ? c.date : a, '') };
  };
  App.views.aidrift = () => {
    const K = App.aiDrift(), costs = App.can('costs'), age = K.last ? App.diff(K.last, App.today()) : null;
    return {
      title: 'Écarts d\'inventaire', back: 'ai', nav: 'more',
      html: hero('🔍 Écarts d\'inventaire', `${K.C.length} inventaire(s) sur 12 mois${K.last ? ` · dernier le ${App.fdate(K.last)}` : ''}.`)
        + (!K.C.length ? '<div class="empty">Aucun inventaire terminé sur 12 mois. Comptez votre stock (Stock → Inventaire) : CISPOL AI repérera les produits qui disparaissent.</div>' : '')
        + (K.loss.length ? card(`📉 Manquants au comptage · ${K.loss.length}${costs ? ' · ' + $u(K.value) : ''}`, K.loss.slice(0, 10).map(x => row(`${esc(x.p.name)} <small class="mut">${x.nL} fois${x.nL >= 2 ? ' · <b class="bad">à surveiller</b>' : ''}</small>`, `−${App.nf(x.lossQ, 0)}`, costs ? `<small class="mut">${$u(x.value)}</small>` : '')).join('')) : (K.C.length ? card('✅ Aucun manquant', '<p class="mut" style="margin:0">Les comptages correspondent au stock attendu.</p>') : ''))
        + (K.L.filter(x => x.gainQ > 0).length ? card('📈 En trop au comptage', K.L.filter(x => x.gainQ > 0).slice(0, 6).map(x => row(esc(x.p.name), `+${App.nf(x.gainQ, 0)}`)).join('') + '<p class="mut" style="margin:6px 0 0">Souvent une entrée de stock oubliée ou une vente saisie deux fois.</p>') : '')
        + `<div class="bar" style="margin:6px 0 10px"><button class="btn" data-act="go" data-v="inventory" style="flex:1">📋 Faire un inventaire</button></div>`
        + tips([K.repeat.length && `${K.repeat.map(x => x.p.name).slice(0, 3).join(', ')} manque(nt) à chaque comptage : rangez ces produits sous clé et vérifiez qui les sort.`, costs && K.value > 0 && `Les manquants représentent ${$u(K.value)} au prix d'achat sur 12 mois.`, age !== null && age > 45 && `Dernier inventaire il y a ${age} jours : un comptage par mois limite les pertes.`])
    };
  };

  // ---------- Tendances: best days, hours, months ----------
  App.aiTrend = () => {
    const t = App.today(), I = App.db.invoices.filter(i => App.live(i) && i.date >= App.addDays(t, -179)), D = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    const wd = D.map(n => ({ n, v: 0, c: 0 })), hr = Array.from({ length: 24 }, (_, h) => ({ h, v: 0, c: 0 }));
    I.forEach(i => { const d = new Date(i.date + 'T12:00:00').getDay(); wd[d].v += val(i); wd[d].c++; if (i.ts) { const h = new Date(i.ts).getHours(); hr[h].v += val(i); hr[h].c++; } });
    const months = [5, 4, 3, 2, 1, 0].map(k => { const r = month(k), f = fin(r); return { name: mname(r), short: ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'][+r[0].slice(5, 7) - 1], v: f.ca, n: live(r).length }; });
    const moy = {}; App.db.invoices.filter(i => App.live(i)).forEach(i => { const k = +i.date.slice(5, 7) - 1; moy[k] = (moy[k] || 0) + val(i); });
    const a3 = months.slice(3, 5).reduce((s, x) => s + x.v, 0) + months[2].v, b3 = months.slice(0, 2).reduce((s, x) => s + x.v, 0);
    const bestD = wd.slice().sort((a, b) => b.v - a.v)[0], worstD = wd.filter(x => x.c).sort((a, b) => a.v - b.v)[0], bestH = hr.filter(x => x.c).sort((a, b) => b.c - a.c)[0];
    const years = new Set(App.db.invoices.map(i => i.date.slice(0, 4))).size, bestM = Object.entries(moy).sort((a, b) => b[1] - a[1])[0];
    return { n: I.length, wd, hr, months, bestD, worstD, bestH, bestM: bestM && years >= 1 && Object.keys(moy).length >= 6 ? MONTHS[+bestM[0]] : null, up: b3 > 0 ? Math.round(((months[3].v + months[4].v + months[5].v) - (months[0].v + months[1].v + months[2].v)) / Math.max(1, months[0].v + months[1].v + months[2].v) * 100) : null };
  };
  App.views.aitrend = () => {
    const K = App.aiTrend(), money = App.can('finance'), mx = a => Math.max(1, ...a);
    const bars = (L, lab, key) => { const m = mx(L.map(x => x[key])); return `<div style="display:flex;align-items:flex-end;gap:4px;height:110px;margin-top:8px">${L.map(x => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%"><div title="${esc(lab(x))}" style="width:100%;background:linear-gradient(180deg,#a78bfa,#6d28d9);border-radius:5px 5px 0 0;height:${Math.round(x[key] / m * 90)}%;min-height:${x[key] ? 3 : 0}px"></div><small class="mut" style="font-size:11px;margin-top:3px">${esc(lab(x))}</small></div>`).join('')}</div>`; };
    const k = money ? 'v' : 'c', hrs = K.hr.filter(x => x.h >= 6 && x.h <= 22);
    return {
      title: 'Tendances', back: 'ai', nav: 'more',
      html: hero('📊 Tendances', 'Vos ventes des 6 derniers mois : quels jours, quelles heures, quels mois.')
        + (!K.n ? '<div class="empty">Pas encore assez de ventes sur 6 mois pour voir des tendances.</div>' : '')
        + (money ? card(`6 derniers mois${K.up !== null ? ` <span class="pill ${K.up >= 0 ? 'ok' : 'bad'}">${K.up >= 0 ? '▲ +' : '▼ '}${K.up} %</span>` : ''}`, bars(K.months, x => x.short, 'v') + K.months.slice(-3).map(x => row(x.name, $u(x.v), `<small class="mut">${x.n} facture(s)</small>`)).join('')) : '')
        + (K.n ? card('Par jour de la semaine', bars([1, 2, 3, 4, 5, 6, 0].map(i => K.wd[i]), x => x.n.slice(0, 3), k) + (K.bestD && K.bestD[k] ? row('Meilleur jour', K.bestD.n, money ? `<small class="mut">${$u(K.bestD.v)}</small>` : `<small class="mut">${K.bestD.c} vente(s)</small>`) : '')) : '')
        + (K.bestH ? card('Par heure', bars(hrs, x => String(x.h), 'c') + row('Heure de pointe', `${K.bestH.h} h – ${K.bestH.h + 1} h`, `<small class="mut">${K.bestH.c} vente(s)</small>`)) : '')
        + tips([K.bestD && K.bestD.c && `Le ${K.bestD.n} est votre meilleur jour : soyez au complet ce jour-là et lancez vos promotions la veille.`, K.worstD && K.bestD && K.worstD !== K.bestD && `Le ${K.worstD.n} est le jour le plus calme : bon moment pour l'inventaire, les relances et les livraisons.`, K.bestH && `La plupart des ventes se font vers ${K.bestH.h} h : évitez les pauses à cette heure-là.`, K.up !== null && K.up < -10 && `Les ventes des 3 derniers mois baissent de ${-K.up} % : relancez les anciens clients et les devis.`, K.bestM && `Historiquement, ${K.bestM} est votre meilleur mois : préparez le stock à l'avance.`])
    };
  };
  // Aujourd'hui: budget alerts
  { const m2 = App.aiMorning; App.aiMorning = () => { const M = m2(); if (App.can('finance') && App.canView('aibudget')) { const K = App.aiBudget();
      if (K.over.length) M.items.push({ ic: '🧾', t: 'Budget dépassé', d: K.over.map(x => `${x.k} : ${$u(x.s)} / ${$u(x.b)}`).join(', '), v: 'aibudget', w: 2 });
      else if (K.near.length) M.items.push({ ic: '🧾', t: 'Budget bientôt atteint', d: K.near.map(x => `${x.k} ${x.pc} %`).join(', '), v: 'aibudget', w: 1 });
      M.items.sort((a, b) => b.w - a.w); }
    if (App.canView('aimsg')) { const n = App.aiMsgs().filter(x => !x.sent && x.phone).length; if (n >= 3) { M.items.push({ ic: '💬', t: 'Messages prêts à envoyer', d: `${n} message(s) WhatsApp déjà écrits`, v: 'aimsg', w: 1 }); M.items.sort((a, b) => b.w - a.w); } }
    return M; }; }
  // ---------- shared: a list of ready WhatsApp messages with a "sent" mark ----------
  const sentX = new Set();
  const waList = (L, act) => `<div class="list">${L.map(x => { const s = sentX.has(x.key); return `<div class="item" style="${s ? 'opacity:.55' : ''}"><span class="ico">${x.ic}</span><div class="grow"><b>${esc(x.name)}</b><small>${esc(x.what)}</small></div>${x.phone ? `<button class="btn sm${s ? ' sec' : ''}" data-act="${act}" data-k="${esc(x.key)}">${s ? '✓ ' : ''}💬</button>` : '<span class="mut">pas de n°</span>'}</div>`; }).join('')}</div>`;
  const waSend = (x, logText) => { if (!x || !x.phone) return App.toast('Pas de numéro de téléphone'); window.open(App.waUrl(x.phone, x.msg), '_blank', 'noopener'); sentX.add(x.key); if (x.c) { App.log(x.c.id, logText + ' : ' + x.what); App.save(); } App.refresh(); };
  const lastBuy = () => { const m = {}; App.db.invoices.filter(App.live).forEach(i => { const x = m[i.clientId] = m[i.clientId] || { last: '', n: 0, v: 0 }; x.n++; x.v += val(i); if (i.date > x.last) x.last = i.date; }); return m; };

  // ---------- Ventes à faire: clients to whom something can be sold ----------
  App.aiUpsell = () => {
    const t = App.today(), co = App.db.settings.company.name, B = lastBuy(), out = [], P = App.db.settings.plans || {}, plan = Object.keys(P)[0];
    App.db.clients.forEach(c => { const b = B[c.id], s = App.sub(c), nm = App.cname(c);
      if (c.type === 'mat' && b && App.diff(b.last, t) < 90) out.push({ k: 'abo', key: 'abo:' + c.id, c, name: nm, phone: c.phone, ic: '📡', what: `Matériel acheté le ${App.fdate(b.last)}, pas d'abonnement géré`, msg: `Bonjour ${nm}, merci encore pour votre achat chez ${co}. Saviez-vous que nous pouvons gérer votre abonnement Starlink pour vous${plan && P[plan].price ? ` (formule ${plan} à ${$u(P[plan].price)} par mois)` : ''} ? Paiement simple, rappel avant chaque échéance, et un technicien en cas de souci. Intéressé(e) ? Répondez simplement à ce message.` });
      else if (s && s.status === 'inactif') out.push({ k: 'back', key: 'back:' + c.id, c, name: nm, phone: c.phone, ic: '🔁', what: `Abonnement arrêté depuis le ${App.fdate(s.gEnd)}`, msg: `Bonjour ${nm}, votre connexion Starlink vous manque ? Chez ${co}, nous pouvons réactiver votre abonnement dès aujourd'hui. Répondez à ce message et nous nous occupons de tout.` });
      else if (b && b.n >= 1 && App.diff(b.last, t) >= 90 && c.type !== 'gere') out.push({ k: 'old', key: 'old:' + c.id, c, name: nm, phone: c.phone, ic: '👋', what: `Dernier achat il y a ${App.diff(b.last, t)} jours · ${b.n} achat(s)`, msg: `Bonjour ${nm}, cela fait un moment ! Chez ${co}, nous avons du nouveau : kits, accessoires, installation et abonnement. Passez nous voir ou répondez à ce message pour connaître nos offres du moment.` }); });
    return { L: out, abo: out.filter(x => x.k === 'abo'), back: out.filter(x => x.k === 'back'), old: out.filter(x => x.k === 'old') };
  };
  App.views.aiupsell = () => {
    const K = App.aiUpsell(), sec = (l, L) => L.length ? card(`${l} · ${L.length}`, waList(L.slice(0, 25), 'ai_up')) : '';
    return { title: 'Ventes à faire', back: 'ai', nav: 'more',
      html: hero('💡 Ventes à faire', `${K.L.length} client(s) à qui proposer quelque chose, avec le message WhatsApp déjà écrit.`)
        + (K.L.length ? sec('📡 Proposer l\'abonnement géré', K.abo) + sec('🔁 Faire revenir un ancien abonné', K.back) + sec('👋 Clients qui ne reviennent plus', K.old) : '<div class="empty">Aucune vente à proposer pour l\'instant. 👍</div>')
        + tips([K.abo.length && `${K.abo.length} client(s) ont acheté du matériel sans abonnement géré : chaque abonné vous rapporte une marge tous les mois.`, K.back.length && 'Un ancien abonné revient plus facilement qu\'un nouveau client : relancez-les en premier.', 'Touchez 💬 : WhatsApp s\'ouvre avec le message prêt.']) };
  };
  App.actions.ai_up = d => waSend(App.aiUpsell().L.find(x => x.key === d.k), 'Proposition WhatsApp');

  // ---------- Prix conseillés ----------
  App.aiPrice = () => {
    const r = last(90), sold = {};
    live(r).forEach(i => i.lines.forEach(l => { if (!l.pid) return; const x = sold[l.pid] = sold[l.pid] || { q: 0, v: 0 }; x.q += +l.qty || 0; x.v += App.usd((+l.qty || 0) * (+l.price || 0), i.currency, i); }));
    const L = App.db.products.filter(p => +p.price > 0 && +p.cost > 0).map(p => { const m = (p.price - p.cost) / p.price, s = sold[p.id]; return { p, m: Math.round(m * 100), avg: s && s.q ? s.v / s.q : null, q: s ? s.q : 0 }; });
    const ms = L.map(x => x.m).filter(m => m > 0).sort((a, b) => a - b), target = +App.db.settings.marginTarget || (ms.length ? Math.max(10, ms[Math.floor(ms.length / 2)]) : 25);
    L.forEach(x => { x.sug = Math.ceil(x.p.cost / (1 - target / 100)); x.disc = x.avg !== null && x.avg < x.p.price * 0.97 ? Math.round((1 - x.avg / x.p.price) * 100) : 0; });
    return { L, target, loss: L.filter(x => x.m <= 0), low: L.filter(x => x.m > 0 && x.m < target / 2), disc: L.filter(x => x.disc >= 5), missing: App.db.products.filter(p => +p.price > 0 && !(+p.cost > 0)).length };
  };
  App.views.aiprice = () => {
    if (!App.can('costs')) return { title: 'Prix conseillés', back: 'ai', nav: 'more', html: '<div class="empty">Votre profil ne voit pas les prix d\'achat.</div>' };
    const K = App.aiPrice(), it = x => row(`${esc(x.p.name)} <small class="mut">achat ${$u(x.p.cost)} · marge ${x.m} %</small>`, $u(x.p.price), x.p.price < x.sug ? `<small class="ok">conseillé ${$u(x.sug)}</small>` : '<small class="mut">✓ bon prix</small>');
    return { title: 'Prix conseillés', back: 'ai', nav: 'more',
      html: hero('🏷️ Prix conseillés', `Marge visée : ${K.target} % (votre marge habituelle). Calculé sur le prix d'achat de chaque produit.`)
        + (K.loss.length ? card(`🚨 Vendus à perte · ${K.loss.length}`, K.loss.map(it).join('')) : '')
        + (K.low.length ? card(`⚠️ Marge trop faible · ${K.low.length}`, K.low.map(it).join('')) : '')
        + (K.disc.length ? card(`🏷️ Vendus sous le prix affiché · ${K.disc.length}`, K.disc.map(x => row(`${esc(x.p.name)} <small class="mut">${x.q} vendu(s) en 90 j</small>`, `−${x.disc} %`, `<small class="mut">moyenne ${$u(x.avg)} au lieu de ${$u(x.p.price)}</small>`)).join('')) : '')
        + (K.L.length ? card('Tous les produits', K.L.slice().sort((a, b) => a.m - b.m).slice(0, 30).map(it).join('')) : '<div class="empty">Renseignez le prix de vente et le prix d\'achat de vos produits pour voir les prix conseillés.</div>')
        + (App.guard('ai_target') ? `<div class="bar" style="margin:6px 0 10px"><button class="btn sec" data-act="ai_target" style="flex:1">🎯 Changer la marge visée</button></div>` : '')
        + tips([K.loss.length && `${K.loss.map(x => x.p.name).slice(0, 3).join(', ')} : le prix de vente ne couvre pas le prix d'achat.`, K.disc.length && 'Des remises régulières font baisser la marge : fixez une remise maximale à vos vendeurs.', K.missing && `${K.missing} produit(s) sans prix d'achat : complétez-les pour un calcul juste.`]) };
  };
  App.actions.ai_target = () => App.modal('Marge visée', App.f.num('mt_v', 'Marge visée (%)', App.db.settings.marginTarget || '', 'placeholder="Ex. 25 (vide = marge habituelle)"'), () => { const v = App.n('mt_v'); if (v > 0 && v < 95) App.db.settings.marginTarget = v; else delete App.db.settings.marginTarget; App.save(); App.refresh(); });

  // ---------- Caisse du soir ----------
  App.aiEve = d => {
    d = d || App.today(); const db = App.db, rows = App.ledger().filter(x => x.date === d), inv = db.invoices.filter(i => App.live(i) && i.date === d);
    const modes = {}; rows.filter(x => x.kind === 'in').forEach(x => { modes[x.mode] = (modes[x.mode] || 0) + x.usd; });
    const cin = rows.filter(x => x.kind === 'in').reduce((a, x) => a + x.usd, 0), cout = rows.filter(x => x.kind === 'out').reduce((a, x) => a + x.usd, 0);
    const sold = inv.reduce((a, i) => a + val(i), 0), unpaidI = inv.filter(i => App.invDue(i) > 0.004), unpaidV = unpaidI.reduce((a, i) => a + App.usd(App.invDue(i), i.currency, i), 0);
    const P = {}; (db.audit || []).filter(e => e.date === d && e.by).forEach(e => { const x = P[e.by] = P[e.by] || { name: e.by, inv: 0, sold: 0, pays: 0, cash: 0 };
      if (e.coll === 'invoices' && e.kind === 'add') { const n = (e.text.match(/facture (\S+)/) || [])[1], i = n && db.invoices.find(z => z.number === n); if (i && App.live(i) && i.date === d) { x.inv++; x.sold += val(i); } }
      if (e.kind === 'pay' && e.coll === 'payments') { const p = e.oid && db.payments.find(z => z.id === e.oid); if (p && p.date !== d) return; x.pays++; if (p) x.cash += App.usd(p.amount, p.currency, p); } });
    const closing = (db.closings || []).find(c => c.date === d), now = new Date().getHours();
    return { d, cin, cout, modes, sold, inv, unpaidI, unpaidV, people: Object.values(P).filter(x => x.inv || x.pays), closing, late: !closing && d === App.today() && now >= 18 && rows.length > 0, rows };
  };
  App.views.aieve = () => {
    const K = App.aiEve();
    return { title: 'Caisse du soir', back: 'ai', nav: 'more',
      html: hero('🌙 Caisse du soir', `${App.fdate(K.d)} · vendu ${$u(K.sold)} · encaissé ${$u(K.cin)}.`)
        + card('Ventes et encaissements', row('Factures du jour', K.inv.length, `<small class="mut">${$u(K.sold)}</small>`) + row('Encaissé', $u(K.cin)) + Object.entries(K.modes).map(([m, v]) => row(`<small class="mut">· ${esc(m)}</small>`, `<small>${$u(v)}</small>`)).join('') + row('Sorties', $u(K.cout)) + row('Reste à encaisser sur les ventes du jour', K.unpaidV > 0.004 ? `<span class="bad">${$u(K.unpaidV)}</span>` : '0', K.unpaidI.length ? `<small class="mut">${K.unpaidI.length} facture(s)</small>` : ''))
        + (K.people.length ? card('Par personne', K.people.map(x => row(esc(x.name), `${$u(x.sold)}`, `<small class="mut">${x.inv} facture(s) · ${x.pays} paiement(s)${x.cash ? ' · ' + $u(x.cash) + ' encaissés' : ''}</small>`)).join('')) : '')
        + card('Clôture', K.closing ? `<p style="margin:4px 0">${K.closing.diff ? '<b class="bad">Écart au comptage</b> : ' + Object.entries(K.closing.diff).map(([c, v]) => App.fmt(v, c)).join(' + ') : '<b class="ok">Journée clôturée, aucun écart.</b>'}${K.closing.by ? ` <small class="mut">par ${esc(K.closing.by)}</small>` : ''}</p>` : `<p style="margin:4px 0">${K.late ? '<b class="bad">Pas encore clôturée.</b> ' : ''}Comptez le cash et clôturez la journée.</p>` + (App.canView('daily') ? `<div class="bar"><button class="btn" data-act="go" data-v="daily" style="flex:1">💵 Clôturer la journée</button></div>` : ''))
        + tips([K.unpaidI.length && `${K.unpaidI.length} vente(s) du jour pas encore payée(s) : notez-les avant de fermer.`, K.late && 'Il est tard et la journée n\'est pas clôturée : comptez le cash maintenant, les écarts se retrouvent mieux le jour même.', K.closing && K.closing.diff && 'Un écart ? Vérifiez les paiements saisis par chaque personne ci-dessus.']) };
  };

  // ---------- Dettes anciennes ----------
  App.aiAging = () => {
    const U = unpaid(), co = App.db.settings.company.name, B = [['0-30 jours', 0, 30], ['31-60 jours', 31, 60], ['61-90 jours', 61, 90], ['Plus de 90 jours', 91, 1e9]].map(([l, a, b]) => { const L = U.filter(x => x.age >= a && x.age <= b); return { l, L, v: L.reduce((s, x) => s + x.due, 0) }; });
    const by = {}; U.forEach(x => { const c = App.client(x.i.clientId); if (!c) return; const y = by[c.id] = by[c.id] || { c, due: 0, age: 0, n: 0, nums: [] }; y.due += x.due; y.n++; y.nums.push(x.i.number); if (x.age > y.age) y.age = x.age; });
    const D = Object.values(by).sort((a, b) => b.age - a.age || b.due - a.due).map(y => ({ ...y, key: 'debt:' + y.c.id, name: App.cname(y.c), phone: y.c.phone, ic: y.age > 90 ? '🔴' : y.age > 60 ? '🟠' : '🟡', what: `${$u(y.due)} · ${y.n} facture(s) · la plus ancienne a ${y.age} j`,
      msg: y.age > 60 ? `Bonjour ${App.cname(y.c)}, malgré nos rappels, ${y.n > 1 ? 'les factures' : 'la facture'} ${y.nums.join(', ')} reste${y.n > 1 ? 'nt' : ''} impayée${y.n > 1 ? 's' : ''} depuis ${y.age} jours, pour un total de ${$u(y.due)}. Merci de régler cette somme sous 7 jours ou de nous contacter pour convenir d'un échéancier. ${co}` : `Bonjour ${App.cname(y.c)}, petit rappel : il reste ${$u(y.due)} à régler (${y.nums.join(', ')}). Merci d'avance. ${co}` }));
    return { B, D, tot: U.reduce((s, x) => s + x.due, 0), risk: B[3].v };
  };
  App.views.aiaging = () => {
    if (!App.can('finance')) return { title: 'Dettes anciennes', back: 'ai', nav: 'more', html: '<div class="empty">Votre profil n\'a pas accès aux chiffres financiers.</div>' };
    const K = App.aiAging(), mx = Math.max(1, ...K.B.map(b => b.v)), col = ['var(--ok,#16a34a)', '#e5b044', 'var(--orange,#d5522f)', 'var(--bad,#dc2626)'];
    return { title: 'Dettes anciennes', back: 'ai', nav: 'more',
      html: hero('⏳ Dettes anciennes', `${$u(K.tot)} à encaisser${K.risk ? ` · dont ${$u(K.risk)} de plus de 90 jours` : ''}.`)
        + (K.D.length ? card('Par ancienneté', K.B.map((b, k) => `<div style="margin:6px 0"><div class="spread"><span>${b.l} <small class="mut">${b.L.length} facture(s)</small></span><b>${$u(b.v)}</b></div>${hbar(b.v / mx * 100, col[k])}</div>`).join('')) + card(`Clients à relancer · ${K.D.length}`, waList(K.D.slice(0, 30), 'ai_debt')) : '<div class="empty">Aucune facture impayée. 👍</div>')
        + tips([K.risk > 0 && `${$u(K.risk)} ont plus de 90 jours : plus une dette vieillit, moins elle a de chances d'être payée. Proposez un échéancier.`, K.D.some(x => x.age > 60) && 'Pour les dettes de plus de 60 jours, le message est plus ferme et propose un échéancier.', 'Pensez à exiger un acompte des clients qui ont déjà une dette ancienne.']) };
  };
  App.actions.ai_debt = d => waSend(App.aiAging().D.find(x => x.key === d.k), 'Relance de dette WhatsApp');

  // ---------- Rapport de la semaine ----------
  App.aiWeek = () => {
    const t = App.today(), A = [App.addDays(t, -6), t], P = [App.addDays(t, -13), App.addDays(t, -7)], f = r => { const F = fin(r), I = live(r); return { ca: F.ca, net: F.net, exp: F.exp, n: I.length, cin: App.ledger().filter(x => x.kind === 'in' && App.inRange(x.date, r)).reduce((a, x) => a + x.usd, 0), cl: App.db.clients.filter(c => App.inRange(c.created || '', r)).length, ab: App.db.clients.filter(c => c.type === 'gere' && App.inRange(c.created || '', r)).length }; };
    const a = f(A), p = f(P), st = App.aiStock().filter(x => x.need > 0 && (x.days <= 14 || x.q <= (x.p.min || 0))), U = unpaid().reduce((s, x) => s + x.due, 0), co = App.db.settings.company.name, money = App.can('finance');
    const ev = (x, y) => y ? ` (${x >= y ? '+' : ''}${Math.round((x - y) / Math.abs(y) * 100)} %)` : '';
    const txt = [`📊 ${co} — Semaine du ${App.fdate(A[0])} au ${App.fdate(A[1])}`, '', money && `💰 Ventes : ${$u(a.ca)}${ev(a.ca, p.ca)}`, `🧾 Factures : ${a.n}${ev(a.n, p.n)}`, money && `⬇ Encaissé : ${$u(a.cin)}`, money && `⬆ Dépenses : ${$u(a.exp)}`, money && `✅ Bénéfice net : ${$u(a.net)}`, `👥 Nouveaux clients : ${a.cl} · dont abonnés : ${a.ab}`, money && `⏳ Reste à encaisser (total) : ${$u(U)}`, st.length && `📦 À commander : ${st.slice(0, 5).map(x => x.p.name).join(', ')}`].filter(Boolean).join('\n');
    return { A, a, p, st, U, txt, money };
  };
  App.views.aiweek = () => {
    const K = App.aiWeek(), a = K.a, p = K.p, cmp = (l, x, y, fm) => row(l, fm(x), `<small class="${x >= y ? 'ok' : 'bad'}">${x >= y ? '▲' : '▼'} sem. passée ${fm(y)}</small>`), n = v => App.nf(v, 0);
    return { title: 'Semaine', back: 'ai', nav: 'more',
      html: hero('📅 Rapport de la semaine', `Du ${App.fdate(K.A[0])} au ${App.fdate(K.A[1])}, comparé aux 7 jours d'avant.`)
        + card('La semaine', (K.money ? cmp('Ventes', a.ca, p.ca, $u) + cmp('Bénéfice net', a.net, p.net, $u) + row('Encaissé', $u(a.cin)) + row('Dépenses', $u(a.exp)) : '') + cmp('Factures', a.n, p.n, n) + cmp('Nouveaux clients', a.cl, p.cl, n) + cmp('Nouveaux abonnés', a.ab, p.ab, n) + (K.money ? row('Reste à encaisser (total)', $u(K.U)) : '') + (K.st.length ? row('À commander', K.st.length, `<small class="mut">${esc(K.st.slice(0, 3).map(x => x.p.name).join(', '))}</small>`) : ''))
        + card('Texte à envoyer', `<pre style="white-space:pre-wrap;font:inherit;margin:4px 0">${esc(K.txt)}</pre><div class="bar"><button class="btn" data-act="copy" data-t="${esc(K.txt)}" style="flex:1">📋 Copier</button><button class="btn sec" data-act="ai_weekwa" style="flex:1">💬 WhatsApp</button></div>`)
        + tips(['Envoyez ce résumé chaque lundi à votre associé ou à votre équipe : tout le monde voit où en est l\'entreprise.', K.money && a.ca < p.ca && 'Les ventes baissent par rapport à la semaine passée : regardez « Ventes à faire » et les devis à relancer.']) };
  };
  App.actions.ai_weekwa = () => window.open('https://wa.me/?text=' + encodeURIComponent(App.aiWeek().txt), '_blank', 'noopener');

  // ---------- Calendrier de commande ----------
  App.aiOrder = () => {
    const t = App.today(), lead = +App.db.settings.leadDays || 7;
    const L = App.aiStock().filter(x => x.perDay > 0).map(x => { const out = App.addDays(t, Math.max(0, x.days)), by = App.addDays(out, -lead); return { ...x, out, by, late: by <= t, qty: Math.max(1, Math.ceil(x.perDay * (30 + lead) - x.q)) }; }).sort((a, b) => a.by.localeCompare(b.by));
    return { lead, L, now: L.filter(x => x.late), soon: L.filter(x => !x.late && App.diff(t, x.by) <= 14), later: L.filter(x => !x.late && App.diff(t, x.by) > 14) };
  };
  App.views.aiorder = () => {
    const K = App.aiOrder(), it = x => row(`${esc(x.p.name)} <small class="mut">${x.q > 0 ? `reste ${App.nf(x.q, 0)} · rupture vers le ${App.fdate(x.out)}` : 'épuisé'}</small>`, x.late ? '<b class="bad">aujourd\'hui</b>' : App.fdate(x.by), `<small class="mut">commander ${x.qty}</small>`);
    return { title: 'Calendrier de commande', back: 'ai', nav: 'more',
      html: hero('🗓️ Calendrier de commande', `Quand commander chaque produit, au rythme des ventes des 90 derniers jours. Délai de livraison du fournisseur : ${K.lead} jours.`)
        + (K.now.length ? card(`🔴 À commander maintenant · ${K.now.length}`, K.now.map(it).join('')) : '')
        + (K.soon.length ? card(`🟠 Dans les 2 semaines · ${K.soon.length}`, K.soon.map(it).join('')) : '')
        + (K.later.length ? card(`🟢 Plus tard · ${K.later.length}`, K.later.slice(0, 15).map(it).join('')) : '')
        + (!K.L.length ? '<div class="empty">Pas encore assez de ventes de produits suivis en stock pour prévoir les commandes.</div>' : '')
        + `<div class="bar" style="margin:6px 0 10px">${App.canView('reorder') ? '<button class="btn" data-act="go" data-v="reorder" style="flex:1">🛒 Préparer la commande</button>' : ''}${App.guard('ai_lead') ? '<button class="btn sec" data-act="ai_lead">⏱️ Délai</button>' : ''}</div>`
        + tips([K.now.length && `${K.now.length} produit(s) à commander aujourd'hui pour ne pas tomber en rupture.`, 'La quantité conseillée couvre un mois de ventes plus le délai de livraison.']) };
  };
  App.actions.ai_lead = () => App.modal('Délai de livraison', App.f.num('ld_v', 'Jours entre la commande et la réception', App.db.settings.leadDays || 7), () => { App.db.settings.leadDays = Math.max(1, Math.round(App.n('ld_v')) || 7); App.save(); App.refresh(); });

  // ---------- Publicité: campaigns and where clients come from ----------
  const camps = () => App.db.settings.campaigns || [];
  App.aiAds = () => {
    const db = App.db, t = App.today(), B = lastBuy(), r90 = last(90), sales = (c, a, b) => db.invoices.filter(i => App.live(i) && i.clientId === c.id && i.date >= a && i.date <= b).reduce((s, i) => s + val(i), 0);
    const C = camps().map(k => { const end = k.end || t, cl = db.clients.filter(c => c.src === k.ch && (c.created || '') >= k.start && (c.created || '') <= end), v = cl.reduce((s, c) => s + sales(c, k.start, App.addDays(end, 30)), 0), spent = +k.budget || 0;
      return { ...k, cl: cl.length, buyers: cl.filter(c => B[c.id]).length, v, spent, cpc: cl.length ? spent / cl.length : null, roi: spent ? v / spent : null, on: !k.end || k.end >= t }; }).sort((a, b) => b.start.localeCompare(a.start));
    const ch = {}; db.clients.filter(c => App.inRange(c.created || '', r90)).forEach(c => { const k = c.src || ''; const x = ch[k] = ch[k] || { k, n: 0, v: 0 }; x.n++; x.v += sales(c, r90[0], t); });
    const CH = Object.values(ch).sort((a, b) => b.n - a.n), known = CH.filter(x => x.k), unknown = (ch[''] || { n: 0 }).n;
    const mkt = expCats(r90).Marketing || 0, spent90 = C.filter(k => k.start >= r90[0]).reduce((s, k) => s + k.spent, 0);
    const best = C.filter(k => k.roi !== null && k.cl).sort((a, b) => b.roi - a.roi)[0], bestCh = known.slice().sort((a, b) => b.v - a.v || b.n - a.n)[0];
    return { C, CH, known, unknown, total: CH.reduce((s, x) => s + x.n, 0), mkt, spent90, best, bestCh };
  };
  App.views.aiads = () => {
    const K = App.aiAds(), money = App.can('finance'), edit = App.guard('ai_camp');
    return { title: 'Publicité', back: 'ai', nav: 'more',
      html: hero('📣 Campagnes publicitaires', 'Ce que rapporte chaque publicité, et d\'où viennent vos nouveaux clients (90 derniers jours).')
        + (K.C.length ? card(`Campagnes · ${K.C.length}`, K.C.map(k => `<div style="margin:8px 0;padding-bottom:8px;border-bottom:1px solid var(--line,#e5e7eb)"><div class="spread"><b>${esc(k.name)}</b><span class="pill ${k.on ? 'ok' : ''}">${k.on ? 'en cours' : 'terminée'}</span></div><small class="mut">${esc(k.ch)} · du ${App.fdate(k.start)}${k.end ? ' au ' + App.fdate(k.end) : ''}</small>`
            + row('Nouveaux clients', k.cl, `<small class="mut">${k.buyers} ont acheté</small>`) + (money ? row('Dépensé', $u(k.spent)) + row('Ventes de ces clients', $u(k.v)) + row('Coût par client', k.cpc !== null ? $u(k.cpc) : '—') + row('Rapporte', k.roi !== null ? `<b class="${k.roi >= 1 ? 'ok' : 'bad'}">${App.nf(k.roi, 1)} $ pour 1 $ dépensé</b>` : '—') : '')
            + (edit ? `<div class="bar" style="margin-top:6px"><button class="btn sm sec" data-act="ai_camp" data-id="${k.id}">Modifier</button><button class="btn sm sec" data-act="ai_campdel" data-id="${k.id}">Supprimer</button></div>` : '') + '</div>').join('')) : '<div class="empty">Aucune campagne enregistrée. Ajoutez votre prochaine publicité (Facebook, TikTok, flyers, radio…) et notez « Comment nous a-t-il connu ? » sur chaque nouveau client : CISPOL AI calcule ce qu\'elle rapporte.</div>')
        + (edit ? `<div class="bar" style="margin:6px 0 10px"><button class="btn" data-act="ai_camp" style="flex:1">📣 Nouvelle campagne</button></div>` : '')
        + (K.total ? card('D\'où viennent les nouveaux clients', K.CH.map(x => row(x.k ? esc(x.k) : '<span class="mut">Non renseigné</span>', `${x.n} (${pct(x.n, K.total)} %)`, money && x.v ? `<small class="mut">${$u(x.v)} de ventes</small>` : '')).join('')) : '')
        + tips([K.unknown && `${K.unknown} nouveau(x) client(s) sans « Comment nous a-t-il connu ? » : demandez-le à chaque client, c'est ce qui permet de mesurer vos pubs.`, K.best && money && `Meilleure campagne : « ${K.best.name} » (${App.nf(K.best.roi, 1)} $ de ventes pour 1 $ dépensé).`, K.bestCh && `${K.bestCh.k} vous amène le plus de ventes : mettez-y plus de budget.`, K.C.some(k => k.roi !== null && k.roi < 1 && !k.on) && 'Une campagne a coûté plus qu\'elle n\'a rapporté : changez de canal ou de message la prochaine fois.', K.mkt > 0 && !K.C.length && money && `Vous avez dépensé ${$u(K.mkt)} en Marketing sur 90 jours sans campagne enregistrée : ajoutez-les pour savoir ce qu'elles rapportent.`]) };
  };
  App.actions.ai_camp = d => { const k = camps().find(x => x.id === d.id) || { name: '', ch: 'Facebook', start: App.today(), end: '', budget: '', note: '' };
    App.modal(d.id ? 'Modifier la campagne' : 'Nouvelle campagne', App.f.text('cp_name', 'Nom', k.name, 'placeholder="Ex. Promo kits de Noël"') + App.f.sel('cp_ch', 'Canal', App.SOURCES.filter(Boolean), k.ch) + `<div class="row">${App.f.date('cp_start', 'Début', k.start)}${App.f.date('cp_end', 'Fin (vide = en cours)', k.end)}</div>` + App.f.num('cp_budget', 'Montant dépensé ($)', k.budget, 'placeholder="Ex. 50"') + App.f.text('cp_note', 'Note', k.note, 'placeholder="Ex. ciblage Gombe et Limete"'),
      () => { const o = { id: k.id || App.uid(), name: App.v('cp_name') || 'Campagne', ch: App.v('cp_ch'), start: App.v('cp_start') || App.today(), end: App.v('cp_end'), budget: App.n('cp_budget'), note: App.v('cp_note') };
        if (o.end && o.end < o.start) { App.toast('La fin est avant le début'); return false; }
        const L = camps().filter(x => x.id !== o.id); L.push(o); App.db.settings.campaigns = L; App.save(); App.refresh(); }); };
  App.actions.ai_campdel = d => { if (!App.confirm('Supprimer cette campagne ?')) return; App.db.settings.campaigns = camps().filter(x => x.id !== d.id); App.save(); App.refresh(); };

  // ---------- Textes de pub ----------
  let adP = { pid: '', ch: 'Facebook', promo: '' };
  App.aiAdText = (o = adP) => {
    const co = App.db.settings.company, p = o.pid && App.prod(o.pid), P = App.db.settings.plans || {}, plan = Object.keys(P)[0], T = App.aiTrend();
    const what = p ? p.name : 'Kits Starlink, installation et abonnement', price = p && +p.price ? $u(p.price) : plan && P[plan].price ? `${$u(P[plan].price)} par mois` : '', promo = o.promo ? ` · 🎁 ${o.promo}` : '', tel = co.phone || '', city = co.city || 'Kinshasa';
    const T3 = {
      Facebook: [`🚀 Internet haut débit partout à ${city}, même là où les autres ne passent pas !\n\n✅ ${what}${price ? ' à partir de ' + price : ''}${promo}\n✅ Installation par nos techniciens\n✅ Suivi et assistance\n\n📞 Appelez ou écrivez-nous sur WhatsApp : ${tel}\n📍 ${co.name}, ${co.address || city}\n\n#Starlink #Internet #${city.replace(/\s/g, '')}`,
        `Marre des coupures ? 😤\n${co.name} vous installe ${p ? what : what.toLowerCase()} et vous restez connecté jour et nuit.${price ? `\n💰 ${price}` : ''}${promo}\n👉 Écrivez « INFO » au ${tel}`],
      Instagram: [`Connecté partout, tout le temps 🌍📡\n${what}${price ? ' · ' + price : ''}${promo}\nInstallation rapide · Assistance\n📲 ${tel}\n.\n#Starlink #${city.replace(/\s/g, '')} #InternetRapide #${co.name.replace(/\s/g, '')}`],
      TikTok: [`POV : tu as enfin un internet qui ne coupe plus 😎📡\n${what}${price ? ' — ' + price : ''}${promo}\nÉcris-nous : ${tel}\n#Starlink #${city.replace(/\s/g, '')} #fyp`],
      WhatsApp: [`📡 *${co.name}*\n${what}${price ? ' — *' + price + '*' : ''}${promo}\n✔ Installation\n✔ Assistance\nRépondez à ce message pour commander 👇`],
      'Affiche / flyer': [`${co.name.toUpperCase()}\nINTERNET HAUT DÉBIT PARTOUT\n${what}${price ? '\nÀ PARTIR DE ' + price : ''}${promo ? '\n' + o.promo.toUpperCase() : ''}\nINSTALLATION · ASSISTANCE\n☎ ${tel}`],
      'Radio / TV': [`Vous en avez assez des coupures d'internet ? Avec ${co.name}, profitez d'internet haut débit partout à ${city} : ${what}${price ? ', à partir de ' + price : ''}.${promo} Installation et assistance comprises. Appelez le ${tel}. ${co.name}, ${co.tagline ? co.tagline.toLowerCase() : 'la connexion qui ne vous lâche pas'} !`]
    };
    const texts = T3[o.ch] || T3.Facebook, D = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    const quart = {}; App.db.clients.forEach(c => { const q = (c.quarter || '').trim(); if (q) quart[q] = (quart[q] || 0) + 1; });
    const zones = Object.entries(quart).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]), stock = App.aiStock(), dormant = stock.filter(x => x.q > 0 && !x.sold).sort((a, b) => b.value - a.value)[0], top = stock.filter(x => x.sold).sort((a, b) => b.sold - a.sold)[0];
    const postDay = T.worstD && T.bestD ? D[(D.indexOf(T.bestD.n) + 6) % 7] : null;
    return { texts, zones, dormant, top, postDay, bestH: T.bestH };
  };
  App.views.aiadtext = () => {
    const K = App.aiAdText(), P = App.db.products.filter(p => +p.price > 0).sort((a, b) => a.name.localeCompare(b.name)), o = adP;
    return { title: 'Textes de pub', back: 'ai', nav: 'more',
      html: hero('✍️ Textes de pub', 'CISPOL AI écrit vos annonces avec vos produits, vos prix et votre numéro. Copiez, collez, publiez.')
        + `<div class="card" style="margin-bottom:10px">${App.f.sel('ad_pid', 'Produit à mettre en avant', [['', 'Tous nos services (kits, installation, abonnement)'], ...P.map(p => [p.id, p.name])], o.pid)}${App.f.sel('ad_ch', 'Où publier ?', ['Facebook', 'Instagram', 'TikTok', 'WhatsApp', 'Affiche / flyer', 'Radio / TV'], o.ch)}${App.f.text('ad_promo', 'Offre spéciale (facultatif)', o.promo, 'placeholder="Ex. Installation offerte jusqu\'au 31"')}<div class="bar" style="margin-top:8px"><button class="btn" data-act="ai_adgen" style="flex:1">✍️ Écrire l'annonce</button></div></div>`
        + K.texts.map((x, k) => card(`Annonce ${K.texts.length > 1 ? k + 1 : ''}`, `<pre style="white-space:pre-wrap;font:inherit;margin:4px 0">${esc(x)}</pre><div class="bar"><button class="btn sm" data-act="copy" data-t="${esc(x)}">📋 Copier</button></div>`)).join('')
        + card('🎯 Conseils pour cette pub', [K.postDay && row('Publier le', K.postDay, '<small class="mut">la veille de votre meilleur jour de vente</small>'), K.bestH && row('Heure conseillée', `${Math.max(6, K.bestH.h - 2)} h`, '<small class="mut">un peu avant votre heure de pointe</small>'), K.zones.length && row('Quartiers à cibler', esc(K.zones.join(', ')), '<small class="mut">là où sont vos clients</small>'), K.dormant && row('Produit à écouler', esc(K.dormant.p.name), '<small class="mut">stock qui dort : faites-en une promo</small>'), K.top && row('Produit star', esc(K.top.p.name), '<small class="mut">le plus vendu : mettez-le en avant</small>')].filter(Boolean).join('') || '<p class="mut" style="margin:0">Les conseils apparaîtront avec vos premières ventes.</p>')
        + tips(['Ajoutez une vraie photo de vos installations : elle attire plus qu\'une image trouvée sur internet.', 'Enregistrez la campagne dans l\'onglet « Campagnes » pour savoir ensuite ce qu\'elle a rapporté.']) };
  };
  App.actions.ai_adgen = () => { adP = { pid: App.v('ad_pid'), ch: App.v('ad_ch') || 'Facebook', promo: App.v('ad_promo') }; App.refresh(); };

  // Aujourd'hui: old debts, products to order today
  { const m3 = App.aiMorning; App.aiMorning = () => { const M = m3();
    if (App.can('finance') && App.canView('aiaging')) { const K = App.aiAging(); if (K.risk > 0) M.items.push({ ic: '⏳', t: 'Dettes de plus de 90 jours', d: `${$u(K.risk)} à récupérer`, v: 'aiaging', w: 1 }); }
    if (App.canView('aiorder')) { const K = App.aiOrder(); if (K.now.length) M.items.push({ ic: '🗓️', t: 'À commander aujourd\'hui', d: K.now.slice(0, 3).map(x => x.p.name).join(', ') + (K.now.length > 3 ? '…' : ''), v: 'aiorder', w: 1 }); }
    M.items.sort((a, b) => b.w - a.w); return M; }; }
  // ---------- Installations: one register for every installation, CISPOLstore clients and clients sent by other companies ----------
  const nz = s => String(s || '').trim();
  const instMatch = (x, q) => { const w = norm(q).split(/\s+/).filter(Boolean); if (!w.length) return true; const h = norm([App.instWho(x), App.instPhone(x), App.instSrc(x), App.instAddr(x), App.instZone(x), x.serial, x.acc, x.tech, x.kind, x.gps, x.obs, x.date].join(' ')); return w.every(k => h.includes(k)); };
  App.instMatch = instMatch;
  App.aiInst = () => {
    const I = App.db.installs || [], t = App.today(), done = I.filter(x => !x.planned), plan = I.filter(x => x.planned).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const count = f => { const m = {}; done.forEach(x => { const k = nz(f(x)); if (k) m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    return { I, done, plan, late: plan.filter(x => x.date < t), today: plan.filter(x => x.date === t), month: done.filter(x => App.inRange(x.date, month(0))), prev: done.filter(x => App.inRange(x.date, month(1))), src: count(App.instSrc), kind: count(x => x.kind), ext: I.filter(x => App.instSrc(x) !== 'CISPOLstore'), noZone: done.filter(x => !App.instAddr(x) && !App.instZone(x)), noGps: done.filter(x => !x.gps), noTech: done.filter(x => !nz(x.tech)), guess: I.filter(x => x.guess) };
  };
  App.views.aiinst = (p = {}) => {
    const K = App.aiInst(), q = nz(p.q != null ? p.q : p.id), f = p.f || 'all';
    const L = K.I.filter(x => f === 'plan' ? x.planned : f === 'cis' ? App.instSrc(x) === 'CISPOLstore' : f === 'ext' ? App.instSrc(x) !== 'CISPOLstore' : !(!q && x.planned)).filter(x => instMatch(x, q)).sort((a, b) => b.date.localeCompare(a.date));
    const G = {}; L.slice(0, 80).forEach(x => (G[x.date.slice(0, 7)] = G[x.date.slice(0, 7)] || []).push(x));
    const FL = [['all', 'Toutes'], ['plan', `Prévues · ${K.plan.length}`], ['cis', 'CISPOLstore'], ['ext', `Autres entreprises · ${K.ext.length}`]];
    return {
      title: 'Installations', back: 'ai', nav: 'more',
      html: hero('🔧 Registre des installations', `${K.done.length} installation(s) enregistrée(s) · ${K.month.length} ce mois · ${K.plan.length} prévue(s). Clients CISPOLstore et clients envoyés par d'autres entreprises.`)
        + '<div class="bar" style="margin:0 0 10px"><button class="btn" data-act="newinst" style="flex:1">+ Nouvelle installation</button></div>'
        + `<form id="ii_form" class="bar" style="margin:0 0 8px" onsubmit="return false"><input id="ii_q" class="inp" style="flex:1;min-width:0" value="${esc(q)}" placeholder="Chercher : nom, téléphone, quartier, n° de série, UAC…" autocomplete="off"><button type="submit" class="btn sec" data-act="ii_find" data-f="${f}">🔎</button></form>`
        + `<div class="chips" style="flex-wrap:wrap;margin-bottom:10px">${FL.map(([k, l]) => `<button class="chip ${k === f ? 'on' : ''}" data-act="ii_f" data-f="${k}">${l}</button>`).join('')}</div>`
        + (f === 'all' && !q && K.plan.length ? card(`📅 À venir · ${K.plan.length}${K.late.length ? ` <span class="pill bad">${K.late.length} en retard</span>` : ''}`, `<div class="list">${K.plan.slice(0, 10).map(App.instItem).join('')}</div>`) : '')
        + (L.length ? Object.keys(G).map(k => `<h2 class="sec">${MONTHS[+k.slice(5, 7) - 1]} ${k.slice(0, 4)} · ${G[k].length}</h2><div class="list">${G[k].map(App.instItem).join('')}</div>`).join('') + (L.length > 80 ? `<p class="mut">… et ${L.length - 80} autre(s) : affinez la recherche.</p>` : '')
          : `<div class="empty">${q || f !== 'all' ? 'Aucune installation ne correspond.' : 'Aucune installation enregistrée. Touchez « + Nouvelle installation » à chaque pose, et retrouvez les anciennes dans l\'onglet « Anciennes ».'}</div>`)
        + (!q && f === 'all' && K.src.length ? card('🏢 Par entreprise d\'origine', K.src.map(([k, n]) => row(esc(k), n, `<small class="mut">${pct(n, K.done.length)} %</small>`)).join('')) : '')
        + (!q && f === 'all' && K.kind.length > 1 ? card('🧰 Par type', K.kind.map(([k, n]) => row(esc(k), n)).join('')) : '')
        + tips([K.late.length && `${K.late.length} installation(s) prévue(s) ont dépassé leur date : marquez-les faites ou changez la date.`, K.noZone.length && `${K.noZone.length} installation(s) sans adresse ni quartier : ajoutez-les pour retrouver le lieu plus tard.`, K.done.length && K.noGps.length && `${K.noGps.length} installation(s) sans position GPS : sur place, ouvrez l'installation, « Modifier », puis « 📍 Ma position ».`, K.guess.length && `${K.guess.length} ancienne(s) installation(s) ont une date approximative : ouvrez-les pour la corriger.`, K.ext.length && `${K.ext.length} installation(s) pour des clients d'autres entreprises : proposez-leur vos abonnements, votre matériel et votre service après-vente.`])
    };
  };
  App.actions.ii_find = d => { const e = document.getElementById('ii_q'); App.go('aiinst', { q: e ? e.value : '', f: d.f || 'all' }, true); };
  App.actions.ii_f = d => { const e = document.getElementById('ii_q'); App.go('aiinst', { q: e ? e.value : '', f: d.f }, true); };
  App.actions.ii_zone = d => App.go('aiinst', { q: d.q || '' });

  // places: by town and district, GPS positions, export
  App.aiInstZones = () => {
    const K = App.aiInst(), by = {};
    K.done.forEach(x => { const cn = nz(App.instCity(x)), qn = nz(App.instQuarter(x)), ck = norm(cn) || '~', C = by[ck] = by[ck] || { name: cn || 'Ville non précisée', n: 0, q: {} }, qk = norm(qn) || '~', Q = C.q[qk] = C.q[qk] || { name: qn || 'Quartier non précisé', search: qn, n: 0, last: '' }; C.n++; Q.n++; if (x.date > Q.last) Q.last = x.date; });
    return { K, cities: Object.values(by).sort((a, b) => b.n - a.n), gps: K.done.filter(x => x.gps).sort((a, b) => b.date.localeCompare(a.date)) };
  };
  App.views.aiinstzone = () => {
    const Z = App.aiInstZones(), nq = Z.cities.reduce((a, c) => a + Object.keys(c.q).filter(k => k !== '~').length, 0);
    return {
      title: 'Installations', back: 'ai', nav: 'more',
      html: hero('📍 Repères et zones', `${nq} quartier(s) · ${Z.gps.length} installation(s) avec position GPS.`)
        + (Z.cities.length ? Z.cities.map(c => card(`🏙️ ${esc(c.name)} · ${c.n}`, `<div class="list">${Object.values(c.q).sort((a, b) => b.n - a.n).map(Q => `<button class="item" data-act="ii_zone" data-q="${esc(Q.search || '')}"><div class="grow"><b>${esc(Q.name)}</b><small>dernière le ${App.fdate(Q.last)}</small></div><b>${Q.n}</b></button>`).join('')}</div>`)).join('') : '<div class="empty">Aucune installation faite enregistrée.</div>')
        + (Z.gps.length ? card(`📌 Positions GPS · ${Z.gps.length}`, `<div class="list">${Z.gps.slice(0, 30).map(x => `<div class="item"><div class="grow"><b>${esc(App.instWho(x))}</b><small>${App.fdate(x.date)}${App.instZone(x) ? ' · ' + esc(App.instZone(x)) : ''} · ${esc(x.gps)}</small></div><a class="btn sm sec" href="${esc(App.instMap(x))}" target="_blank" rel="noopener" style="text-decoration:none">🗺️ Carte</a></div>`).join('')}</div>`) : '')
        + (Z.K.I.length ? '<div class="bar" style="margin:0 0 10px"><button class="btn sec" data-act="ii_csv" style="flex:1">⬇️ Exporter le registre (Excel / CSV)</button></div>' : '')
        + tips([Z.K.noGps.length && Z.K.done.length && `${Z.K.noGps.length} installation(s) sans GPS. La position permet d'y retourner sans appeler le client, même quand il n'y a pas d'adresse.`, Z.K.noZone.length && `${Z.K.noZone.length} installation(s) sans quartier : elles sont dans « Quartier non précisé ».`])
    };
  };
  const COLS = ['Date', 'Heure', 'Statut', 'Client', 'Téléphone', 'Entreprise d\'origine', 'Type', 'Technicien', 'Adresse', 'Quartier', 'Ville', 'GPS', 'N° de série', 'Compte Starlink', 'Prix ($)', 'Observations'];
  App.actions.ii_csv = () => App.download(`installations-${App.today()}.csv`, App.csv([COLS, ...(App.db.installs || []).slice().sort((a, b) => a.date.localeCompare(b.date)).map(x => [x.date, x.time || '', x.planned ? 'Prévue' : 'Faite', App.instWho(x), App.instPhone(x), App.instSrc(x), x.kind || '', x.tech || '', App.instAddr(x), App.instQuarter(x), App.instCity(x), x.gps || '', x.serial || (App.instClient(x) || {}).serial || '', x.acc || (App.instClient(x) || {}).acc || '', x.price || 0, x.obs || ''])]), 'text/csv');
  App.actions.ii_model = () => App.download('modele-installations.csv', App.csv([COLS, ['2025-03-14', '10:00', 'Faite', 'Exemple Client', '0990000000', 'UAC', 'Installation Starlink', 'Nom du technicien', 'Av. Exemple n° 1', 'Exemple', 'Kinshasa', '-4.3250, 15.3222', 'EXEMPLE123', 'ACC-EXEMPLE', '50', 'Ligne d\'exemple : remplacez-la']]), 'text/csv');

  // past installations: from invoices, client files and an old file (CSV)
  App.aiInstOld = () => {
    const I = App.db.installs || [], has = new Set(I.map(x => x.invoiceId).filter(Boolean));
    const near = (cid, d) => I.some(x => x.clientId === cid && Math.abs(App.diff(x.date, d)) <= 60);
    const inv = App.db.invoices.filter(i => App.live(i) && i.clientId && App.client(i.clientId) && !has.has(i.id) && (i.lines || []).some(l => /install/i.test(l.desc || '')) && !near(i.clientId, i.date)).sort((a, b) => b.date.localeCompare(a.date));
    const cli = App.db.clients.filter(c => (c.type === 'gere' || c.type === 'install') && !I.some(x => x.clientId === c.id) && !inv.some(i => i.clientId === c.id));
    return { inv, cli };
  };
  const fromInv = i => ({ id: App.uid(), clientId: i.clientId, date: i.date, kind: 'Installation Starlink', tech: '', techId: '', price: App.instFee(i) > 0 ? App.conv(App.instFee(i), i.currency, 'USD', App.rateOf(i)) : 0, materials: [], invoiceId: i.id, obs: 'Retrouvée depuis la facture ' + i.number, guess: true });
  const fromCli = c => ({ id: App.uid(), clientId: c.id, date: c.start || c.created || App.today(), kind: 'Installation Starlink', tech: '', techId: '', price: 0, materials: [], invoiceId: '', obs: 'Retrouvée depuis la fiche client', guess: true });
  const addOld = (L, what) => { if (!L.length) return; L.forEach(o => { App.db.installs.push(o); App.log(o.clientId, 'Installation ajoutée au registre (' + what + ')'); }); App.save(); App.toast(`${L.length} installation(s) ajoutée(s) au registre`); App.refresh(); };
  App.actions.ii_addinv = d => { const i = App.invoice(d.id); if (i) addOld([fromInv(i)], 'facture'); };
  App.actions.ii_addcli = d => { const c = App.client(d.id); if (c) addOld([fromCli(c)], 'fiche client'); };
  App.actions.ii_addall = () => { const O = App.aiInstOld(), n = O.inv.length + O.cli.length; if (n && App.confirm(`Ajouter ${n} ancienne(s) installation(s) au registre ? Leur date est approximative (date de la facture ou de début de l'abonnement) : vous pourrez la corriger.`)) addOld(O.inv.map(fromInv).concat(O.cli.map(fromCli)), 'ancienne installation'); };
  const parseCsv = text => {
    text = String(text || '').replace(/^\uFEFF/, ''); const first = text.split(/\r?\n/)[0] || '', sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0], R = []; let r = [], c = '', qt = false;
    for (let i = 0; i < text.length; i++) { const ch = text[i]; if (qt) { if (ch === '"') { if (text[i + 1] === '"') { c += '"'; i++; } else qt = false; } else c += ch; } else if (ch === '"') qt = true; else if (ch === sep) { r.push(c); c = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; r.push(c); R.push(r); r = []; c = ''; } else c += ch; }
    if (c || r.length) { r.push(c); R.push(r); } return R.filter(x => x.some(v => v.trim()));
  };
  const pdate = s => { s = nz(s); let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/), y, mo, d; if (m) [, y, mo, d] = m; else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/))) { [, d, mo, y] = m; if (y.length === 2) y = '20' + y; } else return ''; if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return ''; return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; };
  const HEAD = [['date', /^date/], ['time', /^heure/], ['status', /^(statut|etat)/], ['src', /^(entreprise|provenance|origine|source|societe|partenaire)/], ['phone', /^(tel|phone|contact|numero)/], ['name', /^(client|nom)/], ['kind', /^type/], ['tech', /^(technicien|installateur)/], ['quarter', /^quartier/], ['city', /^(ville|commune)/], ['gps', /^(gps|position|coordonnee)/], ['serial', /serie|serial/], ['acc', /^(compte|acc)/], ['addr', /^(adresse|repere|lieu)/], ['price', /^(prix|montant|cout)/], ['obs', /^(obs|note|remarque|commentaire)/]];
  App.instImport = text => {
    const R = parseCsv(text); if (R.length < 2) return { err: 'Le fichier est vide.' };
    const H = R[0].map(h => { const k = norm(h).trim(), f = HEAD.find(([, re]) => re.test(k)); return f ? f[0] : ''; });
    if (!H.includes('name') || !H.includes('date')) return { err: 'Colonnes « Date » et « Client » introuvables : téléchargez le modèle et gardez ses titres de colonnes.' };
    const seen = new Set((App.db.installs || []).map(x => norm(App.instWho(x)) + '|' + x.date)), add = [], dig = s => String(s || '').replace(/\D/g, '').slice(-9); let skip = 0;
    R.slice(1).forEach(r => {
      const o = {}; H.forEach((k, i) => { if (k && r[i] != null && !o[k]) o[k] = nz(r[i]); }); const date = pdate(o.date);
      if (!o.name || !date || /^exemple/i.test(o.name)) { skip++; return; } const key = norm(o.name) + '|' + date; if (seen.has(key)) { skip++; return; } seen.add(key);
      const c = App.db.clients.find(c => (dig(o.phone) && dig(c.phone) === dig(o.phone)) || norm(App.cname(c)) === norm(o.name));
      const G = o.gps ? App.parseGps(/\+/.test(o.gps) && o.city ? o.gps + ' ' + o.city : o.gps) : { v: '' };
      add.push({ id: App.uid(), clientId: c ? c.id : '', extName: c ? '' : o.name, extPhone: c ? '' : (o.phone || ''), src: o.src && norm(o.src) !== 'cispolstore' ? o.src : '', planned: /prevu|a venir|planifi/.test(norm(o.status)) || date > App.today(), date, time: /^\d{1,2}:\d{2}$/.test(o.time || '') ? o.time.padStart(5, '0') : '', kind: o.kind || 'Installation Starlink', tech: o.tech || '', techId: App.techId(o.tech), addr: o.addr || '', quarter: o.quarter || '', city: o.city || '', gps: G.v || '', serial: o.serial || '', acc: o.acc || '', price: Math.max(0, +String(o.price || '').replace(/[^\d.,]/g, '').replace(',', '.') || 0), materials: [], invoiceId: '', obs: [o.obs, G.err ? 'GPS non lu : ' + o.gps : ''].filter(Boolean).join(' · '), imported: true });
    });
    return { add, skip };
  };
  App.actions.ii_import = () => {
    const e = document.getElementById('ii_file'), file = e && e.files && e.files[0]; if (!file) return App.toast('Choisissez d\'abord votre fichier (CSV)');
    if (/\.xlsx?$/i.test(file.name)) return App.toast('Fichier Excel : enregistrez-le d\'abord « au format CSV » (Fichier → Enregistrer sous), puis importez le CSV');
    file.text().then(text => { const R = App.instImport(text); if (R.err) return App.toast(R.err);
      if (!R.add.length) return App.toast(`Aucune nouvelle installation${R.skip ? ` (${R.skip} ligne(s) ignorée(s) : déjà enregistrée(s), sans nom ou sans date)` : ''}`);
      if (!App.confirm(`Ajouter ${R.add.length} installation(s) au registre ?${R.skip ? ` ${R.skip} ligne(s) ignorée(s) : déjà enregistrée(s), sans nom ou sans date.` : ''}`)) return;
      R.add.forEach(o => App.db.installs.push(o)); App.save(); App.toast(`${R.add.length} installation(s) importée(s)`); App.go('aiinst', {}, true); }).catch(() => App.toast('Impossible de lire ce fichier'));
  };
  App.views.aiinstold = () => {
    const O = App.aiInstOld(), n = O.inv.length + O.cli.length, money = App.can('finance');
    return {
      title: 'Installations', back: 'ai', nav: 'more',
      html: hero('🗂️ Anciennes installations', 'Retrouvez les installations du passé dans vos factures, vos fiches clients et vos anciens fichiers, et rangez-les dans le registre.')
        + (n ? `<div class="bar" style="margin:0 0 10px"><button class="btn" data-act="ii_addall" style="flex:1">🗂️ Tout ajouter au registre (${n})</button></div>` : '')
        + (O.inv.length ? card(`🧾 Factures d'installation sans fiche · ${O.inv.length}`, `<div class="list">${O.inv.slice(0, 30).map(i => `<div class="item"><div class="grow"><b>${esc(App.cname(App.client(i.clientId)))}</b><small>${esc(i.number)} · ${App.fdate(i.date)}${money && App.instFee(i) > 0 ? ' · ' + App.fmt(App.instFee(i), i.currency) : ''}</small></div><button class="btn sm sec" data-act="ii_addinv" data-id="${i.id}">Ajouter</button></div>`).join('')}</div>${O.inv.length > 30 ? `<p class="mut">… et ${O.inv.length - 30} autre(s).</p>` : ''}`) : '')
        + (O.cli.length ? card(`👤 Clients installés sans fiche d'installation · ${O.cli.length}`, `<div class="list">${O.cli.slice(0, 30).map(c => `<div class="item"><div class="grow"><b>${esc(App.cname(c))}</b><small>${esc(App.typeName ? App.typeName(c) : '')}${c.start ? ' · abonnement depuis le ' + App.fdate(c.start) : ''}${c.quarter ? ' · ' + esc(c.quarter) : ''}</small></div><button class="btn sm sec" data-act="ii_addcli" data-id="${c.id}">Ajouter</button></div>`).join('')}</div>${O.cli.length > 30 ? `<p class="mut">… et ${O.cli.length - 30} autre(s).</p>` : ''}`) : '')
        + (!n ? '<div class="empty">Toutes les installations de vos factures et de vos clients sont déjà dans le registre.</div>' : '')
        + card('📥 Importer un ancien fichier', `<p class="mut" style="margin:0 0 8px">Vous avez une liste d'installations dans Excel ou un cahier recopié ? Enregistrez-la au format CSV avec les colonnes du modèle (au moins « Date » et « Client »), puis importez-la. Les clients d'autres entreprises (UAC…) vont dans la colonne « Entreprise d'origine ». Les lignes déjà enregistrées sont ignorées.</p>
          <input type="file" id="ii_file" accept=".csv,text/csv,.txt" style="max-width:100%"><div class="bar" style="margin-top:8px"><button class="btn" data-act="ii_import" style="flex:1">📥 Importer</button><button class="btn sec" data-act="ii_model">⬇️ Modèle</button></div>`)
        + tips([n && 'Les dates retrouvées sont approximatives (date de la facture ou du début de l\'abonnement) : elles sont marquées « à vérifier » dans le registre.', 'Une fois ajoutées, complétez le quartier, le technicien et la position GPS : vous retrouverez chaque lieu en un instant.'])
    };
  };

  // ---------- Guide: every assistant, what it does and what to fill in ----------
  const GUIDE = {
    aimorning: ['La liste du jour, la plus urgente en premier : abonnements, dettes, fonds à payer, devis, messages, installations prévues, produits à commander.', 'Rien : tout vient de vos données.'],
    aifin: ['La situation du mois comparée au mois dernier : ventes, encaissé, dépenses, reste à encaisser.', 'Rien.'],
    aigoal: ['L\'avancement vers l\'objectif de ventes et d\'abonnés du mois, et ce qu\'il faut vendre par jour.', 'Fixer l\'objectif du mois.'],
    aicash: ['L\'argent disponible, les écarts de caisse et ce qu\'il faudra payer bientôt.', 'Faire les clôtures de caisse.'],
    aiexp: ['Où part l\'argent ce mois, par catégorie, et ce qui a augmenté.', 'Saisir les dépenses avec leur catégorie.'],
    aibudget: ['Un plafond par catégorie de dépenses : prévient avant le dépassement et estime la fin du mois.', 'Fixer les budgets (bouton dans l\'assistant).'],
    aieve: ['Le point de la journée : vendu, encaissé, par mode de paiement et par personne.', 'Rien.'],
    aiprofit: ['Ce qui rapporte vraiment : marge par produit et par client.', 'Le prix d\'achat de chaque produit.'],
    aiforecast: ['Les ventes et encaissements estimés pour la fin du mois, au rythme actuel.', 'Rien.'],
    aisim: ['Changez un prix, une dépense ou un volume : l\'effet sur le bénéfice d\'un mois.', 'Rien : changez les chiffres.'],
    aidup: ['Les paiements saisis deux fois (même montant, même facture ou même référence).', 'Rien.'],
    aicheck: ['Ce qui sort de l\'ordinaire dans les ventes, la caisse et le journal d\'activité.', 'Administrateur seulement.'],
    aiteam: ['Ce que chaque profil a fait sur 30 jours : factures, paiements, montants.', 'Que chacun utilise son propre profil.'],
    airisk: ['Les fonds à payer avant la date limite, les alertes Starlink et la note de paiement de chaque client.', 'Rien.'],
    aimsg: ['Les messages WhatsApp à envoyer aujourd\'hui, déjà écrits.', 'Le téléphone des clients.'],
    aiupsell: ['À qui proposer quoi : abonnement à un acheteur de kit, retour d\'un ancien abonné, client qui n\'achète plus.', 'Le téléphone des clients.'],
    aiaging: ['Ce qu\'on vous doit, classé par ancienneté, avec le message de relance.', 'Rien.'],
    aiquotes: ['Les devis et pro forma sans réponse, le plus ancien en premier.', 'Rien.'],
    aideliv: ['Les délais, les retards, les livreurs les plus fiables et l\'argent encaissé à la livraison.', 'Renseigner les livraisons.'],
    aicom: ['Sur 90 jours : qui achète le plus, quoi, et qui relancer.', 'Rien.'],
    aisubs: ['Les abonnements actifs et ceux qui expirent bientôt.', 'Les dates d\'abonnement.'],
    aichurn: ['Qui risque de partir, qui est parti, et le message pour le garder.', 'Rien.'],
    aigear: ['Les kits des abonnés et les fiches où manque le compte Starlink ou le numéro de série.', 'Compte et n° de série sur la fiche.'],
    aitech: ['Les installations par technicien et les commissions à payer.', 'Le technicien sur chaque installation.'],
    aiinst: ['Le registre de toutes les installations : clients CISPOLstore et clients d\'autres entreprises (UAC…), à venir et faites, avec recherche.', 'Chaque installation : client, date, entreprise d\'origine, lieu.'],
    aiinstzone: ['Les installations par ville et par quartier, les positions GPS et l\'export du registre.', 'Le quartier et la position GPS (bouton « 📍 Ma position »).'],
    aiinstold: ['Retrouve les anciennes installations dans les factures et les fiches clients, et importe vos anciens fichiers.', 'Rien, ou un fichier CSV.'],
    aistock: ['Les produits bientôt épuisés et la quantité à commander, d\'après les ventes de 90 jours.', 'Un stock à jour.'],
    aiorder: ['La date à laquelle commander chaque produit, selon le délai du fournisseur.', 'Le délai de livraison du fournisseur.'],
    aiprice: ['Le prix qui donne votre marge visée, produit par produit.', 'Le prix d\'achat ; la marge visée se règle.'],
    aisupply: ['Les prix d\'achat comparés entre fournisseurs sur 12 mois.', 'Le fournisseur sur les entrées de stock.'],
    aidrift: ['Les écarts entre stock compté et stock prévu.', 'Faire des inventaires.'],
    airep: ['Le résumé du mois écrit avec vos chiffres, à copier ou envoyer.', 'Rien.'],
    aiweek: ['Les 7 derniers jours comparés aux 7 d\'avant, à partager sur WhatsApp.', 'Rien.'],
    aitrend: ['Vos meilleurs jours, heures et mois de vente sur 6 mois.', 'Rien.'],
    aiclose: ['La liste des points à vérifier avant de fermer le mois.', 'Cocher chaque point.'],
    aiads: ['Ce que rapporte chaque publicité et d\'où viennent vos nouveaux clients.', 'La campagne (canal, dates, budget) et « Comment nous a-t-il connu ? » sur chaque client.'],
    aiadtext: ['Des annonces prêtes pour Facebook, Instagram, TikTok et WhatsApp, avec vos prix et votre numéro.', 'Choisir le canal, le produit et l\'offre.']
  };
  App.views.aiguide = () => {
    const G = App.aiGroups(), n = G.reduce((a, g) => a + g.tabs.length, 0);
    return {
      title: 'Guide des assistants', back: 'ai', nav: 'more',
      html: hero('📘 Guide des assistants', `${n} assistants dans ${G.length} groupes : ce que fait chacun et ce qu'il faut remplir pour qu'il marche. Touchez un assistant pour l'ouvrir.`)
        + G.map(g => card(`${g.ico} ${esc(g.title)} · ${g.tabs.length}`, `<p class="mut" style="margin:0 0 6px">${esc(g.sub)}</p><div class="list">${g.tabs.map(([v, l]) => { const D = GUIDE[v] || ['', '']; return `<button class="item" data-act="go" data-v="${v}"><div class="grow"><b>${esc(l)}</b><small style="white-space:normal">${esc(D[0])}</small>${D[1] ? `<small style="white-space:normal">📝 À remplir : ${esc(D[1])}</small>` : ''}</div><span class="mut">›</span></button>`; }).join('')}</div>`)).join('')
        + card('🗣️ Les questions', '<p style="margin:0">Dans chaque groupe, une barre de questions répond en français simple : « combien j\'ai encaissé cette semaine ? », « qui me doit le plus ? », « installations UAC ».</p>')
    };
  };
  App.aiGuide = GUIDE;
  App.aiInstAnswer = q => {
    const K = App.aiInst(), t = App.today(), lk = [['aiinst', '', 'Ouvrir le registre']], one = x => `• ${App.fdate(x.date)}${x.time ? ' ' + x.time : ''} : ${App.instWho(x)}${App.instSrc(x) !== 'CISPOLstore' ? ' [' + App.instSrc(x) + ']' : ''}${App.instZone(x) ? ' (' + App.instZone(x) + ')' : ''}${x.tech ? ' · ' + x.tech : ''}${x.planned && x.date < t ? ' · en retard' : ''}`;
    if (/prevue?s?|a venir|planifie|demain|aujourd/.test(q)) { const L = /demain/.test(q) ? K.plan.filter(x => x.date === App.addDays(t, 1)) : /aujourd/.test(q) ? K.plan.filter(x => x.date <= t) : K.plan; return { t: L.length ? `${L.length} installation(s) prévue(s) :\n` + L.slice(0, 10).map(one).join('\n') : 'Aucune installation prévue.', links: lk }; }
    if (/sans (gps|position|adresse|quartier)/.test(q)) { const L = /gps|position/.test(q) ? K.noGps : K.noZone; return { t: `${L.length} installation(s) ${/gps|position/.test(q) ? 'sans position GPS' : 'sans adresse ni quartier'}.` + (L.length ? '\n' + L.slice(0, 8).map(one).join('\n') : ''), links: lk }; }
    const STOP = /^(installations?|installe(e|es|s)?|installer|de|des|du|d|chez|pour|la|le|les|l|a|au|aux|en|quelles?|quels?|liste|combien|mes|nos|on|j|ai|avons|fait|faites?|registre|toutes?|tous|ce|cette|mois|dernier|annee|semaine|par|qui|sont|est)$/;
    const term = q.replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(w => w && !STOP.test(w)).join(' ');
    if (term) { const L = K.I.filter(x => App.instMatch(x, term)).sort((a, b) => b.date.localeCompare(a.date)); return { t: L.length ? `${L.length} installation(s) trouvée(s) pour « ${term} » :\n` + L.slice(0, 10).map(one).join('\n') + (L.length > 10 ? `\n… et ${L.length - 10} autre(s).` : '') : `Aucune installation trouvée pour « ${term} ».`, links: [['aiinst', term, 'Voir dans le registre']] }; }
    return { t: `${K.done.length} installation(s) enregistrée(s) : ${K.month.length} ce mois, ${K.prev.length} le mois dernier.${K.plan.length ? ` ${K.plan.length} prévue(s).` : ''}${K.src.length ? '\nPar entreprise : ' + K.src.slice(0, 5).map(([k, n]) => `${k} ${n}`).join(', ') + '.' : ''}`, links: lk };
  };
  { const m4 = App.aiMorning; App.aiMorning = () => { const M = m4();
    if (App.canView('aiinst')) { const K = App.aiInst(); if (K.today.length) M.items.push({ ic: '🔧', t: 'Installations prévues aujourd\'hui', d: K.today.map(x => App.instWho(x) + (x.time ? ' à ' + x.time : '')).slice(0, 3).join(', ') + (K.today.length > 3 ? '…' : ''), v: 'aiinst', w: 3 }); if (K.late.length) M.items.push({ ic: '📅', t: 'Installations prévues dépassées', d: `${K.late.length} à marquer faites ou à reprogrammer`, v: 'aiinst', w: 2 }); }
    M.items.sort((a, b) => b.w - a.w); return M; }; }

  // ---------- A question bar inside each assistant, answering first within its own domain ----------
  const GQ = {
    aimorning: { ph: 'Une question sur la journée…', hint: 'aujourd hui', chips: ['Que dois-je faire aujourd\'hui ?', 'Paiements du jour', 'Livraisons à faire', 'Sécurité'] },
    money: { ph: 'Une question sur l\'argent : ventes, caisse, dépenses…', hint: 'ce mois', chips: ['Combien j\'ai vendu ce mois ?', 'Bénéfice du mois', 'Combien j\'ai en caisse ?', 'Où en est mon objectif ?', 'Caisse du soir', 'Budget du mois', 'Et si j\'augmente mes prix de 10 % ?', 'Vendeur du mois', 'Quel est le taux ?'] },
    people: { ph: 'Une question sur un client, un devis, une livraison…', hint: 'clients', chips: ['Messages à envoyer', 'Ventes à faire', 'Dettes anciennes', 'Qui me doit de l\'argent ?', 'Devis à relancer', 'Meilleurs clients', 'Livraisons en retard'] },
    subs: { ph: 'Une question sur les abonnés, un abonnement, un technicien…', hint: 'abonnes', chips: ['Abonnements qui expirent', 'Combien d\'abonnés actifs ?', 'Qui risque de partir ?', 'Commissions des techniciens'] },
    aistock: { ph: 'Une question sur un produit, le stock, un fournisseur…', hint: 'stock', chips: ['Quoi commander ?', 'Quand commander ?', 'Prix conseillés', 'Stock dormant', 'Prix d\'achat en hausse', 'Écarts d\'inventaire', 'Fournisseurs'] },
    airep: { ph: 'Une question sur le mois…', hint: 'du mois', chips: ['Rapport de la semaine', 'Clôture du mois', 'Résumé du mois', 'Meilleur jour de vente', 'Bénéfice du mois dernier'] },
    inst: { ph: 'Une question sur les installations : un client, un quartier, une entreprise…', hint: 'installations', chips: ['Installations prévues', 'Installations ce mois', 'Installations UAC', 'Installations sans GPS'] },
    ads: { ph: 'Une question sur vos publicités…', hint: 'publicite', chips: ['Mes campagnes rapportent ?', 'Écris une pub Facebook', 'Écris une pub TikTok', 'D\'où viennent mes clients ?'] }
  };
  const NOT = /^Je n'ai pas (compris|de réponse exacte)/;
  // short summary of a domain, for vague questions asked inside an assistant ("quoi de neuf ?", "un conseil ?")
  const brief = g => {
    const money = App.can('finance'), L = [], lk = [];
    if (g === 'aimorning') { const M = App.aiMorning(); return { t: M.items.length ? `${M.items.length} chose(s) à faire aujourd'hui :\n` + M.items.slice(0, 6).map(x => `• ${x.t} : ${x.d}`).join('\n') : 'Rien d\'urgent aujourd\'hui.', links: M.items.filter(x => App.canView(x.v)).slice(0, 3).map(x => [x.v, '', x.t]) }; }
    if (g === 'money') { if (!money) return 'Votre profil n\'a pas accès aux chiffres financiers.'; const a = fin(month(0)), up = unpaid(); L.push(`Ce mois : chiffre d'affaires ${$u(a.ca)}, dépenses ${$u(a.exp)}, bénéfice ${$u(a.net)}.`, up.length ? `Impayés : ${$u(up.reduce((s, x) => s + x.due, 0))} sur ${up.length} facture(s).` : 'Aucun impayé.'); const G = App.aiGoal(); if (G.sales) L.push(`Objectif : ${G.sales.pc} %.`); lk.push(['aifin', '', 'Résumé'], ['aicash', '', 'Caisse']); }
    if (g === 'people') { const D = App.canView('aiquotes') ? App.aiQuotes() : null, K = App.aiDeliv(); if (money) { const up = unpaid(); L.push(up.length ? `${up.length} facture(s) impayée(s), la plus ancienne de ${up[0].age} jours (${App.cname(App.client(up[0].i.clientId))}).` : 'Aucun client ne vous doit d\'argent.'); } if (D) L.push(`${D.all.length} devis / pro forma en attente, ${D.late.length} à relancer.`); L.push(`${K.late.length} livraison(s) en retard.`); lk.push(['airisk', '', 'Risques et alertes'], ['aiquotes', '', 'Devis à relancer']); }
    if (g === 'subs') { const S = App.aiSubs(), C = App.aiChurn(), T = App.aiTech(); L.push(`${S.soon.length} abonnement(s) expirent bientôt, ${S.grace.length} en sursis.`, `${C.risk.filter(x => x.pts >= 4).length} abonné(s) à risque fort de partir.`, `${T.todo.length} installation(s) vendue(s) pas encore faite(s).`); lk.push(['aisubs', '', 'Expirations'], ['aichurn', '', 'Fidélité et départs']); }
    if (g === 'aistock') { const st = App.aiStock(), urg = st.filter(x => x.need > 0 && (x.days <= 14 || x.q <= (x.p.min || 0))), dorm = st.filter(x => x.q > 0 && !x.sold); L.push(urg.length ? `À commander : ${urg.slice(0, 4).map(x => x.p.name).join(', ')}${urg.length > 4 ? '…' : ''}.` : 'Rien à commander pour le moment.', `${dorm.length} produit(s) dorment en stock.`); if (App.can('costs')) { const K = App.aiSupply(); if (K.up.length) L.push(`${K.up.length} prix d'achat en hausse.`); } lk.push(['aistock', '', 'Stock']); }
    if (g === 'airep') { const K = App.aiClose(0); L.push(`Clôture de ${mname(K.r)} : ${K.done} sur ${K.items.length} points en ordre.`); K.items.filter(x => !x.ok).slice(0, 4).forEach(x => L.push(`• ${x.t} : ${x.d}`)); lk.push(['aiclose', '', 'Clôture du mois'], ['airep', '', 'Rapport']); }
    if (g === 'inst') { const K = App.aiInst(), O = App.aiInstOld(); L.push(`${K.done.length} installation(s) enregistrée(s), ${K.month.length} ce mois.`, K.plan.length ? `${K.plan.length} prévue(s)${K.late.length ? `, dont ${K.late.length} en retard` : ''}.` : 'Aucune installation prévue.'); if (K.src.length) L.push('Par entreprise : ' + K.src.slice(0, 4).map(([k, n]) => `${k} ${n}`).join(', ') + '.'); if (O.inv.length + O.cli.length) L.push(`${O.inv.length + O.cli.length} ancienne(s) installation(s) à ranger dans le registre.`); lk.push(['aiinst', '', 'Registre'], ['aiinstold', '', 'Anciennes']); }
    if (g === 'ads') { const K = App.aiAds(); L.push(K.C.length ? `${K.C.length} campagne(s) enregistrée(s), dont ${K.C.filter(k => k.on).length} en cours.` : 'Aucune campagne enregistrée.'); if (K.best && money) L.push(`Meilleure : « ${K.best.name} », ${App.nf(K.best.roi, 1)} $ de ventes pour 1 $ dépensé.`); if (K.bestCh) L.push(`${K.bestCh.k} amène le plus de nouveaux clients.`); if (K.unknown) L.push(`${K.unknown} nouveau(x) client(s) sans « Comment nous a-t-il connu ? ».`); lk.push(['aiads', '', 'Campagnes'], ['aiadtext', '', 'Textes de pub']); }
    return { t: L.join('\n'), links: lk.filter(x => App.canView(x[0])) };
  };
  App.aiAskIn = (raw, g) => {
    const q = norm(raw).trim(), H = GQ[g];
    if (H && /^(resume|quoi de neuf|ca va|comment ca va|un conseil|conseils?|que (dois|faut)[- ]?(je|il)? ?faire|quoi faire|point|situation|bilan|la situation)( ici)?$/.test(q.replace(/[?!.]/g, '').trim())) return brief(g);
    let a = App.aiAnswer(raw); const t = typeof a === 'object' ? a.t : a;
    if (H && NOT.test(t)) { const b = H.hint && q.split(/\s+/).filter(w => /[a-z0-9]/.test(w)).length <= 3 ? App.aiAnswer(raw + ' ' + H.hint) : 'Je n\'ai pas compris', tb = typeof b === 'object' ? b.t : b; if (!NOT.test(tb)) a = b; else a = { t: `Je n'ai pas compris cette question ici. Voici où en est cet assistant :\n${(r => typeof r === 'object' ? r.t : r)(brief(g))}`, links: (brief(g).links || []) }; }
    return a;
  };
  const gchat = {};
  const gbox = g => { const H = GQ[g[0]]; if (!H || !App.canView('aiask')) return ''; const C = gchat[g[0]] || [];
    return `<div class="card" style="margin-bottom:10px;border:1.5px solid #a78bfa"><b style="font-size:15px">🗣️ Posez votre question à « ${esc(g[2])} »</b>
      <form id="ai_gform" data-g="${g[0]}" class="bar" style="margin:8px 0 0" onsubmit="return false"><input id="ai_gq" class="inp" style="flex:1;min-width:0" placeholder="${esc(H.ph)}" autocomplete="off"><button type="button" class="btn sec" data-act="ai_gmic" data-g="${g[0]}" title="Parler">🎤</button><button type="submit" class="btn" data-act="ai_gsend" data-g="${g[0]}">Envoyer</button></form>
      <div class="chips" style="flex-wrap:nowrap;overflow-x:auto;margin-top:8px;padding-bottom:2px">${H.chips.map(x => `<button class="chip" style="flex:0 0 auto;white-space:nowrap" data-act="ai_gsend" data-g="${g[0]}" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <div id="ai_gchat">${C.slice().reverse().map(m => `<div style="text-align:right"><span class="pill blue" style="display:inline-block;margin:8px 0 2px;white-space:normal;text-align:left">${esc(m.q)}</span></div>${bubble(m)}`).join('')}${C.length ? `<button class="chip" data-act="ai_gclear" data-g="${g[0]}" style="margin-top:6px">Effacer</button>` : ''}</div></div>`; };
  const gask = (g, q, spoken) => { q = String(q || '').trim(); if (!q) return; const a = App.aiAskIn(q, g), C = gchat[g] = gchat[g] || []; C.push({ q, a }); if (C.length > 5) C.shift(); App.refresh();
    setTimeout(() => { const e = document.getElementById('ai_gq'); if (e) { e.scrollIntoView({ block: 'start' }); } }, 60);
    if (spoken && window.speechSynthesis && window.SpeechSynthesisUtterance) { try { const u = new SpeechSynthesisUtterance(typeof a === 'object' ? a.t : a); u.lang = 'fr-FR'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} } };
  App.actions.ai_gsend = d => { const e = document.getElementById('ai_gq'); gask(d.g, d.q || (e && e.value)); };
  App.actions.ai_gclear = d => { gchat[d.g] = []; App.refresh(); };
  App.actions.ai_gmic = d => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return App.toast('La reconnaissance vocale n\'est pas disponible sur ce navigateur');
    try { const r = new SR(); r.lang = 'fr-FR'; r.interimResults = false; r.maxAlternatives = 1; App.toast('🎤 Parlez…'); r.onresult = ev => gask(d.g, ev.results[0][0].transcript, true); r.onerror = () => App.toast('Je n\'ai pas entendu, réessayez'); r.start(); } catch (e) { App.toast('Micro indisponible'); }
  };
  const tabsOf = g => g[4].filter(([v]) => App.canView(v));
  App.aiGroups = () => GROUPS.map(g => ({ id: g[0], ico: g[1], title: g[2], sub: g[3], tabs: tabsOf(g) })).filter(g => g.tabs.length);
  GROUPS.forEach(g => g[4].forEach(([v]) => {
    const orig = App.views[v]; if (!orig) return;
    App.views[v] = p => { const r = orig(p), T = tabsOf(g);
      r.title = g[2]; r.back = 'ai';
      r.html = (T.length > 1 ? `<div class="chips" style="flex-wrap:wrap;overflow:visible;margin-bottom:10px">${T.map(([tv, tl]) => `<button class="chip ${tv === v ? 'on' : ''}" data-act="ai_tab" data-v="${tv}">${tl}</button>`).join('')}</div>` : '') + (i => i > 0 ? r.html.slice(0, i) + gbox(g) + r.html.slice(i) : gbox(g) + r.html)(r.html.indexOf('</section>') + 10);
      return r; };
  }));
  App.actions.ai_tab = d => App.go(d.v, {}, true);
  App.actions.ai_group = d => { const g = App.aiGroups().find(x => x.id === d.g); if (g) App.go(g.tabs[0][0]); };
  App.views.ai = () => ({
    title: 'CISPOL AI', back: 'more', nav: 'more',
    html: hero('🤖 CISPOL AI', 'Vos assistants lisent vos factures, paiements, dépenses et stock, et vous disent ce qui compte. Tout est calculé ici : rien ne quitte votre appareil.')
      + (App.canView('aiask') ? `<form id="ai_form" class="bar" style="margin:0 0 12px" onsubmit="return false"><input id="ai_q" class="inp" style="flex:1;min-width:0" placeholder="Posez une question : un client, une facture, un produit…" autocomplete="off"><button type="button" class="btn sec" data-act="ai_mic" title="Parler">🎤</button><button type="submit" class="btn" data-act="ai_send">➤</button></form>` : '')
      + `<div class="list">${App.aiGroups().map(g => `<button class="item" data-act="ai_group" data-g="${g.id}"><span class="ico avatar" style="background:linear-gradient(135deg,#6d28d9,#a78bfa)">${g.ico}</span><div class="grow"><b>${g.title}</b><small>${g.sub}</small></div><span class="mut">›</span></button>`).join('')}${App.canView('aiguide') ? '<button class="item" data-act="go" data-v="aiguide"><span class="ico avatar" style="background:linear-gradient(135deg,#12365d,#d5522f)">📘</span><div class="grow"><b>Guide des assistants</b><small>Ce que fait chaque assistant et ce qu\'il faut remplir</small></div><span class="mut">›</span></button>' : ''}</div>`
  });
})();
