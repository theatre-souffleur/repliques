import { mkdir, copyFile, readdir } from 'node:fs/promises';

const destination = 'public/vendor';

await mkdir(destination, { recursive: true });

async function copy(source, target) {
  await copyFile(source, `${destination}/${target}`);
  console.log(`✓ ${target}`);
}

// PDF.js
await copy(
  'node_modules/pdfjs-dist/legacy/build/pdf.min.mjs',
  'pdf.min.js'
);

await copy(
  'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  'pdf.worker.min.js'
);

// Tesseract.js
await copy(
  'node_modules/tesseract.js/dist/tesseract.min.js',
  'tesseract.min.js'
);

await copy(
  'node_modules/tesseract.js/dist/worker.min.js',
  'worker.min.js'
);

// Moteur WebAssembly de Tesseract
const coreDir = 'node_modules/tesseract.js-core';

for (const file of await readdir(coreDir)) {
  if (file.endsWith('.wasm.js') || file.endsWith('.wasm')) {
    await copy(`${coreDir}/${file}`, file);
  }
}

// Modèle linguistique français
await copy(
  'node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz',
  'fra.traineddata.gz'
);

console.log('Préparation des bibliothèques OCR terminée.');