// Contract arithmetic (Annexe 2 and 4), read from the "Calcul selon le contrat" box with the clock frozen at 2026-12-07 10:00.
const { check, launch, addDossier, calcText } = require('./helper');
(async () => {
  const t = await launch(), p = t.page;
  const base = { client: 'Test', dateVente: '2026-11-02', commandeLe: '2026-11-02T09:00', rdvLe: '2026-11-03T09:00' };
  let x;

  await addDossier(p, { ...base, fraisInstall: 100, installeLe: '2026-11-03T10:00' }, { noSave: true }); x = await calcText(p);
  check('part de 60 % des frais d’installation', /Part CISPOLSTORE \(60 %\)\s+60,00 \$/.test(x), x);
  check('dans le délai : aucune pénalité de retard d’installation', !/Pénalité de retard d’installation/.test(x) && !/Retard\s/.test(x), x);

  await p.fill('#f_fraisInstall', '20'); x = await calcText(p);
  check('minimum garanti de 25 $ appliqué', /minimum garanti appliqué\)\s+25,00 \$/.test(x), x);
  await p.selectOption('#f_type', 'config'); x = await calcText(p);
  check('configuration réseau seule : pas de minimum (12 $)', /Part CISPOLSTORE \(60 %\)\s+12,00 \$/.test(x), x);
  await p.selectOption('#f_type', 'standard'); await p.fill('#f_fraisInstall', '100'); await p.check('#f_urgence'); x = await calcText(p);
  check('urgence 24 h : 60 % du supplément de 10 $ en plus (66 $)', /Part CISPOLSTORE \(60 %\)\s+66,00 \$/.test(x), x);
  await p.uncheck('#f_urgence');

  await p.fill('#f_installeLe', '2026-11-04T10:00'); x = await calcText(p);
  check('délai de 48 h ouvrables : échéance le 4 nov. 09:00, 1 jour de retard', /Délai d’installation[^\n]*\s+04 nov\.,? 09:00/.test(x) && /Retard\s+1 jour/.test(x), x);
  check('pénalité de retard : 10 % par jour de la part (−6,00 $)', /Pénalité de retard d’installation\s+−6,00 \$/.test(x), x);
  await p.check('#f_nonImputable'); x = await calcText(p);
  check('retard non imputable à CISPOLSTORE : pas de pénalité', !/Pénalité de retard d’installation/.test(x), x);
  await p.uncheck('#f_nonImputable');
  await p.fill('#f_installeLe', '2026-11-30T10:00'); x = await calcText(p);
  check('pénalité de retard plafonnée à 50 % de la part (−30,00 $)', /Pénalité de retard d’installation\s+−30,00 \$/.test(x), x);

  await p.fill('#f_commandeLe', '2026-11-06T09:00'); await p.fill('#f_installeLe', ''); x = await calcText(p);
  check('le dimanche ne compte pas : commande vendredi 9 h → échéance lundi 9 nov. 09:00', /Délai d’installation[^\n]*\s+09 nov\.,? 09:00/.test(x), x);
  await p.fill('#f_commandeLe', '2026-11-02T09:00');
  await p.locator('#addS').click(); await p.fill('[data-sd="0"]', '2026-11-03T09:00'); await p.fill('[data-sa="0"]', '2026-11-04T09:00'); x = await calcText(p);
  check('suspension du délai (art. 11.3) : 24 h de plus → 5 nov. 09:00', /Délai d’installation[^\n]*\s+05 nov\.,? 09:00/.test(x), x);
  await p.click('[data-rs="0"]');

  await p.fill('#f_installeLe', '2026-11-03T10:00'); await p.fill('#f_encaisseLe', '2026-11-03T12:00'); x = await calcText(p);
  check('paiement dû 48 h après l’encaissement (5 nov. 12:00)', /Échéance de paiement\s+05 nov\.,? 12:00/.test(x), x);
  check('pénalité de paiement : 5 semaines × 1 % = 3,00 $, total dû 63,00 $', /\(5 sem\.\)\s+3,00 \$/.test(x) && /Total dû à CISPOLSTORE\s+63,00 \$/.test(x), x);
  check('garantie main-d’œuvre : 3 mois (3 févr. 2027)', /Garantie main-d’œuvre jusqu’au\s+03 févr\.? 2027/.test(x), x);
  await p.fill('#f_montantPaye', '63'); await p.fill('#f_payeLe', '2026-11-05T11:00'); x = await calcText(p);
  check('payé à temps : pas de pénalité de paiement, reste 0', !/Pénalité de retard de paiement/.test(x) && /Reste à payer\s+0,00 \$/.test(x), x);

  await p.fill('#f_montantPaye', ''); await p.fill('#f_payeLe', ''); await p.fill('#f_materielPose', '10'); await p.fill('#f_deplacements', '2'); x = await calcText(p);
  check('remboursements : matériel de pose + 2 déplacements à 15 $ (40 $)', /Remboursements[^\n]*\s+40,00 \$/.test(x), x);
  await p.fill('#f_materielPose', ''); await p.fill('#f_deplacements', '');
  await p.selectOption('#f_refus', 'site'); await p.fill('#f_refusLe', '2026-11-03T10:00'); await p.fill('#f_installeLe', ''); x = await calcText(p);
  check('refus motivé : déplacement de 15 $ dû, pas de part d’installation', /Remboursements[^\n]*\s+15,00 \$/.test(x) && /Part CISPOLSTORE \(60 %\)\s+0,00 \$/.test(x), x);
  check('aucune erreur JS', t.errors.length === 0, t.errors.join(' | '));
  await t.browser.close();
})().catch(e => { console.log('FAIL exception → ' + e.message); process.exit(1); });
