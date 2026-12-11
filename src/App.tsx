import { Component, useEffect, type ReactNode } from 'react';
import background from './assets/background-syslae.png';
import fundoEscritorio from './assets/fundo-escritorio.png';
import { LoadingScreen } from './components/LoadingScreen';
import { SettingsPanel, toggleFullscreen } from './components/Settings';
import { VideoWall } from './components/VideoWall';
import { measureGlyph } from './components/wall';
import { zonedParts } from './core/time';
import { config, ensureSheets, nowMs, startClock, startPreload, ui } from './state/store';

/** If anything ever crashes, show the error briefly and reload by itself (unattended display). */
class Guard extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: unknown) {
    return { error: String((e as Error)?.message ?? e) };
  }
  componentDidCatch() {
    setTimeout(() => location.reload(), 20000);
  }
  render() {
    if (this.state.error) return <div className="crash">RECARREGANDO HERÓIS… ({this.state.error})</div>;
    return this.props.children;
  }
}

function useDisplayBehaviour() {
  useEffect(() => {
    startClock();
    ensureSheets();
    startPreload([background, fundoEscritorio]);
    document.fonts?.ready.then(() => {
      measureGlyph();
      config.set((c) => ({ ...c })); // re-layout text with the real glyph width
    });

    // hotkeys
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
      if (e.key === 'F2' || (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'c')) {
        e.preventDefault();
        ui.set((u) => ({ ...u, settingsOpen: !u.settingsOpen }));
      } else if (e.key === 'Escape') {
        ui.set((u) => ({ ...u, settingsOpen: false }));
      } else if (!typing && (e.key === 'f' || e.key === 'F')) {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);

    // hide the mouse pointer when it is not moving
    let hideTimer: ReturnType<typeof setTimeout>;
    const onMove = () => {
      document.body.classList.remove('hide-cursor');
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => document.body.classList.add('hide-cursor'), 3000);
    };
    window.addEventListener('pointermove', onMove);
    onMove();

    // keep the screen awake while the page is visible
    let lock: { release: () => Promise<void> } | null = null;
    const wake = async () => {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
        if (document.visibilityState === 'visible' && nav.wakeLock) lock = await nav.wakeLock.request('screen');
      } catch {
        /* not available (e.g. some file:// contexts) */
      }
    };
    wake();
    document.addEventListener('visibilitychange', wake);

    // daily self-refresh for long unattended sessions
    const started = Date.now();
    const reloadTimer = setInterval(() => {
      const cfg = config.get();
      if (!cfg.dailyReload || ui.get().settingsOpen) return;
      const p = zonedParts(nowMs(), cfg.timeZone);
      const hhmm = `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
      if (hhmm === cfg.dailyReload && Date.now() - started > 10 * 60000) location.reload();
    }, 30000);

    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', wake);
      clearInterval(reloadTimer);
      lock?.release().catch(() => {});
    };
  }, []);
}

export default function App() {
  useDisplayBehaviour();
  return (
    <Guard>
      <VideoWall />
      <LoadingScreen />
      <SettingsPanel />
    </Guard>
  );
}
