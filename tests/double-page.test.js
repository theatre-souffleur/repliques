import test from 'node:test';
import assert from 'node:assert/strict';
import {scanRegions,cleanScan} from '../public/js/pdf.js';
test('Deux zones ordonnées et distinctes',()=>{
 const [l,r]=scanRegions(3300,2332,true);
 assert.ok(l[0]+l[2]<=1650 && r[0]>=1650 && r[0]+r[2]<=3300);
});
test('Ne pas couper un portrait ou une feuille simple',()=>{
 assert.deepEqual(scanRegions(500,800,true),[[0,0,500,800]]);
 assert.deepEqual(scanRegions(800,500,false),[[0,0,800,500]]);
});
test('Enlever les en-têtes et conserver les numéros de rôles',()=>{
 assert.equal(cleanScan('STÉPHANE JAUBERTIE\nHOMME 1.- Oui.\n10\nScanné avec CamScanner'),'HOMME 1.- Oui.');
});