import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const exts = new Set(['.js', '.css', '.svg', '.json', '.html']);

function walk(dir) {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out = out.concat(walk(full));
    else out.push(full);
  }
  return out;
}

if (!fs.existsSync(root)) {
  console.error('dist/ introuvable : lancez `vite build` d’abord.');
  process.exit(1);
}

let count = 0;
let saved = 0;
for (const file of walk(root)) {
  if (!exts.has(path.extname(file).toLowerCase())) continue;
  if (file.endsWith('.gz')) continue;
  const src = fs.readFileSync(file);
  if (src.length < 512) continue;
  const gz = zlib.gzipSync(src, { level: 9 });
  if (gz.length < src.length) {
    fs.writeFileSync(`${file}.gz`, gz);
    count += 1;
    saved += src.length - gz.length;
  }
}
console.log(`Compression statique : ${count} fichiers .gz générés (${Math.round(saved / 1024)} Ko économisés).`);
