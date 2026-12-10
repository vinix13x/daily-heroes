import { useSyncExternalStore } from 'react';
import { SCENE_H, SCENE_W } from '../config/defaults';
import type { HeroConfig } from '../config/types';
import { config, nowMs } from '../state/store';
import { formTimeline, inForm } from './animator';

/**
 * Briga do Edson (heroi-laser, folha heroi-34, olhando para a direita) com o Gabriel transformado
 * (heroi-verde, folha heroi-31, também olhando para a direita).
 * Edson (scripts/montar-folha-extra.ts): 0–15 ataque, dois socos de braço esticado (0 guarda, 1–2 punhos erguidos,
 * 3 estica, 4 soco esticado ao máximo, 5 recolhe, 6–7 guarda; 8–15 o mesmo com o outro braço, soco no 12),
 * 16–23 defesa (16 de pé, 17–19 ergue a mão, 20–22 mão gigante de escudo, 23 guarda), 24 caído no chão, nocauteado.
 * Gabriel verde: 0–7 defesa (0 parado, 1–3 ergue os punhos, 4 guarda, 5–6 braços cruzados aguentando o golpe,
 * 7 guarda na poeira), 8–15 socos (8 parado, 9 agacha, 10–11 arma, 12 soco, 13 recua, 14 gancho, 15 parado),
 * 16 caído no chão, nocauteado.
 */
const EDSON = 'heroi-laser';
const GABRIEL = 'heroi-verde';

// [quadros do Edson, quadros do Gabriel (cada lista dividida pelo tempo do passo), segundos, colados um no outro?]
const PASSOS: [number[], number[], number, boolean][] = [
  [[16, 23], [0, 4], 1.6, false],
  [[0, 1, 2, 1], [1, 2, 3, 4], 1.8, false],
  [[1, 2], [9, 10], 1.0, true],
  [[3, 4, 4, 5, 6], [4, 5, 6], 1.2, true], // Edson estica o braço num soco, Gabriel se defende
  [[17, 18, 19, 20, 21, 22], [10, 11, 12, 12, 13], 1.2, true], // Gabriel soca, Edson se defende com a mão gigante
  [[9, 10, 11, 12, 12, 13, 14], [5, 6, 6, 7], 1.6, true], // segundo soco esticado, Gabriel aguenta de braços cruzados
  [[20, 21, 22, 22], [11, 14, 14, 13], 1.4, true], // gancho do Gabriel na mão gigante do Edson
  [[24], [16], 2.6, false], // os dois no chão, nocauteados
  [[23, 15], [9, 8], 1.4, false],
  [[15], [15], 3.2, false], // emburrados
];
const TOTAL = PASSOS.reduce((a, p) => a + p[2], 0);

// ?briga=1 na URL: briga a cada 40 s (para testar)
const teste = typeof location !== 'undefined' && new URLSearchParams(location.search).get('briga') === '1';
/** uma briga a cada 2 minutos, em todas as TVs ao mesmo tempo (pedido de 10/12) */
const JANELA = teste ? 40 : 2 * 60;

const quadro = (lista: number[], f: number) => lista[Math.min(lista.length - 1, Math.floor(f * lista.length))];

/** passo atual da briga × 10000 + quadro do Edson × 100 + quadro do Gabriel, ou -1 se ninguém está brigando */
function passoAgora(): number {
  const t = nowMs() / 1000;
  const j = Math.floor(t / JANELA);
  const inicio = j * JANELA + 3;
  let d = t - inicio;
  if (d < 0 || d >= TOTAL) return -1;
  // só briga com o Gabriel transformado: verde do começo ao fim da briga (o ciclo dele conta desde que o programa abriu)
  const g = config.get().heroes.find((h) => h.id === GABRIEL);
  if (g && formTimeline(g)) {
    const comeco = performance.now() / 1000 - d;
    if (!inForm(g, comeco) || !inForm(g, comeco + TOTAL)) return -1;
  }
  for (let i = 0; i < PASSOS.length; i++) {
    const [qe, qg, dur] = PASSOS[i];
    if (d < dur) return i * 10000 + quadro(qe, d / dur) * 100 + quadro(qg, d / dur);
    d -= dur;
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
export function aplicarBriga(heroes: HeroConfig[], codigo: number): HeroConfig[] {
  if (codigo < 0) return heroes;
  const passo = Math.floor(codigo / 10000);
  const qe = Math.floor(codigo / 100) % 100;
  const qg = codigo % 100;
  const e = heroes.find((h) => h.id === EDSON && h.visible);
  const g = heroes.find((h) => h.id === GABRIEL && h.visible);
  if (!e || !g) return heroes;
  const colados = PASSOS[passo][3];
  const esquerda = e.x <= g.x ? 1 : -1; // Edson à esquerda do Gabriel? (a folha dele olha para a direita)
  const gap = Math.abs(g.x - e.x) * SCENE_W;
  const alvo = Math.max(e.height, g.height) * SCENE_H * 0.85;
  const anda = colados ? Math.max(0, (gap - alvo) / 2) / SCENE_W : 0;
  return heroes.map((h) => {
    if (h.id === EDSON) return { ...h, sheet: { kind: 'builtin', id: 'heroi-34' }, quadro: qe, mirror: esquerda < 0, x: h.x + anda * esquerda };
    // a folha verde olha para a direita, como a do Edson: espelha para ficar de frente para ele
    if (h.id === GABRIEL) return { ...h, sheet: { kind: 'builtin', id: 'heroi-31' }, quadro: qg, mirror: esquerda > 0, x: h.x - anda * esquerda };
    return h;
  });
}
