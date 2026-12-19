// MEKUVO test bench: the CURRENT engine measured on the Vocadito dataset (40 solo singing excerpts, notes annotated
// by two independent musicians, CC BY 4.0). Nothing is changed in the engine: it is loaded from index.html as is.
//
// The dataset stays on this computer, in tests/externes/ (ignored by git, excluded from the website).
//   1. node tests/vocadito.mjs --verifier ~/Downloads/vocadito.zip     checks the archive against Zenodo's MD5
//   2. unzip it into tests/externes/vocadito/   (see tests/externes/LISEZ-MOI.md)
//   3. node tests/vocadito.mjs                                           measures the 3 cut modes, writes the report
// Options: --dossier <path> (where the dataset was unzipped), --niveaux 0,1,2, --max <n> (first n excerpts only).
// Output: tests/rapport/vocadito.md and vocadito.json (numbers only, no audio).

import { readFileSync, existsSync, readdirSync, statSync, mkdirSync, writeFileSync, createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chargerMoteur } from './lib/moteur.mjs';
import { lireWav } from './lib/wav.mjs';
import { evaluerNotes, evaluerF0, hzVersMidi, TOLERANCES } from './lib/notes-secondes.mjs';
import { nomDe } from './lib/notes.mjs';

const ICI = dirname(fileURLToPath(import.meta.url)), RACINE = join(ICI, '..');
export const VOCADITO = {
  lien: 'https://zenodo.org/records/5578807', telechargement: 'https://zenodo.org/records/5578807/files/vocadito.zip?download=1',
  version: 'v3 (11 octobre 2021)', fichier: 'vocadito.zip', md5: 'dea40fd18f14d899643c4ba221b33a46',
  attribution: 'R. M. Bittner, K. Pasalo, J. J. Bosch, G. Meseguer-Brocal, D. Rubinstein, « vocadito: A dataset of solo vocals with f0, note, and lyric annotations », 2021, licence CC BY 4.0',
};
const NIVEAUX = { 0: 'Notes tenues', 1: 'Équilibré', 2: 'Détaillé' };

const a = process.argv.slice(2), val = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };

// ---------- 1. archive check ----------
if (a.includes('--verifier')) {
  const z = val('--verifier');
  if (!z || !existsSync(z)) { console.error(`Archive introuvable : ${z}`); process.exit(1); }
  const h = createHash('md5');
  await new Promise((ok, ko) => createReadStream(z).on('data', d => h.update(d)).on('end', ok).on('error', ko));
  const md5 = h.digest('hex'), taille = (statSync(z).size / 1e6).toFixed(1);
  console.log(`Fichier : ${z} (${taille} Mo)\nMD5 calculé : ${md5}\nMD5 attendu : ${VOCADITO.md5} (Zenodo, ${VOCADITO.version})`);
  if (md5 === VOCADITO.md5) { console.log('\nOK : archive intacte. Étape suivante : la décompresser dans tests/externes/vocadito/'); process.exit(0); }
  console.log("\nÉCHEC : l'archive est différente de celle publiée. La retélécharger depuis Zenodo."); process.exit(1);
}

// ---------- 2. find and read the dataset ----------
function trouverRacine(depart, profondeur = 4) {
  if (!existsSync(depart)) return null;
  if (existsSync(join(depart, 'Audio')) && existsSync(join(depart, 'Annotations'))) return depart;
  if (profondeur === 0) return null;
  for (const n of readdirSync(depart)) {
    const p = join(depart, n);
    if (!n.startsWith('.') && n !== '__MACOSX' && statSync(p).isDirectory()) { const r = trouverRacine(p, profondeur - 1); if (r) return r; }
  }
  return null;
}
const lignesCsv = chemin => readFileSync(chemin, 'utf8').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => l.split(/[,;\t]/).map(s => s.trim()));
const nombres = l => l.length >= 2 && l.every(s => s !== '' && !isNaN(+s));
// notes: onset (s), pitch (Hz), duration (s)
function lireNotes(chemin) {
  return lignesCsv(chemin).filter(nombres).map(([t, hz, d]) => ({ debut: +t, fin: +t + +d, midi: hzVersMidi(+hz), hz: +hz }))
    .filter(n => n.hz > 0 && n.fin > n.debut).sort((x, y) => x.debut - y.debut);
}
function lireF0(chemin) {
  const l = lignesCsv(chemin).filter(nombres);
  return { temps: l.map(r => +r[0]), hz: l.map(r => Math.max(0, +r[1])) };
}
function lireMetadonnees(racine) {
  const p = join(racine, 'vocadito_metadata.csv');
  if (!existsSync(p)) return {};
  const [tete, ...lignes] = lignesCsv(p), idx = k => tete.findIndex(h => h.toLowerCase().includes(k));
  const iId = idx('track'), iChant = idx('singer'), iHaut = idx('pitch'), iLang = idx('lang');
  const m = {};
  for (const l of lignes) m[String(l[iId]).replace(/\D/g, '')] = { chanteur: l[iChant], hauteurMoyenne: +l[iHaut], langue: l[iLang] };
  return m;
}

const racine = trouverRacine(val('--dossier') || join(ICI, 'externes'));
if (!racine) {
  console.error("Vocadito introuvable. Décompresser vocadito.zip dans tests/externes/vocadito/ (dossiers Audio et Annotations),\nou indiquer l'emplacement avec --dossier <chemin>. Voir tests/externes/LISEZ-MOI.md.");
  process.exit(1);
}
const niveaux = val('--niveaux') ? val('--niveaux').split(',').map(Number) : [0, 1, 2];
const meta = lireMetadonnees(racine);
const pistes = readdirSync(join(racine, 'Audio')).map(f => f.match(/^vocadito_(\d+)\.wav$/i)).filter(Boolean)
  .map(m => +m[1]).sort((x, y) => x - y).slice(0, val('--max') ? +val('--max') : undefined);
if (!pistes.length) { console.error(`Aucun fichier Audio/vocadito_N.wav dans ${racine}`); process.exit(1); }

const { DSP, empreinte, lignes } = chargerMoteur(join(RACINE, 'index.html'));
const registre = h => !h ? 'inconnu' : h < 57 ? 'grave' : h < 64 ? 'médium' : 'aigu';

// ---------- 3. measure ----------
const resultats = [];
for (const id of pistes) {
  const chemin = n => join(racine, 'Annotations', n);
  const fA1 = chemin(`Notes/vocadito_${id}_notesA1.csv`), fA2 = chemin(`Notes/vocadito_${id}_notesA2.csv`), fF0 = chemin(`F0/vocadito_${id}_f0.csv`);
  const r = { id, ...(meta[id] || {}), manque: [fA1, fA2, fF0].filter(f => !existsSync(f)).map(f => basename(f)) };
  const audio = lireWav(join(racine, 'Audio', `vocadito_${id}.wav`));
  r.duree = +(audio.echantillons.length / audio.sr).toFixed(1); r.sr = audio.sr;
  const A1 = existsSync(fA1) ? lireNotes(fA1) : null, A2 = existsSync(fA2) ? lireNotes(fA2) : null;
  r.notesA1 = A1?.length ?? null; r.notesA2 = A2?.length ?? null;
  if (A1 && A2) r.accord = evaluerNotes(A1, A2);
  r.registre = registre(r.hauteurMoyenne || (A1 && A1.length ? A1.reduce((s, n) => s + n.midi, 0) / A1.length : null));
  r.parNiveau = {};
  for (const niv of niveaux) {
    const t = performance.now();
    const x = DSP.analyse(audio.echantillons, audio.sr, niv, 0, null);
    const brutes = x.raw.map(n => ({ debut: n.t, fin: n.t + n.d, midi: n.midi }));
    const pas = 60 / x.bpm / 4, q = DSP.quantize(x.raw, x.bpm, x.t0);
    const calees = q.notes.map(n => ({ debut: x.t0 + n.start * pas, fin: x.t0 + (n.start + n.len) * pas, midi: n.midi }));
    const e = { ms: Math.round(performance.now() - t), bpm: x.bpm, notes: brutes.length, notesCalees: calees.length, coupeesParLaLongueur: x.raw.length - calees.length };
    for (const [nom, R] of [['A1', A1], ['A2', A2]]) if (R) { e[nom] = evaluerNotes(R, brutes); e[nom + 'cale'] = evaluerNotes(R, calees); }
    if (niv === niveaux[0] && existsSync(fF0) && x.track) { const f = lireF0(fF0); r.f0 = evaluerF0(f.temps, f.hz, x.track.f0, x.track.hopSec); }
    r.parNiveau[niv] = e;
  }
  resultats.push(r);
  process.stdout.write(`vocadito_${id} `);
}
console.log('\n');

// ---------- 4. aggregate ----------
const somme = (liste, k) => liste.reduce((s, x) => s + (x?.[k] ?? 0), 0);
const cumul = liste => {
  liste = liste.filter(Boolean);
  const nR = somme(liste, 'notesReference'), nD = somme(liste, 'notesDetectees'), j = somme(liste, 'juste');
  const off = liste.reduce((s, x) => s + x.cOnPOff.n, 0), on = liste.reduce((s, x) => s + x.cOn.n, 0);
  const F = n => { const p = nD ? n / nD : 0, rr = nR ? n / nR : 0; return { precision: p, rappel: rr, f: p + rr ? 2 * p * rr / (p + rr) : 0 }; };
  return { extraits: liste.length, notesReference: nR, notesDetectees: nD, juste: j, cOnP: F(j), cOnPOff: F(off), cOn: F(on),
    fMoyenParExtrait: liste.length ? liste.reduce((s, x) => s + x.cOnP.f, 0) / liste.length : 0,
    ...Object.fromEntries(['octave', 'fausseNote', 'fusion', 'manquante', 'coupure', 'enTrop'].map(k => [k, somme(liste, k)])) };
};
const global = { accord: cumul(resultats.map(r => r.accord)), parNiveau: {}, parRegistre: {} };
for (const niv of niveaux) {
  const g = {};
  for (const k of ['A1', 'A2', 'A1cale', 'A2cale']) g[k] = cumul(resultats.map(r => r.parNiveau[niv][k]));
  g.ms = somme(resultats.map(r => r.parNiveau[niv]), 'ms'); g.coupeesParLaLongueur = somme(resultats.map(r => r.parNiveau[niv]), 'coupeesParLaLongueur');
  global.parNiveau[niv] = g;
}
for (const reg of ['grave', 'médium', 'aigu', 'inconnu']) {
  const rs = resultats.filter(r => r.registre === reg);
  if (rs.length) global.parRegistre[reg] = { extraits: rs.length, accord: cumul(rs.map(r => r.accord)),
    ...Object.fromEntries(niveaux.map(n => [n, { A1: cumul(rs.map(r => r.parNiveau[n].A1)), A2: cumul(rs.map(r => r.parNiveau[n].A2)) }])) };
}
const f0s = resultats.map(r => r.f0).filter(Boolean), sv = f0s.reduce((s, x) => s + x.voises, 0), ss = f0s.reduce((s, x) => s + x.silences, 0);
global.f0 = f0s.length ? { extraits: f0s.length, imagesVoisees: sv,
  rpa: f0s.reduce((s, x) => s + x.rpa * x.voises, 0) / sv, rca: f0s.reduce((s, x) => s + x.rca * x.voises, 0) / sv,
  rappelVoise: f0s.reduce((s, x) => s + x.rappelVoise * x.voises, 0) / sv, fausseAlarme: ss ? f0s.reduce((s, x) => s + x.fausseAlarme * x.silences, 0) / ss : 0 } : null;

// ---------- 5. report ----------
const pc = v => `${(100 * v).toFixed(1).replace('.', ',')} %`;
const L = [];
L.push('# MEKUVO — Résultats du moteur actuel sur Vocadito (V0)', '',
  `- Date : ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
  `- Moteur : empreinte \`${empreinte}\` (${lignes} lignes, lu dans index.html sans modification)`,
  `- Données : ${resultats.length} extraits de Vocadito ${VOCADITO.version}, ${somme(resultats, 'notesA1')} notes (annotateur 1) et ${somme(resultats, 'notesA2')} notes (annotateur 2)`,
  `- Critères : début à moins de ${TOLERANCES.debut * 1000} ms, hauteur à moins de ${TOLERANCES.cents} cents ; « bonne fin » : fin à moins de ${TOLERANCES.ratioFin * 100} % de la durée (au moins ${TOLERANCES.finMin * 1000} ms)`,
  `- Source : ${VOCADITO.attribution}. ${VOCADITO.lien}`, '');
const manques = resultats.filter(r => r.manque.length);
if (manques.length) L.push(`> Fichiers d'annotation absents : ${manques.map(r => `${r.id} (${r.manque.join(', ')})`).join(' ; ')}`, '');

L.push('## 1. Résultat par mode (notes détectées par le moteur, avant calage sur la grille)', '',
  '| Mode | F-mesure (A1) | F-mesure (A2) | Notes justes / réf. (A1) | Précision (A1) | Rappel (A1) | Avec la bonne fin (F, A1) | Notes détectées | F moyen par extrait (A1) |',
  '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const n of niveaux) { const g = global.parNiveau[n];
  L.push(`| ${n} · ${NIVEAUX[n]} | **${pc(g.A1.cOnP.f)}** | **${pc(g.A2.cOnP.f)}** | ${g.A1.juste} / ${g.A1.notesReference} | ${pc(g.A1.cOnP.precision)} | ${pc(g.A1.cOnP.rappel)} | ${pc(g.A1.cOnPOff.f)} | ${g.A1.notesDetectees} | ${pc(g.A1.fMoyenParExtrait)} |`); }
L.push('', `**Plafond réaliste — accord entre les deux annotateurs** : F-mesure ${pc(global.accord.cOnP.f)} (${global.accord.juste} notes en commun ; ${pc(global.accord.cOnPOff.f)} avec la bonne fin ; début seul ${pc(global.accord.cOn.f)}).`, '');

L.push('## 2. Erreurs par mode', '', 'Chaque note de référence est classée une seule fois : juste, octave, fausse note (bon début, mauvaise hauteur), fusion (manquante car collée à sa voisine de même hauteur) ou manquante. Chaque note détectée en trop est classée coupure (morceau d\'une note coupée en plusieurs) ou en trop.', '',
  '| Mode | Annotateur | Justes | Octave | Fausses notes | Fusions | Manquantes | Coupures | En trop |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const n of niveaux) for (const k of ['A1', 'A2']) { const g = global.parNiveau[n][k];
  L.push(`| ${n} · ${NIVEAUX[n]} | ${k} | ${g.juste} | ${g.octave} | ${g.fausseNote} | ${g.fusion} | ${g.manquante} | ${g.coupure} | ${g.enTrop} |`); }
L.push('', `Même classement entre les deux annotateurs (A2 comparé à A1) : ${global.accord.juste} justes, ${global.accord.octave} octave, ${global.accord.fausseNote} fausses notes, ${global.accord.fusion} fusions, ${global.accord.manquante} manquantes, ${global.accord.coupure} coupures, ${global.accord.enTrop} en trop.`, '');

L.push('## 3. Après calage sur la grille rythmique (ce que l\'application joue en mode « Original »)', '',
  '| Mode | F-mesure (A1) | F-mesure (A2) | Notes justes (A1) | Notes retirées par la limite de longueur |', '| --- | --- | --- | --- | --- |');
for (const n of niveaux) { const g = global.parNiveau[n];
  L.push(`| ${n} · ${NIVEAUX[n]} | ${pc(g.A1cale.cOnP.f)} | ${pc(g.A2cale.cOnP.f)} | ${g.A1cale.juste} / ${g.A1cale.notesReference} | ${g.coupeesParLaLongueur} |`); }
L.push('', 'Le calage arrondit les hauteurs au demi-ton et place les débuts sur une grille de doubles croches : une baisse ici n\'est pas forcément une erreur musicale (un chanteur légèrement faux est « corrigé »), mais elle s\'éloigne de ce qui a été chanté.', '');

if (global.f0) L.push('## 4. Détecteur de hauteur (YIN), image par image, avant découpage en notes', '',
  '| Images chantées | Hauteur juste (±50 cents) | Juste à l\'octave près | Voix trouvée quand on chante | Hauteur trouvée dans les silences |', '| --- | --- | --- | --- | --- |',
  `| ${global.f0.imagesVoisees} | ${pc(global.f0.rpa)} | ${pc(global.f0.rca)} | ${pc(global.f0.rappelVoise)} | ${pc(global.f0.fausseAlarme)} |`, '',
  'Comparé à la courbe F0 annotée de Vocadito. L\'écart entre les deux premières colonnes mesure les erreurs d\'octave du détecteur lui-même. Ce chiffre ne dépend pas du mode de découpage.', '');

L.push('## 5. Par registre de voix (hauteur moyenne de l\'extrait)', '', '| Registre | Extraits | Accord A1/A2 | ' + niveaux.map(n => `${NIVEAUX[n]} (A1)`).join(' | ') + ' |', '| --- | --- | --- | ' + niveaux.map(() => '---').join(' | ') + ' |');
for (const [reg, g] of Object.entries(global.parRegistre))
  L.push(`| ${reg}${reg === 'grave' ? ' (< La3)' : reg === 'médium' ? ' (La3 à Mi4)' : reg === 'aigu' ? ' (≥ Mi4)' : ''} | ${g.extraits} | ${pc(g.accord.cOnP.f)} | ` + niveaux.map(n => pc(g[n].A1.cOnP.f)).join(' | ') + ' |');
L.push('');

L.push('## 6. Par extrait', '', '| Extrait | Langue | Hauteur moy. | Durée | Notes A1 / A2 | Accord A1/A2 | ' + niveaux.map(n => `F ${NIVEAUX[n]} (A1)`).join(' | ') + ' | Octaves (Équilibré) | Hauteur juste (YIN) |',
  '| --- | --- | --- | --- | --- | --- | ' + niveaux.map(() => '---').join(' | ') + ' | --- | --- |');
for (const r of resultats) {
  const mid = niveaux.includes(1) ? 1 : niveaux[0];
  L.push(`| vocadito_${r.id} | ${r.langue ?? '—'} | ${r.hauteurMoyenne ? nomDe(Math.round(r.hauteurMoyenne)) : '—'} | ${String(r.duree).replace(".", ",")} s | ${r.notesA1 ?? '—'} / ${r.notesA2 ?? '—'} | ${r.accord ? pc(r.accord.cOnP.f) : '—'} | ` +
    niveaux.map(n => r.parNiveau[n].A1 ? pc(r.parNiveau[n].A1.cOnP.f) : '—').join(' | ') + ` | ${r.parNiveau[mid].A1?.octave ?? '—'} | ${r.f0 ? pc(r.f0.rpa) : '—'} |`);
}
L.push('', '## 7. Lire ce rapport', '',
  '- **F-mesure** : moyenne harmonique de la précision (part des notes détectées qui sont justes) et du rappel (part des notes de référence retrouvées). 100 % = transcription identique à l\'annotateur.',
  '- **Plafond** : deux musiciens ne découpent pas les notes de la même façon. Leur accord mutuel est le meilleur score qu\'on peut raisonnablement viser.',
  '- **Chiffres en cumul** : toutes les notes des extraits additionnées. La colonne « F moyen par extrait » donne la moyenne des extraits, chacun comptant pareil.',
  '- **Limite** : Vocadito est chanté avec paroles, en 7 langues. Les consonnes coupent la voix, ce que le fredonnement « mmm » ne fait pas : ces chiffres ne prédisent pas exactement le score sur MEKUVO.', '');

mkdirSync(join(ICI, 'rapport'), { recursive: true });
writeFileSync(join(ICI, 'rapport', 'vocadito.md'), L.join('\n'));
const sansDetail = (k, v) => (k === 'categorie' || k === 'categorieDet') ? undefined : v;
writeFileSync(join(ICI, 'rapport', 'vocadito.json'), JSON.stringify({ date: new Date().toISOString(), moteur: empreinte, source: VOCADITO, niveaux, global, resultats }, sansDetail, 1));

console.log(`Accord entre annotateurs (plafond) : F = ${pc(global.accord.cOnP.f)}`);
for (const n of niveaux) { const g = global.parNiveau[n]; console.log(`${n} · ${NIVEAUX[n].padEnd(13)} F = ${pc(g.A1.cOnP.f)} (A1)  ${pc(g.A2.cOnP.f)} (A2)   octaves ${g.A1.octave}  fusions ${g.A1.fusion}  coupures ${g.A1.coupure}`); }
if (global.f0) console.log(`YIN image par image : hauteur juste ${pc(global.f0.rpa)}, à l'octave près ${pc(global.f0.rca)}`);
console.log('\nRapport : tests/rapport/vocadito.md (chiffres uniquement, aucun son)');
