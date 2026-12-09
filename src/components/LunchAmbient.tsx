import { SCENE_W } from '../config/defaults';
import { live, useStore } from '../state/store';
import { SeamLine } from './wall';

const CX = SCENE_W / 2;
const TOP = 1720;
const BAT_W = 460;
const BAT_H = 150;
const CELLS = 10;

/**
 * Cena do almoço: fica na tela durante todo o intervalo (não só no aviso de 12:00).
 * Uma bateria no disco central enche conforme o intervalo passa, com faíscas e vapor subindo.
 */
export function LunchAmbient() {
  const { status, event } = useStore(live);
  if (status.period !== 'lunch' || event) return null;
  const pct = Math.round(status.progress * 100);
  const full = Math.min(CELLS, Math.floor(status.progress * CELLS + 0.0001));
  return (
    <div className="lunch">
      <SeamLine className="lunch-title" text="RECARREGANDO AS ENERGIAS" cx={CX} y={TOP - 72} fontSize={40} />
      <div className="lunch-battery" style={{ left: CX - BAT_W / 2, top: TOP, width: BAT_W, height: BAT_H }}>
        {Array.from({ length: CELLS }, (_, i) => (
          <i key={i} className={i < full ? 'is-full' : i === full ? 'is-charging' : ''} />
        ))}
      </div>
      <SeamLine className="lunch-pct" text={`${pct}%`} cx={CX} y={TOP + BAT_H + 24} fontSize={36} />
      <div className="lunch-sparks" style={{ left: CX - BAT_W / 2, top: TOP - 40, width: BAT_W }}>
        {Array.from({ length: 16 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 41) % 100}%`, animationDelay: `${-((i * 0.37) % 3)}s`, animationDuration: `${2.4 + ((i * 7) % 5) * 0.3}s` }} />
        ))}
      </div>
    </div>
  );
}
