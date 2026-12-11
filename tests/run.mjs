#!/usr/bin/env node
// MEKUVO test bench: runs the CURRENT engine of index.html on every recording sheet and measures how many
// notes it gets right, at the 3 note-cutting levels of the app. Real and fictional results are never mixed.
//
//   node tests/run.mjs                       everything, the 3 levels
//   node tests/run.mjs --reels               real recordings only
//   node tests/run.mjs --fictifs             fictional (synthetic) examples only
//   node tests/run.mjs --niveaux 1           one level (0 = Notes tenues, 1 = Équilibré, 2 = Détaillé)
//   node tests/run.mjs --detail              note-by-note detail of every error
//   node tests/run.mjs --version "v1.0-a"    also records this run in tests/historique.json (to compare engine versions)
//   node tests/run.mjs --ci                  checks the fictional scores against tests/seuils.json (exit 1 if they drop)
//   node tests/run.mjs --figer-seuils        writes the current fictional scores into tests/seuils.json
//
// Reports: tests/rapport/rapport.md, tests/rapport/rapport.json, tests/rapport/historique.md

import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { chargerMoteur, analyser } from './lib/moteur.mjs';
import { lireWav, ecrireWav } from './lib/wav.mjs';
import { nomDe, nomTonalite, NOMS } from './lib/notes.mjs';
import { comparer, comparerTempo, comparerTonalite } from './lib/comparer.mjs';
import { chargerCatalogue, chargerFiches } from './lib/fiches.mjs';
import { synthetiser } from './outils/voix-synthese.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = resolve(ICI, '..');
const NIVEAUX = { 0: 'Notes tenues', 1: 'Équilibré', 2: 'Détaillé' };

const args = process.argv.slice(2);
const val = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const opt = {
  reels: args.includes('--reels'), fictifs: args.includes('--fictifs'), detail: args.includes('--detail'),
  ci: args.includes('--ci'), figer: args.includes('--figer-seuils'), version: val('--version'),
  niveaux: val('--niveaux') ? val('--niveaux').split(',').map(Number) : [0, 1, 2],
};

const catalogue = chargerCatalogue(ICI);
const fiches = chargerFiches(ICI, catalogue).filter(f => (opt.reels ? !f.fictif : true) && (opt.fictifs ? f.fictif : true));
const { DSP, empreinte, lignes } = chargerMoteur(join(RACINE, 'index.html'));

// Chance level: the score of the reference's own notes in a random order (same notes, same count),
// with the same free transposition. A result near this level means the engine found nothing useful.
function hasard(f) {
  let s = 12345; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const scores = [];
  for (let k = 0; k < 40; k++) {
    const m = f.reference.map(n => n.midi);
    for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
    scores.push(comparer(m.map((x, i) => ({ midi: x, len: 4, start: 4 * i })), f.reference, { transpositionLibre: f.transposition_libre !== false }).score);
  }
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

// ---------- run ----------
const resultats = [];
for (const f of fiches) {
  if (!existsSync(f.cheminAudio)) {
    if (f.fictif) { mkdirSync(dirname(f.cheminAudio), { recursive: true }); const s = synthetiser(f); ecrireWav(f.cheminAudio, s.echantillons, s.sr); }
    else { resultats.push({ fiche: f, etat: 'manquant' }); continue; }
  }
  const audio = lireWav(f.cheminAudio);
  const parNiveau = {};
  for (const niv of opt.niveaux) {
    const a = analyser(DSP, audio.echantillons, audio.sr, niv);
    const c = comparer(a.notes, f.reference, { transpositionLibre: f.transposition_libre !== false });
    const mediane = a.notes.length ? a.notes.map(n => n.midi).sort((p, q) => p - q)[a.notes.length >> 1] : null;
    parNiveau[niv] = {
      ...c,
      registre: mediane != null ? nomDe(mediane) : '?',
      tonaliteChantee: f.tonaliteRef ? `${NOMS[(((f.tonaliteRef.tonic + c.transposition) % 12) + 12) % 12]} ${f.tonaliteRef.minor ? 'mineur' : 'majeur'}` : '?',
      tempo: comparerTempo(a.bpm, f.tempo_bpm),
      tonalite: { detectee: nomTonalite(a.tonalite), ...comparerTonalite(a.tonalite, f.tonaliteRef, c.transposition) },
      dureeAnalyseMs: a.ms,
    };
  }
  resultats.push({ fiche: f, etat: 'mesuré', duree: audio.duree, hasard: hasard(f), parNiveau });
}

// ---------- totals: real and fictional are NEVER mixed ----------
const CLES = ['notesReference', 'notesDetectees', 'juste', 'octave', 'hauteur', 'hauteurProche', 'hauteurLoin', 'demiTon', 'manquante', 'fusion', 'enTrop', 'coupure', 'segmentation'];
function totaux(liste) {
  const out = {};
  for (const niv of opt.niveaux) {
    const r = liste.filter(x => x.etat === 'mesuré').map(x => x.parNiveau[niv]);
    if (!r.length) { out[niv] = null; continue; }
    const t = Object.fromEntries(CLES.map(k => [k, r.reduce((a, x) => a + x[k], 0)]));
    const ry = r.filter(x => x.rythme), place = ry.reduce((a, x) => a + x.rythme.aLeurPlace, 0), tot = ry.reduce((a, x) => a + x.rythme.total, 0);
    out[niv] = { enregistrements: r.length, ...t, score: Math.round((1000 * t.juste) / t.notesReference) / 10,
      precision: t.notesDetectees ? Math.round((1000 * t.juste) / t.notesDetectees) / 10 : 0, rythme: tot ? Math.round((100 * place) / tot) : null };
  }
  return out;
}
const reels = resultats.filter(r => !r.fiche.fictif), fictifs = resultats.filter(r => r.fiche.fictif);
const global = { reels: totaux(reels), fictifs: totaux(fictifs) };
const ensemble = liste => {
  const m = liste.filter(r => r.etat === 'mesuré');
  return { ids: m.map(r => r.fiche.id), empreinte: createHash('sha256').update(JSON.stringify(m.map(r => [r.fiche.id, r.fiche.reference]))).digest('hex').slice(0, 10) };
};

// ---------- main report ----------
const L = [];
const enteteScore = '| Découpage | Notes justes | Justes / attendues | Précision | Fausses notes (proches / loin) | Octave | Manquantes | En trop | Segmentation | Attaques à leur place |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |';
const ligneScore = (niv, t) => t
  ? `| ${niv} · ${NIVEAUX[niv]} | **${t.score} %** | ${t.juste}/${t.notesReference} | ${t.precision} % | ${t.hauteur} (${t.hauteurProche} / ${t.hauteurLoin}) | ${t.octave} | ${t.manquante} | ${t.enTrop} | ${t.segmentation} (${t.fusion} fusions, ${t.coupure} coupures) | ${t.rythme ?? '—'} % |`
  : `| ${niv} · ${NIVEAUX[niv]} | — | | | | | | | | |`;
L.push('# Banc d\'essai MEKUVO : rapport', '');
L.push(`Généré le ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · moteur de index.html (empreinte \`${empreinte}\`, ${lignes} lignes) · correction des notes : Original (notes telles que détectées).`, '');

L.push('## 1. Enregistrements RÉELS', '');
const nbReels = reels.filter(r => r.etat === 'mesuré').length, nbManquants = reels.filter(r => r.etat === 'manquant').length;
if (opt.fictifs) L.push('Non sélectionnés (option --fictifs).', '');
else if (!nbReels) L.push(`**Aucun enregistrement réel mesuré** (${nbManquants} fiche(s) sans fichier audio). Ce rapport ne dit encore rien de la précision sur de vraies voix.`, '');
else {
  const aConfirmer = reels.filter(r => r.etat === 'mesuré' && r.fiche.reference_a_confirmer).length;
  L.push(`${nbReels} enregistrement(s) mesuré(s)${nbManquants ? `, ${nbManquants} sans fichier audio` : ''}${aConfirmer ? `, dont **${aConfirmer} avec une référence encore à confirmer**` : ''}.`, '', enteteScore);
  for (const niv of opt.niveaux) L.push(ligneScore(niv, global.reels[niv]));
  L.push('');
}

L.push('## 2. Exemples FICTIFS (voix de synthèse)', '', '> Données fictives. Elles vérifient le banc et détectent une régression du moteur. Elles ne mesurent pas une vraie voix et ne sont jamais additionnées aux résultats réels.', '');
if (fictifs.length) { L.push(enteteScore); for (const niv of opt.niveaux) L.push(ligneScore(niv, global.fictifs[niv])); L.push(''); }
else L.push('Non sélectionnés (option --reels).', '');

L.push('## 3. Détail par enregistrement', '');
for (const groupe of [reels, fictifs]) for (const r of groupe) {
  const f = r.fiche;
  L.push(`### ${f.fictif ? '[FICTIF] ' : '[RÉEL] '}${f.titre}`, '');
  const refTxt = f.reference ? `${f.reference.length} notes attendues` : '';
  const source = f.reference && f.fiche?.reference ? '' : '';
  L.push(`\`${f.chemin}\`${f.voix ? ` · voix ${f.voix}` : ''}${f.syllabe ? ` · ${f.syllabe}` : ''} · ${refTxt}${f.reference && f.fiche !== undefined ? '' : ''} · tempo attendu ${f.tempo_bpm ?? 'non renseigné'}${f.tempo_estime ? ` (estimé : ${f.tempo_estime})` : ''} · tonalité de référence ${f.tonaliteRefTexte ? `${f.tonaliteRefTexte.tonique} ${f.tonaliteRefTexte.mode}` : '?'}${f.reference_a_confirmer ? ' · **référence à confirmer**' : ''}${source}`, '');
  if (f.fictif) L.push(`> ${f.avertissement}`, '');
  if (f.verification) L.push(`Vérification de la référence : ${f.verification}`, '');
  if (r.etat === 'manquant') { L.push(`**Fichier audio manquant** : \`tests/${f.audio}\`.`, ''); continue; }
  L.push(`Score du hasard pour cette mélodie (mêmes notes, ordre aléatoire) : environ **${r.hasard} %**.`, '');
  L.push('| Découpage | Notes justes | Détectées | Précision | Fausses notes (proches / loin) | Octave | Manquantes | En trop | Segmentation | Attaques à leur place | Durées justes | Tempo du moteur | Tonalité détectée | Transposition |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const niv of opt.niveaux) {
    const x = r.parNiveau[niv];
    // sung tempo, measured from where the matched notes fall: engine bpm x 4 / (sixteenths per written beat)
    const chante = x.rythme ? Math.round((x.tempo.detecte * 4) / x.rythme.doublesCrochesParTemps) : null;
    const tempo = `${x.tempo.detecte}${x.tempo.attendu ? ` (${x.tempo.etat})` : ''}${chante ? ` ; tempo chanté ≈ ${chante}` : ''}`;
    const tr = `${x.transposition > 0 ? '+' : ''}${x.transposition} (chanté en ${x.tonaliteChantee}, autour de ${x.registre}) ; suivante ${x.transpositionSuivante ? `${x.transpositionSuivante.transposition > 0 ? '+' : ''}${x.transpositionSuivante.transposition} : ${x.transpositionSuivante.notesJustes} justes` : '—'}`;
    L.push(`| ${niv} · ${NIVEAUX[niv]} | **${x.score} %** (${x.juste}/${x.notesReference}) | ${x.notesDetectees} | ${x.precision} % | ${x.hauteur} (${x.hauteurProche} / ${x.hauteurLoin}) | ${x.octave} | ${x.manquante} | ${x.enTrop} | ${x.segmentation} (${x.fusion} f., ${x.coupure} c.) | ${x.rythme ? `${x.rythme.pourcent} %` : '—'} | ${x.duree ? `${x.duree.pourcent} %` : '—'} | ${tempo} | ${x.tonalite.detectee} (${x.tonalite.etat}) | ${tr} |`);
  }
  L.push('');
  if (opt.detail) for (const niv of opt.niveaux) {
    const err = r.parNiveau[niv].detail.filter(d => d.type !== 'juste').map(d =>
      d.type === 'hauteur' ? `fausse note (${d.origine || '?'}) : ${nomDe(d.det)} au lieu de ${nomDe(d.ref)}${d.ecartMesure != null ? `, voix mesurée à ${d.ecartMesure > 0 ? '+' : ''}${String(d.ecartMesure).replace('.', ',')} demi-ton de la cible` : ''}`
      : d.type === 'octave' ? `octave : ${nomDe(d.det)} au lieu de ${nomDe(d.ref)}` : d.det != null ? `${d.type} : ${nomDe(d.det)}` : `${d.type} : ${nomDe(d.ref)}`);
    L.push(`Erreurs, découpage ${niv} : ${err.join(' · ') || 'aucune'}`, '');
  }
}
L.push('## 4. Lire ce rapport', '',
  '- **Notes justes** : notes attendues retrouvées à la bonne hauteur, dans l\'ordre. **Précision** : part des notes détectées qui sont justes (pénalise les notes en trop).',
  '- **Transposition** : un seul décalage pour tout l\'enregistrement, choisi parce que le chanteur ne chante pas dans la tonalité écrite. Il ne peut pas cacher une erreur sur une note : une note fausse ou à la mauvaise octave reste comptée. La « suivante » est le 2e meilleur décalage et son nombre de notes justes : s\'il est proche du premier, le choix est fragile.',
  '- **Fausses notes (proches / loin)** : *voix* = la hauteur mesurée sur la voix était déjà à un demi-ton ou plus de la cible (le chanteur a chanté faux, ou le détecteur a mal mesuré ; le banc ne sait pas trancher). *Moteur* = la voix était à moins d\'un demi-ton de la cible, mais la note finale est fausse (arrondi ou réglage de justesse du moteur).',
  '- **Segmentation** : *fusions* (deux notes répétées lues comme une seule) et *coupures* (une note tenue coupée en deux).',
  '- **Attaques à leur place** : début de note à moins d\'une double croche et demie de sa place théorique, une fois le tempo ramené à l\'échelle. **Durées justes** : longueur à moins de ×1,5 de la longueur écrite.',
  '- **Tempo chanté** : tempo réel du chanteur, déduit de la place des notes retrouvées (tempo du moteur × 4 ÷ doubles croches par temps écrit). S\'il vaut environ le double ou la moitié du tempo du moteur, le moteur s\'est calé sur un multiple.',
  '- **Score du hasard** : ce qu\'obtiennent les mêmes notes dans un ordre aléatoire. Un résultat proche de ce niveau ne vaut rien.', '');

// ---------- history (compare engine versions) ----------
const cheminHisto = join(ICI, 'historique.json');
let histo = existsSync(cheminHisto) ? JSON.parse(readFileSync(cheminHisto, 'utf8')) : { note: 'Résumé de chaque version mesurée du moteur. Aucune donnée vocale : seulement des scores.', versions: [] };
if (opt.version) {
  let commit = null; try { commit = execSync('git rev-parse --short HEAD', { cwd: RACINE, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch {}
  const resume = t => Object.fromEntries(opt.niveaux.map(n => [n, t[n] ? { score: t[n].score, precision: t[n].precision, juste: t[n].juste, notes: t[n].notesReference, hauteur: t[n].hauteur, octave: t[n].octave, segmentation: t[n].segmentation, rythme: t[n].rythme } : null]));
  histo.versions.push({ date: new Date().toISOString().slice(0, 10), libelle: opt.version, moteur: empreinte, commit,
    reels: { ...ensemble(reels), parNiveau: resume(global.reels) }, fictifs: { ...ensemble(fictifs), parNiveau: resume(global.fictifs) } });
  writeFileSync(cheminHisto, JSON.stringify(histo, null, 2) + '\n');
}
const H = ['# Historique des versions du moteur', '',
  'Chaque ligne est une mesure enregistrée avec `node tests/run.mjs --version "libellé"`. On ne compare deux lignes que si elles portent sur **le même ensemble d\'enregistrements** (même empreinte d\'ensemble) ; sinon l\'écart mélange l\'effet du moteur et celui des enregistrements.', ''];
if (!histo.versions.length) H.push('Aucune version enregistrée.');
else for (const [titre, cle] of [['Enregistrements RÉELS', 'reels'], ['Exemples FICTIFS', 'fictifs']]) {
  H.push(`## ${titre}`, '', '| Date | Version | Moteur | Ensemble (nb) | ' + opt.niveaux.map(n => `${NIVEAUX[n]}`).join(' | ') + ' | Écart (Équilibré) |', '| --- | --- | --- | --- | ' + opt.niveaux.map(() => '---').join(' | ') + ' | --- |');
  let prec = null;
  for (const v of histo.versions) {
    const e = v[cle]; if (!e) continue;
    const eq = e.parNiveau?.[1]?.score;
    const ecart = prec && prec.empreinte === e.empreinte && eq != null && prec.eq != null ? `${eq - prec.eq >= 0 ? '+' : ''}${Math.round((eq - prec.eq) * 10) / 10} pt` : prec ? 'ensemble différent' : '—';
    H.push(`| ${v.date} | ${v.libelle} | \`${v.moteur}\` | \`${e.empreinte}\` (${e.ids.length}) | ` + opt.niveaux.map(n => e.parNiveau?.[n] ? `${e.parNiveau[n].score} %` : '—').join(' | ') + ` | ${ecart} |`);
    prec = { empreinte: e.empreinte, eq };
  }
  H.push('');
}

const dossierRapport = join(ICI, 'rapport');
mkdirSync(dossierRapport, { recursive: true });
writeFileSync(join(dossierRapport, 'rapport.md'), L.join('\n'));
writeFileSync(join(dossierRapport, 'historique.md'), H.join('\n'));
writeFileSync(join(dossierRapport, 'rapport.json'), JSON.stringify({ date: new Date().toISOString(), moteur: { empreinte, lignes }, niveaux: opt.niveaux, global,
  ensembles: { reels: ensemble(reels), fictifs: ensemble(fictifs) },
  enregistrements: resultats.map(r => ({ id: r.fiche.id, fictif: r.fiche.fictif, etat: r.etat, referenceAConfirmer: !!r.fiche.reference_a_confirmer, hasard: r.hasard,
    parNiveau: r.parNiveau && Object.fromEntries(Object.entries(r.parNiveau).map(([k, v]) => [k, { ...v, detail: undefined }])) })) }, null, 2));

// ---------- console ----------
const pad = (s, n) => String(s).padEnd(n);
console.log(`\nBanc d'essai MEKUVO · moteur ${empreinte}\n`);
console.log(pad('Enregistrement', 48) + opt.niveaux.map(n => pad(`${n}·${NIVEAUX[n]}`, 15)).join('') + 'hasard');
for (const r of [...reels, ...fictifs]) {
  const nom = (r.fiche.fictif ? '[FICTIF] ' : '[RÉEL]   ') + r.fiche.id + (r.fiche.reference_a_confirmer ? ' *' : '');
  console.log(pad(nom.slice(0, 47), 48) + (r.etat === 'manquant' ? 'audio manquant' : opt.niveaux.map(n => pad(`${r.parNiveau[n].score} %`, 15)).join('') + `${r.hasard} %`));
}
for (const [nom, t] of [['GLOBAL RÉEL', global.reels], ['GLOBAL FICTIF (jamais additionné au réel)', global.fictifs]])
  console.log(pad(nom, 48) + opt.niveaux.map(n => pad(t[n] ? `${t[n].score} %` : '—', 15)).join(''));
if (resultats.some(r => r.fiche.reference_a_confirmer)) console.log('\n* référence à confirmer par le chanteur');
console.log('\nRapports : tests/rapport/rapport.md · tests/rapport/historique.md');
if (opt.version) console.log(`Version « ${opt.version} » ajoutée à tests/historique.json`);

// ---------- regression guard on the fictional examples ----------
const cheminSeuils = join(ICI, 'seuils.json');
if (opt.figer) {
  writeFileSync(cheminSeuils, JSON.stringify({ note: 'Scores des exemples FICTIFS servant de garde-fou contre les régressions (pas une mesure de qualité réelle).', moteur: empreinte, ensemble: ensemble(fictifs).empreinte, tolerancePoints: 2,
    fictifs: Object.fromEntries(opt.niveaux.map(n => [n, global.fictifs[n]?.score ?? null])) }, null, 2) + '\n');
  console.log('Seuils figés dans tests/seuils.json');
}
if (opt.ci) {
  const s = JSON.parse(readFileSync(cheminSeuils, 'utf8'));
  let ok = true;
  if (s.ensemble && s.ensemble !== ensemble(fictifs).empreinte) console.log('Les exemples fictifs ont changé depuis les seuils : relancer avec --fictifs --figer-seuils après vérification.');
  for (const n of opt.niveaux) {
    const ref = s.fictifs[n], cur = global.fictifs[n]?.score;
    if (ref == null || cur == null) continue;
    if (cur < ref - s.tolerancePoints) { ok = false; console.log(`RÉGRESSION niveau ${n} : ${cur} % au lieu de ${ref} % (tolérance ${s.tolerancePoints} points)`); }
  }
  if (s.moteur !== empreinte) console.log(`Le moteur a changé depuis les seuils (${s.moteur} → ${empreinte}). Si les scores ont monté, relancer avec --fictifs --figer-seuils.`);
  console.log(ok ? 'Contrôle CI : aucune régression.' : 'Contrôle CI : ÉCHEC.');
  if (!ok) process.exit(1);
}
