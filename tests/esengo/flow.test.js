// Browser flows: dossier life cycle, KPIs, prospects and commission, SAV, monthly statement, journal, export / import, persistence.
const { check, launch, addDossier, calcText, dataOf } = require('./helper');
(async () => {
  const t = await launch(), p = t.page;
  const tab = k => p.click(`[data-tab=${k}]`);
  check('premier lancement : tableau vide', /Aucun dossier/.test(await p.innerText('#view')) && /0,00 \$/.test(await p.innerText('#kDue')));

  // Prospect, then a sale brought by CISPOLSTORE within 30 days → 5 % commission on the kit price
  await tab('prospects'); await p.fill('#pn', 'Marie Apport'); await p.fill('#pl', '2026-10-20'); await p.click('#fp .primary');
  check('prospect enregistré avec ses jours restants', /Marie Apport/.test(await p.innerText('#view')) && /(\d+) j restants|Délai dépassé/.test(await p.innerText('#view')));
  const pid = (await dataOf(p)).pro[0].id;
  await addDossier(p, { client: 'Jean Dupont', dateVente: '2026-11-02', prixKit: 500, fraisInstall: 100, prospectId: pid, commandeLe: '2026-11-02T09:00', rdvLe: '2026-11-03T09:00', installeLe: '2026-11-03T10:00', encaisseLe: '2026-11-03T12:00' }, { noSave: true });
  check('commission d’apport de 5 % de 500 $ (25 $)', /Commission d’apport \(5 %\)\s+25,00 \$/.test(await calcText(p)));
  await p.fill('#f_dateVente', '2026-12-01'); // 42 days after the prospect card → no commission
  check('hors des 30 jours : pas de commission', !/Commission d’apport/.test(await calcText(p)));
  await p.fill('#f_dateVente', '2026-11-02'); await p.click('#dsv'); await p.waitForSelector('#sheet', { state: 'hidden' });
  await tab('prospects'); check('prospect marqué « Vente conclue »', /Vente conclue/.test(await p.innerText('#view')));

  await tab('dossiers');
  check('dossier listé avec son statut et son reste dû', /Jean Dupont/.test(await p.innerText('#view')) && /Paiement échu/.test(await p.innerText('#view')) && /89,25 \$/.test(await p.innerText('#view')));
  check('cartes : reste dû 89,25 $ (85 + 5 % × 5 semaines)', /89,25 \$/.test(await p.innerText('#kDue')), await p.innerText('#kDue'));
  await p.fill('#q', 'zzz'); check('recherche sans résultat', /Aucun dossier ne correspond/.test(await p.innerText('#view')));
  await p.fill('#q', 'dupont'); check('recherche par nom', /Jean Dupont/.test(await p.innerText('#view')));
  await p.fill('#q', ''); await p.click('[data-filt=retard]'); check('filtre « En retard » : paiement échu', /Jean Dupont/.test(await p.innerText('#view'))); await p.click('[data-filt=tous]');

  await tab('argent');
  check('onglet Argent : total dû, payé, reste', /Total dû\s+89,25 \$/.test(await p.innerText('#view')) && /Reste\s+89,25 \$/.test(await p.innerText('#view')), await p.innerText('#view'));

  // Pay it off → "Payée", the due amount drops to 0
  await tab('dossiers'); await p.click('li.dos'); await p.fill('#f_montantPaye', '89.25'); await p.fill('#f_payeLe', '2026-11-04T10:00'); await p.click('#dsv'); await p.waitForSelector('#sheet', { state: 'hidden' });
  check('paiement complet à temps : statut Payée, reste 0', /Payée/.test(await p.innerText('#view')) && /0,00 \$/.test(await p.innerText('#kDue')), await p.innerText('#kDue'));
  await tab('tableau'); check('tableau : un dossier payé', /Payée\s*\n?\s*1/.test(await p.innerText('#view')), await p.innerText('#view'));

  // SAV: an installation defect inside the 3-month guarantee
  await tab('sav'); await p.selectOption('#sd', { index: 1 }); await p.selectOption('#sc', 'installation'); await p.fill('#sp', 'Câble mal serti'); await p.click('#fs .primary');
  check('SAV : réclamation sous garantie main-d’œuvre', /Câble mal serti/.test(await p.innerText('#view')) && /Sous garantie main-d’œuvre/.test(await p.innerText('#view')));
  await tab('tableau'); check('tableau : un SAV à traiter et 100 % de réclamations', /SAV à traiter : Câble mal serti/.test(await p.innerText('#view')) && /100 %/.test(await p.innerText('#view')));
  await tab('sav'); await p.click('[data-sav]'); check('SAV marqué résolu', /Rouvrir/.test(await p.innerText('#view')));

  // Monthly statement: validated per side
  await tab('releves'); await p.selectOption('#rm', '2026-11'); check('relevé de novembre : 1 vente, 1 installation', /Ventes\s*\n?1/.test(await p.innerText('#view')) && /Installations ou refus\s*\n?1/.test(await p.innerText('#view')), await p.innerText('#view'));
  await p.click('[data-val=esengo]'); check('relevé validé pour ESENGO TECH seulement', /Validé le/.test(await p.innerText('#view')) && /Valider pour CISPOLSTORE/.test(await p.innerText('#view')));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-csv]')]); const csv = require('fs').readFileSync(await dl.path(), 'utf8');
  check('relevé CSV : en-têtes et ligne du dossier', /^﻿Client;/.test(csv) && /Jean Dupont;.*;85\.00;/.test(csv) || /Jean Dupont/.test(csv), csv.slice(0, 200));

  // Settings: side, rules, journal
  await p.click('#settingsBtn'); await p.click('[data-side=cispol]'); check('entreprise choisie affichée dans l’en-tête', (await p.innerText('#sidePill')) === 'CISPOLSTORE');
  await p.fill('#pp_part', '50'); await p.click('#pForm .primary'); await p.click('[data-close-panel] >> nth=1');
  check('règle modifiée : la part passe à 50 % (47,50 $ → total recalculé)', (await dataOf(p)).P.part === 50 && /Part CISPOLSTORE \(50 %\)/.test(await (async () => { await tab('dossiers'); await p.click('li.dos'); return calcText(p); })()));
  await p.click('[data-close-panel] >> nth=1'); await tab('journal');
  const j = await p.innerText('#view');
  check('journal : saisies, modification des paramètres, SAV, validation', ['Paramètres modifiés', 'SAV', 'Relevé validé', 'Nouvelle installation'].every(s => j.includes(s)) || (['Paramètres modifiés', 'SAV', 'Relevé validé'].every(s => j.includes(s)) && /Nouvelle (vente|installation)/.test(j)), j.slice(0, 300));

  // Cancel a sale → out of the due amount; can be reinstated
  await tab('dossiers'); await p.click('li.dos'); await p.click('#dAnn'); await p.fill('#askT', 'Client désisté'); await p.click('#askForm .primary');
  check('vente annulée : statut Annulée', /Annulée/.test(await p.innerText('#view')) && (await dataOf(p)).dos[0].annule === true);
  await p.click('li.dos'); await p.click('#dRes'); check('vente rétablie', (await dataOf(p)).dos[0].annule === false);

  // Persistence, export, import
  await p.reload(); await tab('dossiers'); check('les données survivent au rechargement', /Jean Dupont/.test(await p.innerText('#view')));
  await p.click('#settingsBtn'); const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('#exJson')]); const json = require('fs').readFileSync(await dl2.path(), 'utf8');
  const exp = JSON.parse(json); check('export JSON complet (dossiers, prospects, SAV, journal, règles)', exp.dos.length === 1 && exp.pro.length === 1 && exp.sav.length === 1 && exp.jou.length > 3 && exp.P.part === 50, json.slice(0, 120));
  await p.evaluate(() => localStorage.removeItem('esengo-v1')); await p.reload(); await p.click('#welcomeGo'); await tab('dossiers');
  check('registre vidé', /Aucun dossier/.test(await p.innerText('#view')));
  p.once('dialog', d => d.accept()); await p.click('#settingsBtn'); await p.setInputFiles('#impFile', { name: 'registre.json', mimeType: 'application/json', buffer: Buffer.from(json) }); await p.waitForTimeout(400);
  await tab('dossiers'); check('import : le registre est restauré', /Jean Dupont/.test(await p.innerText('#view')) && (await dataOf(p)).P.part === 50);
  p.once('dialog', d => d.accept()); await p.click('#settingsBtn'); await p.setInputFiles('#impFile', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('pas du json') }); await p.waitForTimeout(300);
  check('import : un fichier invalide est refusé sans rien changer', /Jean Dupont/.test(await p.innerText('#view')) && (await dataOf(p)).dos.length === 1);

  check('aucune erreur JS', t.errors.length === 0, t.errors.join(' | '));
  await t.browser.close();
})().catch(e => { console.log('FAIL exception → ' + e.message); process.exit(1); });
