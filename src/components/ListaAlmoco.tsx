import { useEffect, useState, useSyncExternalStore } from 'react';
import { SCENE_W } from '../config/defaults';
import { ouvirLista, type Lista } from '../core/recado';

const K = SCENE_W / 1672;
/** monitor da esquerda do cenário (o do globo), em coordenadas do fundo */
const MON = { x: 29, y: 89, w: 205, h: 123 };
/** quanto tempo a lista fica grande quando chega */
const DESTAQUE_MS = 25000;

let atual: { lista: Lista; aoVivo: boolean } | null = null;
const ouvintes = new Set<() => void>();
let iniciado = false;
let timer: ReturnType<typeof setTimeout> | undefined;
function iniciar() {
  if (iniciado) return;
  iniciado = true;
  ouvirLista((l, aoVivo) => {
    clearTimeout(timer);
    atual = l ? { lista: l, aoVivo } : null;
    ouvintes.forEach((f) => f());
    if (l) timer = setTimeout(() => {
      if (atual?.lista.id === l.id) {
        atual = null;
        ouvintes.forEach((f) => f());
      }
    }, Math.max(0, l.ate - Date.now()));
  });
}
function useLista() {
  useEffect(iniciar, []);
  return useSyncExternalStore(
    (l) => {
      ouvintes.add(l);
      return () => ouvintes.delete(l);
    },
    () => atual,
  );
}

/** A lista no monitor da esquerda do cenário (fica lá até sair do ar). */
export function ListaMonitor({ rect }: { rect?: { x: number; y: number; w: number; h: number } }) {
  const a = useLista();
  const [falhou, setFalhou] = useState<string | null>(null);
  if (!a || falhou === a.lista.id) return null;
  return (
    <div className="lista-monitor" style={rect ? { left: rect.x, top: rect.y, width: rect.w, height: rect.h } : { left: MON.x * K, top: MON.y * K, width: MON.w * K, height: MON.h * K }}>
      <div className="lista-monitor-titulo">LISTA DO ALMOCO</div>
      <img src={a.lista.url} alt="" draggable={false} onError={() => setFalhou(a.lista.id)} />
    </div>
  );
}

/** Quando a lista acaba de chegar, ela aparece grande numa TV por alguns segundos. */
export function ListaDestaque() {
  const a = useLista();
  const [, tick] = useState(0);
  // a hora de chegada vem do servidor: usa o momento em que o painel recebeu
  const [recebida, setRecebida] = useState<{ id: string; ms: number } | null>(null);
  useEffect(() => {
    if (a?.aoVivo && recebida?.id !== a.lista.id) setRecebida({ id: a.lista.id, ms: Date.now() });
  }, [a, recebida]);
  useEffect(() => {
    if (!recebida) return;
    const t = setTimeout(() => tick((n) => n + 1), Math.max(0, recebida.ms + DESTAQUE_MS - Date.now()) + 50);
    return () => clearTimeout(t);
  }, [recebida]);
  if (!a || !a.aoVivo || !recebida || recebida.id !== a.lista.id || Date.now() > recebida.ms + DESTAQUE_MS) return null;
  return (
    <div className="lista-destaque">
      <div className="lista-destaque-box">
        <div className="lista-destaque-titulo">LISTA DO ALMOCO CHEGOU!</div>
        <img src={a.lista.url} alt="" draggable={false} />
      </div>
    </div>
  );
}
