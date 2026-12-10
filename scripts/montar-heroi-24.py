# Vinicius (cápsula 20): poses (cartela 1) + sequência do raio (cartela 2), mesma escala, folha única alinhada pelos pés.
import numpy as np
from PIL import Image
from collections import deque

def comps(mask):
  H, W = mask.shape; lab = -np.ones((H, W), int); info = []
  for y in range(H):
    for x in range(W):
      if mask[y, x] and lab[y, x] < 0:
        q = deque([(y, x)]); lab[y, x] = len(info); n = 0; x0 = W; x1 = 0; y0 = H; y1 = 0
        while q:
          cy, cx = q.popleft(); n += 1; x0 = min(x0, cx); x1 = max(x1, cx); y0 = min(y0, cy); y1 = max(y1, cy)
          for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
              ny, nx = cy + dy, cx + dx
              if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and lab[ny, nx] < 0:
                lab[ny, nx] = len(info); q.append((ny, nx))
        info.append(dict(n=n, x0=x0, x1=x1, y0=y0, y1=y1))
  return lab, info

def crop_box(A, box):
  x0, y0, x1, y1 = box
  s = A[y0:y1, x0:x1].copy()
  lab, info = comps(s[:, :, 3] > 40)
  big = max(c['n'] for c in info); main = max(range(len(info)), key=lambda i: info[i]['n'])
  keep = np.zeros(lab.shape, bool)
  for i, c in enumerate(info):
    if c['n'] < big * 0.01: continue
    m = lab == i
    if i != main and (m[0].any() or m[-1].any() or m[:, 0].any() or m[:, -1].any()): continue
    keep |= m
  from PIL import ImageFilter
  keep = np.array(Image.fromarray((keep * 255).astype('uint8')).filter(ImageFilter.MaxFilter(5))) > 0
  s[~keep, 3] = 0
  ys, xs = np.where(s[:, :, 3] > 0)
  return s[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

P = np.array(Image.open('scripts/heroi-24-poses-original.png').convert('RGBA'))
R = np.array(Image.open('scripts/heroi-24-teleporte-original.png').convert('RGBA'))
# cauda do quadro 8 invade a caixa do 7, e o redemoinho do 7 invade a do 8: apaga antes de recortar
P7 = P.copy(); P7[640:860, 935:1030, 3] = 0
P8 = P.copy(); P8[480:650, 900:1030, 3] = 0
poses = [(P, (450, 30, 660, 420)), (P, (670, 30, 880, 420)), (P, (890, 30, 1110, 420)), (P, (1120, 30, 1370, 420)), (P, (1380, 30, 1774, 420)),
         (P, (440, 470, 700, 860)), (P7, (700, 470, 1030, 860)), (P8, (935, 470, 1195, 860)), (P, (1185, 540, 1485, 860)), (P, (1480, 420, 1774, 860))]
raio_boxes = [(0, 130, 270, 610), (280, 130, 550, 610), (550, 130, 815, 610), (815, 130, 1085, 610), (1085, 130, 1350, 610), (1350, 130, 1625, 610), (1625, 130, 1890, 610), (1890, 130, 2172, 610)]
frames = [crop_box(A, b) for A, b in poses]
raio = [crop_box(R, b) for b in raio_boxes]
k = frames[0].shape[0] / raio[0].shape[0]
print('escala raio', round(k, 3), [f.shape[:2] for f in frames])
for f in raio:
  im = Image.fromarray(f); frames.append(np.array(im.resize((round(im.width * k), round(im.height * k)), Image.NEAREST)))

def anchor(s):
  al = s[:, :, 3] > 40; h = s.shape[0]; fx = np.where(al[int(h * 0.9):])[1]
  return (fx.min() + fx.max()) / 2
an = [anchor(f) for f in frames]
L = int(max(an)) + 20; Rr = max(f.shape[1] - int(a) for f, a in zip(frames, an)) + 20
Hc = max(f.shape[0] for f in frames) + 40; cw = L + Rr; cols = 5; rows = (len(frames) + cols - 1) // cols
sheet = np.zeros((Hc * rows, cw * cols, 4), np.uint8)
for i, (f, a) in enumerate(zip(frames, an)):
  r, c = divmod(i, cols); ox = c * cw + L - int(a); oy = r * Hc + Hc - 20 - f.shape[0]
  reg = sheet[oy:oy + f.shape[0], ox:ox + f.shape[1]]; sel = f[:, :, 3] > 0; reg[sel] = f[sel]
Image.fromarray(sheet).save('src/assets/sprites/heroi-24.png'); print(len(frames), sheet.shape)
