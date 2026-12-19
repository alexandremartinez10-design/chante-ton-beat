// Note-by-note comparison in SECONDS, for external datasets whose reference notes are timed in seconds with an
// absolute pitch (Vocadito). The criteria are the usual ones in research (MIREX, mir_eval, Molina et al. 2014):
//   - a note is "juste" when its start is within 50 ms of the reference start and its pitch within 50 cents;
//   - "juste avec la bonne fin" when, in addition, its end is within 20 % of the reference duration (at least 50 ms);
//   - notes are paired one to one with a maximum matching (no note counted twice).
// The remaining notes are then sorted into the same categories as the main bench:
//   octave (right start, pitch off by 1 or 2 octaves), fausse note (right start, wrong pitch),
//   fusion (a reference note missing because one detected note covers it and its neighbour at the same pitch),
//   manquante (other missing reference notes), coupure (an extra detected note that is a piece of a reference note
//   cut in several), en trop (other extra detected notes).
// Notes: { debut, fin } in seconds, midi with decimals (69 = A4 = 440 Hz).

export const TOLERANCES = { debut: 0.05, cents: 50, ratioFin: 0.2, finMin: 0.05 };

export const hzVersMidi = hz => 69 + 12 * Math.log2(hz / 440);

// maximum bipartite matching (Kuhn's augmenting paths); ok(i, j) says whether reference i may pair with detected j
export function apparier(nRef, nDet, ok) {
  const adj = Array.from({ length: nRef }, (_, i) => { const l = []; for (let j = 0; j < nDet; j++) if (ok(i, j)) l.push(j); return l; });
  const detDe = new Array(nDet).fill(-1);
  const essayer = (i, vu) => {
    for (const j of adj[i]) {
      if (vu[j]) continue; vu[j] = true;
      if (detDe[j] < 0 || essayer(detDe[j], vu)) { detDe[j] = i; return true; }
    }
    return false;
  };
  for (let i = 0; i < nRef; i++) essayer(i, new Array(nDet).fill(false));
  const paires = [];
  detDe.forEach((i, j) => { if (i >= 0) paires.push([i, j]); });
  return paires;
}

const recouvrement = (a, b) => Math.max(0, Math.min(a.fin, b.fin) - Math.max(a.debut, b.debut));
const prf = (n, nRef, nDet) => {
  const p = nDet ? n / nDet : 0, r = nRef ? n / nRef : 0;
  return { n, precision: p, rappel: r, f: p + r ? 2 * p * r / (p + r) : 0 };
};

export function evaluerNotes(reference, detectees, tol = TOLERANCES) {
  const R = reference, D = detectees;
  const debutOk = (i, j) => Math.abs(R[i].debut - D[j].debut) <= tol.debut;
  const hauteurOk = (i, j, decalage = 0) => Math.abs(D[j].midi - R[i].midi - decalage) * 100 <= tol.cents;
  const finOk = (i, j) => Math.abs(R[i].fin - D[j].fin) <= Math.max(tol.finMin, tol.ratioFin * (R[i].fin - R[i].debut));

  // standard scores, each with its own maximum matching
  const cOnPOff = apparier(R.length, D.length, (i, j) => debutOk(i, j) && hauteurOk(i, j) && finOk(i, j)).length;
  const cOn = apparier(R.length, D.length, debutOk).length;

  // partition of every note into one category, in this order
  const refLibre = new Array(R.length).fill(true), detLibre = new Array(D.length).fill(true);
  const categorie = new Array(R.length).fill(null), categorieDet = new Array(D.length).fill(null);
  const etape = (nom, ok) => {
    const ri = R.map((_, i) => i).filter(i => refLibre[i]), dj = D.map((_, j) => j).filter(j => detLibre[j]);
    const paires = apparier(ri.length, dj.length, (a, b) => ok(ri[a], dj[b]));
    for (const [a, b] of paires) { refLibre[ri[a]] = false; detLibre[dj[b]] = false; categorie[ri[a]] = nom; categorieDet[dj[b]] = nom; }
    return paires.length;
  };
  const juste = etape('juste', (i, j) => debutOk(i, j) && hauteurOk(i, j));
  const octave = etape('octave', (i, j) => debutOk(i, j) && [-24, -12, 12, 24].some(k => hauteurOk(i, j, k)));
  const fausse = etape('fausse note', debutOk);
  const memeHauteur = (i, j) => Math.abs(D[j].midi - R[i].midi) <= 0.5;
  let fusion = 0, manquante = 0, coupure = 0, enTrop = 0;
  R.forEach((r, i) => {
    if (!refLibre[i]) return;
    // merged: a detected note at this pitch covers at least half of this note and half of another reference note
    const fusionne = D.some((d, j) => memeHauteur(i, j) && recouvrement(r, d) >= 0.5 * (r.fin - r.debut)
      && R.some((r2, k) => k !== i && memeHauteur(k, j) && recouvrement(r2, d) >= 0.5 * (r2.fin - r2.debut)));
    categorie[i] = fusionne ? 'fusion' : 'manquante'; fusionne ? fusion++ : manquante++;
  });
  D.forEach((d, j) => {
    if (!detLibre[j]) return;
    // split: this extra note lies mostly inside a reference note at the same pitch that another detected note also covers
    const morceau = R.some((r, i) => memeHauteur(i, j) && recouvrement(r, d) >= 0.5 * (d.fin - d.debut)
      && D.some((d2, k) => k !== j && memeHauteur(i, k) && recouvrement(r, d2) > 0));
    categorieDet[j] = morceau ? 'coupure' : 'en trop'; morceau ? coupure++ : enTrop++;
  });

  return {
    notesReference: R.length, notesDetectees: D.length,
    juste, octave, fausseNote: fausse, fusion, manquante, coupure, enTrop,
    cOnP: prf(juste, R.length, D.length), cOnPOff: prf(cOnPOff, R.length, D.length), cOn: prf(cOn, R.length, D.length),
    categorie, categorieDet,
  };
}

// Frame-level pitch of the raw pitch tracker against an annotated f0 curve (times in s, Hz, 0 = silence).
// rpa: share of voiced reference frames where the tracker is voiced and within 50 cents;
// rca: same, ignoring octave errors; rappelVoise: share of voiced reference frames where the tracker found a pitch;
// fausseAlarme: share of silent reference frames where the tracker found a pitch.
export function evaluerF0(refTemps, refHz, f0, pasSec) {
  let voises = 0, silences = 0, ok = 0, okChroma = 0, trouve = 0, alarme = 0;
  for (let k = 0; k < refTemps.length; k++) {
    const i = Math.round(refTemps[k] / pasSec), e = i >= 0 && i < f0.length ? f0[i] : 0;
    if (refHz[k] > 0) {
      voises++;
      if (e > 0) {
        trouve++;
        const c = 1200 * Math.log2(e / refHz[k]);
        if (Math.abs(c) <= 50) ok++;
        if (Math.abs(c - 1200 * Math.round(c / 1200)) <= 50) okChroma++;
      }
    } else { silences++; if (e > 0) alarme++; }
  }
  return { voises, silences, rpa: voises ? ok / voises : 0, rca: voises ? okChroma / voises : 0,
    rappelVoise: voises ? trouve / voises : 0, fausseAlarme: silences ? alarme / silences : 0 };
}
