import { parsePlay, slug } from './parser.js';
import { h, act } from './ecrans.js';


/**
 * ============================================================
 * COMPOSANT DE GESTION DES PERSONNAGES
 * ============================================================
 *
 * Fonctionnalités :
 * - Renommage des personnages
 * - Fusion des doublons
 * - Exclusion des faux personnages
 * - Recalcul des statistiques
 * - Prévisualisation d'une réplique
 * - Réinitialisation des modifications
 *
 * @param {string} raw Texte original de la pièce
 * @param {object} initial Options initiales
 * @param {string} submit Libellé du bouton de validation
 * @param {Function} onSave Fonction de sauvegarde
 */

export function characterEditor(raw, initial, submit, onSave) {

  /**
   * ==========================================================
   * 1. INITIALISATION
   * ==========================================================
   */

  const panel = h('section', {
    class: 'cast-editor'
  });

  // Analyse du texte original sans correction
  const original = parsePlay(raw);

  const title = h(
    'h2',
    { tabIndex: -1 },
    'Vérifier les personnages'
  );

  const summary = h('p', {
    role: 'status'
  });

  const list = h('ul', {
    class: 'liste'
  });

  // Copie indépendante des données initiales
  let draft = structuredClone(initial);

  let parsed;

  // Compatibilité avec les anciennes pièces
  draft.merge ??= {};
  draft.ignore ??= [];
  draft.names ??= {};


  /**
   * ==========================================================
   * 2. BOUTON DE VALIDATION
   * ==========================================================
   */

  const confirm = h(
    'button',
    {
      class: 'principal',

      onclick: act(async () => {
        await onSave(draft, parsed);
      })
    },
    submit
  );


  /**
   * ==========================================================
   * 3. RÉINITIALISATION DES PERSONNAGES
   * ==========================================================
   */

  function reset() {

    draft = {
      ...draft,
      merge: {},
      ignore: [],
      names: {}
    };

    draw();
  }


  /**
   * ==========================================================
   * 4. RECALCUL DES STATISTIQUES
   * ==========================================================
   */

  function recount() {

    // Nouvelle analyse avec les corrections
    parsed = parsePlay(raw, draft);

    const active = parsed.characters;

    // Nombre total de répliques
    const lines = parsed.items.filter(
      item => item.type === 'replique'
    ).length;

    // Détection des noms identiques
    const duplicate =
      new Set(
        active.map(character => slug(character.name))
      ).size !== active.length;

    // Mise à jour du résumé
    summary.textContent =
      `${active.length} personnage(s) · ` +
      `${lines} réplique(s)` +
      (
        duplicate
          ? ' — Deux noms identiques. Fusionnez les rôles ou modifiez le nom.'
          : ''
      );

    // Empêcher une validation incohérente
    confirm.disabled =
      !active.length ||
      !lines ||
      duplicate;
  }


  /**
   * ==========================================================
   * 5. CONSTRUCTION DE LA LISTE DES PERSONNAGES
   * ==========================================================
   */

  function draw() {

    recount();

    // Association entre identifiant et nombre de répliques
    const counts = new Map(
      parsed.characters.map(character => [
        character.id,
        character.count
      ])
    );

    list.replaceChildren(

      ...original.characters.map(character => {

        const id = character.id;

        // Le personnage est-il exclu ?
        const ignored = draft.ignore.includes(id);

        // Le personnage est-il fusionné ?
        const target = Object.hasOwn(draft.merge, id)
          ? draft.merge[id]
          : '';

        // D'autres personnages sont-ils rattachés à celui-ci ?
        const linked = Object.values(
          draft.merge
        ).includes(id);

        // Nom personnalisé ou nom initial
        const name = Object.hasOwn(draft.names, id)
          ? draft.names[id]
          : character.name;


        /**
         * ----------------------------------------------------
         * 5.1 — Champ de renommage
         * ----------------------------------------------------
         */

        const input = h('input', {
          type: 'text',
          maxLength: 80,
          value: name,

          'aria-label':
            `Nom affiché pour ${character.name}`,

          disabled: !!target || ignored
        });


        input.onchange = () => {

          const value =
            input.value.trim() || character.name;

          // Suppression du renommage si le nom initial
          // est rétabli
          if (value === character.name) {

            delete draft.names[id];

          } else {

            draft.names[id] = value;
          }

          input.value = value;

          recount();

          // Mise à jour des listes de fusion
          for (const option of list.querySelectorAll('option')) {

            if (option.value === id) {

              option.textContent =
                `Fusionner avec ${value}`;
            }
          }
        };


        /**
         * ----------------------------------------------------
         * 5.2 — Liste des actions disponibles
         * ----------------------------------------------------
         */

        const select = h(

          'select',

          {
            'aria-label':
              `Action pour ${character.name}`,

            // Empêcher les chaînes de fusion circulaires
            disabled: linked
          },

          // Conserver le personnage
          h(
            'option',
            { value: '' },
            'Conserver'
          ),

          // Exclure le personnage
          h(
            'option',
            { value: '!' },
            'Exclure des personnages'
          ),

          // Construire les possibilités de fusion
          original.characters

            .filter(other =>

              other.id !== id &&

              (
                other.id === target ||

                (
                  !draft.ignore.includes(other.id) &&
                  !Object.hasOwn(draft.merge, other.id)
                )
              )
            )

            .map(other => {

              const otherName =
                Object.hasOwn(draft.names, other.id)
                  ? draft.names[other.id]
                  : other.name;

              return h(
                'option',
                { value: other.id },
                `Fusionner avec ${otherName}`
              );
            })
        );


        // Sélection de l'action actuellement appliquée
        select.value = ignored ? '!' : target;


        /**
         * ----------------------------------------------------
         * 5.3 — Traitement des changements d'action
         * ----------------------------------------------------
         */

        select.onchange = () => {

          // Supprimer les anciennes corrections du personnage
          draft.ignore = draft.ignore.filter(
            key => key !== id
          );

          delete draft.merge[id];

          // Exclusion
          if (select.value === '!') {

            draft.ignore.push(id);

          }

          // Fusion
          else if (select.value) {

            draft.merge[id] = select.value;
          }

          // Reconstruction de l'interface
          draw();
        };


        /**
         * ----------------------------------------------------
         * 5.4 — Prévisualisation d'une réplique
         * ----------------------------------------------------
         */

        const example = original.items.find(
          item => item.speakers?.includes(id)
        );


        /**
         * ----------------------------------------------------
         * 5.5 — Construction de la carte du personnage
         * ----------------------------------------------------
         */

        return h(

          'li',

          {},

          // Nom et nombre de répliques
          h(
            'strong',
            {},
            `${character.name} · ` +
            `${counts.get(id) || 0} réplique(s)`
          ),

          // Extrait de la première réplique
          h(
            'div',
            { class: 'doux' },
            example?.text.slice(0, 100) || ''
          ),

          // Champ de renommage et liste des actions
          h(
            'div',
            { class: 'cast-fields' },
            input,
            select
          ),

          // Information sur les fusions existantes
          linked

            ? h(
                'small',
                {},
                'Détachez les variantes avant de modifier cette fusion.'
              )

            : null
        );
      })
    );
  }


  /**
   * ==========================================================
   * 6. ASSEMBLAGE DU COMPOSANT
   * ==========================================================
   */

  panel.append(

    title,

    summary,

    h(
      'p',
      { class: 'doux' },
      'Renommez un rôle dans le champ ou choisissez une action. Le texte source reste intact.'
    ),

    list,

    h(
      'div',
      { class: 'rangee' },

      h(
        'button',
        { onclick: reset },
        'Réinitialiser les personnages'
      ),

      confirm
    )
  );


  /**
   * ==========================================================
   * 7. PREMIER AFFICHAGE
   * ==========================================================
   */

  draw();

  return panel;
}