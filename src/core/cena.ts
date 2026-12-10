import { useSyncExternalStore } from 'react';
import { live } from '../state/store';

export type Cena = 'capsulas' | 'escritorio';

// ?cena=escritorio|capsulas na URL fixa uma cena (para testar)
const fixa = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('cena') : null;

/** Os cenários se revezam a cada 30 minutos: :00–:29 cápsulas, :30–:59 escritório (10/12). */
export function cenaDe(hour: number, minute: number): Cena {
  if (fixa === 'escritorio' || fixa === 'capsulas') return fixa;
  return Math.floor((hour * 60 + minute) / 30) % 2 === 1 ? 'escritorio' : 'capsulas';
}

const atual = (): Cena => {
  const p = live.get().status.parts;
  return cenaDe(p.hour, p.minute);
};
// só avisa quem usa quando a cena muda (o relógio anda todo segundo)
const assinar = (l: () => void) => {
  let ultima = atual();
  return live.subscribe(() => {
    const c = atual();
    if (c !== ultima) {
      ultima = c;
      l();
    }
  });
};
export function useCena(): Cena {
  return useSyncExternalStore(assinar, atual);
}
