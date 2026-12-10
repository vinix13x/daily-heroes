// Junta folhas extras de animação embaixo da folha de um herói, na mesma escala.
// Cada quadro de cada folha extra é recortado pela máscara do próprio analisador (efeitos soltos ficam com o seu quadro),
// redimensionado para o 1º quadro (parado) ficar com a mesma altura do 1º quadro da folha base, e apoiado numa linha
// de chão comum. Os quadros novos continuam a numeração da folha base, uma folha extra depois da outra.
//
// Uso: npx tsx scripts/montar-folha-extra.ts <saida.png> <base.png> <extra.png>[@escala] [mais extras...] [--por-linha=N]
// ex.: npx tsx scripts/montar-folha-extra.ts src/assets/sprites/heroi-30.png scripts/heroi-30-poses-original.png
//        scripts/heroi-30-transformacao-original.png scripts/heroi-30-verde-original.png
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { analyzeSheet, type RGBAImage, type SheetAnalysis } from '../src/core/spriteAnalyzer';

const args = process.argv.slice(2);
const perRowArg = args.find((a) => a.startsWith('--por-linha='));
const [outPath, basePath, ...extraPaths] = args.filter((a) => !a.startsWith('--'));
if (!outPath || !basePath || !extraPaths.length) throw new Error('uso: montar-folha-extra.ts <saida.png> <base.png> <extra.png> [mais extras...] [--por-linha=N]');

const read = (f: string): RGBAImage => {
  const p = PNG.sync.read(fs.readFileSync(f));
  return { width: p.width, height: p.height, data: new Uint8ClampedArray(p.data) };
};
const opts = { joinRadius: 0, detectPortrait: false };
const base = read(basePath);
const anB = analyzeSheet(base, opts);

function cut(anE: SheetAnalysis, i: number): RGBAImage {
  const f = anE.frames[i];
  const keep = new Set(anE.groups.get(f.label) ?? [f.label]);
  const img = anE.cleaned;
  const out = new Uint8ClampedArray(f.w * f.h * 4);
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      const p = (f.y + y) * img.width + f.x + x;
      if (keep.has(anE.labels[p])) out.set(img.data.subarray(p * 4, p * 4 + 4), (y * f.w + x) * 4);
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

const rows: RGBAImage[][] = [];
const log: string[] = [];
let next = anB.frames.length;
for (const arg of extraPaths) {
  // arquivo.png@0.25: escala fixa (ex.: um quadro deitado, que não dá para medir pela altura)
  const [p, fixa] = arg.split('@');
  const anE = analyzeSheet(read(p), opts);
  const k = fixa ? Number(fixa) : anB.frames[0].h / anE.frames[0].h;
  const frames = anE.frames.map((_, i) => resize(cut(anE, i), k));
  const perRow = Number(perRowArg?.split('=')[1]) || frames.length;
  for (let i = 0; i < frames.length; i += perRow) rows.push(frames.slice(i, i + perRow));
  log.push(`${p}: escala ${k.toFixed(3)}, quadros ${next}–${next + frames.length - 1}`);
  next += frames.length;
}
const frames = rows.flat();
const gap = 60, pad = 70;
const rowH = Math.max(...frames.map((f) => f.height));
const rowW = Math.max(...rows.map((r) => r.reduce((a, f) => a + f.width, 0) + pad * (r.length - 1)));
const W = Math.max(base.width, rowW + 40), H = base.height + rows.length * (gap + rowH) + 20;
const sheet = new PNG({ width: W, height: H });
sheet.data.fill(0);
const blit = (img: RGBAImage, ox: number, oy: number) => {
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const s = (y * img.width + x) * 4;
      if (img.data[s + 3]) sheet.data.set(img.data.subarray(s, s + 4), ((oy + y) * W + ox + x) * 4);
    }
};
blit(base, 0, 0);
rows.forEach((r, ri) => {
  let x = 20;
  const ground = base.height + (ri + 1) * (gap + rowH);
  for (const f of r) { blit(f, x, ground - f.height); x += f.width + pad; }
});
fs.writeFileSync(outPath, PNG.sync.write(sheet));
console.log(`folha ${W}x${H}\n${log.join('\n')}`);
