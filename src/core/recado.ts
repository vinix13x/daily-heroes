/**
 * Recados do chefe em tempo real. A página /recado publica no canal do ntfy.sh e o painel escuta por SSE.
 * Corpo da mensagem: {"texto","para","dur"} (dur em segundos; 0 = até apagar) ou {"apagar":true}.
 */
export const RECADO_TOPICO = 'daily-heroes-recado-5e812a98f4cd20cdafd6';
// ?canal=xyz na URL troca o canal (para testar sem aparecer no painel da sala)
const canalTeste = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('canal') : null;
const BASE = `https://ntfy.sh/${canalTeste && /^[\w-]{8,64}$/.test(canalTeste) ? canalTeste : RECADO_TOPICO}`;

export interface Recado {
  id: string;
  texto: string;
  para: string;
  /** quando foi enviado (ms) */
  em: number;
  /** até quando fica na tela (ms); Infinity = até apagar */
  ate: number;
}

/** aoVivo = chegou agora pelo canal (toca som); false = recuperado ao abrir o painel (só mostra) */
type Ouvinte = (r: Recado | null, aoVivo: boolean) => void;

function interpretar(ev: { id?: string; time?: number; message?: string; event?: string }): Recado | null | undefined {
  if (ev.event && ev.event !== 'message') return undefined;
  try {
    const m = JSON.parse(ev.message ?? '');
    if (m.apagar) return null;
    const texto = String(m.texto ?? '').trim().slice(0, 140);
    if (!texto) return undefined;
    const em = (ev.time ?? Date.now() / 1000) * 1000;
    const dur = Number(m.dur ?? 120);
    // "até apagar" vale no máximo 8 h, para não ficar preso de um dia para o outro
    const ate = dur > 0 ? em + dur * 1000 : em + 8 * 3600 * 1000;
    return { id: String(ev.id ?? em), texto, para: String(m.para ?? '').trim().slice(0, 40), em, ate };
  } catch {
    return undefined;
  }
}

/** Começa a ouvir. Ao abrir, recupera o último recado ainda válido (o painel pode ter sido recarregado). */
export function ouvirRecados(cb: Ouvinte): () => void {
  let fechado = false;
  let es: EventSource | null = null;
  let atual: Recado | null = null;
  const aplicar = (r: Recado | null | undefined, aoVivo: boolean) => {
    if (r === undefined) return;
    if (r && aoVivo) {
      // chegou agora: conta o tempo pelo relógio deste computador (pode estar adiantado/atrasado)
      const dur = r.ate - r.em;
      r = { ...r, em: Date.now(), ate: Date.now() + dur };
    }
    if (r && r.ate < Date.now()) return;
    atual = r;
    cb(r, aoVivo);
  };
  fetch(`${BASE}/json?poll=1&since=8h`)
    .then((res) => res.text())
    .then((txt) => {
      if (fechado) return;
      let ultimo: Recado | null | undefined;
      for (const linha of txt.split('\n')) {
        if (!linha.trim()) continue;
        const r = interpretar(JSON.parse(linha));
        if (r !== undefined) ultimo = r;
      }
      if (ultimo !== undefined && !atual) aplicar(ultimo, false);
    })
    .catch(() => {});
  const conectar = () => {
    if (fechado) return;
    es = new EventSource(`${BASE}/sse`);
    es.onmessage = (e) => {
      try {
        aplicar(interpretar(JSON.parse(e.data)), true);
      } catch {
        /* ignora */
      }
    };
    es.onerror = () => {
      // o EventSource já tenta de novo sozinho; se fechar de vez, reabre em 15 s
      if (es && es.readyState === EventSource.CLOSED) {
        es = null;
        setTimeout(conectar, 15000);
      }
    };
  };
  conectar();
  return () => {
    fechado = true;
    es?.close();
  };
}
