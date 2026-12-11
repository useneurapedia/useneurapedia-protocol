// Regenerates the stripped, resized site images in public/ from the private originals in brand/.
// Run only when the artwork changes; the outputs are committed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode, encode, resize } from './png.js';
import { tokenHex } from './tokens.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
fs.mkdirSync(pub, { recursive: true });

const solid = decode(fs.readFileSync(path.join(root, 'brand', 'LOGO NEURAPEDIA PNG.png')));
const clear = decode(fs.readFileSync(path.join(root, 'brand', 'LOGO NEURAPEDIA PNG...png')));

// The mark spans x 568-1429, y 550-1448 in both 2000 px originals.
const centred = (side) => ({ x: Math.round(998.5 - side / 2), y: Math.round(999 - side / 2), side });

fs.writeFileSync(path.join(pub, 'logo.png'), encode(resize(solid, centred(1240), 256)));
fs.writeFileSync(path.join(pub, 'apple-touch-icon.png'), encode(resize(solid, centred(1300), 180)));
fs.writeFileSync(path.join(pub, 'mark.png'), encode(resize(clear, centred(920), 480)));

// Favicon: sample the stripped logo on a 32 x 32 grid and emit one rect per run of light cells.
const logo = decode(fs.readFileSync(path.join(pub, 'logo.png')));
const grid = resize(logo, { x: 16, y: 16, side: 224 }, 32);
let rects = '';
for (let y = 0; y < 32; y++) {
  let start = -1;
  for (let x = 0; x <= 32; x++) {
    // Paper pixels have a high red channel; the blue field does not.
    const light = x < 32 && grid.rgba[(y * 32 + x) * 4] > 140;
    if (light && start < 0) start = x;
    if (!light && start >= 0) {
      rects += `M${start} ${y}h${x - start}v1h-${x - start}z`;
      start = -1;
    }
  }
}
const { blue, paper } = tokenHex();
fs.writeFileSync(
  path.join(pub, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" shape-rendering="crispEdges"><rect width="32" height="32" rx="6" fill="${blue}"/><path fill="${paper}" d="${rects}"/></svg>\n`,
);
console.log('public/: logo.png, mark.png, apple-touch-icon.png, favicon.svg');
