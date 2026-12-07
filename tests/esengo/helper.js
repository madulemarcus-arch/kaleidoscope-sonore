// Shared helpers for the ESENGO tests: PASS/FAIL output, a Chromium page with a frozen clock, quick dossier entry.
const { chromium } = require('playwright');
const NOW = '2026-12-07T10:00:00';
const check = (name, ok, detail) => console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || !detail ? '' : ' → ' + detail));
// Fresh browser context: animations off (instant counters), service worker blocked, clock set to NOW (it keeps running).
async function launch(opts = {}) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('esengo-fx-v1')) localStorage.setItem('esengo-fx-v1', 'off'); } catch (e) {} });
  // The app is configured for the real shared server: local tests always get an empty config (local registry mode)
  if (!opts.config) await ctx.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'window.ESENGO_CONFIG = {};' }));
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/vibrate/.test(m.text())) errors.push(m.text()); });
  await page.clock.install({ time: new Date(opts.now || NOW) });
  await page.goto(process.env.BASE_URL + '/index.html');
  if (!opts.keepWelcome) await page.click('#welcomeGo');
  return { browser, ctx, page, errors };
}
// Opens the "+" sheet and fills the given fields (ids without the f_ prefix); submit unless opts.noSave.
async function addDossier(p, f, opts = {}) {
  await p.click('#fab');
  for (const [k, v] of Object.entries(f)) {
    const el = p.locator('#f_' + k), tag = await el.evaluate(e => e.tagName + ':' + e.type);
    if (tag === 'INPUT:checkbox') { if (v) await el.check(); } else if (tag.startsWith('SELECT')) await el.selectOption(v); else await el.fill(String(v));
  }
  if (opts.noSave) return;
  await p.click('#dsv'); await p.waitForSelector('#sheet', { state: 'hidden' });
}
const calcText = p => p.innerText('#calcBox').then(t => t.replace(/ | /g, ' '));
const dataOf = p => p.evaluate(() => JSON.parse(localStorage.getItem('esengo-v1')));
module.exports = { check, launch, addDossier, calcText, dataOf };
