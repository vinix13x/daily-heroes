# Ramon (cápsula 3): folha de poses (retrato + 9 quadros) com a transformação (6 quadros) numa linha nova embaixo,
# na mesma escala do quadro parado, para o analisador numerar os novos quadros como 9–14.
from PIL import Image

poses = Image.open('scripts/heroi-25-poses-original.png').convert('RGBA')
trans = Image.open('scripts/heroi-25-transformacao-original.png').convert('RGBA')

def solid_bbox(im):
  # ignora poeira quase transparente (a arte da transformação tem pontinhos soltos no topo)
  return im.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()

# limpa a poeira: tudo com alfa baixo vira transparente
trans.putalpha(trans.getchannel('A').point(lambda a: a if a > 40 else 0))

# altura do Ramon parado: 1º quadro de cada folha
ref_poses = solid_bbox(poses.crop((418, 0, 660, 560)))
ref_trans = solid_bbox(trans.crop((0, 0, 320, trans.height)))
k = (ref_poses[3] - ref_poses[1]) / (ref_trans[3] - ref_trans[1])
x0, y0, x1, y1 = solid_bbox(trans)
row = trans.crop((x0, y0, x1, y1))
row = row.resize((round(row.width * k), round(row.height * k)), Image.LANCZOS)
print('escala', round(k, 3), 'linha', row.size)

gap = 60
W = max(poses.width, row.width + 40)
H = poses.height + gap + row.height + 20
sheet = Image.new('RGBA', (W, H), (0, 0, 0, 0))
sheet.paste(poses, (0, 0))
sheet.alpha_composite(row, ((W - row.width) // 2, poses.height + gap))
sheet.save('src/assets/sprites/heroi-25.png')
print('folha', sheet.size)
