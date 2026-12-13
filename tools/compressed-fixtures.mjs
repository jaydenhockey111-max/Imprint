// Writes public/lab/files/: eight small files in common compressed formats for the
// digital-fingerprint evaluation (Phase 3A.1). Content is authored for Imprint or derived
// from the CC0 photos in public/lab/photos. Deterministic: fixed timestamps, no randomness.
//   node --experimental-strip-types tools/compressed-fixtures.mjs
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, crc32, deflateRawSync, deflateSync, gzipSync } from 'node:zlib';
import { encodePNG } from './png.ts';

const out = 'public/lab/files/';
mkdirSync(out, { recursive: true });

const prose = `Field notes, harbour wall

The tide came in under a flat sky. Gulls worked the line where the sand turns dark.
A boy carried a red bucket to the steps and back, thirteen times, and never spilled it.
By four the light went copper and the anchored boats all pointed the same way.
`.repeat(12);
const csv = ['minute,temperature,wind,gust']
  .concat(Array.from({ length: 1440 }, (_, i) => [i, (11 + 4 * Math.sin(i / 229)).toFixed(2), (6 + 3 * Math.sin(i / 37)).toFixed(1), (9 + 5 * Math.abs(Math.sin(i / 13))).toFixed(1)].join(',')))
  .join('\n');

// Minimal stored-deflate ZIP writer with fixed DOS timestamps.
function zip(entries) {
  const local = [],
    central = [];
  let offset = 0;
  for (const [name, text] of entries) {
    const data = Buffer.from(text),
      packed = deflateRawSync(data, { level: 9 }),
      n = Buffer.from(name);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(8, 8);
    h.writeUInt16LE(0, 10);
    h.writeUInt16LE(0x5a21, 12); // 2025-01-01
    h.writeUInt32LE(crc32(data), 14);
    h.writeUInt32LE(packed.length, 18);
    h.writeUInt32LE(data.length, 22);
    h.writeUInt16LE(n.length, 26);
    local.push(h, n, packed);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    h.copy(c, 8, 6, 30);
    c.writeUInt32LE(offset, 42);
    central.push(c, n);
    offset += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(central),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, dir, end]);
}

// One-page PDF with a Flate-compressed content stream.
function pdf(lines) {
  const content = deflateSync(Buffer.from('BT /F1 11 Tf 56 760 Td 14 TL ' + lines.map((l) => `(${l.replace(/[()\\]/g, '')}) '`).join(' ') + ' ET'));
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const parts = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
  const offsets = [];
  let at = parts[0].length;
  objects.forEach((o, i) => {
    const body =
      o === null
        ? Buffer.concat([Buffer.from(`${i + 1} 0 obj\n<< /Length ${content.length} /Filter /FlateDecode >>\nstream\n`), content, Buffer.from('\nendstream\nendobj\n')])
        : Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`);
    offsets.push(at);
    parts.push(body);
    at += body.length;
  });
  const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  parts.push(Buffer.from(xref + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`));
  return Buffer.concat(parts);
}

const docx = zip([
  ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
  ['word/document.xml', '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + prose.split('\n').map((l) => `<w:p><w:r><w:t>${l}</w:t></w:r></w:p>`).join('') + '</w:body></w:document>'],
]);

// A smooth synthetic gradient PNG: compressed image data, not a photograph.
const W = 320, H = 240, px = new Uint8Array(W * H * 4);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) px.set([40 + (x * 180) / W, 90 + (y * 120) / H, 160 - (x * y) / 800, 255], (y * W + x) * 4);

writeFileSync(out + 'notes.zip', zip([['notes.txt', prose], ['readings.csv', csv]]));
writeFileSync(out + 'readings.csv.gz', gzipSync(csv, { level: 9, mtime: 0 }));
writeFileSync(out + 'notes.pdf', pdf(prose.split('\n').slice(0, 40)));
writeFileSync(out + 'notes.docx', docx);
writeFileSync(out + 'gradient.png', encodePNG(px, W, H));
copyFileSync('public/lab/photos/brick.jpg', out + 'brick.jpg');
copyFileSync('tests/fixtures/audio/tone.mp3', out + 'tone.mp3');
writeFileSync(out + 'notes.txt.br', brotliCompressSync(Buffer.from(prose + csv)));
console.log('wrote', readFileSync(out + 'notes.zip').length, 'byte zip and 7 more');
