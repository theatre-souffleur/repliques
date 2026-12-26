import test from 'node:test';
import assert from 'node:assert/strict';
import {needsOcr,extractPageText} from '../public/js/pdf.js';
test('OCR sur un scan sans texte',()=>assert.equal(needsOcr('  '),true));
test('OCR sur une page contenant seulement son numéro',()=>{
  for (const n of ['12','– 12 –','Page 12 / 78','XIV']) assert.ok(needsOcr(n));
});
test('Conserver une courte réplique native',()=>assert.equal(needsOcr('LUCE.- Oui.'),false));
test('PDF mixte, décision indépendante pour chaque page',()=>{
  const pages = [[{str:'HOMME 1.- Bonjour.'}],[],[{str:'Acte II'}]];
  assert.deepEqual(pages.map(items=>needsOcr(extractPageText(items))),[false,true,false]);
});