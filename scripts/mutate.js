// Mutation harness: break a fresh build on purpose and require the matching gate to notice.
// Anchors are structural (tags and data attributes) and every record is read at run time,
// so the harness keeps working after the register is wired.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { register } from '../src/register.js';
import { statedAddress } from '../src/facts.js';
import { build } from './build.js';
import { runGates, withRecord } from './checks.js';

const edit = (dir, file, fn) => {
  const p = path.join(dir, file);
  const before = fs.readFileSync(p, 'utf8');
  const after = fn(before);
  if (after === before) throw new Error(`mutation anchor not found in ${file}`);
  fs.writeFileSync(p, after);
};
const beforeMainEnds = (snippet) => (s) => s.replace('</main>', `${snippet}</main>`);
const flipCa = statedAddress(register.ca)
  ? { state: 'absent', value: '' }
  : { state: 'stated', value: 'So11111111111111111111111111111111111111112' };

const mutations = [
  ['logo removed from dist', 'logo is in dist', (d) => fs.rmSync(path.join(d, 'logo.png'))],
  ['font removed from dist', 'every file referenced', (d) => fs.rmSync(path.join(d, 'fonts', 'inter-latin-400-normal.woff2'))],
  ['unstated X record gets a link', 'unstated records have no link',
    (d) => edit(d, 'index.html', (s) => s.replace(/<(a|span)[^>]*data-social="x"[^>]*>/, '<a data-social="x" href="https://x.com/someone">')),
    withRecord(register, 'x', { state: 'absent', url: '' })],
  ['contract slot disagrees with register', 'contract slot matches',
    (d) => build({ outDir: d, register: withRecord(register, 'ca', flipCa) })],
  ['rogue address added', 'address-shaped strings',
    (d) => edit(d, 'index.html', beforeMainEnds('<p>7Np41oeYqPefeNQEHSv1UDhYrehxin3NStELsSKCT4K2</p>'))],
  ['rogue 0x address added', 'address-shaped strings',
    (d) => edit(d, 'index.html', beforeMainEnds(`<p>0x${'ab12'.repeat(10)}</p>`))],
  ['date added', 'no dates', (d) => edit(d, 'index.html', beforeMainEnds('<p>as of March 2027</p>'))],
  ['unbuilt claim added', 'no unbuilt claims', (d) => edit(d, 'index.html', beforeMainEnds('<p>Fully audited</p>'))],
  ['reference phrase added', 'no two-word phrase', (d) => edit(d, 'index.html', beforeMainEnds('<p>Joining takes one message</p>'))],
  ['hex literal added to css', 'palette literals', (d) => edit(d, 'styles.css', (s) => `${s}\n.zz { color: #123456; }\n`)],
  ['ch unit added', 'no ch units', (d) => edit(d, 'styles.css', (s) => `${s}\n.zz { width: 40ch; }\n`)],
  ['a soon control gets enabled', 'controls for unbuilt features', (d) => edit(d, 'index.html', (s) => s.replace(/ disabled>Voting/, '>Voting'))],
  ['an animation loses its element', 'every keyframe', (d) => edit(d, 'styles.css', (s) => s.replace('animation: np-caret', 'animation: none'))],
  ['reveal failsafe removed', 'reveal failsafe', (d) => edit(d, 'index.html', (s) => s.replace('2200', '999999'))],
];

let caught = 0;
for (const [name, gate, apply, reg = register] of mutations) {
  const dir = build({ outDir: fs.mkdtempSync(path.join(os.tmpdir(), 'np-mut-')), register: reg });
  apply(dir);
  const { failed } = await runGates(dir, register === reg ? register : reg, { quiet: true });
  const hit = failed.some((f) => f.includes(gate));
  if (hit) caught++;
  console.log(`${hit ? 'CAUGHT' : 'MISSED'}  ${name}`);
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`\n${caught}/${mutations.length} mutations caught`);
process.exitCode = caught === mutations.length ? 0 : 1;
