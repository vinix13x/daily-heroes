# Monta folha 5x2 de um card (retrato à esquerda + 10 bonecos), alinhando cada quadro pelos pés.
# Uso: python scripts/montar-folha.py entrada.png saida.png [corte_retrato_x=470]
import sys, numpy as np
from PIL import Image, ImageFilter
from collections import deque
inp, out = sys.argv[1], sys.argv[2]
# 3º argumento: corte x do retrato (cartela com retrato em altura cheia) ou "x0,y0,x1,y1" (retrato só num canto)
arg = sys.argv[3] if len(sys.argv) > 3 else '470'
A = np.array(Image.open(inp).convert('RGBA')); H, W = A.shape[:2]
if ',' in arg:
  rx0, ry0, rx1, ry1 = map(int, arg.split(',')); A[ry0:ry1, rx0:rx1, 3] = 0; cut = -1
else:
  cut = int(arg); A[:, :cut - 70, 3] = 0
m = A[:, :, 3] > 90
lab = -np.ones((H, W), int); comps = []
for y in range(H):
  for x in range(W):
    if m[y, x] and lab[y, x] < 0:
      q = deque([(y, x)]); lab[y, x] = len(comps); n = 0; x0 = W; x1 = 0; y0 = H; y1 = 0
      while q:
        cy, cx = q.popleft(); n += 1; x0 = min(x0, cx); x1 = max(x1, cx); y0 = min(y0, cy); y1 = max(y1, cy)
        for dy in (-1, 0, 1):
          for dx in (-1, 0, 1):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < H and 0 <= nx < W and m[ny, nx] and lab[ny, nx] < 0:
              lab[ny, nx] = len(comps); q.append((ny, nx))
      comps.append(dict(n=n, x0=x0, x1=x1, y0=y0, y1=y1))
drop = [i for i, c in enumerate(comps) if c['x1'] < cut]
for i in drop: A[lab == i, 3] = 0
big = [i for i, c in enumerate(comps) if c['n'] > 4000 and i not in drop]
big.sort(key=lambda i: (comps[i]['y0'] > H * 0.45, comps[i]['x0']))
print('figuras', len(big), [(comps[i]['x0'], comps[i]['x1']) for i in big])
owner = {}
for i, c in enumerate(comps):
  if i in drop or c['n'] < 30: continue
  if i in big: owner[i] = i; continue
  cx = (c['x0'] + c['x1']) / 2; cy = (c['y0'] + c['y1']) / 2
  owner[i] = min(big, key=lambda b: max(0, comps[b]['x0'] - cx, cx - comps[b]['x1']) + max(0, comps[b]['y0'] - cy, cy - comps[b]['y1']))
frames = []
for b in big:
  mask = np.isin(lab, [i for i, o in owner.items() if o == b])
  keep = np.array(Image.fromarray((mask * 255).astype('uint8')).filter(ImageFilter.MaxFilter(13))) > 0
  ys, xs = np.where(keep); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
  sub = A[y0:y1 + 1, x0:x1 + 1].copy(); sub[~keep[y0:y1 + 1, x0:x1 + 1]] = 0
  mys = np.where(mask)[0]; fy0 = int(mys.max() - (mys.max() - mys.min()) * 0.10)
  fxs = np.where(mask[fy0:mys.max() + 1, x0:x1 + 1])[1]
  frames.append((sub, (fxs.min() + fxs.max()) / 2))
L = max(int(a) for s, a in frames) + 20; R = max(s.shape[1] - int(a) for s, a in frames) + 20
Hc = max(s.shape[0] for s, a in frames) + 40; cw = L + R; cols = 5; rows = (len(frames) + cols - 1) // cols
sheet = np.zeros((Hc * rows, cw * cols, 4), np.uint8)
for k, (s, a) in enumerate(frames):
  r, c = divmod(k, cols); ox = c * cw + L - int(a); oy = r * Hc + Hc - 20 - s.shape[0]
  reg = sheet[oy:oy + s.shape[0], ox:ox + s.shape[1]]; sel = s[:, :, 3] > 0; reg[sel] = s[sel]
Image.fromarray(sheet).save(out); print(sheet.shape)
