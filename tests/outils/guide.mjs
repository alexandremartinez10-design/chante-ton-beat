// Builds a guide recording for a catalogue melody: 4 clicks, then the melody played by a simple piano-like
// sound, at the chosen tempo and in a register that suits the voice. The singer listens to it BEFORE
// recording, then sings alone (the guide must not play during the recording). Made on this computer, no voice.
//
//   node tests/outils/guide.mjs frere-jacques --voix aigue --tempo 100
//   node tests/outils/guide.mjs au-clair-de-la-lune --phrases 1-2 --voix grave
// writes tests/guides/<melodie>-<voix>-<tempo>.wav and prints the notes to sing.

import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ecrireWav } from '../lib/wav.mjs';
import { chargerCatalogue, notesDeReference } from '../lib/fiches.mjs';
import { nomDe } from '../lib/notes.mjs';

const ICI = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// register of each voice type, as a shift from the catalogue (written around C4)
export const REGISTRES = { grave: -12, medium: -3, aigue: 2 };

export function fabriquerGuide(notes, tempo, decalage) {
  const sr = 44100, temps = 60 / tempo, fin = notes.length ? notes[notes.length - 1].debut + notes[notes.length - 1].temps : 0;
  const x = new Float32Array(Math.ceil(((4 + fin) * temps + 1.5) * sr));
  for (let k = 0; k < 4; k++) {   // 4 clicks
    const s0 = Math.round(k * temps * sr), f = k === 0 ? 1600 : 1100;
    for (let i = 0; i < 0.05 * sr; i++) x[s0 + i] += 0.4 * Math.sin((2 * Math.PI * f * i) / sr) * Math.exp(-i / (0.01 * sr));
  }
  for (const n of notes) {
    const f = 440 * Math.pow(2, (n.midi + decalage - 69) / 12), s0 = Math.round((4 + n.debut) * temps * sr), d = n.temps * temps * 0.95;
    for (let i = 0; i < d * sr && s0 + i < x.length; i++) {
      const t = i / sr, env = Math.min(1, t / 0.005) * Math.exp(-t * 1.8) * Math.min(1, (d - t) / 0.05);
      x[s0 + i] += 0.3 * env * (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t) + 0.15 * Math.sin(6 * Math.PI * f * t));
    }
  }
  return { x, sr };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2), val = k => (a.includes(k) ? a[a.indexOf(k) + 1] : null);
  const id = a[0], voix = val('--voix') || 'medium', tempo = Number(val('--tempo') || 90);
  const catalogue = chargerCatalogue(ICI);
  if (!catalogue[id]) { console.log(`Mélodie inconnue. Choix : ${Object.keys(catalogue).join(', ')}`); process.exit(1); }
  if (!(voix in REGISTRES)) { console.log('--voix : grave, medium ou aigue'); process.exit(1); }
  const { notes } = notesDeReference({ id: 'guide', reference: { melodie: id, phrases: val('--phrases') || undefined } }, catalogue);
  const { x, sr } = fabriquerGuide(notes, tempo, REGISTRES[voix]);
  const sortie = join(ICI, 'guides', `${id}-${voix}-${tempo}.wav`);
  mkdirSync(dirname(sortie), { recursive: true });
  ecrireWav(sortie, x, sr);
  console.log(`Guide écrit : tests/guides/${id}-${voix}-${tempo}.wav (4 clics puis la mélodie, ${tempo} à la noire)`);
  console.log(`Notes à chanter : ${notes.map(n => nomDe(n.midi + REGISTRES[voix])).join(' ')}`);
}
