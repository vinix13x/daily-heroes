import { createContext, useContext, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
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
  /**
   * espaço útil da linha [esquerda, direita] (scene units), por exemplo o lado de dentro de um contorno.
   * Quando a linha se divide na emenda, cada metade fica centralizada no seu lado (entre a borda e a emenda);
   * a fonte diminui se uma metade não couber.
   */
  bounds?: [number, number];
}

/**
 * A single line of pixel text that never sits on a videowall division:
 * when it would cross one, it is split (between words, or between characters for the
 * clock) and each half is pushed to its own side of the bezel.
 */
export function SeamLine({ text, cx, y, fontSize: fs0, letterSpacing = 0, split = 'words', className, style, maxHalf, bounds }: SeamLineProps) {
  const wall = useWall();
  let fontSize = fs0;
  if (maxHalf) fontSize = Math.min(fontSize, Math.floor((maxHalf * 2) / Math.max(1, textWidth(text, 1, letterSpacing))));
  if (bounds) fontSize = Math.min(fontSize, Math.floor((bounds[1] - bounds[0]) / Math.max(1, textWidth(text, 1, letterSpacing))));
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
  if (bounds) {
    // cada metade centralizada no seu lado: [borda esquerda, emenda] e [emenda, borda direita]
    const a = band.center - band.half, b = band.center + band.half;
    const ladoE = a - bounds[0], ladoD = bounds[1] - b;
    const fit = Math.min(ladoE / Math.max(1, textWidth(leftText, 1, letterSpacing)), ladoD / Math.max(1, textWidth(rightText, 1, letterSpacing)));
    fontSize = Math.min(fontSize, Math.floor(fit));
    base.fontSize = fontSize;
    base.top = y + (fs0 - fontSize) / 2;
    const lw2 = textWidth(leftText, fontSize, letterSpacing), rw2 = textWidth(rightText, fontSize, letterSpacing);
    return (
      <>
        <span className={className} style={{ ...base, left: bounds[0] + (ladoE - lw2) / 2 }}>
          {leftText}
        </span>
        <span className={className} style={{ ...base, left: b + (ladoD - rw2) / 2 }}>
          {rightText}
        </span>
      </>
    );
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

/**
 * Two blocks laid out on either side of the central division (or of `cx` when there is none).
 * Com `bounds` (lado de dentro de um contorno), cada bloco fica centralizado no seu lado, entre a borda e a emenda,
 * e encolhe se não couber.
 */
export function SeamSides({
  cx,
  y,
  minGap,
  left,
  right,
  height,
  bounds,
  localScale = 1,
}: {
  cx: number;
  y: number;
  minGap: number;
  left: ReactNode;
  right: ReactNode;
  height: number;
  bounds?: [number, number];
  /** escala (CSS transform) do contêiner em volta de `cx`: bounds e emenda vêm em unidades da cena e são convertidos */
  localScale?: number;
}) {
  const wall = useWall();
  const band = wall ? bandAcross(wall.seamsX, cx - minGap / 2, cx + minGap / 2) : null;
  const half = Math.max(minGap / 2, band ? band.half : 0);
  const c = band ? band.center : cx;
  if (bounds) {
    const L = (x: number) => cx + (x - cx) / localScale;
    return (
      <>
        <FitBox x={L(bounds[0])} w={L(c - half) - L(bounds[0])} y={y} height={height}>
          {left}
        </FitBox>
        <FitBox x={L(c + half)} w={L(bounds[1]) - L(c + half)} y={y} height={height}>
          {right}
        </FitBox>
      </>
    );
  }
  return (
    <>
      <div style={{ position: 'absolute', top: y, height, right: 3840 - (c - half), display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>{left}</div>
      <div style={{ position: 'absolute', top: y, height, left: c + half, display: 'flex', justifyContent: 'flex-start', alignItems: 'center' }}>{right}</div>
    </>
  );
}

/** Caixa de largura fixa que centraliza o conteúdo e o encolhe (scale) quando ele é mais largo que a caixa. */
function FitBox({ x, w, y, height, children }: { x: number; w: number; y: number; height: number; children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    el.style.transform = '';
    const natural = el.scrollWidth;
    const k = natural > w ? w / natural : 1;
    el.style.transform = k < 1 ? `scale(${k.toFixed(4)})` : '';
  });
  return (
    <div style={{ position: 'absolute', left: x, width: w, top: y, height, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      <div ref={inner} style={{ display: 'flex', alignItems: 'center', flex: 'none', transformOrigin: '50% 50%' }}>
        {children}
      </div>
    </div>
  );
}
