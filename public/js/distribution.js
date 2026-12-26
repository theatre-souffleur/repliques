import { h, act, notice } from './ecrans.js';

import {
  palette,
  createDistribution,
  addActor,
  updateActor,
  removeActor,
  assignRole,
  actorStats
} from './actors.js';


/**
 * ============================================================
 * 1. DÉFINITION DES COULEURS
 * ============================================================
 */

const colors = [
  'Violet',
  'Orange',
  'Bleu',
  'Rose',
  'Vert',
  'Jaune',
  'Indigo',
  'Rouge',
  'Turquoise',
  'Anis',
  'Lilas',
  'Beige'
];


/**
 * ============================================================
 * 2. BADGE COLORÉ D'UN COMÉDIEN
 * ============================================================
 *
 * Composant réutilisable dans l'écran de répétition.
 */

export function actorBadge(actor, label = actor.name) {

  const badge = h(
    'span',
    { class: 'actor-badge' },
    label
  );

  const [background, ink] = palette[actor.color];

  badge.style.backgroundColor = background;
  badge.style.color = ink;

  return badge;
}


/**
 * ============================================================
 * 3. COMPOSANT DE GESTION DE LA DISTRIBUTION
 * ============================================================
 *
 * @param {object} parsed Pièce analysée
 * @param {object} options Configuration existante
 * @param {Function} onSave Fonction de sauvegarde
 */

export function distributionEditor(
  parsed,
  options,
  onSave
) {

  /**
   * Initialisation du brouillon
   */

  const draft = createDistribution(options);

  // Liste des comédiens
  const roster = h('ul', {
    class: 'liste'
  });

  // Liste des personnages
  const roles = h('ul', {
    class: 'liste'
  });

  // Résumé des attributions
  const summary = h('p', {
    role: 'status'
  });

  // Champ de création d'un comédien
  const input = h('input', {
    placeholder: 'Prénom ou nom de scène',
    'aria-label': 'Nouveau comédien',
    maxLength: 80,
    required: true
  });


  /**
   * ==========================================================
   * 4. GESTION DES HOMONYMES
   * ==========================================================
   *
   * Exemple :
   * Camille · 1
   * Camille · 2
   */

  function label(actor) {

    const same = draft.actors.filter(

      other =>
        other.name.toLowerCase() ===
        actor.name.toLowerCase()

    );

    return same.length > 1

      ? actor.name + ' · ' +
        (
          same.findIndex(
            other => other.id === actor.id
          ) + 1
        )

      : actor.name;
  }


  /**
   * ==========================================================
   * 5. AFFICHAGE DES COMÉDIENS
   * ==========================================================
   */

  function drawActors() {

    // Calcul des statistiques individuelles
    const stats = actorStats(draft, parsed);

    // Nombre total de personnages
    const total = parsed.characters.length;

    // Nombre de personnages attribués
    const assigned = stats.reduce(

      (sum, actor) => sum + actor.roles.length,

      0
    );

    // Mise à jour du résumé
    summary.textContent =
      `${assigned} / ${total} rôles attribués`;


    roster.replaceChildren(

      ...stats.map(actor => {

        const name = label(actor);


        /**
         * ----------------------------------------------------
         * 5.1 — Sélection de la couleur
         * ----------------------------------------------------
         */

        const color = h(

          'select',

          {
            'aria-label': `Couleur de ${name}`,

            onchange: event => {

              updateActor(draft, actor.id, {
                color: Number(event.target.value)
              });

              drawActors();
            }
          },

          colors.map((text, index) =>

            h(
              'option',
              {
                value: String(index),
                selected: index === actor.color
              },
              text
            )
          )
        );


        /**
         * ----------------------------------------------------
         * 5.2 — Renommage du comédien
         * ----------------------------------------------------
         */

        const rename = h(

          'button',

          {
            onclick: act(() => {

              const value = window.prompt(
                `Nom de ${name}`,
                actor.name
              );

              if (value === null) {
                return;
              }

              updateActor(draft, actor.id, {
                name: value
              });

              draw();
            })
          },

          'Renommer'
        );


        /**
         * ----------------------------------------------------
         * 5.3 — Suppression du comédien
         * ----------------------------------------------------
         */

        const remove = h(

          'button',

          {
            class: 'danger',

            onclick: () => {

              const confirmed = window.confirm(
                `Retirer ${name} et libérer ses rôles ?`
              );

              if (!confirmed) {
                return;
              }

              removeActor(draft, actor.id);

              draw();
            }
          },

          'Retirer'
        );


        /**
         * ----------------------------------------------------
         * 5.4 — Construction de la carte du comédien
         * ----------------------------------------------------
         */

        return h(

          'li',

          {},

          // Badge coloré
          actorBadge(actor, name),

          // Personnages interprétés
          h(
            'p',
            {},
            actor.roles
              .map(role => role.name)
              .join(', ') || 'Aucun rôle'
          ),

          // Statistiques individuelles
          h(
            'p',
            { class: 'doux' },
            `${actor.replies} réplique${actor.replies > 1 ? 's' : ''}` +
            ` · ${actor.words} mot${actor.words > 1 ? 's' : ''}`
          ),

          // Actions disponibles
          h(
            'div',
            { class: 'rangee' },
            color,
            rename,
            remove
          )
        );
      })
    );
  }


  /**
   * ==========================================================
   * 6. AFFICHAGE DES ATTRIBUTIONS
   * ==========================================================
   */

  function draw() {

    // Actualisation des comédiens
    drawActors();

    roles.replaceChildren(

      ...parsed.characters.map(role => {

        /**
         * Liste des interprètes disponibles
         */

        const select = h(

          'select',

          {
            'aria-label':
              `Interprète de ${role.name}`,

            onchange: event => {

              // Attribution ou retrait du personnage
              assignRole(
                draft,
                role.id,
                event.target.value || null
              );

              // Recalcul des statistiques
              drawActors();
            }
          },

          // Option sans attribution
          h(
            'option',
            { value: '' },
            'Non attribué'
          ),

          // Liste des comédiens
          draft.actors.map(actor =>

            h(
              'option',
              { value: actor.id },
              label(actor)
            )
          )
        );


        // Restauration de l'attribution existante
        select.value =
          draft.assignments[role.id] || '';


        /**
         * Construction de la ligne du personnage
         */

        return h(

          'li',

          { class: 'perso' },

          h(
            'strong',
            {},
            `${role.name} · ${role.count}`
          ),

          select
        );
      })
    );
  }


  /**
   * ==========================================================
   * 7. FORMULAIRE D'AJOUT D'UN COMÉDIEN
   * ==========================================================
   */

  const form = h(

    'form',

    {
      class: 'rangee',

      onsubmit: event => {

        event.preventDefault();

        try {

          // Création du comédien
          addActor(draft, input.value);

          // Réinitialisation du champ
          input.value = '';

          // Actualisation de l'interface
          draw();

          // Retour du focus pour faciliter
          // les créations successives
          input.focus();

        } catch (error) {

          notice(error.message);
        }
      }
    },

    input,

    h(
      'button',
      { type: 'submit' },
      'Ajouter'
    )
  );


  /**
   * ==========================================================
   * 8. ENREGISTREMENT DE LA DISTRIBUTION
   * ==========================================================
   */

  const save = h(

    'button',

    {
      class: 'principal large',

      onclick: act(() =>
        onSave(structuredClone(draft))
      )
    },

    'Enregistrer la distribution'
  );


  /**
   * ==========================================================
   * 9. PREMIER AFFICHAGE
   * ==========================================================
   */

  draw();


  /**
   * ==========================================================
   * 10. ASSEMBLAGE DU COMPOSANT
   * ==========================================================
   */

  return h(

    'section',

    { class: 'distribution' },

    // Gestion des comédiens
    h('h2', {}, 'Comédiens'),

    form,

    roster,

    // Attribution des rôles
    h('h2', {}, 'Attribution des rôles'),

    summary,

    roles,

    // Validation
    save
  );
}