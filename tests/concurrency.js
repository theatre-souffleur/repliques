import assert from 'node:assert/strict';
import { handle } from '../server/api.js';

// Forcer les deux requêtes à lire la même version avant de les laisser écrire.
export async function checkConcurrentWrites(store) {
  const code = 'test-concurrence';
  const call = (method, path, body, backend = store) => handle(new Request('http://local/api/' + path, {
    method, headers: { 'x-troupe': code }, body: JSON.stringify(body)
  }), { store: backend, code });
  const actor = { id: crypto.randomUUID(), name: 'Jo', color: 0 };
  const creation = {
    creationId: crypto.randomUUID(), title: 'Création', text: 'LUCE.- Oui.\nLUCE.- Non.', options: { actors: [actor] }
  };
  const initial = await (await call('POST', 'plays', creation)).json();
  assert.equal(initial.id, creation.creationId);
  assert.deepEqual(await (await call('POST', 'plays', creation)).json(), initial);
  assert.equal((await call('POST', 'plays', { ...creation, title: 'Autre pièce' })).status, 409);
  const path = 'plays/' + initial.id;
  const read = async () => (await call('GET', path)).json();
  const line = (n, to) => ({ n, from: n ? 'Non.' : 'Oui.', to });
  const together = async (...requests) => {
    let count = 0, release;
    const ready = new Promise(resolve => { release = resolve; });
    const synchronized = {
      ...store,
      async get(key) {
        const snapshot = await store.get(key);
        if (++count === requests.length) release();
        await ready;
        return snapshot;
      }
    };
    const results = await Promise.all(requests.map(([suffix, body]) =>
      call('PATCH', path + suffix, body, synchronized)));
    return results.map(r => r.status).sort();
  };

  assert.deepEqual(await together(['/texte', line(0, 'Un')], ['/texte', line(1, 'Deux')]), [200, 200]);
  const edits = (await read()).options.edits;
  assert.equal(edits[0].to, 'Un');
  assert.equal(edits[1].to, 'Deux');
  assert.deepEqual(await together(['/texte', line(0, 'A')], ['/texte', line(0, 'B')]), [200, 409]);
  assert.equal((await call('PATCH', path + '/texte', { ...line(0, 'C'), expected: 'Un' })).status, 409);

  const assignments = { luce: actor.id };
  const voices = { luce: { v: 'F2' } };
  const distribution = { before: { assignments: {} }, changes: { assignments } };
  const voice = { before: { voices: {} }, changes: { voices } };
  assert.deepEqual(await together(['', distribution], ['', voice], ['/texte', line(1, 'Trois')]), [200, 200, 200]);
  const saved = await read();
  assert.deepEqual(saved.options.assignments, assignments);
  assert.deepEqual(saved.options.voices, voices);
  assert.equal(saved.options.edits[1].to, 'Trois');
  assert.equal((await call('PUT', path, initial)).status, 409);
  assert.equal((await call('PATCH', path, { before: { voices: {} }, changes: { voices: {} } })).status, 409);
  assert.deepEqual(await read(), saved);
  assert.equal((await call('PUT', path, { ...saved, title: 'Nouveau titre' })).status, 200);
  assert.ok((await (await call('GET', 'plays')).json()).some(p => p.id === initial.id && p.title === 'Nouveau titre'));

  const late = { ...store, async replace(...args) {
    await call('DELETE', path);
    return store.replace(...args);
  } };
  assert.equal((await call('PATCH', path + '/texte', line(0, 'Tard'), late)).status, 404);
  assert.equal((await call('GET', path)).status, 404);
}
