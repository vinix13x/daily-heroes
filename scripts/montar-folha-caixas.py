# Cartela com fundo preto: tira o fundo de cada quadro e monta folha 5x2 alinhada pelos pés.
# Uso: python scripts/montar-folha-caixas.py entrada.png saida.png "x0,y0,x1,y1;x0,y0,x1,y1;..."
import sys, numpy as np
from PIL import Image
from collections import deque
O = np.array(Image.open(sys.argv[1]).convert('RGBA'))
boxes = [tuple(map(int, b.split(','))) for b in sys.argv[3].split(';')]
def bfs(mask, seeds):
  H, W = mask.shape; out = np.zeros_like(mask); q = deque()
  for p in seeds:
    if mask[p] and not out[p]: out[p] = True; q.append(p)
  while q:
    y, x = q.popleft()
    for ny, nx in ((y+1, x), (y-1, x), (y, x+1), (y, x-1)):
      if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not out[ny, nx]: out[ny, nx] = True; q.append((ny, nx))
  return out
def comps(mask):
  H, W = mask.shape; lab = -np.ones((H, W), int); sizes = []
  for y in range(H):
    for x in range(W):
      if mask[y, x] and lab[y, x] < 0:
        q = deque([(y, x)]); lab[y, x] = len(sizes); n = 0
        while q:
          cy, cx = q.popleft(); n += 1
          for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
              ny, nx = cy+dy, cx+dx
              if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and lab[ny, nx] < 0: lab[ny, nx] = len(sizes); q.append((ny, nx))
        sizes.append(n)
  return lab, sizes
frames = []
for x0, y0, x1, y1 in boxes:
  s = O[y0:y1, x0:x1].copy(); H, W = s.shape[:2]
  dark = s[:, :, :3].max(2) <= int(__import__('os').environ.get('LIMIAR', '28'))
  seeds = [(0, x) for x in range(W)] + [(H-1, x) for x in range(W)] + [(y, 0) for y in range(H)] + [(y, W-1) for y in range(H)]
  bg = bfs(dark, seeds)
  lab, sz = comps(dark & ~bg)
  for i, n in enumerate(sz):
    if n > int(__import__('os').environ.get('BURACOS', '150')): bg[lab == i] = True  # áreas escuras fechadas (ex.: entre braço e corpo)
  s[bg, 3] = 0
  lab, sz = comps(s[:, :, 3] > 0); big = max(sz); main = int(np.argmax(sz))
  keep = np.zeros((H, W), bool)
  for i, n in enumerate(sz):
    m = lab == i
    if n < big * float(__import__('os').environ.get('MINFRAC', '0.02')): continue
    if i != main and (m[0].any() or m[-1].any() or m[:, 0].any() or m[:, -1].any()): continue
    keep |= m
  s[~keep, 3] = 0
  ys, xs = np.where(s[:, :, 3] > 0); s = s[ys.min():ys.max()+1, xs.min():xs.max()+1]
  al = s[:, :, 3] > 0; h = s.shape[0]; fx = np.where(al[int(h*0.9):])[1]
  frames.append((s, (fx.min() + fx.max()) / 2))
L = max(int(a) for s, a in frames) + 20; R = max(s.shape[1] - int(a) for s, a in frames) + 20
Hc = max(s.shape[0] for s, a in frames) + 40; cw = L + R; rows = (len(frames) + 4) // 5
sheet = np.zeros((Hc * rows, cw * 5, 4), np.uint8)
for k, (s, a) in enumerate(frames):
  r, c = divmod(k, 5); ox = c * cw + L - int(a); oy = r * Hc + Hc - 20 - s.shape[0]
  reg = sheet[oy:oy+s.shape[0], ox:ox+s.shape[1]]; sel = s[:, :, 3] > 0; reg[sel] = s[sel]
Image.fromarray(sheet).save(sys.argv[2]); print(len(frames), sheet.shape)
