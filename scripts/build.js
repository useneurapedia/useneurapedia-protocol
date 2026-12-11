// Builds the static site into dist/. build() can also target another folder with another register,
// which is how the gates and mutation harness exercise both branches.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { register as liveRegister } from '../src/register.js';
import { renderPage } from '../src/render.js';
import { tokenHex } from './tokens.js';

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLIENT = ['main.js', 'register.js', 'facts.js', 'data.js', 'board.js', 'scene.js', 'logo.js', 'motion.js', 'logic.js', 'controls.js', 'tape.js'];
const PUBLIC = ['logo.png', 'mark.png', 'apple-touch-icon.png', 'favicon.svg'];
const FONTS = [
  ['inter', ['400', '500', '600']],
  ['source-serif-4', ['500', '600']],
  ['ibm-plex-mono', ['400', '500']],
];

export function build({ outDir = path.join(root, 'dist'), register = liveRegister } = {}) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, 'fonts'), { recursive: true });
  const src = (f) => path.join(root, 'src', f);

  fs.writeFileSync(path.join(outDir, 'index.html'), renderPage(register, { themeColor: tokenHex().paper }));
  fs.writeFileSync(path.join(outDir, 'styles.css'), fs.readFileSync(src('tokens.css'), 'utf8') + fs.readFileSync(src('styles.css'), 'utf8'));
  for (const f of CLIENT) fs.copyFileSync(src(f), path.join(outDir, f));
  if (register !== liveRegister) {
    fs.writeFileSync(path.join(outDir, 'register.js'), `export const register = ${JSON.stringify(register, null, 2)};\n`);
  }
  for (const f of PUBLIC) fs.copyFileSync(path.join(root, 'public', f), path.join(outDir, f));
  for (const [family, weights] of FONTS) {
    const pkg = path.join(root, 'node_modules', '@fontsource', family);
    for (const w of weights) {
      const name = `${family}-latin-${w}-normal.woff2`;
      fs.copyFileSync(path.join(pkg, 'files', name), path.join(outDir, 'fonts', name));
    }
    // the SIL Open Font License travels with the font files
    fs.copyFileSync(path.join(pkg, 'LICENSE'), path.join(outDir, 'fonts', `${family}-LICENSE.txt`));
  }
  if (!fs.existsSync(path.join(outDir, 'logo.png'))) throw new Error('logo.png missing from build output');
  return outDir;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`built ${path.relative(root, build())}/`);
}
