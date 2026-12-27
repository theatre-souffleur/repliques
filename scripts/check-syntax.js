import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const directories = [
  'public/js',
  'server',
  'netlify/functions',
  'scripts',
  'tests'
];

function collectFiles(directory) {
  const files = [];

  for (const entry of readdirSync(directory, {
    withFileTypes: true
  })) {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...collectFiles(path));
    } else if (/\.(js|mjs|cjs)$/.test(entry.name)) {
      files.push(path);
    }
  }

  return files;
}

const files = directories.flatMap(collectFiles);

let errors = 0;

console.log('Vérification de la syntaxe JavaScript...\n');

for (const file of files) {
  const result = spawnSync(
    process.execPath,
    ['--check', file],
    { encoding: 'utf8' }
  );

  if (result.status !== 0) {
    console.error(`✗ ${file}`);
    console.error(result.error?.message || result.stderr);
    errors++;
  } else {
    console.log(`✓ ${file}`);
  }
}

console.log('\nRésultat du contrôle syntaxique');
console.log(`Fichiers analysés : ${files.length}`);
console.log(`Erreurs : ${errors}`);

if (errors > 0) {
  process.exitCode = 1;
} else {
  console.log('✓ Tous les fichiers sont valides.');
}