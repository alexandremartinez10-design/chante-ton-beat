// Creates the sheet of a new real recording, on this computer only (nothing is sent anywhere).
// Converts the audio to WAV with ffmpeg if it is not WAV already, stores it in tests/audio/ (kept out of GitHub),
// and writes tests/melodies/reels/<id>.json from the catalogue melody.
//
//   node tests/outils/nouvelle-fiche.mjs --id reel-05-frere-jacques-lea --melodie frere-jacques \
//        --voix aigue --chanteur "fille, 8 ans" --age enfant --syllabe da --conditions "chambre, calme" \
//        --tempo-guide 100 --source ~/Downloads/memo.m4a
//
// Options: --phrases 1-2 (default: all), --tempo-guide (tempo of the guide listened to before singing),
// --confirme (the person who listened back confirms the sung notes are the reference ones).

import { existsSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chargerCatalogue } from '../lib/fiches.mjs';
import { lireWav } from '../lib/wav.mjs';

const ICI = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const a = process.argv.slice(2), val = k => (a.includes(k) ? a[a.indexOf(k) + 1] : null);
const id = val('--id'), melodie = val('--melodie'), voix = val('--voix'), source = val('--source');
const stop = m => { console.log(m); process.exit(1); };

if (!id || !melodie || !voix || !source) stop('Obligatoires : --id reel-…, --melodie, --voix grave|medium|aigue, --source fichier audio');
if (!id.startsWith('reel-')) stop('L\'id d\'un vrai enregistrement commence par "reel-"');
if (!['grave', 'medium', 'aigue'].includes(voix)) stop('--voix : grave, medium ou aigue');
const catalogue = chargerCatalogue(ICI);
if (!catalogue[melodie]) stop(`Mélodie inconnue. Choix : ${Object.keys(catalogue).join(', ')}`);
const cheminFiche = join(ICI, 'melodies', 'reels', `${id}.json`);
if (existsSync(cheminFiche)) stop(`La fiche ${id} existe déjà : choisir un autre id.`);
if (!existsSync(source)) stop(`Fichier introuvable : ${source}`);

const cible = join(ICI, 'audio', `${id}.wav`);
mkdirSync(dirname(cible), { recursive: true });
if (extname(source).toLowerCase() === '.wav') copyFileSync(source, cible);
else {
  try { execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', source, '-vn', '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', cible]); }
  catch { stop('Conversion impossible : installer ffmpeg (brew install ffmpeg), ou convertir le fichier en WAV avant.'); }
}
const { duree } = lireWav(cible);

const phrases = val('--phrases');
const fiche = {
  id, titre: `${catalogue[melodie].titre}${phrases ? `, phrases ${phrases}` : ''}`, fictif: false,
  audio: `audio/${id}.wav`,
  reference: { melodie, ...(phrases ? { phrases } : {}) },
  voix,
  chanteur: { profil: val('--chanteur') || '', age: val('--age') || '' },
  syllabe: val('--syllabe') || '',
  conditions: val('--conditions') || '',
  guide: val('--tempo-guide') ? { tempo: Number(val('--tempo-guide')), voix } : null,
  tempo_bpm: null,
  reference_a_confirmer: !a.includes('--confirme'),
  verification: a.includes('--confirme') ? 'Réécouté : les notes chantées sont celles de la référence.' : 'À réécouter : vérifier que les notes chantées sont bien celles de la référence, puis passer reference_a_confirmer à false.',
  enregistre_le: new Date().toISOString().slice(0, 10),
  duree_s: Math.round(duree * 10) / 10,
};
writeFileSync(cheminFiche, JSON.stringify(fiche, null, 2) + '\n');
console.log(`Fiche écrite : tests/melodies/reels/${id}.json\nAudio : tests/audio/${id}.wav (${fiche.duree_s} s, reste sur cet ordinateur)\nLancer : node tests/run.mjs --reels`);
