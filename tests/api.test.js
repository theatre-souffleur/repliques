import { checkConcurrentWrites } from './concurrency.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handle } from '../server/api.js';
import { fileStore } from '../server/stores.js';

const store = fileStore(mkdtempSync(join(tmpdir(), 'repliques-')));
const code = 'code-de-test';
const call = (method, path, body, headers = {}) => handle(new Request('http://x/api/' + path, { method, body: body && !(body instanceof Uint8Array) ? JSON.stringify(body) : body, headers: { 'x-troupe': code, ...headers } }), { store, code });

test('sans le bon code, rien ne passe', async () => {
  assert.equal((await call('GET', 'plays', undefined, { 'x-troupe': 'faux' })).status, 401);
  assert.equal((await handle(new Request('http://x/api/plays'), { store, code })).status, 401);
  assert.equal((await handle(new Request('http://x/api/plays'), { store, code: '' })).status, 503);
});
test('pièce et enregistrements : cycle complet', async () => {
  const p = await (await call('POST', 'plays', { title: 'Essai', text: 'PIERRE- Oui.' })).json();
  assert.deepEqual(await (await call('GET', 'plays')).json(), [{ id: p.id, title: 'Essai' }]);
  await call('PUT', `plays/${p.id}`, { ...p, options: { merge: { a: 'b' } } });
  assert.deepEqual((await (await call('GET', `plays/${p.id}`)).json()).options.merge, { a: 'b' });
  const at = `plays/${p.id}/audio/voix/abcdef12`;
  assert.equal((await call('PUT', at, new Uint8Array([1, 2, 3]), { 'content-type': 'text/html' })).status, 415);
  assert.equal((await call('PUT', at, new Uint8Array([1, 2, 3]), { 'content-type': 'audio/webm;codecs=opus' })).status, 200);
  const a = await call('GET', at);
  assert.equal(a.headers.get('content-type'), 'audio/webm;codecs=opus');
  assert.deepEqual([...new Uint8Array(await a.arrayBuffer())], [1, 2, 3]);
  assert.equal((await (await call('GET', `plays/${p.id}/audio`)).json())[0].key, 'voix/abcdef12');
  assert.equal((await call('GET', `plays/${p.id}/audio/voix/..%2F..`)).status, 404);
  await call('DELETE', `plays/${p.id}`);
  assert.deepEqual(await store.list('audio/'), []);
  assert.equal((await call('GET', `plays/${p.id}`)).status, 404);
});
test('texte vide refusé', async () => assert.equal((await call('POST', 'plays', { title: 'x', text: ' ' })).status, 400));
test('corriger une ligne, sans écraser les autres corrections, puis revenir à l’original', async () => {
  const { parsePlay } = await import('../public/js/parser.js');
  const text = 'PIERRE- Oui.\nLUCIE- Non, merci.\nPIERRE- Bon.';
  const p = await (await call('POST', 'plays', { title: 'Corrections', text })).json();
  assert.equal((await call('PATCH', `plays/${p.id}/texte`, { n: 0, from: 'Oui.', to: 'Vrai.' })).status, 200);
  await call('PATCH', `plays/${p.id}/texte`, { n: 1, from: 'Non, merci.', to: '  Non   merci. ' });
  await call('PUT', `plays/${p.id}`, { ...p, options: { voices: { pierre: { v: 'M2' } } } }); // un autre appareil, version ancienne
  let got = await (await call('GET', `plays/${p.id}`)).json();
  assert.equal(got.text, text);
  assert.deepEqual(parsePlay(got.text, got.options).items.map(i => i.text), ['Vrai.', 'Non merci.', 'Bon.']);
  assert.equal(parsePlay(got.text, got.options).items[0].original, 'Oui.');
  assert.equal(got.options.voices.pierre.v, 'M2');
  await call('PATCH', `plays/${p.id}/texte`, { n: 0, from: 'Oui.', to: null });
  got = await (await call('GET', `plays/${p.id}`)).json();
  assert.deepEqual(parsePlay(got.text, got.options).items.map(i => i.text), ['Oui.', 'Non merci.', 'Bon.']);
  assert.equal((await call('PATCH', `plays/${p.id}/texte`, { n: 'x', from: 'Oui.' })).status, 400);
  assert.deepEqual(parsePlay('PIERRE- Autre.', { edits: { 0: { from: 'Oui.', to: 'Vrai.' } } }).items[0].text, 'Autre.'); // texte changé : correction ignorée
  await call('DELETE', `plays/${p.id}`);
});
/**
 * Vérification de la persistance des noms personnalisés.
 */

test('Les noms affichés sont conservés à la création et après modification', async () => {

  // Configuration initiale du personnage
  const options = {
    names: {
      luce: 'Lucie'
    },
    voices: {
      luce: {
        v: 'F1'
      }
    }
  };

  // Création de la pièce
  const response = await call('POST', 'plays', {
    title: 'Test personnages',
    text: 'LUCE.- Oui.',
    options
  });

  const play = await response.json();

  // Vérification du nom initial
  assert.equal(play.options.names.luce, 'Lucie');

  // Modification du nom
  play.options.names.luce = 'Lucette';

  await call(
    'PUT',
    'plays/' + play.id,
    play
  );

  // Récupération de la pièce enregistrée
  const saved = await (
    await call('GET', 'plays/' + play.id)
  ).json();

  // Vérification de la persistance du nouveau nom
  assert.equal(
    saved.options.names.luce,
    'Lucette'
  );

  // Vérification de la conservation de la voix
  assert.equal(
    saved.options.voices.luce.v,
    'F1'
  );

  // Vérification de l'intégrité du texte original
  assert.equal(
    saved.text,
    'LUCE.- Oui.'
  );
});

test('un PUT sans distribution conserve les comédiens et leurs rôles', async () => {
  const actor = { id: crypto.randomUUID(), name: 'Lou', color: 0 };
  const options = { actors: [actor], assignments: { luce: actor.id } };
  const body = { title: 'Essai', text: 'LUCE.- Oui.' };
  const created = await call('POST', 'plays', { ...body, options });
  assert.equal(created.status, 201);
  const path = `plays/${(await created.json()).id}`;

  assert.equal((await call('PUT', path, body)).status, 200);
  const saved = await (await call('GET', path)).json();
  assert.deepEqual(saved.options.actors, options.actors);
  assert.deepEqual(saved.options.assignments, options.assignments);

  const invalid = { ...options, actors: [] };
  assert.equal((await call('PUT', path, { ...body, options: invalid })).status, 400);
  const duplicate = { ...options, actors: [actor, actor] };
  assert.equal((await call('PUT', path, { ...body, options: duplicate })).status, 400);
});

test('distribution conservée après modification du titre', async () => {
  const id = '11111111-1111-4111-8111-111111111111';

  const actors = [
    { id, name: 'Camille', color: 2 }
  ];

  const assignments = {
    'homme-1': id,
    pierre: id
  };

  const text = 'HOMME 1.- Bonjour.\nPIERRE.- Salut.';

  const created = await call('POST', 'plays', {
    title: 'Essai',
    text,
    options: { actors, assignments }
  });

  assert.ok(created.ok);

  const path = 'plays/' + (await created.json()).id;

  const updated = await call('PUT', path, {
    title: 'Essai modifié',
    text,
    options: {}
  });

  assert.ok(updated.ok);

  const saved = await (await call('GET', path)).json();

  assert.equal(saved.title, 'Essai modifié');
  assert.deepEqual(saved.options.actors, actors);
  assert.deepEqual(saved.options.assignments, assignments);
});

test('refus d’un rôle attribué à un comédien inconnu', async () => {
  const response = await call('POST', 'plays', {
    title: 'Essai',
    text: 'PIERRE.- Salut.',
    options: {
      actors: [],
      assignments: {
        pierre: '22222222-2222-4222-8222-222222222222'
      }
    }
  });

  assert.equal(response.status, 400);
});

test('les interprètes supplémentaires sont validés, conservés si omis et effaçables', async () => {
  const actors = ['Jo', 'Lou'].map((name, color) => ({ id: crypto.randomUUID(), name, color }));
  const [a, b] = actors.map(actor => actor.id);
  const body = { title: 'Essai', text: 'LUCE.- Oui.' };
  const alternates = { luce: [b] };
  const options = { actors, assignments: { luce: a }, alternates };
  const created = await call('POST', 'plays', { ...body, options });
  assert.equal(created.status, 201);
  const path = `plays/${(await created.json()).id}`;
  const update = options => call('PUT', path, { ...body, options });
  const read = async () => (await (await call('GET', path)).json()).options.alternates;

  assert.equal((await update({})).status, 200);
  assert.deepEqual(await read(), alternates);
  for (const invalid of [
    null, [], 'Lou', { autre: [b] }, { luce: b }, { luce: [a] },
    { luce: [b, b] }, { luce: [crypto.randomUUID()] }
  ]) {
    assert.equal((await update({ alternates: invalid })).status, 400);
  }
  assert.deepEqual(await read(), alternates);
  assert.equal((await update({ alternates: { luce: [] } })).status, 200);
  assert.deepEqual(await read(), {});
});

// ============================================================
// Persistance des distributions multi-comédiens
// ============================================================

test('Distribution multiple conservée, validée puis effacée', async () => {

  const actors = ['Jo', 'Lou', 'Sam'].map((name, color) => ({
    id: crypto.randomUUID(),
    name,
    color
  }));

  const [a, b, c] = actors.map(x => x.id);

  const text = 'LUCE.- Bonjour.';

  const options = {
    actors,
    assignments: { luce: a },
    alternates: { luce: [b, c] }
  };

  // Création de la pièce
  const created = await call('POST', 'plays', {
    title: 'Essai',
    text,
    options
  });

  assert.ok(created.ok);

  const path = 'plays/' + (await created.json()).id;

  const read = async () =>
    (await (await call('GET', path)).json()).options;

  const save = opts => call('PUT', path, {
    title: 'Nouveau titre',
    text,
    options: opts
  });

  // Persistance initiale
  assert.deepEqual(
    (await read()).alternates,
    options.alternates
  );

  // Modification sans toucher à la distribution
  assert.ok((await save({})).ok);

  const saved = await read();

  assert.deepEqual(saved.alternates, options.alternates);
  assert.deepEqual(saved.assignments, options.assignments);

  // Vérification des distributions invalides
  for (const alternates of [
    { luce: [a] },
    { luce: [b, b] },
    { luce: [crypto.randomUUID()] },
    { pierre: [b] },
    { luce: b },
    null
  ]) {
    assert.equal(
      (await save({ alternates })).status,
      400
    );

    // Une erreur ne doit pas écraser les données
    assert.deepEqual(await read(), saved);
  }

  // Suppression volontaire des interprètes supplémentaires
  assert.ok((await save({ alternates: {} })).ok);

  const final = await read();

  assert.deepEqual(final.alternates, {});
  assert.deepEqual(final.assignments, options.assignments);
});

test('écritures simultanées, conflits et suppression sur disque', () => checkConcurrentWrites(store));

test('options invalides et corrections trop volumineuses refusées sans modifier la pièce', async () => {
  const p = await (await call('POST', 'plays', { title: 'Essai', text: 'LUCE.- Oui.' })).json();
  const path = 'plays/' + p.id;
  for (const options of [{ ignore: {} }, { merge: [] }, { voices: { luce: { v: 42 } } }, { assignments: null }]) {
    assert.equal((await call('PUT', path, { ...p, options })).status, 400);
  }
  assert.equal((await call('PATCH', path + '/texte', { n: 0, from: 'Oui.', to: 'x'.repeat(100001) })).status, 413);
  assert.deepEqual(await (await call('GET', path)).json(), p);
});

test('une ancienne pièce sans index reste visible et modifiable', async () => {
  const id = crypto.randomUUID();
  const old = { id, title: 'Ancienne', text: 'LUCE.- Oui.', options: {} };
  await store.set('pieces/' + id, new TextEncoder().encode(JSON.stringify(old)));
  const list = await (await call('GET', 'plays')).json();
  assert.ok(list.some(p => p.id === id && p.title === old.title));
  const result = await call('PATCH', 'plays/' + id, { before: {}, changes: { names: { luce: 'Lucie' } } });
  assert.equal(result.status, 200);
  assert.equal((await result.json()).options.names.luce, 'Lucie');
});
