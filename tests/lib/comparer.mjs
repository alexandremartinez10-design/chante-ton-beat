// Compares the notes found by the engine with the reference notes of a melody.
//
// 1. Transposition: a singer rarely sings in the written key. When "transposition_libre" is true, every shift
//    from -24 to +24 semitones is tried and the one that aligns best is kept (reported as "transposition").
// 2. Alignment: classic edit-distance alignment of the two note sequences (order matters, timing does not).
// 3. Each step of the alignment becomes one category:
//      juste      same note (after the global transposition)
//      octave     same note name, wrong octave
//      hauteur    wrong note (demi-ton: one semitone away, a typical intonation error)
//      manquante  reference note not found;   fusion  = it repeats its neighbour and was merged into it
//      en trop    detected note not expected; coupure = it repeats its neighbour, a held note cut in two
//    Segmentation errors = fusions + coupures.
// 4. Durations: for matched notes, detected length vs written length, after removing a global tempo factor.

// A wrong note costs a bit more than one missing/extra note, so that when the two readings tie,
// the alignment keeps the real matches (C G B against C E G = one missing E, one extra B, two right notes).
const COUT = { juste: 0, octave: 0.6, hauteur: 1.2, indel: 1 };

function aligner(det, ref) {
  const n = det.length, m = ref.length;
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  for (let i = 1; i <= n; i++) D[i][0] = i * COUT.indel;
  for (let j = 1; j <= m; j++) D[0][j] = j * COUT.indel;
  const sub = (a, b) => (a === b ? COUT.juste : (a - b) % 12 === 0 ? COUT.octave : COUT.hauteur);
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      D[i][j] = Math.min(D[i - 1][j - 1] + sub(det[i - 1], ref[j - 1]), D[i - 1][j] + COUT.indel, D[i][j - 1] + COUT.indel);
  const pas = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && Math.abs(D[i][j] - (D[i - 1][j - 1] + sub(det[i - 1], ref[j - 1]))) < 1e-9) { pas.push(['diag', i - 1, j - 1]); i--; j--; }
    else if (i > 0 && Math.abs(D[i][j] - (D[i - 1][j] + COUT.indel)) < 1e-9) { pas.push(['trop', i - 1, -1]); i--; }
    else { pas.push(['manque', -1, j - 1]); j--; }
  }
  return { cout: D[n][m], pas: pas.reverse() };
}

export function comparer(notesDetectees, reference, options = {}) {
  const det = notesDetectees.map(n => n.midi);
  const refBase = reference.map(n => n.midi);
  const decalages = options.transpositionLibre ? Array.from({ length: 49 }, (_, k) => k - 24) : [0];
  let meilleur = null;
  for (const s of decalages) {
    const r = aligner(det, refBase.map(x => x + s));
    if (!meilleur || r.cout < meilleur.cout - 1e-9 || (Math.abs(r.cout - meilleur.cout) < 1e-9 && Math.abs(s) < Math.abs(meilleur.s))) meilleur = { ...r, s };
  }
  const ref = refBase.map(x => x + meilleur.s);
  const c = { juste: 0, octave: 0, hauteur: 0, demiTon: 0, manquante: 0, fusion: 0, enTrop: 0, coupure: 0 };
  const detail = [], paires = [];
  for (const [t, i, j] of meilleur.pas) {
    if (t === 'diag') {
      const d = det[i] - ref[j];
      if (d === 0) c.juste++;
      else if (d % 12 === 0) c.octave++;
      else { c.hauteur++; if (Math.abs(d) === 1) c.demiTon++; }
      detail.push({ type: d === 0 ? 'juste' : d % 12 === 0 ? 'octave' : 'hauteur', ref: ref[j], det: det[i], ecart: d });
      if (d % 12 === 0) paires.push([i, j]);
    } else if (t === 'trop') {
      const coupure = det[i] === det[i - 1] || det[i] === det[i + 1];
      if (coupure) c.coupure++; else c.enTrop++;
      detail.push({ type: coupure ? 'coupure' : 'en trop', det: det[i] });
    } else {
      const fusion = ref[j] === ref[j - 1] || ref[j] === ref[j + 1];
      if (fusion) c.fusion++; else c.manquante++;
      detail.push({ type: fusion ? 'fusion' : 'manquante', ref: ref[j] });
    }
  }
  // Durations of matched notes, in sixteenths, against the written length in beats (x4).
  let duree = null;
  if (paires.length >= 3 && reference.every(n => n.temps > 0)) {
    const rap = paires.map(([i, j]) => notesDetectees[i].len / (reference[j].temps * 4)).sort((a, b) => a - b);
    const facteur = rap[rap.length >> 1];
    const justes = rap.filter(x => x / facteur >= 0.67 && x / facteur <= 1.5).length;
    duree = { justes, total: rap.length, pourcent: Math.round((100 * justes) / rap.length), facteurTempo: Math.round(facteur * 100) / 100 };
  }
  const total = reference.length;
  return {
    transposition: meilleur.s,
    notesReference: total,
    notesDetectees: det.length,
    ...c,
    segmentation: c.fusion + c.coupure,
    score: Math.round((1000 * c.juste) / total) / 10,
    fMesure: Math.round((1000 * 2 * c.juste) / (total + det.length)) / 10,
    duree,
    detail,
  };
}

export function comparerTempo(detecte, attendu) {
  if (!attendu) return { etat: 'non renseigné', detecte };
  const r = detecte / attendu;
  const proche = (x, cible, tol) => Math.abs(x / cible - 1) <= tol;
  const etat = proche(r, 1, 0.06) ? 'juste' : proche(r, 2, 0.06) ? 'double' : proche(r, 0.5, 0.06) ? 'moitié' : 'faux';
  return { etat, detecte, attendu, ecartPourcent: Math.round((r - 1) * 1000) / 10 };
}

export function comparerTonalite(detectee, attendue, transposition) {
  if (!attendue) return { etat: 'non renseignée' };
  const cible = { tonic: (((attendue.tonic + transposition) % 12) + 12) % 12, minor: attendue.minor };
  if (detectee.tonic === cible.tonic && detectee.minor === cible.minor) return { etat: 'juste', cible };
  const relative = cible.minor ? (cible.tonic + 3) % 12 : (cible.tonic + 9) % 12;
  if (detectee.minor !== cible.minor && detectee.tonic === relative) return { etat: 'relative', cible };
  return { etat: 'fausse', cible };
}
