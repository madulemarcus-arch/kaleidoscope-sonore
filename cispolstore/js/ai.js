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
    ['airep', '📝', 'Rapports intelligents', 'Résumé du mois rédigé, prêt à envoyer']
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
})();
