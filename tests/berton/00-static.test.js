// Static checks: installation files are complete, each version is fully declared, nothing collides with the other apps of the origin.
const fs = require('fs'), path = require('path'), vm = require('vm'), { check } = require('./helper');
const R = path.resolve(__dirname, '..', '..', 'berton'), rd = f => fs.readFileSync(path.join(R, f), 'utf8'), has = f => fs.existsSync(path.join(R, f));
const html = rd('index.html'), app = rd('app.js'), sw = rd('sw.js');
const ctx = { window: {} }; vm.runInNewContext(rd('brands.js'), ctx); const B = ctx.window.BRANDS;
const NAMES = { kisaala: 'Kisaala Meet', bosenga: 'Bosenga Family Meet', construction: 'Kisaala Construction' };
check('trois versions déclarées avec les bons noms', Object.keys(NAMES).every(id => B[id] && B[id].name === NAMES[id]) && Object.keys(B).length === 3);
for (const [id, b] of Object.entries(B)) {
  const man = JSON.parse(rd(b.manifest));
  check(id + ' : fichiers de la version présents (logo, icône, manifeste, 3 PNG)', [b.logo, b.icon, b.manifest, `icon-${id}-192.png`, `icon-${id}-512.png`].every(has));
  check(id + ' : manifeste (nom, démarrage sur sa version, icônes existantes)', man.name === b.name && man.start_url === './?v=' + id && man.id === './?v=' + id && man.scope === './' && man.icons.length === 2 && man.icons.every(i => has(i.src)));
  check(id + ' : couleurs valides et thème du manifeste = couleur principale', ['main', 'accent', 'soft'].every(k => /^#[0-9a-f]{6}$/i.test(b[k])) && man.theme_color.toLowerCase() === b.main.toLowerCase());
  check(id + ' : modules connus de l’application', Array.isArray(b.modules) && b.modules.length > 0 && b.modules.every(m => new RegExp('\\b' + m + ': \\{ title').test(app)));
}
const files = [...sw.matchAll(/'([^']+\.(?:html|js|webmanifest|png|svg))'/g)].map(m => m[1]);
check('sw.js : tous les fichiers listés existent', files.length > 10 && files.every(has), files.filter(f => !has(f)).join(', '));
check('sw.js : couvre tous les fichiers de l’application', fs.readdirSync(R).filter(f => /\.(js|webmanifest|png|svg|html)$/.test(f) && f !== 'sw.js').every(f => files.includes(f)), fs.readdirSync(R).filter(f => f !== 'sw.js' && !files.includes(f) && /\.(js|webmanifest|png|svg|html)$/.test(f)).join(', '));
check('sw.js : cache « berton-… » et nettoyage limité à ses propres caches', /CACHE = 'berton-v\d+'/.test(sw) && sw.includes("k.startsWith('berton-')"));
check('stockage : clés propres (berton-…) et une mémoire par version', app.includes("'berton-' + B.id + '-v1'") && app.includes("'berton-brand'") && !/esengo|nzimbu|budget-/.test(app));
check('hors ligne : aucune ressource externe (http) chargée', !/(?:src|href)\s*=\s*["']https?:/i.test(html) && !/@import|url\(\s*["']?https?:/.test(html) && !/fetch\(\s*['"]https?:/.test(app));
check('sécurité : aucun innerHTML dans l’application (texte toujours affiché comme texte)', !/innerHTML|insertAdjacentHTML|document\.write/.test(app));
const wf = '.github/workflows/', root = path.join(R, '..');
check('workflows : tests et publication de /berton/', fs.existsSync(path.join(root, wf, 'tests-berton.yml')) && /cp -r berton _site\/berton/.test(fs.readFileSync(path.join(root, wf, 'pages.yml'), 'utf8')));
