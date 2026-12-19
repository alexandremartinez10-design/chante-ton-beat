// The in-memory copy used for experiments must give exactly the engine's notes when no setting changes
// (node --test tests/lib/moteur-variable.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chargerMoteurVariable, reglagesDuMode } from './moteur-variable.mjs';
import { synthetiser } from '../outils/voix-synthese.mjs';

const moteur = chargerMoteurVariable(fileURLToPath(new URL('../../index.html', import.meta.url)));
const s = synthetiser({ notes: [['C4', 1], ['C4', 1], ['D4', 1], ['E4', 2], ['D4', 1], ['C4', 2]], tempo_bpm: 100, synthese: { graine: 4, consonne: true } });
const piste = moteur.piste(s.echantillons, s.sr);

test('identique au moteur sans changement de réglage, dans les 3 modes', () => {
  assert.doesNotThrow(() => moteur.verifierIdentite(piste));
  for (const n of [0, 1, 2]) assert.deepEqual(moteur.segmenter(piste, n, reglagesDuMode(n)), moteur.original.segment(piste, n));
});

test('un réglage changé change bien le découpage, puis tout revient', () => {
  const avant = JSON.stringify(moteur.segmenter(piste, 1, {}));
  assert.notEqual(JSON.stringify(moteur.segmenter(piste, 1, { min: 0.6 })), avant);
  assert.equal(JSON.stringify(moteur.segmenter(piste, 1, {})), avant);
});
