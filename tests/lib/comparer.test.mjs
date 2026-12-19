// Checks that the scoring itself is right, on hand-made note lists (no audio).
// Run: node --test tests/lib/comparer.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparer, comparerTempo, comparerTonalite } from './comparer.mjs';
import { versMidi } from './notes.mjs';

// reference: one beat per note unless given; detected: four sixteenths per note, laid end to end
const ref = (noms, temps) => { let t = 0; return noms.map((n, k) => { const d = temps ? temps[k] : 1, o = { midi: versMidi(n), temps: d, debut: t }; t += d; return o; }); };
const det = (noms, lens) => { let s = 0; return noms.map((n, k) => { const l = lens ? lens[k] : 4, o = { midi: versMidi(n), len: l, start: s }; s += l; return o; }); };

test('identique : 100 %', () => {
  const r = comparer(det(['C4', 'D4', 'E4']), ref(['C4', 'D4', 'E4']));
  assert.equal(r.score, 100); assert.equal(r.juste, 3); assert.equal(r.precision, 100);
});
test('transposition libre : chanté un ton plus haut reste juste', () => {
  const r = comparer(det(['D4', 'E4', 'F#4']), ref(['C4', 'D4', 'E4']), { transpositionLibre: true });
  assert.equal(r.transposition, 2); assert.equal(r.score, 100);
});
test('transposition libre : chanté une octave plus bas = -12, sans erreur d\'octave', () => {
  const r = comparer(det(['A2', 'A2', 'A2', 'B2', 'C#3']), ref(['A3', 'A3', 'A3', 'B3', 'C#4']), { transpositionLibre: true });
  assert.equal(r.transposition, -12); assert.equal(r.octave, 0); assert.equal(r.score, 100);
});
test('la transposition globale ne cache pas une erreur d\'octave isolée', () => {
  const r = comparer(det(['A2', 'B2', 'C#2', 'B2', 'A2']), ref(['A3', 'B3', 'C#4', 'B3', 'A3']), { transpositionLibre: true });
  assert.equal(r.transposition, -12); assert.equal(r.octave, 1); assert.equal(r.juste, 4);
});
test('la transposition globale ne cache pas une fausse note isolée', () => {
  const r = comparer(det(['A2', 'B2', 'C3', 'B2', 'A2']), ref(['A3', 'B3', 'C#4', 'B3', 'A3']), { transpositionLibre: true });
  assert.equal(r.hauteur, 1); assert.equal(r.demiTon, 1); assert.equal(r.juste, 4);
});
test('la transposition suivante est signalée', () => {
  const r = comparer(det(['A2', 'B2', 'C#3']), ref(['A3', 'B3', 'C#4']), { transpositionLibre: true });
  assert.ok(r.transpositionSuivante); assert.notEqual(r.transpositionSuivante.transposition, -12);
});
test('sans transposition libre, une mélodie chantée un demi-ton trop haut est fausse', () => {
  const r = comparer(det(['C#4', 'D#4', 'F4']), ref(['C4', 'D4', 'E4']));
  assert.equal(r.juste, 0); assert.equal(r.demiTon, 3);
});
test('erreur d\'octave et erreur de hauteur à un demi-ton', () => {
  const r = comparer(det(['C4', 'D5', 'F4', 'G4']), ref(['C4', 'D4', 'E4', 'G4']));
  assert.equal(r.octave, 1); assert.equal(r.hauteur, 1); assert.equal(r.demiTon, 1); assert.equal(r.juste, 2);
});
test('fausse note proche : voix mesurée à moins d\'un demi-ton de la cible', () => {
  const d = det(['C4', 'D4', 'F4']); d[2].hauteurBrute = versMidi('E4') + 0.6;
  const r = comparer(d, ref(['C4', 'D4', 'E4']));
  assert.equal(r.hauteurProche, 1); assert.equal(r.hauteurLoin, 0);
});
test('fausse note loin : voix mesurée à un demi-ton ou plus de la cible', () => {
  const d = det(['C4', 'D4', 'G4']); d[2].hauteurBrute = versMidi('G4') - 0.1;
  const r = comparer(d, ref(['C4', 'D4', 'E4']));
  assert.equal(r.hauteurLoin, 1); assert.equal(r.hauteurProche, 0);
});
test('note tenue coupée en deux = coupure', () => {
  const r = comparer(det(['C4', 'E4', 'E4', 'G4'], [4, 2, 2, 4]), ref(['C4', 'E4', 'G4']));
  assert.equal(r.coupure, 1); assert.equal(r.enTrop, 0); assert.equal(r.segmentation, 1); assert.equal(r.score, 100);
});
test('deux notes répétées lues comme une seule = fusion', () => {
  const r = comparer(det(['A3', 'B3']), ref(['A3', 'A3', 'B3']));
  assert.equal(r.fusion, 1); assert.equal(r.manquante, 0); assert.equal(r.juste, 2);
});
test('deux notes répétées toutes deux absentes = manquantes, pas fusions', () => {
  const r = comparer(det(['C4', 'D4']), ref(['C4', 'A3', 'A3', 'D4']));
  assert.equal(r.manquante, 2); assert.equal(r.fusion, 0);
});
test('note manquante et note en trop ordinaires', () => {
  const r = comparer(det(['C4', 'G4', 'B4']), ref(['C4', 'E4', 'G4']));
  assert.equal(r.manquante, 1); assert.equal(r.enTrop, 1); assert.equal(r.juste, 2);
});
test('rythme : attaques à leur place et durées', () => {
  const r = comparer(det(['C4', 'D4', 'E4', 'F4', 'G4'], [4, 4, 8, 4, 4]), ref(['C4', 'D4', 'E4', 'F4', 'G4'], [1, 1, 2, 1, 1]));
  assert.equal(r.rythme.pourcent, 100); assert.equal(r.rythme.doublesCrochesParTemps, 4); assert.equal(r.duree.pourcent, 100);
});
test('rythme : tempo détecté double = 8 doubles croches par temps, durées toujours justes', () => {
  const r = comparer(det(['C4', 'D4', 'E4', 'F4'], [8, 8, 16, 8]), ref(['C4', 'D4', 'E4', 'F4'], [1, 1, 2, 1]));
  assert.equal(r.rythme.doublesCrochesParTemps, 8); assert.equal(r.duree.pourcent, 100);
});
test('rythme : une attaque très décalée est repérée', () => {
  const d = det(['C4', 'D4', 'E4', 'F4', 'G4', 'A4']); d[3].start += 6;
  const r = comparer(d, ref(['C4', 'D4', 'E4', 'F4', 'G4', 'A4']));
  assert.equal(r.rythme.aLeurPlace, 5);
});
test('tempo : juste, double, moitié', () => {
  assert.equal(comparerTempo(92, 90).etat, 'juste');
  assert.equal(comparerTempo(180, 90).etat, 'double');
  assert.equal(comparerTempo(45, 90).etat, 'moitié');
  assert.equal(comparerTempo(120, 90).etat, 'faux');
});
test('tonalité : juste après transposition, relative', () => {
  assert.equal(comparerTonalite({ tonic: 11, minor: false }, { tonic: 9, minor: false }, 2).etat, 'juste');
  assert.equal(comparerTonalite({ tonic: 6, minor: true }, { tonic: 9, minor: false }, 0).etat, 'relative');
});
test('temps : une respiration entre deux phrases ne fait pas perdre de notes', () => {
  const r1 = ['C4', 'C4', 'C4', 'D4', 'E4', 'D4'], d = det([...r1, ...r1]), rf = ref([...r1, ...r1]);
  rf.forEach((n, k) => { n.phrase = k < 6 ? 0 : 1; });
  for (let k = 6; k < 12; k++) d[k].start += 8;                       // two beats of breath before phrase 2
  const r = comparer(d, rf, { transpositionLibre: true });
  assert.equal(r.score, 100); assert.equal(r.alignementTemporel, true);
});
test('temps : les mêmes notes dans le désordre ne comptent pas comme justes', () => {
  const noms = ['C4', 'C4', 'C4', 'D4', 'E4', 'D4', 'C4', 'E4', 'D4', 'D4', 'C4', 'C4', 'C4', 'C4', 'D4', 'E4', 'D4', 'C4', 'E4', 'D4', 'D4', 'C4'];
  const melange = [...noms].reverse().map((n, k) => (k % 3 ? n : 'E4'));
  const strict = comparer(det(melange), ref(noms), { transpositionLibre: true });
  const sansTemps = comparer(det(melange), ref(noms), { transpositionLibre: true, temps: false });
  assert.ok(strict.score < sansTemps.score, `${strict.score} devrait être < ${sansTemps.score}`);
});
test('temps : une note chantée au mauvais moment n\'est pas comptée juste', () => {
  const d = det(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4']); d[3].start += 9;
  const r = comparer(d, ref(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4']));
  assert.equal(r.juste, 6);
});
