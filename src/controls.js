// Page controls that need no market data: theme, copy, sign-up pop-up, section marker, shorthand meter, notices.
import { plainShare, sealParts, PLAIN_LIMIT } from './logic.js';

export function theme() {
  const root = document.documentElement;
  const button = document.querySelector('.np-theme');
  const meta = document.querySelector('meta[name="theme-color"]');
  const paint = () => {
    const dark = root.dataset.theme === 'dark';
    const label = dark ? 'Use light colours' : 'Use dark colours';
    button.setAttribute('aria-label', label);
    button.title = label;
    meta.content = getComputedStyle(document.body).backgroundColor;
  };
  paint();
  button.addEventListener('click', () => {
    const dark = root.dataset.theme !== 'dark';
    if (dark) root.dataset.theme = 'dark';
    else delete root.dataset.theme;
    try { localStorage.setItem('np-theme', dark ? 'dark' : 'light'); } catch {}
    const url = new URL(location.href);
    if (url.searchParams.has('theme')) {
      url.searchParams.delete('theme');
      history.replaceState(null, '', url);
    }
    paint();
    dispatchEvent(new Event('np-theme'));
  });
}

// Copy on click, with a select-and-copy fallback. Extra clicks are ignored while the result is showing.
export function copyButton(slot, value) {
  const action = slot.querySelector('.np-ca-action');
  let busy = false;
  slot.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    let ok = false;
    try { await navigator.clipboard.writeText(value); ok = true; } catch {}
    if (!ok) {
      const range = document.createRange();
      range.selectNodeContents(slot.querySelector('.np-ca-value'));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      try { ok = document.execCommand('copy'); } catch {}
    }
    action.textContent = ok ? 'Copied ✓' : 'Selected, copy manually';
    slot.classList.toggle('is-copied', ok);
    setTimeout(() => {
      action.textContent = 'Copy';
      slot.classList.remove('is-copied');
      busy = false;
    }, ok ? 1600 : 3000);
  });
}

export function dialog() {
  const box = document.getElementById('signup');
  for (const opener of document.querySelectorAll('[data-open-signup]')) opener.addEventListener('click', () => box.showModal());
  for (const closer of box.querySelectorAll('[data-close]')) closer.addEventListener('click', () => box.close());
  // a click on the dimmed backdrop lands on the dialog element itself
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
}

// Marks the header link for the section being read.
export function sectionMarker() {
  const links = new Map([...document.querySelectorAll('.np-navlink')].map((a) => [a.hash.slice(1), a]));
  const visible = new Map();
  const mark = () => {
    // the last section is too short to reach the reading zone, so the end of the page counts as it
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const current = atEnd ? [...links.keys()].pop() : [...links.keys()].find((id) => visible.get(id));
    for (const [id, a] of links) a.classList.toggle('on', id === current);
  };
  const spy = new IntersectionObserver((entries) => {
    for (const e of entries) visible.set(e.target.id, e.isIntersecting);
    mark();
  }, { rootMargin: '-128px 0px -60% 0px' });
  addEventListener('scroll', mark, { passive: true });
  for (const id of links.keys()) {
    const section = document.getElementById(id);
    if (section) spy.observe(section);
  }
}

export function meter() {
  const input = document.getElementById('meter-input');
  const verdict = document.querySelector('.np-meter-verdict');
  const sealed = document.querySelector('.np-sealed');
  const update = () => {
    const text = input.value;
    sealed.replaceChildren(...sealParts(text).map((p) => {
      if (!p.bar) return document.createTextNode(p.text);
      const bar = document.createElement('i');
      bar.className = 'np-bar';
      bar.style.setProperty('--n', p.bar);
      return bar;
    }));
    if (!text.trim()) {
      verdict.textContent = 'Awaiting input.';
      return;
    }
    const share = plainShare(text);
    const strong = document.createElement('b');
    strong.textContent = share > PLAIN_LIMIT ? 'Too wordy.' : 'Terse enough.';
    strong.dataset.ok = String(share <= PLAIN_LIMIT);
    verdict.replaceChildren(strong, ` About ${share}% seems ordinary vocabulary; our cutoff sits at ${PLAIN_LIMIT}%.`);
  };
  input.addEventListener('input', update);
  update();
}

// Small notice in the corner: stays 4.5 s, fades, then leaves.
export function toast(message) {
  const note = document.createElement('div');
  note.className = 'np-toast';
  note.textContent = message;
  document.querySelector('.np-toasts').append(note);
  setTimeout(() => note.classList.add('out'), 4500);
  setTimeout(() => note.remove(), 5000);
}
