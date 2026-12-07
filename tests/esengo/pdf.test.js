// PDF of the monthly statement: valid structure (xref offsets, page count), French text with accents, amounts, signatures, pagination.
const fs = require('fs'), { execFileSync } = require('child_process'), { check, launch, addDossier } = require('./helper');
const grab = async (p, ym) => {
  await p.click('[data-tab=releves]'); await p.selectOption('#rm', ym);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-pdf]')]);
  return { name: dl.suggestedFilename(), buf: fs.readFileSync(await dl.path()) };
};
// Checks the cross-reference table: every offset points at "N 0 obj", startxref points at "xref", the page count matches
const structure = buf => {
  const s = buf.toString('latin1'), sx = +s.match(/startxref\n(\d+)\n%%EOF/)[1], size = +s.match(/\/Size (\d+)/)[1];
  const offs = [...s.slice(sx).matchAll(/^(\d{10}) 00000 n $/gm)].map(m => +m[1]);
  return { okXref: s.startsWith('xref', sx) && offs.length === size - 1 && offs.every((o, i) => s.startsWith(`${i + 1} 0 obj`, o)), pages: +s.match(/\/Count (\d+)/)[1], pageObjs: (s.match(/\/Type \/Page /g) || []).length, text: s };
};
(async () => {
  const t = await launch(), p = t.page;
  await addDossier(p, { client: 'Éloïse Mbuyi–Çelik', dateVente: '2026-11-02', prixKit: 500, fraisInstall: 100, commandeLe: '2026-11-02T09:00', rdvLe: '2026-11-03T09:00', installeLe: '2026-11-03T10:00', encaisseLe: '2026-11-03T12:00', montantPaye: 63, payeLe: '2026-11-05T11:00' });
  await p.click('[data-tab=releves]'); await p.selectOption('#rm', '2026-11'); await p.click('[data-val=esengo]');
  const a = await grab(p, '2026-11'), S = structure(a.buf);
  check('nom du fichier : releve-2026-11.pdf', a.name === 'releve-2026-11.pdf', a.name);
  check('fichier PDF : en-tête %PDF-1.4 et fin %%EOF', a.buf.slice(0, 8).toString() === '%PDF-1.4' && a.buf.slice(-6).toString() === '%%EOF\n');
  check('table des références (xref) cohérente avec les objets', S.okXref);
  check('une seule page, polices Helvetica WinAnsi', S.pages === 1 && S.pageObjs === 1 && /\/BaseFont \/Helvetica\b/.test(S.text) && /WinAnsiEncoding/.test(S.text));
  check('contenu : titre, mois, parties, validation ESENGO TECH', ['(Relev\xe9 mensuel \xb7 Novembre 2026)', '(ESENGO TECH)', '(CISPOLSTORE)', 'En attente de validation', 'Valid\xe9 le'].every(x => S.text.includes(x)), S.text.slice(0, 200));
  check('contenu : client avec accents et montants (63,00 $ dus et payés, reste 0,00 $)', S.text.includes('(\xc9lo\xefse Mbuyi') && /\(63,00 \$\)/.test(S.text) && /\(0,00 \$\)/.test(S.text));
  check('signatures et pied de page', S.text.includes('(Signatures)') && S.text.includes('(Page 1 / 1)') && S.text.includes('(Nom et signature)'));
  let txt = '';
  try { txt = execFileSync('pdftotext', ['-layout', '-', '-'], { input: a.buf }).toString(); } catch (e) { txt = null; }
  if (txt !== null) check('lecteur indépendant (pdftotext) : texte lisible', /Relevé mensuel/.test(txt) && /Éloïse/.test(txt) && /63,00 \$/.test(txt) && /Signatures/.test(txt), txt.slice(0, 300));

  const e = await grab(p, '2026-12'); check('mois vide : PDF valide avec « Aucun dossier ce mois-là. »', structure(e.buf).okXref && e.buf.toString('latin1').includes('Aucun dossier ce mois-l'));
  await p.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('esengo-v1'));
    for (let i = 0; i < 70; i++) d.dos.push({ id: 'x' + i, client: 'Client numéro ' + i + ' avec un nom de société vraiment très très long (SARL)', dateVente: '2026-11-10', fraisInstall: 100, commandeLe: '2026-11-10T09:00', installeLe: '2026-11-11T10:00', encaisseLe: '2026-11-11T12:00' });
    localStorage.setItem('esengo-v1', JSON.stringify(d));
  });
  await p.reload(); const b = await grab(p, '2026-11'), B = structure(b.buf);
  check('71 dossiers : plusieurs pages, xref cohérente, numérotation « Page 2 / n »', B.okXref && B.pages >= 3 && B.pages === B.pageObjs && B.text.includes('(Page 2 / ' + B.pages + ')'), 'pages=' + B.pages);
  check('noms trop longs raccourcis (…) et signatures sur la dernière page', B.text.includes('\x85)') && B.text.lastIndexOf('(Signatures)') > B.text.lastIndexOf('(Client num\xe9ro 69'));
  check('l’export PDF est inscrit comme sauvegarde (alerte d’export levée)', await p.evaluate(() => !!localStorage.getItem('esengo-export-v1')));
  check('aucune erreur JS', t.errors.length === 0, t.errors.join(' | '));
  await t.browser.close();
})().catch(e => { console.log('FAIL exception → ' + e.message); process.exit(1); });
