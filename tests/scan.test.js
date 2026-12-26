import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeScan,
  cleanTypography
} from '../public/js/pdf.js';

test('OCR : normalisation des noms des personnages', () => {

  const input = `LUCE.- Bonjour.
LucE.- Comment vas-tu ?
LuCcE.- Très bien.`;

  const expected = `LUCE.- Bonjour.
LUCE.- Comment vas-tu ?
LUCE.- Très bien.`;

  assert.equal(normalizeScan(input), expected);
});

test('OCR : préservation des personnages distincts', () => {

  const input = `LUCE.- LucE est ici.
LUCCE.- Oui.
HOMME 1.- Alors ?`;

  assert.equal(normalizeScan(input), input);
});

test('OCR : correction des césures et artefacts', () => {

  const input = `accompa-
gner
12 - -
fasci-
nant`;

  const expected = `accompagner

fascinant`;

  assert.equal(normalizeScan(input), expected);
});

test('OCR : suppression des espaces multiples', () => {
  assert.equal(
    cleanTypography('Bonjour    mon   ami'),
    'Bonjour mon ami'
  );
});

test('OCR : correction des apostrophes', () => {
  assert.equal(
    cleanTypography("J ' ai compris"),
    'J’ai compris'
  );
});

test('OCR : ponctuation française', () => {
  assert.equal(
    cleanTypography('Bonjour!'),
    'Bonjour\u202F!'
  );
});

test('OCR : préservation des personnages', () => {
  assert.equal(
    cleanTypography('HOMME 1.- Bonjour.'),
    'HOMME 1.- Bonjour.'
  );
});

test('OCR : nettoyage des didascalies', () => {
  assert.equal(
    cleanTypography('( Il regarde le ciel. )'),
    '(Il regarde le ciel.)'
  );
});