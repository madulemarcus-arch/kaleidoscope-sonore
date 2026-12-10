// Conference screen against a fake Supabase: sign in, space, conference, raise hand, floor queue, moderator actions.
const { check, launch, signIn } = require('./helper');
const FAKE = `(() => {
  const db = { members: [{ space_id: 's1', user_id: 'u1', role: 'admin', approved: true, name: 'Marc' }, { space_id: 's1', user_id: 'u2', role: 'member', approved: false, name: 'Paul' }],
    spaces: [{ id: 's1', name: 'Parlement', code: 'ABC123', brand: 'kisaala' }],
    confs: [{ id: 'c1', space_id: 's1', title: 'Séance <b>1</b>', status: 'live', room: 'r1', created_at: '2026-01-01' }], floor: [{ id: 'f1', conference_id: 'c1', user_id: 'u3', name: 'Anna', status: 'queued', requested_at: '2026-01-01T10:00' }] };
  window.__calls = [];
  const tbl = { berton_members: 'members', berton_spaces: 'spaces', berton_conferences: 'confs', berton_floor: 'floor' };
  const q = name => { let rows = db[tbl[name]].slice(); const o = { select: () => o, eq: (k, v) => { rows = rows.filter(r => r[k] === v); return o; }, in: (k, v) => { rows = rows.filter(r => v.includes(r[k])); return o; }, order: () => o,
    single: () => Promise.resolve({ data: rows[0] }), then: (a, b) => Promise.resolve({ data: rows }).then(a, b) }; return o; };
  window.supabase = { createClient: () => ({
    auth: { getSession: async () => ({ data: { session: window.__signed ? { user: { id: 'u1' }, access_token: 't' } : null } }),
      signInWithPassword: async c => { window.__calls.push(['signin', c.email, c.password]); window.__signed = true; return { data: { user: { id: 'u1' } } }; }, signOut: async () => {} },
    from: q, rpc: async (n, a) => { window.__calls.push([n, a]); if (n === 'berton_ask_floor') db.floor.push({ id: 'f2', conference_id: 'c1', user_id: 'u1', name: 'Marc', status: 'queued', requested_at: '2026-01-01T11:00' }); return { data: null }; },
    channel: () => { const c = { on: () => c, subscribe: () => c }; return c; }, removeChannel: () => {} }) };
})();`;
(async () => {
  const t = await launch('kisaala'), p = t.page;
  await p.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  await p.reload(); await p.fill('#nameIn', 'Marc'); await p.click('#nameGo'); await p.waitForSelector('#vRooms:not([hidden])');
  await p.click('#confBtn'); await p.waitForSelector('#vConf:not([hidden])');
  check('connexion demandée au premier passage', await p.isVisible('#confBody input[type=tel]'));
  await p.fill('#confBody input[type=tel]', '+243 81 234 5678'); await p.fill('#confBody input[type=password]', '12'); await p.click('text=Se connecter');
  await p.waitForSelector('#confBody .room', { timeout: 4000 }).catch(async e => { console.log('DBG', await p.innerText('#toast').catch(() => ''), await p.evaluate(() => document.querySelector('#confBody').outerHTML.slice(0, 600))); throw e; });
  check('compte du réseau : numéro en chiffres + mot de passe complété', JSON.stringify(await p.evaluate(() => window.__calls[0])) === '["signin","243812345678@tel.elongo.app","12#elongo"]');
  check('espace du modérateur affiché avec son code', /Modérateur · code ABC123/.test(await p.innerText('#confBody .room')));
  await p.click('#confBody .room'); await p.waitForSelector('text=Nouvelle conférence');
  check('modérateur : demande d’entrée visible, titre affiché comme texte', await p.isVisible('text=Paul') && await p.evaluate(() => [...document.querySelectorAll('.pv, b')].some(b => b.textContent === 'Séance <b>1</b>') && !document.querySelector('#confBody b b')));
  await p.click('#confBody .room'); await p.waitForSelector('.speaker');
  check('salle : en direct, personne ne parle, main levée d’Anna dans la file', /En direct/.test(await p.innerText('#confBody')) && /Personne ne parle/.test(await p.innerText('.speaker')) && await p.isVisible('text=Anna'));
  await p.click('text=Donner la parole');
  check('modérateur donne la parole à Anna', JSON.stringify(await p.evaluate(() => window.__calls.at(-1))) === '["berton_give_floor",{"p_conf":"c1","p_user":"u3"}]');
  await p.click('text=Lever la main'); await p.waitForSelector('text=Baisser la main');
  check('lever la main appelle le serveur puis propose de la baisser', await p.evaluate(() => window.__calls.some(c => c[0] === 'berton_ask_floor')));
  check('aucune erreur de page', t.errors.length === 0, t.errors.join(' | '));
  await t.browser.close();
})().catch(e => { console.log('FAIL exception → ' + e.message); process.exit(1); });
