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
// the right moment. Model: inside a phrase the singer keeps a steady tempo (detected start = a x written start + b);
// between two phrases they may breathe as long as they like (b changes from one phrase to the next).
// a = sixteenths per beat, fitted robustly on all pairs; b = median offset of the phrase's pairs.
const FENETRE = 1.5;   // sixteenths: max distance between a detected start and its expected place
const mediane = v => { const t = [...v].sort((p, q) => p - q); return t.length ? t[t.length >> 1] : null; };
function modeleTemps(paires, notesDetectees, reference) {
  if (paires.length < 3) return null;
  const phr = j => reference[j].phrase || 0;
  const nbPhrases = Math.max(...reference.map(n => n.phrase || 0)) + 1;
  const debutPhrase = new Array(nbPhrases).fill(Infinity);
  for (const n of reference) debutPhrase[n.phrase || 0] = Math.min(debutPhrase[n.phrase || 0], n.debut);
  const construire = a => {
    const b = new Array(nbPhrases).fill(null);
    for (let p = 0; p < nbPhrases; p++) b[p] = mediane(paires.filter(([, j]) => phr(j) === p).map(([i, j]) => notesDetectees[i].start - a * reference[j].debut));
    for (let p = 1; p < nbPhrases; p++) if (b[p] == null) b[p] = b[p - 1];
    for (let p = nbPhrases - 2; p >= 0; p--) if (b[p] == null) b[p] = b[p + 1];
    return (i, j) => Math.abs(notesDetectees[i].start - (a * reference[j].debut + b[phr(j)])) <= FENETRE + 0.03 * a * (reference[j].debut - debutPhrase[phr(j)]);
  };
  // candidate tempos: every slope between consecutive pairs of the same phrase (breaths excluded), plus a global fit;
  // keep the one that puts the most pairs at their moment
  const candidats = [droite(paires.map(([i, j]) => [reference[j].debut, notesDetectees[i].start])).a];
  for (let k = 1; k < paires.length; k++) {
    const [i0, j0] = paires[k - 1], [i1, j1] = paires[k], dx = reference[j1].debut - reference[j0].debut;
    if (phr(j0) === phr(j1) && dx > 0) candidats.push((notesDetectees[i1].start - notesDetectees[i0].start) / dx);
  }
  let meilleur = null;
  for (const a of candidats) {
    if (!(a > 0.5 && a < 32)) continue;
    const permis = construire(a), n = paires.filter(([i, j]) => permis(i, j)).length;
    if (!meilleur || n > meilleur.n) meilleur = { n, permis };
  }
  return meilleur ? meilleur.permis : null;
}

export function comparer(notesDetectees, reference, options = {}) {
  const det = notesDetectees.map(n => n.midi);
  const refBase = reference.map(n => n.midi);
  const avecTemps = options.temps !== false && notesDetectees.every(n => n.start != null) && reference.every(n => n.debut != null);
  const decalages = options.transpositionLibre ? Array.from({ length: 49 }, (_, k) => k - 24) : [0];

  // pass 1 for one shift: pitch-only alignment, used to fit the time model of each phrase;
  // pass 2: realign, allowing a pair only if the detected note starts where the time model expects it.
  const essayer = s => {
    const ref = refBase.map(x => x + s);
    const p1 = aligner(det, ref);
    if (!avecTemps) return { s, ...p1, carteOk: false };
    const paires = p1.pas.filter(([t, i, j]) => t === 'diag' && (det[i] - ref[j]) % 12 === 0).map(([, i, j]) => [i, j]);
    const permis = modeleTemps(paires, notesDetectees, reference);
    if (!permis) return { s, ...p1, carteOk: false };
    return { s, ...aligner(det, ref, permis), carteOk: true };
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
