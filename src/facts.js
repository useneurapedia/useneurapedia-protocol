// Gates over register records. Anything not provably stated is treated as inert.
export const STATES = ['stated', 'absent', 'unconfirmed'];
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function statedAddress(record) {
  return record?.state === 'stated' && BASE58.test(record.value || '') ? record.value : null;
}

export function statedUrl(record) {
  return record?.state === 'stated' && /^https:\/\/[^\s"'<>]+$/.test(record.url || '') ? record.url : null;
}

// Handles are never stored; they are read back out of the URL.
export function handleOf(url) {
  return new URL(url).pathname.split('/').filter(Boolean)[0] || '';
}
