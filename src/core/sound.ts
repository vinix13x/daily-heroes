let ctx: AudioContext | null = null;
function ac(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}
// desbloqueia o áudio no primeiro clique/tecla (política de autoplay)
const somOuvintes = new Set<() => void>();
let somLiberado = false;
function checarSom() {
  // navigator.userActivation diz se a página já recebeu um clique (o Chrome só toca som depois disso)
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  const ok = ua ? ua.hasBeenActive : ctx?.state === 'running';
  if (ok !== somLiberado) {
    somLiberado = ok;
    somOuvintes.forEach((l) => l());
  }
}
for (const ev of ['pointerdown', 'keydown'])
  addEventListener(ev, () => {
    ac();
    setTimeout(checarSom, 50);
  });
// se o Chrome foi aberto com --autoplay-policy=no-user-gesture-required, o áudio já começa liberado
try {
  const teste = new AudioContext();
  if (teste.state === 'running') somLiberado = true;
  void teste.close();
} catch {
  /* sem áudio */
}
export const som = {
  liberado: () => somLiberado,
  subscribe(l: () => void) {
    somOuvintes.add(l);
    return () => somOuvintes.delete(l);
  },
};

function tone(freq: number, at: number, len: number, type: OscillatorType = 'square', vol = 0.18) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t = c.currentTime + at;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + len + 0.05);
}

function say(text: string, delayMs: number) {
  setTimeout(() => {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'pt-BR';
      u.rate = 1.05;
      u.pitch = 1.1;
      u.volume = 1;
      const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith('pt'));
      if (v) u.voice = v;
      speechSynthesis.speak(u);
    } catch {
      /* sem voz */
    }
  }, delayMs);
}

export function playEventSound(id: string) {
  if (id === 'daily') {
    // fanfarra de chamada + voz
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.25));
    tone(1047, 0.6, 0.6, 'square', 0.2);
    tone(784, 0.6, 0.6, 'triangle', 0.15);
    say('Hora da Daily! Vamos aí, heróis!', 1300);
    say('Hora da Daily! Vamos aí!', 5000);
  } else if (id === 'sorteio') {
    // rufar de tambor + toque de sorteio + voz
    for (let i = 0; i < 18; i++) tone(110 + (i % 2) * 8, i * 0.06, 0.07, 'square', 0.1);
    [659, 784, 988, 1319].forEach((f, i) => tone(f, 1.15 + i * 0.12, 0.3));
    say('Atenção, Eddson! Hora de sortear a lista do almoço!', 2000);
    say('Eddson, a lista do almoço! Sorteia aí!', 7500);
  } else if (id === 'dailyEnd') {
    // jingle de vitória + voz
    const mel = [784, 784, 784, 784, 622, 698, 784, 698, 784];
    const dur = [0.12, 0.12, 0.12, 0.35, 0.35, 0.35, 0.2, 0.12, 0.7];
    let t = 0;
    mel.forEach((f, i) => {
      tone(f, t, dur[i] + 0.05);
      tone(f / 2, t, dur[i] + 0.05, 'triangle', 0.12);
      t += dur[i];
    });
    // segunda fanfarra subindo
    [523, 587, 659, 698, 784, 880, 988, 1047, 1319, 1568].forEach((f, i) => tone(f, t + 0.3 + i * 0.07, 0.18, 'square', 0.14));
    tone(1047, t + 1.1, 1.2, 'square', 0.2);
    tone(1319, t + 1.1, 1.2, 'triangle', 0.15);
    tone(1568, t + 1.1, 1.2, 'triangle', 0.12);
    say('Daily encerrada! Bom expediente, heróis! Que o dia de hoje seja lendário!', (t + 2.4) * 1000);
  }
}

/** Recado do chefe: alarme curto de três toques + voz lendo o recado (duas vezes). */
export function playRecado(texto: string, para: string) {
  for (let r = 0; r < 3; r++) {
    tone(1319, r * 0.42, 0.14, 'square', 0.2);
    tone(988, r * 0.42 + 0.16, 0.18, 'square', 0.2);
  }
  const frase = `Recado do chefe${para ? ` para ${para}` : ''}: ${texto}`;
  say(frase, 1500);
  say(frase, 9000);
}
