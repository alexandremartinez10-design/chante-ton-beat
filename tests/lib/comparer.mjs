// Compares the notes found by the engine with the reference notes of a melody.
//
// 1. Transposition. A singer rarely sings in the written key or octave. When "transposition_libre" is true,
//    every shift from -24 to +24 semitones is tried; the one giving the cheapest alignment is kept. It is ONE
//    shift for the whole recording (a change of register), so it cannot hide an error on a single note: a note
//    sung or detected an octave off, or a semitone off, is still counted. The runner-up shift and its score are
//    reported so a doubtful choice is visible.
// 2. Alignment. Edit-distance alignment of the two sequences (order of notes). A wrong note costs 1.2,
//    a missing or extra note 1, an octave-only error 0.6: when two readings tie, real matches are kept.
// 3. Categories, one per alignment step:
//      juste      right note
//      octave     right note name, wrong octave
//      hauteur    wrong note. Split by what the engine measured on the voice ("hauteurBrute", before rounding):
//                 "proche" the measured pitch is less than one semitone from the target: the singer most likely
//                          aimed at the right note but was a bit flat or sharp, and rounding went to the neighbour.
//                          A smarter intonation correction (key, drift, context) can recover these.
//                 "loin"   one semitone or more away: a real wrong note, or a misread of the pitch tracker
//                          (the bench cannot tell those two apart).
//      manquante  reference note not found.  fusion  = it repeats a neighbour that WAS found: two notes merged.
//      en trop    detected note not expected. coupure = it repeats a neighbour that WAS matched: a held note cut.
// 4. Rhythm. Matched notes are placed on a straight line "detected start (sixteenths) = a x written start
//    (beats) + b", fitted robustly. "Attaques a leur place" = within 1.5 sixteenths of that line. The slope a
//    is about 4 when the engine's tempo is right, 8 when it found twice the tempo, 2 for half.
// 5. Durations. Matched notes whose detected length is within x1.5 of the written length x a.

const COUT = { juste: 0, octave: 0.6, hauteur: 1.2, indel: 1 };
const sub = (a, b) => (a === b ? COUT.juste : (a - b) % 12 === 0 ? COUT.octave : COUT.hauteur);

function aligner(det, ref, permis) {
  const n = det.length, m = ref.length;
  const subP = (i, j) => (permis && !permis(i, j) ? Infinity : sub(det[i], ref[j]));
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  for (let i = 1; i <= n; i++) D[i][0] = i * COUT.indel;
  for (let j = 1; j <= m; j++) D[0][j] = j * COUT.indel;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      D[i][j] = Math.min(D[i - 1][j - 1] + subP(i - 1, j - 1), D[i - 1][j] + COUT.indel, D[i][j - 1] + COUT.indel);
  const pas = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && Math.abs(D[i][j] - (D[i - 1][j - 1] + subP(i - 1, j - 1))) < 1e-9) { pas.push(['diag', i - 1, j - 1]); i--; j--; }
    else if (i > 0 && Math.abs(D[i][j] - (D[i - 1][j] + COUT.indel)) < 1e-9) { pas.push(['trop', i - 1, -1]); i--; }
    else { pas.push(['manque', -1, j - 1]); j--; }
  }
  return { cout: D[n][m], pas: pas.reverse() };
}
const justesDe = (r, det, ref) => r.pas.filter(([t, i, j]) => t === 'diag' && det[i] === ref[j]).length;

function droite(points) {
  const fit = pts => {
    const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
    let sxy = 0, sxx = 0; for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; }
    const a = sxx > 0 ? sxy / sxx : 4; return { a, b: my - a * mx };
  };
  let f = fit(points);
  for (let k = 0; k < 2; k++) {
    const garde = points.filter(([x, y]) => Math.abs(y - (f.a * x + f.b)) <= 3);
    if (garde.length >= 3) f = fit(garde);
  }
  return f;
}

// ---- timing ----
// A pitch-only alignment can pair notes that share a pitch but are sung at another moment: on a melody made of
// 3 pitches, the same notes in a random order already score high. So a pair only counts if the note starts at
// the right moment. Model: inside a phrase the singer keeps a roughly steady tempo (detected start = a x written
// start + b, in the engine's sixteenths); between two phrases they may breathe as long as they like.
// Window: a detected note must be closer to its own expected moment than to the moments of the notes written
// just before and after it (half the gap on each side, at least one sixteenth). This adapts to fast notes and to
// whatever tempo grid the engine chose.
// Fitting, in 3 passes: (1) pitch-only alignment, (2) a global tempo + one offset per phrase chosen to fit the most
// pairs, realign, (3) tempo and offset refitted phrase by phrase on the pairs kept in (2), realign.
const mediane = v => { const t = [...v].sort((p, q) => p - q); return t.length ? t[t.length >> 1] : null; };
const fitLigne = pts => {
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxy = 0, sxx = 0; for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; }
  const a = sxx > 0 ? sxy / sxx : null; return a == null ? null : { a, b: my - a * mx };
};
function fenetres(reference) {
  // half the written gap to the previous / next note of the same phrase, in beats
  return reference.map((r, j) => {
    const prev = reference[j - 1], next = reference[j + 1], ph = r.phrase || 0;
    const g1 = prev && (prev.phrase || 0) === ph ? r.debut - prev.debut : null, g2 = next && (next.phrase || 0) === ph ? next.debut - r.debut : null;
    const g = g1 == null ? g2 : g2 == null ? g1 : Math.min(g1, g2);
    return g == null ? 1 : g / 2;
  });
}
function permisDepuis(lignes, reference, demi) {
  const f = (i, j, det) => {
    const l = lignes[reference[j].phrase || 0];
    if (!l) return false;
    return Math.abs(det[i].start - (l.a * reference[j].debut + l.b)) <= Math.max(1, demi[j] * l.a);
  };
  return f;
}
function lignesGlobales(a, paires, notesDetectees, reference, nbPhrases) {
  const l = [];
  for (let p = 0; p < nbPhrases; p++) {
    const b = mediane(paires.filter(([, j]) => (reference[j].phrase || 0) === p).map(([i, j]) => notesDetectees[i].start - a * reference[j].debut));
    l[p] = b == null ? null : { a, b };
  }
  for (let p = 1; p < nbPhrases; p++) if (!l[p] && l[p - 1]) l[p] = l[p - 1];
  for (let p = nbPhrases - 2; p >= 0; p--) if (!l[p] && l[p + 1]) l[p] = l[p + 1];
  return l;
}
function modeleTemps(paires, notesDetectees, reference) {
  if (paires.length < 3) return null;
  const phr = j => reference[j].phrase || 0, nbPhrases = Math.max(...reference.map(n => n.phrase || 0)) + 1, demi = fenetres(reference);
  const candidats = [];
  const g = fitLigne(paires.map(([i, j]) => [reference[j].debut, notesDetectees[i].start])); if (g) candidats.push(g.a);
  for (let k = 1; k < paires.length; k++) {
    const [i0, j0] = paires[k - 1], [i1, j1] = paires[k], dx = reference[j1].debut - reference[j0].debut;
    if (phr(j0) === phr(j1) && dx > 0) candidats.push((notesDetectees[i1].start - notesDetectees[i0].start) / dx);
  }
  let meilleur = null;
  for (const a of candidats) {
    if (!(a > 0.5 && a < 32)) continue;
    const lignes = lignesGlobales(a, paires, notesDetectees, reference, nbPhrases), permis = permisDepuis(lignes, reference, demi);
    const n = paires.filter(([i, j]) => permis(i, j, notesDetectees)).length;
    if (!meilleur || n > meilleur.n) meilleur = { n, a, lignes };
  }
  return meilleur && { ...meilleur, demi, nbPhrases };
}
// pass 3: one line per phrase, fitted on the pairs that pass 2 kept (falls back to the global tempo)
function affiner(modele, paires, notesDetectees, reference) {
  const lignes = [];
  for (let p = 0; p < modele.nbPhrases; p++) {
    const pts = paires.filter(([, j]) => (reference[j].phrase || 0) === p).map(([i, j]) => [reference[j].debut, notesDetectees[i].start]);
    const l = pts.length >= 3 ? fitLigne(pts) : null;
    lignes[p] = l && l.a > 0.5 * modele.a && l.a < 2 * modele.a ? l
      : pts.length ? { a: modele.a, b: mediane(pts.map(([x, y]) => y - modele.a * x)) } : modele.lignes[p];
  }
  return lignes;
}

export function comparer(notesDetectees, reference, options = {}) {
  const det = notesDetectees.map(n => n.midi);
  const refBase = reference.map(n => n.midi);
  const avecTemps = options.temps !== false && notesDetectees.every(n => n.start != null) && reference.every(n => n.debut != null);
  const decalages = options.transpositionLibre ? Array.from({ length: 49 }, (_, k) => k - 24) : [0];

  // for each shift: pitch-only alignment, then up to two timed realignments (see "timing" above)
  const essayer = s => {
    const ref = refBase.map(x => x + s);
    const p1 = aligner(det, ref);
    if (!avecTemps) return { s, ...p1, carteOk: false };
    const pairesDe = r => r.pas.filter(([t, i, j]) => t === 'diag' && (det[i] - ref[j]) % 12 === 0).map(([, i, j]) => [i, j]);
    const modele = modeleTemps(pairesDe(p1), notesDetectees, reference);
    if (!modele) return { s, ...p1, carteOk: false };
    const p2 = aligner(det, ref, (i, j) => permisDepuis(modele.lignes, reference, modele.demi)(i, j, notesDetectees));
    const lignes = affiner(modele, pairesDe(p2), notesDetectees, reference);
    const p3 = aligner(det, ref, (i, j) => permisDepuis(lignes, reference, modele.demi)(i, j, notesDetectees));
    return { s, ...(p3.cout <= p2.cout ? p3 : p2), carteOk: true };
  };
  const essais = decalages.map(essayer).sort((p, q) => p.cout - q.cout || Math.abs(p.s) - Math.abs(q.s));
  const meilleur = essais[0], second = essais[1];
  const ref = refBase.map(x => x + meilleur.s);

  const appariesDet = new Set(), appariesRef = new Set();
  for (const [t, i, j] of meilleur.pas) if (t === 'diag') { appariesDet.add(i); appariesRef.add(j); }

  const c = { juste: 0, octave: 0, hauteur: 0, hauteurProche: 0, hauteurLoin: 0, demiTon: 0, manquante: 0, fusion: 0, enTrop: 0, coupure: 0 };
  const detail = [], paires = [];
  for (const [t, i, j] of meilleur.pas) {
    if (t === 'diag') {
      const d = det[i] - ref[j];
      const brute = notesDetectees[i].hauteurBrute;
      const e = { type: d === 0 ? 'juste' : d % 12 === 0 ? 'octave' : 'hauteur', ref: ref[j], det: det[i], ecart: d };
      if (d === 0) c.juste++;
      else if (d % 12 === 0) c.octave++;
      else {
        c.hauteur++;
        if (Math.abs(d) === 1) c.demiTon++;
        if (brute != null) {
          e.ecartMesure = Math.round((brute - ref[j]) * 100) / 100;
          e.origine = Math.abs(brute - ref[j]) < 1 ? 'proche' : 'loin';
          if (e.origine === 'proche') c.hauteurProche++; else c.hauteurLoin++;
        }
      }
      detail.push(e);
      paires.push([i, j]);
    } else if (t === 'trop') {
      const coupure = (det[i] === det[i - 1] && appariesDet.has(i - 1)) || (det[i] === det[i + 1] && appariesDet.has(i + 1));
      if (coupure) c.coupure++; else c.enTrop++;
      detail.push({ type: coupure ? 'coupure' : 'en trop', det: det[i] });
    } else {
      const fusion = (ref[j] === ref[j - 1] && appariesRef.has(j - 1)) || (ref[j] === ref[j + 1] && appariesRef.has(j + 1));
      if (fusion) c.fusion++; else c.manquante++;
      detail.push({ type: fusion ? 'fusion' : 'manquante', ref: ref[j] });
    }
  }

  let rythme = null, duree = null;
  const pairesTemps = paires.filter(([i, j]) => notesDetectees[i].start != null && reference[j].debut != null);
  if (pairesTemps.length >= 4) {
    const pts = pairesTemps.map(([i, j]) => [reference[j].debut, notesDetectees[i].start]);
    const f = droite(pts);
    const place = pts.filter(([x, y]) => Math.abs(y - (f.a * x + f.b)) <= 1.5).length;
    rythme = { aLeurPlace: place, total: pts.length, pourcent: Math.round((100 * place) / pts.length), doublesCrochesParTemps: Math.round(f.a * 100) / 100 };
    const durees = pairesTemps.filter(([i, j]) => reference[j].temps > 0 && notesDetectees[i].len > 0).map(([i, j]) => notesDetectees[i].len / (reference[j].temps * f.a));
    if (durees.length) {
      const justes = durees.filter(x => x >= 0.67 && x <= 1.5).length;
      duree = { justes, total: durees.length, pourcent: Math.round((100 * justes) / durees.length) };
    }
  }

  const total = reference.length;
  return {
    transposition: meilleur.s,
    alignementTemporel: !!meilleur.carteOk,
    transpositionSuivante: second ? { transposition: second.s, notesJustes: justesDe(second, det, refBase.map(x => x + second.s)) } : null,
    notesReference: total,
    notesDetectees: det.length,
    ...c,
    segmentation: c.fusion + c.coupure,
    score: Math.round((1000 * c.juste) / total) / 10,
    precision: det.length ? Math.round((1000 * c.juste) / det.length) / 10 : 0,
    fMesure: Math.round((1000 * 2 * c.juste) / (total + det.length)) / 10,
    rythme,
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
