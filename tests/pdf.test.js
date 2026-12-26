import test from 'node:test';
import assert from 'node:assert/strict';

import { extractPageText } from '../public/js/pdf.js';

test('PDF : extraction du texte simple', () => {
  const items = [
    { str: 'Bonjour', hasEOL: false },
    { str: ' le monde', hasEOL: true }
  ];

  assert.equal(extractPageText(items), 'Bonjour le monde');
});

test('PDF : conservation des répliques', () => {
  const items = [
    { str: 'PIERRE.- Bonjour !', hasEOL: true },
    { str: 'LUCE.- Salut !', hasEOL: true }
  ];

  assert.equal(
    extractPageText(items),
    'PIERRE.- Bonjour !\nLUCE.- Salut !'
  );
});

test('PDF : gestion d’une page vide', () => {
  assert.equal(extractPageText([]), '');
});

test('PDF : conservation des caractères accentués', () => {
  const items = [
    { str: 'La Clairière, théâtre et répétition.', hasEOL: true }
  ];

  assert.equal(
    extractPageText(items),
    'La Clairière, théâtre et répétition.'
  );
});