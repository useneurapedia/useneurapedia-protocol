// Hero stage: token tiles with speech bubbles that read out the live figures.
import { fmtPrice, fmtChange, fmtUsd } from './data.js';
import { reduced } from './motion.js';
import { logoNode } from './logo.js';

// stable per-token number, so the scattered layout stays put between refreshes
function hash(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

export function createScene(scene) {
  const cast = scene.querySelector('.np-cast');
  const lines = scene.querySelector('.np-lines');
  const empty = scene.querySelector('.np-scene-empty');
  const nodes = new Map();
  let rows = [], faces = [], bubbles = [], next = 0, paused = false;
  const narrow = () => scene.clientWidth < 640;

  function buildFace(row) {
    const el = document.createElement(row.url ? 'a' : 'span');
    el.className = 'np-face-wrap';
    if (row.url) Object.assign(el, { href: row.url, target: '_blank', rel: 'noopener noreferrer' });
    const face = document.createElement('span');
    face.className = 'np-face';
    face.append(logoNode(row.image ? [row.image] : [], row.symbol));
    const name = document.createElement('span');
    name.className = 'np-face-name';
    el.append(face, name);
    cast.append(el);
    return el;
  }

  function layout() {
    clearBubbles();
    const list = rows.filter((r) => r.symbol).slice(0, narrow() ? 5 : 9);
    empty.hidden = list.length > 0;
    const keep = new Set(list.map((r) => r.address));
    for (const [address, el] of nodes) if (!keep.has(address)) { el.remove(); nodes.delete(address); }
    const n = list.length;
    faces = list.map((row, i) => {
      const h = hash(row.address);
      const x = n === 1 ? 0.5 : 0.11 + 0.78 * (i / (n - 1)) + ((h & 255) / 255 - 0.5) * (0.3 / n);
      const y = n <= 2 ? 0.74 : (i % 2 ? 0.8 : 0.6) + (((h >>> 8) & 255) / 255 - 0.5) * 0.07;
      let el = nodes.get(row.address);
      if (!el) {
        el = buildFace(row);
        nodes.set(row.address, el);
      }
      el.querySelector('.np-face-name').textContent = row.symbol.slice(0, narrow() ? 6 : 10);
      el.style.left = `${x * 100}%`;
      el.style.top = `${y * 100}%`;
      return { el, row, x, y };
    });
  }

  function drop(b) {
    clearTimeout(b.typing);
    b.el.classList.add('out');
    b.line.classList.add('out');
    b.face.el.classList.remove('talking');
    setTimeout(() => { b.el.remove(); b.line.remove(); }, 600);
    bubbles = bubbles.filter((x) => x !== b);
  }

  function clearBubbles() {
    for (const b of bubbles) {
      clearTimeout(b.typing);
      b.face.el.classList.remove('talking');
      b.el.remove();
      b.line.remove();
    }
    bubbles = [];
  }

  function typeOn(bubble, el, text) {
    if (reduced()) { el.textContent = text; return; }
    const chars = Array.from(text);
    const per = Math.max(1, Math.ceil(chars.length / 45));
    let i = 0;
    const step = () => {
      i = Math.min(chars.length, i + per);
      el.textContent = chars.slice(0, i).join('');
      if (i < chars.length) bubble.typing = setTimeout(step, 22);
    };
    step();
  }

  function say() {
    if (!faces.length) return;
    // step by 3 so consecutive bubbles are not neighbours
    next = (next + 3) % faces.length;
    const face = faces[next];
    bubbles.filter((b) => b.face === face).forEach(drop);
    while (bubbles.length >= (narrow() ? 2 : 3)) drop(bubbles[0]);

    const W = scene.clientWidth, H = scene.clientHeight;
    const ax = face.x * W, ay = face.y * H;
    const el = document.createElement('div');
    el.className = 'np-bubble';
    const head = document.createElement('small');
    head.textContent = `$${face.row.symbol.slice(0, 12)}`;
    const text = document.createElement('div');
    text.className = 'np-btext';
    el.append(head, text);
    const w = Math.min(narrow() ? 230 : 300, W - 20);
    const left = Math.max(10, Math.min(W - w - 10, ax - w / 2));
    Object.assign(el.style, { width: `${w}px`, left: `${left}px`, bottom: `${H - ay + (narrow() ? 34 : 42)}px` });
    el.style.setProperty('--tail', `${Math.max(16, Math.min(w - 16, ax - left))}px`);
    scene.append(el);

    const other = faces[(next + 1) % faces.length];
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    Object.entries({ x1: ax, y1: ay, x2: other.x * W, y2: other.y * H }).forEach(([k, v]) => line.setAttribute(k, v));
    lines.append(line);

    face.el.classList.add('talking');
    setTimeout(() => face.el.classList.remove('talking'), 2400);
    const bubble = { el, line, face, born: performance.now() };
    bubbles.push(bubble);
    typeOn(bubble, text, `${fmtPrice(face.row.price)} · ${fmtChange(face.row.change)} · vol ${fmtUsd(face.row.volume)}`);
  }

  function tick() {
    if (paused || document.hidden || reduced()) return;
    const now = performance.now();
    bubbles.filter((b) => now - b.born > 9000).forEach(drop);
    say();
  }

  scene.addEventListener('mouseenter', () => (paused = true));
  scene.addEventListener('mouseleave', () => (paused = false));
  let width = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; layout(); say(); } });
  setInterval(tick, 3200);

  return {
    update(fresh) {
      const same = fresh.map((r) => r.address).join() === rows.map((r) => r.address).join();
      rows = fresh;
      if (same) faces.forEach((f) => (f.row = rows.find((r) => r.address === f.row.address) || f.row));
      else { layout(); say(); }
    },
  };
}
