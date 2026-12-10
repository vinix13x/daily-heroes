import type { HeroConfig } from './types';
import { POD_OF, SCENE_H, SCENE_W } from './defaults';

/**
 * Cena do escritório (fundo 1600×533, 10/12): a imagem ocupa a largura toda e fica embaixo;
 * em cima sobra uma faixa escura com o relógio. Os heróis ficam nas mesas, trabalhando.
 */
export const ESC_W = 1600;
export const ESC_H = 533;
export const ESC_S = SCENE_W / ESC_W;
export const ESC_Y0 = SCENE_H - ESC_H * ESC_S;

/** pés de cada lugar (px da imagem) e altura do herói (fração da cena): fundo menor, frente maior */
const FUNDO = 0.075, MEIO = 0.09, FRENTE = 0.105;
const LUGARES: [number, number, number][] = [
  // fileira do fundo, perto das mesas do meio e da sala de vidro
  [640, 340, FUNDO], [740, 340, FUNDO], [860, 340, FUNDO], [960, 340, FUNDO], [1050, 340, FUNDO], [1150, 340, FUNDO],
  // na frente das mesas da esquerda e da direita
  [290, 415, MEIO], [420, 415, MEIO], [545, 415, MEIO], [1060, 428, MEIO], [1175, 428, MEIO], [1290, 428, MEIO],
  // fileira da frente
  [430, 485, FRENTE], [570, 485, FRENTE], [710, 485, FRENTE], [980, 485, FRENTE], [1120, 485, FRENTE], [1260, 485, FRENTE],
  // cápsula 20 (Vinicius), atrás das mesas da direita
  [1240, 345, FUNDO],
];
const LIDER: [number, number, number] = [845, 490, 0.12];

function por(h: HeroConfig, [ix, iy, alt]: [number, number, number]): HeroConfig {
  const x = ix / ESC_W;
  // olhando para o centro da sala
  const flipped = h.mirror !== h.x > 0.5;
  // no escritório o teleporte sai do portal na própria mesa
  const teleport = h.teleport && { ...h.teleport, pod: 0 };
  return { ...h, x, y: (ESC_Y0 + iy * ESC_S) / SCENE_H, height: alt, mirror: x > 0.5 !== flipped, teleport };
}

/** Coloca cada herói visível numa mesa do escritório (na ordem das cápsulas). */
export function heroisNoEscritorio(heroes: HeroConfig[]): HeroConfig[] {
  const vis = heroes.filter((h) => h.visible && h.sheet && h.id !== 'lider').sort((a, b) => (POD_OF[a.id] ?? 99) - (POD_OF[b.id] ?? 99));
  const lugar = new Map(vis.map((h, i) => [h.id, LUGARES[i]] as const));
  return heroes.map((h) => {
    if (h.id === 'lider') return por(h, LIDER);
    const l = lugar.get(h.id);
    if (!l) return h.visible ? { ...h, visible: false } : h;
    return por(h, l);
  });
}
