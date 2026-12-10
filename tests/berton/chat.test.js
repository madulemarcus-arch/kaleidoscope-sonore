// Discussions: first launch, groups, text, attachments, voice message, delete, reload.
const { check, launch, signIn, send, PNG } = require('./helper');
(async () => {
  const t = await launch('kisaala'), p = t.page;
  await p.click('#nameGo');
  check('nom trop court refusé', await p.isVisible('#vName') && /nom/i.test(await p.innerText('#toast')));
  await signIn(p, 'Marc  Kabila');
  check('premier lancement : liste avec le groupe « Général » et le bouton d’installation', (await p.locator('.room b').allInnerTexts()).join() === 'Général' && /Installer/.test(await p.innerText('#installBar')));

  // groups
  await p.click('#newRoom'); await p.fill('#sheet input', 'général'); await p.click('#sheet .btn');
  check('groupe au nom déjà pris refusé (casse ignorée)', /déjà/.test(await p.innerText('#toast')));
  await p.fill('#sheet input', 'Prière du soir'); await p.click('#sheet .btn'); await p.waitForSelector('#vRoom:not([hidden])');
  check('nouveau groupe créé et ouvert', await p.innerText('#roomTitle') === 'Prière du soir');

  // text, shown as text (never as HTML)
  check('micro visible tant que le champ est vide, envoi caché', await p.isVisible('#mic') && !(await p.isVisible('#send')));
  await send(p, '<img src=x onerror="window.pwned=1"> Dieu est bon\nligne 2');
  check('texte envoyé, balises affichées telles quelles, retour à la ligne gardé', await p.evaluate(() => !window.pwned && document.querySelector('.txt').textContent === '<img src=x onerror="window.pwned=1"> Dieu est bon\nligne 2' && !document.querySelector('.txt img')));
  check('message vide ignoré', await (async () => { await p.fill('#txt', '   '); return !(await p.isVisible('#send')); })());
  check('séparateur « Aujourd’hui » et heure', await p.innerText('.day') === 'Aujourd’hui' && /^\d\d:\d\d$/.test(await p.innerText('.meta')));

  // attachments
  await p.setInputFiles('#fileIn', [
    { name: 'photo.png', mimeType: 'image/png', buffer: PNG },
    { name: 'chant.mp3', mimeType: 'audio/mpeg', buffer: Buffer.alloc(2048, 1) },
    { name: 'film.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(4096, 2) },
    { name: 'verset.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }]);
  await p.waitForFunction(() => document.querySelectorAll('.row').length === 5);
  const kinds = () => p.evaluate(() => [...document.querySelectorAll('.bubble')].map(b => b.querySelector('.txt') ? 'text' : b.querySelector('img.pic') ? 'image' : b.querySelector('video') ? 'video' : b.querySelector('audio') ? 'audio' : b.querySelector('a.file') ? 'file' : '?').join());
  check('photo, audio, vidéo et fichier affichés chacun à sa façon', await kinds() === 'text,image,audio,video,file');
  await p.waitForFunction(() => document.querySelector('img.pic').src.startsWith('blob:') && document.querySelector('a.file').href.startsWith('blob:'));
  check('le nom du fichier et sa taille sont indiqués', /verset\.pdf \(1 Ko\)/.test(await p.innerText('a.file')) && /chant\.mp3/.test(await p.innerText('.cap')));

  // voice message (fake microphone)
  await p.click('#mic'); await p.waitForSelector('#recBar:not([hidden])');
  check('enregistrement : barre rouge, champ de texte caché', !(await p.isVisible('#composer')));
  await p.waitForTimeout(1300); await p.click('#recSend');
  await p.waitForFunction(() => document.querySelectorAll('.row').length === 6);
  const voice = await p.evaluate(() => JSON.parse(localStorage.getItem('berton-kisaala-v1')));
  const vm = Object.values(voice.msgs).flat().slice(-1)[0];
  check('message vocal enregistré (audio, durée, léger)', vm.kind === 'audio' && vm.media.voice && vm.media.dur >= 1 && vm.media.size < 60000 && /Message vocal/.test(await p.innerText('.row:last-child .cap')), JSON.stringify(vm.media));
  await p.click('#mic'); await p.waitForSelector('#recBar:not([hidden])'); await p.click('#recCancel');
  check('enregistrement annulé : rien n’est envoyé', await p.locator('.row').count() === 6 && await p.isVisible('#composer'));
  await p.click('#mic'); await p.waitForSelector('#recBar:not([hidden])'); await p.click('#recSend');
  await p.waitForFunction(() => /trop court/.test(document.getElementById('toast').textContent));
  check('message vocal de moins d’une seconde refusé', await p.locator('.row').count() === 6);

  // reload: text from localStorage, media from IndexedDB
  await p.reload(); await p.waitForSelector('#vRoom:not([hidden])');
  check('après rechargement : on reste dans le groupe ouvert', await p.innerText('#roomTitle') === 'Prière du soir');
  await p.waitForFunction(() => document.querySelector('img.pic') && document.querySelector('img.pic').src.startsWith('blob:') && document.querySelector('audio') && document.querySelector('audio').src.startsWith('blob:'));
  check('après rechargement : messages et fichiers toujours là', await kinds() === 'text,image,audio,video,file,audio');
  const imgOk = await p.evaluate(() => new Promise(ok => { const i = document.querySelector('img.pic'); i.complete ? ok(i.naturalWidth) : (i.onload = () => ok(i.naturalWidth)); }));
  check('la photo relue depuis l’appareil est bien une image', imgOk === 1);

  await p.click('#back');
  check('liste : l’aperçu du groupe est son dernier message', /Message vocal/.test(await p.innerText('[data-room]:first-child .pv')));
  await p.click('[data-room]:first-child');
  // viewer
  await p.click('img.pic'); check('photo en grand puis fermée', await p.isVisible('#viewer')); await p.click('#viewer'); check('visionneuse fermée', !(await p.isVisible('#viewer')));

  // delete a message (tap the bubble, then "Supprimer")
  await p.locator('#msgs > .row').first().locator('.bubble').click({ position: { x: 4, y: 4 } });
  await p.click('#sheet .bad');
  check('message supprimé (un seul), les autres restent', await p.locator('.row').count() === 5);

  // reply, edit, search inside the discussion
  await p.locator('#msgs > .row').first().locator('.bubble').click({ position: { x: 4, y: 4 } });
  await p.click('text=Répondre'); await send(p, 'Merci');
  check('réponse : le message cité est affiché dans la bulle', /Merci/.test(await p.innerText('.row:last-child')) && await p.locator('.row:last-child .quote').count() === 1);
  await p.locator('.row:last-child .bubble').click({ position: { x: 4, y: 4 } }); await p.click('text=Modifier');
  await p.fill('#sheet textarea', 'Merci beaucoup'); await p.click('#sheet .btn');
  check('message modifié et marqué « modifié »', /modifié/.test(await p.innerText('.row:last-child .meta')) && /Merci beaucoup/.test(await p.innerText('.row:last-child .txt')));
  await p.click('#roomMenu'); await p.click('text=Rechercher dans la discussion'); await p.fill('#findIn', 'beaucoup');
  check('recherche dans la discussion : seuls les messages trouvés restent', await p.locator('#msgs .row:visible').count() === 1);
  await p.click('#findX');
  check('recherche fermée : tous les messages reviennent', await p.locator('#msgs .row:visible').count() >= 5);

  // rename, pin, clear from the room menu
  await p.click('#roomMenu'); await p.click('text=Renommer'); await p.fill('#sheet input', 'Veillée'); await p.click('#sheet .btn');
  check('groupe renommé', await p.innerText('#roomTitle') === 'Veillée');
  await p.click('#roomMenu'); await p.click('text=Vider la discussion');
  check('discussion vidée (le groupe reste)', await p.locator('.row').count() === 0 && await p.innerText('#roomTitle') === 'Veillée');
  await p.click('#back'); await p.fill('#roomSearch', 'zzz');
  check('recherche de groupe sans résultat', /Aucun résultat/.test(await p.innerText('#rooms'))); await p.fill('#roomSearch', '');
  await p.click('[data-room="general"] .rmore'); await p.click('text=Épingler');
  check('groupe épinglé en haut de la liste', /📌/.test(await p.innerText('[data-room]:first-child b')));
  await p.click('[data-room]:first-child');  // open the pinned group, then come back to the renamed one below
  await p.click('#back'); await p.click('text=Veillée');

  // delete the group
  await p.click('#roomMenu'); await p.click('#sheet .bad'); await p.waitForSelector('#vRooms:not([hidden])');
  check('groupe supprimé avec ses messages', (await p.locator('.room b').allInnerTexts()).join() === '📌 Général');
  check('plus de message de ce groupe en mémoire', await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('berton-kisaala-v1')).msgs).length === 0));
  await p.click('[data-room=general] .rmore'); await p.click('#sheet .bad');
  check('même le dernier groupe peut être supprimé : la liste explique quoi faire', /Aucun groupe/.test(await p.innerText('#rooms')));
  check('bouton d’installation présent', await p.isVisible('#installBar'));

  // settings
  await p.click('#setBtn'); await p.fill('#sheet input', 'Marc K.'); await p.click('#sheet .btn');
  check('nom modifié dans les réglages et gardé', await p.evaluate(() => JSON.parse(localStorage.getItem('berton-kisaala-v1')).me.name) === 'Marc K.');
  check('aucune erreur dans la console', t.errors.length === 0, t.errors.join(' | '));
  await t.browser.close();
})().catch(e => { console.log('FAIL exception → ' + e.message); process.exit(1); });
