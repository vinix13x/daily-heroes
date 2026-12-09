import { useEffect, useSyncExternalStore, type CSSProperties } from 'react';
import { SCENE_H, SCENE_W } from '../config/defaults';
import type { HeroConfig } from '../config/types';
import { ouvirRecados, type Recado } from '../core/recado';
import { playRecado } from '../core/sound';
import { config, useStore } from '../state/store';
import { lines } from './EventOverlay';
import { SeamLine, textWidth } from './wall';

// ------------------------------------------------------------ estado (um só, mesmo com várias cenas na parede)

let atual: Recado | null = null;
const ouvintes = new Set<() => void>();
const definir = (r: Recado | null) => {
  atual = r;
  ouvintes.forEach((l) => l());
};
let timer: ReturnType<typeof setTimeout> | undefined;
let iniciado = false;
function iniciar() {
  if (iniciado) return;
  iniciado = true;
  ouvirRecados((r) => {
    clearTimeout(timer);
    definir(r);
    if (r && Date.now() - r.em < 60000) playRecado(r.texto, r.para);
    if (r && Number.isFinite(r.ate)) timer = setTimeout(() => atual?.id === r.id && definir(null), Math.max(0, r.ate - Date.now()));
  });
}
export function useRecado(): Recado | null {
  useEffect(iniciar, []);
  return useSyncExternalStore(
    (l) => {
      ouvintes.add(l);
      return () => ouvintes.delete(l);
    },
    () => atual,
  );
}

// ------------------------------------------------------------ zoom na pessoa

const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
export const ZOOM = 3;
const TV_W = SCENE_W / 2;
const TV_H = SCENE_H / 2;

export interface Foco {
  hero: HeroConfig;
  /** em qual TV o herói ampliado fica: coluna 0/1, linha 0/1 */
  col: 0 | 1;
  row: 0 | 1;
  /** onde ficam os pés dele na tela */
  fx: number;
  fy: number;
  tx: number;
  ty: number;
}

/** Herói da pessoa do recado, ampliado dentro de uma TV só (nunca em cima de uma emenda). */
export function focoDo(recado: Recado | null, heroes: HeroConfig[]): Foco | null {
  if (!recado?.para) return null;
  const alvo = normal(recado.para);
  const hero = heroes.find((h) => h.visible !== false && normal(h.name) === alvo);
  if (!hero) return null;
  const px = hero.x * SCENE_W;
  const py = hero.y * SCENE_H;
  const col = px < SCENE_W / 2 ? 0 : 1;
  const row = py < SCENE_H / 2 ? 0 : 1;
  const fx = col * TV_W + TV_W / 2;
  const fy = row * TV_H + TV_H * 0.93;
  return { hero, col, row, fx, fy, tx: fx - ZOOM * px, ty: fy - ZOOM * py };
}

export function useFoco(): Foco | null {
  const recado = useRecado();
  const cfg = useStore(config);
  return focoDo(recado, cfg.heroes);
}

// ------------------------------------------------------------ recado na tela

/** Recado do chefe por cima de tudo: faixa amarela piscando, texto grande e voz lendo. */
export function RecadoOverlay() {
  const recado = useRecado();
  const foco = useFoco();
  if (!recado) return null;
  const hora = new Date(recado.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Fortaleza' });
  const texto = recado.texto.toUpperCase();
  const ls = lines(texto);
  const maxLen = Math.max(...ls.map((l) => textWidth(l, 1)));
  const size = Math.max(60, Math.min(150, Math.floor(3300 / Math.max(1, maxLen))));
  const lineH = size * 1.3;

  if (foco) {
    // pessoa escolhida: herói ampliado numa TV; ao lado, PARA: NOME; na outra fileira, a faixa com o recado
    const name = foco.hero.name.toUpperCase();
    const ladoX = (1 - foco.col) * TV_W + TV_W / 2;
    const rowTop = foco.row * TV_H;
    const bandRow = 1 - foco.row;
    const bTop = bandRow * TV_H + 60;
    const bH = TV_H - 120;
    const textTop = bTop + 150 + (bH - 150 - 130 - lineH * ls.length) / 2;
    const seta = foco.col === 0 ? '◄' : '►';
    const spot: CSSProperties = {
      background: `radial-gradient(ellipse 620px 760px at ${foco.fx}px ${foco.fy - 330}px, rgba(255,210,63,0.16) 0%, rgba(2,4,16,0) 45%, rgba(2,4,16,0.66) 75%)`,
    };
    const nomeSize = Math.min(150, Math.floor(1600 / Math.max(1, textWidth(name, 1))));
    return (
      <div className="recado recado-foco" key={recado.id}>
        <div className="recado-dim recado-spot" style={spot} />
        <div className="recado-para-box" style={{ left: (1 - foco.col) * TV_W + 90, top: rowTop + 140, width: TV_W - 180, height: TV_H - 280 }} />
        <SeamLine className="recado-badge" text="!! RECADO DO CHEFE !!" cx={ladoX} y={rowTop + 230} fontSize={56} maxHalf={800} />
        <SeamLine className="recado-para-label" text="PARA" cx={ladoX} y={rowTop + 400} fontSize={64} maxHalf={800} />
        <SeamLine className="recado-nome" text={name} cx={ladoX} y={rowTop + 520} fontSize={nomeSize} maxHalf={850} />
        <SeamLine className="recado-seta" text={foco.col === 0 ? `${seta}${seta}${seta}` : `${seta}${seta}${seta}`} cx={ladoX} y={rowTop + 560 + nomeSize + 40} fontSize={90} maxHalf={800} />
        <div className="recado-band" style={{ top: bTop, height: bH }} />
        {ls.map((l, i) => (
          <SeamLine key={i} className="recado-texto" text={l} cx={SCENE_W / 2} y={textTop + i * lineH} fontSize={size} maxHalf={1750} />
        ))}
        <SeamLine className="recado-hora" text={`ENVIADO ÀS ${hora}`} cx={SCENE_W / 2} y={bTop + bH - 110} fontSize={34} maxHalf={1700} />
      </div>
    );
  }

  // sem pessoa (ou nome não encontrado): faixa central
  const bottom = 1040;
  const below = 1120;
  const top = bottom - lineH * ls.length;
  const para = recado.para ? `PARA: ${recado.para.toUpperCase()}` : 'ATENÇÃO, HERÓIS!';
  return (
    <div className="recado" key={recado.id}>
      <div className="recado-dim" />
      <div className="recado-band" style={{ top: top - 230, height: below + 260 - (top - 230) }} />
      <SeamLine className="recado-badge" text="!! RECADO DO CHEFE !!" cx={SCENE_W / 2} y={top - 170} fontSize={64} maxHalf={1700} />
      {ls.map((l, i) => (
        <SeamLine key={i} className="recado-texto" text={l} cx={SCENE_W / 2} y={top + i * lineH} fontSize={size} maxHalf={1750} />
      ))}
      <SeamLine className="recado-para" text={para} cx={SCENE_W / 2} y={below} fontSize={72} maxHalf={1700} />
      <SeamLine className="recado-hora" text={`ENVIADO ÀS ${hora}`} cx={SCENE_W / 2} y={below + 120} fontSize={34} maxHalf={1700} />
    </div>
  );
}
