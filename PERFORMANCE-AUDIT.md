# Répliques — audit de performance avant optimisation

27 décembre 2026 · `perf/application-optimization` · `9f4537bee7e33bacafe1a7dc05754d2ba60be46c`

## Synthèse exécutive

**La fonction Netlify de synthèse est bloquée sur cette révision.** `node --check netlify/functions/voix.js` échoue ligne 21 sur le bloc introduit par `iif` (Unexpected token « { »). Impossible de charger ce module tel quel. Le contrôle de `netlify/functions/api.js` passe. Ce constat local ne renseigne pas sur la version déployée. Le suivi dans AUDIT.md indiquait des contrôles syntaxiques réussis. Il faut les rejouer sur chaque révision.

**Le coût interactif majeur est le rendu de toute la pièce.** Sur 20 cycles à 2 000 répliques et 50 comédiens, ouvrir la répétition prend 512 ms en médiane et changer un interprète pour une seule ligne 276 ms. La vue contient 32 450 éléments. Les mesures après fermeture ne montrent pas d'accumulation continue de vues. La distribution a un autre facteur de coût, le nombre de couples rôle/comédien.

**La voix et l'OCR imposent une attente distincte.** Même avec les fichiers déjà présents, le premier MP3 local arrive après 3,41 s en médiane. Le lecteur attend jusqu'à cinq répliques partenaires. La préparation à distance, le transfert et la lecture ne sont pas inclus dans ces 3,41 s. Une page image mobilise aussi un moteur recréé à chaque import. Les listes audio intégrales et les recalculs côté serveur amplifient la charge pendant la préparation.

## Cadre et reproduction

- **Mesure** signifie durée, taille ou comptage observé localement. **Simulation** précise les entrées ou services artificiels. **Code** désigne un constat statique ou un calcul à partir des sources. Les **hypothèses** restent à vérifier. Les gains du plan sont des **estimations**, sans mesure après modification.
- Linux Mint 22.3, Intel Core Ultra 5 235U, mémoire système déclarée 15 807 052 Kio, Node 20.20.2, Chromium 159.0.8154.58 sans interface, Playwright Core 1.59.0-alpha-2026-02-20 fourni par l'éditeur, fenêtre 1280 × 720, sans bridage ajouté. PDF.js 4.10.38, Tesseract.js 6.0.1, fra 1.0.0, ONNX Runtime Node 1.31.1, lamejs 1.2.7, Blobs 11.1.13. Charge système, fréquence CPU et caches disque non contrôlés.
- Arbre Git propre au départ. Après lecture de README.md et AUDIT.md, extraire `git archive 9f4537b` dans un répertoire temporaire vide, y lier le dossier node_modules existant, garder le stockage vierge. Lancer `npm test` puis `npm run build` dans cette copie. **102/102 réussis**, aucun ignoré, 997 ms pour la suite Node. Premier essai restreint en échec sur netlify.test.js, relance avec ports locaux autorisés réussie. Build réussi, 13 fichiers OCR préparés. Le build exécute seulement prepare-ocr. Aucun test de production. Modèle local uniquement pour la mesure séparée de synthèse.
- Aucune copie de test de *La Clairière* identifiée dans Git. La fixture tests/piece.txt concerne *Le Phare éteint*. Aucune recherche dans les pièces privées. Pour reproduire les 12 jeux, croiser N = 100, 500, 1 000, 2 000 avec A = 10, 20, 50. Un rôle par comédien principal, un second interprète par rôle. A et le nombre de rôles varient ensemble. Il faut les faire varier séparément avant d'attribuer un effet à un seul facteur.
- Recette exacte du générateur temporaire, en pseudo-code. Indices à partir de zéro, lettres en base 26 avec AA = 0.

      titre = Test
      acteur[j] = {id: j décimal complété à gauche par des zéros sur 36 caractères,
                   name: "Jo " + j, color: j modulo 5}
      rôle[j] = "ROLE" + deux lettres majuscules de j
      assignments[minuscule(rôle[j])] = acteur[j].id
      alternates[minuscule(rôle[j])] = [acteur[(j+1) modulo A].id]
      texte = "ACTE I\nScène 1\n" + joindre par "\n", pour i de 0 à N−1,
              rôle[i modulo A] + "- Le vent se lève et la nuit approche. Numéro " + i + "."

Vérifier avec parsePlay les N répliques et A personnages avant création. Ces lignes courtes et régulières ont chacune un texte distinct. Elles sous-représentent les monologues, le bruit OCR, les répliques collectives et les scènes multiples.

Toutes les durées sont en **ms** sauf indication contraire. Les cellules chronométrées groupées suivent l'ordre **médiane / minimum / maximum / p95**. P95 au rang supérieur sur au moins 20 valeurs, donc sensible aux extrêmes. Pour cinq essais, seules les trois premières valeurs figurent. Arrondis après calcul. Les mesures de phases différentes ne s'additionnent pas directement.

## Interface et cycles de répétition

**Mesure Chromium avec simulation de l'état vocal.** Lancer server/dev.js sur boucle locale avec code de test, ouvrir la racine, renseigner localStorage.code, créer les pièces via api.create et fixer role:<id> à roleaa. Intercepter uniquement POST voix avec une réponse prête, zéro manquante, zéro seconde, liste audio réelle vide. Ne pas démarrer la lecture. Chaque ligne du tableau correspond à cinq parcours dans le même onglet, tailles croissantes. Inclure la première visite de chaque pièce. Pas de rechargement entre visites.

1. Naviguer par hash vers distribution/<id>, attendre .actor-choice par MutationObserver, cliquer le premier choix sans sauvegarde. Aller sur repeter/<id>/0 et attendre .actor-switchable. Chronométrer par performance.now jusqu'à lecture forcée de document.body.offsetHeight après insertion. Compter document.querySelectorAll('*') dans le document entier.
2. Après 70 ms, cliquer le premier badge, sélectionner le second interprète et appliquer à la ligne dans la même tâche. Mesurer chaque clic DOM jusqu'au layout forcé. La validation comprend dialog.close et les badges, sans attendre l'événement close différé. Ces temps excluent le geste, le délai d'entrée et la peinture finale.
3. Au premier passage seulement, défiler de 150 px à chacune de 31 frames. Après 35 ms supplémentaires, revenir à pieces et attendre a.piece. Le catalogue grandit de 1 à 12 pièces. Long Tasks strictement supérieures à 50 ms via PerformanceObserver, fenêtres de l'ouverture puis des clics et éventuel défilement. Les livraisons différées peuvent décaler l'attribution.

| N | A | Distribution | Sélection | Répétition | Modale | Appliquer | Retour liste | Éléments | Tâches ouverture nb/max | Tâches interaction nb/max | Frames p95/max |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|100|10|44.2/38.7/95.3|11.9/11.5/17.7|92.3/73.6/106.4|13.8/12.6/26.2|20.3/17.3/33.6|31.4/28.1/37.1|1750|3/63|1/56|16.9/17|
|100|20|52/48.3/58.8|26.7/26.5/49.4|61.5/57.2/77.1|13.6/12.9/16.3|18/17.6/19.6|25.4/25/46.3|1700|0/0|0/0|16.8/17|
|100|50|164.1/150.4/171.9|148.1/133.3/171.9|72.8/69.4/78.5|12.4/9.1/14.3|20/17.6/33.4|25.1/21.9/31.1|1670|0/0|0/0|17/17.2|
|500|10|45.6/41/48.7|13.6/11/22.5|162/154.2/189.1|38.7/35.2/41.9|70.5/67.9/83.5|38/35.8/45|8550|5/160|5/126|16.9/20|
|500|20|57.7/55.3/60.4|27.7/27.3/28.6|145.1/140.2/187.8|42/38.7/53.6|68.1/65.8/70.2|40.7/35/46.5|8300|5/153|5/123|17.9/22.3|
|500|50|158.4/145.2/170.1|134.9/101/160|155/153.7/178.6|34.4/33.1/39.7|68/67.6/69|35.7/34.6/41.3|8150|5/137|5/109|18.2/19|
|1000|10|50.4/49.9/53.9|13.5/13/18.1|287/237.6/364.4|68.6/66.6/76.5|145.2/136.3/167.8|56.9/46.2/63.9|17050|10/330|5/237|22.3/48.6|
|1000|20|69.4/66.1/74.7|30.2/29.1/31.3|259/249.7/387.8|65.2/62.7/108.1|135.8/133.4/146|44.8/40.9/54.1|16550|8/348|5/255|21.9/50|
|1000|50|164.2/159.7/191.2|129.6/107.1/152.1|244.3/237.3/318.7|65.4/63.7/80|139.7/133.4/154.6|49.5/45.7/51|16250|5/276|5/221|17.6/36.8|
|2000|10|59.8/53.9/72.7|17.8/16.7/36.3|494.3/420.4/565|135.4/131/138.1|295.8/279.8/321.3|82.4/75.9/96.2|34050|10/559|10/458|44.8/89.4|
|2000|20|87.5/77.5/118.9|42/37.3/64.9|489.3/441/608.8|141.5/130.6/173.9|292.4/280.5/347.8|87.6/70.9/137.1|33050|10/556|10/578|43.9/105.9|
|2000|50|206.9/196.8/212.9|146.6/119.1/158.9|533.6/483/673.8|132.5/123.6/148.3|309.1/276.2/373.3|85.3/67.6/100.5|32450|10/631|10/523|36.8/74.9|

Les intervalles entre frames ont une médiane de 16,6 à 16,8 ms par série de 30, avec des pointes à 105,9 ms. Le défilement programmé commence juste après la validation. Le p95 inclut donc le travail différé de la modale. Aucune conclusion sur un geste tactile stabilisé. Les compteurs de tâches cumulent cinq passages par ligne, hors distribution. Zéro signifie aucune observation dans la fenêtre.

**Code.** Dans public/js/app.js, render remplace la racine et open recharge et analyse la pièce. Dans public/js/repetition.js, rehearsalView matérialise tous les items avec outils SVG, boutons, écouteurs et badges. fill sépare en plus les mots du rôle suivi, ce qui explique le DOM plus grand quand ce rôle parle davantage. openActorPicker propose ici seulement deux interprètes. Son coût croît pourtant avec N. Hypothèse à profiler dans Chromium, le passage en boîte modale et le recalcul des styles du document participent au délai. refreshActorBadges parcourt toute la pièce, recherche chaque conteneur et remplace ses enfants même pour une ligne. Le retour de focus est explicite. Dans public/js/distribution.js, draw rappelle drawActors et reconstruit rôles et choix, soit 2 500 couples à A = 50. Chaque choix porte sa logique de clic. La restauration du focus ne réduit pas le travail de reconstruction.

### Vingt cycles consécutifs sur la même pièce de 2 000 répliques, A = 50

Les cinq premiers sont ceux de la matrice. Aux quinze suivants, passer directement de la liste à la répétition. Même modale à chaque cycle. Les distributions de temps mélangent donc deux écrans de départ.

| Phase | Médiane | Min | Max | p95 |
|---|---:|---:|---:|---:|
| Ouverture |512,3|382,4|673,8|636,1|
| Modale |126,8|119,4|148,3|138,3|
| Validation |275,6|246,4|373,3|335,9|
| Retour liste |75,9|66,5|110,2|102,5|

| Cycle après fermeture | 1 | 5 | 10 | 15 | 20 |
|---|---:|---:|---:|---:|---:|
| Tas JS utilisé en octets |1679336|1682500|1690248|1685040|1690248|
| Nœuds CDP |104|104|104|104|104|
| Écouteurs JS |2|2|2|2|2|

Après HeapProfiler.collectGarbage, lire Runtime.getHeapUsage.usedSize et Memory.getDOMCounters. Un document à chaque relevé. Écart final +10 912 octets, même valeur aux cycles 10 et 20. Aucun signe de rétention croissante des vues dans cet essai. Les compteurs CDP incluent d'autres types de nœuds que le décompte d'éléments de la vue ouverte. close retire keydown et visibilitychange, arrête la minuterie de 250 ms, le suivi, le moteur, le micro et le lecteur. Les requêtes déjà parties peuvent survivre temporairement. Aucun diagnostic définitif sur le tas natif, les médias décodés ou une session en lecture.

## Texte, statistiques et API locale

**Mesures Node** avec performance.now, un essai d'échauffement écarté puis 20 appels séquentiels par colonne et scénario, tailles puis distributions croissantes. Mesurer séparément parsePlay(text), actorStats(options, parsed) sur le résultat déjà analysé, planLines(pièce), JSON.stringify(JSON.parse(chaîne)) sur la charge de création. Pour GET et PATCH, appeler server/api.js handle avec Request et fileStore temporaire, lire toute la réponse par arrayBuffer et vérifier le statut. Pas de socket HTTP client. Mesurer la longueur du GET avant correction. PATCH /texte sur n = 2, from = Test, alterner A et B avec expected égal à la valeur précédente. Il s'agit d'une mutation synthétique acceptée par le serveur, sans vérification visuelle de son application au texte. Le chronométrage inclut construction de requête et réponse.

| N | A | GET octets | Parse | Stats | Plan vocal | JSON | GET | PATCH |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|100|10|7806|2.12/1.00/4.64/3.32|1.00/0.77/2.31/1.87|2.33/1.73/3.46/3.43|0.04/0.04/0.06/0.06|1.37/0.66/2.02/1.81|2.75/1.93/3.88/3.65|
|100|20|9496|2.00/1.86/3.22/2.70|1.24/0.78/1.82/1.74|1.85/1.74/2.44/2.41|0.05/0.05/0.06/0.06|1.45/1.11/4.51/3.44|2.49/1.98/7.05/4.85|
|100|50|14566|1.03/0.94/2.59/2.04|2.77/2.43/3.17/3.03|1.98/1.57/2.62/2.55|0.07/0.07/0.08/0.08|0.90/0.54/2.35/2.08|2.96/1.59/5.23/4.83|
|500|10|31806|4.66/4.25/8.54/8.40|3.41/1.78/4.30/4.18|8.07/6.38/17.67/13.02|0.21/0.16/0.24/0.23|1.38/0.90/2.40/2.18|2.09/1.76/3.60/2.70|
|500|20|33496|4.54/3.87/5.78/5.73|2.20/2.08/4.28/3.17|5.40/5.24/6.68/6.20|0.12/0.09/0.26/0.21|0.78/0.61/1.56/1.35|1.71/1.43/2.18/2.16|
|500|50|38566|3.07/2.78/4.15/3.95|4.08/3.90/4.76/4.57|5.84/5.48/7.57/6.93|0.12/0.12/0.16/0.15|0.76/0.60/2.97/1.02|3.59/1.53/4.75/4.75|
|1000|10|61806|8.09/5.46/11.61/10.85|4.91/3.42/6.17/6.01|11.48/10.57/12.27/12.09|0.15/0.14/0.22/0.18|1.39/1.03/1.87/1.69|2.57/2.19/6.41/5.80|
|1000|20|63496|6.44/5.48/17.10/14.63|6.12/5.23/10.48/9.82|11.99/10.69/21.74/16.70|0.19/0.16/0.22/0.22|1.95/1.26/2.56/2.48|3.79/2.29/9.78/4.79|
|1000|50|68566|7.63/5.57/9.53/9.34|7.12/6.56/13.34/7.35|11.91/10.83/13.17/12.91|0.19/0.18/0.28/0.26|1.25/0.84/4.32/3.02|2.69/2.25/5.92/5.78|
|2000|10|122806|12.04/11.11/15.55/15.53|7.41/6.85/11.64/8.43|32.94/22.98/37.44/36.68|0.42/0.37/0.55/0.55|2.54/2.05/4.95/3.36|5.12/4.06/7.84/6.93|
|2000|20|124496|17.83/12.04/31.94/28.81|8.78/7.93/14.26/10.29|23.59/22.91/25.06/24.94|0.36/0.29/0.41/0.41|1.55/1.19/3.16/2.33|5.73/3.33/8.18/7.82|
|2000|50|129566|16.03/11.21/22.49/18.14|18.14/17.49/28.64/23.77|24.81/23.13/38.10/35.15|0.40/0.32/0.45/0.44|2.49/1.62/5.31/3.40|5.17/3.37/8.79/8.46|

**Lecture du code et sondes complémentaires.** Dans public/js/parser.js, normalizeText, findStart, scan puis parsePlay effectuent plusieurs passes. Les fréquences de formes isolées, composées et ponctuées aident à départager distribution et dialogue. Sur lignes régulières à locuteur unique, coût proche du volume de texte plus tri des R personnages en O(R log R). Aucune garantie linéaire générale. stageRe reconstruit une alternance de noms pour certaines continuations, avant même le contrôle de longueur. resolve suit au plus dix liens. La réécriture affiche les alias par Map mais répète Object.values(merge).includes par locuteur, facteur proportionnel au nombre de fusions. characterEditor dans public/js/characters.js analyse l'original puis recount réanalyse lors du dessin et au changement de nom validé. Une fusion roleab vers roleaa renommé Marie à 2 000/50 donne 14,37/12,68/20,54/20,09 ms. Le bruit recouvre la mesure sans fusion.

Dans spokenText, les parenthèses et crochets ouverts sans fermeture peuvent provoquer des recherches répétées de fin. **Simulation pathologique** sur une chaîne uniquement composée de parenthèses ouvrantes, 1 000 caractères donnent 0,51/0,51/0,52/0,52 ms, 2 000 donnent 1,97/1,95/2,02/2,01 et 4 000 donnent 7,68/7,65/8,61/7,75. La multiplication proche de quatre par doublement est compatible avec un coût quadratique. Fréquence réelle inconnue.

Dans public/js/actors.js, actorStats balaie les items par acteur, teste ses rôles et recompte les mots prononcés. actorsForRole vérifie les identifiants par recherche dans les acteurs. Pour K interprètes par rôle et D rôles par acteur, ordre de grandeur O(A²RK + AND) hors longueur des textes et groupes de locuteurs. Les mêmes mots peuvent être recomptés pour plusieurs personnes. Tout index devra dédupliquer les répliques collectives par comédien.

### Stockage et concurrence

**Comparaison contrôlée.** Deux magasins vierges, 12 pièces de 2 000/50 dans chacun. Même protocole Node. Utiliser BlobsServer et getStore strong sur localhost comme tests/netlify.test.js. La paire mesure Promise.all de deux PATCH /texte sur les lignes 0 et 1 de la dernière pièce, mêmes valeurs alternées que ci-dessus. Deux succès requis. Les lignes sont des clés de test. L'émulateur ajoute une couche HTTP locale. Aucune latence cloud simulée.

| Magasin | Lire une pièce | Lister 12 pièces | Paire concurrente |
|---|---:|---:|---:|
| Disque |2,48/2,12/3,71/3,49|12,28/10,28/21,09/18,58|11,03/10,02/19,38/17,85|
| Blobs émulé |6,22/5,30/10,98/10,87|20,11/17,63/33,99/32,51|37,10/24,90/54,81/52,85|

- server/stores.js sérialise par clé dans le processus. Sur disque, replace relit et compare les octets puis renomme le temporaire. Sur Blobs, onlyIfMatch protège entre instances. updatePlay décode, transforme, encode, réessaie jusqu'à six fois en relisant après échec. HTTP 409 possible. Les mesures de paire incluent deux opérations sans tracer les tentatives internes. Conserver les protections décrites dans AUDIT.md.
- GET plays appelle list puis, en parallèle, un get par pièce sur disque ou un getMetadata par pièce sur Blobs et un get supplémentaire si titre absent. Soit 13 appels logiques pour 12 titres présents. Sur le catalogue mixte de la matrice, 733 octets de réponse pour 6,56/5,14/10,71/9,70 ms sur disque. Un PATCH d'options ou de texte envoie le delta mais réécrit et retourne toute la pièce. À 2 000/50, le seul aller-retour JSON en mémoire prend 0,40 ms médian. Il n'explique pas à lui seul le coût d'écriture.
- **Simulation de cache plein** après la dernière correction, écrire un octet sous chaque clé synthétique de planLines dans audio/<id>/. Mesurer GET audio puis POST voix avec depuis = 0. Pour 2 000 clés, liste de 122 683 octets en 74,28/56,38/101,76/98,70 ms et état vocal en 129,75/95,56/182,45/162,62 ms. Les octets sont ceux des corps JSON, hors en-têtes et compression. walk effectue un stat par fichier utile en série. Les versions dépendent des dates. Le SDK Blobs liste les clés et ETags, sans ces stat locaux.
- **Code et trace navigateur.** Entrée en distribution, un GET pièce. Enregistrement, un PATCH options avant navigation. Répétition, GET pièce puis GET audio puis POST voix et normalement deuxième GET audio car count commence à −1. Deux listes effectivement terminées dans la fenêtre de relevé sur 38 des 75 ouvertures, comptage Resource Timing après le délai de 70 ms. Les autres fenêtres ne prouvent pas l'absence de requête. À taille de liste identique, deux réponses représenteraient 245 366 octets hors médias. Changement temporaire par modale entièrement local. Correction en répétition, PATCH texte puis tick vocal et éventuellement nouvelle liste.

## Chargement initial et import PDF/OCR

**Mesures sur documents synthétiques.** Neuf contextes Chromium neufs sur le serveur local sans code enregistré, sans interception. À 200 ms après navigation, relever first-contentful-paint et les entrées resource. Première peinture de contenu **100/88/136 ms**, 19 ressources et 23 éléments HTML dans les neuf cas. Cette peinture de l'accueil précède toute ouverture de pièce.

Générer via page.pdf une feuille de 560 × 800 pixels CSS, ou 1 120 × 800 pour le double. Corps sans marge. Quinze répétitions de « MARIE - Le vent se leve et la nuit approche. » en Arial 20 px, interligne 32. Texte natif séparé par br, ou canvas blanc de hauteur 780, texte noir à x = 50 puis 610 si double, y = 100 + 32i. Accepter la confirmation paysage immédiatement. Trois contextes par format, deux lectures successives du même Blob par contexte. Chronométrer readPdfFile dans public/js/pdf.js, module applicatif déjà importé. Froid signifie premier import dans le contexte, chaud signifie second appel, sans persistance du worker OCR. Le dialogue humain est exclu.

| Document | Froid méd/min/max | Chaud méd/min/max | Caractères retournés | Tâches > 50 ms sur 6 imports | Maximum observé > 50 |
|---|---:|---:|---:|---:|---:|
| Natif |243/239/251|190/185/199|674|0|—|
| Image simple |2191/2022/2322|2141/2012/2160|674|0|—|
| Image double |3338/3253/3399|3509/3071/3534|1350|8|76|

Une entrée à 50 ms exactement est exclue. Les durées chaudes du double se chevauchent avec les froides. Aucun gain stable démontré. Longueur extraite ne vaut pas validation de fidélité. Pour le simple froid, entre les notifications Chargement OCR français et Numérisation, 364/352/400 ms. La majeure partie du délai reste après initialisation. Somme des responseBodySize /vendor/ visibles via requestfinished, 398 251 puis 0 octet sur natif, 5 123 229 puis 3 954 584 sur les deux formats OCR. Ce compteur partiel peut omettre des requêtes internes aux workers et inclure des corps en cache. Impossible d'en déduire le trafic facturé.

**Code.** PDF.js est importé à la demande avec worker local. Le fichier entier passe en ArrayBuffer. getTextContent puis extractPageText évitent l'OCR sauf texte vide ou assimilable à une pagination. Un fragment résiduel peut donc masquer un scan. startOcr charge Tesseract et le français au premier besoin. Un worker par import concerné, pages et régions en série, choix paysage mémorisé. scanRegions retire des marges et la reliure. recognize rend chaque région et, en double, lit et modifie les pixels RGBA sur le thread principal, ignore les régions sans pixel sombre puis attend worker.recognize. normalizeScan et cleanTypography retraitent le document double assemblé. La boucle pixel est un candidat pour expliquer les tâches longues, sans attribution CPU individuelle.

Échelle min(4, 3300 / côté maximal en points). **Estimation mémoire**, 4 octets par pixel donnent jusqu'à 41,5 Mio pour un canvas carré de 3 300 pixels de côté. getImageData ajoute une copie de la région double traitée. Ces bornes excluent PDF.js, WASM, images sources et textes conservés. Le code remet le canvas à zéro, appelle page.cleanup, puis terminate et task.destroy en finally. Pas de pic RSS navigateur isolé, de mesure multipage réelle ni de scan dégradé. Vérifier la mémoire native et la précision avant de réduire la résolution ou de paralléliser.

## Synthèse vocale

**Mesure réelle CPU locale.** Modèle Supertonic disponible sur disque (383 Mio selon du), sans téléchargement. Dans trois processus Node distincts, démarrer le chrono avant import dynamique de server/tts.js, appeler loadTts avec threads = 2 comme server/dev.js, puis synth et toMp3 six fois de suite sur « Le vent se lève et la nuit approche. », F1, huit étapes, vitesse 1,05, MP3 64 kbit/s. Aucune réutilisation du résultat audio. Les quinze appels chauds sont les cinq derniers de chaque processus.

| Phase | Essais | Médiane | Min | Max |
|---|---:|---:|---:|---:|
| Import et chargement |3|1668|1653|1755|
| Premier MP3 depuis départ |3|3410|3381|3455|
| Synthèse chaude |15|1301|1209|1567|
| Encodage chaud |15|244|157|334|
| Total chaud par ligne |15|1573|1365|1728|

Chaque MP3 fait 21 524 octets. process.resourceUsage().maxRSS après le premier fichier puis le sixième donne 535 516/534 352/536 200 puis 578 256/574 332/579 136 Kio. C'est un maximum cumulé, insuffisant pour conclure à une fuite. process.cpuUsage utilisateur + système pour les six générations avec chargement, environ 34,2 s médianes (33,1 à 34,2) pour 11,15 s murales médianes (11,06 à 11,43). Plusieurs cœurs contribuent. Le paramètre de threads intra-opération ne fixe pas le nombre total de threads du processus. Ne pas extrapoler à six workers Netlify.

**Code et risques.**

- server/modele.js vérifie les fichiers et récupère les absents en parallèle. server/tts.js ouvre quatre sessions en série, garde les styles en Map, segmente les textes, enchaîne prédiction de durée, encodage, huit itérations et vocodeur par segment. MP3 synchrone. server/dev.js partage une promesse de chargement. La fonction distante prévoit un cache de module et /tmp/modele avec un thread intra-opération par défaut. Son erreur de syntaxe empêche de valider ce chemin.
- public/js/cast.js planLines réanalyse et déduplique. server/voix.js requestVoices liste audio et échecs. failures, spent et les signaux d'activité font chacun une liste puis une lecture par entrée quand ces branches sont atteintes. Les échecs anciens restent lus avant filtrage à 24 h. Le budget mensuel est relu avant lancement. Jusqu'à six lots, plafond atteint dès 41 lignes manquantes. Chaque work lit deux fois la pièce au départ, rafraîchit plan, audio et échecs toutes les douze générations et à file vide. Par succès, une lecture de position et trois écritures (audio, activité, usage). Répéter une analyse complète à intervalle fixe de lignes risque un travail cumulé quadratique. L'effet sur le temps total dépend du calcul vocal et des accès distants.
- public/js/ecrans.js VoiceWatch.tick interroge immédiatement puis 6 s après traitement, 60 s au plafond, arrêt si prêt ou incomplet. Une voix apparue juste après un contrôle peut attendre presque un intervalle plus les temps serveur. Dans repetition.js, upcoming filtre tout le suffixe avant de retenir cinq voix partenaires. Le premier MP3 local ne donne donc pas le temps avant activation de Commencer.
- public/js/engine.js précharge jusqu'à six répliques parmi les quinze items suivants, y compris potentiellement le rôle suivi. public/js/voices.js Player.load partage les promesses par clé, évince par ordre d'insertion au-delà de 40, sans limite en octets. Les AudioBuffer décodés dépendent de la durée, des canaux et de la fréquence. L'API versionne l'URL et autorise un cache privé immutable d'un an. Vérifier le remplacement sous même clé en session. close vide le cache et ferme le contexte. Les performances des voix système, du décodage et de six générations simultanées restent inconnues.

## Reconnaissance et microphone

**Simulation Chromium.** Avec --use-fake-device-for-media-stream et --use-fake-ui-for-media-stream, trois contextes après les imports natifs, cinq nouveaux Listener en mode silence chacun. Chronométrer prepare, récupérer la piste puis close. Premier appel par contexte 17/13/94 ms, douze suivants 11/8/38 ms. Les quinze pistes sont ended après fermeture. Aucune voix humaine, permission interactive ni reconnaissance distante.

**Code.** public/js/listen.js réutilise le flux actif, crée un AudioContext distinct du lecteur, applique des filtres 150–4 000 Hz et lit 1 024 échantillons toutes les 50 ms, soit 20 contrôles/s théoriques. En reconnaissance hors Android, suivi du niveau et contrôle de fin séparés. Android peut laisser le micro au moteur vocal. watchLevel réutilise le tampon. SilenceFollower trie une copie de 160 mesures au plus pour adapter le seuil. close invalide les demandes tardives, arrête les pistes et demande la fermeture du contexte sans attendre sa promesse. Les reprises de reconnaissance et les changements rapides de périphérique méritent un essai prolongé.

**Délais configurés, hors transcription et ordonnanceur.** public/js/follow.js LineFollower attend de 350 à 2 500 ms après modification selon couverture, parfois indéfiniment sans indice suffisant. SilenceFollower attend 700, 1 100, 1 800 ou 2 800 ms selon la durée parlée, voire davantage si insuffisante. Ajouter la granularité du contrôle de 50 ms et les éventuels blocages. Le repli sans transcription peut ajouter 1 500 ms. Aucune mesure acoustique de fin à fin.

**Simulation Node** de align(w,w), w[i] = « message » suivi de l'indice décimal, sans normalisation, même protocole de 20 essais. Les mots voisins sollicitent la distance d'édition. Ce cas accentue le coût.

| Mots de chaque côté | Médiane/min/max/p95 |
|---:|---:|
|10|0,39/0,30/2,59/1,57|
|50|8,52/7,93/17,89/17,52|
|100|22,37/21,73/31,49/30,90|
|200|93,15/91,50/128,71/127,64|

La matrice Uint16 occupe O(mots attendus × entendus) en temps de parcours et en mémoire, avec coût supplémentaire de sameWord et distance selon les longueurs. Une transcription identique est ignorée. Une nouvelle hypothèse peut refaire toute la matrice. À 200 mots, un appel médian dépasse déjà la période de contrôle. Ce résultat Node ne constitue pas une Long Task observée dans le navigateur.

## Recommandations et plan incrémental

Chaque ligne constitue **un futur commit indépendant**, dans l'ordre proposé. P0 rétablit une condition de mesure, P1 vise les attentes les mieux étayées, P2 limite les coûts de croissance, P3 demande confirmation sur usages réels. Gains estimés par suppression d'opérations ou plafond de phase, sans promesse de gain mural équivalent. Complexité et risque sont qualitatifs.

| ID et priorité | Problème et preuve | Modification proposée | Gain estimé et justification | Complexité | Risque | Tests avant acceptation |
|---|---|---|---|---|---|---|
| PERF-01 P0 | Module voix invalide ligne 21 malgré build vert | Rétablir la condition de relance et contrôler la syntaxe des fonctions en CI | Chargement possible, aucun gain temporel chiffrable | Faible | Moyen | node --check, import, réponse non OK, reprise bornée, file simulée |
| PERF-02 P1 | 276 ms pour un remplacement local | Restreindre refreshActorBadges aux lignes du périmètre et du rôle | Une ligne à reconstruire au lieu de 2 000 dans le cas local | Faible | Moyen | Priorités ligne/scène/session, reset, groupes et focus |
| PERF-03 P1 | Sélection à 147 ms sur 2 000/50 | Mettre à jour uniquement la rangée et les compteurs affectés dans draw | Éviter la reconstruction de 49 rangées sur 50 pour un rôle | Moyenne | Moyen | Clavier, étoile, partage, suppression, sauvegarde concurrente |
| PERF-04 P1 | 32 450 éléments et ouverture à 512 ms | Rendre une fenêtre de lignes avec marge, conserver les index moteur | DOM proportionnel à la fenêtre, par exemple 95 % de lignes montées en moins pour 100 sur 2 000 | Élevée | Élevé | Saut, reprise, scroll fluide, recherche, focus, accessibilité, modales, 20 cycles |
| PERF-05 P1 | Deux listes initiales possibles de 122 683 octets | Associer au premier état vocal une version d'inventaire, réutiliser la liste si inchangée | Une réponse complète économisée à inventaire stable | Moyenne | Moyen | Nouvelle voix entre appels, remplacement, suppression, échec et repli |
| PERF-06 P1 | État prêt à 130 ms local, scans répétés | Maintenir un état de progression versionné par pièce avec réconciliation en cas de doute | Éviter plan et inventaire par interrogation stable, aujourd'hui 2 000 clés | Élevée | Élevé | Six lots, ETags, échec 24 h, reprise, quota et modifications pendant calcul |
| PERF-07 P2 | Encodage chaud à 244 ms, forte charge CPU | Déporter l'encodage synchrone dans un worker local borné | Jusqu'à la phase d'encodage libérée sur la boucle Node, débit à vérifier | Moyenne | Moyen | Latence API pendant synthèse, RSS, durée et qualité audio, arrêt |
| PERF-08 P2 | Tâches OCR double jusqu'à 76 ms | Déporter le contraste dans un worker avec transfert du tampon | Retirer du thread principal les parcours RGBA, sans estimation du temps OCR total | Moyenne | Moyen | Comparer pixels et texte, page blanche, reliure, mémoire mobile |
| PERF-09 P2 | Chargement OCR froid 364 ms sur simple | Réutiliser brièvement le worker entre imports rapprochés avec expiration | Économiser une partie de l'initialisation chaude, 277 ms médianes sur simple | Moyenne | Moyen | Deux fichiers, progression, erreur, expiration et mémoire résiduelle |
| PERF-10 P2 | actorStats à 18 ms et balayages par acteur | Indexer les acteurs et compter les mots une fois par item | Un parcours principal au lieu de 50, hors distribution des totaux | Moyenne | Moyen | Comparaison exhaustive des comptes, duo, doublon, suppression |
| PERF-11 P2 | align à 93 ms sur 200 mots artificiels | Réutiliser les colonnes du préfixe entendu inchangé | Une colonne au lieu de 200 lors d'un ajout final, hors reconstruction du chemin | Élevée | Élevé | Transcriptions révisées, bruit, mémoire, égalité des décisions et délais |
| PERF-12 P2 | Liste de 12 titres en 13 accès logiques | Évaluer un catalogue paginé dérivé et réparable avec repli sur les pièces | Lecture courante proportionnelle aux pages au lieu des titres | Élevée | Élevé | Interruption, titre ancien, suppression et réparation selon AUDIT.md |
| PERF-13 P3 | Parenthèses non fermées, coût multiplié par quatre | Remplacer la recherche répétée par un parcours borné de spokenText | Croissance linéaire visée sur texte mal formé | Moyenne | Moyen | Comparaison sur ponctuation, imbrication, clés audio et scans |
| PERF-14 P3 | Recalcul des cibles de fusion dans parsePlay | Préparer un Set des destinations par analyse | Une extraction des destinations au lieu d'une par locuteur | Faible | Faible | Fusions chaînées, alias, distribution et comptes |

### Critères de passage entre commits

1. Après PERF-01, établir séparément sur environnement de test autorisé le délai jusqu'aux cinq voix utilisables, les démarrages avec et sans modèle, les appels Blobs et le pic mémoire par niveau de concurrence. Aucune projection de coût de production à partir de l'émulateur.
2. Pour chaque changement d'interface, rejouer la matrice puis au moins 20 mesures des cellules concernées sur la même machine. Comparer médiane, p95, tâches longues et nœuds après fermeture. Isoler aussi le défilement sans modale et varier le nombre de rôles à A constant.
3. Pour chaque changement serveur ou média, répéter les mesures ciblées en alternant référence et candidat. Conserver les protections contre les pertes de données. Compléter avec Firefox, Android, micro physique, lecture prolongée et scans multipages représentatifs avant généralisation.
4. À chaque étape, lancer les tests, le build et les contrôles syntaxiques. Garder le commit seulement si le bénéfice dépasse la dispersion sur séries répétées sans régression fonctionnelle. Aucun changement de code, commit ou déploiement effectué pendant cet audit.
