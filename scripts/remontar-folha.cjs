// Detecta cada figura de uma folha (já com fundo transparente), junta pedaços soltos
// (garras, faíscas) à figura mais próxima e monta uma folha nova em grade, com folga entre os quadros.
// Uso: node scripts/remontar-folha.cjs entrada.png saida.png "x0,y0,x1,y1" (região a ignorar, ex.: retrato)
const sharp = require(process.env.SHARP_PATH || "sharp");
const [, , inp, out, ignora = ""] = process.argv;
(async () => {
  const { data, info } = await sharp(inp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const ig = ignora ? ignora.split(",").map(Number) : null;
  const solid = new Uint8Array(W * H);
  for (let p = 0; p < W * H; p++) {
    const x = p % W, y = (p / W) | 0;
    if (ig && x >= ig[0] && x < ig[2] && y >= ig[1] && y < ig[3]) { data[p * 4 + 3] = 0; continue; }
    if (data[p * 4 + 3] > 40) solid[p] = 1;
  }
  const lab = new Int32Array(W * H).fill(-1);
  const comps = [];
  for (let s = 0; s < W * H; s++) {
    if (!solid[s] || lab[s] >= 0) continue;
    const c = { x0: W, y0: H, x1: 0, y1: 0, n: 0 }, q = [s];
    lab[s] = comps.length;
    while (q.length) {
      const p = q.pop(), x = p % W, y = (p / W) | 0;
      c.n++; c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const v = ny * W + nx;
        if (solid[v] && lab[v] < 0) { lab[v] = comps.length; q.push(v); }
      }
    }
    comps.push(c);
  }
  const big = comps.filter((c) => c.n > 6000);
  for (const c of comps) {
    if (c.n > 6000 || c.n < 15) continue;
    const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
    let best = null, bd = Infinity;
    for (const b of big) {
      const dx = Math.max(b.x0 - cx, 0, cx - b.x1), dy = Math.max(b.y0 - cy, 0, cy - b.y1);
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = b; }
    }
    if (best && bd < 160 * 160) { best.x0 = Math.min(best.x0, c.x0); best.x1 = Math.max(best.x1, c.x1); best.y0 = Math.min(best.y0, c.y0); best.y1 = Math.max(best.y1, c.y1); }
  }
  // linhas: agrupa pela base (pés)
  big.sort((a, b) => a.y1 - b.y1);
  const rows = [];
  for (const b of big) {
    const r = rows.find((r) => Math.abs(r.base - b.y1) < 90);
    if (r) { r.items.push(b); r.base = Math.max(r.base, b.y1); } else rows.push({ base: b.y1, items: [b] });
  }
  rows.forEach((r) => r.items.sort((a, b) => a.x0 - b.x0));
  const GAP = 70;
  const cellH = Math.max(...big.map((b) => b.y1 - b.y0 + 1));
  const rowW = rows.map((r) => r.items.reduce((s, b) => s + (b.x1 - b.x0 + 1) + GAP, GAP));
  const OW = Math.max(...rowW), OH = rows.length * (cellH + GAP) + GAP;
  const comp = [];
  let y = GAP, idx = 0;
  for (const r of rows) {
    let x = GAP;
    const linha = [];
    for (const b of r.items) {
      const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1;
      const buf = await sharp(data, { raw: { width: W, height: H, channels: 4 } }).extract({ left: b.x0, top: b.y0, width: w, height: h }).png().toBuffer();
      comp.push({ input: buf, left: x, top: y + cellH - h });
      linha.push(`${idx++}:${w}x${h}`);
      x += w + GAP;
    }
    console.log("linha", linha.join(" "));
    y += cellH + GAP;
  }
  await sharp({ create: { width: OW, height: OH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comp).png({ compressionLevel: 9 }).toFile(out);
  console.log(out, OW + "x" + OH);
})();
