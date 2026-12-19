// MEKUVO — Mission 2.5: systematic search of the note-cutting settings, on Vocadito. EXPERIMENT ONLY.
// index.html is only read; the pitch tracker (YIN) runs once per excerpt, unchanged; only the settings of
// segment() vary, in a copy kept in memory (tests/lib/moteur-variable.mjs).
//
//   node tests/recherche-segmentation.mjs              (about 5 to 15 minutes)
//   options: --dossier <path to Vocadito>, --essais 300 (random draws), --graine 20261219
// Output: tests/rapport/recherche-segmentation.md and .json (numbers only, no audio).
//
// Reproducible: fixed split, fixed random seed, engine fingerprint and script fingerprint written in the report.
// Overfitting guard: settings are CHOSEN on the "réglage" excerpts only; the "validation" excerpts (other singers)
// are used once, at the end, to check the chosen settings. Nothing is chosen on validation.

import { readFileSync, existsSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chargerMoteurVariable, PARAMETRES, reglagesDuMode } from './lib/moteur-variable.mjs';
import { lireWav } from './lib/wav.mjs';
import { evaluerNotes, hzVersMidi } from './lib/notes-secondes.mjs';

const ICI = dirname(fileURLToPath(import.meta.url)), RACINE = join(ICI, '..');
const a = process.argv.slice(2), val = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
const ESSAIS = +(val('--essais') || 300), GRAINE = +(val('--graine') || 20261219);
const MODES = { 0: 'Notes tenues', 1: 'Équilibré', 2: 'Détaillé' };

// Values tried for each setting (the three current modes are always inside the grid)
const GRILLE = {
  min: [0.05, 0.07, 0.09, 0.12, 0.15], absorb: [0.06, 0.09, 0.13, 0.17, 0.2], hold: [2, 3, 4, 5, 6, 8],
  saut: [0.5, 0.6, 0.7, 0.8, 1.0], dip: [0.12, 0.18, 0.22, 0.28, 0.35], remonte: [2, 2.5, 3, 4],
  re: [0.1, 0.18, 0.25, 0.32, 0.4], glue: [0.02, 0.04, 0.07, 0.1, 0.12], bridge: [4, 6, 8, 12], bE: [0.1, 0.25, 0.4], porte: [0.04, 0.06, 0.08, 0.12],
};

// ---------- data ----------
function trouverRacine(d, p = 4) {
  if (!existsSync(d)) return null;
  if (existsSync(join(d, 'Audio')) && existsSync(join(d, 'Annotations'))) return d;
  if (!p) return null;
  for (const n of readdirSync(d)) { const q = join(d, n); if (!n.startsWith('.') && n !== '__MACOSX' && statSync(q).isDirectory()) { const r = trouverRacine(q, p - 1); if (r) return r; } }
  return null;
}
const lignesCsv = c => readFileSync(c, 'utf8').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => l.split(/[,;\t]/).map(s => s.trim()));
const nombres = l => l.length >= 2 && l.every(s => s !== '' && !isNaN(+s));
const lireNotes = c => lignesCsv(c).filter(nombres).map(([t, hz, d]) => ({ debut: +t, fin: +t + +d, midi: hzVersMidi(+hz) })).filter(n => n.fin > n.debut && isFinite(n.midi)).sort((x, y) => x.debut - y.debut);
const racine = trouverRacine(val('--dossier') || join(ICI, 'externes'));
if (!racine) { console.error('Vocadito introuvable dans tests/externes/ (voir tests/externes/LISEZ-MOI.md).'); process.exit(1); }
const meta = {};
if (existsSync(join(racine, 'vocadito_metadata.csv'))) {
  const [tete, ...l] = lignesCsv(join(racine, 'vocadito_metadata.csv')), idx = k => tete.findIndex(h => h.toLowerCase().includes(k));
  for (const r of l) meta[String(r[idx('track')]).replace(/\D/g, '')] = { chanteur: r[idx('singer')], hauteur: +r[idx('pitch')] };
}
const moteur = chargerMoteurVariable(join(RACINE, 'index.html'));
const registre = h => h < 57 ? 'grave' : h < 64 ? 'médium' : 'aigu';
const extraits = [];
for (const f of readdirSync(join(racine, 'Audio')).sort()) {
  const m = f.match(/^vocadito_(\d+)\.wav$/i); if (!m) continue;
  const id = m[1], n = k => join(racine, 'Annotations', 'Notes', `vocadito_${id}_notes${k}.csv`);
  if (!existsSync(n('A1')) || !existsSync(n('A2'))) continue;
  const A1 = lireNotes(n('A1')), A2 = lireNotes(n('A2')), w = lireWav(join(racine, 'Audio', f));
  const piste = moteur.piste(w.echantillons, w.sr);
  if (!extraits.length) moteur.verifierIdentite(piste);
  const h = meta[id]?.hauteur || A1.reduce((s, x) => s + x.midi, 0) / A1.length;
  extraits.push({ id: +id, chanteur: meta[id]?.chanteur ?? `extrait-${id}`, registre: registre(h), hauteur: h, A1, A2, piste });
  process.stdout.write('.');
}
extraits.sort((x, y) => x.id - y.id);
console.log(`\n${extraits.length} extraits chargés, détecteur YIN calculé une fois par extrait.`);

// ---------- split by singer, balanced across registers (fixed rule, decided before any measure) ----------
// Singers sorted by average pitch, then every 5: positions 2 and 4 go to validation (about 40 %), the rest to réglage.
// A singer is never in both sets, so validation measures voices the settings have never seen.
const chanteurs = [...new Set(extraits.map(e => e.chanteur))].map(c => ({ c, h: extraits.filter(e => e.chanteur === c).reduce((s, e, _, t) => s + e.hauteur / t.length, 0) }))
  .sort((x, y) => x.h - y.h || String(x.c).localeCompare(String(y.c)));
const enValidation = new Set(chanteurs.filter((_, i) => i % 5 === 1 || i % 5 === 3).map(x => x.c));
const REG = extraits.filter(e => !enValidation.has(e.chanteur)), VAL = extraits.filter(e => enValidation.has(e.chanteur));

// ---------- measure one setting on a set of excerpts ----------
const CHAMPS = ['juste', 'fusion', 'coupure', 'manquante', 'enTrop', 'octave', 'fausseNote', 'notesReference', 'notesDetectees'];
function mesurer(reglages, liste) {
  const parExtrait = [];
  const somme = Object.fromEntries(CHAMPS.map(k => [k, 0])); let fin = 0;
  for (const e of liste) {
    const det = moteur.segmenter(e.piste, 1, reglages).map(n => ({ debut: n.t, fin: n.t + n.d, midi: n.midi }));
    const r1 = evaluerNotes(e.A1, det), r2 = evaluerNotes(e.A2, det);
    for (const k of CHAMPS) somme[k] += (r1[k] + r2[k]) / 2;
    fin += (r1.cOnPOff.n + r2.cOnPOff.n) / 2;
    parExtrait.push({ id: e.id, registre: e.registre, f: (r1.cOnP.f + r2.cOnP.f) / 2, foff: (r1.cOnPOff.f + r2.cOnPOff.f) / 2 });
  }
  const P = somme.notesDetectees ? somme.juste / somme.notesDetectees : 0, R = somme.notesReference ? somme.juste / somme.notesReference : 0;
  const Po = somme.notesDetectees ? fin / somme.notesDetectees : 0, Ro = somme.notesReference ? fin / somme.notesReference : 0;
  const moy = v => v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0;
  return { objectif: moy(parExtrait.map(x => x.f)), precision: P, rappel: R, f: P + R ? 2 * P * R / (P + R) : 0,
    bonneFin: Po + Ro ? 2 * Po * Ro / (Po + Ro) : 0, ...somme, parExtrait,
    parRegistre: Object.fromEntries(['grave', 'médium', 'aigu'].map(g => [g, { n: parExtrait.filter(x => x.registre === g).length, f: moy(parExtrait.filter(x => x.registre === g).map(x => x.f)) }])) };
}
const complet = r => ({ ...reglagesDuMode(1), ...r });
const cle = r => Object.keys(GRILLE).map(k => r[k]).join('|');

// ---------- 1. current modes ----------
const base = {};
for (const n of [0, 1, 2]) base[n] = { reglages: reglagesDuMode(n), reg: mesurer(reglagesDuMode(n), REG) };
console.log('Modes actuels mesurés sur le jeu de réglage.');

// ---------- 2. one setting at a time, starting from Équilibré (réglage set) ----------
const sensibilite = {};
for (const [k, valeurs] of Object.entries(GRILLE)) sensibilite[k] = valeurs.map(v => ({ v, m: mesurer(complet({ [k]: v }), REG) }));
console.log('Sensibilité de chaque réglage mesurée.');

// ---------- 3. random search, then coordinate refinement (réglage set only) ----------
let s = GRAINE >>> 0; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const vus = new Map();
const essayer = r => { const c = cle(r); if (!vus.has(c)) vus.set(c, { reglages: r, reg: mesurer(r, REG) }); return vus.get(c); };
for (const n of [0, 1, 2]) essayer(base[n].reglages);
for (let i = 0; i < ESSAIS; i++) {
  const r = Object.fromEntries(Object.entries(GRILLE).map(([k, v]) => [k, v[Math.floor(rnd() * v.length)]]));
  essayer(r); if (i % 25 === 0) process.stdout.write(`${i} `);
}
const ecart = r => Object.keys(GRILLE).filter(k => r[k] !== PARAMETRES[k].modes[1]).length;
const ordre = (x, y) => (y.reg.objectif - x.reg.objectif) || (ecart(x.reglages) - ecart(y.reglages));   // tie: fewest changes from Équilibré
let meilleur = [...vus.values()].sort(ordre)[0];
for (let passe = 0; passe < 2; passe++) for (const [k, valeurs] of Object.entries(GRILLE)) for (const v of valeurs) {
  const t = essayer({ ...meilleur.reglages, [k]: v }); if (t.reg.objectif > meilleur.reg.objectif + 1e-9) meilleur = t;
}
console.log(`\n${vus.size} combinaisons essayées sur le jeu de réglage.`);
const classement = [...vus.values()].sort(ordre);

// ---------- 4. validation, once: chosen setting vs the three modes ----------
for (const n of [0, 1, 2]) base[n].val = mesurer(base[n].reglages, VAL);
meilleur.val = mesurer(meilleur.reglages, VAL);
const top = classement.slice(0, 5).map(t => ({ ...t, val: t === meilleur ? meilleur.val : mesurer(t.reglages, VAL) }));
const tout = { meilleur: mesurer(meilleur.reglages, extraits), ...Object.fromEntries([0, 1, 2].map(n => [n, mesurer(base[n].reglages, extraits)])) };
// paired difference per excerpt vs a mode, with a bootstrap interval (seeded)
function apparie(m, b) {
  const d = m.parExtrait.map((x, i) => x.f - b.parExtrait[i].f), moy = v => v.reduce((s2, x) => s2 + x, 0) / v.length;
  let g = 7; const r2 = () => { g = (Math.imul(g, 1664525) + 1013904223) >>> 0; return g / 4294967296; };
  const bs = []; for (let k = 0; k < 2000; k++) { let t = 0; for (let i = 0; i < d.length; i++) t += d[Math.floor(r2() * d.length)]; bs.push(t / d.length); }
  bs.sort((x, y) => x - y);
  return { moyenne: moy(d), bas: bs[50], haut: bs[1949], mieux: d.filter(x => x > 0.02).length, moins: d.filter(x => x < -0.02).length, n: d.length };
}
const cmp = Object.fromEntries([0, 1, 2].map(n => [n, apparie(meilleur.val, base[n].val)]));
const meilleurMode = [0, 1, 2].sort((x, y) => base[y].val.objectif - base[x].val.objectif)[0];
const confirme = cmp[meilleurMode].bas > 0;

// ---------- 5. report ----------
const pc = v => `${(100 * v).toFixed(1).replace('.', ',')} %`, pt = v => `${v >= 0 ? '+' : ''}${(100 * v).toFixed(1).replace('.', ',')} pts`;
const nb = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
const np = v => String(v).replace('.', ',');   // setting values, shown exactly
const ligne = (nom, m) => `| ${nom} | **${pc(m.objectif)}** | ${pc(m.precision)} | ${pc(m.rappel)} | ${pc(m.f)} | ${pc(m.bonneFin)} | ${nb(m.fusion)} | ${nb(m.coupure)} | ${nb(m.manquante)} | ${nb(m.enTrop)} | ${nb(m.notesDetectees)} / ${nb(m.notesReference)} |`;
const TETE = ['| Réglage | F moyen par extrait | Précision | Rappel | F (cumul) | F avec la bonne fin | Fusions | Coupures | Manquantes | En trop | Notes détectées / réf. |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |'];
const empreinteScript = createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex').slice(0, 12);
const L = ['# MEKUVO — Mission 2.5 : recherche des réglages de découpage sur Vocadito', '',
  `- Moteur \`${moteur.empreinte}\` lu dans index.html sans modification ; détecteur YIN inchangé, seuls les réglages de segment() varient, dans une copie en mémoire (vérifiée identique au moteur quand les réglages ne changent pas).`,
  `- Script \`${empreinteScript}\`, graine ${GRAINE}, ${ESSAIS} tirages au hasard puis 2 passes d'affinage réglage par réglage : ${vus.size} combinaisons essayées.`,
  `- Mesure : début à 50 ms, hauteur à 50 cents. Chaque chiffre est la moyenne des deux annotateurs. Le critère de choix, fixé à l'avance, est la F-mesure moyenne par extrait sur le jeu de réglage ; à égalité, le réglage le plus proche d'Équilibré.`,
  `- Les comptes d'erreurs (fusions, coupures…) sont des moyennes A1/A2, d'où les décimales.`, '',
  '## 1. Séparation réglage / validation', '',
  `Règle fixée avant toute mesure : les chanteurs sont classés par hauteur moyenne, puis, par groupes de 5, le 2e et le 4e vont en validation. Un même chanteur n'est jamais dans les deux jeux. Les réglages sont choisis uniquement sur le jeu de réglage ; le jeu de validation ne sert qu'une fois, à la fin.`, '',
  `| Jeu | Extraits | Chanteurs | Graves | Médiums | Aigus | Numéros |`, '| --- | --- | --- | --- | --- | --- | --- |',
  ...[['Réglage', REG], ['Validation', VAL]].map(([n, l]) => `| ${n} | ${l.length} | ${new Set(l.map(e => e.chanteur)).size} | ${l.filter(e => e.registre === 'grave').length} | ${l.filter(e => e.registre === 'médium').length} | ${l.filter(e => e.registre === 'aigu').length} | ${l.map(e => e.id).join(', ')} |`), '',
  '## 2. Réglages existants (valeurs des trois modes)', '', '| Réglage | Notes tenues | Équilibré | Détaillé | Rôle |', '| --- | --- | --- | --- | --- |',
  ...Object.entries(PARAMETRES).map(([k, p]) => `| \`${k}\`${p.constante ? ' (constante)' : ''} | ${p.modes.map(np).join(' | ')} | ${p.role} |`), '',
  '## 3. Résultat : modes actuels et réglage choisi', '', '### Jeu de validation (chanteurs jamais vus pendant le réglage)', '', ...TETE,
  ...[0, 1, 2].map(n => ligne(MODES[n], base[n].val)), ligne('**Réglage choisi**', meilleur.val), '',
  '### Jeu de réglage', '', ...TETE, ...[0, 1, 2].map(n => ligne(MODES[n], base[n].reg)), ligne('**Réglage choisi**', meilleur.reg), '',
  `Écart de surapprentissage : gain sur le jeu de réglage par rapport à ${MODES[meilleurMode]} ${pt(meilleur.reg.objectif - base[meilleurMode].reg.objectif)}, gain sur la validation ${pt(meilleur.val.objectif - base[meilleurMode].val.objectif)}. Un gain bien plus faible en validation signale un réglage trop ajusté aux extraits de réglage.`, '',
  '### Comparaison extrait par extrait (validation)', '', '| Contre | Écart moyen de F | Intervalle à 95 % | Extraits meilleurs / moins bons (±2 pts) |', '| --- | --- | --- | --- |',
  ...[0, 1, 2].map(n => `| ${MODES[n]} | ${pt(cmp[n].moyenne)} | ${pt(cmp[n].bas)} à ${pt(cmp[n].haut)} | ${cmp[n].mieux} / ${cmp[n].moins} sur ${cmp[n].n} |`), '',
  `**Verdict automatique** (règle fixée à l'avance : l'intervalle à 95 % de l'écart avec le meilleur mode actuel en validation doit être entièrement positif) : ${confirme ? `CONFIRMÉ, le réglage choisi fait mieux que ${MODES[meilleurMode]} sur des voix qu'il n'a jamais vues.` : `NON CONFIRMÉ, le gain ne se retrouve pas avec certitude sur les voix de validation ; ${MODES[meilleurMode]} reste la référence.`}`, '',
  '### Valeurs du réglage choisi', '', '| Réglage | Choisi | Notes tenues | Équilibré | Détaillé |', '| --- | --- | --- | --- | --- |',
  ...Object.keys(GRILLE).map(k => `| \`${k}\` | **${np(meilleur.reglages[k])}** | ${PARAMETRES[k].modes.map(np).join(' | ')} |`), '',
  '## 4. Par registre de voix (F moyen par extrait)', '', '| Réglage | Jeu | Graves | Médiums | Aigus |', '| --- | --- | --- | --- | --- |',
  ...[[MODES[0], base[0]], [MODES[1], base[1]], [MODES[2], base[2]], ['Réglage choisi', meilleur]].flatMap(([nom, m]) => ['val', 'reg'].map(j => `| ${nom} | ${j === 'val' ? 'validation' : 'réglage'} | ${['grave', 'médium', 'aigu'].map(g => m[j].parRegistre[g].n ? `${pc(m[j].parRegistre[g].f)} (${m[j].parRegistre[g].n})` : '—').join(' | ')} |`)),
  '', 'Entre parenthèses : nombre d\'extraits. Avec si peu d\'extraits par registre, un écart de quelques points n\'est pas significatif.', '',
  '## 5. Effet de chaque réglage seul, à partir d\'Équilibré (jeu de réglage)', '',
  'Chaque ligne change un seul réglage ; les autres gardent la valeur d\'Équilibré. Les colonnes par registre montrent si un réglage aide une voix au détriment d\'une autre.', '',
  '| Réglage | Valeur | F moyen | Précision | Rappel | Bonne fin | Fusions | Coupures | Manquantes | En trop | Graves | Médiums | Aigus |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ...Object.entries(sensibilite).flatMap(([k, l]) => l.map(({ v, m }) => `| \`${k}\` | ${np(v)}${v === PARAMETRES[k].modes[1] ? ' (actuel)' : ''} | ${pc(m.objectif)} | ${pc(m.precision)} | ${pc(m.rappel)} | ${pc(m.bonneFin)} | ${nb(m.fusion)} | ${nb(m.coupure)} | ${nb(m.manquante)} | ${nb(m.enTrop)} | ${['grave', 'médium', 'aigu'].map(g => m.parRegistre[g].n ? pc(m.parRegistre[g].f) : '—').join(' | ')} |`)), '',
  '## 6. Les 5 meilleures combinaisons sur le jeu de réglage, et leur score en validation', '',
  '| Rang | F réglage | F validation | ' + Object.keys(GRILLE).map(k => `\`${k}\``).join(' | ') + ' |', '| --- | --- | --- | ' + Object.keys(GRILLE).map(() => '---').join(' | ') + ' |',
  ...top.map((t, i) => `| ${i + 1}${t === meilleur ? ' (choisi)' : ''} | ${pc(t.reg.objectif)} | ${pc(t.val.objectif)} | ${Object.keys(GRILLE).map(k => np(t.reglages[k])).join(' | ')} |`),
  '', 'Le score en validation des rangs 2 à 5 est donné pour information : il ne sert pas à choisir, sinon la validation ne serait plus indépendante.', '',
  '## 7. Les 40 extraits ensemble (descriptif, ne sert pas au choix)', '', ...TETE, ...[0, 1, 2].map(n => ligne(MODES[n], tout[n])), ligne('Réglage choisi', tout.meilleur), '',
  '## 8. Réglage choisi, à copier pour la suite (non appliqué au moteur)', '', '```json', JSON.stringify(meilleur.reglages), '```', ''];

mkdirSync(join(ICI, 'rapport'), { recursive: true });
writeFileSync(join(ICI, 'rapport', 'recherche-segmentation.md'), L.join('\n'));
const leger = x => ({ ...x, parExtrait: x.parExtrait });
writeFileSync(join(ICI, 'rapport', 'recherche-segmentation.json'), JSON.stringify({ date: new Date().toISOString(), moteur: moteur.empreinte, script: empreinteScript, graine: GRAINE, essais: ESSAIS,
  reglage: REG.map(e => e.id), validation: VAL.map(e => e.id), base, meilleur: { reglages: meilleur.reglages, reg: leger(meilleur.reg), val: leger(meilleur.val) }, comparaison: cmp, confirme,
  classement: classement.slice(0, 50).map(t => ({ reglages: t.reglages, objectif: t.reg.objectif })) }, null, 1));
console.log(`\nValidation : ${MODES[0]} ${pc(base[0].val.objectif)}, ${MODES[1]} ${pc(base[1].val.objectif)}, ${MODES[2]} ${pc(base[2].val.objectif)}, réglage choisi ${pc(meilleur.val.objectif)} — ${confirme ? 'CONFIRMÉ' : 'NON CONFIRMÉ'}`);
console.log('Rapport : tests/rapport/recherche-segmentation.md (chiffres uniquement, aucun son)');
