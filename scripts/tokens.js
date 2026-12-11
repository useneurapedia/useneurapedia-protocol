// Reads the two sampled brand colours out of the single tokens file.
import fs from 'node:fs';

export function tokenHex() {
  const css = fs.readFileSync(new URL('../src/tokens.css', import.meta.url), 'utf8');
  const pick = (name) => css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'))[1];
  return { blue: pick('brand-blue'), paper: pick('brand-paper') };
}
