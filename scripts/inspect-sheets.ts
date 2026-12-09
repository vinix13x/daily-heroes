import { PNG } from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';
import { analyzeSheet, buildAtlas, type RGBAImage } from '../src/core/spriteAnalyzer';

const dir = path.resolve('src/assets/sprites');
const out = process.argv[2] ?? '/tmp/sheets';
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.png')).sort()) {
  const png = PNG.sync.read(fs.readFileSync(path.join(dir, f)));
  const img: RGBAImage = { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) };
  const t0 = performance.now();
  const an = analyzeSheet(img);
  const atlas = buildAtlas(an);
  const ms = (performance.now() - t0).toFixed(0);
  console.log(`${f}: portrait=${JSON.stringify(an.portrait)} ${an.frames.length} frames, rows=${an.rows}, portrait=${an.portrait ? 'yes' : 'no'}, cell=${atlas.cellW}x${atlas.cellH}, ref=${atlas.refHeight}, color=${atlas.themeColor}, ${ms}ms`);
  console.log('   ', an.frames.map((q) => `r${q.row}[${q.x},${q.y} ${q.w}x${q.h}]`).join(' '));
  // atlas over a checker background so transparency is visible
  const a = atlas.image;
  const o = new PNG({ width: a.width, height: a.height });
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    const i = (y * a.width + x) * 4;
    const al = a.data[i + 3] / 255;
    const bg = ((x >> 4) + (y >> 4)) & 1 ? 70 : 40;
    const border = x % atlas.cellW === 0 || y % atlas.cellH === 0;
    o.data[i] = border ? 255 : a.data[i] * al + bg * (1 - al);
    o.data[i + 1] = border ? 0 : a.data[i + 1] * al + bg * (1 - al);
    o.data[i + 2] = border ? 255 : a.data[i + 2] * al + bg * (1 - al);
    o.data[i + 3] = 255;
  }
  fs.writeFileSync(path.join(out, f.replace('.png', '-atlas.png')), PNG.sync.write(o));
}
