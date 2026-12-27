# PERF-02 — Remplacements d’interprètes en répétition

27 décembre 2026 · Branche active `develop` · HEAD `7e794d2ffd90f2ac51847c686cfd9bbd35858f90`

**Décision proposée — trois critères sur quatre sont satisfaits.** Sur 2 000 répliques et 50 comédiens, la validation individuelle passe de **138,8 à 57,2 ms** en médiane sur la matrice, soit **81,6 ms économisées, 58,8 % et un facteur 2,43**. Un seul conteneur est reconstruit. Le délai jusqu’au rendu estimé passe de 182,1 à 87,4 ms. Le seuil de 30 ms reste hors d’atteinte dans les deux séries à cette taille.

| Critère | Verdict | Preuve |
|---|---|---|
| Médiane individuelle < 30 ms | **Non** | 7,3 et 15,7 ms à 100 et 500 lignes, puis 31,0 et 57,2 ms à 1 000 et 2 000. Le seuil s’applique à la validation complète comme dans l’audit. |
| Au plus une ligne reconstruite | **Oui** | Maximum observé de 1 sur les quatre tailles, y compris réplique partagée et réinitialisation individuelle. |
| Aucun échec automatisé | **Oui** | npm run validate sur chaque copie, syntaxe et build OCR réussis, 102/102 tests par version. |
| Aucune régression fonctionnelle observée | **Oui, dans le périmètre testé** | Contrôles de navigation clavier, des badges et des données réussis dans les deux versions. Lecture effective et micro hors périmètre. |

## Comparaison avec la référence historique

L’audit est absent de l’arbre de travail sur develop. Lecture via `git show perf/application-optimization:PERFORMANCE-AUDIT.md`, rapport du commit 97c8e64 sur la base 9f4537b. Le code de public/js est identique entre cette base et HEAD. Le candidat contient uniquement la modification locale de public/js/repetition.js, SHA-256 `f9571d75e43342050ecc76ee0133d896839065db53c4b00f7d5bc6cb0e2a4191`.

**Série de contrôle** avec la pièce originale de l’audit, une scène sans réplique collective. Vingt ouvertures par version après un cycle d’échauffement, en alternance. Attendre le premier badge puis 70 ms, ouvrir le sélecteur, forcer la mise en page, sélectionner le second interprète et valider dans la même tâche. Retour à la liste après 35 ms. Aucun observateur de mutations dans cette série. Chronométrage jusqu’à lecture de offsetHeight.

| Validation individuelle à 2 000/50 | Médiane | p95 | Min | Max |
|---|---:|---:|---:|---:|
| Audit initial |275,6|335,9|246,4|373,3|
| HEAD rejoué |137,6|161,2|122,4|172,5|
| Local rejoué |57,1|75,4|52,6|115,9|

Le gain de cette série est de **80,6 ms, 58,6 %, ×2,41** sur les valeurs non arrondies. HEAD est déjà environ 50 % plus rapide que la mesure historique de 275,6 ms arrondie à 276. Cet écart préexiste à PERF-02. Le parcours d’origine suivait la matrice complète, avec cinq départs depuis la distribution et quinze depuis la liste, et un défilement au premier cycle. Ici, les contextes sont dédiés, les cycles alternés, le départ se fait depuis l’accueil puis la liste. État de chauffe, charge CPU et ordonnancement ne sont pas contrôlés entre campagnes. Aucune cause unique démontrée. Seule la comparaison contemporaine permet d’attribuer un gain au changement local.

## Protocole reproductible

- Extraire deux archives Git de HEAD dans des répertoires temporaires neufs. Copier le seul fichier modifié dans la seconde copie. Lier les dépendances existantes et exécuter `npm run validate` dans chacune. Deux instances distinctes de server/dev.js sur 127.0.0.1, stockages temporaires vierges. Chromium 159.0.8154.58 sans interface, Playwright Core fourni avec l’éditeur, Node 20.20.2, 1 280 × 720, sans bridage ajouté. Un contexte par version, exécutions séquentielles, aucune donnée de production.
- Même générateur que l’audit. Comédien j nommé Jo j, identifiant décimal sur 36 positions, couleur j modulo 5. Rôle ROLE suivi de deux lettres en base 26 depuis AA, principal j, suppléant (j+1) modulo A. Ligne i depuis zéro, rôle i modulo A puis « - Le vent se lève et la nuit approche. Numéro i. ». Création par api.create, rôle suivi roleaa. Simuler POST voix prêt sans manquante, GET audio vide réel.
- Matrice enrichie avec quatre quarts égaux, deux actes de deux scènes numérotées 1 et 2. Deuxième réplique attribuée à ROLEAA ET ROLEAB. Vérifier les nombres d’actes, scènes, répliques et duos par parsePlay. Tailles N/A de 100/10, 500/20, 1 000/20 et 2 000/50. Même vue conservée par taille. Laisser 100 ms après apparition du premier badge.
- Un bloc complet d’échauffement exclu par taille et version, puis 20 paires de blocs dans l’ordre HEAD/local aux indices pairs et local/HEAD aux impairs. Dix validations par bloc, soit **1 600 mesures**. Changer ROLEAA sur la première ligne, sa scène puis la session, ensuite sur le duo, enfin sélectionner le principal déjà affiché en première ligne. Chaque action est immédiatement suivie de sa réinitialisation (RAZ). L’ordre interne reste fixe. La scène et la session visent uniquement les interventions du rôle cible.
- Clic DOM sur le badge, lecture de offsetHeight, choix des listes puis nouvelle tâche via setTimeout(0) avant le clic de validation. Chronomètre performance.now du clic au retour synchrone, puis jusqu’à lecture forcée de document.body.offsetHeight. Le premier temps comprend le travail natif synchrone du navigateur. Les compteurs de script sont isolés dans la sonde CDP plus bas. Ouverture de la modale exclue. Délai de rendu approché par le second callback requestAnimationFrame après le clic. Il laisse une occasion de peindre et inclut le traitement des mesures. Il ne prouve pas l’instant de présentation physique.
- MutationObserver sur body et sa descendance, attributs, texte et enfants. Compter les enregistrements synchrones par takeRecords après layout et les cibles distinctes childList de classe actor-badges. Les mutations englobent la modale et la notification, hors suppression asynchrone du dialogue et opérations sur arbres détachés. PerformanceObserver longtask, durée strictement supérieure à 50 ms recoupant la fenêtre clic–second callback, relevé 5 ms après. Plusieurs tâches possibles par validation et livraison tardive possible. Comptages de fenêtres, sans attribution exclusive au code des badges.
- Dans les tableaux chronométrés, ordre **médiane / p95 / minimum / maximum**, en ms. Médiane des deux valeurs centrales et p95 au rang 19 sur 20. Gains calculés avant arrondi, différence des médianes, différence divisée par HEAD, puis HEAD divisé par local. Une seule campagne par protocole, pas d’intervalle de confiance.

## Validation complète, mise en page incluse

| N | Action | HEAD | Local | Gain ms | Gain relatif | Facteur |
|---:|---|---:|---:|---:|---:|---:|
| 100 | ligne | 10,6 / 26,9 / 6,7 / 30,5 | 7,3 / 13,1 / 4,1 / 16,7 | 3,3 | 30,8 % | 1,45× |
| 100 | RAZ ligne | 9,5 / 19,1 / 5,8 / 22,1 | 6,1 / 13,4 / 3,5 / 19,8 | 3,4 | 36,3 % | 1,57× |
| 100 | scène | 8,9 / 21,3 / 6,2 / 29,3 | 6,6 / 11,9 / 3,7 / 12,3 | 2,3 | 25,7 % | 1,35× |
| 100 | RAZ scène | 8,8 / 23,0 / 6,1 / 23,1 | 7,8 / 17,1 / 3,5 / 19,1 | 1,0 | 11,4 % | 1,13× |
| 100 | session | 11,1 / 26,6 / 7,2 / 33,6 | 7,3 / 16,4 / 4,2 / 23,7 | 3,8 | 33,8 % | 1,51× |
| 100 | RAZ session | 10,1 / 22,8 / 6,8 / 28,0 | 6,0 / 8,7 / 3,7 / 9,1 | 4,1 | 40,6 % | 1,68× |
| 100 | partagée | 9,4 / 19,1 / 6,8 / 22,5 | 5,8 / 10,6 / 3,6 / 16,9 | 3,5 | 37,4 % | 1,60× |
| 100 | RAZ partagée | 10,7 / 21,9 / 6,6 / 25,2 | 7,1 / 9,1 / 3,5 / 10,3 | 3,6 | 33,6 % | 1,51× |
| 100 | identique | 8,5 / 13,9 / 6,1 / 17,5 | 5,7 / 10,9 / 3,2 / 14,4 | 2,8 | 32,9 % | 1,49× |
| 100 | RAZ identique | 9,7 / 17,5 / 6,3 / 18,9 | 6,2 / 10,6 / 3,3 / 12,7 | 3,4 | 35,6 % | 1,55× |
| 500 | ligne | 34,2 / 60,4 / 30,9 / 67,0 | 15,7 / 19,0 / 14,4 / 19,3 | 18,5 | 54,0 % | 2,18× |
| 500 | RAZ ligne | 36,2 / 68,1 / 30,9 / 80,5 | 15,6 / 18,9 / 14,0 / 34,0 | 20,6 | 56,9 % | 2,32× |
| 500 | scène | 33,6 / 72,6 / 31,4 / 85,1 | 16,5 / 34,9 / 15,5 / 35,4 | 17,1 | 51,0 % | 2,04× |
| 500 | RAZ scène | 33,0 / 54,5 / 31,3 / 77,2 | 16,6 / 19,8 / 14,9 / 37,7 | 16,4 | 49,6 % | 1,98× |
| 500 | session | 32,5 / 36,8 / 31,0 / 44,8 | 18,1 / 19,8 / 16,0 / 32,6 | 14,4 | 44,3 % | 1,80× |
| 500 | RAZ session | 33,1 / 48,4 / 31,3 / 61,1 | 17,8 / 33,3 / 15,9 / 41,4 | 15,2 | 46,1 % | 1,86× |
| 500 | partagée | 33,4 / 48,3 / 31,0 / 61,3 | 15,7 / 29,6 / 13,6 / 33,7 | 17,7 | 53,1 % | 2,13× |
| 500 | RAZ partagée | 33,7 / 55,1 / 30,7 / 56,7 | 15,5 / 19,1 / 14,4 / 28,2 | 18,2 | 54,0 % | 2,17× |
| 500 | identique | 33,1 / 43,4 / 30,2 / 61,9 | 15,1 / 36,0 / 14,1 / 43,0 | 17,9 | 54,3 % | 2,19× |
| 500 | RAZ identique | 33,6 / 53,8 / 30,7 / 58,4 | 15,4 / 18,2 / 14,3 / 27,5 | 18,2 | 54,0 % | 2,17× |
| 1000 | ligne | 66,8 / 96,5 / 62,5 / 147,9 | 31,0 / 58,1 / 28,9 / 60,7 | 35,8 | 53,6 % | 2,15× |
| 1000 | RAZ ligne | 65,9 / 76,7 / 62,6 / 87,6 | 30,8 / 60,6 / 29,8 / 61,2 | 35,1 | 53,2 % | 2,14× |
| 1000 | scène | 66,4 / 76,2 / 62,2 / 77,5 | 32,9 / 48,8 / 30,0 / 80,9 | 33,5 | 50,5 % | 2,02× |
| 1000 | RAZ scène | 68,1 / 105,0 / 61,8 / 152,1 | 33,3 / 62,9 / 30,9 / 66,8 | 34,8 | 51,1 % | 2,05× |
| 1000 | session | 66,6 / 91,3 / 62,0 / 122,9 | 33,9 / 45,4 / 32,4 / 53,9 | 32,6 | 49,0 % | 1,96× |
| 1000 | RAZ session | 65,8 / 78,4 / 62,8 / 93,2 | 34,2 / 70,9 / 32,3 / 74,3 | 31,6 | 47,9 % | 1,92× |
| 1000 | partagée | 68,8 / 80,2 / 63,9 / 94,7 | 30,5 / 38,6 / 28,9 / 46,7 | 38,2 | 55,6 % | 2,25× |
| 1000 | RAZ partagée | 65,9 / 77,2 / 63,8 / 96,0 | 30,7 / 56,1 / 28,7 / 65,3 | 35,1 | 53,4 % | 2,14× |
| 1000 | identique | 64,6 / 115,4 / 61,6 / 162,6 | 30,8 / 61,4 / 29,0 / 70,2 | 33,8 | 52,4 % | 2,10× |
| 1000 | RAZ identique | 65,1 / 78,8 / 62,9 / 92,0 | 30,5 / 34,3 / 28,8 / 50,7 | 34,6 | 53,1 % | 2,13× |
| 2000 | ligne | 138,8 / 164,3 / 127,1 / 170,5 | 57,2 / 112,2 / 54,7 / 115,0 | 81,6 | 58,8 % | 2,43× |
| 2000 | RAZ ligne | 137,0 / 183,5 / 125,2 / 213,6 | 57,8 / 62,5 / 54,3 / 63,1 | 79,1 | 57,8 % | 2,37× |
| 2000 | scène | 133,4 / 169,9 / 128,6 / 205,2 | 59,1 / 80,1 / 55,4 / 138,7 | 74,3 | 55,7 % | 2,26× |
| 2000 | RAZ scène | 129,5 / 147,3 / 124,3 / 163,6 | 58,4 / 61,8 / 55,5 / 72,0 | 71,1 | 54,9 % | 2,22× |
| 2000 | session | 130,0 / 146,0 / 123,9 / 161,4 | 60,7 / 77,5 / 57,8 / 94,7 | 69,3 | 53,3 % | 2,14× |
| 2000 | RAZ session | 131,4 / 148,7 / 124,9 / 159,7 | 61,3 / 92,1 / 57,0 / 95,9 | 70,1 | 53,4 % | 2,15× |
| 2000 | partagée | 134,0 / 154,8 / 127,5 / 169,7 | 57,1 / 77,9 / 54,6 / 83,9 | 77,0 | 57,4 % | 2,35× |
| 2000 | RAZ partagée | 130,9 / 160,4 / 125,7 / 162,8 | 56,7 / 95,6 / 54,6 / 98,9 | 74,2 | 56,7 % | 2,31× |
| 2000 | identique | 130,8 / 162,6 / 124,2 / 170,2 | 55,9 / 71,6 / 53,8 / 98,0 | 74,8 | 57,2 % | 2,34× |
| 2000 | RAZ identique | 133,6 / 168,5 / 125,1 / 173,2 | 56,1 / 65,6 / 54,2 / 85,7 | 77,5 | 58,0 % | 2,38× |

Toutes les médianes avec layout diminuent. Le p95 individuel reste sensible aux pointes, notamment 112,2 ms à 2 000 lignes en local. À cette taille, on observe 21 tâches longues sur les 20 fenêtres individuelles locales contre 20 sur HEAD. Le gain de durée ne garantit donc pas la disparition des blocages.

## Décomposition du délai et travail DOM

Les quatre colonnes de temps utilisent le même ordre de statistiques. Les trois dernières indiquent **HEAD → local**. Conteneurs et mutations par action, valeur constante ou étendue observée. Tâches longues cumulées sur les 20 essais.

| N | Action | Clic synchrone HEAD | Clic synchrone local | Rendu estimé HEAD | Rendu estimé local | Conteneurs | Mutations | Tâches > 50 ms |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 100 | ligne | 7,7 / 19,1 / 4,4 / 22,7 | 7,2 / 12,9 / 4,0 / 16,5 | 39,8 / 49,9 / 13,3 / 97,3 | 33,4 / 46,2 / 19,1 / 51,7 | 100 → 1 | 103 → 4 | 0 → 0 |
| 100 | RAZ ligne | 7,1 / 14,3 / 3,7 / 17,0 | 6,0 / 13,4 / 3,5 / 19,6 | 40,4 / 72,8 / 16,6 / 95,9 | 40,7 / 51,0 / 17,0 / 60,8 | 100 → 1 | 103 → 4 | 0 → 0 |
| 100 | scène | 5,9 / 13,6 / 4,0 / 18,7 | 6,4 / 11,0 / 3,5 / 11,4 | 35,3 / 59,7 / 17,9 / 67,7 | 38,2 / 60,4 / 18,0 / 64,6 | 100 → 4 | 103 → 7 | 0 → 0 |
| 100 | RAZ scène | 6,5 / 17,4 / 3,9 / 18,2 | 7,5 / 16,3 / 3,2 / 18,4 | 33,0 / 72,9 / 16,8 / 86,9 | 40,2 / 47,9 / 11,8 / 56,6 | 100 → 4 | 103 → 7 | 0 → 0 |
| 100 | session | 8,0 / 15,3 / 4,9 / 24,8 | 6,8 / 15,3 / 3,8 / 22,0 | 35,2 / 59,4 / 17,5 / 81,6 | 32,8 / 61,5 / 16,1 / 65,5 | 100 → 11 | 103 → 14 | 0 → 0 |
| 100 | RAZ session | 6,6 / 14,0 / 4,4 / 20,6 | 5,6 / 7,9 / 3,3 / 8,5 | 38,3 / 59,6 / 17,9 / 71,7 | 30,1 / 62,0 / 16,4 / 63,3 | 100 → 11 | 103 → 14 | 0 → 0 |
| 100 | partagée | 6,3 / 14,3 / 4,7 / 15,2 | 5,8 / 10,6 / 3,5 / 16,7 | 36,0 / 59,0 / 16,6 / 64,4 | 34,2 / 68,0 / 18,6 / 72,6 | 100 → 1 | 103 → 4 | 0 → 0 |
| 100 | RAZ partagée | 8,0 / 14,4 / 4,3 / 18,4 | 7,1 / 9,0 / 3,5 / 10,2 | 33,4 / 51,3 / 15,9 / 60,9 | 31,9 / 62,6 / 16,5 / 67,9 | 100 → 1 | 103 → 4 | 0 → 0 |
| 100 | identique | 6,1 / 9,3 / 3,9 / 13,5 | 5,7 / 10,8 / 3,2 / 14,2 | 34,1 / 49,0 / 17,0 / 53,5 | 24,8 / 55,8 / 15,1 / 60,7 | 100 → 1 | 103 → 4 | 0 → 0 |
| 100 | RAZ identique | 7,1 / 11,1 / 4,2 / 11,6 | 6,2 / 10,6 / 3,3 / 12,6 | 37,0 / 63,4 / 18,3 / 93,5 | 37,3 / 48,8 / 17,2 / 64,1 | 100 → 1 | 103 → 4 | 0 → 0 |
| 500 | ligne | 20,1 / 38,8 / 18,2 / 42,5 | 15,6 / 18,6 / 14,3 / 19,1 | 46,0 / 96,0 / 41,7 / 97,1 | 34,5 / 57,6 / 22,4 / 59,6 | 500 → 1 | 503 → 4 | 3 → 0 |
| 500 | RAZ ligne | 20,8 / 52,6 / 18,2 / 57,2 | 15,5 / 18,8 / 13,9 / 33,8 | 60,9 / 98,4 / 42,5 / 102,1 | 34,9 / 56,9 / 21,8 / 69,3 | 500 → 1 | 503 → 4 | 7 → 0 |
| 500 | scène | 20,4 / 47,3 / 18,9 / 49,5 | 15,8 / 34,2 / 14,8 / 34,4 | 51,8 / 94,2 / 40,5 / 96,5 | 39,8 / 58,4 / 23,4 / 72,4 | 500 → 8 | 503 → 11 | 3 → 0 |
| 500 | RAZ scène | 19,8 / 37,1 / 18,3 / 46,1 | 16,1 / 19,3 / 14,3 / 36,8 | 48,6 / 76,8 / 40,9 / 91,7 | 35,9 / 47,1 / 23,6 / 58,1 | 500 → 8 | 503 → 11 | 3 → 0 |
| 500 | session | 19,7 / 21,4 / 18,7 / 32,8 | 16,9 / 18,5 / 14,7 / 31,4 | 47,8 / 64,6 / 40,0 / 107,0 | 36,8 / 58,0 / 28,2 / 59,7 | 500 → 26 | 503 → 29 | 0 → 0 |
| 500 | RAZ session | 19,8 / 35,3 / 18,9 / 47,4 | 16,6 / 31,8 / 14,8 / 39,7 | 46,3 / 64,9 / 40,6 / 91,8 | 36,6 / 62,3 / 24,6 / 75,5 | 500 → 26 | 503 → 29 | 1 → 0 |
| 500 | partagée | 20,5 / 33,3 / 18,7 / 48,0 | 15,6 / 29,5 / 13,5 / 33,6 | 56,7 / 74,5 / 41,6 / 83,5 | 33,9 / 45,5 / 20,5 / 64,8 | 500 → 1 | 503 → 4 | 1 → 0 |
| 500 | RAZ partagée | 20,6 / 29,1 / 18,6 / 33,9 | 15,4 / 19,1 / 14,4 / 28,1 | 49,3 / 71,9 / 41,5 / 81,1 | 33,7 / 57,8 / 21,7 / 65,5 | 500 → 1 | 503 → 4 | 2 → 0 |
| 500 | identique | 19,8 / 29,1 / 18,0 / 49,0 | 15,1 / 35,8 / 14,1 / 42,9 | 52,0 / 83,2 / 40,9 / 94,7 | 33,6 / 60,7 / 22,4 / 66,4 | 500 → 1 | 503 → 4 | 1 → 0 |
| 500 | RAZ identique | 20,3 / 36,0 / 18,2 / 41,7 | 15,3 / 18,0 / 14,2 / 27,4 | 45,9 / 76,8 / 41,2 / 86,6 | 33,9 / 61,5 / 22,3 / 63,9 | 500 → 1 | 503 → 4 | 2 → 0 |
| 1000 | ligne | 40,0 / 70,5 / 36,9 / 82,0 | 31,0 / 58,0 / 28,9 / 60,4 | 94,1 / 144,2 / 83,0 / 186,8 | 58,4 / 75,0 / 44,1 / 96,5 | 1000 → 1 | 1003 → 4 | 20 → 3 |
| 1000 | RAZ ligne | 39,3 / 41,6 / 36,8 / 61,8 | 30,8 / 60,6 / 29,7 / 61,2 | 99,2 / 138,2 / 82,8 / 166,4 | 52,8 / 80,7 / 44,0 / 85,6 | 1000 → 1 | 1003 → 4 | 21 → 4 |
| 1000 | scène | 40,3 / 44,7 / 37,3 / 49,6 | 31,8 / 47,2 / 28,8 / 78,6 | 94,9 / 104,2 / 83,7 / 119,5 | 56,1 / 71,4 / 44,4 / 99,8 | 1000 → 14 | 1003 → 17 | 20 → 1 |
| 1000 | RAZ scène | 41,0 / 78,9 / 36,9 / 86,3 | 32,1 / 61,3 / 29,9 / 65,7 | 97,9 / 128,9 / 82,9 / 171,7 | 62,6 / 77,4 / 44,9 / 84,7 | 1000 → 14 | 1003 → 17 | 20 → 4 |
| 1000 | session | 39,3 / 41,4 / 36,3 / 91,1 | 31,5 / 42,2 / 29,9 / 51,3 | 92,2 / 112,6 / 82,0 / 155,9 | 63,2 / 70,9 / 47,2 / 89,7 | 1000 → 51 | 1003 → 54 | 20 → 1 |
| 1000 | RAZ session | 39,7 / 47,8 / 37,6 / 60,1 | 31,8 / 68,3 / 30,1 / 70,5 | 96,3 / 132,9 / 82,8 / 135,4 | 64,3 / 89,3 / 47,5 / 98,3 | 1000 → 51 | 1003 → 54 | 20 → 3 |
| 1000 | partagée | 40,9 / 55,3 / 37,6 / 69,2 | 30,5 / 38,5 / 28,9 / 46,6 | 98,6 / 123,0 / 84,3 / 125,1 | 56,8 / 68,5 / 44,0 / 79,7 | 1000 → 1 | 1003 → 4 | 20 → 0 |
| 1000 | RAZ partagée | 39,4 / 48,2 / 37,1 / 67,4 | 30,7 / 56,0 / 28,6 / 65,2 | 99,8 / 130,8 / 83,7 / 143,2 | 56,4 / 110,3 / 42,4 / 117,6 | 1000 → 1 | 1003 → 4 | 20 → 2 |
| 1000 | identique | 38,8 / 88,3 / 36,3 / 107,7 | 30,7 / 61,3 / 28,9 / 70,2 | 95,7 / 134,8 / 81,3 / 191,1 | 53,1 / 91,3 / 43,1 / 95,6 | 1000 → 1 | 1003 → 4 | 20 → 2 |
| 1000 | RAZ identique | 38,2 / 44,3 / 37,0 / 51,0 | 30,4 / 34,2 / 28,7 / 50,6 | 97,6 / 112,6 / 82,1 / 137,0 | 55,4 / 66,4 / 42,4 / 94,9 | 1000 → 1 | 1003 → 4 | 20 → 0 |
| 2000 | ligne | 79,3 / 103,6 / 74,5 / 112,2 | 57,1 / 112,2 / 54,7 / 114,9 | 182,1 / 207,1 / 167,0 / 246,8 | 87,4 / 151,1 / 80,0 / 157,5 | 2000 → 1 | 2003 → 4 | 20 → 21 |
| 2000 | RAZ ligne | 79,4 / 101,1 / 74,6 / 109,8 | 57,8 / 62,5 / 54,2 / 63,0 | 183,9 / 243,6 / 162,8 / 256,8 | 90,9 / 104,6 / 78,5 / 126,3 | 2000 → 1 | 2003 → 4 | 22 → 20 |
| 2000 | scène | 79,6 / 96,8 / 74,9 / 107,1 | 57,6 / 74,2 / 54,2 / 137,5 | 177,8 / 227,8 / 166,8 / 274,3 | 89,9 / 130,6 / 80,9 / 165,8 | 2000 → 11 | 2003 → 14 | 21 → 20 |
| 2000 | RAZ scène | 77,2 / 79,5 / 73,8 / 82,1 | 57,1 / 60,5 / 54,0 / 70,9 | 172,6 / 206,4 / 161,9 / 208,4 | 88,9 / 97,3 / 80,4 / 102,1 | 2000 → 11 | 2003 → 14 | 20 → 20 |
| 2000 | session | 77,3 / 96,8 / 73,0 / 107,2 | 57,9 / 73,2 / 55,3 / 92,2 | 174,7 / 202,9 / 163,8 / 217,7 | 88,4 / 105,6 / 82,1 / 121,8 | 2000 → 41 | 2003 → 44 | 20 → 20 |
| 2000 | RAZ session | 77,6 / 86,3 / 72,5 / 87,1 | 58,9 / 90,1 / 54,7 / 93,7 | 173,2 / 204,4 / 161,8 / 213,5 | 91,3 / 137,5 / 84,5 / 139,7 | 2000 → 41 | 2003 → 44 | 20 → 21 |
| 2000 | partagée | 79,1 / 82,5 / 74,7 / 106,6 | 57,0 / 77,9 / 54,4 / 83,9 | 180,6 / 215,4 / 165,8 / 241,2 | 84,9 / 116,2 / 80,0 / 132,4 | 2000 → 1 | 2003 → 4 | 21 → 20 |
| 2000 | RAZ partagée | 77,1 / 105,8 / 73,3 / 106,4 | 56,6 / 95,6 / 54,5 / 98,8 | 176,5 / 204,3 / 161,1 / 221,6 | 84,1 / 126,0 / 79,7 / 126,9 | 2000 → 1 | 2003 → 4 | 20 → 20 |
| 2000 | identique | 76,6 / 107,3 / 73,6 / 115,5 | 55,8 / 71,4 / 53,7 / 97,9 | 173,7 / 206,9 / 161,0 / 226,1 | 86,8 / 106,9 / 78,5 / 122,4 | 2000 → 1 | 2003 → 4 | 20 → 20 |
| 2000 | RAZ identique | 77,9 / 108,9 / 72,0 / 118,6 | 56,1 / 65,4 / 54,1 / 85,6 | 171,4 / 227,9 / 162,0 / 229,6 | 85,2 / 101,4 / 80,0 / 122,8 | 2000 → 1 | 2003 → 4 | 20 → 20 |

**Écarts défavorables.** À 100 lignes, la médiane synchrone augmente sur scène et RAZ scène. Le délai de rendu médian augmente aussi pour ces deux actions et pour RAZ ligne et RAZ identique. Le plus grand de ces écarts de rendu concerne RAZ scène, de 33,0 à 40,2 ms. La dispersion et la cadence des frames ne permettent pas d’établir une régression systématique. Aucun recul de médiane de rendu sur les trois autres tailles.

**Sélection inchangée.** Un conteneur est encore reconstruit dans tous les essais locaux de sélection identique. Dans public/js/repetition.js, badgesForItem écrit `data-actor`, alors que refreshLine consulte `dataset.actorId`, correspondant à `data-actor-id`. Le test de non-changement échoue donc pour un identifiant présent. Ce défaut de filtrage explique le travail résiduel, y compris potentiellement pour les affectations masquées par une priorité supérieure. Aucun défaut de valeur affichée constaté. Le chemin ligne accède directement à items[n], la scène cherche ses bornes et la session balaie toujours tous les items.

## Sonde complémentaire sur la fermeture de la modale

À 2 000/50, pièce originale conservée ouverte, un bloc d’échauffement puis 20 paires alternées. Dans chaque bloc, Annuler puis Appliquer en basculant entre les deux acteurs. Attente de 35 ms après ouverture, différence des compteurs Chromium Performance.getMetrics avant et après le clic avec layout forcé. Ces compteurs couvrent la fenêtre CDP, éventuellement plus large que le clic. ScriptDuration mesure le travail de script rapporté par Chromium, sans isoler refreshActorBadges. Les statistiques des phases ne sont pas additives.

| Version | Action | Clic + layout | ScriptDuration | RecalcStyleDuration | LayoutDuration |
|---|---|---:|---:|---:|---:|
| HEAD | Annuler | 55,6 / 78,3 / 53,0 / 113,7 | 0,3 / 0,5 / 0,2 / 0,6 | 54,3 / 76,8 / 52,0 / 112,6 | 0,8 / 1,1 / 0,1 / 1,2 |
| HEAD | Appliquer | 127,9 / 162,8 / 118,7 / 167,4 | 18,0 / 30,4 / 16,6 / 36,4 | 75,9 / 93,2 / 72,0 / 107,1 | 32,4 / 49,4 / 29,2 / 51,2 |
| Local | Annuler | 55,8 / 72,6 / 52,1 / 85,2 | 0,3 / 0,4 / 0,2 / 0,4 | 54,5 / 72,3 / 51,0 / 83,8 | 0,9 / 1,2 / 0,1 / 1,4 |
| Local | Appliquer | 57,2 / 72,2 / 54,2 / 82,3 | 0,7 / 1,0 / 0,6 / 1,0 | 53,9 / 69,0 / 51,5 / 78,6 | 2,7 / 3,2 / 1,1 / 3,4 |

Le temps de script médian pour Appliquer descend de 18,0 à 0,7 ms. La fermeture sans remplacement prend déjà 55,8 ms en local, dont 54,5 ms de recalcul de styles en médiane. Le recalcul observé pour Appliquer est voisin, 53,9 ms. Le coût commun de fermeture et de restitution du focus est le principal candidat pour expliquer le seuil manqué. Cette sonde ne distingue pas la contribution propre de chaque opération native.

## Mémoire

Tas JS utilisé en octets, vue ouverte, Runtime.getHeapUsage après HeapProfiler.collectGarbage. Comparer fin d’échauffement et fin des vingt blocs. Les observateurs, les handles de test et la page restent actifs. Pas de mesure de RSS, du pic d’allocation ou de mémoire graphique.

| N | HEAD début | HEAD fin | Écart HEAD | Local début | Local fin | Écart local |
|---:|---:|---:|---:|---:|---:|---:|
| 100 | 2528776 | 2555744 | 26968 | 2493796 | 2552868 | 59072 |
| 500 | 3169756 | 3202060 | 32304 | 3113336 | 3134192 | 20856 |
| 1000 | 3789544 | 3811004 | 21460 | 3670756 | 3694104 | 23348 |
| 2000 | 4771108 | 4858644 | 87536 | 4664336 | 4693144 | 28808 |

Les deux versions finissent avec un tas légèrement supérieur. Deux points par série ne permettent pas de conclure à une fuite ou à une économie durable.

## Contrôles fonctionnels

À chaque validation de la matrice, vérification du focus sur le bouton du rôle, du marqueur de remplacement, du texte de ROLEAB sur le duo et des commandes de lecture masquées. Après chaque série, égalité JSON de la pièce avec la réponse de création. Aucun échec ni erreur de page relevé.

En complément, scénario Playwright clavier distinct sur 100 lignes, 10 acteurs, deux actes avec chacun une scène 1 et trois suppléants pour ROLEAA. Quinze validations par version. Entrée sur le badge, choix par selectOption, Espace sur Appliquer ou Réinitialiser. Après chaque étape, comparaison des identités sur toutes les lignes avec les valeurs attendues, du bouton actif et de la position de lecture. Relecture de la pièce, comparaison de actorStats, assignVoices et planLines avec l’état initial.

| Vérification | Résultat dans les deux versions |
|---|---|
| Priorité ligne > scène > session > distribution | Conforme. Jo 1 en session, Jo 2 en première scène, Jo 3 sur le duo. Retraits successifs rétablissant Jo 2, Jo 1 puis Jo 0. |
| Autres personnages et duo | Conforme. ROLEAB et les rôles hors cible conservent leurs interprètes. |
| Même numéro de scène, périmètres indépendants | Conforme. Remplacement séparé en acte II, changement de session et retrait en acte I sans écraser les autres choix prioritaires. |
| Focus et lecture | Focus rendu au bouton de ROLEAA, ligne active stable et commandes de lecture masquées. Aucun démarrage observé, médias absents et disponibilité simulée. |
| Distribution, statistiques et voix | Pièce persistée, statistiques, affectations vocales et plan de synthèse identiques après chaque étape. Aucune vérification acoustique. |

**Conclusion.** PERF-02 réduit fortement les reconstructions et le temps de validation. Le critère de 30 ms reste non satisfait sur les deux plus grandes tailles. L’écart entre attribut et propriété explique une reconstruction évitable lors d’une sélection identique. Aucun correctif appliqué, aucune dépendance modifiée, aucun commit ni changement de branche.

---

## Contre-mesure après correction de data-actor-id — 27 décembre 2026

**Cette section actualise le verdict précédent pour 2 000 répliques et 50 comédiens uniquement.** Le défaut de filtrage est corrigé. Dans les 20 sélections identiques et les 20 réinitialisations sans changement effectif, le bouton et son badge gardent leur identité DOM. Aucun conteneur de badges n’est reconstruit. Pour un véritable changement individuel, un seul conteneur est reconstruit. **La médiane reste supérieure à 30 ms** avec 54,2 ms pour le remplacement et 53,0 ms même lorsque le choix reste identique.

### Conditions et comparaison

Branche active `perf/application-optimization`, base `5c4ba9baa547547d31ee127aaf3e70d582aca46e`, copie locale de repetition.js de SHA-256 `eed2a758c7d390d6e5ac3fa916cc753671e9b9ac0320227cc06896130b60344b`. La comparaison des dossiers public/js avec la copie locale précédente isole un seul changement, `data-actor` devient `data-actor-id`, lu par `dataset.actorId`. Les résultats historiques ci-dessus restent inchangés.

Même matrice enrichie à quatre scènes et un duo, Chromium 159.0.8154.58 sans interface, Playwright, Node 20.20.2, 1 280 × 720, serveur local et stockage temporaire isolé, état vocal simulé. Un bloc d’échauffement exclu, puis 20 blocs de dix validations dans l’ordre du tableau. **200 validations chronométrées** sur la seule copie corrigée. Référence historique de la colonne Local, sans nouvelle alternance entre versions. Les différences de quelques millisecondes peuvent refléter la variabilité de la machine. La conservation des nœuds fournit une preuve directe de l’effet de la correction.

Durées en ms, dans l’ordre **médiane / p95 / minimum / maximum**, p95 au rang 19. Gain calculé avant arrondi, positif si la nouvelle médiane est inférieure. Les tâches longues sont les entrées de durée strictement supérieure à 50 ms recoupant la fenêtre du clic au deuxième callback requestAnimationFrame, comme précédemment. La durée entière de la tâche est retenue par Chromium avec une précision différente du chronomètre JS.

| Action | Ancienne médiane | Validation corrigée avec layout | Gain médian (ms) | Tâches longues avant → après | Essais touchés sur 20 |
|---|---:|---:|---:|---:|---:|
| Ligne | 57,2 | 54,2 / 93,2 / 52,0 / 105,2 | 2,9 | 21 → 20 | 20 |
| RAZ ligne | 57,8 | 53,6 / 58,4 / 51,1 / 63,5 | 4,2 | 20 → 20 | 20 |
| Scène | 59,1 | 55,3 / 59,5 / 52,8 / 113,0 | 3,8 | 20 → 20 | 20 |
| RAZ scène | 58,4 | 55,7 / 58,7 / 52,9 / 67,8 | 2,7 | 20 → 20 | 20 |
| Session | 60,7 | 57,3 / 59,8 / 54,1 / 60,2 | 3,4 | 20 → 20 | 20 |
| RAZ session | 61,3 | 57,2 / 110,5 / 54,6 / 114,5 | 4,0 | 21 → 20 | 20 |
| Partagée | 57,1 | 55,0 / 56,7 / 51,4 / 73,6 | 2,1 | 20 → 20 | 20 |
| RAZ partagée | 56,7 | 54,0 / 73,9 / 51,1 / 92,1 | 2,7 | 20 → 20 | 20 |
| Identique | 55,9 | 53,0 / 84,3 / 50,2 / 111,3 | 2,9 | 20 → 18 | 18 |
| RAZ identique | 56,1 | 52,5 / 82,6 / 50,8 / 97,4 | 3,6 | 20 → 19 | 19 |

Le p95 de la sélection identique augmente de 71,6 à 84,3 ms malgré le gain médian. Le p95 de la RAZ de session augmente aussi, de 92,1 à 110,5 ms. Avec 20 essais, ces écarts de queue restent sensibles à quelques valeurs. Le nombre de tâches longues passe de 202 à 197 sur les 200 fenêtres. Les 20 remplacements individuels et les 20 réinitialisations de ligne comportent encore chacun une tâche longue.

### Travail synchrone et rendu

Les deux durées incluent les opérations natives du navigateur. Le double requestAnimationFrame est une approximation du rendu, sans mesure de présentation physique. Les deux dernières colonnes donnent les comptes synchrones par validation, constants sur les 20 essais de chaque série.

| Action | Clic synchrone corrigé | Rendu estimé corrigé | Conteneurs avant → après | Mutations avant → après |
|---|---:|---:|---:|---:|
| Ligne | 54,1 / 93,0 / 52,0 / 105,1 | 90,0 / 154,6 / 76,8 / 155,5 | 1 → 1 | 4 → 4 |
| RAZ ligne | 53,5 / 58,2 / 51,0 / 63,5 | 86,8 / 95,9 / 77,2 / 99,2 | 1 → 1 | 4 → 4 |
| Scène | 54,0 / 57,4 / 51,2 / 110,8 | 87,6 / 140,0 / 77,8 / 169,3 | 11 → 11 | 14 → 14 |
| RAZ scène | 54,3 / 57,2 / 51,5 / 65,4 | 84,7 / 100,2 / 78,6 / 106,7 | 11 → 11 | 14 → 14 |
| Session | 54,9 / 56,7 / 51,6 / 57,4 | 85,8 / 101,6 / 79,6 / 107,2 | 41 → 41 | 44 → 44 |
| RAZ session | 55,0 / 107,8 / 52,0 / 109,4 | 89,2 / 136,1 / 80,8 / 156,2 | 41 → 41 | 44 → 44 |
| Partagée | 54,8 / 56,6 / 51,4 / 73,5 | 88,1 / 100,2 / 76,4 / 103,0 | 1 → 1 | 4 → 4 |
| RAZ partagée | 54,0 / 73,9 / 51,0 / 92,0 | 83,6 / 99,4 / 76,7 / 116,5 | 1 → 1 | 4 → 4 |
| Identique | 52,9 / 84,1 / 50,1 / 110,9 | 87,1 / 124,3 / 75,4 / 152,2 | 1 → 0 | 4 → 3 |
| RAZ identique | 52,3 / 82,5 / 50,7 / 97,3 | 82,7 / 117,3 / 76,6 / 128,1 | 1 → 0 | 4 → 3 |

Le contrôle d’identité compare les références du bouton et du badge avant et après le clic. Pour un choix identique, les trois mutations restantes concernent la désactivation du bouton de validation, le retrait de l’attribut open du dialogue et le contenu de #avis. La suppression différée du dialogue reste hors de ce compteur. L’absence de reconstruction concerne bien les badges. Le document dans son ensemble continue à évoluer.

### Où passent les millisecondes restantes ?

**Sonde clavier séparée, 80 actions mesurées.** Même pièce enrichie et nouvelle vue. Après un bloc d’échauffement, répéter 20 fois remplacement, réinitialisation de ligne, sélection identique puis Annuler. Entrée sur le premier badge, sélection du deuxième acteur pour le remplacement, focus sur le bouton souhaité, attente de 35 ms, activation par Espace. Contrôle du focus et de l’acteur après 45 ms. Les mesures de ce tableau sont des médianes en ms.

La sonde temporaire dans Chromium encadre les appels natifs close, focus et l’écriture de textContent sur #avis par des marques User Timing. La trace CDP associe UpdateLayoutTree et Layout au même thread pendant close. Les compteurs Performance.getMetrics couvrent une fenêtre plus large, de l’activation clavier à la lecture forcée de offsetHeight. L’instrumentation et la navigation clavier changent les temps absolus. Ne pas additionner ces colonnes ni les soustraire des mesures sans trace.

| Action | Gestion du clic | dialog.close() | Dont styles | Dont layout | focus() explicite | Texte de la notification | Styles CDP totaux | Layout CDP total | Script CDP |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Remplacement | 66,345 | 63,014 | 61,463 | 1,364 | 2,752 | 0,024 | 62,326 | 7,924 | 1,071 |
| RAZ ligne | 62,716 | 59,599 | 57,418 | 1,416 | 2,585 | 0,022 | 58,303 | 7,041 | 0,975 |
| Identique | 59,029 | 58,806 | 56,828 | 1,307 | 0,012 | 0,025 | 57,266 | 4,627 | 0,633 |
| Annuler | 61,303 | 61,197 | 59,571 | 1,320 | — | — | 59,865 | 3,335 | 0,514 |

- **Fermeture et styles.** Pendant le remplacement, 61,5 ms de mise à jour des styles se trouvent à l’intérieur des 63,0 ms de fermeture. Annuler seul prend 61,2 ms dans close, sans reconstruction de badge ni nouvelle notification. Le coût dominant commun est donc localisé dans la fermeture native du dialogue sur cette longue vue.
- **Focus.** Un premier événement focusin sur le badge survient pendant close. En cas de remplacement ou de RAZ effective, le bouton est ensuite recréé et reçoit une seconde fois le focus. Cet appel explicite coûte environ 2,8 ms pour le remplacement et 0,012 ms lorsque le bouton est conservé. La part propre au retour automatique du focus est incluse dans close et ne peut pas être séparée des styles par ces traces.
- **Notification.** L’écriture du texte prend environ 0,02 ms. Du début de cette écriture à la fin de la propagation du clic, la médiane reste sous 0,1 ms pour les trois validations. Le message est déjà présent après échauffement. La peinture de la notification est partagée avec celle du document et son coût isolé n’est pas mesuré.
- **Contrôles.** Le focus est sur le bon bouton après les 200 validations DOM et les 80 actions clavier. Acteur attendu et commandes de lecture masquées sur les 80 actions clavier. Pièce persistée identique en fin de chaque série, aucune erreur de page relevée. Seuls les benchmarks ciblés ont été rejoués. Les résultats npm run validate du rapport précédent restent historiques.

**Verdict actualisé.** Le contrôle de non-reconstruction est satisfait, le focus est conservé et le seuil médian de 30 ms reste dépassé. La fermeture de la modale mérite une investigation distincte. Aucune modification du code source effectuée.
