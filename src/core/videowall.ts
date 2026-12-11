import type { VideoWallConfig } from '../config/types';

export interface Tile {
  /** rectangle on the output (CSS px) */
  x: number;
  y: number;
  w: number;
  h: number;
  /** where this tile's top-left corner sits inside the virtual canvas */
  vx: number;
  vy: number;
}

export interface Band {
  /** centre and half-width, in scene units */
  center: number;
  half: number;
}

export interface WallLayout {
  scale: number;
  /** scene offset inside the virtual canvas */
  sceneX: number;
  sceneY: number;
  tiles: Tile[];
  compensated: boolean;
  seamsX: Band[];
  seamsY: Band[];
}

/**
 * Bezel compensation: the content is laid out on a "virtual" canvas that includes the
 * physical gaps between screens, and each screen shows only its own part of it.
 * Content behind a bezel is hidden, so straight lines continue correctly across screens.
 */
export function computeWallLayout(viewW: number, viewH: number, sceneW: number, sceneH: number, cfg: VideoWallConfig): WallLayout {
  const cols = Math.max(1, Math.round(cfg.cols));
  const rows = Math.max(1, Math.round(cfg.rows));
  const bx = cols > 1 ? Math.max(0, cfg.bezelX) : 0;
  const by = rows > 1 ? Math.max(0, cfg.bezelY) : 0;
  const tileW = viewW / cols;
  const tileH = viewH / rows;
  const virtW = viewW + bx * (cols - 1);
  const virtH = viewH + by * (rows - 1);
  const scale = cfg.fit === 'cover' ? Math.max(virtW / sceneW, virtH / sceneH) : Math.min(virtW / sceneW, virtH / sceneH);
  const sceneX = (virtW - sceneW * scale) / 2;
  const sceneY = (virtH - sceneH * scale) / 2;
  const compensated = bx > 0 || by > 0;

  const tiles: Tile[] = [];
  if (!compensated) {
    tiles.push({ x: 0, y: 0, w: viewW, h: viewH, vx: 0, vy: 0 });
  } else {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        tiles.push({ x: c * tileW, y: r * tileH, w: tileW, h: tileH, vx: c * (tileW + bx), vy: r * (tileH + by) });
      }
    }
  }

  const seamsX: Band[] = [];
  for (let c = 1; c < cols; c++) {
    const v0 = c * tileW + (c - 1) * bx; // hidden strip [v0, v0 + bx]
    seamsX.push({ center: (v0 + bx / 2 - sceneX) / scale, half: bx / 2 / scale + (cfg.safeMarginX ?? cfg.safeMargin) });
  }
  const seamsY: Band[] = [];
  for (let r = 1; r < rows; r++) {
    const v0 = r * tileH + (r - 1) * by;
    seamsY.push({ center: (v0 + by / 2 - sceneY) / scale, half: by / 2 / scale + cfg.safeMargin });
  }
  return { scale, sceneX, sceneY, tiles, compensated, seamsX, seamsY };
}

/** Moves a horizontal span [x, x+w] out of any seam band (keeps it as close as possible). */
export function avoidSeams(x: number, w: number, seams: Band[], min = 0, max = Infinity): number {
  let nx = x;
  for (let pass = 0; pass < 3; pass++) {
    for (const s of seams) {
      const a = s.center - s.half, b = s.center + s.half;
      if (nx < b && nx + w > a) {
        const left = a - w; // move entirely to the left of the band
        const right = b; // or entirely to the right
        nx = Math.abs(left - nx) <= Math.abs(right - nx) ? left : right;
      }
    }
  }
  return Math.min(Math.max(nx, min), max - w);
}
