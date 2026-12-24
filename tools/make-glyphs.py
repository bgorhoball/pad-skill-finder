"""由字體算出 core/glyphs.js 的字形範本。用法：python3 make-glyphs.py 字體檔... > core/glyphs.js"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, CHARS = 10, 14, '0123456789No.LV|'
rows = []
for path in sys.argv[1:]:
    font = ImageFont.truetype(path, 120)
    cap = font.getbbox('N')[3] - font.getbbox('N')[1]
    for ch in CHARS:
        im = Image.new('L', (240, 240))
        ImageDraw.Draw(im).text((60, 40), ch, fill=255, font=font)
        im = im.filter(ImageFilter.GaussianBlur(cap / 28))
        a = np.asarray(im) > 127
        ys, xs = np.where(a)
        box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
        g = np.asarray(im.crop(box).resize((W, H), Image.BOX), dtype=float) / 255
        rows.append(f"  ['{ch}', {(box[2] - box[0]) / cap:.2f}, {(box[3] - box[1]) / cap:.2f}, '{''.join(str(round(v * 9)) for v in g.reshape(-1))}'],")
print('// 由 tools/make-glyphs.py 產生：字元、闊和高（相對大寫字母高度）、10×14 格的濃淡（0–9）')
print('export const GLYPH_W = 10, GLYPH_H = 14;\nexport const GLYPHS = [\n' + '\n'.join(rows) + '\n];')
