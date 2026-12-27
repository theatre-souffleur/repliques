# Tester Répliques de bout en bout

La suite exerce les dix parcours prioritaires sur une troupe fictive. Elle utilise l’interface de Répliques, le serveur HTTP local, les validations et les écritures conditionnelles de l’application. Les tests Node existants restent indépendants. Deux tests de non-régression couvrent la reprise en qualité réduite et l’accès tactile en fin de pièce.

## Démarrer

Utiliser Node 20 avec npm et le fichier de verrouillage du dépôt. La campagne locale a utilisé Node 20.20.2 et npm 10.8.2. Certaines dépendances Netlify existantes annoncent un moteur Node plus récent et npm émet des avertissements EBADENGINE. Le projet reste configuré pour Node 20. Playwright Test 1.59.1 est fixé dans les dépendances de développement.

```sh
npm ci
npx playwright install chromium
npm run validate
npm run test:e2e
```

Sous Linux, pour installer également les bibliothèques système, utiliser `npx playwright install --with-deps chromium` sur une machine autorisant cette opération. Pour les autres moteurs, lancer `npx playwright install firefox webkit`. Chromium mobile utilise le même téléchargement que Chromium bureau. Aucun modèle de voix ou serveur lancé manuellement n’est requis.

| Commande | Utilisation |
|---|---|
| `npm run test:e2e` | Chromium bureau, deux workers au maximum |
| `npm run test:e2e -- --grep "E2E-06 "` | Un seul parcours, espace final pour exclure 06b et 06c |
| `npm run test:e2e -- --workers=1 --repeat-each=3` | Diagnostic séquentiel des répétitions |
| `npm run test:e2e:headed` | Chromium avec fenêtre dans une session graphique |
| `npm run test:e2e:ui` | Interface Playwright, sélection des projets et des tests |
| `npx playwright test --project=firefox` | Firefox bureau |
| `npx playwright test --project=webkit` | WebKit bureau |
| `npx playwright test --project=mobile` | Chromium tactile, 390 × 844 |
| `npx playwright test --project=chromium --project=mobile` | Les deux projets de la matrice CI dans un seul processus Playwright local |
| `npx playwright test` | Les quatre projets configurés, avec les trois moteurs installés |
| `npm run test:e2e:report` | Dernier rapport HTML |

## Architecture et isolation

- `playwright.config.js` définit les quatre projets. Avec `fullyParallel: true`, les tests d’un même fichier peuvent aussi s’exécuter en parallèle. Chaque invocation utilise au maximum deux workers, sans nouvelle tentative automatique. En CI, `forbidOnly` interdit les tests exclusifs. Les trois projets de bureau excluent `mobile.spec.js`. Le projet mobile utilise Chromium avec écran tactile émulé et inclut ce fichier. Les délais sont de 45 s par test, 8 s par action, 12 s par navigation et 7 s par assertion par défaut.
- `tests/e2e/fixtures/test.js` fournit les fixtures de serveur, de contexte navigateur et de données. Playwright crée une instance par test. L’écoute sur 127.0.0.1 et le port 0 donnent un port libre réservé par le système. La fixture attend listening et vérifie GET /api/check avec le code fictif. Elle ne réutilise aucun processus et ne prend aucune URL de déploiement en entrée.
- Le stockage fileStore pointe vers un dossier repliques-e2e-* créé sous le répertoire temporaire système. Le bloc finally attend la fermeture du serveur et retire uniquement ce dossier. Une interruption brutale du processus peut empêcher ce nettoyage. Aucun accès aux pièces du répertoire .data n’est nécessaire. Le code de test est fourni par la fixture, sans lire TROUPE_CODE. Les contextes bloquent les requêtes vers une autre origine et les service workers. Les requêtes API de préparation ciblent le port attribué sans suivre de redirection.
- Le scénario concurrent crée deux contextes aux stockages navigateur indépendants, connectés au même serveur temporaire. Ses deux corrections compatibles sont lancées ensemble via Promise.all. L’ordre précis d’arrivée sur disque reste variable. Les tests Node de tests/concurrency.js complètent cette vérification en synchronisant les lectures.
- `fixtures/piece.js` contient *Les horloges du sel*, texte original de dix répliques avec deux actes, quatre scènes, quatre rôles dont GARDE 1, duo, TOUS, didascalies et longueurs variées. Les identifiants des comédiens sont fictifs. L’API prépare les pièces sauf pour la création manuelle. Les interactions métier passent par l’interface. Les valeurs attendues de statistiques sont explicites, sans appel au calculateur dans les tests.
- `ui.js` regroupe le vocabulaire partagé et les gestes. Les sélecteurs utilisent les rôles, libellés, textes et le champ de saisie. Le défilement dans la répétition place les outils au-dessus du panneau fixe avant un vrai clic. Sur un écran tactile, sélectionner la ligne fait apparaître ses outils. Le renommage est validé par Tab avant la fusion.
- Les fichiers spec sont groupés par écran. Catalogue regroupe accès, import manuel, personnages et suppression. Distribution couvre les comédiens et les rôles. Répétition couvre navigation, choix temporaires et texte. Concurrence et le contrôle tactile ont leurs propres fichiers. Chaque test repart de zéro.

### Modifications applicatives

Dans `server/dev.js`, createDevServer accepte le magasin, le code et la fonction de mise en file. Importer le module n’ouvre plus de port. L’entrée directe de npm run dev conserve le stockage habituel et la synthèse locale. Le serveur utilise son port effectif pour construire l’URL interne. Cette extraction permet de tester le vrai serveur sans variables d’environnement persistantes ou copie du routage.

Dans `public/js/repetition.js`, data-testid="ligne" rattache un texte à ses outils et à ses badges sans dépendre de la présentation. Le bouton courant expose aria-current="true", retiré du précédent. Cet état accessible permet aussi de vérifier la navigation et l’absence d’avancement sur un badge.

### Simulation des médias

La route vocale locale /voix répond avec un état incomplet, dix voix manquantes et zéro seconde annoncée. La mise en file de secours est désactivée. Les lectures de liste audio restent réelles et vides. Les requêtes métier utilisent le backend. Le navigateur reçoit un objet mediaDevices qui ne liste aucun appareil et rejette getUserMedia avec NotAllowedError. Le parcours nominal démarre sur « Minuit déjà ? » par Entrée, avant TOUS qui inclut LINA. Il peut ainsi commencer sans voix partenaire. Le parcours réduit vérifie le passage à l’écoute manuelle après refus. Aucun enregistrement ou échange de reconnaissance vocale réel n’est attendu.

## Matrice de couverture

C = Chromium bureau, F = Firefox, W = WebKit, M = Chromium mobile émulé. V = état vocal simulé et micro refusé si sollicités. Les résultats intègrent les vérifications effectuées après les deux correctifs décrits ci-dessous.

| ID | Fonctionnalité | Scénario | Navigateur | Statut | Simulation |
|---|---|---|---|---|---|
| E2E-01 | Accès | Sans code, mauvais code, code valide | C F W M | Réussi | Code fictif |
| E2E-02 | Import manuel | Saisie, aperçu, quatre personnages, dix répliques, validation unique et rechargement | C F W M | Réussi | V |
| E2E-03 | Personnages | Renommage, fusion, duo, conservation du texte et du casting | C F W M | Réussi | V |
| E2E-04 | Comédiens | Création, homonymes, renommage, couleur, retrait et attributions restantes | C F W M | Réussi | V |
| E2E-05 | Distribution | Principal, suppléants, retrait, statistiques, total sans doublon | C F W M | Réussi | V |
| E2E-06 | Répétition | Rôle, badge, refus du micro, navigation, pause, reprise et sortie | C F W M | Réussi | V |
| E2E-06b | Qualité réduite | Démarrage sans voix, pause et reprise effective | C F W M | Réussi | V |
| E2E-06c | Accès tactile | Toucher la fin de la pièce avec panneau de voix affiché | M | Réussi | V |
| E2E-07 | Remplacements | Priorités, scènes homonymes, duo, réinitialisations, focus et retour | C F W M | Réussi | V |
| E2E-08 | Corrections | Deux modifications, rechargement, restauration sélective | C F W M | Réussi | V |
| E2E-09 | Concurrence | Distribution et voix, corrections parallèles, HTTP 409, brouillon préservé | C F W M | Réussi | V, écriture de voix réelle |
| E2E-10 | Suppression | Annuler, confirmer et relire le catalogue | C F W M | Réussi | V |

## Diagnostic

Le terminal affiche le nom du projet et l’étape en défaut. Ouvrir le rapport dans playwright-report, puis le détail du test. Les captures et traces des échecs inattendus sont dans test-results. Une nouvelle exécution peut remplacer ces fichiers. Pour conserver une trace d’une reproduction isolée, utiliser par exemple les commandes suivantes.

```sh
npm run test:e2e -- --grep "E2E-09 " --trace on
npx playwright show-trace chemin/vers/trace.zip
```

Vérifier la chronologie des actions, le DOM avant et après le clic, les réponses HTTP et le contexte navigateur. Distinguer une cible cachée, une interaction non validée et un refus réel du serveur. Éviter les pauses arbitraires et les clics forcés.

## Campagne finale après BUG-01 et BUG-02 — 27 décembre 2026

Le rapport local `playwright-report/index.html` de 18 h 49 (heure de Paris) confirme **45 tests réussis sur 45 en 72,9 s**. Les résultats détaillés indiquent une seule tentative et le statut `passed` pour chaque test. Aucun test ignoré, instable ou en échec. La recherche dans `tests/` confirme qu’aucune annotation `test.fail` ne subsiste.

| Projet | Réussites | Contrôles de non-régression |
|---|---:|---|
| Chromium bureau | 11/11 | E2E-06b |
| Firefox bureau | 11/11 | E2E-06b |
| WebKit bureau | 11/11 | E2E-06b |
| Chromium mobile émulé | 12/12 | E2E-06b et E2E-06c |

La durée correspond à la campagne locale complète. La validation séparée `npm run validate` a également réussi avec 102 tests Node sur 102.

### Correctifs vérifiés

- **BUG-01 · E2E-06b** (`fa68b92`). Choisir LINA, sélectionner « Le port dort. », démarrer en qualité réduite, puis mettre en pause. Le bouton Reprendre doit être actif. Après activation, « À toi » et le bouton Pause doivent réapparaître.
- **BUG-02 · E2E-06c** (`bd7c16b`). Sur mobile, choisir LINA, attendre Réessayer et descendre au bas du document. Toucher « Minuit déjà ? » doit sélectionner cette réplique. Le test utilise `tap` sans forcer le geste. Dans `public/js/repetition.js`, un `ResizeObserver` mesure la hauteur du panneau fixe et se déconnecte à la fermeture de la vue. Dans `public/style.css`, l’espace sous le texte suit cette hauteur avec une marge de 1 rem.

## GitHub Actions — Chromium bureau et mobile en parallèle

La matrice est définie dans `.github/workflows/ci.yml`. Les résultats de la campagne locale ci-dessus ne confirment pas une exécution sur GitHub Actions.

Le workflow prévoit une exécution à chaque push, sur les demandes de fusion vers `main` ou `develop`, et sur déclenchement manuel. Le job `validate` lance `npm run validate`. Après sa réussite, `needs: validate` autorise les deux variantes de la matrice `project: [chromium, mobile]` à démarrer **en parallèle sur deux runners Ubuntu distincts**, selon les disponibilités. Avec `fail-fast: false`, un échec dans une variante laisse l’autre se terminer.

| Variante | Commande | Tests prévus | Artefact |
|---|---|---:|---|
| Chromium bureau | `npx playwright test --project=chromium` | 11 | `playwright-chromium` |
| Chromium mobile émulé | `npx playwright test --project=mobile` | 12 | `playwright-mobile` |

Chaque variante utilise Node 20 dans l’image `mcr.microsoft.com/playwright:v1.59.1-noble`, qui contient déjà Chromium et ses dépendances Linux. Le job exécute `npm ci`, puis `npm run build` avant les tests. Lors d’une mise à jour de `@playwright/test`, aligner la version de l’image sur celle du fichier de verrouillage. Chaque runner peut utiliser deux workers Playwright. Firefox et WebKit restent hors de la matrice CI.

La limite est de 15 minutes par job avec la permission `contents: read`. L’étape de publication utilise `if: always()` pour conserver sept jours les fichiers disponibles dans `playwright-report/` et `test-results/`, y compris en cas d’échec. Après téléchargement et décompression de l’artefact concerné, ouvrir le rapport avec `npx playwright show-report chemin/vers/playwright-report`.

## Limites de couverture

Restent à couvrir les fichiers TXT, DOCX et PDF réels, l’OCR, le presse-papiers système (le test manuel utilise fill), le micro autorisé, la reconnaissance, l’enregistrement, le souffleur, la synthèse ONNX et ses caches, les pannes réseau et les appareils physiques. Les mesures de performance, Netlify Functions et Blobs distants ne font pas partie de cette recette. Le succès local des projets ne certifie pas Safari, iOS, Android ou le service GitHub Actions.

## Campagne initiale du 27 décembre 2026, avant les correctifs

Sur la branche test/end-to-end, les validations avant et après intégration ont réussi avec 102 tests Node, sans échec ni test ignoré. Les onze scénarios Chromium bureau ont aussi été exécutés individuellement dans l’ordre inverse des identifiants. Le cas tactile a été reproduit séparément dans le projet mobile. Aucun retry automatique.

| Projet | Durée de la suite | Parcours réussis par passage | Défauts attendus | Erreurs inattendues |
|---|---:|---:|---|---:|
| Chromium bureau, trois passages consécutifs | 12,5 s / 13,1 s / 12,9 s | 10 | 06b | 0 |
| Firefox bureau | 26,6 s | 10 | 06b | 0 |
| WebKit bureau | 22,3 s | 10 | 06b | 0 |
| Chromium mobile | 14,6 s | 10 | 06b, 06c | 0 |

Les temps incluent l’exécution des cas en échec attendu. Ils dépendent de la charge locale et ne constituent pas un benchmark navigateur. Les dossiers temporaires ont disparu après exécution. Aucun worker ou navigateur de la suite n’est resté actif. Le serveur de développement préexistant a été laissé intact.
