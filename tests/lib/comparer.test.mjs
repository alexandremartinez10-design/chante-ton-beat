// Checks that the scoring itself is right, on hand-made note lists (no audio). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparer, comparerTempo, comparerTonalite } from './comparer.mjs';
import { versMidi } from './notes.mjs';

const ref = noms => noms.map(n => ({ midi: versMidi(n), temps: 1 }));
const det = noms => noms.map(n => ({ midi: versMidi(n), len: 4 }));

test('identique : 100 %', () => {
  const r = comparer(det(['C4', 'D4', 'E4']), ref(['C4', 'D4', 'E4']));
  assert.equal(r.score, 100); assert.equal(r.juste, 3);
});
test('transposition libre : chanté un ton plus haut reste juste', () => {
  const r = comparer(det(['D4', 'E4', 'F#4']), ref(['C4', 'D4', 'E4']), { transpositionLibre: true });
  assert.equal(r.transposition, 2); assert.equal(r.score, 100);
});
test('sans transposition libre, une mélodie chantée un demi-ton trop haut est fausse', () => {
  const r = comparer(det(['C#4', 'D#4', 'F4']), ref(['C4', 'D4', 'E4']));
  assert.equal(r.juste, 0); assert.equal(r.demiTon, 3);
});
test('erreur d\'octave et erreur de hauteur à un demi-ton', () => {
  const r = comparer(det(['C4', 'D5', 'F4', 'G4']), ref(['C4', 'D4', 'E4', 'G4']));
  assert.equal(r.octave, 1); assert.equal(r.hauteur, 1); assert.equal(r.demiTon, 1); assert.equal(r.juste, 2);
});
test('note tenue coupée en deux = coupure', () => {
  const r = comparer(det(['C4', 'E4', 'E4', 'G4']), ref(['C4', 'E4', 'G4']));
  assert.equal(r.coupure, 1); assert.equal(r.enTrop, 0); assert.equal(r.segmentation, 1); assert.equal(r.score, 100);
});
test('deux notes répétées lues comme une seule = fusion', () => {
  const r = comparer(det(['A3', 'B3']), ref(['A3', 'A3', 'B3']));
  assert.equal(r.fusion, 1); assert.equal(r.manquante, 0); assert.equal(r.juste, 2);
});
test('note manquante et note en trop ordinaires', () => {
  const r = comparer(det(['C4', 'G4', 'B4']), ref(['C4', 'E4', 'G4']));
  assert.equal(r.manquante, 1); assert.equal(r.enTrop, 1); assert.equal(r.juste, 2);
});
test('durées : longueur détectée comparée à la longueur écrite', () => {
  const d = [{ midi: 60, len: 4 }, { midi: 62, len: 4 }, { midi: 64, len: 8 }, { midi: 65, len: 4 }];
  const r = comparer(d, [{ midi: 60, temps: 1 }, { midi: 62, temps: 1 }, { midi: 64, temps: 2 }, { midi: 65, temps: 3 }]);
  assert.equal(r.duree.justes, 3); assert.equal(r.duree.total, 4);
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
