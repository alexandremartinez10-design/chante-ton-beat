// Minimal WAV reader/writer (PCM 8/16/24/32-bit and float 32-bit), no dependency.
import { readFileSync, writeFileSync } from 'node:fs';

export function lireWav(chemin) {
  const b = readFileSync(chemin);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE')
    throw new Error(`${chemin} n'est pas un fichier WAV (convertir avec tests/outils/convertir.sh)`);
  let p = 12, fmt = null, data = null;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), len = b.readUInt32LE(p + 4), body = p + 8;
    if (id === 'fmt ') fmt = { format: b.readUInt16LE(body), canaux: b.readUInt16LE(body + 2), sr: b.readUInt32LE(body + 4), bits: b.readUInt16LE(body + 14) };
    if (id === 'data') data = { debut: body, taille: Math.min(len, b.length - body) };
    p = body + len + (len & 1);
  }
  if (!fmt || !data) throw new Error(`${chemin} : WAV incomplet`);
  const { canaux, sr, bits } = fmt;
  // format 3 = float; 0xFFFE = "extensible", whose sub-format code sits at offset 24 of the fmt chunk
  const sousFormat = fmt.format === 0xfffe ? b.readUInt16LE(b.indexOf('fmt ', 12) + 8 + 24) : fmt.format;
  const flottant = sousFormat === 3;
  const oct = bits / 8, n = Math.floor(data.taille / (oct * canaux)), x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let c = 0; c < canaux; c++) {
      const o = data.debut + (i * canaux + c) * oct;
      let v;
      if (flottant) v = b.readFloatLE(o);
      else if (bits === 16) v = b.readInt16LE(o) / 32768;
      else if (bits === 24) v = b.readIntLE(o, 3) / 8388608;
      else if (bits === 32) v = b.readInt32LE(o) / 2147483648;
      else if (bits === 8) v = (b.readUInt8(o) - 128) / 128;
      else throw new Error(`${chemin} : ${bits} bits non pris en charge`);
      s += v;
    }
    x[i] = s / canaux;
  }
  return { echantillons: x, sr, duree: n / sr };
}

export function ecrireWav(chemin, x, sr) {
  const n = x.length, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24);
  b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2);
  writeFileSync(chemin, b);
}
