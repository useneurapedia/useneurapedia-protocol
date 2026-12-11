// The gate definitions. Each gate throws on failure. runGates() works against any build folder + register.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { build, root } from './build.js';
import { chunks, decode } from './png.js';
import { tokenHex } from './tokens.js';
import { STATES, statedAddress, statedUrl } from '../src/facts.js';
import { ICON_X, ICON_GITHUB, renderBody } from '../src/render.js';
import { sortRows, matchRow, holdOrder, plainShare, sealParts } from '../src/logic.js';
import { selectBoosts, pickPair, toRow, fmtUsd, withoutOwn, fetchOwn, fetchTrending, logoChain, backoffMs, POLL_MS } from '../src/data.js';

const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const walk = (dir, skip = []) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (skip.includes(e.name)) return [];
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full, skip) : [full];
  });
const repoFiles = () => walk(root, ['brand', 'reference', 'node_modules', '.internal', 'dist', '.git']);
const textOf = (html) => html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#\d+;|&\w+;/g, ' ');
// visible text plus the attributes people can read or hear
const spoken = (html) =>
  [textOf(html), ...[...html.matchAll(/(?:aria-label|title|alt|content)="([^"]*)"/g)].map((m) => m[1])].join(' . ');
// human-readable string literals in the client scripts
const jsStrings = (dist) =>
  ['main.js', 'board.js', 'scene.js', 'tape.js', 'controls.js'].flatMap((f) =>
    [...read(dist, f).replace(/^\s*\/\/.*$/gm, '').matchAll(/(['`])((?:(?!\1)[^\\\n])*)\1/g)].map((m) => m[2]).filter((s) => /[A-Za-z]{2,} [A-Za-z]/.test(s)),
  );

const SAMPLE_CA = 'So11111111111111111111111111111111111111112'; // wrapped SOL mint, used only to exercise the stated branch
export const withRecord = (register, key, record) => ({ ...register, [key]: record });

const pair = (address, extra = {}) => ({
  chainId: 'solana', baseToken: { address, symbol: 'TST', name: 'Test' }, priceUsd: '0.5', priceChange: { h24: 3 }, volume: { h24: 10 }, ...extra,
});
const json = (body, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) });

export const overlap = { common: [] };

export function gates(dist, register) {
  const html = () => read(dist, 'index.html');
  return [
    ['gitignore lists private paths', () => {
      const lines = read(root, '.gitignore').split(/\r?\n/);
      for (const need of ['brand/', 'reference/', 'dist/', 'node_modules/', '.env', '.env.*', '.internal/']) assert(lines.includes(need), `missing ${need}`);
    }],
    ['register records are well formed', () => {
      for (const [key, rec] of Object.entries(register)) assert(STATES.includes(rec.state), `${key}: bad state`);
      for (const key of ['ca', 'x', 'github', 'market']) assert(register[key], `missing ${key}`);
      if (register.ca.state === 'stated') assert(statedAddress(register.ca), 'ca stated but not a valid address');
      for (const key of ['x', 'github']) if (register[key].state === 'stated') assert(statedUrl(register[key]), `${key} stated without https url`);
    }],
    ['every file referenced by the build exists', () => {
      const refs = new Set();
      for (const m of html().matchAll(/(?:src|href)="([^"#]+)"/g)) if (!/^[a-z]+:/i.test(m[1])) refs.add(m[1]);
      for (const m of read(dist, 'styles.css').matchAll(/url\("([^"]+)"\)/g)) refs.add(m[1]);
      for (const f of fs.readdirSync(dist).filter((f) => f.endsWith('.js'))) {
        for (const m of read(dist, f).matchAll(/from '\.\/([^']+)'/g)) refs.add(m[1]);
        for (const m of read(dist, f).matchAll(/'([\w-]+\.(?:png|svg))'/g)) refs.add(m[1]);
      }
      for (const ref of refs) assert(fs.existsSync(path.join(dist, ref)), `missing ${ref}`);
      assert(refs.size >= 15, 'suspiciously few references found');
    }],
    ['logo is in dist and referenced by index.html', () => {
      assert(fs.existsSync(path.join(dist, 'logo.png')), 'dist/logo.png missing');
      assert(/<img[^>]+src="logo\.png"/.test(html()), 'index.html does not reference logo.png');
    }],
    ['images carry no metadata', () => {
      for (const f of walk(dist).filter((f) => f.endsWith('.png'))) {
        const types = chunks(fs.readFileSync(f)).map((c) => c.type);
        assert(types.every((t) => ['IHDR', 'IDAT', 'IEND'].includes(t)), `${path.basename(f)}: ${types}`);
      }
      assert(!/<metadata|canva|xmp|exif/i.test(read(dist, 'favicon.svg')), 'favicon metadata');
    }],
    ['no original brand or reference file ships', () => {
      const hash = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
      const originals = ['brand', 'reference'].filter((d) => fs.existsSync(path.join(root, d))).flatMap((d) => walk(path.join(root, d))).map(hash);
      for (const f of walk(dist)) {
        assert(!originals.includes(hash(f)), `${path.basename(f)} is a copy of an original`);
        assert(!/\.jpe?g$/i.test(f), 'unexpected jpeg in dist');
      }
    }],
    ['favicon is a 32x32 svg', () => {
      assert(/width="32" height="32" viewBox="0 0 32 32"/.test(read(dist, 'favicon.svg')));
    }],
    ['palette literals live in the tokens file only', () => {
      const literal = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?![-\w])|\b(?:rgba?|hsla?|oklch|oklab)\(/i;
      for (const f of walk(path.join(root, 'src')).filter((f) => !f.endsWith('tokens.css'))) {
        const body = read(f).replace(/&#\$?\{?[^;]*;/g, '').replace(/href="#[\w-]+"/g, '');
        assert(!literal.test(body), `${path.basename(f)}: ${body.match(literal)?.[0]}`);
      }
      const served = read(dist, 'styles.css');
      assert.equal(served.slice(served.indexOf('@font-face')).match(literal), null, 'literal after tokens in styles.css');
    }],
    ['token colours are present in the logo pixels', () => {
      const { rgba } = decode(fs.readFileSync(path.join(root, 'public', 'logo.png')));
      for (const hex of Object.values(tokenHex())) {
        const want = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        let near = 0;
        for (let i = 0; i < rgba.length; i += 4) if (want.every((v, k) => Math.abs(rgba[i + k] - v) <= 3)) near++;
        assert(near > 500, `${hex} not found in logo (${near} px)`);
      }
    }],
    ['unstated records have no link', () => {
      for (const [key, host] of [['x', /href="https:\/\/(?:www\.)?(?:x|twitter)\.com/], ['github', /href="https:\/\/(?:www\.)?github\.com/]]) {
        const tag = html().match(new RegExp(`<(a|span)[^>]*data-social="${key}"[^>]*>`));
        assert(tag, `${key} icon missing`);
        if (statedUrl(register[key])) {
          assert(tag[1] === 'a' && tag[0].includes(`href="${statedUrl(register[key])}"`), `${key} stated but not linked`);
        } else {
          assert(tag[1] === 'span' && !tag[0].includes('href'), `${key} unstated but rendered as a link`);
          assert(!host.test(html()), `${key} unstated but an href to it exists`);
        }
      }
    }],
    ['both social icons use official paths and carry no text', () => {
      for (const icon of [ICON_X, ICON_GITHUB]) assert(html().includes(icon.d));
      const block = html().match(/<span class="np-socials">([\s\S]*?)<\/nav>/)[1];
      assert.equal(textOf(block).trim(), '', 'text label inside socials');
      assert(!/\.np-socials?[^{]*\{[^}]*display:\s*none/.test(read(dist, 'styles.css')), 'socials hidden at some width');
    }],
    ['contract slot matches the register', () => {
      const tag = html().match(/<button[^>]*data-slot="ca"[^>]*>/)[0];
      const ca = statedAddress(register.ca);
      if (ca) {
        assert(!/\sdisabled/.test(tag) && tag.includes(`data-ca="${ca}"`), 'stated CA not live');
        assert(html().includes(`<code class="np-ca-value">${ca}</code>`), 'full address not shown');
      } else {
        assert(/\sdisabled/.test(tag) && !tag.includes('data-ca'), 'unstated CA is clickable');
      }
    }],
    ['branch: CA absent and unconfirmed are inert', () => {
      for (const record of [{ state: 'absent', value: '' }, { state: 'unconfirmed', value: SAMPLE_CA }]) {
        const body = renderBody(withRecord(register, 'ca', record));
        assert(/data-slot="ca"[^>]*disabled/.test(body));
        assert(!body.includes(SAMPLE_CA), 'unconfirmed address leaked into the page');
        const own = body.match(/<li class="np-row np-own is-placeholder"[\s\S]*?<\/li>/)[0];
        assert(own.includes('src="logo.png"') && own.includes('· · · · ·') && !own.includes('href') && !own.includes('np-letter'));
      }
    }],
    ['branch: CA stated is live', () => {
      const out = build({ outDir: fs.mkdtempSync(path.join(os.tmpdir(), 'np-stated-')), register: withRecord(register, 'ca', { state: 'stated', value: SAMPLE_CA }) });
      const body = read(out, 'index.html');
      assert(body.includes(`data-ca="${SAMPLE_CA}"`) && body.includes('np-own is-skeleton') && !body.includes('is-placeholder'));
      assert(read(out, 'register.js').includes(SAMPLE_CA));
      fs.rmSync(out, { recursive: true, force: true });
    }],
    ['address-shaped strings all belong to stated records', () => {
      const allowed = Object.values(register).filter((r) => r.state === 'stated').flatMap((r) => [r.value, r.url]).filter(Boolean);
      const ca = register.ca.value;
      for (const f of walk(dist).filter((f) => /\.(html|js|css)$/.test(f))) {
        const body = read(f).replace(/ d="[^"]*"/g, '').replace(/d: '[^']*'/g, '');
        const found = body.match(/\b0x[0-9a-fA-F]{40}\b|\b(?=[A-Za-z1-9]*\d)(?=[A-Za-z1-9]*[A-Z])(?=[A-Za-z1-9]*[a-z])[1-9A-HJ-NP-Za-km-z]{32,44}\b|\bSo1{20,}\d\b/g) || [];
        for (const hit of found) assert(hit === ca || allowed.some((a) => a.includes(hit)), `${path.basename(f)}: unregistered address ${hit}`);
      }
    }],
    ['no dates or clock strings', () => {
      const all = [spoken(html()), ...jsStrings(dist)].join(' . ');
      const date = /\b(?:19|20)\d\d\b|\b(?:January|February|March|April|June|July|August|September|October|November|December)\b|\bas of\b|\blast (?:updated|checked)\b|\bchecked\b|\bupdated at\b|\b\d{1,2}:\d\d\b/i;
      assert(!date.test(all), `found "${all.match(date)?.[0]}"`);
      for (const f of ['main.js', 'board.js', 'scene.js', 'data.js', 'tape.js', 'controls.js']) assert(!/new Date|Date\.now|toLocale(?:Date|Time)String/.test(read(dist, f)), `${f} formats time`);
    }],
    ['no unbuilt claims', () => {
      const all = [spoken(html()), ...jsStrings(dist)].join(' ');
      const claim = /AI agents?|audit|post-quantum|quantum|formal(?:ly)? verif|deploy your own/i;
      assert(!claim.test(all), `found "${all.match(claim)?.[0]}"`);
    }],
    ['no two-word phrase shared with the reference copy', () => {
      const file = path.join(root, '.internal', 'reference-copy.txt');
      if (!fs.existsSync(file)) return 'skipped: .internal/reference-copy.txt not present';
      const grams = (text) => {
        const out = new Set();
        for (const sentence of text.toLowerCase().split(/[.!?…:;|()·↓→\n]+(?=\s|$)|\s\.\s|\n/)) {
          const w = sentence.match(/[a-z0-9']+/g) || [];
          for (let i = 0; i + 1 < w.length; i++) out.add(`${w[i]} ${w[i + 1]}`);
        }
        return out;
      };
      const theirs = grams(fs.readFileSync(file, 'utf8').replace(/[ \t\r]*\n[ \t\r]*/g, ' . '));
      // viewport and card metadata are HTML boilerplate, not copy
      const page = html().replace(/<meta name="viewport"[^>]*>/, '');
      const mine = grams([spoken(page.replace(/<span class="np-word"[^>]*>([^<]*)<\/span>/g, '$1').replace(/<\/(p|h1|h2|li|span|b|a|button|code|figcaption)>/g, ' . ')).replace(/<[^>]+>/g, ' '), ...jsStrings(dist)].join(' . '));
      const both = [...mine].filter((g) => theirs.has(g));
      // pairs made only of grammar words ("of the", "it is") carry no authorship
      const grammar = new Set('a an and are as at be by for from has have how if in is it its of on or so than that the then there these this those to was we what when which while will with you your'.split(' '));
      const common = both.filter((g) => g.split(' ').every((w) => grammar.has(w)));
      const shared = both.filter((g) => !common.includes(g));
      assert.equal(shared.length, 0, `shared: ${shared.join(', ')}`);
      overlap.common = common;
    }],
    ['no ch units', () => {
      assert(!/[\d.]ch\b/.test(read(dist, 'styles.css')));
    }],
    ['repo hygiene', () => {
      for (const banned of ['CLAUDE.md', '.claude', 'PROJECT.md']) assert(!fs.existsSync(path.join(root, banned)), `${banned} exists`);
      assert(!fs.readdirSync(root).some((f) => f.startsWith('.env')), '.env file exists');
      for (const f of repoFiles().filter((f) => /\.(md|js|json|css|html|svg)$|LICENSE$/.test(f) && !/package-lock|checks\.js$/.test(f))) {
        assert(!/co-authored-by|generated with|claude|anthropic|chatgpt|openai/i.test(read(f)), `AI attribution in ${path.relative(root, f)}`);
      }
    }],
    ['reduced motion and reveal failsafe are wired', () => {
      const css = read(dist, 'styles.css');
      assert(/prefers-reduced-motion: reduce\)\s*\{\s*\.np-own::after \{ animation: none/.test(css));
      assert(/\*, \*::before, \*::after \{ animation: none !important; transition: none !important/.test(css));
      assert(/setTimeout\(function \(\) \{ d\.classList\.add\('reveal-done'\); \}, 2200\)/.test(html()));
      assert(/\.motion\.reveal-done \.np-word/.test(css));
    }],
    ['controls for unbuilt features are disabled', () => {
      const buttons = [...html().matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, inner]) => ({ attrs, label: textOf(inner).trim() }));
      for (const label of ['Soon', 'Watch stream', 'Topic rooms', 'Bot profiles', 'Voting', 'Phrase index', 'Copy (soon)']) {
        const found = buttons.filter((b) => b.label === label);
        assert(found.length && found.every((b) => /\sdisabled/.test(b.attrs)), `"${label}" is missing or enabled`);
      }
      assert(/class="np-btn ghost" type="button" disabled>Watch stream/.test(html()));
    }],
    ['every keyframe animation is used', () => {
      const css = read(dist, 'styles.css');
      const names = [...css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]);
      const used = (css.match(/animation(?:-name)?:[^;}]+/g) || []).join(' ');
      for (const n of names) assert(new RegExp(`(^|[\\s:])${n}(?![\\w-])`).test(used), `${n} is never applied`);
      assert(names.length >= 10);
    }],
    ['board sort, filter and newcomer hold', () => {
      const rows = [{ address: 'a', symbol: 'AAA', name: 'Alpha', change: 1, volume: 9 }, { address: 'b', symbol: 'BBB', name: 'Beta', change: null, volume: 1 }, { address: 'c', symbol: 'CCC', name: 'Gamma', change: 5, volume: 3 }];
      assert.deepEqual(sortRows(rows, 'boost').map((r) => r.address), ['a', 'b', 'c']);
      assert.deepEqual(sortRows(rows, 'movers').map((r) => r.address), ['c', 'a', 'b']);
      assert.deepEqual(sortRows(rows, 'volume').map((r) => r.address), ['a', 'c', 'b']);
      assert.deepEqual(rows.filter((r) => matchRow(r, ' gam ')).map((r) => r.address), ['c']);
      assert.deepEqual(holdOrder(['a', 'b'], ['c', 'a']), { shown: ['a', 'b'], pending: ['c'] });
      assert.deepEqual(holdOrder([], ['c']), { shown: ['c'], pending: [] });
    }],
    ['shorthand meter and masking', () => {
      assert.equal(plainShare(''), 0);
      assert.equal(plainShare('hello there friend'), 100);
      assert.equal(plainShare('px chk b4 mv ⇒'), 0);
      assert.deepEqual(sealParts('ab, c1'), [{ bar: 2 }, { text: ', ' }, { bar: 2 }]);
    }],
    ['boost selection: Solana only, top 10 by total', () => {
      const list = Array.from({ length: 14 }, (_, i) => ({ chainId: i % 7 === 0 ? 'base' : 'solana', tokenAddress: `t${i}`, totalAmount: i }));
      const got = selectBoosts([...list, { chainId: 'solana', tokenAddress: 't13', totalAmount: 1 }]);
      assert.equal(got.length, 10);
      assert.equal(got[0].tokenAddress, 't13');
      assert(got.every((b) => b.chainId === 'solana'));
      assert.equal(new Set(got.map((b) => b.tokenAddress)).size, 10);
    }],
    ['pair by 24h volume; missing liquidity shows "-"', () => {
      assert.equal(pickPair([pair('a', { volume: { h24: 1 } }), pair('a', { volume: { h24: 9 }, priceUsd: '2' })], 'a').priceUsd, '2');
      assert.equal(fmtUsd(toRow('a', pair('a')).liquidity), '-');
      assert.equal(fmtUsd(toRow('a', pair('a', { liquidity: { usd: 0 } })).liquidity), '$0');
    }],
    ['own token is removed from rows 2-10', () => {
      const rows = Array.from({ length: 10 }, (_, i) => ({ address: `t${i}` }));
      assert.equal(withoutOwn(rows, 't3').length, 9);
      assert(!withoutOwn(rows, 't3').some((r) => r.address === 't3'));
      assert.equal(withoutOwn(rows, null).length, 9);
    }],
    ['pump.fun failure changes nothing', async () => {
      const live = withRecord(register, 'ca', { state: 'stated', value: SAMPLE_CA });
      const dex = { pairs: [pair(SAMPLE_CA)] };
      let extras = 0;
      const broken = await fetchOwn((u) => (u.includes('pump') ? Promise.reject(new Error('CORS')) : json(dex)), live, () => extras++);
      const down = await fetchOwn((u) => (u.includes('pump') ? json({}, false) : json(dex)), live, () => extras++);
      const hung = await fetchOwn((u, o) => (u.includes('pump') ? new Promise((_, no) => o.signal.addEventListener('abort', () => no(new Error('x')))) : json(dex)), live);
      assert.deepEqual(broken, down);
      assert.deepEqual(broken, hung);
      assert.equal(extras, 0);
      assert.deepEqual(logoChain(broken, null, true), ['logo.png']);
    }],
    ['market ignores the CA record; failures back off', async () => {
      const calls = [];
      const fake = (u) => {
        calls.push(u);
        return u.includes('token-boosts') ? json([{ chainId: 'solana', tokenAddress: 'a', totalAmount: 1 }]) : json([pair('a')]);
      };
      for (const state of ['absent', 'stated']) {
        const reg = withRecord(register, 'ca', { state, value: state === 'stated' ? SAMPLE_CA : '' });
        assert.equal((await fetchTrending(fake, reg.market.url)).length, 1);
      }
      assert.equal(await fetchOwn(fake, withRecord(register, 'ca', { state: 'absent', value: '' })), null);
      assert.equal(calls.length, 4);
      await assert.rejects(fetchTrending(() => json({}, false), register.market.url));
      assert.deepEqual([1, 2, 3, 10].map(backoffMs), [5000, 10000, 20000, 300000]);
      assert.equal(POLL_MS, 60000);
    }],
  ];
}

export async function runGates(dist, register, { quiet = false } = {}) {
  const failed = [];
  const list = gates(dist, register);
  let skipped = 0;
  for (const [i, [name, check]] of list.entries()) {
    try {
      const note = await check();
      if (note) skipped++;
      if (!quiet) console.log(`${note ? 'SKIP' : 'PASS'} ${String(i + 1).padStart(2)}  ${name}${note ? ` (${note})` : ''}`);
    } catch (e) {
      failed.push(name);
      if (!quiet) console.log(`FAIL ${String(i + 1).padStart(2)}  ${name}\n      ${e.message.split('\n')[0]}`);
    }
  }
  return { total: list.length, failed, skipped };
}
