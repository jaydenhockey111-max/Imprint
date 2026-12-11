# Composes rendered thumbnails into labelled contact sheets (WebP) for the creative lab.
# Labels use Instrument Sans (OFL) from the canvas-design skill's font folder.
import json, sys, os, glob
from PIL import Image, ImageDraw, ImageFont
RAW = '/tmp/imprint-render'
OUT = 'public/lab'
os.makedirs(OUT + '/sheets', exist_ok=True); os.makedirs(OUT + '/hires', exist_ok=True); os.makedirs(OUT + '/tiles', exist_ok=True)
FONT = '.claude/skills/canvas-design/canvas-fonts/InstrumentSans-Regular.ttf'
f_title = ImageFont.truetype(FONT, 30); f_lab = ImageFont.truetype(FONT, 18)
manifest = {'sheets': [], 'hires': [], 'determinism': [], 'timings': {}}
for m in sorted(glob.glob(RAW + '/manifest*.json')):
    d = json.load(open(m))
    for k in ('sheets', 'hires', 'determinism'): manifest[k] += d[k]
    manifest['timings'].update(d['timings'])
BG = (233, 230, 223); INK = (40, 40, 36)
index = []
for s in manifest['sheets']:
    items = s['items']; cols = s['cols']; rows = (len(items) + cols - 1) // cols
    ims = [Image.open(it['file']).convert('RGB') for it in items]
    th = 300 if s['kind'] != 'aspects' else 260
    ims = [im.resize((round(im.width * th / im.height), th), Image.LANCZOS) for im in ims]
    cw = max(i.width for i in ims); gap = 22; pad = 48
    W = pad * 2 + cols * cw + (cols - 1) * gap; H = pad * 2 + 50 + rows * (th + 34) + (rows - 1) * gap
    sheet = Image.new('RGB', (W, H), BG); dr = ImageDraw.Draw(sheet)
    dr.text((pad, pad - 6), s['title'], font=f_title, fill=INK)
    for n, (im, it) in enumerate(zip(ims, items)):
        r, c = divmod(n, cols)
        x = pad + c * (cw + gap) + (cw - im.width) // 2; y = pad + 50 + r * (th + 34 + gap)
        sheet.paste(im, (x, y)); dr.text((x, y + th + 8), it['label'], font=f_lab, fill=(90, 88, 80))
        # individual tiles for the lab page
        name = f"{s['family']}-{s['kind']}-{n}.webp"
        Image.open(it['file']).convert('RGB').save(f'{OUT}/tiles/{name}', 'WEBP', quality=86)
        it['tile'] = f'/lab/tiles/{name}'
        it.pop('file', None)
    fn = f"{s['family']}-{s['kind']}.webp"
    sheet.save(f'{OUT}/sheets/{fn}', 'WEBP', quality=88)
    s['sheet'] = f'/lab/sheets/{fn}'
    print('sheet', fn, sheet.size)
for h in manifest['hires']:
    im = Image.open(h['file']).convert('RGB')
    fam = h['family']
    # 100% crop from a detailed region (centre-left third) and a downscaled full view
    cx, cy = int(im.width * 0.42), int(im.height * 0.45)
    crop = im.crop((cx - 600, cy - 600, cx + 600, cy + 600))
    crop.save(f'{OUT}/hires/{fam}-crop-100.webp', 'WEBP', quality=90)
    small = im.resize((1200, round(1200 * im.height / im.width)), Image.LANCZOS)
    small.save(f'{OUT}/hires/{fam}-full.webp', 'WEBP', quality=88)
    h['crop'] = f'/lab/hires/{fam}-crop-100.webp'; h['full'] = f'/lab/hires/{fam}-full.webp'
    h['bytesPng'] = os.path.getsize(h['file']); h.pop('file', None)
    print('hires', fam, im.size, h['ms'], 'ms')
json.dump(manifest, open('src/data/lab-manifest.json', 'w'), indent=1)
