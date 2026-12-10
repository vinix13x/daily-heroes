/**
 * Canal em tempo real do painel (ntfy.sh): a página de avisos publica, o painel escuta por SSE.
 * Mensagens (JSON no corpo):
 *  - recado: {"texto","para","dur"} (dur em segundos; 0 = até apagar) ou {"apagar":true}
 *  - lista do almoço: {"lista":true} com a imagem anexada, ou {"lista":false} para tirar
 */
export const RECADO_TOPICO = 'daily-heroes-recado-143de78f83775d54f56e';
// ?canal=xyz na URL troca o canal (para testar sem aparecer no painel da sala)
const canalTeste = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('canal') : null;
const BASE = `https://ntfy.sh/${canalTeste && /^[\w-]{8,64}$/.test(canalTeste) ? canalTeste : RECADO_TOPICO}`;

interface EventoCanal {
  id?: string;
  time?: number;
  message?: string;
  event?: string;
  attachment?: { url?: string; expires?: number; type?: string };
}
/** aoVivo = chegou agora (pode tocar som / animar); false = recuperado ao abrir o painel */
type OuvinteCanal = (ev: EventoCanal, corpo: Record<string, unknown>, aoVivo: boolean) => void;

// ------------------------------------------------------------ uma conexão só, repartida entre quem escuta

const ouvintesCanal = new Set<OuvinteCanal>();
let historico: { ev: EventoCanal; corpo: Record<string, unknown> }[] | null = null;
let ligado = false;

function despachar(ev: EventoCanal, aoVivo: boolean) {
  if (ev.event && ev.event !== 'message') return;
  let corpo: Record<string, unknown>;
  try {
    corpo = JSON.parse(ev.message ?? '');
  } catch {
    return;
  }
  if (!corpo || typeof corpo !== 'object') return;
  if (!aoVivo) historico?.push({ ev, corpo });
  ouvintesCanal.forEach((l) => l(ev, corpo, aoVivo));
}

function ligar() {
  if (ligado) return;
  ligado = true;
  historico = [];
  fetch(`${BASE}/json?poll=1&since=8h`)
    .then((res) => res.text())
    .then((txt) => {
      for (const linha of txt.split('\n')) {
        if (!linha.trim()) continue;
        try {
          despachar(JSON.parse(linha), false);
        } catch {
          /* ignora */
        }
      }
    })
    .catch(() => {});
  const conectar = () => {
    const es = new EventSource(`${BASE}/sse`);
    es.onmessage = (e) => {
      try {
        despachar(JSON.parse(e.data), true);
      } catch {
        /* ignora */
      }
    };
    es.onerror = () => {
      // o EventSource já tenta de novo sozinho; se fechar de vez, reabre em 15 s
      if (es.readyState === EventSource.CLOSED) setTimeout(conectar, 15000);
    };
  };
  conectar();
}

function ouvirCanal(l: OuvinteCanal): () => void {
  ouvintesCanal.add(l);
  // quem chega depois recebe o que já veio do histórico
  historico?.forEach(({ ev, corpo }) => l(ev, corpo, false));
  ligar();
  return () => ouvintesCanal.delete(l);
}

// ------------------------------------------------------------ recados

export interface Recado {
  id: string;
  texto: string;
  para: string;
  /** quando foi enviado (ms) */
  em: number;
  /** até quando fica na tela (ms) */
  ate: number;
}

export function ouvirRecados(cb: (r: Recado | null, aoVivo: boolean) => void): () => void {
  let atual: Recado | null = null;
  return ouvirCanal((ev, m, aoVivo) => {
    let r: Recado | null;
    if (m.apagar) r = null;
    else {
      const texto = String(m.texto ?? '').trim().slice(0, 140);
      if (!texto) return;
      const dur = Number(m.dur ?? 120);
      // aoVivo: conta pelo relógio deste computador (pode estar adiantado/atrasado)
      const em = aoVivo ? Date.now() : (ev.time ?? Date.now() / 1000) * 1000;
      // "até apagar" vale no máximo 8 h, para não ficar preso de um dia para o outro
      const ate = em + (dur > 0 ? dur : 8 * 3600) * 1000;
      r = { id: String(ev.id ?? em), texto, para: String(m.para ?? '').trim().slice(0, 40), em, ate };
      if (r.ate < Date.now()) return;
    }
    if (!aoVivo && r === null && !atual) return;
    atual = r;
    cb(r, aoVivo);
  });
}

// ------------------------------------------------------------ lista do almoço

/** a lista do almoço fica 1 hora no painel */
export const LISTA_MS = 60 * 60 * 1000;

export interface Lista {
  id: string;
  url: string;
  /** quando foi enviada (ms) */
  em: number;
  /** fica no painel por 1 h depois de enviada */
  ate: number;
}

export function ouvirLista(cb: (l: Lista | null, aoVivo: boolean) => void): () => void {
  return ouvirCanal((ev, m, aoVivo) => {
    if (m.lista === undefined) return;
    if (m.lista === false) return cb(null, aoVivo);
    const url = ev.attachment?.url;
    if (!url || !/^https:\/\/ntfy\.sh\//.test(url)) return;
    const em = (ev.time ?? Date.now() / 1000) * 1000;
    const ate = Math.min(em + LISTA_MS, (ev.attachment?.expires ?? Infinity) * 1000);
    if (ate < Date.now()) return;
    cb({ id: String(ev.id ?? em), url, em, ate }, aoVivo);
  });
}

// ------------------------------------------------------------ despedida (animação sem som)

export interface Despedida {
  id: string;
  nome: string;
  texto: string;
  ate: number;
}

/** {"despedida":"GLORIA","texto":"...","dur":300} mostra a homenagem; {"despedida":false} tira. */
export function ouvirDespedida(cb: (d: Despedida | null) => void): () => void {
  return ouvirCanal((ev, m, aoVivo) => {
    if (m.despedida === undefined) return;
    if (m.despedida === false) return cb(null);
    const nome = String(m.despedida).trim().slice(0, 24);
    if (!nome) return;
    const em = aoVivo ? Date.now() : (ev.time ?? Date.now() / 1000) * 1000;
    const ate = em + Math.min(Math.max(Number(m.dur ?? 300), 10), 3600) * 1000;
    if (ate < Date.now()) return;
    cb({ id: String(ev.id ?? em), nome, texto: String(m.texto ?? 'FOI UM PRAZER TRABALHAR COM VOCE').slice(0, 60), ate });
  });
}
