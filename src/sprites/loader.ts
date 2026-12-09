import { sheetStore } from '../config/storage';
import type { HeroConfig, SheetRef } from '../config/types';
import { analyzeSheet, buildAtlas, type RGBAImage, type SpriteAtlas } from '../core/spriteAnalyzer';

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
  return `${base}|j${an.joinRadius}|p${an.ignorePortrait ? 0 : 1}`;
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

async function rgbaToUrl(img: RGBAImage): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('toBlob falhou'))), 'image/png'));
  return URL.createObjectURL(blob);
}

const cache = new Map<string, Promise<LoadedSheet>>();

/** Loads, analyses and packs a sprite sheet (cached per sheet + analyzer options). */
export function loadSheet(ref: SheetRef, an: HeroConfig['analyzer']): Promise<LoadedSheet> {
  const key = sheetKey(ref, an)!;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const rgba = await blobToRGBA(await blobFor(ref));
      // let the browser breathe between heavy sheets
      await new Promise((r) => setTimeout(r, 0));
      const analysis = analyzeSheet(rgba, { joinRadius: an.joinRadius, detectPortrait: !an.ignorePortrait });
      const atlas = buildAtlas(analysis);
      const url = await rgbaToUrl(atlas.image);
      const portraitUrl = atlas.portrait ? await rgbaToUrl(atlas.portrait) : null;
      const { image: _i, portrait: _p, ...meta } = atlas;
      void _i;
      void _p;
      return { key, atlas: meta, url, portraitUrl, sourceName: ref.kind === 'builtin' ? ref.id : ref.name };
    })();
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return p;
}

export function forgetSheet(key: string) {
  cache.delete(key);
}
