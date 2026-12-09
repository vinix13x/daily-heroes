import { nowMs } from './store';

/** One shared requestAnimationFrame loop for every animated element (cheap and in sync). */
type Fn = (now: number) => void;
const subs = new Set<Fn>();
let raf = 0;

function frame() {
  const now = nowMs();
  for (const f of subs) {
    try {
      f(now);
    } catch (e) {
      console.error(e);
    }
  }
  raf = subs.size ? requestAnimationFrame(frame) : 0;
}

export function onFrame(fn: Fn): () => void {
  subs.add(fn);
  if (!raf) raf = requestAnimationFrame(frame);
  return () => {
    subs.delete(fn);
  };
}
