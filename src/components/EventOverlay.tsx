import { useEffect, useMemo, useRef } from 'react';
import { SCENE_W } from '../config/defaults';
import { drawEventFx, presetFor } from '../core/particles';
import { onFrame } from '../state/loop';
import { config, live, useStore } from '../state/store';
import { SeamLine, textWidth, useWall } from './wall';
import { playEventSound } from '../core/sound';

const FX_W = 960;
const FX_H = 540;

/**
 * Breaks a title in one or two lines so that every line can be split between words
 * around the central screen division (a lone word would have to jump to one side).
 */
export function lines(title: string): string[] {
  const words = title.trim().split(/\s+/);
  const imbalance = (ws: string[]) => {
    if (ws.length < 2) return 1000;
    let best = Infinity;
    for (let i = 1; i < ws.length; i++) best = Math.min(best, Math.abs(ws.slice(0, i).join(' ').length - ws.slice(i).join(' ').length));
    return best;
  };
  let bestLines = [title];
  let bestScore = title.length <= 20 ? imbalance(words) + title.length : Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i), b = words.slice(i);
    const longest = Math.max(a.join(' ').length, b.join(' ').length);
    const score = imbalance(a) + imbalance(b) + longest + 6;
    if (score < bestScore) {
      bestScore = score;
      bestLines = [a.join(' '), b.join(' ')];
    }
  }
  return bestLines;
}

export function EventOverlay() {
  const { event } = useStore(live);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startMs = event?.startMs ?? 0;
  const def = event?.def;

  useEffect(() => {
    if (!def) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const preset = presetFor(def.style, def.color);
    const dur = Math.max(3, def.durationSec);
    const seed = (startMs / 1000) | 0;
    let lastDraw = 0;
    const stop = onFrame((now) => {
      // 30 fps is plenty for chunky pixel particles and halves the GPU work
      if (now - lastDraw < 33) return;
      lastDraw = now;
      const t = (now - startMs) / 1000;
      if (t > dur) {
        ctx.clearRect(0, 0, FX_W, FX_H);
        return;
      }
      drawEventFx(ctx, FX_W, FX_H, preset, seed, t, dur, config.get().particleIntensity);
    });
    return () => {
      stop();
      ctx.clearRect(0, 0, FX_W, FX_H);
    };
  }, [def, startMs]);

  // som do evento, só quando ele começa agora (não ao recarregar no meio)
  useEffect(() => {
    if (def && event && event.elapsedMs < 5000) playEventSound(def.id);
  }, [def?.id, startMs]); // eslint-disable-line react-hooks/exhaustive-deps

  // CSS animations are synchronised to the event clock once, when the event appears
  // (re-applying a new delay every second would make them jump ahead).
  const wall = useWall();
  const elapsedAtMount = useMemo(() => (event ? event.elapsedMs / 1000 : 0), [def?.id, startMs]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!event || !def) return <canvas ref={canvasRef} className="fx-canvas" width={FX_W} height={FX_H} />;

    const dur = event.durationMs / 1000;
  const color = def.color || STYLE_COLOR[def.style];
  const titleLines = lines(def.title);
  const titleSize = Math.min(150, Math.floor(1500 / Math.max(...titleLines.map((l) => l.length))) );
  // title block sits above the horizontal division, subtitle below it
  const hSeam = wall?.seamsY.find((b) => Math.abs(b.center - 1080) < 400);
  const blockBottom = hSeam ? Math.min(1030, hSeam.center - hSeam.half - 12) : 1030;
  const subTop = hSeam ? Math.max(1096, hSeam.center + hSeam.half + 8) : 1096;
  const lineH = titleSize * 1.25;
  const top = blockBottom - lineH * titleLines.length;
  const subSize = Math.min(54, Math.floor(1700 / Math.max(1, def.subtitle.length)));
  const anim = { animationDelay: `${-elapsedAtMount}s` };

  return (
    <>
      <canvas ref={canvasRef} className="fx-canvas" width={FX_W} height={FX_H} />
      <div key={`${def.id}-${event.startMs}`} className={`event event-${def.style}`} style={{ ['--ev-color' as string]: color, ['--ev-dur' as string]: `${dur}s` }}>
        <div className="event-flash" style={anim} />
        <div className="event-rays" style={anim} />
        <div className="event-band" style={{ ...anim, top: top - 60, height: lineH * titleLines.length + 90 }} />
        <div className="event-title-wrap" style={anim}>
          {titleLines.map((l, i) => (
            <SeamLine key={i} className="event-title" text={l} cx={SCENE_W / 2} y={top + i * lineH} fontSize={titleSize} maxHalf={1800} />
          ))}
        </div>
        {def.subtitle && (
          <div className="event-sub-wrap" style={anim}>
            <div className="event-sub-band" style={{ top: subTop, height: 150, width: Math.max(1420, textWidth(def.subtitle, subSize) + 220) }} />
            <SeamLine className="event-sub" text={def.subtitle} cx={SCENE_W / 2} y={subTop + 75 - subSize / 2} fontSize={subSize} maxHalf={1800} />
          </div>
        )}
        {def.style === 'lunch' && (
          <div className="event-battery" style={anim}>
            <div className="event-battery-fill" style={anim} />
          </div>
        )}
        {def.style === 'final' && <div className="event-warning" style={anim} />}
        {def.style === 'daily' && (
          <div className="event-daily" style={anim}>
            <div className="event-daily-radar" style={anim} />
            <SeamLine className="event-badge event-daily-badge" text="» REUNIÃO DIÁRIA «" cx={SCENE_W / 2} y={top - 170} fontSize={44} />
          </div>
        )}
        {def.style === 'kickoff' && (
          <div className="event-badge-wrap" style={anim}>
            <SeamLine className="event-badge" text="» DAILY CONCLUÍDA · MISSÃO DO DIA LIBERADA «" cx={SCENE_W / 2} y={top - 170} fontSize={44} />
          </div>
        )}
        {(def.style === 'weekend' || def.style === 'done') && (
          <div className="event-badge-wrap" style={anim}>
            <SeamLine className="event-badge" text={def.style === 'weekend' ? '» CONQUISTA DESBLOQUEADA «' : '» OBJETIVO CONCLUÍDO «'} cx={SCENE_W / 2} y={top - 170} fontSize={44} />
          </div>
        )}
      </div>
    </>
  );
}

const STYLE_COLOR: Record<string, string> = {
  start: '#5ff7ff',
  daily: '#3dff9a',
  lunch: '#ffd23f',
  return: '#ff8a2f',
  final: '#ff3b3b',
  done: '#ffd23f',
  weekend: '#ff4fd8',
  kickoff: '#ffd23f',
  custom: '#ffd23f',
};
