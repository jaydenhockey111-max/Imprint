# Lays out Phase 1.5 contact sheets and before/after comparisons (WebP) for the creative lab.
import json, os
from PIL import Image, ImageDraw, ImageFont
RAW = '/tmp/imprint-p15'; OUT = 'public/lab/p15'
os.makedirs(OUT, exist_ok=True)
FONT = '.claude/skills/canvas-design/canvas-fonts/InstrumentSans-Regular.ttf'
ft = ImageFont.truetype(FONT, 30); fl = ImageFont.truetype(FONT, 18)
BG = (233, 230, 223); INK = (40, 40, 36); MUTE = (95, 92, 86)
m = json.load(open(RAW + '/manifest.json'))
def sheet(title, items, cols, th=300, out=None):
    ims = [Image.open(i['file']).convert('RGB') for i in items]
    tw = [round(im.width * th / im.height) for im in ims]
    cw = max(tw); rows = (len(ims) + cols - 1) // cols
    W = 50 * 2 + cols * cw + (cols - 1) * 20; H = 110 + rows * (th + 56) + 20
    c = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(c)
    d.text((50, 40), title, font=ft, fill=INK)
    for k, (im, it) in enumerate(zip(ims, items)):
        x = 50 + (k % cols) * (cw + 20); y = 110 + (k // cols) * (th + 56)
        c.paste(im.resize((tw[k], th), Image.LANCZOS), (x, y))
        d.text((x, y + th + 12), it.get('label', ''), font=fl, fill=MUTE)
    c.save(f'{OUT}/{out}.webp', 'WEBP', quality=86, method=6)
for s in m['sheets']:
    sheet(s['title'], s['items'], s['cols'], out=s['id'])
# high-res crop of the 4800 x 6000 render
hi = Image.open(RAW + '/hires.png').convert('RGB')
hi.crop((1300, 2300, 2500, 3500)).save(f'{OUT}/flow2-hires-crop-100.webp', 'WEBP', quality=88, method=6)
hi.resize((960, 1200), Image.LANCZOS).save(f'{OUT}/flow2-hires-full.webp', 'WEBP', quality=86, method=6)
# before / after
def pair(title, before, after, out, h=520):
    A = Image.open(before).convert('RGB'); B = Image.open(after).convert('RGB')
    A = A.resize((round(A.width * h / A.height), h), Image.LANCZOS); B = B.resize((round(B.width * h / B.height), h), Image.LANCZOS)
    W = 100 + A.width + 40 + B.width; c = Image.new('RGB', (W, h + 170), BG); d = ImageDraw.Draw(c)
    d.text((50, 40), title, font=ft, fill=INK)
    c.paste(A, (50, 110)); c.paste(B, (50 + A.width + 40, 110))
    d.text((50, 110 + h + 14), 'Before (Phase 1)', font=fl, fill=MUTE); d.text((50 + A.width + 40, 110 + h + 14), 'After (Phase 1.5)', font=fl, fill=MUTE)
    c.save(f'{OUT}/{out}.webp', 'WEBP', quality=86, method=6)
# compose new audio row (bone, seed 7) as a strip for the comparison
row = [Image.open(f'{RAW}/audio-{r}.png').convert('RGB') for r in ['voice', 'lullaby', 'heartbeat', 'piano', 'rain', 'groove']]
strip = Image.new('RGB', (6 * 240 + 5 * 12, 300), BG)
for i, im in enumerate(row): strip.paste(im.resize((240, 300), Image.LANCZOS), (i * 252, 0))
strip.save(RAW + '/strip-flow.png')
mrow = [Image.open(f'{RAW}/matter-new-{i}.png').convert('RGB') for i in range(6)]
ms = Image.new('RGB', (6 * 240 + 5 * 12, 300), BG)
for i, im in enumerate(mrow): ms.paste(im.resize((240, 300), Image.LANCZOS), (i * 252, 0))
ms.save(RAW + '/strip-matter.png')
old = Image.open('public/lab/sheets/flow-audio.webp').convert('RGB'); old.crop((40, 90, old.width - 40, 400)).save(RAW + '/old-flow.png')
old = Image.open('public/lab/sheets/matter-audio.webp').convert('RGB'); old.crop((40, 90, old.width - 40, 400)).save(RAW + '/old-matter.png')
pair('FLOW: six recordings (voice, lullaby, heartbeat, piano, rain, groove)', RAW + '/old-flow.png', RAW + '/strip-flow.png', 'before-after-flow', 300)
pair('FLOW: detail at 100% of a 4800 × 6000 print file', 'public/lab/hires/flow-crop-100.webp', f'{OUT}/flow2-hires-crop-100.webp', 'before-after-flow-detail', 600)
pair('MATTER: six recordings, same seed and palette', RAW + '/old-matter.png', RAW + '/strip-matter.png', 'before-after-matter', 300)
if os.path.exists(RAW + '/new-hero-d.png'):
    pair('Landing hero, desktop 1440 × 900 (before: direction B, Living Memory)', 'public/lab/shots/living-memory-desktop.webp', RAW + '/new-hero-d.png', 'before-after-hero', 450)
for s in m['sheets']:
    for it in s['items']: it.pop('file', None)
json.dump(m, open(f'{OUT}/manifest.json', 'w'), indent=1)
print(sorted(os.listdir(OUT)))
