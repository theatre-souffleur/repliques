import test from 'node:test';
import assert from 'node:assert/strict';

import { parsePlay } from '../public/js/parser.js';


// Jeu de données de référence
const raw = `PIERRE.- Bonjour.
LUCE.- Salut.
LUCCE.- Oui.
PIERRE.- Bien.`;


// Vérification du renommage
test('Renommer conserve les identifiants et le texte dit', () => {

  const parsed = parsePlay(raw, {
    names: {
      luce: 'Lucie'
    }
  });

  const line = parsed.items.find(
    item => item.text === 'Salut.'
  );

  assert.equal(line.name, 'Lucie');

  assert.deepEqual(line.speakers, ['luce']);

  assert.equal(
    parsed.characters.find(c => c.id === 'luce').name,
    'Lucie'
  );
});


// Vérification de la fusion et du renommage
test('Fusionner puis renommer actualise les répliques', () => {

  const parsed = parsePlay(raw, {
    merge: {
      lucce: 'luce'
    },
    names: {
      luce: 'Lucie'
    }
  });

  assert.equal(parsed.characters.length, 2);

  assert.equal(
    parsed.characters.find(c => c.id === 'luce').count,
    2
  );

  assert.equal(
    parsed.items.find(item => item.text === 'Oui.').name,
    'Lucie'
  );

  // Le texte original conserve ses trois personnages
  assert.equal(parsePlay(raw).characters.length, 3);
});


// Vérification des répliques collectives
test('Une réplique commune compte une fois après fusion', () => {

  const parsed = parsePlay(
    raw + '\nLUCE ET LUCCE.- Ensemble.',
    {
      merge: {
        lucce: 'luce'
      }
    }
  );

  assert.deepEqual(
    parsed.items.at(-1).speakers,
    ['luce']
  );

  assert.equal(
    parsed.characters.find(c => c.id === 'luce').count,
    3
  );
});