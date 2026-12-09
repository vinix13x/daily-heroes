import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import type { Band, WallLayout } from '../core/videowall';

export const WallContext = createContext<WallLayout | null>(null);
export const useWall = () => useContext(WallContext);

/** Width of one glyph of the pixel font, as a fraction of the font size (measured once the font loads). */
let glyph = 1;
export function measureGlyph() {
  try {
    const c = document.createElement('canvas').getContext('2d')!;
    c.font = '100px "Press Start 2P"';
    const w = c.measureText('0000000000').width / 1000;
    if (w > 0.5 && w < 1.5) glyph = w;
  } catch {
    /* keep default */
  }
}
export const textWidth = (text: string, fontSize: number, letterSpacingEm = 0) =>
  [...text].length * fontSize * (glyph + letterSpacingEm) - fontSize * letterSpacingEm;

function bandAcross(seams: Band[], a: number, b: number): Band | null {
  for (const s of seams) if (a < s.center + s.half && b > s.center - s.half) return s;
  return null;
}

interface SeamLineProps {
  text: string;
  /** horizontal centre in scene units */
  cx: number;
  /** top in scene units */
  y: number;
  fontSize: number;
  letterSpacing?: number;
  /** how a line may be split when it crosses a screen division */
  split?: 'words' | 'chars';
  className?: string;
  style?: CSSProperties;
  /** maximum width of each half (scene units): the font shrinks to respect it */
  maxHalf?: number;
}

/**
 * A single line of pixel text that never sits on a videowall division:
 * when it would cross one, it is split (between words, or between characters for the
 * clock) and each half is pushed to its own side of the bezel.
 */
export function SeamLine({ text, cx, y, fontSize: fs0, letterSpacing = 0, split = 'words', className, style, maxHalf }: SeamLineProps) {
  const wall = useWall();
  let fontSize = fs0;
  if (maxHalf) fontSize = Math.min(fontSize, Math.floor((maxHalf * 2) / Math.max(1, textWidth(text, 1, letterSpacing))));
  const W = textWidth(text, fontSize, letterSpacing);
  const band = wall ? bandAcross(wall.seamsX, cx - W / 2, cx + W / 2) : null;
  const base: CSSProperties = { position: 'absolute', top: y + (fs0 - fontSize) / 2, fontSize, letterSpacing: `${letterSpacing}em`, whiteSpace: 'pre', lineHeight: 1, ...style };
  if (!band) {
    return (
      <span className={className} style={{ ...base, left: cx - W / 2 }}>
        {text}
      </span>
    );
  }
  const chars = [...text];
  const candidates: number[] = [];
  if (split === 'words') chars.forEach((c, i) => c === ' ' && candidates.push(i));
  else for (let i = 1; i < chars.length; i++) candidates.push(i);
  if (!candidates.length) {
    // a single word: move it entirely to the closest side
    const left = band.center - band.half - W;
    const right = band.center + band.half;
    const x = Math.abs(left - (cx - W / 2)) < Math.abs(right - (cx - W / 2)) ? left : right;
    return (
      <span className={className} style={{ ...base, left: x }}>
        {text}
      </span>
    );
  }
  let best = candidates[0];
  let bestD = Infinity;
  for (const i of candidates) {
    const l = chars.slice(0, i).join('').trimEnd();
    const r = chars.slice(i).join('').trimStart();
    const d = Math.abs(textWidth(l, fontSize, letterSpacing) - textWidth(r, fontSize, letterSpacing));
    if (d < bestD) { bestD = d; best = i; }
  }
  const leftText = chars.slice(0, best).join('').trimEnd();
  const rightText = chars.slice(best).join('').trimStart();
  if (maxHalf) {
    const widest = Math.max(textWidth(leftText, 1, letterSpacing), textWidth(rightText, 1, letterSpacing));
    fontSize = Math.min(fontSize, Math.floor((maxHalf - band.half) / widest));
    base.fontSize = fontSize;
    base.top = y + (fs0 - fontSize) / 2;
  }
  const lw = textWidth(leftText, fontSize, letterSpacing);
  return (
    <>
      <span className={className} style={{ ...base, left: band.center - band.half - lw }}>
        {leftText}
      </span>
      <span className={className} style={{ ...base, left: band.center + band.half }}>
        {rightText}
      </span>
    </>
  );
}

/** Two blocks laid out on either side of the central division (or of `cx` when there is none). */
export function SeamSides({ cx, y, minGap, left, right, height }: { cx: number; y: number; minGap: number; left: ReactNode; right: ReactNode; height: number }) {
  const wall = useWall();
  const band = wall ? bandAcross(wall.seamsX, cx - minGap / 2, cx + minGap / 2) : null;
  const half = Math.max(minGap / 2, band ? band.half : 0);
  const c = band ? band.center : cx;
  return (
    <>
      <div style={{ position: 'absolute', top: y, height, right: 3840 - (c - half), display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>{left}</div>
      <div style={{ position: 'absolute', top: y, height, left: c + half, display: 'flex', justifyContent: 'flex-start', alignItems: 'center' }}>{right}</div>
    </>
  );
}
