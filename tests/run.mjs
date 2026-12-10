#!/usr/bin/env node
// MEKUVO test bench: runs the CURRENT engine of index.html on every melody of tests/melodies/
// and measures how many notes it gets right, at the 3 note-cutting levels of the app.
//
//   node tests/run.mjs                  everything, the 3 levels
//   node tests/run.mjs --reels          real recordings only
//   node tests/run.mjs --fictifs        fictional (synthetic) examples only
//   node tests/run.mjs --niveaux 1      one level (0 = Notes tenues, 1 = Équilibré, 2 = Détaillé)
//   node tests/run.mjs --detail         note-by-note detail of every error
//   node tests/run.mjs --ci             also checks the fictional scores against tests/seuils.json (exit code 1 if they drop)
//   node tests/run.mjs --figer-seuils   writes the current fictional scores into tests/seuils.json
//
// Report: tests/rapport/rapport.md (readable) and tests/rapport/rapport.json (for tools).

import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chargerMoteur, analyser } from './lib/moteur.mjs';
import { lireWav, ecrireWav } from './lib/wav.mjs';
import { versMidi, nomDe, tonaliteVersIndex, nomTonalite } from './lib/notes.mjs';
import { comparer, comparerTempo, comparerTonalite } from './lib/comparer.mjs';
import { synthetiser } from './outils/voix-synthese.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = resolve(ICI, '..');
const NIVEAUX = { 0: 'Notes tenues', 1: 'Équilibré', 2: 'Détaillé' };

const args = process.argv.slice(2);
const opt = {
  reels: args.includes('--reels'), fictifs: args.includes('--fictifs'), detail: args.includes('--detail'),
  ci: args.includes('--ci'), figer: args.includes('--figer-seuils'),
  niveaux: args.includes('--niveaux') ? args[args.indexOf('--niveaux') + 1].split(',').map(Number) : [0, 1, 2],
};

// ---------- melodies ----------
function chargerFiche(fichier) {
  const f = JSON.parse(readFileSync(fichier, 'utf8'));
  const manque = ['id', 'titre', 'audio', 'notes'].filter(k => f[k] == null);
  if (manque.length) throw new Error(`${fichier} : champs manquants ${manque.join(', ')}`);
  if (typeof f.fictif !== 'boolean') throw new Error(`${fichier} : "fictif" doit valoir true ou false`);
  if (f.fictif && !f.avertissement) throw new Error(`${fichier} : une fiche fictive doit avoir un "avertissement"`);
  f.reference = f.notes.filter(([nom]) => nom !== '-').map(([nom, temps]) => ({ midi: versMidi(nom), temps: Number(temps) }));
  if (!f.reference.length) throw new Error(`${fichier} : aucune note de référence`);
  f.cheminAudio = resolve(ICI, f.audio);
  return f;
}
const fiches = readdirSync(join(ICI, 'melodies')).filter(n => n.endsWith('.json')).sort()
  .map(n => chargerFiche(join(ICI, 'melodies', n)))
  .filter(f => (opt.reels ? !f.fictif : true) && (opt.fictifs ? f.fictif : true));

// ---------- engine ----------
const { DSP, empreinte, lignes } = chargerMoteur(join(RACINE, 'index.html'));

// ---------- run ----------
const resultats = [];
for (const f of fiches) {
  if (!existsSync(f.cheminAudio)) {
    if (f.fictif) {
      mkdirSync(dirname(f.cheminAudio), { recursive: true });
      const s = synthetiser(f);
      ecrireWav(f.cheminAudio, s.echantillons, s.sr);
    } else {
      resultats.push({ fiche: f, etat: 'manquant' });
      continue;
    }
  }
  const audio = lireWav(f.cheminAudio);
  const parNiveau = {};
  for (const niv of opt.niveaux) {
    const a = analyser(DSP, audio.echantillons, audio.sr, niv);
    const c = comparer(a.notes, f.reference, { transpositionLibre: f.transposition_libre !== false });
    parNiveau[niv] = {
      ...c,
      tempo: comparerTempo(a.bpm, f.tempo_bpm),
      tonalite: { detectee: nomTonalite(a.tonalite), ...comparerTonalite(a.tonalite, tonaliteVersIndex(f.tonalite), c.transposition) },
      dureeAnalyseMs: a.ms,
    };
  }
  resultats.push({ fiche: f, etat: 'mesuré', duree: audio.duree, parNiveau });
}

// ---------- totals: real and fictional are NEVER mixed ----------
function totaux(liste) {
  const out = {};
  for (const niv of opt.niveaux) {
    const r = liste.filter(x => x.etat === 'mesuré').map(x => x.parNiveau[niv]);
    if (!r.length) { out[niv] = null; continue; }
    const s = k => r.reduce((a, x) => a + x[k], 0);
    out[niv] = {
      enregistrements: r.length, notesReference: s('notesReference'), juste: s('juste'), octave: s('octave'), hauteur: s('hauteur'),
      demiTon: s('demiTon'), manquante: s('manquante'), fusion: s('fusion'), enTrop: s('enTrop'), coupure: s('coupure'), segmentation: s('segmentation'),
      score: Math.round((1000 * s('juste')) / s('notesReference')) / 10,
    };
  }
  return out;
}
const reels = resultats.filter(r => !r.fiche.fictif), fictifs = resultats.filter(r => r.fiche.fictif);
const global = { reels: totaux(reels), fictifs: totaux(fictifs) };

// ---------- report ----------
const L = [];
const ligneScore = (niv, t) => t ? `| ${niv} · ${NIVEAUX[niv]} | **${t.score} %** | ${t.juste}/${t.notesReference} | ${t.hauteur} (dont ${t.demiTon} à un demi-ton) | ${t.octave} | ${t.manquante} | ${t.enTrop} | ${t.segmentation} (${t.fusion} fusions, ${t.coupure} coupures) |` : `| ${niv} · ${NIVEAUX[niv]} | — | | | | | | |`;
const enteteScore = '| Découpage | Notes justes | Justes / attendues | Hauteur fausse | Octave | Manquantes | En trop | Segmentation |\n| --- | --- | --- | --- | --- | --- | --- | --- |';
L.push('# Banc d\'essai MEKUVO : rapport', '');
L.push(`Généré le ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · moteur de index.html (empreinte ${empreinte}, ${lignes} lignes) · réglage de correction : Original (notes telles que détectées).`, '');
L.push('## Score global : enregistrements réels', '');
const nbReels = reels.filter(r => r.etat === 'mesuré').length, nbManquants = reels.filter(r => r.etat === 'manquant').length;
if (opt.fictifs) L.push('Enregistrements réels non sélectionnés (option --fictifs).', '');
else if (!nbReels) L.push(`**Aucun enregistrement réel mesuré** (${nbManquants} fiche(s) réelle(s) sans fichier audio). Ce rapport ne dit encore rien de la précision sur de vraies voix.`, '');
else {
  L.push(`${nbReels} enregistrement(s) réel(s) mesuré(s)${nbManquants ? `, ${nbManquants} sans fichier audio` : ''}.`, '', enteteScore);
  for (const niv of opt.niveaux) L.push(ligneScore(niv, global.reels[niv]));
  L.push('');
}
L.push('## Score global : exemples FICTIFS (voix de synthèse)', '', '> Données fictives, pour vérifier le banc et détecter une régression. Ne mesure pas une vraie voix.', '');
if (fictifs.length) { L.push(enteteScore); for (const niv of opt.niveaux) L.push(ligneScore(niv, global.fictifs[niv])); L.push(''); }
else L.push('Aucun exemple fictif sélectionné.', '');
L.push('## Détail par enregistrement', '');
for (const r of resultats) {
  const f = r.fiche;
  L.push(`### ${f.fictif ? '[FICTIF] ' : ''}${f.titre}`, '');
  L.push(`Fiche \`${f.id}\` · ${f.reference.length} notes attendues · tempo attendu ${f.tempo_bpm ?? 'non renseigné'} · tonalité attendue ${f.tonalite ? `${f.tonalite.tonique} ${f.tonalite.mode}` : 'non renseignée'}${f.reference_a_confirmer ? ' · **référence à confirmer**' : ''}`, '');
  if (f.fictif) L.push(`> ${f.avertissement}`, '');
  if (r.etat === 'manquant') { L.push(`**Fichier audio manquant** : \`tests/${f.audio}\`. Voir tests/README.md pour l'ajouter.`, ''); continue; }
  L.push('| Découpage | Notes justes | Détectées | Hauteur | Octave | Manquantes | En trop | Segmentation | Durées justes | Tempo détecté | Tonalité détectée | Transposition |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const niv of opt.niveaux) {
    const x = r.parNiveau[niv];
    const tempo = x.tempo.attendu ? `${x.tempo.detecte} (${x.tempo.etat})` : `${x.tempo.detecte}`;
    L.push(`| ${niv} · ${NIVEAUX[niv]} | **${x.score} %** (${x.juste}/${x.notesReference}) | ${x.notesDetectees} | ${x.hauteur} | ${x.octave} | ${x.manquante} | ${x.enTrop} | ${x.segmentation} (${x.fusion} f., ${x.coupure} c.) | ${x.duree ? `${x.duree.pourcent} %` : '—'} | ${tempo} | ${x.tonalite.detectee} (${x.tonalite.etat}) | ${x.transposition > 0 ? '+' : ''}${x.transposition} demi-tons |`);
  }
  L.push('');
  if (opt.detail) for (const niv of opt.niveaux) {
    const err = r.parNiveau[niv].detail.filter(d => d.type !== 'juste').map(d => d.type === 'hauteur' || d.type === 'octave' ? `${d.type} : ${nomDe(d.det)} au lieu de ${nomDe(d.ref)}` : d.det != null ? `${d.type} : ${nomDe(d.det)}` : `${d.type} : ${nomDe(d.ref)}`);
    L.push(`Erreurs, découpage ${niv} : ${err.join(' · ') || 'aucune'}`, '');
  }
}
L.push('## Lire ce rapport', '',
  '- **Notes justes** : notes attendues retrouvées à la bonne hauteur, dans l\'ordre (après transposition globale si le chanteur chante dans une autre tonalité).',
  '- **Hauteur** : note trouvée mais fausse ; « à un demi-ton » = erreur typique de justesse. **Octave** : bonne note, mauvaise octave.',
  '- **Manquantes / En trop** : notes attendues non trouvées, notes trouvées non attendues.',
  '- **Segmentation** : *fusions* (deux notes répétées lues comme une seule) + *coupures* (une note tenue coupée en deux).',
  '- **Durées justes** : notes trouvées dont la longueur est à moins de ×1,5 de la longueur écrite, une fois le tempo global ramené à l\'échelle.',
  '- Les scores réels et fictifs ne sont jamais additionnés.', '');

const dossierRapport = join(ICI, 'rapport');
mkdirSync(dossierRapport, { recursive: true });
writeFileSync(join(dossierRapport, 'rapport.md'), L.join('\n'));
const json = { date: new Date().toISOString(), moteur: { empreinte, lignes }, niveaux: opt.niveaux, global,
  enregistrements: resultats.map(r => ({ id: r.fiche.id, titre: r.fiche.titre, fictif: r.fiche.fictif, etat: r.etat, referenceAConfirmer: !!r.fiche.reference_a_confirmer,
    parNiveau: r.parNiveau && Object.fromEntries(Object.entries(r.parNiveau).map(([k, v]) => [k, { ...v, detail: undefined }])) })) };
writeFileSync(join(dossierRapport, 'rapport.json'), JSON.stringify(json, null, 2));

// ---------- console ----------
const pad = (s, n) => String(s).padEnd(n);
console.log(`\nBanc d'essai MEKUVO · moteur ${empreinte}\n`);
console.log(pad('Enregistrement', 46) + opt.niveaux.map(n => pad(`${n}·${NIVEAUX[n]}`, 16)).join(''));
for (const r of resultats) {
  const nom = (r.fiche.fictif ? '[FICTIF] ' : '[RÉEL]   ') + r.fiche.id + (r.fiche.reference_a_confirmer ? ' *' : '');
  console.log(pad(nom.slice(0, 45), 46) + (r.etat === 'manquant' ? 'audio manquant' : opt.niveaux.map(n => pad(`${r.parNiveau[n].score} %`, 16)).join('')));
}
for (const [nom, t] of [['GLOBAL RÉEL', global.reels], ['GLOBAL FICTIF', global.fictifs]])
  console.log(pad(nom, 46) + opt.niveaux.map(n => pad(t[n] ? `${t[n].score} %` : '—', 16)).join(''));
if (resultats.some(r => r.fiche.reference_a_confirmer)) console.log('\n* référence à confirmer par le chanteur');
console.log(`\nRapport : tests/rapport/rapport.md`);

// ---------- thresholds (regression guard on the fictional examples) ----------
const cheminSeuils = join(ICI, 'seuils.json');
if (opt.figer) {
  const s = { note: 'Scores des exemples FICTIFS servant de garde-fou contre les régressions (pas une mesure de qualité réelle).', moteur: empreinte, tolerancePoints: 2, fictifs: Object.fromEntries(opt.niveaux.map(n => [n, global.fictifs[n]?.score ?? null])) };
  writeFileSync(cheminSeuils, JSON.stringify(s, null, 2) + '\n');
  console.log('Seuils figés dans tests/seuils.json');
}
if (opt.ci) {
  const s = JSON.parse(readFileSync(cheminSeuils, 'utf8'));
  let ok = true;
  for (const n of opt.niveaux) {
    const ref = s.fictifs[n], cur = global.fictifs[n]?.score;
    if (ref == null || cur == null) continue;
    if (cur < ref - s.tolerancePoints) { ok = false; console.log(`RÉGRESSION niveau ${n} : ${cur} % au lieu de ${ref} % (tolérance ${s.tolerancePoints} points)`); }
  }
  if (s.moteur !== empreinte) console.log(`Le moteur a changé depuis les seuils (${s.moteur} → ${empreinte}). Si les scores ont monté, relancer avec --figer-seuils.`);
  console.log(ok ? 'Contrôle CI : aucune régression.' : 'Contrôle CI : ÉCHEC.');
  if (!ok) process.exit(1);
}
