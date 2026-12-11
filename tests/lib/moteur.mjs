// Loads MEKUVO's CURRENT analysis engine straight from index.html (the <script id="dsp"> block),
// so the test bench always measures exactly the code that runs on mekuvo.com. Nothing is copied or changed.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

export function chargerMoteur(cheminIndex) {
  const html = readFileSync(cheminIndex, 'utf8');
  const m = html.match(/<script id="dsp">([\s\S]*?)<\/script>/);
  if (!m) throw new Error(`Moteur introuvable dans ${cheminIndex} : le bloc <script id="dsp"> a disparu ?`);
  const DSP = new Function(`${m[1]}\n;return DSP;`)();
  for (const f of ['analyse', 'quantize', 'key']) if (typeof DSP[f] !== 'function') throw new Error(`Le moteur n'expose plus DSP.${f}`);
  const empreinte = createHash('sha256').update(m[1]).digest('hex').slice(0, 12);
  return { DSP, empreinte, lignes: m[1].split('\n').length };
}

// Same calls, in the same order, as the app after a recording (index.html: analyseAndLoad then build):
// analyse(level) -> quantize(raw, bpm, t0) -> key(notes). "Original" correction: notes as detected, no snapping.
export function analyser(DSP, echantillons, sr, niveau, tempoImpose = 0) {
  const t = performance.now();
  const a = DSP.analyse(echantillons, sr, niveau, tempoImpose, null);
  const q = DSP.quantize(a.raw, a.bpm, a.t0);
  const k = DSP.key(q.notes);
  // hauteurBrute: the pitch the engine measured for that note before rounding (MIDI, with decimals)
  const notes = q.notes.map(n => ({ ...n, hauteurBrute: a.raw[n.idx] ? a.raw[n.idx].midi : null }));
  return { notes, bpm: a.bpm, tonalite: k, brut: a.raw.length, ms: Math.round(performance.now() - t) };
}
