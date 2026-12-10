# Separa uma cartela de N quadros lado a lado (com efeitos que quase se encostam) em quadros afastados.
# Acha cada boneco pelos pés, corta na coluna mais vazia entre um e o próximo e cola os pedaços com um vão de `--vao` px.
# Uso: python scripts/separar-colunas.py <entrada.png> <saida.png> <N> [--vao=160]
import sys
from PIL import Image

args = [a for a in sys.argv[1:] if not a.startswith('--')]
vao = int(next((a.split('=')[1] for a in sys.argv[1:] if a.startswith('--vao=')), 160))
src, out, n = args[0], args[1], int(args[2])
im = Image.open(src).convert('RGBA')
W, H = im.size
mask = im.getchannel('A').point(lambda v: 255 if v > 40 else 0)
box = mask.getbbox()
y0, y1 = box[1], box[3]
pe0 = y1 - (y1 - y0) // 4  # faixa dos pés: último quarto da altura ocupada

def soma(x, a, b):
  return mask.crop((x, a, x + 1, b)).histogram()[255]

pes = [soma(x, pe0, y1) for x in range(W)]
total = [soma(x, 0, H) for x in range(W)]
ocup = [x for x in range(W) if pes[x]]
grupos, ini = [], ocup[0]
for a, b in zip(ocup, ocup[1:]):
  if b - a > 25:
    grupos.append((ini, a)); ini = b
grupos.append((ini, ocup[-1]))
if len(grupos) != n:
  raise SystemExit(f'achei {len(grupos)} bonecos pelos pés, esperava {n}: {grupos}')
cortes = [0]
for (a0, a1), (b0, b1) in zip(grupos, grupos[1:]):
  meio = range(a1 + 1, b0)
  cortes.append(min(meio, key=lambda x: (total[x], abs(x - (a1 + b0) / 2))))
cortes.append(W)
pedacos = [im.crop((c0, 0, c1, H)) for c0, c1 in zip(cortes, cortes[1:])]
saida = Image.new('RGBA', (sum(p.size[0] for p in pedacos) + vao * (n - 1), H), (0, 0, 0, 0))
x = 0
for p in pedacos:
  saida.paste(p, (x, 0))
  x += p.size[0] + vao
saida.save(out)
print('cortes', cortes[1:-1], 'pixels cortados', [total[c] for c in cortes[1:-1]])
