// Folha do Fabrício (heroi-36), sem o retrato e com todos os quadros na mesma escala do quadro parado.
// Na arte original a 2ª linha (corrida e voo, quadros 5–10) foi desenhada ~16% menor que a 1ª (a bandana mede ~70 px
// contra ~88 px): esses quadros são ampliados por ESCALA_LINHA2. A levitação com raios entra numa linha nova, na escala em
// que o quadro parado dela fica da altura do quadro 0.
//
// Uso: npx tsx scripts/montar-heroi-36.ts
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { analyzeSheet, type RGBAImage, type SheetAnalysis } from '../src/core/spriteAnalyzer';

const POSES = 'scripts/heroi-36-poses-original.png';
const RAIOS = 'scripts/heroi-36-raios-original.png';
const SAIDA = 'src/assets/sprites/heroi-36.png';
const ESCALA_LINHA2 = 1.19;

const read = (f: string): RGBAImage => {
  const p = PNG.sync.read(fs.readFileSync(f));
  return { width: p.width, height: p.height, data: new Uint8ClampedArray(p.data) };
};

/** recorta o quadro i pela máscara do analisador (com os pedaços soltos que pertencem a ele) */
function cut(an: SheetAnalysis, i: number): RGBAImage {
  const f = an.frames[i];
  const keep = new Set(an.groups.get(f.label) ?? [f.label]);
  const img = an.cleaned;
  const out = new Uint8ClampedArray(f.w * f.h * 4);
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      const p = (f.y + y) * img.width + f.x + x;
      if (keep.has(an.labels[p])) out.set(img.data.subarray(p * 4, p * 4 + 4), (y * f.w + x) * 4);
    }
  return { width: f.w, height: f.h, data: out };
}

/** bilinear, com as cores pré-multiplicadas pelo alfa */
function resize(src: RGBAImage, s: number): RGBAImage {
  if (Math.abs(s - 1) < 1e-3) return src;
  const w = Math.round(src.width * s), h = Math.round(src.height * s);
  const out = new Uint8ClampedArray(w * h * 4);
  const at = (x: number, y: number, c: number) => {
    x = Math.min(src.width - 1, Math.max(0, x)); y = Math.min(src.height - 1, Math.max(0, y));
    const i = (y * src.width + x) * 4;
    return c === 3 ? src.data[i + 3] : (src.data[i + c] * src.data[i + 3]) / 255;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sx = (x + 0.5) / s - 0.5, sy = (y + 0.5) / s - 0.5;
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      const v = [0, 1, 2, 3].map((c) =>
        at(x0, y0, c) * (1 - fx) * (1 - fy) + at(x0 + 1, y0, c) * fx * (1 - fy) + at(x0, y0 + 1, c) * (1 - fx) * fy + at(x0 + 1, y0 + 1, c) * fx * fy);
      const o = (y * w + x) * 4;
      out[o + 3] = v[3];
      for (let c = 0; c < 3; c++) out[o + c] = v[3] > 0 ? (v[c] * 255) / v[3] : 0;
    }
  return { width: w, height: h, data: out };
}

// poses: com o retrato reconhecido (fica de fora); raios: sem retrato
const anP = analyzeSheet(read(POSES), {});
const anR = analyzeSheet(read(RAIOS), { joinRadius: 0, detectPortrait: false });
if (anP.frames.length !== 11 || anR.frames.length !== 8) throw new Error(`quadros inesperados: ${anP.frames.length} + ${anR.frames.length}`);
const kRaios = anP.frames[0].h / anR.frames[0].h;

const rows: RGBAImage[][] = [
  [0, 1, 2, 3, 4].map((i) => cut(anP, i)),
  [5, 6, 7, 8, 9, 10].map((i) => resize(cut(anP, i), ESCALA_LINHA2)),
  anR.frames.map((_, i) => resize(cut(anR, i), kRaios)),
];

const gap = 60, pad = 70, margin = 20;
const rowH = rows.map((r) => Math.max(...r.map((f) => f.height)));
const W = Math.max(...rows.map((r) => r.reduce((a, f) => a + f.width, 0) + pad * (r.length - 1))) + margin * 2;
const H = rowH.reduce((a, h) => a + h + gap, 0) + margin;
const sheet = new PNG({ width: W, height: H });
sheet.data.fill(0);
let ground = 0;
rows.forEach((r, ri) => {
  ground += gap + rowH[ri];
  let x = margin;
  for (const f of r) {
    const oy = ground - f.height;
    for (let y = 0; y < f.height; y++)
      for (let xx = 0; xx < f.width; xx++) {
        const s = (y * f.width + xx) * 4;
        if (f.data[s + 3]) sheet.data.set(f.data.subarray(s, s + 4), ((oy + y) * W + x + xx) * 4);
      }
    x += f.width + pad;
  }
});
fs.writeFileSync(SAIDA, PNG.sync.write(sheet));
console.log(`folha ${W}x${H}: quadros 0–4 escala 1, 5–10 escala ${ESCALA_LINHA2}, 11–18 escala ${kRaios.toFixed(3)}`);
