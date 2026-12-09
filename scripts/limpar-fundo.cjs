// Remove um fundo liso escuro (ligado às bordas) de uma folha de sprites sem transparência.
// Uso: node scripts/limpar-fundo.cjs entrada.png saida.png [limiar=22]
const sharp = require(process.env.SHARP_PATH || "sharp");
const [, , inp, out, lim = "22"] = process.argv;
(async () => {
  const { data, info } = await sharp(inp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, T = +lim;
  const dark = (i) => Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) <= T;
  const bg = new Uint8Array(W * H);
  const st = [];
  for (let x = 0; x < W; x++) st.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) st.push(y * W, y * W + W - 1);
  while (st.length) {
    const p = st.pop();
    if (bg[p] || !dark(p)) continue;
    bg[p] = 1;
    const x = p % W, y = (p / W) | 0;
    if (x > 0) st.push(p - 1);
    if (x < W - 1) st.push(p + 1);
    if (y > 0) st.push(p - W);
    if (y < H - 1) st.push(p + W);
  }
  // áreas escuras grandes presas dentro da figura (entre as pernas etc.) também são fundo
  const seen = new Uint8Array(W * H);
  for (let s0 = 0; s0 < W * H; s0++) {
    if (bg[s0] || seen[s0] || !dark(s0)) continue;
    const comp = [], q = [s0];
    seen[s0] = 1;
    while (q.length) {
      const p = q.pop();
      comp.push(p);
      const x = p % W, y = (p / W) | 0;
      for (const v of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1])
        if (v >= 0 && !seen[v] && !bg[v] && dark(v)) { seen[v] = 1; q.push(v); }
    }
    if (comp.length >= 300) for (const p of comp) bg[p] = 1;
  }
  let n = 0;
  for (let p = 0; p < W * H; p++) if (bg[p]) { data[p * 4 + 3] = 0; n++; }
  // borda suave: pixel de figura vizinho ao fundo e quase preto fica semitransparente
  for (let p = 0; p < W * H; p++) {
    if (bg[p]) continue;
    const x = p % W, y = (p / W) | 0;
    const viz = (x > 0 && bg[p - 1]) || (x < W - 1 && bg[p + 1]) || (y > 0 && bg[p - W]) || (y < H - 1 && bg[p + W]);
    if (viz) {
      const m = Math.max(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]);
      if (m < T * 2.2) data[p * 4 + 3] = Math.round(255 * Math.min(1, (m - T) / (T * 1.2)));
    }
  }
  await sharp(data, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9 }).toFile(out);
  console.log(`fundo removido: ${(100 * n / (W * H)).toFixed(1)}% dos pixels`);
})();
