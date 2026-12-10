// Shared helpers for the Berton tests: PASS/FAIL output and a Chromium page with a fake microphone.
const { chromium } = require('playwright');
const check = (name, ok, detail) => console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || !detail ? '' : ' → ' + detail));
// Fresh context per call (empty storage). `v` = version id, or null for the chooser. Service worker blocked.
async function launch(v, opts = {}) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = opts.ctx || await browser.newContext({ viewport: { width: 420, height: 800 }, serviceWorkers: 'block', permissions: ['microphone'] });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto(process.env.BASE_URL + '/index.html' + (v ? '?v=' + v : '?choose'));
  return { browser, ctx, page, errors };
}
// First launch: type the name and enter the discussions list.
async function signIn(p, name = 'Marc') { await p.fill('#nameIn', name); await p.click('#nameGo'); await p.waitForSelector('#vRooms:not([hidden])'); }
const send = async (p, text) => { await p.fill('#txt', text); await p.click('#send'); };
// 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
module.exports = { check, launch, signIn, send, PNG };
