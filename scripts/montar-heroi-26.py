# Jefferson (cápsula 2): folha de golpes (9 quadros) com o mortal para trás (8 quadros) numa linha nova embaixo.
# No mortal as sombras dos quadros no ar ficam soltas no chão e o analisador as juntaria ao quadro errado:
# elas são apagadas, todo quadro é apoiado na mesma linha do chão e a altura do salto vai para `lift`
# em defaults.ts (impressa aqui, em fração da altura de referência da folha).
from PIL import Image

poses = Image.open('scripts/heroi-26-poses-original.png').convert('RGBA')
mortal = Image.open('scripts/heroi-26-mortal-original.png').convert('RGBA')

def solid_bbox(im):
  return im.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()

# sombras soltas embaixo dos quadros no ar (3 a 7 da arte original)
mortal.paste((0, 0, 0, 0), (700, 535, 1680, mortal.height))

# colunas de cada quadro na arte do mortal (x0, x1)
cols = [(15, 238), (240, 478), (430, 690), (692, 950), (980, 1180), (1195, 1425), (1428, 1680), (1680, 2000)]
GROUND = 578  # pés / sombra no chão nos quadros apoiados

ref_poses = solid_bbox(poses.crop((418, 0, 680, 360)))
ref_mortal = solid_bbox(mortal.crop((cols[0][0], 0, cols[0][1], mortal.height)))
k = (ref_poses[3] - ref_poses[1]) / (ref_mortal[3] - ref_mortal[1])

frames, lifts = [], []
for i, (x0, x1) in enumerate(cols):
  part = mortal.crop((x0, 0, x1, mortal.height))
  # o quadro 2 decola e a poeira invade a coluna do 1: corta a poeira à direita do 1
  if i == 1:
    part.paste((0, 0, 0, 0), (part.width - 40, 480, part.width, part.height))
  # e a coluna do 2 começa sobre a cabeça do 1: apaga essa sobra (a poeira embaixo fica)
  if i == 2:
    part.paste((0, 0, 0, 0), (0, 0, 50, 480))
  bx0, by0, bx1, by1 = solid_bbox(part)
  f = part.crop((bx0, by0, bx1, by1))
  frames.append(f.resize((round(f.width * k), round(f.height * k)), Image.LANCZOS))
  lifts.append(max(0, GROUND - by1) * k)

gap, pad = 60, 70
row_h = max(f.height for f in frames)
row_w = sum(f.width for f in frames) + pad * (len(frames) - 1)
W = max(poses.width, row_w + 40)
H = poses.height + gap + row_h + 20
sheet = Image.new('RGBA', (W, H), (0, 0, 0, 0))
sheet.paste(poses, (0, 0))
x = (W - row_w) // 2
base = poses.height + gap + row_h
for f in frames:
  sheet.alpha_composite(f, (x, base - f.height))
  x += f.width + pad
sheet.save('src/assets/sprites/heroi-26.png')
print('escala', round(k, 3), 'folha', sheet.size)
print('subida em px da folha (quadros 9-16):', [round(v) for v in lifts])
