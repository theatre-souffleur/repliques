import test from 'node:test';
import assert from 'node:assert/strict';

import { parsePlay } from '../public/js/parser.js';

import {
  createDistribution,
  addActor,
  updateActor,
  removeActor,
  assignRole,
  actorStats,
  palette,
  assignActors,
  actorsForRole,
  createRehearsalCast
} from '../public/js/actors.js';


/**
 * ============================================================
 * 1. INITIALISATION DE LA DISTRIBUTION
 * ============================================================
 */

test('Le brouillon est indépendant des données enregistrées', () => {

  const initial = {
    actors: [
      { id: 'a', name: 'Jo', color: 0 }
    ],
    assignments: {
      luce: 'a'
    }
  };

  const draft = createDistribution(initial);

  updateActor(draft, 'a', { name: 'Lou' });

  assignRole(draft, 'luce', null);

  assert.equal(initial.actors[0].name, 'Jo');
  assert.equal(initial.assignments.luce, 'a');
  assert.equal(draft.assignments.luce, undefined);
});


/**
 * ============================================================
 * 2. CRÉATION DES COMÉDIENS
 * ============================================================
 */

test('Deux homonymes ont des identifiants distincts', () => {

  const d = createDistribution();

  const a = addActor(d, '  Camille  ');
  const b = addActor(d, 'Camille');

  assert.equal(a.name, b.name);
  assert.notEqual(a.id, b.id);
});


test('Les noms vides ou trop longs sont refusés', () => {

  const d = createDistribution();

  assert.throws(
    () => addActor(d, '   '),
    /nom/i
  );

  assert.throws(
    () => addActor(d, 'x'.repeat(81)),
    /nom/i
  );

  assert.equal(d.actors.length, 0);
});


/**
 * ============================================================
 * 3. GESTION DES COULEURS
 * ============================================================
 */

test('Toutes les couleurs sont utilisées avant répétition', () => {

  const d = createDistribution();

  const colors = palette.map(
    (_, i) => addActor(d, 'Jo ' + i).color
  );

  assert.equal(
    new Set(colors).size,
    palette.length
  );

  // Le treizième comédien réutilise une couleur existante
  assert.ok(
    colors.includes(addActor(d, 'Lou').color)
  );
});


/**
 * ============================================================
 * 4. MODIFICATION D'UN COMÉDIEN
 * ============================================================
 */

test('Renommer et changer la couleur conserve le rôle', () => {

  const d = createDistribution();

  const { id } = addActor(d, 'Jo');

  assignRole(d, 'luce', id);

  updateActor(d, id, {
    name: 'Lou',
    color: 3
  });

  assert.deepEqual(d.actors[0], {
    id,
    name: 'Lou',
    color: 3
  });

  assert.equal(d.assignments.luce, id);

  // Vérification du refus d'une couleur invalide
  assert.throws(
    () => updateActor(d, id, { color: -1 }),
    /couleur/i
  );
});


/**
 * ============================================================
 * 5. ATTRIBUTION DES RÔLES
 * ============================================================
 */

test('Un comédien inconnu ne peut pas recevoir un rôle', () => {

  const d = createDistribution();

  assert.throws(
    () => assignRole(d, 'luce', 'absent'),
    /introuvable/i
  );

  assert.deepEqual(d.assignments, {});
});


/**
 * ============================================================
 * 6. SUPPRESSION D'UN COMÉDIEN
 * ============================================================
 */

test('La suppression libère seulement les rôles encore attribués', () => {

  const d = createDistribution();

  const a = addActor(d, 'Jo');
  const b = addActor(d, 'Lou');

  assignRole(d, 'luce', a.id);
  assignRole(d, 'karol', a.id);

  // Réattribution de KAROL au deuxième comédien
  assignRole(d, 'karol', b.id);

  removeActor(d, a.id);

  assert.deepEqual(d.actors, [b]);

  assert.deepEqual(d.assignments, {
    karol: b.id
  });
});


/**
 * ============================================================
 * 7. STATISTIQUES DES COMÉDIENS
 * ============================================================
 */

// Jeu de données de référence
const piece = parsePlay(`LUCE.- Bonjour.
KAROL.- (Il rit) Salut !
LUCE ET KAROL.- Très bien.
TOUS.- Bravo !`);


test('Une réplique commune compte une seule fois par interprète', () => {

  const d = createDistribution();

  const a = addActor(d, 'Jo');

  assignRole(d, 'luce', a.id);
  assignRole(d, 'karol', a.id);

  const [stats] = actorStats(d, piece);

  // Deux personnages interprétés
  assert.equal(stats.roles.length, 2);

  // Quatre répliques sans doublon
  assert.equal(stats.replies, 4);

  // Cinq mots sans les didascalies
  assert.equal(stats.words, 5);
});


test('Les répliques collectives comptent pour chaque interprète actif', () => {

  const d = createDistribution();

  assignRole(d, 'luce', addActor(d, 'Jo').id);

  assignRole(d, 'karol', addActor(d, 'Lou').id);

  // Comédien sans personnage attribué
  addActor(d, 'Camille');

  const totals = actorStats(d, piece).map(
    stats => [stats.replies, stats.words]
  );

  assert.deepEqual(totals, [
    [3, 4],
    [3, 4],
    [0, 0]
  ]);
});

// ============================================================
// Gestion de plusieurs comédiens par personnage
// ============================================================

function troupe() {
  const draft = createDistribution();

  const ids = ['Jo', 'Lou', 'Sam'].map(
    name => addActor(draft, name).id
  );

  return { draft, ids };
}

test('Trois interprètes, sans doublon et dans le bon ordre', () => {
  const { draft, ids } = troupe();

  assignActors(draft, 'homme-1', [...ids, ids[0]]);

  assert.equal(draft.assignments['homme-1'], ids[0]);

  assert.deepEqual(
    draft.alternates['homme-1'],
    ids.slice(1)
  );

  assert.deepEqual(
    actorsForRole(draft, 'homme-1'),
    ids
  );
});

test('Supprimer le principal promeut le suivant', () => {
  const { draft, ids } = troupe();

  assignActors(draft, 'homme-1', ids);

  removeActor(draft, ids[0]);

  assert.equal(
    draft.assignments['homme-1'],
    ids[1]
  );

  assert.deepEqual(
    draft.alternates['homme-1'],
    [ids[2]]
  );
});

test('Une liste vide libère le rôle', () => {
  const { draft, ids } = troupe();

  assignActors(draft, 'pierre', ids);
  assignActors(draft, 'pierre', []);

  assert.equal(draft.assignments.pierre, undefined);
  assert.equal(draft.alternates.pierre, undefined);
});

test('Une attribution invalide conserve la distribution', () => {
  const { draft, ids } = troupe();

  assignActors(draft, 'pierre', ids);

  const before = structuredClone(draft);

  assert.throws(() =>
    assignActors(draft, 'pierre', [ids[1], 'inconnu'])
  );

  assert.deepEqual(draft, before);
});

test('Une ancienne pièce fonctionne sans alternates', () => {
  const draft = createDistribution({
    actors: [
      { id: 'a', name: 'Jo', color: 0 }
    ],
    assignments: {
      luce: 'a'
    }
  });

  assert.deepEqual(
    actorsForRole(draft, 'luce'),
    ['a']
  );

  assert.deepEqual(
    actorsForRole(draft, 'pierre'),
    []
  );
});
test('Les statistiques incluent les interprètes supplémentaires sans doubler les répliques communes', () => {
  const { draft, ids } = troupe();
  assignActors(draft, 'luce', ids);
  assignActors(draft, 'karol', [ids[2], ids[1]]);

  const totals = actorStats(draft, piece).map(({ roles, replies, words }) =>
    [roles.length, replies, words]
  );
  assert.deepEqual(totals, [
    [1, 3, 4],
    [2, 4, 5],
    [2, 4, 5]
  ]);
});

// ============================================================
// Remplacements temporaires en répétition
// ============================================================

test('Priorités et annulation des remplacements', () => {
  const { draft, ids } = troupe();

  assignActors(draft, 'luce', ids);

  const { items } = parsePlay(`ACTE I
SCÈNE I
LUCE.- Oui.
LUCE.- Non.
ACTE II
SCÈNE I
LUCE.- Salut.`);

  const [a, b, c] = items
    .filter(i => i.type === 'replique')
    .map(i => i.n);

  const cast = createRehearsalCast(draft, items);

  // Trois niveaux de remplacement
  cast.set('luce', a, 'line', ids[0]);
  cast.set('luce', a, 'scene', ids[1]);
  cast.set('luce', a, 'play', ids[2]);

  // Priorité réplique > scène > pièce
  assert.deepEqual(
    [a, b, c].map(n => cast.resolve('luce', n)),
    ids
  );

  // Annulation du remplacement individuel
  cast.set('luce', a, 'line', null);

  assert.equal(
    cast.resolve('luce', a),
    ids[1]
  );

  // Annulation du remplacement de scène
  cast.set('luce', a, 'scene', null);

  assert.equal(
    cast.resolve('luce', a),
    ids[2]
  );

  // Retour à la distribution officielle
  cast.set('luce', a, 'play', null);

  assert.equal(
    cast.resolve('luce', a),
    ids[0]
  );
});

test('Une nouvelle répétition reprend la distribution officielle', () => {
  const { draft, ids } = troupe();

  assignActors(draft, 'luce', ids);

  const before = structuredClone(draft);

  const { items } = parsePlay('LUCE.- Oui.');

  const cast = createRehearsalCast(draft, items);

  cast.set('luce', 0, 'play', ids[1]);

  assert.equal(
    cast.resolve('luce', 0),
    ids[1]
  );

  // La distribution officielle reste intacte
  assert.deepEqual(draft, before);

  // Nouvelle session
  const newCast = createRehearsalCast(draft, items);

  assert.equal(
    newCast.resolve('luce', 0),
    ids[0]
  );
});

test('Refus des remplacements invalides', () => {
  const { draft, ids } = troupe();

  assignActors(draft, 'luce', ids.slice(0, 2));

  const { items } = parsePlay('LUCE.- Oui.');

  const cast = createRehearsalCast(draft, items);

  // Aucune scène détectée
  assert.equal(cast.hasScene(0), false);

  assert.throws(
    () => cast.set('luce', 0, 'scene', ids[1]),
    /Portée/
  );

  // Comédien non attribué au personnage
  assert.throws(
    () => cast.set('luce', 0, 'line', ids[2]),
    /Interprète/
  );

  // Distribution inchangée
  assert.equal(
    cast.resolve('luce', 0),
    ids[0]
  );
});
