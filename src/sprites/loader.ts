import { sheetStore } from '../config/storage';
import type { HeroConfig, SheetRef } from '../config/types';
import { analyzeSheet, buildAtlas, type RGBAImage, type SpriteAtlas } from '../core/spriteAnalyzer';
import { blobSignature, getCachedAtlas, putCachedAtlas, type AtlasMeta } from './atlasCache';

/** Supplied sheets, bundled into the build (they work offline). */
const builtinUrls = import.meta.glob('../assets/sprites/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export const BUILTIN: Record<string, string> = Object.fromEntries(
  Object.entries(builtinUrls).map(([k, v]) => [k.split('/').pop()!.replace('.png', ''), v]),
);

export interface LoadedSheet {
  key: string;
  atlas: Omit<SpriteAtlas, 'image' | 'portrait'>;
  /** object URL of the packed atlas PNG */
  url: string;
  portraitUrl: string | null;
  /** first frame, used as a thumbnail when there is no portrait */
  sourceName: string;
}

export function sheetKey(ref: SheetRef | null, an: HeroConfig['analyzer']): string | null {
  if (!ref) return null;
  const base = ref.kind === 'builtin' ? `b:${ref.id}` : `c:${ref.key}`;
  return `${base}|j${an.joinRadius}|p${an.ignorePortrait ? 0 : 1}${an.keepWide ? '|w' : ''}`;
}

async function blobFor(ref: SheetRef): Promise<Blob> {
  if (ref.kind === 'builtin') {
    const url = BUILTIN[ref.id];
    if (!url) throw new Error(`Folha de sprites "${ref.id}" não encontrada.`);
    return (await fetch(url)).blob();
  }
  const b = await sheetStore.get(ref.key);
  if (!b) throw new Error(`Imagem "${ref.name}" não está mais salva neste navegador.`);
  return b;
}

export async function blobToRGBA(blob: Blob): Promise<RGBAImage> {
  const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const id = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: id.width, height: id.height, data: id.data };
}

async function rgbaToBlob(img: RGBAImage): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('toBlob falhou'))), 'image/png'));
  canvas.width = canvas.height = 0;
  return blob;
}

/**
 * Altura de corpo (px) com que cada atlas fica guardado. As folhas originais chegam a ~800 px de corpo
 * (atlas de ~5000×5000, quase 100 MB de textura cada); na tela o herói mede bem menos, então reduzimos
 * antes de virar textura. 360 px ainda cobre um herói alto numa TV 4K.
 */
const MAX_REF_HEIGHT = 360;

// Uma redução por vez: várias folhas grandes reduzindo juntas estouram a memória de canvas do navegador,
// e ele devolve o canvas em branco sem erro (a Cláudia, a maior folha, sumia).
let shrinkQueue: Promise<unknown> = Promise.resolve();

function shrinkAtlas(img: RGBAImage, meta: AtlasMeta): Promise<{ blob: Blob; meta: AtlasMeta }> {
  const run = shrinkQueue.then(() => shrinkAtlasNow(img, meta));
  shrinkQueue = run.catch(() => {});
  return run;
}

async function shrinkAtlasNow(img: RGBAImage, meta: AtlasMeta): Promise<{ blob: Blob; meta: AtlasMeta }> {
  const k = MAX_REF_HEIGHT / Math.max(1, meta.refHeight);
  if (k >= 1) return { blob: await rgbaToBlob(img), meta };
  const src = await createImageBitmap(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height));
  const cellW = Math.max(1, Math.round(meta.cellW * k));
  const cellH = Math.max(1, Math.round(meta.cellH * k));
  const kx = cellW / meta.cellW;
  const ky = cellH / meta.cellH;
  const rows = Math.ceil(meta.frames.length / meta.cols);
  const dst = document.createElement('canvas');
  dst.width = cellW * meta.cols;
  dst.height = cellH * rows;
  const ctx = dst.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // célula por célula, para cada quadro cair exatamente na grade nova
  for (const f of meta.frames) {
    ctx.drawImage(src, f.col * meta.cellW, f.row * meta.cellH, meta.cellW, meta.cellH, f.col * cellW, f.row * cellH, cellW, cellH);
  }
  src.close();
  const blob = await new Promise<Blob>((res, rej) => dst.toBlob((b) => (b ? res(b) : rej(new Error('toBlob falhou'))), 'image/png'));
  dst.width = dst.height = 0;
  return {
    blob,
    meta: {
      ...meta,
      cellW,
      cellH,
      refHeight: meta.refHeight * ky,
      scale: ky,
      frames: meta.frames.map((f) => ({ ...f, w: Math.round(f.w * kx), h: Math.round(f.h * ky) })),
    },
  };
}

const cache = new Map<string, Promise<LoadedSheet>>();

/**
 * Decodifica o atlas antes de entregar a folha (a tela de carregamento espera isso), para o primeiro quadro de cada
 * herói não engasgar o painel; a imagem fica guardada para o navegador não descartar a versão decodificada.
 */
const decodedAtlas = new Map<string, HTMLImageElement>();
async function ready(sheet: LoadedSheet): Promise<LoadedSheet> {
  const im = new Image();
  im.src = sheet.url;
  await im.decode().catch(() => {});
  decodedAtlas.set(sheet.key, im);
  return sheet;
}

/** Loads, analyses and packs a sprite sheet (cached per sheet + analyzer options). */
export function loadSheet(ref: SheetRef, an: HeroConfig['analyzer']): Promise<LoadedSheet> {
  const key = sheetKey(ref, an)!;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const source = await blobFor(ref);
      const sourceName = ref.kind === 'builtin' ? ref.id : ref.name;
      // atlas já recortado numa visita anterior: aparece na hora, sem analisar de novo
      const sig = await blobSignature(source);
      const hit = await getCachedAtlas(key, sig);
      if (hit) {
        return ready({ key, atlas: hit.meta, url: URL.createObjectURL(hit.atlas), portraitUrl: hit.portrait ? URL.createObjectURL(hit.portrait) : null, sourceName });
      }
      const rgba = await blobToRGBA(source);
      // let the browser breathe between heavy sheets
      await new Promise((r) => setTimeout(r, 0));
      const analysis = analyzeSheet(rgba, {
        joinRadius: an.joinRadius,
        detectPortrait: !an.ignorePortrait,
        keepWide: an.keepWide,
        preserveDarkForeground: ref.kind === 'builtin' && ref.id === 'heroi-38',
      });
      const atlas = buildAtlas(analysis);
      const portrait = atlas.portrait ? await rgbaToBlob(atlas.portrait) : null;
      const { image, portrait: _p, ...full } = atlas;
      void _p;
      const { blob, meta } = await shrinkAtlas(image, full);
      void putCachedAtlas(key, { sig, meta, atlas: blob, portrait });
      return ready({ key, atlas: meta, url: URL.createObjectURL(blob), portraitUrl: portrait ? URL.createObjectURL(portrait) : null, sourceName });
    })();
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return p;
}

export function forgetSheet(key: string) {
  cache.delete(key);
  decodedAtlas.delete(key);
}
