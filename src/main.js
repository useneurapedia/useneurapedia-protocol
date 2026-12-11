// Boot: motion, page controls, board controls and the market polling loop.
import { register } from './register.js';
import { statedAddress, statedUrl } from './facts.js';
import { POLL_MS, backoffMs, fetchTrending, fetchOwn, withoutOwn } from './data.js';
import { SORTS, sortRows, matchRow, holdOrder } from './logic.js';
import { createBoard, renderTicker } from './board.js';
import { createScene } from './scene.js';
import { createTape } from './tape.js';
import { reveal, scrollAndParallax, spotlight } from './motion.js';
import { theme, copyButton, dialog, sectionMarker, meter, toast } from './controls.js';

reveal();
scrollAndParallax();
spotlight();
theme();
dialog();
sectionMarker();
meter();

// ---------- contract address: inert unless stated ----------
const ca = statedAddress(register.ca);
if (ca) copyButton(document.querySelector('[data-slot="ca"]'), ca);

// ---------- market: depends on the market record only ----------
const source = statedUrl(register.market);
const board = createBoard(document.querySelector('.np-table'));
const scene = createScene(document.getElementById('scene'));
const tape = createTape(document.querySelector('.np-tape'));
const track = document.querySelector('.np-ticker-track');

let fetched = []; // everything from the last good refresh
let latest = []; // addresses in the current top list
let shown = []; // addresses on the board
let pending = []; // newcomers waiting behind the pill
const announced = new Set();
let ownRow = null;
let ownExtra = null;
let timer = null;
let busy = false;
let failures = 0;

// ---------- board controls: sort tabs, search box, newcomer pill ----------
const params = new URLSearchParams(location.search);
let mode = SORTS.includes(params.get('sort')) ? params.get('sort') : 'boost';
let query = (params.get('q') || '').slice(0, 80);
const tabs = [...document.querySelectorAll('[data-sort]')];
const search = document.getElementById('search');
const pill = document.querySelector('.np-newpill');
search.value = query;

function remember() {
  const url = new URL(location.href);
  if (mode === 'boost') url.searchParams.delete('sort');
  else url.searchParams.set('sort', mode);
  if (query.trim()) url.searchParams.set('q', query.trim());
  else url.searchParams.delete('q');
  history.replaceState(null, '', url);
}

function draw(freshAddresses = []) {
  for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.sort === mode));
  pill.hidden = !pending.length;
  pill.textContent = `↑ ${pending.length} fresh ${pending.length === 1 ? 'entry' : 'entries'}`;
  document.title = pending.length ? `(${pending.length}) Neurapedia` : 'Neurapedia';
  if (!fetched.length) return;
  const byAddress = new Map(fetched.map((r) => [r.address, r]));
  const onBoard = withoutOwn(shown.map((a) => byAddress.get(a)).filter(Boolean), ca);
  const rows = sortRows(onBoard, mode).filter((r) => matchRow(r, query));
  board.trending(rows, { query, fresh: freshAddresses });
}

for (const tab of tabs) tab.addEventListener('click', () => { mode = tab.dataset.sort; remember(); draw(); });

let typing = null;
search.addEventListener('input', () => {
  clearTimeout(typing);
  typing = setTimeout(() => { query = search.value; remember(); draw(); }, 220);
});
search.closest('form').addEventListener('submit', (e) => {
  e.preventDefault();
  clearTimeout(typing);
  query = search.value;
  remember();
  draw();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && e.target === search) { search.blur(); return; }
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea, dialog')) return;
  e.preventDefault();
  search.focus();
  search.select();
});

pill.addEventListener('click', () => {
  const arrivals = pending;
  shown = [...latest];
  pending = [];
  query = search.value = '';
  remember();
  draw(arrivals);
  document.querySelector('.np-row.np-fresh')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
});

// ---------- data ----------
function live(on, label) {
  for (const badge of document.querySelectorAll('[data-live]')) {
    badge.classList.toggle('is-off', !on);
    badge.lastElementChild.textContent = label;
  }
}

async function refreshOwn() {
  if (!ca) return true;
  try {
    ownRow = await fetchOwn(fetch.bind(window), register, (extra) => {
      ownExtra = extra;
      if (ownRow) board.own(ownRow, ownExtra);
    });
    board.own(ownRow, ownExtra);
    return true;
  } catch {
    // keep the last good row; before any success show the address with dashes
    if (!ownRow) board.own({ address: ca, symbol: null, name: null, price: null, change: null, volume: null, liquidity: null, image: null, url: null }, ownExtra);
    return false;
  }
}

async function refreshTrending() {
  try {
    // rows still on the board are refreshed too, even if they have left the top list
    fetched = await fetchTrending(fetch.bind(window), source, fetched, shown);
    const top = fetched.filter((r) => !r.left);
    latest = top.map((r) => r.address);
    ({ shown, pending } = holdOrder(shown, latest));
    for (const address of pending) {
      if (announced.has(address) || address === ca) continue;
      announced.add(address);
      const row = top.find((r) => r.address === address);
      toast(`${row.symbol || 'Newcomer'} entered the boost rankings`);
    }
    draw();
    const others = withoutOwn(top, ca);
    renderTicker(track, top);
    scene.update(others);
    tape.update(others);
    return true;
  } catch {
    if (!fetched.length) {
      board.dashes();
      track.textContent = 'Ticker unavailable: -';
      document.querySelector('.np-scene-empty').textContent = 'Market source unreachable.';
      document.querySelector('.np-tape-who').textContent = '-';
    }
    return false;
  }
}

async function cycle() {
  if (busy) return;
  busy = true;
  clearTimeout(timer);
  const [trendOk, ownOk] = await Promise.all([refreshTrending(), refreshOwn()]);
  busy = false;
  const ok = trendOk && ownOk;
  failures = ok ? 0 : failures + 1;
  live(ok, ok ? 'Live' : 'Retrying');
  board.error(ok ? '' : fetched.length ? 'DexScreener did not answer. Older figures stay visible while we retry.' : '- DexScreener did not answer. Retrying shortly.');
  if (!document.hidden) timer = setTimeout(cycle, ok ? POLL_MS : backoffMs(failures));
}

draw();
if (source) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(timer);
    else cycle();
  });
  cycle();
} else {
  board.dashes();
  board.error('No market source is configured.');
  live(false, 'Offline');
}
