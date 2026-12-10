import { memo, useMemo, useSyncExternalStore } from 'react';
import { som } from '../core/sound';
import background from '../assets/background-syslae.png';
import fundoEscritorio from '../assets/fundo-escritorio.png';
import { ESC_Y0, ESC_S, heroisNoEscritorio } from '../config/escritorio';
import { useCena } from '../core/cena';
import { aplicarBriga, useBriga } from '../core/briga';
import { SCENE_H, SCENE_W } from '../config/defaults';
import { mulberry32 } from '../core/rng';
import { clock, config, useStore } from '../state/store';
import { DespedidaOverlay } from './Despedida';
import { DvdClock } from './DvdClock';
import { EventOverlay } from './EventOverlay';
import { ListaDestaque, ListaMonitor } from './ListaAlmoco';
import { RecadoOverlay, ZOOM, useFoco } from './RecadoOverlay';
import { Hero } from './Hero';
import { ClockPanel, OfficeHud, ScheduleBar } from './Hud';
import { LunchAmbient } from './LunchAmbient';

const K = SCENE_W / 1672;

/** Small ambient life: city windows blinking, hologram screens scanning, floating dust. */
const Ambient = memo(function Ambient() {
  const { windows, dust } = useMemo(() => {
    const r = mulberry32(42);
    const windows = Array.from({ length: 46 }, () => ({
      x: (470 + r() * 740) * K,
      y: (150 + r() * 140) * K,
      d: 3 + r() * 7,
      delay: -r() * 10,
      c: r() < 0.75 ? '#ffd27a' : '#ff9ad5',
    })).filter((w) => !(w.x > 540 * K && w.x < 1135 * K && w.y > 290 * K));
    const dust = Array.from({ length: 34 }, () => ({
      x: r() * SCENE_W,
      y: 300 + r() * (SCENE_H - 300),
      s: 4 + Math.round(r() * 4) * 2,
      d: 14 + r() * 16,
      delay: -r() * 30,
    }));
    return { windows, dust };
  }, []);
  return (
    <div className="ambient">
      {windows.map((w, i) => (
        <i key={i} className="amb-window" style={{ left: w.x, top: w.y, background: w.c, animationDuration: `${w.d}s`, animationDelay: `${w.delay}s` }} />
      ))}
      <div className="amb-screen" style={{ left: 29 * K, top: 89 * K, width: 205 * K, height: 123 * K }} />
      <div className="amb-screen" style={{ left: 1443 * K, top: 89 * K, width: 201 * K, height: 123 * K, animationDelay: '-2.3s' }} />
      {dust.map((d, i) => (
        <i key={i} className="amb-dust" style={{ left: d.x, top: d.y, width: d.s, height: d.s, animationDuration: `${d.d}s`, animationDelay: `${d.delay}s` }} />
      ))}
    </div>
  );
});

/** Aviso enquanto o navegador ainda não deixou o painel tocar som (falta um clique). */
function SomBadge() {
  const ok = useSyncExternalStore(som.subscribe, som.liberado);
  if (ok) return null;
  return <div className="som-badge">SOM DESLIGADO · CLIQUE NA TELA PARA ATIVAR</div>;
}

function SimBadge() {
  const c = useStore(clock);
  if (!c.offset || Math.abs(c.offset) < 2000) return null;
  return <div className="sim-badge">HORÁRIO SIMULADO</div>;
}

/** The whole 3840×2160 scene. It is rendered once per screen when bezel compensation is on. */
export function Scene() {
  const cfg = useStore(config);
  // draw back-to-front so heroes standing lower (closer to the camera) overlap the ones behind
  const cena = useCena();
  const escritorio = cena === 'escritorio';
  const briga = useBriga();
  const heroes = aplicarBriga(escritorio ? heroisNoEscritorio(cfg.heroes) : cfg.heroes, briga).sort((a, b) => a.y - b.y);
  // recado para uma pessoa: a cena dá zoom no herói dela
  const foco = useFoco();
  const world = foco ? { transform: `translate(${foco.tx}px, ${foco.ty}px) scale(${ZOOM})` } : undefined;
  return (
    <div className="scene" style={{ width: SCENE_W, height: SCENE_H }}>
      <div className={`scene-world${foco ? ' zoom' : ''}`} style={world}>
      <div className="scene-cena" key={cena}>
      {escritorio ? (
        <>
          <img className="scene-bg-escritorio" src={fundoEscritorio} alt="" draggable={false} style={{ top: ESC_Y0, height: SCENE_H - ESC_Y0 }} />
          <OfficeHud altura={ESC_Y0} />
          {/* lista do almoço nas TVs da parede da direita */}
          <ListaMonitor rect={{ x: 1388 * ESC_S, y: ESC_Y0 + 12 * ESC_S, w: 200 * ESC_S, h: 200 * ESC_S }} />
        </>
      ) : (
        <>
          <img className="scene-bg" src={background} alt="" draggable={false} />
          <Ambient />
          <ListaMonitor />
          <ScheduleBar />
          <ClockPanel />
        </>
      )}
      </div>
      <LunchAmbient />
      <div className="heroes">
        {heroes.map((h) => (
          <Hero key={h.id} hero={h} />
        ))}
      </div>
      </div>
      <DvdClock />
      <EventOverlay />
      <ListaDestaque />
      <RecadoOverlay />
      <DespedidaOverlay />
      {cfg.scanlines && <div className="scanlines" />}
      <SimBadge />
      <SomBadge />
    </div>
  );
}
