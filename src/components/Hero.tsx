import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type WheelEvent as RWheelEvent } from 'react';
import { POD_OF, SCENE_H, SCENE_W, podPlace } from '../config/defaults';
import type { HeroConfig } from '../config/types';
import { animate, heroSeed } from '../core/animator';
import { avoidSeams } from '../core/videowall';
import { sheetKey } from '../sprites/loader';
import { onFrame } from '../state/loop';
import { arrival, config, live, sheets, ui, updateHero, useStore } from '../state/store';
import { textWidth, useWall } from './wall';

const POWER_PARTICLES = 14;

export function Hero({ hero: base }: { hero: HeroConfig }) {
  // teleporte (HeroConfig.teleport): enquanto o animador diz que ele está na outra cápsula, desenha lá, virado para o centro
  const [away, setAway] = useState(false);
  const awayRef = useRef(false);
  const place = away && base.teleport && base.teleport.pod > 0 ? podPlace(base.teleport.pod) : null;
  const hero = useMemo(
    () => (place ? { ...base, x: place.x, y: place.y, height: place.height, mirror: place.x > 0.5 !== (base.mirror !== base.x > 0.5) } : base),
    [base, place?.x, place?.y, place?.height], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const sheetMap = useStore(sheets);
  const key = sheetKey(hero.sheet, hero.analyzer);
  const state = key ? sheetMap[key] : undefined;
  const sheet = state?.status === 'ready' ? state.sheet : undefined;
  const uiState = useStore(ui);
  const wall = useWall();
  const editing = uiState.settingsOpen && uiState.tab === 'herois';
  const selected = editing && uiState.selectedHero === hero.id;

  const bodyRef = useRef<HTMLDivElement>(null);
  const spriteRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef(hero);
  heroRef.current = hero;

  const seed = useMemo(() => heroSeed(base), [base]);

  // entrada em onda: quando as folhas ficam prontas (store.arrival), cada cápsula entra um pouco depois da anterior
  // (1 → 20), em vez de cada herói pipocar quando a folha dele fica pronta; quem chega atrasado entra na hora
  const arriveAt = useStore(arrival);
  const arriveDelay = useMemo(() => {
    if (arriveAt === null) return 0;
    const due = arriveAt + (POD_OF[base.id] ?? 10.5) * 80;
    return Math.max(0, due - performance.now()) / 1000;
  }, [sheet?.url, arriveAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // ----- per-frame animation (direct DOM writes, no React re-render)
  const shown = !!sheet && arriveAt !== null;
  useEffect(() => {
    if (!sheet || !shown) return;
    const { cellW, cellH, cols, frames } = sheet.atlas;
    let lastFrame = -1;
    let lastPower = false;
    let lastHidden = false;
    let lastTransform = '';
    let lastNameLift = '';
    // a sheet without chosen frames: first row = idle, other rows = power moves
    const row0 = frames.map((f, i) => (f.sheetRow === 0 ? i : -1)).filter((i) => i >= 0);
    const rest = frames.map((f, i) => (f.sheetRow > 0 ? i : -1)).filter((i) => i >= 0);
    return onFrame((now) => {
      const h0 = heroRef.current;
      if (h0.quadro !== undefined) {
        // briga: quadro escolhido de fora, sem respirar nem pular
        const fi = Math.min(frames.length - 1, Math.max(0, h0.quadro));
        if (fi !== lastFrame && spriteRef.current) {
          const f = frames[fi];
          spriteRef.current.style.backgroundPosition = `-${f.col * cellW}px -${f.row * cellH}px`;
          lastFrame = fi;
        }
        if (lastTransform !== 'none' && bodyRef.current) {
          bodyRef.current.style.transform = 'none';
          lastTransform = 'none';
        }
        return;
      }
      const h = h0.idle.length || h0.action.length ? h0 : { ...h0, idle: row0, action: rest, speed: h0.speed * (row0.length <= 2 ? 0.45 : 1) };
      const l = live.get();
      const cfg = config.get();
      const working = l.status.period === 'morning' || l.status.period === 'afternoon';
      const celebrate = l.event ? (now - l.event.startMs) / 1000 : null;
      const st = animate(h, seed, { t: now / 1000, globalSpeed: cfg.animationSpeed, working, celebrate, frameCount: frames.length, sinceStart: performance.now() / 1000 });
      if (!!st.away !== awayRef.current) {
        awayRef.current = !!st.away;
        setAway(awayRef.current);
      }
      if (st.frame !== lastFrame && spriteRef.current) {
        const f = frames[st.frame] ?? frames[0];
        spriteRef.current.style.backgroundPosition = `-${f.col * cellW}px -${f.row * cellH}px`;
        lastFrame = st.frame;
      }
      const hopPx = st.hop * h.height * SCENE_H;
      const dxPx = (st.dx ?? 0) * h.height * SCENE_H * (h.mirror ? -1 : 1);
      const tr = `translate3d(${dxPx.toFixed(1)}px, ${(-hopPx).toFixed(1)}px, 0) scaleY(${st.breath.toFixed(4)})`;
      if (tr !== lastTransform && bodyRef.current) {
        bodyRef.current.style.transform = tr;
        lastTransform = tr;
      }
      // forma alternativa (Cláudia, Gabriel): o desenho transformado é mais alto, então o nome sobe junto para não
      // cobrir o rosto (o quanto o quadro passa da altura normal), e volta quando destransforma
      if (h.form && nameRef.current && h.namePosition === 'above') {
        const f = frames[st.frame] ?? frames[0];
        const ref = Math.max(1, h.refHeight !== undefined ? h.refHeight * (sheet.atlas.scale ?? 1) : sheet.atlas.refHeight);
        const lift = Math.max(0, f.h / ref - 1) * h.height * SCENE_H;
        const tn = lift > 0.5 ? `translateY(${(-lift).toFixed(1)}px)` : '';
        if (tn !== lastNameLift) {
          nameRef.current.style.transform = tn;
          lastNameLift = tn;
        }
      }
      if (!!st.hidden !== lastHidden && rootRef.current) {
        // teleporte: some de vez (corpo, brilho e nome) entre fechar um portal e abrir o outro
        rootRef.current.style.visibility = st.hidden ? 'hidden' : '';
        lastHidden = !!st.hidden;
      }
      if (st.powering !== lastPower && rootRef.current) {
        rootRef.current.classList.toggle('is-powering', st.powering);
        lastPower = st.powering;
      }
      void cols;
    });
  }, [sheet, seed, shown]);

  // ----- drag & wheel in edit mode
  const drag = useRef<{ x: number; y: number; hx: number; hy: number } | null>(null);
  const onDown = (e: RPointerEvent) => {
    if (!editing) return;
    e.preventDefault();
    e.stopPropagation();
    ui.set((u) => ({ ...u, selectedHero: hero.id }));
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, hx: base.x, hy: base.y };
  };
  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || !wall) return;
    const dx = (e.clientX - d.x) / wall.scale / SCENE_W;
    const dy = (e.clientY - d.y) / wall.scale / SCENE_H;
    updateHero(hero.id, { x: +Math.min(1, Math.max(0, d.hx + dx)).toFixed(4), y: +Math.min(1, Math.max(0, d.hy + dy)).toFixed(4) });
  };
  const onUp = () => {
    drag.current = null;
  };
  const onWheel = (e: RWheelEvent) => {
    if (!editing) return;
    const next = Math.min(0.6, Math.max(0.04, base.height * (e.deltaY < 0 ? 1.04 : 1 / 1.04)));
    updateHero(hero.id, { height: +next.toFixed(4) });
  };

  if (!hero.visible || !hero.sheet) return null;

  const feetX = hero.x * SCENE_W;
  const feetY = hero.y * SCENE_H;
  const targetH = hero.height * SCENE_H;
  const color = hero.color || sheet?.atlas.themeColor || '#5ff7ff';

  // name plate: below (or above) the feet, kept away from the screen divisions
  const nameSize = Math.round(Math.min(34, Math.max(22, targetH * 0.072)));
  const nameW = textWidth(hero.name, nameSize) + nameSize * 1.4;
  const nameX = avoidSeams(feetX - nameW / 2, nameW, wall?.seamsX ?? [], 8, SCENE_W - 8);
  let nameY = hero.namePosition === 'above' ? feetY - targetH * 1.08 - nameSize * 1.8 : feetY + nameSize * 0.55;
  nameY += hero.nameOffset * SCENE_H;
  for (const s of wall?.seamsY ?? []) {
    const h = nameSize * 1.7;
    if (nameY < s.center + s.half && nameY + h > s.center - s.half) nameY = s.center + s.half;
  }

  if (!sheet || arriveAt === null) {
    return state?.status === 'error' && editing ? (
      <div className="hero-error" style={{ left: feetX, top: feetY }}>
        ⚠ {state.error}
      </div>
    ) : null;
  }

  const { cellW, cellH, refHeight, cols, rows: _rows } = sheet.atlas;
  void _rows;
  // hero.refHeight é medido na folha original; o atlas pode ter sido reduzido (sheet.atlas.scale)
  const scale = targetH / Math.max(1, hero.refHeight !== undefined ? hero.refHeight * (sheet.atlas.scale ?? 1) : refHeight);
  const atlasRows = Math.ceil(sheet.atlas.frames.length / cols);
  const pad = 4; // transparent padding under each frame in the atlas

  return (
    <div
      ref={rootRef}
      className={`hero ${selected ? 'is-selected' : ''} ${editing ? 'is-editable' : ''}`}
      style={{ left: feetX, top: feetY, ['--hero-color' as string]: color, ['--hero-h' as string]: `${targetH}px`, ['--arrive-delay' as string]: `${arriveDelay.toFixed(2)}s` }}
    >
      <div className="hero-glow" style={{ width: targetH * 0.95, height: targetH * 0.16 }} />
      <div ref={bodyRef} className="hero-body">
        <div
          className="hero-sprite-box"
          style={{ width: cellW, height: cellH, transform: `translate(-50%, ${pad * scale}px) scale(${hero.mirror ? -scale : scale}, ${scale})` }}
        >
          <div
            ref={spriteRef}
            className="hero-sprite"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onWheel={onWheel}
            style={{ width: cellW, height: cellH, backgroundImage: `url(${sheet.url})`, backgroundSize: `${cellW * cols}px ${cellH * atlasRows}px` }}
          />
        </div>
        <div className="hero-powers" style={{ width: targetH * 0.8, height: targetH }}>
          {Array.from({ length: POWER_PARTICLES }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-((i * 0.173) % 1.2)}s`, ['--drift' as string]: `${((i * 53) % 40) - 20}px` }} />
          ))}
        </div>
      </div>
      {hero.id === 'lider' && (
        <div className="leader-bubble-pos" style={{ top: -targetH * 1.08, fontSize: Math.round(targetH * 0.1) }}>
        <div className="leader-bubble">
          <svg className="zap-icon" viewBox="0 0 32 32" aria-hidden>
            <rect width="32" height="32" rx="7" fill="#25b33a" />
            <path d="M16 6a10 10 0 0 0-8.6 15.1L6 26l5-1.3A10 10 0 1 0 16 6z" fill="none" stroke="#fff" stroke-width="2.4" />
            <path d="M12.3 11.2c.4-.4 1-.4 1.3.1l1 1.7c.2.4.1.8-.2 1.1l-.6.6c.6 1.4 1.7 2.5 3.1 3.1l.6-.6c.3-.3.8-.4 1.1-.2l1.7 1c.5.3.5.9.1 1.3l-.7.8c-.6.6-1.6.8-2.4.4a10 10 0 0 1-5-5c-.4-.8-.2-1.8.4-2.4z" fill="#fff" />
          </svg>
          <span>OLHAR ZAP</span>
        </div>
        </div>
      )}
      <div className="hero-arrive" style={{ width: targetH * 0.55, height: targetH * 1.3 }} />
      {hero.namePosition !== 'none' && <div ref={nameRef} className="hero-name" style={{ left: nameX - feetX, top: nameY - feetY, fontSize: nameSize, width: nameW }}>
        {hero.name}
      </div>}
    </div>
  );
}
