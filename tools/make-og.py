#!/usr/bin/env python3
"""Draw site/img/og.png (1200x630, the link preview) from img/phase1.jpg and the pixel font."""
import os
from PIL import Image, ImageDraw, ImageFont
S = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site')
F = lambda n: ImageFont.truetype(f'{S}/fonts/press-start-2p-latin-400-normal.woff2', n)
im = Image.new('RGB', (1200, 630), (11, 6, 7)); d = ImageDraw.Draw(im)
for y in range(630):  # a dark red glow behind the title
    k = max(0.0, 1 - abs(y - 210) / 420); d.line([(0, y), (560, y)], fill=(int(11 + 30 * k), int(6 + 9 * k), int(7 + 6 * k)))
shot = Image.open(f'{S}/img/phase1.jpg').resize((640, 480), Image.LANCZOS)
im.paste(shot, (560, 75)); d.rectangle([556, 71, 1203, 558], outline=(0, 0, 0), width=4)
for i in range(0, 1200, 24):  # hazard stripes, top and bottom
    d.polygon([(i, 0), (i + 12, 0), (i + 2, 10), (i - 10, 10)], fill=(220, 161, 0)); d.polygon([(i, 620), (i + 12, 620), (i + 2, 630), (i - 10, 630)], fill=(220, 161, 0))
t = 'FREEDOOM'
for dx, c in ((8, (0, 0, 0)), (4, (74, 13, 8)), (0, (255, 90, 74))): d.text((48 + dx, 150 + dx), t, font=F(56), fill=c)
d.text((50, 250), 'PHASE 1 + PHASE 2', font=F(22), fill=(255, 210, 58))
d.text((50, 292), 'IN YOUR BROWSER', font=F(22), fill=(255, 210, 58))
y = 360
for line in ('Free, open-source first-person', 'shooter campaigns. Nothing to', 'install, no account.'):
    d.text((50, y), line, font=F(14), fill=(236, 230, 216)); y += 30
x = 50
for chip in ('NO ADS', 'NO TRACKERS', 'OPEN SOURCE'):
    w = d.textlength(chip, font=F(12)) + 24; d.rectangle([x, 480, x + w, 514], fill=(26, 29, 34), outline=(0, 0, 0), width=2)
    d.rectangle([x + 2, 482, x + w - 2, 512], outline=(45, 50, 58), width=2); d.text((x + 12, 491), chip, font=F(12), fill=(236, 194, 133)); x += w + 12
d.text((50, 560), 'the-caffeinated-coder.github.io/freedoom-web', font=F(11), fill=(154, 163, 173))
im.save(f'{S}/img/og.png'); print('og.png', im.size)
