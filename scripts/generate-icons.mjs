// Génère les icônes PNG de la PWA (aucune dépendance externe : rasterisation + encodage PNG en Node).
// Usage : npm.cmd run icons   (ou node scripts/generate-icons.mjs)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '..', 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

/* ------------------------------- Encodage PNG ------------------------------ */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/* --------------------------------- Géométrie -------------------------------- */
const SIZE = 512; // repère virtuel
const WHITE_STROKES = [
  [4, 8.5, 12, 4],
  [12, 4, 20, 8.5],
  [20, 8.5, 20, 15.5],
  [20, 15.5, 12, 20],
  [12, 20, 4, 15.5],
  [4, 15.5, 4, 8.5],
];
const BLUE_STROKES = [
  [4, 8.5, 12, 13],
  [12, 13, 20, 8.5],
  [12, 13, 12, 20],
];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
  t = clamp(t, 0, 1);
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function minStrokeDist(x, y, strokes) {
  let best = Infinity;
  for (const s of strokes) {
    const d = distToSegment(x, y, s[0], s[1], s[2], s[3]);
    if (d < best) best = d;
  }
  return best;
}

function roundedRectSdf(x, y, half, radius) {
  const qx = Math.abs(x) - (half - radius);
  const qy = Math.abs(y) - (half - radius);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - radius;
}

function renderIcon(size, { maskable = false, fullBleed = false, logoRatio = 0.58 } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = SIZE / size; // taille d'un pixel dans le repère virtuel
  const unit = (SIZE * logoRatio) / 16; // 16 unités = largeur du colis (x de 4 à 20)
  const halfStroke = (1.8 * unit) / 2;
  const radius = 112;

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const x = (px + 0.5) * scale;
      const y = (py + 0.5) * scale;

      // Fond : dégradé bleu électrique -> navy profond, avec un léger halo en haut à gauche.
      const t = clamp((x + y) / (SIZE * 2), 0, 1);
      let r = mix(47, 8, t);
      let g = mix(107, 17, t);
      let b = mix(255, 40, t);
      const glow = Math.max(0, 1 - Math.hypot(x - 110, y - 90) / 470) ** 2 * 0.22;
      r = mix(r, 143, glow);
      g = mix(g, 176, glow);
      b = mix(b, 255, glow);

      let alpha = 1;
      if (!fullBleed && !maskable) {
        const sdf = roundedRectSdf(x - 256, y - 256, 256, radius);
        alpha = clamp(0.5 - sdf / scale, 0, 1);
      }

      // Logo (colis) centré, même géométrie que BrandMark.
      const lx = 12 + (x - 256) / unit;
      const ly = 12 + (y - 256) / unit;
      if (lx >= 2 && lx <= 22 && ly >= 1 && ly <= 23) {
        const dWhite = minStrokeDist(lx, ly, WHITE_STROKES) * unit;
        const dBlue = minStrokeDist(lx, ly, BLUE_STROKES) * unit;
        const cWhite = clamp(0.5 + (halfStroke - dWhite) / scale, 0, 1);
        const cBlue = clamp(0.5 + (halfStroke - dBlue) / scale, 0, 1);
        r = mix(r, 255, cWhite);
        g = mix(g, 255, cWhite);
        b = mix(b, 255, cWhite);
        r = mix(r, 157, cBlue);
        g = mix(g, 184, cBlue);
        b = mix(b, 255, cBlue);
      }

      const i = (py * size + px) * 4;
      rgba[i] = Math.round(r);
      rgba[i + 1] = Math.round(g);
      rgba[i + 2] = Math.round(b);
      rgba[i + 3] = Math.round(alpha * 255);
    }
  }
  return encodePng(size, size, rgba);
}

const outputs = [
  ['icon-192.png', 192, { logoRatio: 0.58 }],
  ['icon-512.png', 512, { logoRatio: 0.58 }],
  ['icon-maskable-512.png', 512, { maskable: true, logoRatio: 0.48 }],
  ['apple-touch-icon.png', 180, { fullBleed: true, logoRatio: 0.58 }],
];

for (const [name, size, opts] of outputs) {
  const png = renderIcon(size, opts);
  fs.writeFileSync(path.join(outDir, name), png);
  console.log(`Icône générée : public/icons/${name} (${size}x${size}, ${Math.round(png.length / 1024)} Ko)`);
}
