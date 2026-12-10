// Hudson (cápsula 10): folha de golpes (8 quadros) com o salto com garras (8 quadros) numa linha nova embaixo.
// No salto os quadros no ar estão mais altos na arte e o analisador os poria em outra linha: cada quadro é recortado
// pela máscara do próprio analisador, apoiado na linha do chão, e a altura no ar vai para `lift` em defaults.ts
// (impressa aqui, em fração da altura de referência da folha).
// Uso: npx tsx scripts/montar-heroi-27.ts
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { analyzeSheet, type RGBAImage } from '../src/core/spriteAnalyzer';

const read = (f: string): RGBAImage => {
  const p = PNG.sync.read(fs.readFileSync(f));
  return { width: p.width, height: p.height, data: new Uint8ClampedArray(p.data) };
};
const poses = read('scripts/heroi-27-poses-original.png');
const salto = read('scripts/heroi-27-salto-original.png');
const opts = { joinRadius: 0, detectPortrait: false };
const anP = analyzeSheet(poses, opts);
const anS = analyzeSheet(salto, opts);

/** recorta um quadro só com os pixels dele (máscara do analisador) */
function cut(an: ReturnType<typeof analyzeSheet>, i: number): RGBAImage {
  const f = an.frames[i];
  const keep = new Set(an.groups.get(f.label) ?? [f.label]);
  const img = an.cleaned;
  const out = new Uint8ClampedArray(f.w * f.h * 4);
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      const p = (f.y + y) * img.width + f.x + x;
      if (!keep.has(an.labels[p])) continue;
      out.set(img.data.subarray(p * 4, p * 4 + 4), (y * f.w + x) * 4);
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

const k = anP.frames[0].h / anS.frames[0].h; // Ramon parado na mesma altura nas duas artes
const ground = Math.max(anS.frames[0].y + anS.frames[0].h, anS.frames[1].y + anS.frames[1].h);
const frames = anS.frames.map((_, i) => resize(cut(anS, i), k));
const lifts = anS.frames.map((f) => Math.max(0, ground - (f.y + f.h)) * k);

const gap = 60, pad = 70;
const rowH = Math.max(...frames.map((f) => f.height));
const rowW = frames.reduce((a, f) => a + f.width, 0) + pad * (frames.length - 1);
const W = Math.max(poses.width, rowW + 40), H = poses.height + gap + rowH + 20;
const sheet = new PNG({ width: W, height: H });
sheet.data.fill(0);
const blit = (img: RGBAImage, ox: number, oy: number) => {
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const s = (y * img.width + x) * 4;
      if (!img.data[s + 3]) continue;
      sheet.data.set(img.data.subarray(s, s + 4), ((oy + y) * W + ox + x) * 4);
    }
};
blit(poses, 0, 0);
let x = Math.floor((W - rowW) / 2);
const base = poses.height + gap + rowH;
for (const f of frames) { blit(f, x, base - f.height); x += f.width + pad; }
fs.writeFileSync('src/assets/sprites/heroi-27.png', PNG.sync.write(sheet));
console.log('escala', k.toFixed(3), 'folha', W, 'x', H);
console.log('subida em px da folha (quadros 8-15):', lifts.map((v) => Math.round(v)).join(', '));
