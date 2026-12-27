# Répliques — audit avant fusion

## Suivi des corrections du 27 décembre 2026

Les deux pertes de données décrites ci-dessous sont couvertes par des tests de régression réussis sur disque et sur Netlify Blobs émulé. La suite après correction compte **102 tests réussis**, aucun ignoré. Le build OCR et les contrôles de syntaxe passent.

- Les écrans transmettent les options concernées et leurs valeurs de départ. Le serveur compare les versions de stockage avant écriture. Il réessaie les modifications compatibles et renvoie HTTP 409 en cas de conflit. Les corrections transmettent le texte vu par la personne.
- Le titre est lu depuis la pièce ou ses métadonnées. L’ancien index n’est plus nécessaire. Une nouvelle tentative de création depuis le même formulaire réutilise son identifiant.
- Le serveur contrôle les options et limite les octets lus. Il distingue les voix indisponibles des voix prêtes et traite les erreurs de lancement.
- Chromium a confirmé le retour du focus, la sauvegarde de la distribution suivie d’un changement de voix et la navigation avec réponse audio retardée. Une autorisation tardive du micro a été simulée dans un test automatisé.
- Le README décrit le parcours PDF, les rôles partagés et les remplacements.

**Limites.** La sérialisation locale suppose un seul processus de développement. Sur Netlify, les écritures conditionnelles utilisent les ETags. Les clients historiques qui omettent toute version et toute valeur initiale ne permettent pas de reconnaître toutes les modifications déjà périmées au début d’une requête. Recharger les anciens onglets après déploiement. La recette sur appareils physiques et en préproduction reste à faire.

## Rapport initial

27 décembre 2026 · Base Git `e46454f` et modifications locales des tests · Node 20.20.2 · Chromium 159

**Avis initial — différer la fusion.** Deux scénarios de travail en troupe perdent une modification malgré des réponses HTTP 200. Les 97 tests existants réussissent. Ils ne reproduisent pas ces scénarios concurrents.

## Deux anomalies bloquantes observées avant correction

### 1. Une fiche ancienne peut effacer une distribution récente

**Reproduit avec le stockage local isolé.** Ouvrir la même pièce dans deux sessions A et B. En A, attribuer LUCE à Jo et enregistrer. Vérifier par lecture que Jo est bien affecté. En B, modifier seulement une voix depuis la fiche restée ouverte. Le second PUT renvoie 200 et la lecture suivante donne `assignments: {}`. Le test a rejoué les requêtes des deux clients directement sur le gestionnaire HTTP.

La fiche envoie la pièce chargée initialement dans `public/js/app.js` (vers 275). L’éditeur de personnages fait de même (415). Dans `server/api.js` (54–59, 135–151), les anciennes valeurs explicites remplacent les nouvelles. La relecture dans `pageDistribution` réduit la fenêtre de conflit mais ne protège pas deux modifications de distribution.

**Correction proposée.** Limiter chaque écriture aux champs modifiés et vérifier la version de la pièce au moment de l’écriture. Si deux clients modifient la même donnée, signaler le conflit et conserver le brouillon. Une relecture seule laisse une fenêtre entre lecture et sauvegarde.

**Critère de sortie.** Automatiser les deux ordres de sauvegarde sur disque et avec l’émulateur Netlify. Voix, rôles, interprètes supplémentaires et noms doivent survivre aux modifications indépendantes. Deux changements incompatibles doivent être signalés.

### 2. Deux corrections de texte simultanées peuvent se remplacer

**Reproduit sur disque.** Créer une pièce avec deux répliques de LUCE, « Oui. » et « Non. ». Envoyer simultanément deux PATCH sur `/api/plays/{id}/texte`, l’un pour la ligne 0, l’autre pour la ligne 1. Les deux réponses indiquent 200. Dans l’essai, seule la ligne 1 figurait dans `options.edits` après relecture. L’ordre d’arrivée peut changer le résultat.

Dans `server/api.js`, la lecture de la pièce précède la construction de la copie des corrections et la réécriture complète. Le renommage dans `server/stores.js` protège un fichier partiellement écrit, mais ne coordonne pas deux cycles de lecture et d’écriture.

**Correction proposée.** Utiliser une écriture conditionnelle, relire et réappliquer les corrections indépendantes en cas de conflit. Prévoir une coordination équivalente sur disque. Pour une même ligne, demander une résolution si sa valeur a changé. Vérifier également la concurrence entre correction, sauvegarde globale et suppression.

**Critère de sortie.** Un test synchronise les deux lectures avant les écritures. Après deux succès, les deux corrections sont présentes. Une pièce supprimée ne réapparaît pas à la suite d’une écriture tardive.

## Autres constats par priorité

Les points suivants proviennent de la lecture du code. Leur impact en production reste à mesurer.

| Priorité | Parcours et constat | Action et vérification |
| --- | --- | --- |
| Haute | Une voix en échec est exclue des tâches pendant 24 h. Le serveur peut annoncer `pret` alors que le lecteur ne trouve pas le son. Au démarrage, l’écran affiche encore une préparation en cours et masque Réessayer. La qualité réduite reste proposée. Voir `server/voix.js` 12–23, `public/js/ecrans.js` 58–72 et `public/js/repetition.js` 520–540. | Distinguer une file vide d’un son disponible. Simuler une première voix en échec, vérifier l’explication, la reprise et le mode réduit. Vérifier aussi les réponses HTTP non réussies de la file dans `netlify/functions/api.js`. |
| Haute | Une sauvegarde de pièce écrit le contenu puis le titre séparément. Si la seconde écriture échoue, une création peut être absente de la liste malgré un contenu enregistré. Voir `server/api.js`, fonction `save`. | Simuler une interruption entre les deux écritures. Prévoir une reprise idempotente et une réconciliation de la liste. |
| Moyenne | La validation de `ignore`, `merge` et `voices` se limite à des valeurs de repli dans `readPlay`. Le parseur et les éditeurs attendent des types précis. | Vérifier les structures avant sauvegarde, garder la compatibilité avec les champs omis et tester la conservation de la dernière pièce valide après refus. |
| Moyenne | La limite de taille est contrôlée après mise en mémoire du corps quand la taille annoncée est absente. Le serveur local collecte déjà tous les fragments. Les corrections suivent un autre chemin de lecture. Voir `server/dev.js` et `server/api.js`. | Compter les octets pendant la lecture et tester les limites avec et sans taille annoncée. |
| Moyenne | Le rendu de la distribution reconstruit les boutons après chaque sélection. La modale de répétition reconstruit les badges après validation. Le contrôle ayant le focus disparaît. Voir `public/js/distribution.js`, fonction `draw`, et `public/js/repetition.js`, fonction `refreshActorBadges`. | Restaurer le focus sur le rôle et le comédien concernés. Tester Tab, Entrée, Échap et retour du focus au clavier. |
| Moyenne | Une navigation rapide peut laisser une vue asynchrone obsolète installer son propre nettoyage avant le contrôle de `drawing` dans `public/js/app.js`. Une répétition crée des écouteurs, une minuterie et un suivi des voix. | Retarder artificiellement la réponse audio, quitter la page, vérifier que les écouteurs et appels périodiques cessent. Associer le nettoyage à chaque vue et fermer les vues périmées. |
| Basse | Le README ne décrit pas les distributions multiples, la portée des remplacements ni le parcours PDF/OCR. | Documenter les données partagées et celles perdues au rechargement. |

## Périmètre du mode hybride

Le changement temporaire modifie les badges. Le moteur de répétition continue à suivre le personnage choisi, via `isMine` et `roleId`. Les enregistrements restent attachés à la réplique. Les statistiques représentent le texte potentiel de chaque interprète. Ce comportement est cohérent avec le périmètre annoncé. Le préciser dans la recette évitera de confondre remplacement visuel et changement de rôle écouté.

## Vérifications réalisées

- `npm run build` a préparé les bibliothèques OCR. Contrôle de syntaxe des modules client, serveur, fonctions Netlify, scripts et tests avec `node --check`.
- `npm test` a exécuté 97 tests, tous réussis, aucun ignoré, émulateur Netlify compris. La suite couvre notamment le parseur, les acteurs, les corrections, le moteur, le suivi, les voix et des cas PDF/OCR.
- Chromium sans interface, serveur local et données isolées. Pièce fictive créée via l’API, deux comédiens, un rôle et deux répliques. La distribution affiche un seul rôle attribué et deux répliques par personne. Aucune largeur excédentaire du document mesurée à 360 et 1280 pixels sur cet exemple.
- Ouverture de la modale dans Chromium, remplacement de Jo par Lou sur la scène, vérification des deux badges puis rechargement. Jo redevient l’interprète des deux répliques. Interaction pilotée par le DOM, sans geste tactile réel.
- Deux essais supplémentaires sur le gestionnaire HTTP avec stockage temporaire ont reproduit les pertes décrites plus haut. Ces essais ponctuels restent à intégrer à la suite de tests.

## Recette proposée lors de l’audit initial

1. Rejouer les deux conflits sur l’émulateur Netlify puis en préproduction avec deux appareils. Vérifier la récupération après coupure réseau et l’absence de doublons après nouvelle tentative.
2. Tester une répétition réelle avec micro autorisé puis refusé, silence, souffleur, interruption, reprise, enregistrement et écoute sur un deuxième appareil. Vérifier Firefox et les navigateurs mobiles, avec clavier et lecteur d’écran.
3. Importer des fichiers représentatifs TXT, DOCX et PDF scannés, contrôler les corrections, les fusions et les attributions avant et après sauvegarde. Mesurer attente et mémoire sur une longue pièce.
4. Valider en préproduction la génération vocale réelle, la reprise de travaux, les quotas, le stockage et la restauration. Le build local et les tests émulés ne certifient pas le déploiement.

L’audit couvre le code local et les essais décrits. Aucun accès aux données de production, aucun déploiement, aucune fusion. Les essais ponctuels n’évaluent ni les performances en charge ni la configuration effective du service distant.
