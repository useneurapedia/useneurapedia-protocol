// Pure rules behind the board controls and the shorthand meter. No DOM, so Node can test them.
export const SORTS = ['boost', 'movers', 'volume'];

// "boost" keeps the order received; the others sort by the figure, unknown values last.
export function sortRows(rows, mode) {
  const field = { movers: 'change', volume: 'volume' }[mode];
  if (!field) return [...rows];
  return [...rows].sort((a, b) => (b[field] ?? -Infinity) - (a[field] ?? -Infinity));
}

export function matchRow(row, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [row.symbol, row.name, row.address].some((v) => v && v.toLowerCase().includes(q));
}

// Rows already on screen stay put; newcomers wait until the visitor asks for them.
// If nothing on screen survived, there is nothing to keep steady, so the new list is adopted.
export function holdOrder(shown, latest) {
  if (!shown.some((a) => latest.includes(a))) return { shown: [...latest], pending: [] };
  return { shown, pending: latest.filter((a) => !shown.includes(a)) };
}

// A word counts as plain when it is all letters, has a vowel and no run of four consonants.
const isPlain = (w) => /^[a-z]{2,}$/i.test(w) && /[aeiouy]/i.test(w) && !/[^aeiouy]{4}/i.test(w);

// Share of the non-space characters that sit inside plain words, 0 to 100.
export function plainShare(text) {
  const total = text.replace(/\s+/g, '').length;
  if (!total) return 0;
  const plain = (text.match(/[a-z0-9]+/gi) || []).filter(isPlain).join('').length;
  return Math.round((plain / total) * 100);
}

export const PLAIN_LIMIT = 50;

// Runs of letters and digits, as lengths, with the punctuation between them kept as text.
export function sealParts(text) {
  return text.split(/([\p{L}\p{N}]+)/u).filter(Boolean).map((part) => (/^[\p{L}\p{N}]/u.test(part) ? { bar: [...part].length } : { text: part }));
}
