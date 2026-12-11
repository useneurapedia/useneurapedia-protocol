// Token logo with ordered fallbacks, ending in a letter tile.
export function logoNode(sources, label) {
  const tile = () => {
    const t = document.createElement('span');
    t.className = 'np-logo np-letter';
    t.textContent = (Array.from(label || '?')[0] || '?').toUpperCase();
    t.setAttribute('aria-hidden', 'true');
    return t;
  };
  if (!sources.length) return tile();
  const img = document.createElement('img');
  img.className = 'np-logo';
  img.alt = '';
  img.width = img.height = 36;
  img.referrerPolicy = 'no-referrer';
  let i = 0;
  img.onerror = () => {
    i++;
    if (i < sources.length) img.src = sources[i];
    else img.replaceWith(tile());
  };
  img.src = sources[0];
  return img;
}
