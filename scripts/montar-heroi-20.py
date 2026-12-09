# Herói 01 novo: poses (cartela 1) + sequência do raio (cartela 2), mesma escala, folha única alinhada pelos pés.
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

P = np.array(Image.open('scripts/heroi-20-poses-original.png').convert('RGBA'))
R = np.array(Image.open('scripts/heroi-20-raio-original.png').convert('RGBA'))
poses_boxes = [(490, 30, 690, 420), (720, 30, 920, 420), (950, 30, 1160, 420), (1170, 30, 1400, 420), (1400, 30, 1774, 420),
               (480, 460, 700, 860), (700, 460, 1030, 860), (930, 460, 1300, 860), (1180, 560, 1500, 860), (1500, 420, 1774, 860)]
raio_boxes = [(40, 20, 230, 360), (270, 20, 495, 360), (515, 20, 745, 360), (765, 20, 1010, 360), (1035, 0, 1295, 360), (1310, 0, 1590, 360), (1595, 0, 1868, 360), (1878, 0, 2172, 360),
              (0, 362, 318, 724), (318, 362, 657, 724), (657, 362, 1063, 724), (1063, 362, 1533, 724), (1533, 362, 2172, 724)]
frames = [crop_box(P, b) for b in poses_boxes]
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
Image.fromarray(sheet).save('src/assets/sprites/heroi-20.png'); print(len(frames), sheet.shape)
