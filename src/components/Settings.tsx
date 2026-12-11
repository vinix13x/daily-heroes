import { useState, type ReactNode } from 'react';
import { BUILTIN_SHEETS, PLATFORMS, defaultConfig, platformById } from '../config/defaults';
import { clearConfig, normalizeConfig, sheetStore } from '../config/storage';
import type { AnimMode, EventAnchor, EventDef, EventStyle, HeroConfig } from '../config/types';
import { todaysEvents } from '../core/schedule';
import { WEEKDAY_NAMES, WEEKDAY_SHORT, isValidTimeZone, pad2, zonedParts } from '../core/time';
import { sheetKey, type LoadedSheet } from '../sprites/loader';
import { clock, config, live, nowMs, previewEvent, saveState, sheets, ui, updateConfig, updateEvent, updateHero, useStore } from '../state/store';

// ------------------------------------------------------------------ small form helpers

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="st-field">
      <span className="st-label">{label}</span>
      <span className="st-control">{children}</span>
      {hint && <span className="st-hint">{hint}</span>}
    </label>
  );
}

function Num({ value, onChange, min, max, step = 1, suffix }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; suffix?: string }) {
  return (
    <span className="st-num">
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
      <input type="number" min={min} max={max} step={step} value={value} onChange={(e) => e.target.value !== '' && onChange(Math.min(max, Math.max(min, +e.target.value)))} />
      {suffix && <em>{suffix}</em>}
    </span>
  );
}

function Check({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="st-check">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function FrameThumb({ sheet, index, height, state, onClick }: { sheet: LoadedSheet; index: number; height: number; state?: 'idle' | 'action' | null; onClick?: () => void }) {
  const { cellW, cellH, cols, frames } = sheet.atlas;
  const f = frames[index];
  if (!f) return null;
  const s = height / cellH;
  const rows = Math.ceil(frames.length / cols);
  return (
    <button
      type="button"
      className={`st-frame ${state ? 'is-' + state : ''}`}
      onClick={onClick}
      title={`Quadro ${index}`}
      style={{
        width: cellW * s,
        height,
        backgroundImage: `url(${sheet.url})`,
        backgroundSize: `${cellW * cols * s}px ${cellH * rows * s}px`,
        backgroundPosition: `-${f.col * cellW * s}px -${f.row * cellH * s}px`,
      }}
    >
      <b>{index}</b>
    </button>
  );
}

// ------------------------------------------------------------------ heroes

function HeroThumb({ hero }: { hero: HeroConfig }) {
  const map = useStore(sheets);
  const key = sheetKey(hero.sheet, hero.analyzer);
  const st = key ? map[key] : undefined;
  if (!st) return <div className="st-thumb is-empty">?</div>;
  if (st.status === 'loading') return <div className="st-thumb is-empty">…</div>;
  if (st.status === 'error' || !st.sheet) return <div className="st-thumb is-empty">!</div>;
  if (st.sheet.portraitUrl) return <div className="st-thumb" style={{ backgroundImage: `url(${st.sheet.portraitUrl})` }} />;
  return <FrameThumb sheet={st.sheet} index={0} height={48} />;
}

function HeroesTab() {
  const cfg = useStore(config);
  const u = useStore(ui);
  const map = useStore(sheets);
  const hero = cfg.heroes.find((h) => h.id === u.selectedHero) ?? cfg.heroes[0];
  const key = sheetKey(hero.sheet, hero.analyzer);
  const st = key ? map[key] : undefined;
  const sheet = st?.status === 'ready' ? st.sheet : undefined;
  const set = (p: Partial<HeroConfig>) => updateHero(hero.id, p);
  const [uploadError, setUploadError] = useState('');

  const customSheets = cfg.heroes.map((h) => h.sheet).filter((s): s is Extract<HeroConfig['sheet'], { kind: 'custom' }> => !!s && s.kind === 'custom');
  const sheetValue = hero.sheet ? (hero.sheet.kind === 'builtin' ? `b:${hero.sheet.id}` : `c:${hero.sheet.key}`) : '';

  const onUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError('');
    if (!/^image\/(png|webp|gif|jpeg)$/.test(file.type)) {
      setUploadError('Use uma imagem PNG (de preferência com fundo transparente).');
      return;
    }
    try {
      const k = `custom-${Date.now()}`;
      await sheetStore.put(k, file);
      // a new sheet: reset frame lists so the automatic analysis decides
      set({ sheet: { kind: 'custom', key: k, name: file.name }, idle: [], action: [], visible: true });
    } catch (e) {
      setUploadError(`Não foi possível salvar a imagem: ${(e as Error).message}`);
    }
  };

  const cycle = (i: number) => {
    const inIdle = hero.idle.includes(i), inAction = hero.action.includes(i);
    if (!inIdle && !inAction) set({ idle: [...hero.idle, i].sort((a, b) => a - b) });
    else if (inIdle) set({ idle: hero.idle.filter((x) => x !== i), action: [...hero.action, i].sort((a, b) => a - b) });
    else set({ action: hero.action.filter((x) => x !== i) });
  };

  const autoFrames = () => {
    if (!sheet) return;
    const fr = sheet.atlas.frames;
    const row0 = fr.map((f, i) => (f.sheetRow === 0 ? i : -1)).filter((i) => i >= 0);
    const rest = fr.map((f, i) => (f.sheetRow > 0 ? i : -1)).filter((i) => i >= 0);
    set({ idle: row0.length ? row0 : fr.map((_, i) => i), action: rest });
  };

  return (
    <div className="st-heroes">
      <div className="st-hero-list">
        {cfg.heroes.map((h) => (
          <button key={h.id} type="button" className={`st-hero-item ${h.id === hero.id ? 'is-active' : ''} ${!h.visible || !h.sheet ? 'is-off' : ''}`} onClick={() => ui.set((s) => ({ ...s, selectedHero: h.id }))}>
            <HeroThumb hero={h} />
            <span>{h.name || '(sem nome)'}</span>
          </button>
        ))}
      </div>
      <div className="st-hero-detail">
        <p className="st-tip">Com esta aba aberta, arraste o personagem na tela para posicioná-lo e use a roda do mouse sobre ele para mudar o tamanho.</p>
        <Field label="Nome do funcionário">
          <input type="text" value={hero.name} maxLength={24} onChange={(e) => set({ name: e.target.value.toUpperCase() })} />
        </Field>
        <Check value={hero.visible} onChange={(v) => set({ visible: v })} label="Exibir este personagem" />

        <h4>Folha de sprites</h4>
        <Field label="Imagem">
          <select
            value={sheetValue}
            onChange={(e) => {
              const v = e.target.value;
              if (!v) return set({ sheet: null });
              if (v.startsWith('b:')) return set({ sheet: { kind: 'builtin', id: v.slice(2) }, idle: [], action: [] });
              const c = customSheets.find((s) => `c:${s.key}` === v);
              if (c) set({ sheet: c });
            }}
          >
            <option value="">— nenhuma —</option>
            {BUILTIN_SHEETS.map((id) => (
              <option key={id} value={`b:${id}`}>
                {id} (fornecida)
              </option>
            ))}
            {[...new Map(customSheets.map((s) => [s.key, s])).values()].map((s) => (
              <option key={s.key} value={`c:${s.key}`}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Carregar nova folha" hint="PNG com os quadros do personagem. O sistema detecta sozinho os quadros, o retrato e a ordem.">
          <input type="file" accept="image/png,image/webp,image/gif,image/jpeg" onChange={(e) => onUpload(e.target.files?.[0])} />
        </Field>
        {uploadError && <p className="st-error">{uploadError}</p>}
        {st?.status === 'loading' && <p className="st-note">Analisando a folha de sprites…</p>}
        {st?.status === 'error' && <p className="st-error">{st.error}</p>}
        {sheet && (
          <>
            <p className="st-note">
              {sheet.atlas.frames.length} quadros detectados em {sheet.atlas.rows} linha(s) · quadro {sheet.atlas.cellW}×{sheet.atlas.cellH} px · retrato{' '}
              {sheet.portraitUrl ? 'separado' : 'não encontrado'}
            </p>
            <div className="st-frames">
              {sheet.atlas.frames.map((_, i) => (
                <FrameThumb key={i} sheet={sheet} index={i} height={76} state={hero.idle.includes(i) ? 'idle' : hero.action.includes(i) ? 'action' : null} onClick={() => cycle(i)} />
              ))}
            </div>
            <p className="st-legend">
              Clique num quadro para alternar: <span className="lg-idle">parado/movimento</span> → <span className="lg-action">poder</span> → fora da animação.{' '}
              <button type="button" className="st-link" onClick={autoFrames}>
                Seleção automática
              </button>
            </p>
          </>
        )}
        <details>
          <summary>Ajustes da análise automática</summary>
          <Field label="União de partes próximas" hint="Aumente se partes soltas de um quadro (efeitos, objetos) virarem quadros separados.">
            <Num value={hero.analyzer.joinRadius} min={0} max={24} onChange={(v) => set({ analyzer: { ...hero.analyzer, joinRadius: v } })} suffix="px" />
          </Field>
          <Check value={hero.analyzer.ignorePortrait} onChange={(v) => set({ analyzer: { ...hero.analyzer, ignorePortrait: v } })} label="Não separar retrato (usar todas as figuras como quadros)" />
        </details>

        <h4>Animação</h4>
        <Field label="Tipo">
          <select value={hero.mode} onChange={(e) => set({ mode: e.target.value as AnimMode })}>
            <option value="loop">Sequência animada (quadros em ciclo)</option>
            <option value="poses">Poses (cada quadro é uma pose mantida por alguns segundos)</option>
            <option value="leader">Líder (olha a equipe de um lado ao outro)</option>
          </select>
        </Field>
        {hero.mode === 'loop' && <Check value={hero.pingpong} onChange={(v) => set({ pingpong: v })} label="Ir e voltar (vai-e-vem suave)" />}
        <Field label="Velocidade">
          <Num value={hero.speed} min={0.1} max={3} step={0.05} onChange={(v) => set({ speed: v })} suffix="×" />
        </Field>
        <Field label="Poder a cada (média)">
          <Num value={hero.actionEvery} min={4} max={120} onChange={(v) => set({ actionEvery: v })} suffix="s" />
        </Field>
        <Field label="Cor dos efeitos de poder">
          <span className="st-inline">
            <input type="color" value={hero.color || sheet?.atlas.themeColor || '#5ff7ff'} onChange={(e) => set({ color: e.target.value })} />
            <Check value={!hero.color} onChange={(v) => set({ color: v ? '' : sheet?.atlas.themeColor || '#5ff7ff' })} label="automática" />
          </span>
        </Field>

        <h4>Posição e tamanho</h4>
        <Field label="Plataforma">
          <select
            value=""
            onChange={(e) => {
              const p = platformById(e.target.value);
              set({ x: p.x, y: p.y, height: p.height, mirror: p.mirror });
            }}
          >
            <option value="">Mover para…</option>
            {PLATFORMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Horizontal (pés)">
          <Num value={hero.x} min={0} max={1} step={0.001} onChange={(v) => set({ x: v })} />
        </Field>
        <Field label="Vertical (pés)">
          <Num value={hero.y} min={0} max={1} step={0.001} onChange={(v) => set({ y: v })} />
        </Field>
        <Field label="Altura (fração da tela)">
          <Num value={hero.height} min={0.04} max={0.6} step={0.001} onChange={(v) => set({ height: v })} />
        </Field>
        <Check value={hero.mirror} onChange={(v) => set({ mirror: v })} label="Espelhar (virar para o outro lado)" />
        <Field label="Nome">
          <select value={hero.namePosition} onChange={(e) => set({ namePosition: e.target.value as HeroConfig['namePosition'] })}>
            <option value="below">abaixo do personagem</option>
            <option value="above">acima do personagem</option>
            <option value="none">sem nome (a cápsula já mostra o número)</option>
          </select>
        </Field>
        <Field label="Ajuste vertical do nome">
          <Num value={hero.nameOffset} min={-0.1} max={0.1} step={0.001} onChange={(v) => set({ nameOffset: v })} />
        </Field>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ schedule

function ScheduleTab() {
  const cfg = useStore(config);
  const [tz, setTz] = useState(cfg.timeZone);
  const setDay = (d: number, p: Partial<(typeof cfg.schedule)[number]>) =>
    updateConfig((c) => ({ ...c, schedule: c.schedule.map((s, i) => (i === d ? { ...s, ...p } : s)) }));
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <div>
      <table className="st-table">
        <thead>
          <tr>
            <th>Dia</th>
            <th>Expediente</th>
            <th>Entrada</th>
            <th>Almoço</th>
            <th>Retorno</th>
            <th>Saída</th>
          </tr>
        </thead>
        <tbody>
          {order.map((d) => {
            const s = cfg.schedule[d];
            return (
              <tr key={d} className={s.enabled ? '' : 'is-off'}>
                <td>{WEEKDAY_NAMES[d].toLowerCase()}</td>
                <td>
                  <input type="checkbox" checked={s.enabled} onChange={(e) => setDay(d, { enabled: e.target.checked })} />
                </td>
                {(['start', 'lunchStart', 'lunchEnd', 'end'] as const).map((k) => (
                  <td key={k}>
                    <input type="time" value={s[k]} disabled={!s.enabled} onChange={(e) => e.target.value && setDay(d, { [k]: e.target.value })} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="st-hint">Para um dia sem almoço, use o mesmo horário em “Almoço” e “Retorno”.</p>
      <Field label="Fuso horário (IANA)" hint={isValidTimeZone(tz) ? 'Ex.: America/Fortaleza, America/Sao_Paulo' : 'Fuso horário inválido — não aplicado.'}>
        <input
          type="text"
          value={tz}
          onChange={(e) => {
            setTz(e.target.value);
            if (isValidTimeZone(e.target.value)) updateConfig((c) => ({ ...c, timeZone: e.target.value }));
          }}
        />
      </Field>
      <Field label="Reta final (minutos antes da saída)">
        <Num value={cfg.finalStretchMin} min={1} max={60} onChange={(v) => updateConfig((c) => ({ ...c, finalStretchMin: v }))} />
      </Field>
      <h4>Textos do cronômetro</h4>
      {(
        [
          ['before', 'Antes da entrada'],
          ['morning', 'Manhã (até o almoço)'],
          ['lunch', 'Almoço'],
          ['afternoon', 'Tarde (até a saída)'],
          ['after', 'Após o expediente'],
          ['off', 'Fim de semana / folga'],
        ] as const
      ).map(([k, l]) => (
        <Field key={k} label={l}>
          <input type="text" value={cfg.labels[k]} maxLength={34} onChange={(e) => updateConfig((c) => ({ ...c, labels: { ...c.labels, [k]: e.target.value.toUpperCase() } }))} />
        </Field>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ events

const ANCHORS: [EventAnchor, string][] = [
  ['start', 'Entrada'],
  ['lunchStart', 'Início do almoço'],
  ['lunchEnd', 'Retorno do almoço'],
  ['end', 'Saída'],
  ['time', 'Horário fixo'],
];
const STYLES: [EventStyle, string][] = [
  ['start', 'Início (energia ciano)'],
  ['daily', 'Daily (reunião, radar verde)'],
  ['lunch', 'Recarga (bateria)'],
  ['return', 'De volta à ação'],
  ['final', 'Alerta de reta final'],
  ['done', 'Missão cumprida (fogos)'],
  ['weekend', 'Conquista (fogos + confete)'],
  ['kickoff', 'Bom expediente (festa máxima)'],
  ['custom', 'Comemorativo (cor própria)'],
];

function EventCard({ ev }: { ev: EventDef }) {
  const set = (p: Partial<EventDef>) => updateEvent(ev.id, p);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className={`st-event ${ev.enabled ? '' : 'is-off'}`}>
      <div className="st-event-head">
        <input type="checkbox" checked={ev.enabled} onChange={(e) => set({ enabled: e.target.checked })} title="Ativo" />
        <strong>{ev.title || '(sem título)'}</strong>
        <button type="button" onClick={() => previewEvent(ev)}>
          ▶ Testar
        </button>
      </div>
      <details>
        <summary>Editar</summary>
        <Field label="Título">
          <input type="text" value={ev.title} maxLength={40} onChange={(e) => set({ title: e.target.value.toUpperCase() })} />
        </Field>
        <Field label="Subtítulo">
          <input type="text" value={ev.subtitle} maxLength={48} onChange={(e) => set({ subtitle: e.target.value.toUpperCase() })} />
        </Field>
        <Field label="Momento">
          <select value={ev.anchor} onChange={(e) => set({ anchor: e.target.value as EventAnchor })}>
            {ANCHORS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        {ev.anchor === 'time' ? (
          <Field label="Horário">
            <input type="time" value={ev.time} onChange={(e) => e.target.value && set({ time: e.target.value })} />
          </Field>
        ) : (
          <Field label="Deslocamento" hint="Minutos em relação ao momento (negativo = antes).">
            <Num value={ev.offsetMin} min={-240} max={240} onChange={(v) => set({ offsetMin: v })} suffix="min" />
          </Field>
        )}
        <Field label="Dias">
          <span className="st-days">
            {WEEKDAY_SHORT.map((d, i) => (
              <label key={i}>
                <input type="checkbox" checked={ev.days.includes(i)} onChange={(e) => set({ days: e.target.checked ? [...ev.days, i].sort() : ev.days.filter((x) => x !== i) })} />
                {d}
              </label>
            ))}
          </span>
        </Field>
        <Field label="Data (opcional)" hint="MM-DD repete todo ano (ex.: 12-25); AAAA-MM-DD acontece uma vez. Vazio = todos os dias marcados.">
          <input type="text" value={ev.date} placeholder="MM-DD" maxLength={10} onChange={(e) => set({ date: e.target.value.trim() })} />
        </Field>
        <Field label="Duração">
          <Num value={ev.durationSec} min={4} max={120} onChange={(v) => set({ durationSec: v })} suffix="s" />
        </Field>
        <Field label="Efeito visual">
          <select value={ev.style} onChange={(e) => set({ style: e.target.value as EventStyle })}>
            {STYLES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Cor (opcional)">
          <span className="st-inline">
            <input type="color" value={ev.color || '#ffd23f'} onChange={(e) => set({ color: e.target.value })} />
            <Check value={!ev.color} onChange={(v) => set({ color: v ? '' : '#ffd23f' })} label="padrão do efeito" />
          </span>
        </Field>
        <button
          type="button"
          className="st-danger"
          onClick={() => {
            if (!confirm) return setConfirm(true);
            updateConfig((c) => ({ ...c, events: c.events.filter((e) => e.id !== ev.id) }));
          }}
        >
          {confirm ? 'Clique de novo para remover' : 'Remover evento'}
        </button>
      </details>
    </div>
  );
}

function EventsTab() {
  const cfg = useStore(config);
  useStore(live);
  const today = todaysEvents(cfg, nowMs());
  return (
    <div>
      <p className="st-note">
        Hoje:{' '}
        {today.length
          ? today.map((e) => {
              const p = zonedParts(e.at, cfg.timeZone);
              return `${pad2(p.hour)}:${pad2(p.minute)} ${e.def.title}`;
            }).join(' · ')
          : 'nenhum evento programado.'}
      </p>
      {cfg.events.map((e) => (
        <EventCard key={e.id} ev={e} />
      ))}
      <button
        type="button"
        className="st-primary"
        onClick={() =>
          updateConfig((c) => ({
            ...c,
            events: [
              ...c.events,
              { id: `ev-${Date.now()}`, enabled: true, title: 'FELIZ ANIVERSÁRIO!', subtitle: 'PARABÉNS, HERÓI!', anchor: 'time', time: '10:00', offsetMin: 0, days: [1, 2, 3, 4, 5], date: '', durationSec: 20, style: 'custom', color: '#ff4fd8' },
            ],
          }))
        }
      >
        + Adicionar evento comemorativo
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ videowall

function VideoWallTab() {
  const cfg = useStore(config);
  const v = cfg.videowall;
  const set = (p: Partial<typeof v>) => updateConfig((c) => ({ ...c, videowall: { ...c.videowall, ...p } }));
  return (
    <div>
      <p className="st-note">
        Resolução detectada: {window.innerWidth}×{window.innerHeight} px ({Math.round(window.innerWidth * devicePixelRatio)}×{Math.round(window.innerHeight * devicePixelRatio)} físicos). As linhas magenta mostram as divisões entre os televisores.
      </p>
      <Field label="Colunas de televisores">
        <Num value={v.cols} min={1} max={6} onChange={(x) => set({ cols: x })} />
      </Field>
      <Field label="Linhas de televisores">
        <Num value={v.rows} min={1} max={6} onChange={(x) => set({ rows: x })} />
      </Field>
      <Field label="Compensação horizontal das bordas" hint="Largura total (em pixels da tela) da moldura entre duas TVs lado a lado. 0 = desligado.">
        <Num value={v.bezelX} min={0} max={300} onChange={(x) => set({ bezelX: x })} suffix="px" />
      </Field>
      <Field label="Compensação vertical das bordas" hint="Altura total da moldura entre a TV de cima e a de baixo.">
        <Num value={v.bezelY} min={0} max={300} onChange={(x) => set({ bezelY: x })} suffix="px" />
      </Field>
      <Field label="Margem dos textos na divisão vertical" hint="Distância mínima entre as informações e a divisão entre TVs lado a lado (unidades da cena 4K). Aumente se letras somem perto da emenda do meio.">
        <Num value={v.safeMarginX} min={0} max={300} onChange={(x) => set({ safeMarginX: x })} />
      </Field>
      <Field label="Margem dos textos na divisão horizontal" hint="Distância mínima entre as informações e a divisão entre a TV de cima e a de baixo (unidades da cena 4K).">
        <Num value={v.safeMargin} min={0} max={200} onChange={(x) => set({ safeMargin: x })} />
      </Field>
      <Field label="Ajuste à tela">
        <select value={v.fit} onChange={(e) => set({ fit: e.target.value as 'contain' | 'cover' })}>
          <option value="contain">Mostrar tudo (faixas se a proporção não for 16:9)</option>
          <option value="cover">Preencher (corta as sobras)</option>
        </select>
      </Field>
      <Check value={v.showGuides} onChange={(x) => set({ showGuides: x })} label="Mostrar guias das divisões também fora das configurações" />
      <p className="st-hint">Dica de calibração: com as guias visíveis, aumente a compensação até que as linhas do cenário (corrimãos, janelas) continuem retas de uma TV para a outra.</p>
      <button type="button" className="st-primary" onClick={() => toggleFullscreen()}>
        Alternar tela cheia (tecla F)
      </button>
    </div>
  );
}

export function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}

// ------------------------------------------------------------------ general

function GeneralTab() {
  const cfg = useStore(config);
  const c = useStore(clock);
  const [sim, setSim] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [importMsg, setImportMsg] = useState('');

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'daily-heroes-config.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const importJson = async (f: File | undefined) => {
    if (!f) return;
    try {
      const next = normalizeConfig(JSON.parse(await f.text()));
      updateConfig(() => next);
      setImportMsg('Configuração importada.');
    } catch {
      setImportMsg('Arquivo inválido.');
    }
  };

  return (
    <div>
      <Field label="Velocidade geral das animações">
        <Num value={cfg.animationSpeed} min={0.2} max={3} step={0.05} onChange={(v) => updateConfig((x) => ({ ...x, animationSpeed: v }))} suffix="×" />
      </Field>
      <Field label="Intensidade das partículas dos eventos">
        <Num value={cfg.particleIntensity} min={0} max={1.5} step={0.05} onChange={(v) => updateConfig((x) => ({ ...x, particleIntensity: v }))} />
      </Field>
      <Check value={cfg.scanlines} onChange={(v) => updateConfig((x) => ({ ...x, scanlines: v }))} label="Efeito de linhas de varredura (CRT)" />
      <Field label="Recarregar a página diariamente às" hint="Mantém a exibição estável em uso contínuo (as configurações são preservadas). Vazio = nunca.">
        <input type="time" value={cfg.dailyReload} onChange={(e) => updateConfig((x) => ({ ...x, dailyReload: e.target.value }))} />
      </Field>

      <h4>Simular horário (para testes)</h4>
      <p className="st-hint">Útil para conferir os períodos e eventos. O relógio continua correndo a partir do horário escolhido. Também funciona pela URL: ?t=2026-12-11T14:58:00</p>
      <span className="st-inline">
        <input type="datetime-local" step={1} value={sim} onChange={(e) => setSim(e.target.value)} />
        <button
          type="button"
          onClick={() => {
            const t = Date.parse(sim + (sim.length === 16 ? ':00' : '') + '-03:00');
            if (!Number.isNaN(t)) clock.set({ offset: t - Date.now(), frozen: false });
          }}
        >
          Aplicar
        </button>
        <button type="button" disabled={!c.offset} onClick={() => clock.set({ offset: 0, frozen: false })}>
          Horário real
        </button>
      </span>

      <h4>Backup</h4>
      <span className="st-inline">
        <button type="button" onClick={exportJson}>
          Exportar configurações
        </button>
        <label className="st-file">
          Importar…
          <input type="file" accept="application/json" onChange={(e) => importJson(e.target.files?.[0])} />
        </label>
      </span>
      {importMsg && <p className="st-note">{importMsg}</p>}
      <p className="st-hint">As folhas de sprites carregadas ficam salvas neste navegador; o arquivo exportado guarda apenas as configurações.</p>
      <button
        type="button"
        className="st-danger"
        onClick={() => {
          if (!confirmReset) return setConfirmReset(true);
          clearConfig();
          updateConfig(() => defaultConfig());
          setConfirmReset(false);
        }}
      >
        {confirmReset ? 'Clique de novo para restaurar o padrão' : 'Restaurar configurações padrão'}
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ panel

const TABS: [string, string][] = [
  ['herois', 'Heróis'],
  ['expediente', 'Expediente'],
  ['eventos', 'Eventos'],
  ['videowall', 'Videowall'],
  ['geral', 'Geral'],
];

export function SettingsPanel() {
  const u = useStore(ui);
  const save = useStore(saveState);
  if (!u.settingsOpen) return null;
  return (
    <aside className="settings" onKeyDown={(e) => e.stopPropagation()}>
      <header>
        <h2>DAILY HEROES · CONFIGURAÇÕES</h2>
        <span className={`st-saved ${save.error ? 'is-error' : save.saved ? '' : 'is-pending'}`}>{save.error ? 'Erro ao salvar' : save.saved ? '✓ Salvo neste computador' : 'Salvando…'}</span>
        <button type="button" className="st-close" onClick={() => ui.set((s) => ({ ...s, settingsOpen: false }))} title="Fechar (Esc)">
          ✕
        </button>
      </header>
      <nav>
        {TABS.map(([id, l]) => (
          <button key={id} type="button" className={u.tab === id ? 'is-active' : ''} onClick={() => ui.set((s) => ({ ...s, tab: id }))}>
            {l}
          </button>
        ))}
      </nav>
      <div className="st-body">
        {u.tab === 'herois' && <HeroesTab />}
        {u.tab === 'expediente' && <ScheduleTab />}
        {u.tab === 'eventos' && <EventsTab />}
        {u.tab === 'videowall' && <VideoWallTab />}
        {u.tab === 'geral' && <GeneralTab />}
      </div>
      <footer>F2 ou Ctrl+Alt+C abre/fecha · Esc fecha · F alterna tela cheia · as alterações são aplicadas e salvas na hora</footer>
    </aside>
  );
}
