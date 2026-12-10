import { useEffect, useSyncExternalStore, type CSSProperties } from 'react';
import { SCENE_H, SCENE_W } from '../config/defaults';
import type { HeroConfig } from '../config/types';
import { ouvirRecados, type Recado } from '../core/recado';
import { playRecado } from '../core/sound';
import { config, useStore } from '../state/store';
import { SeamLine, textWidth } from './wall';
import { useCena } from '../core/cena';
import { heroisNoEscritorio } from '../config/escritorio';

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
  ouvirRecados((r, aoVivo) => {
    clearTimeout(timer);
    definir(r);
    if (r && aoVivo) playRecado(r.texto, r.para);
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
  const cena = useCena();
  return focoDo(recado, cena === 'escritorio' ? heroisNoEscritorio(cfg.heroes) : cfg.heroes);
}

// ------------------------------------------------------------ recado na tela

/**
 * Quebra o recado em linhas que cabem numa TV só (largura w, altura h): maior letra possível,
 * alinhado à esquerda, nunca atravessando a emenda entre as TVs.
 */
function caberNaTv(texto: string, w: number, h: number): { size: number; linhas: string[] } {
  const palavras = texto.split(/\s+/).filter(Boolean);
  for (let size = 170; size >= 48; size -= 6) {
    const max = Math.max(1, Math.floor(w / textWidth('M', size)));
    const linhas: string[] = [];
    let cur = '';
    for (let p of palavras) {
      while (p.length > max) {
        if (cur) linhas.push(cur), (cur = '');
        linhas.push(p.slice(0, max));
        p = p.slice(max);
      }
      const prox = cur ? `${cur} ${p}` : p;
      if (prox.length <= max) cur = prox;
      else {
        linhas.push(cur);
        cur = p;
      }
    }
    if (cur) linhas.push(cur);
    if (linhas.length * size * 1.3 <= h) return { size, linhas };
  }
  const size = 48;
  const max = Math.floor(w / textWidth('M', size));
  return { size, linhas: [texto.slice(0, max * 6)].flatMap((t) => t.match(new RegExp(`.{1,${max}}`, 'g')) ?? []) };
}

/** Recado do chefe por cima de tudo: faixa amarela piscando, texto grande e voz lendo. */
export function RecadoOverlay() {
  const recado = useRecado();
  const foco = useFoco();
  if (!recado) return null;
  const hora = new Date(recado.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Fortaleza' });
  // a fonte pixelada não tem todas as letras acentuadas: na tela vai sem acento (a voz lê o original)
  const texto = normal(recado.texto);

  // a TV do recado fica na coluna oposta à do herói; sem pessoa, em cima à direita
  const col = foco ? ((1 - foco.col) as 0 | 1) : 1;
  // com pessoa: recado na outra fileira; sem pessoa: os dois quadros lado a lado na fileira de cima
  const rowTexto = foco ? 1 - foco.row : 0;
  const M = 120; // margem dentro da TV
  const tvX = col * TV_W;
  const tvY = rowTexto * TV_H;
  const caixaW = TV_W - 2 * M;
  const { size, linhas } = caberNaTv(texto, caixaW - 60, TV_H - 2 * M - 220);
  const lineH = size * 1.3;
  const blocoH = linhas.length * lineH;
  const textoTop = tvY + M + 120 + (TV_H - 2 * M - 220 - blocoH) / 2;

  // quadro do "PARA": ao lado do herói (com pessoa) ou na outra TV da faixa (sem pessoa)
  const infoX = foco ? (1 - foco.col) * TV_W : 0;
  const infoY = foco ? foco.row * TV_H : 0;
  const ladoX = infoX + TV_W / 2;
  const nome = foco ? normal(foco.hero.name) : recado.para ? normal(recado.para) : 'TODOS';
  const nomeSize = Math.min(150, Math.floor((TV_W - 2 * M - 120) / Math.max(1, textWidth(nome, 1))));
  const seta = foco ? (foco.col === 0 ? '◄◄◄' : '►►►') : '';
  const spot: CSSProperties | undefined = foco
    ? { background: `radial-gradient(ellipse 620px 760px at ${foco.fx}px ${foco.fy - 330}px, rgba(255,210,63,0.16) 0%, rgba(2,4,16,0) 45%, rgba(2,4,16,0.66) 75%)` }
    : undefined;
  const left: CSSProperties = { position: 'absolute', whiteSpace: 'pre', lineHeight: 1 };

  return (
    <div className={`recado${foco ? ' recado-foco' : ''}`} key={recado.id}>
      <div className={`recado-dim${foco ? ' recado-spot' : ''}`} style={spot} />
      {/* quadro PARA */}
      <div className="recado-para-box" style={{ left: infoX + M, top: infoY + M, width: TV_W - 2 * M, height: TV_H - 2 * M }} />
      <SeamLine className="recado-badge" text="!! RECADO DO CHEFE !!" cx={ladoX} y={infoY + M + 90} fontSize={56} maxHalf={800} />
      <SeamLine className="recado-para-label" text="PARA" cx={ladoX} y={infoY + M + 260} fontSize={64} maxHalf={800} />
      <SeamLine className="recado-nome" text={nome} cx={ladoX} y={infoY + M + 380} fontSize={nomeSize} maxHalf={850} />
      {seta ? (
        <SeamLine className="recado-seta" text={seta} cx={ladoX} y={infoY + M + 420 + nomeSize + 40} fontSize={90} maxHalf={800} />
      ) : (
        <SeamLine className="recado-hora" text={`ENVIADO ÀS ${hora}`} cx={ladoX} y={infoY + M + 460 + nomeSize} fontSize={40} maxHalf={800} />
      )}
      {/* recado: inteiro dentro de uma TV, alinhado à esquerda */}
      <div className="recado-para-box recado-texto-box" style={{ left: tvX + M, top: tvY + M, width: caixaW, height: TV_H - 2 * M }} />
      <span className="recado-texto-rotulo" style={{ ...left, left: tvX + M + 60, top: tvY + M + 60, fontSize: 40 }}>
        RECADO:
      </span>
      {linhas.map((l, i) => (
        <span key={i} className="recado-texto" style={{ ...left, left: tvX + M + 60, top: textoTop + i * lineH, fontSize: size }}>
          {l}
        </span>
      ))}
      {seta && (
        <span className="recado-hora" style={{ ...left, left: tvX + M + 60, top: tvY + TV_H - M - 90, fontSize: 34 }}>
          ENVIADO ÀS {hora}
        </span>
      )}
    </div>
  );
}
