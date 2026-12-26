/**
 * ============================================================
 * MODULE PDF — RÉPLIQUES
 * ============================================================
 *
 * Fonctionnalités :
 * - Extraction du texte des PDF natifs
 * - Détection automatique des pages nécessitant un OCR
 * - Reconnaissance OCR en français avec Tesseract.js
 * - Découpage des doubles pages
 * - Amélioration du contraste
 * - Nettoyage des artefacts de numérisation
 * - Normalisation des noms des personnages
 * - Correction des césures
 * - Nettoyage typographique
 * - Notification de la progression
 *
 * Les bibliothèques sont préparées par scripts/prepare-ocr.js.
 * Le traitement est réalisé localement dans le navigateur.
 */


/**
 * ============================================================
 * 1. EXTRACTION DU TEXTE NATIF
 * ============================================================
 */

export function extractPageText(items) {
  return items
    .filter(item => typeof item.str === 'string')
    .map(item => item.str + (item.hasEOL ? '\n' : ''))
    .join('')
    .trim();
}


/**
 * Détermine si une page nécessite une reconnaissance OCR.
 *
 * Cas pris en charge :
 * - Page vide
 * - Numéro de page uniquement
 * - Numérotation romaine
 * - Pagination de type "Page 12 / 78"
 */

export function needsOcr(text) {
  return (
    !text.trim() ||
    /^(?:page\s*)?[-–— ]*(?:\d+|[ivxlcdm]+)(?:\s*\/\s*\d+)?[-–— ]*$/i
      .test(text.trim())
  );
}


/**
 * ============================================================
 * 2. INITIALISATION DU MOTEUR OCR
 * ============================================================
 */

async function startOcr(report) {

  // Chargement dynamique de Tesseract.js
  if (!globalThis.Tesseract) {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');

      script.src = '/vendor/tesseract.min.js';

      script.onload = resolve;

      script.onerror = () => {
        reject(
          new Error('Chargement de Tesseract impossible.')
        );
      };

      document.head.append(script);
    });
  }

  const base = location.origin + '/vendor';

  // Création du worker OCR français
  return globalThis.Tesseract.createWorker('fra', 1, {
    workerPath: base + '/worker.min.js',
    workerBlobURL: false,
    corePath: base,
    langPath: base,

    logger: ({ status, progress }) => {
      if (status === 'recognizing text') {
        report(Math.round(progress * 100));
      }
    }
  });
}


/**
 * ============================================================
 * 3. DÉCOUPAGE DES DOUBLES PAGES
 * ============================================================
 *
 * Chaque région est représentée par :
 * [position X, position Y, largeur, hauteur]
 */

export function scanRegions(width, height, spread) {

  // Page simple ou document au format portrait
  if (!spread || width <= height) {
    return [[0, 0, width, height]];
  }

  const half = width / 2;

  // Suppression partielle des marges et de la reliure
  const edge = Math.round(width * 0.012);

  // Réduction de la marge supérieure
  const top = Math.floor(height * 0.032);

  // Réduction de la marge inférieure
  const h = Math.ceil(height * 0.918);

  return [
    // Page de gauche
    [
      edge,
      top,
      Math.floor(half) - 2 * edge,
      h
    ],

    // Page de droite
    [
      Math.floor(half) + edge,
      top,
      Math.ceil(half) - 2 * edge,
      h
    ]
  ];
}


/**
 * ============================================================
 * 4. NETTOYAGE DES ARTEFACTS DE NUMÉRISATION
 * ============================================================
 *
 * Suppression des filigranes, numéros de page et
 * en-têtes identifiés dans le document de référence.
 */

export function cleanScan(text) {
  return text

    .normalize('NFC')

    .split(/\r?\n/)

    .map(line => line.trim())

    .filter(line =>
      !/^\s*(?:Scann[ée] avec CamScanner|CamScanner|St[ée]phane Jaubertie|La Clairi[èe]re\s*[-–—]\s*.+|\d{1,3})\s*$/iu
        .test(line)
    )

    .join('\n')

    .replace(/\n{3,}/g, '\n\n')

    .trim();
}


/**
 * ============================================================
 * 5. PRÉTRAITEMENT DES IMAGES ET RECONNAISSANCE OCR
 * ============================================================
 */

async function recognize(page, worker, spread, setSide) {

  // Calcul de la résolution de travail
  const size = page.getViewport({ scale: 1 });

  const scale = Math.min(
    4,
    3300 / Math.max(size.width, size.height)
  );

  const viewport = page.getViewport({ scale });

  // Détermination des zones à traiter
  const parts = scanRegions(
    Math.ceil(viewport.width),
    Math.ceil(viewport.height),
    spread
  );

  const result = [];

  // Traitement séquentiel des régions
  for (const [i, [x, y, w, h]] of parts.entries()) {

    setSide(
      parts.length === 2
        ? (i ? 'Droite' : 'Gauche')
        : ''
    );

    const canvas = document.createElement('canvas');

    canvas.width = w;
    canvas.height = h;

    try {

      const ctx = canvas.getContext('2d', {
        willReadFrequently: true
      });

      // Rendu de la région PDF dans le canvas
      await page.render({
        canvasContext: ctx,
        viewport,
        transform: [1, 0, 0, 1, -x, -y],
        background: 'white'
      }).promise;


      /**
       * Amélioration de l'image pour les doubles pages.
       */

      if (parts.length === 2) {

        const pixels = ctx.getImageData(0, 0, w, h);
        const p = pixels.data;

        let dark = 0;

        for (let j = 0; j < p.length; j += 4) {

          // Conversion RGB vers niveaux de gris
          const gray =
            0.299 * p[j] +
            0.587 * p[j + 1] +
            0.114 * p[j + 2];

          // Détection de pixels sombres
          if (gray < 135) {
            dark++;
          }

          // Augmentation du contraste
          const contrast = (gray - 205) * 1.25 + 240;

          p[j] = contrast;
          p[j + 1] = contrast;
          p[j + 2] = contrast;
        }

        // Ignorer les régions sans pixel sombre
        if (!dark) {
          continue;
        }

        ctx.putImageData(pixels, 0, 0);
      }


      /**
       * Reconnaissance optique des caractères.
       */

      const recognition = await worker.recognize(canvas);

      const raw = recognition.data.text;

      result.push(
        parts.length === 2
          ? cleanScan(raw)
          : raw.trim()
      );

    } finally {

      // Libération de la mémoire graphique
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  return result
    .filter(Boolean)
    .join('\n\n');
}


/**
 * ============================================================
 * 6. LECTURE PRINCIPALE DU FICHIER PDF
 * ============================================================
 *
 * @param {File} file Fichier PDF à analyser
 * @param {Function} onProgress Callback de progression
 * @returns {Promise<string>} Texte extrait
 */

export async function readPdfFile(
  file,
  onProgress = () => {}
) {

  // Chargement local de PDF.js
  const pdfjs = await import('/vendor/pdf.min.js');

  pdfjs.GlobalWorkerOptions.workerSrc =
    '/vendor/pdf.worker.min.js';

  const task = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false
  });

  let worker;
  let spread;
  let side = '';

  try {

    const pdf = await task.promise;

    const pages = [];

    let n = 1;

    // Gestion de la progression
    const report = message => {
      onProgress(n, pdf.numPages, message);
    };


    /**
     * Parcours des pages du document.
     */

    for (; n <= pdf.numPages; n++) {

      side = '';

      report('Lecture');

      const page = await pdf.getPage(n);

      try {

        // Tentative d'extraction du texte natif
        const content = await page.getTextContent();

        let text = extractPageText(content.items);


        /**
         * Activation de l'OCR si nécessaire.
         */

        if (needsOcr(text)) {

          // Détection d'une éventuelle double page
          if (spread === undefined) {

            const size = page.getViewport({
              scale: 1
            });

            if (size.width > size.height) {

              spread = window.confirm(
                'Ce scan montre-t-il deux pages de livre côte à côte ?\n' +
                'OK : lire à gauche puis à droite, avec nettoyage des marges.\n' +
                'Annuler : lire la feuille entière.'
              );
            }
          }


          /**
           * Initialisation unique du moteur OCR.
           */

          if (!worker) {

            report('Chargement OCR français');

            worker = await startOcr(percent => {

              const position = side
                ? side + ' · '
                : '';

              report(
                position + 'OCR ' + percent + ' %'
              );
            });
          }


          /**
           * Traitement de la page scannée.
           */

          report('Numérisation');

          text = await recognize(
            page,
            worker,
            spread,
            label => {
              side = label;
              report(label || 'OCR');
            }
          );
        }

        pages.push(text);

      } catch (error) {

        throw new Error(
          'Page ' + n + ' · ' + error.message
        );

      } finally {

        // Libération des ressources de la page PDF
        page.cleanup();
      }
    }


    /**
     * Reconstruction du document complet.
     */

    const result = pages
      .join('\n\n')
      .trim();

    if (!result) {
      throw new Error(
        'Aucun texte détecté, même après OCR.'
      );
    }


    /**
     * Post-traitement des documents en double page.
     */

    if (spread) {
      return cleanTypography(
        normalizeScan(result)
      );
    }

    return result;

  } finally {

    // Libération des ressources OCR et PDF.js
    try {
      await worker?.terminate();
    } finally {
      await task.destroy();
    }
  }
}


/**
 * ============================================================
 * 7. NORMALISATION DES PERSONNAGES ET DES RÉPLIQUES
 * ============================================================
 */

export function normalizeScan(text) {

  // Détection des noms précédant une réplique
  const cue =
    /^([\p{L}][\p{L} '’\d-]{1,39})(?=\.\s*[-–—])/gmu;


  /**
   * Construction d'un dictionnaire des personnages
   * à partir des noms reconnus en majuscules.
   */

  const known = new Set(
    [...text.matchAll(cue)]
      .map(match => match[1])
      .filter(name => name === name.toUpperCase())
  );


  return text

    /**
     * Correction des variations de casse et
     * des caractères accidentellement doublés.
     */

    .replace(cue, raw => {

      const name = raw.toUpperCase();

      // Exemple : LucE devient LUCE
      if (known.has(name)) {
        return name;
      }

      // Préserver les noms déjà en majuscules
      if (raw === name) {
        return raw;
      }

      const choices = new Set();

      // Exemple : LuCcE devient LUCE
      for (let i = 1; i < name.length; i++) {

        if (name[i] !== name[i - 1]) {
          continue;
        }

        const shorter =
          name.slice(0, i) +
          name.slice(i + 1);

        if (known.has(shorter)) {
          choices.add(shorter);
        }
      }

      // Correction uniquement si la correspondance est unique
      return choices.size === 1
        ? [...choices][0]
        : raw;
    })


    /**
     * Suppression des artefacts OCR identifiés.
     */

    .replace(
      /^(?:__+\s*\d+,?|\d+\s*-\s*-|-\s*\d+\s*=\s*dé L)[ \t]*$/gm,
      ''
    )


    /**
     * Reconstitution des mots coupés en fin de ligne.
     */

    .replace(
      /(\p{Ll}{3,})-\n(?=\p{Ll}{3,})/gu,
      '$1'
    )


    /**
     * Limitation des sauts de ligne successifs.
     */

    .replace(/\n{3,}/g, '\n\n');
}


/**
 * ============================================================
 * 8. NETTOYAGE TYPOGRAPHIQUE
 * ============================================================
 *
 * Amélioration de la typographie française sans
 * correction orthographique contextuelle.
 */

export function cleanTypography(text) {

  return text

    // Normalisation Unicode
    .normalize('NFC')

    // Suppression des caractères invisibles
    .replace(/[\u200B\u00AD\uFEFF]/g, '')

    // Suppression des espaces multiples
    .replace(/[ \t]+/g, ' ')

    // Suppression des espaces avant les virgules et points
    .replace(/ +([,.])/g, '$1')

    // Normalisation des apostrophes entre deux lettres
    .replace(
      /(\p{L}) *['’] *(?=\p{L})/gu,
      '$1’'
    )

    // Ajout d'une espace fine insécable
    // avant les signes de ponctuation doubles
    .replace(
      /(\p{L}) *([!?;:])/gu,
      '$1\u202F$2'
    )

    // Nettoyage des parenthèses
    .replace(/\( +/g, '(')
    .replace(/ +\)/g, ')')

    // Suppression des espaces en début et fin de ligne
    .replace(/^ +| +$/gm, '')

    // Limitation des lignes vides
    .replace(/\n{3,}/g, '\n\n')

    .trim();
}