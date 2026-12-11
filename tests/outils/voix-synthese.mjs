// FICTIONAL test voices only. Builds a sung-like signal from a reference melody (harmonic voice with
// vibrato, slow pitch drift, glided attacks, timing jitter and background noise) so the bench can run
// before real recordings exist, and so GitHub Actions has something to measure. It is NOT a human voice:
// scores obtained on it say nothing about real users.
//
// Usage: node tests/outils/voix-synthese.mjs tests/melodies/fictif-01-gamme.json   (writes the file named in "audio")

import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { ecrireWav } from '../lib/wav.mjs';
import { versMidi } from '../lib/notes.mjs';

function hasard(graine) {
  let s = graine >>> 0 || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

export function synthetiser(fiche) {
  const p = { vibrato_cents: 25, derive_cents: 0, justesse_cents: 10, glisse_cents: 60, decalage_ms: 15, bruit_db: -50, consonne: false, articulation: 0.88, graine: 1, ...fiche.synthese };
  const sr = 44100, rnd = hasard(p.graine), bpm = fiche.tempo_bpm, temps = 60 / bpm;
  const notes = fiche.notes.map(([nom, t]) => ({ midi: nom === '-' ? null : versMidi(nom), temps: t }));
  const totalTemps = notes.reduce((a, n) => a + n.temps, 0), debut = 0.6, duree = debut + totalTemps * temps + 0.8;
  const x = new Float32Array(Math.ceil(duree * sr));
  const gaus = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const bruit = Math.pow(10, p.bruit_db / 20);
  for (let i = 0; i < x.length; i++) x[i] = bruit * gaus() * 0.5;
  let t0 = debut;
  for (const n of notes) {
    const longueur = n.temps * temps;
    if (n.midi != null) {
      const decal = ((rnd() * 2 - 1) * p.decalage_ms) / 1000, desaccord = (rnd() * 2 - 1) * p.justesse_cents;
      const s0 = Math.max(0, Math.round((t0 + decal) * sr)), dur = longueur * p.articulation, nS = Math.round(dur * sr);
      let phase = 0;
      for (let k = 0; k < nS && s0 + k < x.length; k++) {
        const t = k / sr, prog = (t0 + t) / duree;
        const cents = desaccord + p.derive_cents * prog - p.glisse_cents * Math.exp(-t / 0.035) + (t > 0.15 ? p.vibrato_cents * Math.sin(2 * Math.PI * 5.5 * t) : 0);
        const f = 440 * Math.pow(2, (n.midi - 69 + cents / 100) / 12);
        phase += (2 * Math.PI * f) / sr;
        let v = 0;
        for (let h = 1; h <= 8; h++) v += Math.sin(h * phase) / Math.pow(h, 1.3);
        const env = Math.min(1, t / 0.03) * Math.min(1, (dur - t) / 0.04);
        x[s0 + k] += 0.22 * v * env;
      }
      if (p.consonne) for (let k = 0; k < 0.015 * sr && s0 + k < x.length; k++) x[s0 + k] += 0.15 * gaus() * (1 - k / (0.015 * sr));
    }
    t0 += longueur;
  }
  return { echantillons: x, sr };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const chemin = process.argv[2];
  const fiche = JSON.parse(readFileSync(chemin, 'utf8'));
  if (!fiche.fictif) throw new Error('Ce générateur ne sert qu\'aux fiches marquées "fictif": true');
  const sortie = resolve(dirname(chemin), '..', fiche.audio);
  mkdirSync(dirname(sortie), { recursive: true });
  const { echantillons, sr } = synthetiser(fiche);
  ecrireWav(sortie, echantillons, sr);
  console.log(`Voix FICTIVE écrite : ${sortie}`);
}
