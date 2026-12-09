"""Fundo v3 (20 cápsulas): apaga o relógio, o rótulo e o texto do horário que vêm desenhados na arte
(o painel desenha esses textos por cima). Para cada linha, acha a borda ciana de cada lado e
preenche o miolo com a cor escura do próprio painel."""
import sys
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.int32)
out = im.copy()
H, W, _ = im.shape

def bright(p):
    return p[2] > 170 and p[1] > 120

def limpar(y0, y1, xa, xb):
    for y in range(y0, y1 + 1):
        row = im[y]
        # da esquerda: passa pela borda clara e para no primeiro escuro depois dela
        x = xa
        while x < xb and not bright(row[x]): x += 1
        while x < xb and bright(row[x]): x += 1
        left = x + 3
        x = xb
        while x > xa and not bright(row[x]): x -= 1
        while x > xa and bright(row[x]): x -= 1
        right = x - 3
        if right - left < 40: continue
        seg = row[left:right]
        lum = seg.sum(1)
        cor = np.median(seg[lum <= np.percentile(lum, 25)], axis=0)
        out[y, left:right] = cor

# miolo do relógio (dígitos + rótulo) e da barra de horário
limpar(int(sys.argv[3]), int(sys.argv[4]), 590, 1085)
limpar(int(sys.argv[5]), int(sys.argv[6]), 590, 1085)
Image.fromarray(out.astype(np.uint8)).save(dst)
