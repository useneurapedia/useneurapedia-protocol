// Token board and ticker. Rows are keyed by address so values can animate between refreshes.
import { fmtPrice, fmtChange, fmtUsd, logoChain } from './data.js';
import { countTo, reduced } from './motion.js';
import { logoNode } from './logo.js';

const FIELDS = [['price', 'Price', fmtPrice], ['change', '24h', fmtChange], ['volume', 'Volume', fmtUsd], ['liquidity', 'Liquidity', fmtUsd]];
const short = (a) => `${a.slice(0, 4)}…${a.slice(-4)}`;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function buildRow(isOwn) {
  const li = el('li', `np-row${isOwn ? ' np-own' : ''}`);
  li.dataset.spot = '';
  li.append(el('span', 'np-rank'));
  const token = el('a', 'np-token');
  const slot = el('span', 'np-logo-slot');
  const id = el('span', 'np-id');
  id.append(el('b'), el('small'));
  token.append(slot, id);
  li.append(token);
  for (const [key, label] of FIELDS) {
    const cell = el('span', 'np-cell');
    cell.dataset.label = label;
    cell.dataset.field = key;
    li.append(cell);
  }
  return li;
}

// write text, wrapping the part that matches the search in <mark>
function marked(node, text, query) {
  const q = query.trim();
  const at = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at < 0) {
    node.textContent = text;
    return;
  }
  node.replaceChildren(text.slice(0, at), el('mark', '', text.slice(at, at + q.length)), text.slice(at + q.length));
}

function fillRow(li, row, rank, { isOwn = false, extra = null, query = '' } = {}) {
  li.querySelector('.np-rank').textContent = rank;
  const symbol = row.symbol || extra?.symbol || short(row.address);
  marked(li.querySelector('.np-id b'), symbol, query);
  marked(li.querySelector('.np-id small'), row.name || extra?.name || short(row.address), query);
  const link = li.querySelector('.np-token');
  if (row.url) Object.assign(link, { href: row.url, target: '_blank', rel: 'noopener noreferrer' });
  else link.removeAttribute('href');
  const sources = logoChain(row, extra, isOwn);
  const key = sources.join('|') + symbol;
  const slot = li.querySelector('.np-logo-slot');
  if (slot.dataset.key !== key) {
    slot.dataset.key = key;
    slot.replaceChildren(logoNode(sources, symbol));
  }
  for (const [field, , format] of FIELDS) {
    const cell = li.querySelector(`[data-field="${field}"]`);
    countTo(cell, row[field], format);
    if (field === 'change') cell.dataset.dir = row.change === null ? '' : row.change < 0 ? 'down' : 'up';
  }
}

function fadeIn(li, i) {
  if (reduced()) return;
  li.style.setProperty('--delay', `${i * 60}ms`);
  li.classList.add('fade');
  setTimeout(() => li.classList.remove('fade'), 1400);
}

export function createBoard(root) {
  const list = root.querySelector('.np-rows');
  const error = root.querySelector('.np-error');
  const empty = root.querySelector('.np-empty');
  const nodes = new Map();
  let ownNode = null;

  return {
    own(row, extra) {
      if (!ownNode) {
        ownNode = buildRow(true);
        ownNode.dataset.key = 'own';
        list.querySelector('[data-key="own"]').replaceWith(ownNode);
        fadeIn(ownNode, 0);
      }
      fillRow(ownNode, row, 1, { isOwn: true, extra });
    },

    trending(rows, { query = '', fresh = [] } = {}) {
      list.querySelectorAll('.is-skeleton:not(.np-own)').forEach((n) => n.remove());
      const keep = new Set(rows.map((r) => r.address));
      // filtered-out rows leave the page but keep their node, so values carry over when they return
      for (const [address, node] of nodes) if (!keep.has(address)) node.remove();
      empty.hidden = rows.length > 0 || !query.trim();
      empty.textContent = empty.hidden ? '' : `Nothing listed matches “${query.trim()}”.`;
      rows.forEach((row, i) => {
        let node = nodes.get(row.address);
        if (!node) {
          node = buildRow(false);
          nodes.set(row.address, node);
          fadeIn(node, i);
        }
        fillRow(node, row, i + 2, { query });
        // move only when the position changed, so running animations are not restarted
        if (list.children[i + 1] !== node) list.insertBefore(node, list.children[i + 1] || null);
        if (fresh.includes(row.address) && !reduced()) {
          node.classList.remove('fade');
          node.classList.add('np-fresh');
          setTimeout(() => node.classList.remove('np-fresh'), 2600);
        } else if (fresh.includes(row.address)) {
          node.classList.add('np-fresh');
        }
      });
    },

    // First load failed: swap shimmer for dashes so nothing pretends to be loading.
    dashes() {
      list.querySelectorAll('.is-skeleton').forEach((n) => {
        n.classList.remove('is-skeleton');
        n.classList.add('is-failed');
        n.querySelectorAll('.sk').forEach((s) => s.replaceWith(el('span', 'np-cell', '-')));
      });
    },

    error(message) {
      error.hidden = !message;
      error.textContent = message || '';
    },
  };
}

export function renderTicker(track, rows) {
  const group = (hidden) => {
    const g = el('span', 'np-ticker-group');
    if (hidden) g.setAttribute('aria-hidden', 'true');
    for (const row of rows) {
      const item = el('span', 'np-tick');
      const change = el('i', '', fmtChange(row.change));
      change.dataset.dir = row.change === null ? '' : row.change < 0 ? 'down' : 'up';
      item.append(el('b', '', row.symbol || short(row.address)), el('span', '', fmtPrice(row.price)), change);
      g.append(item);
    }
    return g;
  };
  // Two copies make the loop seamless; later refreshes swap text without restarting the animation.
  track.replaceChildren(group(false), group(true));
  track.classList.add('is-running');
}
