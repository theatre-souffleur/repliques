import { isMine, spokenText } from './parser.js';


/**
 * ============================================================
 * GESTION DES COMÉDIENS
 * ============================================================
 *
 * Ce module contient exclusivement la logique métier.
 * Il est indépendant de l'interface et de l'API.
 */


/**
 * ============================================================
 * 1. PALETTE DE COULEURS
 * ============================================================
 *
 * Palette issue de l'application Réplique.
 * Chaque entrée contient :
 * [couleur de fond, couleur du texte]
 */

export const palette = [

  ['#e9ddff', '#51258b'], // Violet
  ['#ffdfce', '#883613'], // Orange
  ['#d3eaff', '#174a82'], // Bleu
  ['#ffdaea', '#8a2052'], // Rose
  ['#d4f4dc', '#185934'], // Vert
  ['#ffedac', '#704700'], // Jaune
  ['#dce0ff', '#363780'], // Indigo
  ['#ffd9d6', '#902727'], // Rouge
  ['#c5f3f5', '#095361'], // Turquoise
  ['#eff6bf', '#465412'], // Vert anis
  ['#f5d6fa', '#762579'], // Lilas
  ['#eedfce', '#603c23']  // Beige

];


/**
 * ============================================================
 * 2. INITIALISATION DE LA DISTRIBUTION
 * ============================================================
 *
 * Création d'un brouillon indépendant des données enregistrées.
 */

export function createDistribution(options = {}) {

  return {

    // Liste des comédiens
    actors: structuredClone(options.actors ?? []),

    // Association personnage → comédien
    assignments: {
      ...options.assignments
    }

  };
}


/**
 * ============================================================
 * 3. RECHERCHE D'UN COMÉDIEN
 * ============================================================
 */

function getActor(draft, id) {

  const actor = draft.actors.find(
    actor => actor.id === id
  );

  if (!actor) {
    throw new Error('Comédien introuvable.');
  }

  return actor;
}


/**
 * ============================================================
 * 4. VALIDATION DU NOM
 * ============================================================
 */

function cleanName(value) {

  const name = value
    .trim()
    .replace(/\s+/g, ' ');

  if (!name || name.length > 80) {

    throw new Error(
      'Saisis un nom de 1 à 80 caractères.'
    );
  }

  return name;
}


/**
 * ============================================================
 * 5. CRÉATION D'UN COMÉDIEN
 * ============================================================
 *
 * Attribution automatique de la couleur la moins utilisée.
 */

export function addActor(draft, name) {

  // Comptabilisation des couleurs déjà utilisées
  const usage = palette.map((_, index) =>

    draft.actors.filter(
      actor => actor.color === index
    ).length

  );

  // Création du comédien
  const actor = {

    id: crypto.randomUUID(),

    name: cleanName(name),

    color: usage.indexOf(
      Math.min(...usage)
    )

  };

  draft.actors.push(actor);

  return actor;
}


/**
 * ============================================================
 * 6. MODIFICATION D'UN COMÉDIEN
 * ============================================================
 *
 * Le changement de nom conserve les attributions existantes.
 */

export function updateActor(draft, id, changes) {

  const actor = getActor(draft, id);

  const color = changes.color ?? actor.color;

  // Validation de la couleur
  if (
    !Number.isInteger(color) ||
    !palette[color]
  ) {

    throw new Error('Couleur invalide.');
  }

  // Mise à jour des propriétés
  actor.name = cleanName(
    changes.name ?? actor.name
  );

  actor.color = color;

  return actor;
}


/**
 * ============================================================
 * 7. SUPPRESSION D'UN COMÉDIEN
 * ============================================================
 *
 * Suppression du comédien et libération de ses rôles.
 * Les personnages de la pièce sont conservés.
 */

export function removeActor(draft, id) {

  // Vérification de l'existence du comédien
  getActor(draft, id);

  // Suppression du comédien
  draft.actors = draft.actors.filter(
    actor => actor.id !== id
  );

  // Libération des rôles associés
  for (const [role, owner] of Object.entries(
    draft.assignments
  )) {

    if (owner === id) {
      delete draft.assignments[role];
    }
  }
}


/**
 * ============================================================
 * 8. ATTRIBUTION D'UN PERSONNAGE
 * ============================================================
 *
 * Un comédien peut interpréter plusieurs personnages.
 *
 * Une valeur null permet de retirer une attribution.
 */

export function assignRole(draft, roleId, actorId) {

  // Validation du format de l'identifiant du personnage
  if (
    typeof roleId !== 'string' ||
    !/^[a-z0-9-]+$/.test(roleId)
  ) {

    throw new Error(
      'Identifiant de personnage invalide.'
    );
  }

  // Suppression d'une attribution
  if (actorId === null) {

    delete draft.assignments[roleId];

    return;
  }

  // Vérification de l'existence du comédien
  getActor(draft, actorId);

  // Attribution du rôle
  draft.assignments[roleId] = actorId;
}


/**
 * ============================================================
 * 9. COMPTAGE DES MOTS
 * ============================================================
 *
 * Prise en compte des accents, apostrophes
 * et mots composés.
 */

const word =
  /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[’'-][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu;


/**
 * ============================================================
 * 10. STATISTIQUES PAR COMÉDIEN
 * ============================================================
 *
 * Calcul des éléments suivants :
 *
 * - Personnages interprétés
 * - Nombre de répliques
 * - Nombre de mots prononcés
 *
 * Les répliques collectives sont comptées une seule fois
 * pour chaque comédien concerné.
 */

export function actorStats(draft, parsed) {

  return draft.actors.map(actor => {

    // Recherche des personnages attribués
    const roles = parsed.characters.filter(

      character =>
        draft.assignments[character.id] === actor.id

    );

    let replies = 0;
    let words = 0;

    // Parcours des éléments de la pièce
    for (const item of parsed.items) {

      // Vérification de l'appartenance de la réplique
      // à au moins un personnage du comédien
      const belongsToActor = roles.some(

        role => isMine(item, role.id)

      );

      if (!belongsToActor) {
        continue;
      }

      // Comptage de la réplique
      replies++;

      // Extraction du texte réellement prononcé
      const spoken = spokenText(item.text);

      // Comptage des mots
      words += spoken.match(word)?.length ?? 0;
    }

    return {

      ...actor,

      roles,

      replies,

      words

    };
  });
}