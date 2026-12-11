/**
 * Sprite-sheet analyzer (pure, no DOM).
 *
 * Takes the RGBA pixels of a sheet and finds every sprite frame automatically:
 *  1. Cleans the alpha channel (or removes a flat background when the sheet has none).
 *  2. Finds connected blobs (with a small dilation so loose parts such as a "?",
 *     a thrown shield or a magic circle stay attached to their frame).
 *  3. Detects the portrait (a much taller blob, usually on the left) and keeps it apart.
 *  4. Groups frames in rows, sorts them, and computes a ground anchor for each one
 *     (alpha-weighted centre of the lowest band of pixels = feet / shadow).
 *  5. Packs everything into a uniform-cell atlas, bottom-centre aligned, so frames of
 *     different sizes animate without jumping and keep their original proportion.
 */

export interface RGBAImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DetectedFrame extends Rect {
  /** row index in the sheet (0 = top) */
  row: number;
  /** ground anchor, relative to the frame rect */
  anchorX: number;
  /** opaque pixel count */
  area: number;
  label: number;
}

export interface AnalyzeOptions {
  /** alpha below this is treated as empty (0-255) */
  alphaThreshold?: number;
  /** dilation radius in source pixels used to glue nearby parts together */
  joinRadius?: number;
  /** treat a blob taller than median * this factor as the portrait */
  portraitFactor?: number;
  /** alpha considered "solid" for connectivity (glows below this attach to what they touch) */
  solidThreshold?: number;
  /** when false, the tall portrait is kept as a regular frame */
  detectPortrait?: boolean;
  /** force background removal even when the sheet already has transparency */
  forceBackgroundRemoval?: boolean;
  /** Remove a matte preto de uma folha opaca sem clarear a arte. */
  preserveDarkForeground?: boolean;
  /** não partir quadros largos em dois (folhas com golpes largos, como as flechas de energia do Rarysson) */
  keepWide?: boolean;
}

export interface SheetAnalysis {
  frames: DetectedFrame[];
  portrait: Rect | null;
  rows: number;
  /** the cleaned image (alpha fixed, background removed) */
  cleaned: RGBAImage;
  /** label map (same size as image, 0 = empty) */
  labels: Int32Array;
  /** labels merged into each frame label */
  groups: Map<number, number[]>;
  backgroundRemoved: boolean;
}

export interface AtlasFrame {
  /** cell column / row inside the atlas */
  col: number;
  row: number;
  /** size of the opaque content inside the cell */
  w: number;
  h: number;
  /** sheet row this frame came from */
  sheetRow: number;
}

export interface SpriteAtlas {
  image: RGBAImage;
  cellW: number;
  cellH: number;
  cols: number;
  frames: AtlasFrame[];
  /** typical body height (px) used to scale the character to its target size */
  refHeight: number;
  /** quanto o atlas foi reduzido em relação à folha original (1 = tamanho original); ver shrinkAtlas */
  scale?: number;
  rows: number;
  portrait: RGBAImage | null;
  /** dominant saturated colour, used for powers / glow */
  themeColor: string;
}

const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Fraction of pixels that are (almost) fully transparent. */
export function transparencyRatio(img: RGBAImage): number {
  const { data } = img;
  let n = 0;
  const total = data.length / 4;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 10) n++;
  return n / total;
}

/**
 * Removes a flat background (typically white) connected to the image borders,
 * using colour-to-alpha so soft glows keep a translucent colour instead of a white halo.
 */
export function removeFlatBackground(img: RGBAImage, tolerance = 48, preserveForeground = false): void {
  const { width: w, height: h, data } = img;
  // background colour = median of border pixels
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  const push = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
  };
  for (let x = 0; x < w; x += 2) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y += 2) { push(0, y); push(w - 1, y); }
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1];
  const br = med(rs), bg = med(gs), bb = med(bs);

  const near = (i: number) =>
    Math.abs(data[i] - br) + Math.abs(data[i + 1] - bg) + Math.abs(data[i + 2] - bb) <= tolerance * 3;

  const visited = new Uint8Array(w * h);
  const stack: number[] = [];
  const seed = (x: number, y: number) => {
    const p = y * w + x;
    if (!visited[p] && near(p * 4)) { visited[p] = 1; stack.push(p); }
  };
  for (let x = 0; x < w; x++) { seed(x, 0); seed(x, h - 1); }
  for (let y = 0; y < h; y++) { seed(0, y); seed(w - 1, y); }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) seed(x - 1, y);
    if (x < w - 1) seed(x + 1, y);
    if (y > 0) seed(x, y - 1);
    if (y < h - 1) seed(x, y + 1);
  }
  // colour-to-alpha for every background-connected pixel
  for (let p = 0; p < w * h; p++) {
    if (!visited[p]) continue;
    const i = p * 4;
    if (preserveForeground) {
      data[i + 3] = 0;
      continue;
    }
    const dr = Math.abs(data[i] - br) / Math.max(1, br > 127 ? br : 255 - br);
    const dg = Math.abs(data[i + 1] - bg) / Math.max(1, bg > 127 ? bg : 255 - bg);
    const db = Math.abs(data[i + 2] - bb) / Math.max(1, bb > 127 ? bb : 255 - bb);
    const a = Math.min(1, Math.max(dr, dg, db));
    if (a < 0.04) {
      data[i + 3] = 0;
      continue;
    }
    data[i] = clampByte(br + (data[i] - br) / a);
    data[i + 1] = clampByte(bg + (data[i + 1] - bg) / a);
    data[i + 2] = clampByte(bb + (data[i + 2] - bb) / a);
    data[i + 3] = Math.round(a * 255);
  }
}

/** Removes near-invisible noise and makes nearly-opaque pixels fully opaque (crisp pixel art). */
export function cleanAlpha(img: RGBAImage, threshold: number): void {
  const { data } = img;
  for (let i = 3; i < data.length; i += 4) {
    const a = data[i];
    if (a < threshold) data[i] = 0;
    else if (a >= 235) data[i] = 255;
  }
}

/** Connected components on a downsampled + dilated mask. Returns a full-resolution label map. */
function labelBlobs(img: RGBAImage, threshold: number, joinRadius: number, scale: number, solid: number) {
  const { width: w, height: h, data } = img;
  const sw = Math.ceil(w / scale), sh = Math.ceil(h / scale);
  const small = new Uint8Array(sw * sh);
  for (let y = 0; y < h; y++) {
    const sy = (y / scale) | 0;
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] >= solid) small[sy * sw + ((x / scale) | 0)] = 1;
    }
  }
  // dilation (separable box, radius r in small-grid units)
  const r = Math.max(0, Math.round(joinRadius / scale));
  const tmp = new Uint8Array(sw * sh);
  const dil = new Uint8Array(sw * sh);
  for (let y = 0; y < sh; y++) {
    let run = 0;
    // horizontal: count of ones in window via prefix
    const row = y * sw;
    const pref = new Int32Array(sw + 1);
    for (let x = 0; x < sw; x++) pref[x + 1] = pref[x] + small[row + x];
    for (let x = 0; x < sw; x++) {
      const a = Math.max(0, x - r), b = Math.min(sw, x + r + 1);
      run = pref[b] - pref[a];
      tmp[row + x] = run > 0 ? 1 : 0;
    }
  }
  for (let x = 0; x < sw; x++) {
    const pref = new Int32Array(sh + 1);
    for (let y = 0; y < sh; y++) pref[y + 1] = pref[y] + tmp[y * sw + x];
    for (let y = 0; y < sh; y++) {
      const a = Math.max(0, y - r), b = Math.min(sh, y + r + 1);
      dil[y * sw + x] = pref[b] - pref[a] > 0 ? 1 : 0;
    }
  }
  // flood-fill labelling on the small grid
  const smallLabels = new Int32Array(sw * sh);
  let next = 0;
  const stack: number[] = [];
  for (let p = 0; p < sw * sh; p++) {
    if (!dil[p] || smallLabels[p]) continue;
    next++;
    smallLabels[p] = next;
    stack.push(p);
    while (stack.length) {
      const q = stack.pop()!;
      const x = q % sw, y = (q / sw) | 0;
      const nb = [x > 0 ? q - 1 : -1, x < sw - 1 ? q + 1 : -1, y > 0 ? q - sw : -1, y < sh - 1 ? q + sw : -1];
      for (const n of nb) {
        if (n >= 0 && dil[n] && !smallLabels[n]) {
          smallLabels[n] = next;
          stack.push(n);
        }
      }
    }
  }
  // back to full resolution: solid pixels take the label of their (dilated) blob
  const labels = new Int32Array(w * h);
  const queue = new Int32Array(w * h);
  let qh = 0, qt = 0;
  for (let y = 0; y < h; y++) {
    const sy = (y / scale) | 0;
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (data[p * 4 + 3] >= solid) {
        labels[p] = smallLabels[sy * sw + ((x / scale) | 0)];
        if (labels[p]) queue[qt++] = p;
      }
    }
  }
  // translucent pixels (glows, motion trails, magic circles) join the solid blob they touch
  while (qh < qt) {
    const p = queue[qh++];
    const x = p % w, y = (p / w) | 0, l = labels[p];
    const nb0 = x > 0 ? p - 1 : -1, nb1 = x < w - 1 ? p + 1 : -1, nb2 = y > 0 ? p - w : -1, nb3 = y < h - 1 ? p + w : -1;
    for (const n of [nb0, nb1, nb2, nb3]) {
      if (n >= 0 && !labels[n] && data[n * 4 + 3] >= threshold) {
        labels[n] = l;
        queue[qt++] = n;
      }
    }
  }
  return { labels, count: next };
}

interface Blob extends Rect {
  label: number;
  area: number;
  members: number[];
}

function rectGap(a: Rect, b: Rect): number {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.hypot(dx, dy);
}

function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

const median = (v: number[]) => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  return s[s.length >> 1];
};

export function analyzeSheet(source: RGBAImage, opts: AnalyzeOptions = {}): SheetAnalysis {
  const threshold = opts.alphaThreshold ?? 24;
  const joinRadius = opts.joinRadius ?? 0;
  const portraitFactor = opts.portraitFactor ?? 1.35;

  const cleaned: RGBAImage = {
    width: source.width,
    height: source.height,
    data: new Uint8ClampedArray(source.data),
  };
  let backgroundRemoved = false;
  if (opts.forceBackgroundRemoval || transparencyRatio(cleaned) < 0.02) {
    removeFlatBackground(cleaned, opts.preserveDarkForeground ? 12 : 48, opts.preserveDarkForeground);
    backgroundRemoved = true;
  }
  cleanAlpha(cleaned, threshold);

  const { width: w } = cleaned;
  const scale = cleaned.width * cleaned.height > 4_000_000 ? 3 : 2;
  const { labels, count } = labelBlobs(cleaned, threshold, joinRadius, scale, opts.solidThreshold ?? 200);

  // bounding boxes + areas
  const minX = new Int32Array(count + 1).fill(1 << 30), minY = new Int32Array(count + 1).fill(1 << 30);
  const maxX = new Int32Array(count + 1).fill(-1), maxY = new Int32Array(count + 1).fill(-1);
  const area = new Int32Array(count + 1);
  for (let p = 0; p < labels.length; p++) {
    const l = labels[p];
    if (!l) continue;
    const x = p % w, y = (p / w) | 0;
    area[l]++;
    if (x < minX[l]) minX[l] = x;
    if (x > maxX[l]) maxX[l] = x;
    if (y < minY[l]) minY[l] = y;
    if (y > maxY[l]) maxY[l] = y;
  }
  let blobs: Blob[] = [];
  let maxArea = 0;
  for (let l = 1; l <= count; l++) if (area[l] > maxArea) maxArea = area[l];
  const all: Blob[] = [];
  for (let l = 1; l <= count; l++) {
    if (!area[l]) continue;
    all.push({ label: l, area: area[l], members: [l], x: minX[l], y: minY[l], w: maxX[l] - minX[l] + 1, h: maxY[l] - minY[l] + 1 });
  }

  // real frames vs fragments (a "?" bubble, light rays, a flying shield, scenery under the feet...)
  const refArea = median(all.filter((b) => b.area >= maxArea * 0.08).map((b) => b.area));
  const bigArea = refArea * 0.35;
  const bigH = median(all.filter((b) => b.area >= bigArea).map((b) => b.h));
  // a frame lying down (knocked out on the floor) is low but long: as wide as a standing frame is tall
  const big = all.filter((b) => b.area >= bigArea && (b.h >= bigH * 0.55 || (b.w >= bigH * 1.1 && b.h >= bigH * 0.35)));
  const small = all.filter((b) => !big.includes(b)).sort((a, b) => b.area - a.area);
  for (const s of small) {
    let best: Blob | null = null;
    let bestD = Infinity;
    const scy = s.y + s.h / 2;
    for (const b of big) {
      // must share the vertical band of the frame (same row)
      if (scy < b.y - b.h * 0.25 || scy > b.y + b.h * 1.1) continue;
      const d = rectGap(s, b);
      if (d < bestD) { bestD = d; best = b; }
    }
    const limit = best ? Math.max(30, Math.min(Math.max(best.w, best.h) * 0.6, s.area > refArea * 0.02 ? 1e9 : 60)) : 0;
    if (best && bestD < limit) {
      Object.assign(best, union(best, s));
      best.area += s.area;
      best.members.push(...s.members);
    }
  }
  blobs = big;

  // split blobs made of several touching frames (glows / magic circles bridging neighbours)
  if (!opts.keepWide) {
    const mw = median(blobs.map((b) => b.w));
    const nextLabel = { v: count + 1 };
    const out: Blob[] = [];
    const queue = [...blobs];
    while (queue.length) {
      const b = queue.shift()!;
      const mh = median(blobs.map((q) => q.h));
      // a low, long blob is one frame lying down (knocked out), not frames touching side by side
      if (b.w > mw * 2.2 && b.h < mh * 1.3 && b.h >= mh * 0.75) {
        const parts = splitBySeam(cleaned, labels, b, mw, nextLabel);
        if (parts) { queue.unshift(...parts); continue; }
      }
      out.push(b);
    }
    blobs = out;
  }

  // portrait = much taller than the rest
  let portrait: Rect | null = null;
  if (blobs.length >= 3 && opts.detectPortrait !== false) {
    const mh = median(blobs.map((b) => b.h));
    const tall = blobs.filter((b) => b.h > mh * portraitFactor).sort((a, b) => b.h - a.h);
    // several tall blobs (standing frames next to crouching ones): the portrait still stands out, at least 1.8× the next one
    if (tall.length === 1 || (tall.length > 1 && tall[0].h > tall[1].h * 1.8)) {
      const p = tall[0];
      portrait = { x: p.x, y: p.y, w: p.w, h: p.h };
      blobs = blobs.filter((b) => b !== p);
    }
  }

  // rows
  blobs.sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  const mh = median(blobs.map((b) => b.h)) || 1;
  const rows: Blob[][] = [];
  for (const b of blobs) {
    const cy = b.y + b.h;
    const row = rows.find((r) => Math.abs(median(r.map((q) => q.y + q.h)) - cy) < mh * 0.5);
    if (row) row.push(b);
    else rows.push([b]);
  }
  rows.sort((a, b) => median(a.map((q) => q.y)) - median(b.map((q) => q.y)));

  const groups = new Map<number, number[]>();
  const frames: DetectedFrame[] = [];
  rows.forEach((row, ri) => {
    row.sort((a, b) => a.x - b.x);
    for (const b of row) {
      groups.set(b.label, b.members);
      frames.push({
        x: b.x, y: b.y, w: b.w, h: b.h, row: ri, area: b.area, label: b.label,
        anchorX: groundAnchor(cleaned, labels, b, threshold),
      });
    }
  });

  return { frames, portrait, rows: rows.length, cleaned, labels, groups, backgroundRemoved };
}

/**
 * Cuts a blob in two along the cheapest top-to-bottom path (dynamic programming),
 * preferring transparent and translucent pixels so glows are cut instead of bodies.
 */
function splitBySeam(img: RGBAImage, labels: Int32Array, b: Blob, mw: number, nextLabel: { v: number }): Blob[] | null {
  const { width: w, data } = img;
  const set = new Set(b.members);
  const xa = Math.round(b.x + mw * 0.7), xb = Math.round(b.x + b.w - mw * 0.7);
  if (xb - xa < 4) return null;
  const W = xb - xa + 1, H = b.h;
  const cost = new Float64Array(W * H);
  const from = new Int8Array(W * H);
  const pix = (x: number, y: number) => {
    const p = (b.y + y) * w + x;
    if (!set.has(labels[p])) return 0;
    const a = data[p * 4 + 3];
    return a >= 200 ? 25 : a / 255;
  };
  for (let x = 0; x < W; x++) cost[x] = pix(xa + x, 0);
  for (let y = 1; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let best = Infinity, bd = 0;
      for (let d = -2; d <= 2; d++) {
        const px = x + d;
        if (px < 0 || px >= W) continue;
        const c = cost[(y - 1) * W + px] + Math.abs(d) * 0.02;
        if (c < best) { best = c; bd = d; }
      }
      cost[y * W + x] = best + pix(xa + x, y);
      from[y * W + x] = bd;
    }
  }
  let bx = 0;
  for (let x = 1; x < W; x++) if (cost[(H - 1) * W + x] < cost[(H - 1) * W + bx]) bx = x;
  const seam = new Int32Array(H);
  for (let y = H - 1; y >= 0; y--) {
    seam[y] = xa + bx;
    bx += from[y * W + bx];
  }
  const la = nextLabel.v++, lb = nextLabel.v++;
  const mk = (l: number): Blob => ({ label: l, members: [l], area: 0, x: 1 << 30, y: 1 << 30, w: 0, h: 0 });
  const A = mk(la), B = mk(lb);
  const ext = { ax1: -1, ay1: -1, bx1: -1, by1: -1 };
  for (let y = 0; y < H; y++) {
    for (let x = b.x; x < b.x + b.w; x++) {
      const p = (b.y + y) * w + x;
      if (!set.has(labels[p])) continue;
      const left = x <= seam[y];
      labels[p] = left ? la : lb;
      const t = left ? A : B;
      t.area++;
      if (x < t.x) t.x = x;
      if (b.y + y < t.y) t.y = b.y + y;
      if (left) { ext.ax1 = Math.max(ext.ax1, x); ext.ay1 = Math.max(ext.ay1, b.y + y); }
      else { ext.bx1 = Math.max(ext.bx1, x); ext.by1 = Math.max(ext.by1, b.y + y); }
    }
  }
  if (!A.area || !B.area) return null;
  A.w = ext.ax1 - A.x + 1; A.h = ext.ay1 - A.y + 1;
  B.w = ext.bx1 - B.x + 1; B.h = ext.by1 - B.y + 1;
  return [A, B];
}

/** Alpha-weighted x centre of the lowest 12% of the frame (feet + shadow). */
function groundAnchor(img: RGBAImage, labels: Int32Array, b: Blob, threshold: number): number {
  const { width: w, data } = img;
  const set = new Set(b.members);
  const y0 = b.y + Math.floor(b.h * 0.88);
  let sum = 0, wsum = 0;
  for (let y = y0; y < b.y + b.h; y++) {
    for (let x = b.x; x < b.x + b.w; x++) {
      const p = y * w + x;
      if (!set.has(labels[p])) continue;
      const a = data[p * 4 + 3];
      if (a < threshold) continue;
      sum += (x - b.x) * a;
      wsum += a;
    }
  }
  return wsum ? sum / wsum : b.w / 2;
}

/** Copies only the pixels that belong to a frame (other frames' overlapping parts are left out). */
function copyFrame(src: RGBAImage, labels: Int32Array, f: DetectedFrame, members: number[], dst: RGBAImage, dx: number, dy: number) {
  const set = new Set(members);
  const { width: sw, data: s } = src;
  const { width: dw, data: d } = dst;
  for (let y = 0; y < f.h; y++) {
    for (let x = 0; x < f.w; x++) {
      const sp = (f.y + y) * sw + (f.x + x);
      if (!set.has(labels[sp])) continue;
      const tx = dx + x, ty = dy + y;
      if (tx < 0 || ty < 0 || tx >= dw || ty >= dst.height) continue;
      const di = (ty * dw + tx) * 4, si = sp * 4;
      d[di] = s[si]; d[di + 1] = s[si + 1]; d[di + 2] = s[si + 2]; d[di + 3] = s[si + 3];
    }
  }
}

function cropRect(src: RGBAImage, r: Rect): RGBAImage {
  const out: RGBAImage = { width: r.w, height: r.h, data: new Uint8ClampedArray(r.w * r.h * 4) };
  for (let y = 0; y < r.h; y++) {
    const si = ((r.y + y) * src.width + r.x) * 4;
    out.data.set(src.data.subarray(si, si + r.w * 4), y * r.w * 4);
  }
  return out;
}

/** Dominant saturated hue of the frames, as a CSS colour. */
export function themeColorOf(img: RGBAImage): string {
  const bins = new Float64Array(36);
  const acc: [number, number, number][] = Array.from({ length: 36 }, () => [0, 0, 0]);
  const { data } = img;
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] < 200) continue;
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = mx === 0 ? 0 : (mx - mn) / mx;
    if (sat < 0.45 || mx < 0.35) continue;
    let hue = 0;
    if (mx === r) hue = ((g - b) / (mx - mn)) % 6;
    else if (mx === g) hue = (b - r) / (mx - mn) + 2;
    else hue = (r - g) / (mx - mn) + 4;
    hue = (hue * 60 + 360) % 360;
    // skin tones are frequent but not a "power" colour: weigh them down
    const skin = hue > 15 && hue < 40 && sat < 0.6 ? 0.25 : 1;
    const k = Math.floor(hue / 10);
    const wgt = sat * mx * skin;
    bins[k] += wgt;
    acc[k][0] += data[i] * wgt; acc[k][1] += data[i + 1] * wgt; acc[k][2] += data[i + 2] * wgt;
  }
  let best = 0;
  for (let k = 1; k < 36; k++) if (bins[k] > bins[best]) best = k;
  if (!bins[best]) return '#4fd8ff';
  const [r, g, b] = acc[best].map((v) => Math.round(v / bins[best]));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function buildAtlas(an: SheetAnalysis, maxCols = 6): SpriteAtlas {
  const pad = 4;
  const { frames } = an;
  if (!frames.length) throw new Error('Nenhum quadro de sprite encontrado nesta imagem.');
  let half = 0, cellContentH = 0;
  for (const f of frames) {
    half = Math.max(half, f.anchorX, f.w - f.anchorX);
    cellContentH = Math.max(cellContentH, f.h);
  }
  const cellW = Math.ceil(half * 2) + pad * 2;
  const cellH = cellContentH + pad * 2;
  const cols = Math.min(maxCols, frames.length);
  const rows = Math.ceil(frames.length / cols);
  const image: RGBAImage = { width: cellW * cols, height: cellH * rows, data: new Uint8ClampedArray(cellW * cols * cellH * rows * 4) };
  const out: AtlasFrame[] = [];
  frames.forEach((f, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const dx = col * cellW + Math.round(cellW / 2 - f.anchorX);
    const dy = row * cellH + (cellH - pad - f.h);
    copyFrame(an.cleaned, an.labels, f, an.groups.get(f.label) ?? [f.label], image, dx, dy);
    out.push({ col, row, w: f.w, h: f.h, sheetRow: f.row });
  });
  // reference height: typical frame of the first row (the "idle" stance)
  const firstRow = frames.filter((f) => f.row === 0).map((f) => f.h);
  const refHeight = median(firstRow.length ? firstRow : frames.map((f) => f.h));
  return {
    image,
    cellW,
    cellH,
    cols,
    frames: out,
    refHeight,
    rows: an.rows,
    portrait: an.portrait ? cropRect(an.cleaned, an.portrait) : null,
    themeColor: themeColorOf(image),
  };
}
