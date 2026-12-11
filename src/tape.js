// The tape above the board: a dot-matrix portrait of whichever token is being read out,
// beside its figures typing in line by line. The portrait is derived from the token address.
import { fmtPrice, fmtChange, fmtUsd } from './data.js';
import { reduced } from './motion.js';

const CELL = 5; // dots per grid cell
const N = 5 * CELL; // 25 x 25 dots

function hash(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

// 5 x 5 grid, mirrored left to right
function grid(seed) {
  const h = hash(seed);
  return Array.from({ length: 25 }, (_, i) => {
    const x = i % 5;
    return ((h >>> (Math.floor(i / 5) * 3 + Math.min(x, 4 - x))) & 1) === 1;
  });
}

export function createTape(root) {
  const link = root.querySelector('.np-tape-face');
  const canvas = root.querySelector('canvas');
  const who = root.querySelector('.np-tape-who');
  const stream = root.querySelector('.np-tape-stream');
  const ctx = canvas.getContext('2d');
  const dots = Array.from({ length: N * N }, (_, i) => ({ on: false, next: false, at: 0, fire: 0, grain: ((i * 2654435761) >>> 0) / 4294967296 }));
  let rows = [], cursor = 0, timer = null, frame = 0, seed = '', colours = null, visible = true;

  const readColours = () => {
    const css = getComputedStyle(canvas);
    colours = { on: css.color, hot: css.borderTopColor, off: css.borderBottomColor };
  };

  // Frames run only while something is changing.
  function wake() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = 0;
    let busy = false;
    for (const d of dots) {
      if (d.on !== d.next) {
        if (now >= d.at) d.on = d.next;
        busy = true;
      }
      if (d.fire > 0.01) { d.fire *= 0.9; busy = true; } else d.fire = 0;
    }
    paint();
    if (busy) wake();
  }

  function paint() {
    const W = canvas.width, H = canvas.height;
    if (!W || !colours) return;
    ctx.clearRect(0, 0, W, H);
    const label = 26 * (W / (canvas.clientWidth || W));
    const side = Math.min(W * 0.86, (H - label) * 0.9);
    const pitch = side / N;
    const ox = (W - side) / 2, oy = (H - label - side) / 2 + 3;
    const size = Math.max(1, pitch * 0.8);
    dots.forEach((d, i) => {
      const x = ox + (i % N) * pitch, y = oy + Math.floor(i / N) * pitch;
      ctx.fillStyle = d.on ? colours.on : colours.off;
      ctx.globalAlpha = d.on ? 0.72 + d.grain * 0.22 : 0.2 + d.fire * 0.6;
      ctx.fillRect(x, y, size, size);
      if (d.on && d.fire) {
        ctx.fillStyle = colours.hot;
        ctx.globalAlpha = d.fire;
        ctx.fillRect(x, y, size, size);
      }
    });
    ctx.globalAlpha = 1;
  }

  function portrait(next) {
    if (next === seed) return;
    seed = next;
    const g = grid(next);
    const now = performance.now();
    dots.forEach((d, i) => {
      d.next = g[Math.floor(Math.floor(i / N) / CELL) * 5 + Math.floor((i % N) / CELL)];
      if (reduced()) d.on = d.next;
      else d.at = now + Math.random() * 320; // the old portrait dissolves into the new one
    });
    wake();
  }

  function fire(count) {
    for (let k = 0; k < count; k++) {
      const d = dots[(Math.random() * dots.length) | 0];
      if (d.on) d.fire = 1;
      else if (Math.random() < 0.06) d.fire = Math.max(d.fire, 0.3);
    }
    wake();
  }

  const symbolOf = (r) => r.symbol || `${r.address.slice(0, 4)}…`;
  const textOf = (r) => `${fmtPrice(r.price)}  24h ${fmtChange(r.change)}  vol ${fmtUsd(r.volume)}  liq ${fmtUsd(r.liquidity)}`;

  function line(row) {
    const p = document.createElement('p');
    p.className = 'np-tape-line';
    const from = document.createElement('span');
    from.textContent = symbolOf(row);
    p.append(from, document.createElement('b'));
    stream.append(p);
    while (stream.children.length > 12) stream.firstElementChild.remove();
    [...stream.children].forEach((l, i, all) => { l.style.opacity = String(Math.max(0.22, 1 - (all.length - 1 - i) * 0.17)); });
    return p;
  }

  function speak() {
    clearTimeout(timer);
    if (!rows.length) return;
    const row = rows[cursor++ % rows.length];
    portrait(row.address);
    who.textContent = symbolOf(row);
    if (row.url) {
      Object.assign(link, { href: row.url, target: '_blank', rel: 'noopener noreferrer' });
      link.setAttribute('aria-label', `Open ${symbolOf(row)} on DexScreener`);
    } else link.removeAttribute('href');
    stream.querySelector('.now')?.classList.remove('now');
    const p = line(row);
    const out = p.lastElementChild;
    const chars = Array.from(textOf(row));
    if (reduced()) {
      out.textContent = chars.join('');
      timer = setTimeout(speak, 3600);
      return;
    }
    p.classList.add('now');
    let i = 0;
    const per = Math.max(1, Math.ceil(chars.length / 60));
    const type = () => {
      if (document.hidden || !visible) { timer = setTimeout(type, 400); return; }
      i = Math.min(chars.length, i + per);
      out.textContent = chars.slice(0, i).join('');
      fire(6);
      timer = setTimeout(i < chars.length ? type : speak, i < chars.length ? 32 : 1700);
    };
    type();
  }

  new ResizeObserver(() => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    readColours();
    paint();
  }).observe(canvas);
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(root);
  addEventListener('np-theme', () => { readColours(); paint(); });

  return {
    update(fresh) {
      const first = !rows.length;
      rows = fresh;
      if (first) speak();
    },
  };
}
