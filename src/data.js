// Market data: fetching, selection and formatting. No DOM here, so it can be tested in Node.
import { statedAddress, statedUrl } from './facts.js';

export const POLL_MS = 60_000;
export const backoffMs = (failures) => Math.min(5_000 * 2 ** (failures - 1), 300_000);

export async function getJson(fetcher, url, timeout = 9_000) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeout);
  try {
    const res = await fetcher(url, { signal: stop.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const https = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : null);

// Top 10 Solana boosts by totalAmount, one entry per token.
export function selectBoosts(list) {
  const best = new Map();
  for (const b of Array.isArray(list) ? list : []) {
    if (b?.chainId !== 'solana' || !b.tokenAddress) continue;
    const had = best.get(b.tokenAddress);
    if (!had || (b.totalAmount || 0) > (had.totalAmount || 0)) best.set(b.tokenAddress, b);
  }
  return [...best.values()].sort((a, b) => (b.totalAmount || 0) - (a.totalAmount || 0)).slice(0, 10);
}

// Highest 24h volume wins. Pairs where the token is the base are preferred, because priceUsd refers to the base.
export function pickPair(pairs, address) {
  const solana = (Array.isArray(pairs) ? pairs : []).filter((p) => !p.chainId || p.chainId === 'solana');
  const asBase = solana.filter((p) => p.baseToken?.address === address);
  const pool = asBase.length ? asBase : solana;
  return [...pool].sort((a, b) => (b.volume?.h24 || 0) - (a.volume?.h24 || 0))[0] || null;
}

export function toRow(address, pair) {
  const token = pair?.baseToken?.address === address ? pair.baseToken : pair?.quoteToken?.address === address ? pair.quoteToken : pair?.baseToken;
  return {
    address,
    symbol: token?.symbol || null,
    name: token?.name || null,
    price: num(pair?.priceUsd),
    change: num(pair?.priceChange?.h24),
    volume: num(pair?.volume?.h24),
    liquidity: num(pair?.liquidity?.usd), // often missing on pump.fun pairs: stays null, shown as "-"
    image: https(pair?.info?.imageUrl),
    url: https(pair?.url),
  };
}

// keep: addresses still on screen. Any that left the top list are fetched too and flagged `left`.
export async function fetchTrending(fetcher, source, previous = [], keep = []) {
  const picks = selectBoosts(await getJson(fetcher, `${source}/token-boosts/top/v1`));
  if (!picks.length) throw new Error('no Solana boosts returned');
  const old = new Map(previous.map((r) => [r.address, r]));
  const top = new Set(picks.map((p) => p.tokenAddress));
  const wanted = [...top, ...keep.filter((a) => !top.has(a))];
  let failed = 0;
  const rows = await Promise.all(
    wanted.map(async (tokenAddress) => {
      const left = !top.has(tokenAddress);
      try {
        const pairs = await getJson(fetcher, `${source}/tokens/v1/solana/${encodeURIComponent(tokenAddress)}`);
        const pair = pickPair(pairs, tokenAddress);
        if (!pair) throw new Error('no pair');
        return { ...toRow(tokenAddress, pair), left };
      } catch {
        failed++;
        return { ...(old.get(tokenAddress) || toRow(tokenAddress, null)), left };
      }
    }),
  );
  if (failed === wanted.length) throw new Error('token details unavailable');
  return rows;
}

// Own token: DexScreener is the source of truth. pump.fun runs beside it and can only add a nicer logo or
// fill a missing name; onExtra fires if and when it answers, and its failures are swallowed.
export function fetchOwn(fetcher, register, onExtra = () => {}) {
  const ca = statedAddress(register.ca);
  const source = statedUrl(register.market);
  if (!ca || !source) return Promise.resolve(null);
  const pump = statedUrl(register.pump);
  if (pump) {
    getJson(fetcher, `${pump}/coins/${ca}`, 6_000)
      .then((coin) => onExtra({ image: https(coin?.image_uri), symbol: coin?.symbol || null, name: coin?.name || null }))
      .catch(() => {});
  }
  return getJson(fetcher, `${source}/latest/dex/tokens/${ca}`).then((body) => {
    const pair = pickPair(body?.pairs, ca);
    if (!pair) throw new Error('no pair for contract');
    return toRow(ca, pair);
  });
}

// Rows 2-10: the own token is removed, and the tenth pick fills the gap.
export const withoutOwn = (rows, ownAddress) => rows.filter((r) => r.address !== ownAddress).slice(0, 9);

export function logoChain(row, extra, isOwn) {
  return [isOwn ? extra?.image : null, row?.image, isOwn ? 'logo.png' : null].filter(Boolean);
}

export function fmtPrice(v) {
  if (v === null) return '-';
  if (v >= 1000) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  if (v === 0) return '$0';
  const decimals = Math.min(12, Math.ceil(-Math.log10(v)) + 3);
  return `$${v.toFixed(decimals)}`;
}

export function fmtUsd(v) {
  if (v === null) return '-';
  for (const [size, unit] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (v >= size) return `$${(v / size).toFixed(2)}${unit}`;
  return `$${v.toFixed(0)}`;
}

export function fmtChange(v) {
  if (v === null) return '-';
  const arrow = v > 0 ? '▲ ' : v < 0 ? '▼ ' : '';
  return `${arrow}${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) < 1000 ? 2 : 0 })}%`;
}
