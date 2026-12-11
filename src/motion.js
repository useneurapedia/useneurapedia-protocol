// Motion helpers. Everything here is skipped when the visitor prefers reduced motion.
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Damped spring (mass 1) integrated at 1 ms steps, sampled into a CSS linear() easing.
export function spring(stiffness = 170, damping = 20) {
  let x = 0, v = 0, t = 0;
  const samples = [0];
  while (t < 2000) {
    v += (-stiffness * (x - 1) - damping * v) * 0.001;
    x += v * 0.001;
    t++;
    if (t % 20 === 0) samples.push(Number(x.toFixed(4)));
    if (t > 200 && Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.01) break;
  }
  samples.push(1);
  return { easing: `linear(${samples.join(',')})`, duration: t };
}

export function reveal() {
  const root = document.documentElement;
  const { easing, duration } = spring();
  if (CSS.supports('transition-timing-function', 'linear(0, 1)')) root.style.setProperty('--spring', easing);
  root.style.setProperty('--spring-ms', `${duration}ms`);
  const items = document.querySelectorAll('[data-reveal], .np-title');
  if (reduced() || !('IntersectionObserver' in window)) {
    root.classList.add('reveal-done');
    return;
  }
  const watch = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e, i) => {
      e.target.style.setProperty('--delay', `${i * 80}ms`);
      e.target.classList.add('in');
      watch.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  items.forEach((el) => watch.observe(el));
}

// Scroll progress bar plus pointer and scroll parallax. Work happens only on input, one frame at a time.
export function scrollAndParallax() {
  const bar = document.querySelector('.np-progress i');
  const hero = document.querySelector('.np-hero');
  const layers = [...document.querySelectorAll('[data-depth]')];
  let px = 0, py = 0, queued = false;
  const paint = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
    if (reduced() || hero.getBoundingClientRect().bottom < 0) return;
    for (const el of layers) {
      const d = Number(el.dataset.depth);
      el.style.setProperty('--px', `${(px * d * 40).toFixed(1)}px`);
      el.style.setProperty('--py', `${(py * d * 28 + Math.min(scrollY, 900) * d * 0.12).toFixed(1)}px`);
    }
  };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    px = e.clientX / innerWidth - 0.5;
    py = e.clientY / innerHeight - 0.5;
    ask();
  });
  paint();
}

export function spotlight() {
  if (reduced()) return;
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest?.('[data-spot]');
    if (!el) return;
    const box = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - box.left}px`);
    el.style.setProperty('--my', `${e.clientY - box.top}px`);
  }, { passive: true });
}

// Count from the previous value to the new one, flashing when it actually changed.
// A timer writes the final text even if animation frames never arrive.
export function countTo(el, value, format) {
  const from = el._value;
  el._value = value;
  clearTimeout(el._done);
  cancelAnimationFrame(el._frame);
  if (value === null || reduced() || from === value) {
    el.textContent = format(value);
    return;
  }
  const first = from === undefined || from === null;
  const start = first ? 0 : from;
  if (!first) {
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, Math.max(0, (now - t0) / 700));
    const eased = 1 - (1 - k) ** 3;
    el.textContent = format(k === 1 ? value : start + (value - start) * eased);
    if (k < 1) el._frame = requestAnimationFrame(step);
  };
  el._frame = requestAnimationFrame(step);
  el._done = setTimeout(() => { cancelAnimationFrame(el._frame); el.textContent = format(value); }, 900);
  if (!first) setTimeout(() => el.classList.remove('flash'), 2600);
}
