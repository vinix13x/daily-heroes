// Denis (cápsula 8): folha de golpes (8 quadros) com o voo (8 quadros) em duas linhas novas embaixo.
// A arte do voo é desenhada maior: a escala iguala a largura da cabeça nas duas artes (88 px em pé, 97 px no voo), × 0,8.
// O motor apoia cada quadro pelo pé; no voo os pés ficam na ponta de trás, então a folha final é analisada e o
// deslocamento que centraliza cada quadro do voo é impresso para `shift` em defaults.ts.
// Cada quadro é recortado pela máscara do próprio analisador (os rastros de velocidade ficam com o seu quadro).
// O voo fica apoiado no chão na folha; a altura no ar vem de `lift` em defaults.ts.
// Uso: npx tsx scripts/montar-heroi-28.ts
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { analyzeSheet, type RGBAImage } from '../src/core/spriteAnalyzer';

const read = (f: string): RGBAImage => {
  const p = PNG.sync.read(fs.readFileSync(f));
  return { width: p.width, height: p.height, data: new Uint8ClampedArray(p.data) };
};
const poses = read('scripts/heroi-28-poses-original.png');
const voo = read('scripts/heroi-28-voo-original.png');
const an = analyzeSheet(voo, { joinRadius: 0, detectPortrait: false });
// 80%: deitado no voo ele é bem mais largo que alto e, na escala cheia, passaria do vidro da cápsula
const K = (88 / 97) * 0.8;

/** recorta um quadro só com os pixels dele (máscara do analisador) */
function cut(i: number): RGBAImage {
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

/** redimensiona com interpolação bilinear (cores pré-multiplicadas pelo alfa) */
function resize(src: RGBAImage, k: number): RGBAImage {
  const w = Math.round(src.width * k), h = Math.round(src.height * k);
  const out = new Uint8ClampedArray(w * h * 4);
  const at = (x: number, y: number, c: number) => {
    x = Math.min(src.width - 1, Math.max(0, x)); y = Math.min(src.height - 1, Math.max(0, y));
    const i = (y * src.width + x) * 4;
    return c === 3 ? src.data[i + 3] : (src.data[i + c] * src.data[i + 3]) / 255;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sx = (x + 0.5) / k - 0.5, sy = (y + 0.5) / k - 0.5;
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      const v = [0, 1, 2, 3].map((c) =>
        at(x0, y0, c) * (1 - fx) * (1 - fy) + at(x0 + 1, y0, c) * fx * (1 - fy) + at(x0, y0 + 1, c) * (1 - fx) * fy + at(x0 + 1, y0 + 1, c) * fx * fy);
      const o = (y * w + x) * 4;
      out[o + 3] = v[3];
      for (let c = 0; c < 3; c++) out[o + c] = v[3] > 0 ? (v[c] * 255) / v[3] : 0;
    }
  return { width: w, height: h, data: out };
}

const frames = an.frames.map((_, i) => resize(cut(i), K));
const perRow = 4, gap = 60, pad = 70;
const rows = [frames.slice(0, perRow), frames.slice(perRow)];
const rowH = Math.max(...frames.map((f) => f.height));
const rowW = Math.max(...rows.map((r) => r.reduce((a, f) => a + f.width, 0) + pad * (r.length - 1)));
const W = Math.max(poses.width, rowW + 40), H = poses.height + rows.length * (gap + rowH) + 20;
const sheet = new PNG({ width: W, height: H });
sheet.data.fill(0);
const blit = (img: RGBAImage, ox: number, oy: number) => {
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const s = (y * img.width + x) * 4;
      if (img.data[s + 3]) sheet.data.set(img.data.subarray(s, s + 4), ((oy + y) * W + ox + x) * 4);
    }
};
blit(poses, 0, 0);
rows.forEach((r, ri) => {
  let x = 20;
  const base = poses.height + (ri + 1) * (gap + rowH);
  for (const f of r) { blit(f, x, base - f.height); x += f.width + pad; }
});
fs.writeFileSync('src/assets/sprites/heroi-28.png', PNG.sync.write(sheet));
console.log('escala', K.toFixed(3), 'folha', W, 'x', H, 'quadros do voo', frames.map((f) => `${f.width}x${f.height}`).join(' '));

// deslocamento (fração da altura de referência; negativo = para trás) que põe o meio de cada quadro do voo sobre o pé de apoio
const fin = analyzeSheet({ width: W, height: H, data: new Uint8ClampedArray(sheet.data) }, { joinRadius: 0, detectPortrait: false });
const first = fin.frames.filter((f) => f.row === 0).map((f) => f.h).sort((a, b) => a - b);
const ref = first[first.length >> 1];
const shift = fin.frames.slice(8).map((f) => +((f.anchorX - f.w / 2) / ref).toFixed(2));
console.log('quadros', fin.frames.length, 'ref', ref, 'shift (quadros 8-15):', shift.join(', '));
