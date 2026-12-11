import { useEffect, useRef } from 'react';
import { SCENE_H, SCENE_W } from '../config/defaults';
import type { Band } from '../core/videowall';
import { onFrame } from '../state/loop';
import { useWall } from './wall';

/** Tamanho da caixa da hora (cena 3840×2160) e velocidade, em px por segundo. */
const BW = 560;
const BH = 170;
const VX = 230;
const VY = 165;
const CORES = ['#5ff7ff', '#ffd23f', '#ff5ad1', '#3dff9a', '#ff8a3d', '#b48bff', '#ffffff'];

/** Onda triangular: vai e volta entre 0 e max; devolve a posição e quantas batidas já deu. */
function quica(dist: number, max: number): [number, number] {
  const n = Math.floor(dist / max);
  const r = dist - n * max;
  return [n % 2 === 0 ? r : max - r, n];
}

/**
 * Caminho de 0 até `total` que pula as divisões das TVs: a caixa (tamanho `box`) nunca fica em cima de uma
 * emenda; quando chega nela, salta inteira para o outro lado, como se passasse de uma TV para a outra.
 * Devolve o tamanho do caminho útil e a função que converte posição no caminho → posição na cena.
 */
function semEmendas(total: number, box: number, seams: Band[]): [number, (p: number) => number] {
  const saltos = seams
    .map((s) => ({ de: s.center - s.half - box, tam: box + s.half * 2 }))
    .filter((j) => j.de > 0 && j.de + j.tam < total)
    .sort((a, b) => a.de - b.de);
  const util = total - saltos.reduce((n, j) => n + j.tam, 0);
  if (util <= 0) return [total, (p) => p];
  return [
    util,
    (p) => {
      let x = p;
      for (const j of saltos) if (x > j.de) x += j.tam;
      return x;
    },
  ];
}

/**
 * A hora quicando pela tela como o descanso de tela do DVD: bate nas bordas, muda de cor a cada batida.
 * A posição sai só do relógio, então as várias cenas da parede (compensação de moldura) andam juntas.
 */
export function DvdClock() {
  const box = useRef<HTMLDivElement>(null);
  const txt = useRef<HTMLSpanElement>(null);
  const wall = useWall();
  const sx = JSON.stringify(wall?.seamsX ?? []);
  const sy = JSON.stringify(wall?.seamsY ?? []);
  useEffect(() => {
    const [maxX, emX] = semEmendas(SCENE_W - BW, BW, JSON.parse(sx) as Band[]);
    const [maxY, emY] = semEmendas(SCENE_H - BH, BH, JSON.parse(sy) as Band[]);
    let ultimo = '';
    let cor = -1;
    return onFrame((now) => {
      const el = box.current;
      if (!el) return;
      const t = now / 1000;
      const [px, bx] = quica(t * VX, maxX);
      const [py, by] = quica(t * VY, maxY);
      const x = emX(px);
      const y = emY(py);
      el.style.transform = `translate(${Math.round(x / 4) * 4}px, ${Math.round(y / 4) * 4}px)`;
      const c = (bx + by) % CORES.length;
      if (c !== cor) {
        cor = c;
        el.style.setProperty('--dvd', CORES[c]);
      }
      const d = new Date(now);
      const hora = `${String(d.getHours()).padStart(2, '0')}${d.getSeconds() % 2 ? ' ' : ':'}${String(d.getMinutes()).padStart(2, '0')}`;
      if (hora !== ultimo && txt.current) {
        ultimo = hora;
        txt.current.textContent = hora;
      }
    });
  }, [sx, sy]);
  return (
    <div className="dvd-clock" ref={box} style={{ width: BW, height: BH }}>
      <span ref={txt} />
    </div>
  );
}
