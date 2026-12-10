import { useEffect, useSyncExternalStore } from 'react';
import { SCENE_H, SCENE_W } from '../config/defaults';
import { ouvirDespedida, type Despedida } from '../core/recado';
import { SeamLine } from './wall';

// estado único (várias cenas na parede mostram a mesma coisa)
let atual: Despedida | null = null;
const ouvintes = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
let iniciado = false;
const definir = (d: Despedida | null) => {
  atual = d;
  ouvintes.forEach((l) => l());
};
function iniciar() {
  if (iniciado) return;
  iniciado = true;
  ouvirDespedida((d) => {
    clearTimeout(timer);
    definir(d);
    if (d) timer = setTimeout(() => atual?.id === d.id && definir(null), Math.max(0, d.ate - Date.now()));
  });
}

const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

// corações e estrelas subindo (posições fixas, para todas as TVs baterem)
const PARTICULAS = Array.from({ length: 46 }, (_, i) => {
  const r = (n: number) => ((Math.sin(i * 127.1 + n * 311.7) * 43758.5453) % 1 + 1) % 1;
  return { x: r(1) * SCENE_W, d: 7 + r(2) * 7, atraso: -r(3) * 14, tam: 40 + Math.round(r(4) * 3) * 20, c: i % 3 === 0 ? '★' : '♥', cor: ['#ff5ad1', '#ff3b5c', '#ffd23f', '#5ff7ff', '#ffffff'][i % 5] };
});

export function DespedidaOverlay() {
  useEffect(iniciar, []);
  const d = useSyncExternalStore(
    (l) => {
      ouvintes.add(l);
      return () => ouvintes.delete(l);
    },
    () => atual,
  );
  if (!d) return null;
  const nome = normal(d.nome);
  const frase = normal(d.texto);
  const cxE = SCENE_W / 4;
  const cxD = (SCENE_W * 3) / 4;
  return (
    <div className="despedida" key={d.id}>
      <div className="despedida-dim" />
      {PARTICULAS.map((p, i) => (
        <span key={i} className="despedida-p" style={{ left: p.x, fontSize: p.tam, color: p.cor, animationDuration: `${p.d}s`, animationDelay: `${p.atraso}s` }}>
          {p.c}
        </span>
      ))}
      {/* TVs de cima: OBRIGADO | NOME */}
      <SeamLine className="despedida-obrigado" text="OBRIGADO," cx={cxE} y={SCENE_H / 4 - 90} fontSize={150} maxHalf={SCENE_W / 2 - 160} />
      <SeamLine className="despedida-nome" text={`${nome}!`} cx={cxD} y={SCENE_H / 4 - 110} fontSize={190} maxHalf={SCENE_W / 2 - 160} />
      {/* TVs de baixo: a frase, dividida na emenda do meio */}
      <SeamLine className="despedida-frase" text={frase} cx={SCENE_W / 2} y={(SCENE_H * 3) / 4 - 60} fontSize={100} maxHalf={SCENE_W / 2 - 140} />
      <div className="despedida-coracao" style={{ left: cxE, top: SCENE_H / 4 + 160 }}>♥</div>
      <div className="despedida-coracao" style={{ left: cxD, top: SCENE_H / 4 + 160 }}>♥</div>
    </div>
  );
}
