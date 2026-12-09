import { useEffect, useState } from 'react';
import { SCENE_W } from '../config/defaults';
import { ouvirRecados, type Recado } from '../core/recado';
import { playRecado } from '../core/sound';
import { lines } from './EventOverlay';
import { SeamLine, textWidth, useWall } from './wall';

/** Recado do chefe por cima de tudo: faixa amarela piscando, texto grande e voz lendo. */
export function RecadoOverlay() {
  const [recado, setRecado] = useState<Recado | null>(null);
  const wall = useWall();

  useEffect(
    () =>
      ouvirRecados((r) => {
        setRecado(r);
        if (r && Date.now() - r.em < 60000) playRecado(r.texto, r.para);
      }),
    [],
  );

  // some sozinho quando vence
  useEffect(() => {
    if (!recado || !Number.isFinite(recado.ate)) return;
    const t = setTimeout(() => setRecado((r) => (r && r.id === recado.id ? null : r)), Math.max(0, recado.ate - Date.now()));
    return () => clearTimeout(t);
  }, [recado]);

  if (!recado) return null;
  const texto = recado.texto.toUpperCase();
  const ls = lines(texto);
  const maxLen = Math.max(...ls.map((l) => textWidth(l, 1)));
  // texto acima da divisão horizontal das TVs, destinatário abaixo
  const hSeam = wall?.seamsY.find((b) => Math.abs(b.center - 1080) < 400);
  const bottom = hSeam ? hSeam.center - hSeam.half - 30 : 1040;
  const below = hSeam ? hSeam.center + hSeam.half + 30 : 1120;
  const size = Math.max(60, Math.min(150, Math.floor(3300 / Math.max(1, maxLen))));
  const lineH = size * 1.3;
  const top = bottom - lineH * ls.length;
  const para = recado.para ? `PARA: ${recado.para.toUpperCase()}` : 'ATENÇÃO, HERÓIS!';
  const hora = new Date(recado.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Fortaleza' });

  return (
    <div className="recado" key={recado.id}>
      <div className="recado-dim" />
      <div className="recado-band" style={{ top: top - 230, height: below + 260 - (top - 230) }} />
      <SeamLine className="recado-badge" text="!! RECADO DO CHEFE !!" cx={SCENE_W / 2} y={top - 170} fontSize={64} maxHalf={1700} />
      {ls.map((l, i) => (
        <SeamLine key={i} className="recado-texto" text={l} cx={SCENE_W / 2} y={top + i * lineH} fontSize={size} maxHalf={1750} />
      ))}
      <SeamLine className="recado-para" text={para} cx={SCENE_W / 2} y={below} fontSize={72} maxHalf={1700} />
      <SeamLine className="recado-hora" text={`ENVIADO ÀS ${hora}`} cx={SCENE_W / 2} y={below + 120} fontSize={34} maxHalf={1700} />
    </div>
  );
}
