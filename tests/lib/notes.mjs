// Note names <-> MIDI numbers. Accepts "C4", "C#4", "Db4" and French "Do4", "Do#4", "Réb4", "Sol3".
// Octave convention: C4 = Do4 = MIDI 60 (middle C).

const EN = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const FR = { do: 0, re: 2, ré: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 };
export const NOMS = ['Do', 'Do#', 'Ré', 'Mib', 'Mi', 'Fa', 'Fa#', 'Sol', 'Lab', 'La', 'Sib', 'Si'];

export function versMidi(nom) {
  if (typeof nom === 'number') return nom;
  const s = String(nom).trim();
  const m = s.match(/^([A-Ga-g]|do|ré|re|mi|fa|sol|la|si)([#b♯♭]?)(-?\d)$/i);
  if (!m) throw new Error(`Nom de note illisible : "${nom}" (exemples valides : C4, F#3, Do4, Sol#3)`);
  const base = m[1].length === 1 ? EN[m[1].toUpperCase()] : FR[m[1].toLowerCase()];
  const alt = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
  return (Number(m[3]) + 1) * 12 + base + alt;
}

export function nomDe(midi) {
  const r = Math.round(midi);
  return NOMS[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1);
}

const TONIQUES = { do: 0, 'do#': 1, réb: 1, reb: 1, ré: 2, re: 2, 'ré#': 3, 're#': 3, mib: 3, mi: 4, fa: 5, 'fa#': 6, solb: 6, sol: 7, 'sol#': 8, lab: 8, la: 9, 'la#': 10, sib: 10, si: 11 };
export function tonaliteVersIndex(t) {
  if (!t || t.tonique == null) return null;
  const k = String(t.tonique).toLowerCase().replace('♯', '#').replace('♭', 'b');
  const i = TONIQUES[k] ?? EN[k.toUpperCase()];
  if (i == null) throw new Error(`Tonique illisible : "${t.tonique}"`);
  return { tonic: i, minor: /min/i.test(t.mode || '') };
}
export function nomTonalite(k) {
  return k ? `${NOMS[k.tonic]} ${k.minor ? 'mineur' : 'majeur'}` : '?';
}
