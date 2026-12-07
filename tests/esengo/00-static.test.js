// Static checks: installation files are complete, the service worker and storage keys cannot collide with the other apps of the same origin.
const fs = require('fs'), path = require('path'), { check } = require('./helper');
const R = path.resolve(__dirname, '..', '..', 'esengo'), rd = f => fs.readFileSync(path.join(R, f), 'utf8');
const html = rd('index.html'), sw = rd('sw.js'), fx = rd('fx.js'), man = JSON.parse(rd('manifest.webmanifest'));
const files = [...sw.matchAll(/'([^']+\.(?:html|js|webmanifest|png))'/g)].map(m => m[1]).concat(Array.from({ length: 4 }, (_, i) => `photos/billet-${i + 1}.webp`));
check('sw.js : tous les fichiers listés existent', files.length >= 7 && files.every(f => fs.existsSync(path.join(R, f))), files.filter(f => !fs.existsSync(path.join(R, f))).join(', '));
check('sw.js : cache « esengo-… » et nettoyage limité à ses propres caches', /CACHE = 'esengo-v\d+'/.test(sw) && sw.includes("k.startsWith('esengo-')"));
check('manifeste : nom, démarrage relatif, icônes existantes', man.short_name === 'ESENGO' && man.start_url === './' && man.icons.every(i => fs.existsSync(path.join(R, i.src))));
check('index.html : manifeste, icône et fx.js référencés', ['manifest.webmanifest', 'icon.svg', 'icon-180.png', 'fx.js'].every(f => html.includes(f)));
check('stockage : clés propres (esengo-…) dans index.html et fx.js', !/budget-/.test(html) && !/budget-/.test(fx) && html.includes("'esengo-v1'") && fx.includes("'esengo-fx-v1'"));
check('hors ligne : aucune ressource externe (http) chargée', !/(?:src|href)\s*=\s*["']https?:/i.test(html) && !/@import|url\(\s*["']?https?:/.test(html));
check('règles du contrat : valeurs par défaut de l’Annexe 2', /part: 60, minimum: 25, deplacement: 15, urgence: 10, commission: 5, penPaie: 1, penInstall: 10, penInstallMax: 50, delaiH: 48, paieH: 48, garantieMois: 3, seuil: 85/.test(html));
check('workflows : tests et publication de /esengo/', fs.existsSync(path.join(R, '..', '.github', 'workflows', 'tests-esengo.yml')) && /cp -r esengo _site\/esengo/.test(fs.readFileSync(path.join(R, '..', '.github', 'workflows', 'pages.yml'), 'utf8')));
