# Matheus (cápsula 6): folha de movimentos (8 quadros) com a sequência de chutes (8 quadros) colada embaixo.
# As duas artes já estão na mesma escala (Matheus parado com ~300 px nas duas) e tudo está apoiado no chão,
# então não há redimensionamento nem `lift`: os chutes viram os quadros 8–15.
from PIL import Image

poses = Image.open('scripts/heroi-29-poses-original.png').convert('RGBA')
chutes = Image.open('scripts/heroi-29-chutes-original.png').convert('RGBA')
gap = 60
sheet = Image.new('RGBA', (max(poses.width, chutes.width), poses.height + gap + chutes.height), (0, 0, 0, 0))
sheet.paste(poses, (0, 0))
sheet.paste(chutes, (0, poses.height + gap))
sheet.save('src/assets/sprites/heroi-29.png')
print('folha', sheet.size)
