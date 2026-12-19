// EXPERIMENTS ONLY. Loads the engine from index.html like moteur.mjs, but in a copy kept in memory whose
// note-cutting settings (function segment) can be changed between two runs. index.html is never written to,
// the pitch tracker (YIN, function track) is not touched, and with no setting changed this copy gives exactly
// the same notes as the real engine (checked by verifierIdentite).
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Settings of segment(): the 8 per-mode values of its table P, plus 3 constants written in the code.
// Times in seconds unless noted; one frame = 12 ms.
export const PARAMETRES = {
  min:    { modes: [0.12, 0.09, 0.07], role: "durée minimale d'une note (s) : plus court, la note est jetée" },
  absorb: { modes: [0.2, 0.17, 0.09], role: 'une note plus courte que ceci (s), collée à une voisine à moins de 1,6 demi-ton, est absorbée par elle (glissé, attaque)' },
  hold:   { modes: [8, 5, 3], role: 'nombre d’images (12 ms) à une autre hauteur avant de commencer une nouvelle note' },
  saut:   { modes: [0.8, 0.8, 0.8], constante: true, role: 'écart (demi-tons) au centre de la note en cours au-delà duquel la hauteur est jugée « ailleurs »' },
  dip:    { modes: [0.12, 0.22, 0.35], role: 'creux de volume, relatif au maximum de la note, qui peut séparer deux notes de même hauteur' },
  remonte:{ modes: [3, 3, 3], constante: true, role: 'le volume doit remonter à ce multiple du creux (et à la moitié du maximum) pour couper la note en deux' },
  re:     { modes: [0.1, 0.25, 0.4], role: 'silence relatif au maximum de la note précédente sous lequel la note suivante est une nouvelle attaque (jamais recollée)' },
  glue:   { modes: [0.12, 0.07, 0.04], role: 'deux notes de même demi-ton séparées de moins que ceci (s) sont recollées, sauf nouvelle attaque' },
  bridge: { modes: [12, 8, 4], role: 'trou de détection comblé jusqu’à ce nombre d’images, si la hauteur reprend au même endroit' },
  bE:     { modes: [0.1, 0.25, 0.4], role: 'le trou n’est comblé que si le volume y reste au-dessus de cette part du volume autour' },
  porte:  { modes: [0.08, 0.08, 0.08], constante: true, role: 'seuil de volume (part du 95e centile) sous lequel une image est traitée comme un silence' },
};

// exact pieces of code replaced in the in-memory copy; if one is missing the engine changed and nothing runs
const REMPLACEMENTS = [
  ['absorb:[0.2,0.17,0.09][L]};', 'absorb:[0.2,0.17,0.09][L]}; Object.assign(P, __R.P);'],
  ['if(Math.abs(d)<0.8){', 'if(Math.abs(d)<__R.saut){'],
  ['rms[i]>Math.max(3*rms[cur.dip],0.5*cur.peak)', 'rms[i]>Math.max(__R.remonte*rms[cur.dip],0.5*cur.peak)'],
  ['[Math.floor(n*0.95)]||0)*0.08;', '[Math.floor(n*0.95)]||0)*__R.porte;'],
];

export function chargerMoteurVariable(cheminIndex) {
  const html = readFileSync(cheminIndex, 'utf8');
  const m = html.match(/<script id="dsp">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('Moteur introuvable dans index.html');
  let src = m[1];
  for (const [avant, apres] of REMPLACEMENTS) {
    if (src.split(avant).length !== 2) throw new Error(`Le code de segment() a changé (« ${avant} » introuvable ou en double) : mettre à jour tests/lib/moteur-variable.mjs`);
    src = src.replace(avant, apres);
  }
  const R = { P: {}, saut: 0.8, remonte: 3, porte: 0.08 };
  const DSP = new Function('__R', `${src}\n;return DSP;`)(R);
  const original = new Function(`${m[1]}\n;return DSP;`)();
  // reglages: { min, absorb, hold, saut, dip, remonte, re, glue, bridge, bE, porte } (missing = value of the mode)
  const segmenter = (piste, niveau, reglages = {}) => {
    R.P = {}; for (const k of ['min', 'absorb', 'hold', 'dip', 're', 'glue', 'bridge', 'bE']) if (reglages[k] != null) R.P[k] = reglages[k];
    R.saut = reglages.saut ?? 0.8; R.remonte = reglages.remonte ?? 3; R.porte = reglages.porte ?? 0.08;
    return DSP.segment(piste, niveau);
  };
  return {
    piste: (x, sr) => original.trackOf(x, sr), segmenter, original,
    empreinte: createHash('sha256').update(m[1]).digest('hex').slice(0, 12),
    verifierIdentite(piste) {
      for (const niv of [0, 1, 2]) {
        const a = JSON.stringify(original.segment(piste, niv)), b = JSON.stringify(segmenter(piste, niv, {}));
        const c = JSON.stringify(segmenter(piste, niv, reglagesDuMode(niv)));
        if (a !== b || a !== c) throw new Error(`La copie de réglage ne redonne pas les notes du moteur (mode ${niv})`);
      }
    },
  };
}

export const reglagesDuMode = niv => Object.fromEntries(Object.entries(PARAMETRES).map(([k, p]) => [k, p.modes[niv]]));
