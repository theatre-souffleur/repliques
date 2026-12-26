// Service partagé par Netlify et le serveur local. Le stockage est fourni par l'appelant.
import { createHash, timingSafeEqual, randomUUID } from 'node:crypto';
import { requestVoices } from './voix.js';
import { palette } from '../public/js/actors.js';

const MAX_TEXT = 1_500_000, MAX_LINE = 5000, MAX_EDITS = 5000, MAX_AUDIO = 4_000_000, MAX_PLAYS = 60;
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const fail = (status, message) => json({ erreur: message }, status);
const digest = s => createHash('sha256').update(s).digest();
const encode = o => new TextEncoder().encode(JSON.stringify(o));
const decode = b => JSON.parse(new TextDecoder().decode(b));
const ID = /^[0-9a-f-]{36}$/, KEY = /^[a-z0-9]{6,40}$/, KIND = /^(voix|synthese)$/;

async function readLimited(req, max) {
  if (+req.headers.get('content-length') > max) return null;
  const b = await req.arrayBuffer();
  return b.byteLength > max ? null : b;
}

export async function handle(req, { store, code, enqueue }) {
  if (!code || code.length < 8) return fail(503, 'Le code de troupe n’est pas configuré sur le serveur.');
  if (!timingSafeEqual(digest(req.headers.get('x-troupe') || ''), digest(code))) return fail(401, 'Code de troupe incorrect.');

  const path = new URL(req.url).pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const m = req.method;
  if (path[0] === 'check') return json({ ok: true });
  if (path[0] !== 'plays') return fail(404, 'Adresse inconnue.');

  if (path.length === 1) {
    if (m === 'GET') {
      const list = await Promise.all((await store.list('titres/')).map(async b => {
        const r = await store.get(b.key);
        return r && decode(r.data);
      }));
      return json(list.filter(Boolean).sort((a, b) => a.title.localeCompare(b.title, 'fr')));
    }
    if (m === 'POST') {
      const body = await readPlay(req);
      if (body.error) return body.error;
      if ((await store.list('titres/')).length >= MAX_PLAYS) return fail(409, 'Trop de pièces enregistrées. En supprimer une avant d’en ajouter.');
      return json(await save(store, randomUUID(), body), 201);
    }
    return fail(405, 'Action impossible.');
  }

  const id = path[1];
  if (!ID.test(id)) return fail(404, 'Pièce inconnue.');
  const play = await store.get(`pieces/${id}`);
  if (!play) return fail(404, 'Pièce introuvable.');

  if (path.length === 2) {
    if (m === 'GET') return json(decode(play.data));
    if (m === 'PUT') {
      const previous = decode(play.data).options || {};
      const body = await readPlay(req, previous);
      if (body.error) return body.error;
      body.options.edits = previous.edits || {}; // Les corrections passent par /texte.
      return json(await save(store, id, body));
    }
    if (m === 'DELETE') {
      await store.del(`pieces/${id}`); // d'abord la pièce : les travailleurs s'arrêtent
      for (const p of [`audio/${id}/`, `travail/${id}/`]) {
        const all = await store.list(p);
        for (let i = 0; i < all.length; i += 40) await Promise.all(all.slice(i, i + 40).map(b => store.del(b.key)));
      }
      await store.del(`titres/${id}`);
      return json({ ok: true });
    }
    return fail(405, 'Action impossible.');
  }

  // Correction d'une ligne : lue et réécrite ici, pour ne pas écraser celles des autres.
  if (path[2] === 'texte' && path.length === 3 && m === 'PATCH') {
    const b = await req.json().catch(() => null), n = b?.n;
    if (!Number.isInteger(n) || n < 0 || n > 1e6 || typeof b.from !== 'string' || b.from.length > MAX_LINE) return fail(400, 'Demande illisible.');
    const to = typeof b.to === 'string' ? b.to.replace(/\s+/g, ' ').trim().slice(0, MAX_LINE) : '';
    const current = decode(play.data), edits = { ...current.options?.edits };
    if (to && to !== b.from) edits[n] = { from: b.from, to }; else delete edits[n];
    if (Object.keys(edits).length > MAX_EDITS) return fail(409, 'Trop de corrections sur cette pièce.');
    return json(await save(store, id, { title: current.title, text: current.text, options: { ...current.options, edits } }));
  }
  if (path[2] === 'voix' && path.length === 3 && m === 'POST') {
    const body = await req.json().catch(() => ({}));
    return json(await requestVoices({ store, id, play: decode(play.data), from: body.depuis, enqueue }));
  }
  if (path[2] !== 'audio') return fail(404, 'Adresse inconnue.');
  if (path.length === 3 && m === 'GET') {
    const prefix = `audio/${id}/`;
    return json((await store.list(prefix)).map(b => ({ key: b.key.slice(prefix.length), v: b.etag })));
  }
  const [, , , kind, key] = path;
  if (path.length !== 5 || !KIND.test(kind) || !KEY.test(key)) return fail(404, 'Enregistrement inconnu.');
  const at = `audio/${id}/${kind}/${key}`;
  if (m === 'GET') {
    const a = await store.get(at);
    if (!a) return fail(404, 'Enregistrement introuvable.');
    return new Response(a.data, { headers: { 'content-type': a.meta?.type || 'application/octet-stream', 'cache-control': 'private, max-age=31536000, immutable', vary: 'x-troupe', 'x-content-type-options': 'nosniff' } });
  }
  if (m === 'PUT') {
    const type = (req.headers.get('content-type') || '').toLowerCase();
    if (!/^audio\/(webm|mp4|mpeg|ogg|wav|x-wav|aac)(;|$)/.test(type)) return fail(415, 'Format audio non accepté.');
    const data = await readLimited(req, MAX_AUDIO);
    if (!data) return fail(413, 'Enregistrement trop long.');
    if (!data.byteLength) return fail(400, 'Enregistrement vide.');
    await store.set(at, data, { type });
    return json({ ok: true });
  }
  if (m === 'DELETE') { await store.del(at); return json({ ok: true }); }
  return fail(405, 'Action impossible.');
}

async function readPlay(req, previous = {}) {
  const raw = await readLimited(req, MAX_TEXT);
  if (!raw) return { error: fail(413, 'Texte trop long.') };

  let body;
  try {
    body = decode(raw);
  } catch {
    return { error: fail(400, 'Demande illisible.') };
  }

  if (typeof body?.title !== 'string' || !body.title.trim() ||
      typeof body.text !== 'string' || !body.text.trim()) {
    return { error: fail(400, 'Il manque le titre ou le texte.') };
  }

  const options = body.options && typeof body.options === 'object' ? body.options : {};
  const names = Object.fromEntries(
    Object.entries(options.names || {})
      .filter(([id, name]) => /^[a-z0-9-]+$/.test(id) && typeof name === 'string' && name.trim())
      .map(([id, name]) => [id, name.trim().slice(0, 80)])
  );

  // Les anciens clients peuvent omettre la distribution.
  const distribution = validateDistribution(
    options.actors ?? previous.actors ?? [],
    options.assignments ?? previous.assignments ?? {},
    options.alternates === undefined ? previous.alternates ?? {} : options.alternates
  );
  if (distribution.error) return distribution;

  return {
    title: body.title.trim().slice(0, 150),
    text: body.text,
    options: {
      names,
      ignore: options.ignore || [],
      merge: options.merge || {},
      voices: options.voices || {},
      ...distribution
    }
  };
}

function validateDistribution(source, roles, extra) {
  if (!Array.isArray(source) || typeof roles !== 'object' || Array.isArray(roles)) {
    return { error: fail(400, 'Distribution invalide.') };
  }

  const actors = [];
  const ids = new Set();
  for (const actor of source) {
    const { id, name, color } = actor ?? {};
    if (
      typeof id !== 'string' || !ID.test(id) || ids.has(id) ||
      typeof name !== 'string' || !name.trim() || name.trim().length > 80 ||
      !Number.isInteger(color) || !palette[color]
    ) {
      return { error: fail(400, 'Comédien invalide ou identifiant en double.') };
    }
    ids.add(id);
    actors.push({ id, name: name.trim(), color });
  }

  const assignments = {};
  for (const [role, id] of Object.entries(roles)) {
    if (!/^[a-z0-9-]+$/.test(role) || !ids.has(id)) {
      return { error: fail(400, 'Attribution de rôle invalide.') };
    }
    assignments[role] = id;
  }

  // Interprètes supplémentaires par personnage
  const alternates = {};
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) {
    return { error: fail(400, 'Distribution complémentaire invalide.') };
  }

  for (const [role, list] of Object.entries(extra)) {
    if (!Object.hasOwn(assignments, role) || !Array.isArray(list)) {
      return { error: fail(400, 'Rôle ou liste invalide.') };
    }

    // Empêcher les doublons, interprète principal inclus.
    const seen = new Set([assignments[role]]);
    for (const id of list) {
      if (!ids.has(id) || seen.has(id)) {
        return { error: fail(400, 'Interprète inconnu ou en double.') };
      }
      seen.add(id);
    }

    if (list.length) alternates[role] = list;
  }

  return { actors, assignments, alternates };
}

async function save(store, id, body) {
  await store.set(`pieces/${id}`, encode({ id, ...body }));
  await store.set(`titres/${id}`, encode({ id, title: body.title }));
  return { id, ...body };
}
