import { useSyncExternalStore } from 'react';
import { SCENE_H, SCENE_W } from '../config/defaults';
import type { HeroConfig } from '../config/types';
import { nowMs } from '../state/store';

/**
 * Briga do Edson (heroi-laser, folha heroi-22, olhando para a direita) com o Gabriel
 * (heroi-verde, folha heroi-23, olhando para a esquerda). Mesmos 10 quadros nas duas folhas:
 * 0 guarda, 1 provocação, 2 avanço, 3 soco, 4 apanha, 5 laser / se protege, 6 apanha da onda / onda,
 * 7 sentado tonto, 8 levanta bravo, 9 braços cruzados.
 */
const EDSON = 'heroi-laser';
const GABRIEL = 'heroi-verde';

// [quadro do Edson, quadro do Gabriel, segundos, colados um no outro?]
const PASSOS: [number, number, number, boolean][] = [
  [0, 0, 1.6, false],
  [1, 1, 1.8, false],
  [2, 2, 1.0, true],
  [3, 4, 1.2, true], // Edson soca, Gabriel apanha
  [4, 3, 1.2, true], // Gabriel soca, Edson apanha
  [5, 5, 1.6, true], // laser no Gabriel
  [6, 6, 1.4, true], // onda verde no Edson
  [7, 7, 2.6, false], // os dois no chão, tontos
  [8, 8, 1.4, false],
  [9, 9, 3.2, false], // emburrados
];
const TOTAL = PASSOS.reduce((a, p) => a + p[2], 0);

// ?briga=1 na URL: briga a cada 40 s (para testar)
const teste = typeof location !== 'undefined' && new URLSearchParams(location.search).get('briga') === '1';
/** uma briga em hora sorteada dentro de cada janela de 20 minutos (igual em todas as TVs) */
const JANELA = teste ? 40 : 20 * 60;

function sorteio(n: number) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** passo atual da briga, ou -1 se ninguém está brigando */
function passoAgora(): number {
  const t = nowMs() / 1000;
  const j = Math.floor(t / JANELA);
  const inicio = j * JANELA + (teste ? 3 : 60 + sorteio(j) * (JANELA - 120 - TOTAL));
  let d = t - inicio;
  if (d < 0 || d >= TOTAL) return -1;
  for (let i = 0; i < PASSOS.length; i++) {
    if (d < PASSOS[i][2]) return i;
    d -= PASSOS[i][2];
  }
  return -1;
}

let atual = passoAgora();
const ouvintes = new Set<() => void>();
setInterval(() => {
  const p = passoAgora();
  if (p !== atual) {
    atual = p;
    ouvintes.forEach((l) => l());
  }
}, 100);

export function useBriga(): number {
  return useSyncExternalStore(
    (l) => {
      ouvintes.add(l);
      return () => ouvintes.delete(l);
    },
    () => atual,
  );
}

/** troca a folha e o quadro dos dois e, nos golpes, aproxima um do outro */
export function aplicarBriga(heroes: HeroConfig[], passo: number): HeroConfig[] {
  if (passo < 0) return heroes;
  const e = heroes.find((h) => h.id === EDSON && h.visible);
  const g = heroes.find((h) => h.id === GABRIEL && h.visible);
  if (!e || !g) return heroes;
  const [qe, qg, , colados] = PASSOS[passo];
  const esquerda = e.x <= g.x ? 1 : -1; // Edson à esquerda do Gabriel? (a folha dele olha para a direita)
  const gap = Math.abs(g.x - e.x) * SCENE_W;
  const alvo = Math.max(e.height, g.height) * SCENE_H * 0.85;
  const anda = colados ? Math.max(0, (gap - alvo) / 2) / SCENE_W : 0;
  return heroes.map((h) => {
    if (h.id === EDSON) return { ...h, sheet: { kind: 'builtin', id: 'heroi-22' }, quadro: qe, mirror: esquerda < 0, x: h.x + anda * esquerda };
    if (h.id === GABRIEL) return { ...h, sheet: { kind: 'builtin', id: 'heroi-23' }, quadro: qg, mirror: esquerda < 0, x: h.x - anda * esquerda };
    return h;
  });
}
