import { useEffect, useMemo, useState } from 'react';
import { SCENE_H, SCENE_W } from '../config/defaults';
import { computeWallLayout } from '../core/videowall';
import { config, ui, useStore } from '../state/store';
import { Scene } from './Scene';
import { WallContext } from './wall';

function useViewport() {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return size;
}

/**
 * Fits the 4K scene to the available screen and, when bezel compensation is set,
 * renders one clipped copy of the scene per TV so the image continues "behind" the bezels.
 */
export function VideoWall() {
  const { w, h } = useViewport();
  const cfg = useStore(config);
  const uiState = useStore(ui);
  const layout = useMemo(() => computeWallLayout(w, h, SCENE_W, SCENE_H, cfg.videowall), [w, h, cfg.videowall]);
  const guides = cfg.videowall.showGuides || (uiState.settingsOpen && uiState.tab === 'videowall');
  const cols = Math.max(1, cfg.videowall.cols), rows = Math.max(1, cfg.videowall.rows);

  return (
    <WallContext.Provider value={layout}>
      <div className="wall">
        {layout.tiles.map((t, i) => (
          <div key={i} className="tile" style={{ left: t.x, top: t.y, width: t.w, height: t.h }}>
            <div
              className="scene-holder"
              style={{ transform: `translate(${layout.sceneX - t.vx}px, ${layout.sceneY - t.vy}px) scale(${layout.scale})` }}
            >
              <Scene />
            </div>
          </div>
        ))}
        {guides && (
          <div className="guides">
            {Array.from({ length: cols - 1 }, (_, i) => (
              <div key={`x${i}`} className="guide-x" style={{ left: ((i + 1) * w) / cols }} />
            ))}
            {Array.from({ length: rows - 1 }, (_, i) => (
              <div key={`y${i}`} className="guide-y" style={{ top: ((i + 1) * h) / rows }} />
            ))}
            <div className="guide-info">
              {w}×{h} px · escala {layout.scale.toFixed(3)} · {cols}×{rows} telas · borda {cfg.videowall.bezelX}/{cfg.videowall.bezelY} px
            </div>
          </div>
        )}
      </div>
    </WallContext.Provider>
  );
}
