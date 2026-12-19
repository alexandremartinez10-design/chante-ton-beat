// Checks of the comparison in seconds (node --test tests/lib/notes-secondes.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluerNotes, evaluerF0, apparier, hzVersMidi } from './notes-secondes.mjs';

const N = (debut, fin, midi) => ({ debut, fin, midi });
const ref = [N(0, 0.5, 60), N(0.5, 1, 62), N(1, 1.5, 64), N(1.5, 2, 65)];

test('identique : tout juste, F = 1', () => {
  const r = evaluerNotes(ref, ref);
  assert.equal(r.juste, 4); assert.equal(r.cOnP.f, 1); assert.equal(r.cOnPOff.f, 1);
  assert.equal(r.manquante + r.enTrop + r.octave + r.fausseNote + r.fusion + r.coupure, 0);
});

test('tolérances : 40 ms et 40 cents passent, 60 ms ou 60 cents non', () => {
  assert.equal(evaluerNotes([N(0, 0.5, 60)], [N(0.04, 0.5, 60.4)]).juste, 1);
  assert.equal(evaluerNotes([N(0, 0.5, 60)], [N(0.06, 0.5, 60)]).juste, 0);
  assert.equal(evaluerNotes([N(0, 0.5, 60)], [N(0, 0.5, 60.6)]).juste, 0);
});

test('fin : juste sans la bonne fin si la note est beaucoup trop courte', () => {
  const r = evaluerNotes([N(0, 1, 60)], [N(0, 0.5, 60)]);
  assert.equal(r.cOnP.n, 1); assert.equal(r.cOnPOff.n, 0);
});

test("erreur d'octave identifiée", () => {
  const det = ref.map((n, i) => i === 2 ? { ...n, midi: n.midi - 12 } : n);
  const r = evaluerNotes(ref, det);
  assert.equal(r.juste, 3); assert.equal(r.octave, 1); assert.equal(r.fausseNote, 0);
});

test('fausse note identifiée', () => {
  const det = ref.map((n, i) => i === 1 ? { ...n, midi: 63.2 } : n);
  const r = evaluerNotes(ref, det);
  assert.equal(r.juste, 3); assert.equal(r.fausseNote, 1);
});

test('fusion : deux notes répétées détectées en une seule', () => {
  const R = [N(0, 0.5, 60), N(0.5, 1, 60), N(1, 1.5, 62)];
  const r = evaluerNotes(R, [N(0, 1, 60), N(1, 1.5, 62)]);
  assert.equal(r.juste, 2); assert.equal(r.fusion, 1); assert.equal(r.manquante, 0);
});

test('coupure : une note tenue détectée en deux morceaux', () => {
  const R = [N(0, 1, 60), N(1, 1.5, 62)];
  const r = evaluerNotes(R, [N(0, 0.5, 60), N(0.5, 1, 60), N(1, 1.5, 62)]);
  assert.equal(r.juste, 2); assert.equal(r.coupure, 1); assert.equal(r.enTrop, 0);
});

test('manquante et en trop', () => {
  const r = evaluerNotes(ref, [ref[0], ref[1], ref[2], N(3, 3.4, 70)]);
  assert.equal(r.juste, 3); assert.equal(r.manquante, 1); assert.equal(r.enTrop, 1);
  assert.equal(r.cOnP.precision, 0.75); assert.equal(r.cOnP.rappel, 0.75);
});

test('appariement maximal : pas de note comptée deux fois', () => {
  // two detected notes close to two reference notes, the greedy choice would pair only one
  const R = [N(0, 0.3, 60), N(0.06, 0.3, 60)], D = [N(0.03, 0.3, 60), N(0.1, 0.3, 60)];
  assert.equal(evaluerNotes(R, D).juste, 2);
  assert.equal(apparier(2, 1, () => true).length, 1);
});

test('symétrie : accord entre deux annotateurs', () => {
  const B = [N(0.02, 0.5, 60.1), N(0.5, 1, 62), N(1.3, 1.5, 64)];
  assert.equal(evaluerNotes(ref, B).cOnP.f, evaluerNotes(B, ref).cOnP.f);
});

test('F0 image par image', () => {
  const t = [0, 0.01, 0.02, 0.03], hz = [0, 440, 440, 440], f0 = [0, 440, 880, 0];
  const r = evaluerF0(t, hz, f0, 0.01);
  assert.equal(r.voises, 3); assert.ok(Math.abs(r.rpa - 1 / 3) < 1e-9); assert.ok(Math.abs(r.rca - 2 / 3) < 1e-9);
  assert.ok(Math.abs(r.rappelVoise - 2 / 3) < 1e-9); assert.equal(r.fausseAlarme, 0);
  assert.equal(Math.round(hzVersMidi(261.63)), 60);
});
