// Loads the reference catalogue (tests/references/) and the recording sheets (tests/melodies/fictifs|reels/),
// checks them, and turns each sheet into a flat list of reference notes { midi, temps, debut }.
//
// Separation rules, checked on every run (a broken rule stops the bench):
//   - tests/melodies/fictifs/ holds only sheets with "fictif": true, ids starting with "fictif-",
//     audio generated under .cache/ ; tests/melodies/reels/ only "fictif": false, ids "reel-", audio under audio/.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { versMidi, tonaliteVersIndex } from './notes.mjs';

export function chargerCatalogue(dossierTests) {
  const dossier = join(dossierTests, 'references'), cat = {};
  for (const n of readdirSync(dossier).filter(n => n.endsWith('.json'))) {
    const m = JSON.parse(readFileSync(join(dossier, n), 'utf8'));
    if (`${m.id}.json` !== n) throw new Error(`references/${n} : l'id doit être "${n.replace('.json', '')}"`);
    if (!Array.isArray(m.phrases) || !m.phrases.length) throw new Error(`references/${n} : aucune phrase`);
    for (const p of m.phrases) for (const [nom, t] of p.notes) { if (nom !== '-') versMidi(nom); if (!(t > 0)) throw new Error(`references/${n} : durée invalide pour ${nom}`); }
    if (!m.verification) throw new Error(`references/${n} : champ "verification" obligatoire (comment les notes ont été établies)`);
    cat[m.id] = m;
  }
  return cat;
}

// "phrases" accepts [1,2,3] or "1-4"; absent = the whole melody
function phrasesVoulues(spec, nb) {
  if (spec == null) return Array.from({ length: nb }, (_, k) => k + 1);
  if (typeof spec === 'string') { const [a, b] = spec.split('-').map(Number); return Array.from({ length: (b || a) - a + 1 }, (_, k) => a + k); }
  return spec;
}

export function notesDeReference(fiche, catalogue) {
  let liste, tonalite = fiche.tonalite || null, mesure = fiche.mesure || null;
  if (fiche.reference) {
    const m = catalogue[fiche.reference.melodie];
    if (!m) throw new Error(`${fiche.id} : mélodie "${fiche.reference.melodie}" absente de tests/references/`);
    const nums = phrasesVoulues(fiche.reference.phrases, m.phrases.length);
    for (const k of nums) if (!m.phrases[k - 1]) throw new Error(`${fiche.id} : la mélodie ${m.id} n'a pas de phrase ${k}`);
    liste = nums.flatMap((k, p) => m.phrases[k - 1].notes.map(n => [...n, p]));
    tonalite = tonalite || m.tonalite; mesure = mesure || m.mesure;
  } else if (Array.isArray(fiche.notes)) liste = fiche.notes;
  else throw new Error(`${fiche.id} : il faut "reference" (catalogue) ou "notes"`);
  let t = 0; const notes = [];
  // phrase: index of the phrase in the passage (catalogue phrases); a breath is allowed between two phrases
  for (const [nom, temps, phrase] of liste) { if (nom !== '-') notes.push({ midi: versMidi(nom), temps: Number(temps), debut: t, phrase: phrase || 0 }); t += Number(temps); }
  return { notes, tonalite: tonaliteVersIndex(tonalite), tonaliteTexte: tonalite, mesure };
}

export function chargerFiches(dossierTests, catalogue) {
  const fiches = [];
  for (const [sous, fictif] of [['fictifs', true], ['reels', false]]) {
    const dossier = join(dossierTests, 'melodies', sous);
    if (!existsSync(dossier)) continue;
    for (const n of readdirSync(dossier).filter(n => n.endsWith('.json')).sort()) {
      const chemin = join(dossier, n), f = JSON.parse(readFileSync(chemin, 'utf8')), ou = `melodies/${sous}/${n}`;
      const manque = ['id', 'titre', 'audio'].filter(k => f[k] == null);
      if (manque.length) throw new Error(`${ou} : champs manquants ${manque.join(', ')}`);
      if (f.fictif !== fictif) throw new Error(`${ou} : rangée dans ${sous}/ mais "fictif" vaut ${f.fictif}. Les fiches fictives et réelles ne se mélangent pas.`);
      if (!f.id.startsWith(fictif ? 'fictif-' : 'reel-')) throw new Error(`${ou} : l'id doit commencer par "${fictif ? 'fictif-' : 'reel-'}"`);
      if (fictif && !f.avertissement) throw new Error(`${ou} : une fiche fictive doit avoir un "avertissement"`);
      if (fictif && !f.audio.startsWith('.cache/')) throw new Error(`${ou} : l'audio d'une fiche fictive est généré dans .cache/`);
      if (!fictif && !f.audio.startsWith('audio/')) throw new Error(`${ou} : l'audio d'une fiche réelle se range dans audio/`);
      const ch = f.chanteur || {};
      if (!fictif && ['ado', 'enfant'].includes(ch.age) && ch.accord_parental !== true) throw new Error(`${ou} : mineur sans "accord_parental": true (voir tests/COLLECTE.md)`);
      const ref = notesDeReference(f, catalogue);
      fiches.push({ ...f, chemin: ou, reference: ref.notes, tonaliteRef: ref.tonalite, tonaliteRefTexte: ref.tonaliteTexte, cheminAudio: resolve(dossierTests, f.audio) });
    }
  }
  const ids = new Set();
  for (const f of fiches) { if (ids.has(f.id)) throw new Error(`id en double : ${f.id}`); ids.add(f.id); }
  return fiches;
}
