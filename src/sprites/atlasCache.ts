/**
 * Guarda no navegador (IndexedDB) o atlas já recortado e reduzido de cada folha de sprites.
 * Recortar 20 folhas grandes leva de 10 s a mais de 1 min numa TV; com o atlas guardado, ao recarregar
 * a página (ou voltar para a aba) os heróis aparecem quase na hora.
 *
 * Cada entrada é conferida por uma assinatura do conteúdo da folha original + a versão do recorte, então trocar a
 * imagem ou o código do analisador refaz o atlas sozinho. Suba CACHE_VERSION quando mudar o analisador ou a redução.
 */
import type { SpriteAtlas } from '../core/spriteAnalyzer';

export const CACHE_VERSION = 1;

const DB = 'daily-heroes-atlas';
const STORE = 'atlas';

export type AtlasMeta = Omit<SpriteAtlas, 'image' | 'portrait'>;

export interface CachedAtlas {
  sig: string;
  meta: AtlasMeta;
  atlas: Blob;
  portrait: Blob | null;
}

/** Assinatura rápida do conteúdo (FNV-1a de 32 bits + tamanho); não precisa de HTTPS como o crypto.subtle. */
export async function blobSignature(blob: Blob): Promise<string> {
  const b = new Uint8Array(await blob.arrayBuffer());
  let h = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) {
    h ^= b[i];
    h = Math.imul(h, 0x01000193);
  }
  return `${b.length.toString(36)}-${(h >>> 0).toString(36)}-v${CACHE_VERSION}`;
}

let dbp: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbp.catch(() => (dbp = null));
  }
  return dbp;
}

function req<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const r = fn(db.transaction(STORE, mode).objectStore(STORE));
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      }),
  );
}

/** Atlas guardado para esta folha, se a assinatura bater; qualquer falha do IndexedDB vira "não tem". */
export async function getCachedAtlas(key: string, sig: string): Promise<CachedAtlas | null> {
  try {
    const v = await req<CachedAtlas | undefined>('readonly', (s) => s.get(key));
    return v && v.sig === sig && v.atlas instanceof Blob ? v : null;
  } catch {
    return null;
  }
}

/** Guarda (substitui) o atlas desta folha; sem espaço ou sem IndexedDB, só segue sem guardar. */
export async function putCachedAtlas(key: string, value: CachedAtlas): Promise<void> {
  try {
    await req('readwrite', (s) => s.put(value, key));
  } catch {
    /* sem cache: o painel funciona igual, só recorta de novo na próxima vez */
  }
}
