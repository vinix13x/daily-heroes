import { useEffect, useState } from 'react';
import { config, preload, PRELOAD_FADE_MS, useStore } from '../state/store';

/**
 * Tela de carregamento: cobre o painel até as folhas de todos os heróis, os fundos e as fontes ficarem prontos
 * (store.preload). No videowall desenha um cartão no meio de cada TV, para nada cair atrás das divisórias.
 */
export function LoadingScreen() {
  const p = useStore(preload);
  const cfg = useStore(config);
  const [gone, setGone] = useState(false);
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });

  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  useEffect(() => {
    if (!p.finished) return;
    const t = setTimeout(() => setGone(true), PRELOAD_FADE_MS);
    return () => clearTimeout(t);
  }, [p.finished]);
  if (gone) return null;

  const cols = Math.max(1, Math.round(cfg.videowall.cols));
  const rows = Math.max(1, Math.round(cfg.videowall.rows));
  const tileW = size.w / cols;
  const tileH = size.h / rows;
  const font = Math.max(10, Math.min(tileW / 34, tileH / 16));

  // as folhas dos heróis são quase todo o trabalho: 90% da barra; fundos e fontes, os outros 10%
  const extras = (p.imagesDone + (p.fonts ? 1 : 0)) / (p.imagesTotal + 1);
  const frac = p.finished ? 1 : p.sheetsTotal === 0 ? 0 : Math.min(1, 0.9 * (p.sheetsDone / p.sheetsTotal) + 0.1 * extras);
  const msg = p.finished ? 'HERÓIS PRONTOS!' : p.sheetsDone < p.sheetsTotal || p.sheetsTotal === 0 ? 'CARREGANDO HERÓIS' : 'PREPARANDO O CENÁRIO';
  const blocks = 20;
  const filled = Math.round(frac * blocks);

  return (
    <div className={`loading ${p.finished ? 'is-done' : ''}`} style={{ ['--fade' as string]: `${PRELOAD_FADE_MS}ms` }}>
      {Array.from({ length: cols * rows }, (_, i) => (
        <div
          key={i}
          className="loading-tile"
          style={{ left: (i % cols) * tileW, top: Math.floor(i / cols) * tileH, width: tileW, height: tileH, fontSize: font }}
        >
          <div className="loading-card">
            <div className="loading-title">DAILY HEROES</div>
            <div className="loading-msg">{msg}</div>
            <div className="loading-bar" aria-hidden>
              {Array.from({ length: blocks }, (_, b) => (
                <i key={b} className={b < filled ? 'on' : ''} />
              ))}
            </div>
            <div className="loading-count">
              {p.sheetsTotal > 0 ? `${Math.min(p.sheetsDone, p.sheetsTotal)} / ${p.sheetsTotal} FOLHAS · ${Math.round(frac * 100)}%` : 'INICIANDO…'}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
