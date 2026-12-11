// Folha do Fabrício (heroi-36), sem o retrato e com todos os quadros na mesma escala do quadro parado.
// Na arte original a 2ª linha (corrida e voo, quadros 5–10) foi desenhada ~16% menor que a 1ª (a bandana mede ~70 px
// contra ~88 px): esses quadros são ampliados por ESCALA_LINHA2. A levitação com raios entra numa linha nova, na escala em
// que o quadro parado dela fica da altura do quadro 0; os círculos mágicos também, em outra linha.
//
// Uso: npx tsx scripts/montar-heroi-36.ts
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { analyzeSheet, type RGBAImage, type SheetAnalysis } from '../src/core/spriteAnalyzer';

const POSES = 'scripts/heroi-36-poses-original.png';
const RAIOS = 'scripts/heroi-36-raios-original.png';
// círculos mágicos: cópia da arte com os quadros 5–8 afastados 120 px, para o círculo da mão do 4º não ir para o 5º
const CIRCULOS = 'scripts/heroi-36-circulos-separada.png';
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
const anC = analyzeSheet(read(CIRCULOS), { joinRadius: 0, detectPortrait: false });
if (anP.frames.length !== 11 || anR.frames.length !== 8 || anC.frames.length !== 8)
  throw new Error(`quadros inesperados: ${anP.frames.length} + ${anR.frames.length} + ${anC.frames.length}`);
const kRaios = anP.frames[0].h / anR.frames[0].h;
const kCirculos = anP.frames[0].h / anC.frames[0].h;

/**
 * Diminui o cabelo: tudo o que está acima da bandana (na faixa de colunas da cabeça) é encolhido por `s`, ancorado na
 * borda de cima da bandana, coluna a coluna (a cabeça pode estar inclinada). Amostragem pelo vizinho mais próximo, para
 * manter os pixels do desenho. Devolve o quadro sem as linhas vazias que sobram em cima.
 */
function encolherCabelo(img: RGBAImage, s: number, nome: string): RGBAImage {
  const { width: w, height: h, data } = img;
  const px = (x: number, y: number) => (y * w + x) * 4;
  // bandana: maior mancha conexa de azul-marinho na metade de cima (o brilho dos raios e dos círculos é mais claro e
  // fica solto, fora dessa mancha)
  const navy = (x: number, y: number) => {
    const i = px(x, y);
    const r = data[i], g = data[i + 1], b = data[i + 2];
    return data[i + 3] > 200 && r < 80 && g < 120 && b > 90 && b - r > 50 && b < 215;
  };
  const yLim = Math.floor(h * 0.3);
  const lab = new Int32Array(w * yLim);
  let best: [number, number][] = [];
  for (let y = 0; y < yLim; y++)
    for (let x = 0; x < w; x++) {
      if (lab[y * w + x] || !navy(x, y)) continue;
      const comp: [number, number][] = [];
      const st: [number, number][] = [[x, y]];
      lab[y * w + x] = 1;
      while (st.length) {
        const [cx, cy] = st.pop()!;
        comp.push([cx, cy]);
        for (let dy = -6; dy <= 6; dy++)
          for (let dx = -6; dx <= 6; dx++) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= yLim || lab[ny * w + nx] || !navy(nx, ny)) continue;
            lab[ny * w + nx] = 1;
            st.push([nx, ny]);
          }
      }
      if (comp.length > best.length) best = comp;
    }
  if (best.length < 40) throw new Error(`${nome}: bandana não encontrada`);
  const xs = best.map((p) => p[0]).sort((a, b) => a - b);
  const bx0 = xs[Math.floor(xs.length * 0.03)], bx1 = xs[Math.floor(xs.length * 0.97)];
  // borda de cima da bandana como uma reta (a cabeça pode estar inclinada): mínimos quadrados sobre o topo de cada coluna
  const topo = new Map<number, number>();
  for (const [x, y] of best) if (x >= bx0 && x <= bx1) topo.set(x, Math.min(topo.get(x) ?? Infinity, y));
  const pts = [...topo.entries()];
  const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const sxx = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0), sxy = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0);
  const inc = Math.max(-0.4, Math.min(0.4, sxx ? sxy / sxx : 0));
  const linha = (x: number) => my + inc * (x - mx) - 1;
  // faixa do cabelo: pixels marrons acima da reta, perto da bandana
  const bw = bx1 - bx0;
  const ax = (bx0 + bx1) / 2;
  const meia = Math.max(bw * 2.2, 80);
  let xMin = w, xMax = -1;
  for (let y = 0; y < yLim; y++)
    for (let x = Math.max(0, Math.floor(ax - meia)); x <= Math.min(w - 1, Math.ceil(ax + meia)); x++) {
      if (y >= linha(x)) continue;
      const i = px(x, y);
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (data[i + 3] > 200 && r > g && g >= b && r - b > 20 && r < 200) { xMin = Math.min(xMin, x); xMax = Math.max(xMax, x); }
    }
  if (xMax < 0) throw new Error(`${nome}: cabelo não encontrado`);
  xMin = Math.max(0, xMin - 12); xMax = Math.min(w - 1, xMax + 12);
  const naRegiao = (x: number, y: number) => x >= xMin && x <= xMax && y >= 0 && y < linha(x);
  const out = new Uint8ClampedArray(data);
  for (let y = 0; y < h; y++) for (let x = xMin; x <= xMax; x++) if (naRegiao(x, y)) out.fill(0, px(x, y), px(x, y) + 4);
  for (let y = 0; y < h; y++)
    for (let x = xMin; x <= xMax; x++) {
      if (!naRegiao(x, y)) continue;
      // só a altura: a largura fica igual, para o cabelo continuar liso nas laterais (que descem ao lado da bandana)
      const sx = x;
      const sy = Math.round(linha(sx) - (linha(x) - y) / s);
      if (!naRegiao(sx, sy)) continue;
      const i = px(sx, sy);
      if (data[i + 3]) out.set(data.subarray(i, i + 4), px(x, y));
    }
  // corta as linhas vazias de cima
  let y0 = 0;
  while (y0 < h - 1 && !Array.from({ length: w }, (_, x) => out[px(x, y0) + 3]).some((a) => a > 0)) y0++;
  return { width: w, height: h - y0, data: out.slice(y0 * w * 4) };
}

const CABELO = 0.7; // fração da altura original do cabelo acima da bandana (pedido de 11/12: cabelo menor)
const rows: RGBAImage[][] = [
  [0, 1, 2, 3, 4].map((i) => cut(anP, i)),
  [5, 6, 7, 8, 9, 10].map((i) => resize(cut(anP, i), ESCALA_LINHA2)),
  anR.frames.map((_, i) => resize(cut(anR, i), kRaios)),
  anC.frames.map((_, i) => resize(cut(anC, i), kCirculos)),
].map((r, ri) => r.map((f, i) => encolherCabelo(f, CABELO, `linha ${ri + 1}, quadro ${i + 1}`)));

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
console.log(`folha ${W}x${H}: quadros 0–4 escala 1, 5–10 escala ${ESCALA_LINHA2}, 11–18 escala ${kRaios.toFixed(3)}, 19–26 escala ${kCirculos.toFixed(3)}`);
