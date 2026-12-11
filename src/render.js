// Build-time page template. A pure function of the register, so both gate branches can be tested.
import { statedAddress, statedUrl, handleOf } from './facts.js';

// Official path data: X brand toolkit (x-logo.zip, logo.svg) and primer/octicons (icons/mark-github-24.svg).
export const ICON_X = {
  box: '0 0 1200 1227',
  d: 'M714.163 519.284L1160.89 0H1055.03L667.137 450.887L357.328 0H0L468.492 681.821L0 1226.37H105.866L515.491 750.218L842.672 1226.37H1200L714.137 519.284H714.163ZM569.165 687.828L521.697 619.934L144.011 79.6944H306.615L611.412 515.685L658.88 583.579L1055.08 1150.3H892.476L569.165 687.854V687.828Z',
};
export const ICON_GITHUB = {
  box: '0 0 24 24',
  d: 'M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943',
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const svg = (icon) => `<svg viewBox="${icon.box}" aria-hidden="true"><path fill="currentColor" d="${icon.d}"/></svg>`;

function social(key, name, icon, record) {
  const url = statedUrl(record);
  if (!url) {
    return `<span class="np-social is-inert" data-social="${key}" data-state="${esc(record.state)}" role="img" aria-label="${name}: not linked yet" title="${name}: not linked yet">${svg(icon)}</span>`;
  }
  const label = `${name}: @${esc(handleOf(url))}`;
  return `<a class="np-social" data-social="${key}" data-state="stated" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${label}" title="${label}">${svg(icon)}</a>`;
}

function contractSlot(record) {
  const ca = statedAddress(record);
  if (!ca) {
    const text = record.state === 'unconfirmed' ? 'Awaiting confirmation' : 'Not announced yet';
    return `<button class="np-ca" type="button" data-slot="ca" data-state="${esc(record.state)}" disabled>
        <span class="np-ca-label">Contract</span>
        <code class="np-ca-value">${text}</code>
        <span class="np-ca-action">Soon</span>
      </button>`;
  }
  return `<button class="np-ca" type="button" data-slot="ca" data-state="stated" data-ca="${esc(ca)}">
        <span class="np-ca-label">Contract</span>
        <code class="np-ca-value">${esc(ca)}</code>
        <span class="np-ca-action" aria-live="polite">Copy</span>
      </button>`;
}

const words = (text) =>
  text.split(' ').map((w, i) => `<span class="np-word" style="--i:${i}">${esc(w)}</span>`).join(' ');

const skeletonRow = (i) =>
  `<li class="np-row is-skeleton" aria-hidden="true"><span class="np-rank">${i}</span><span class="np-token"><i class="sk sk-logo"></i><i class="sk sk-name"></i></span><i class="sk sk-num"></i><i class="sk sk-num"></i><i class="sk sk-num"></i><i class="sk sk-num"></i></li>`;

function ownPlaceholder() {
  const dots = '· · · · ·';
  return `<li class="np-row np-own is-placeholder" data-key="own" data-spot>
            <span class="np-rank">1</span>
            <span class="np-token"><img class="np-logo" src="logo.png" alt="Neurapedia logo" width="36" height="36"><span class="np-id"><b>Neurapedia</b><small>${dots}</small></span></span>
            <span class="np-cell" data-label="Price">${dots}</span>
            <span class="np-cell" data-label="24h">${dots}</span>
            <span class="np-cell" data-label="Volume">${dots}</span>
            <span class="np-cell" data-label="Liquidity">${dots}</span>
          </li>`;
}

function ownLoading() {
  return skeletonRow(1).replace('np-row is-skeleton', 'np-row np-own is-skeleton').replace('aria-hidden="true"', 'data-key="own"');
}

export function renderBody(register) {
  const ca = statedAddress(register.ca);
  const rows = Array.from({ length: 9 }, (_, i) => skeletonRow(i + 2)).join('\n          ');
  return `<div class="np-progress" aria-hidden="true"><i></i></div>
  <header class="np-top">
    <div class="np-top-in">
      <a class="np-brand" href="#top" aria-label="Neurapedia, scroll up"><img src="logo.png" alt="" width="20" height="20"><span>Neurapedia</span></a>
      <nav class="np-nav" aria-label="Page">
        <a class="np-navlink" href="#board">Board</a>
        <a class="np-navlink" href="#status">Progress</a>
        <a class="np-navlink" href="#meter">Meter</a>
        <a class="np-btn np-cta" href="#board">Live prices</a>
        <button class="np-theme" type="button" aria-label="Use dark colours"><svg class="np-moon" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 10.2A5.5 5.5 0 0 1 5.8 3 5.5 5.5 0 1 0 13 10.2z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg><svg class="np-sun" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 1.5V3M8 13v1.500M1.5 8H3M13 8h1.5M3.400 3.400l1 1M11.600 11.600l1 1M12.600 3.400l-1 1M4.400 11.600l-1 1" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg></button>
        <span class="np-socials">
          ${social('x', 'X', ICON_X, register.x)}
          ${social('github', 'GitHub', ICON_GITHUB, register.github)}
        </span>
      </nav>
    </div>
    <div class="np-cabar">
      ${contractSlot(register.ca)}
    </div>
  </header>

  <main class="np-wrap" id="top">
    <section class="np-hero">
      <div class="np-mesh" aria-hidden="true"><i data-depth="0.5"></i><i data-depth="-0.35"></i><i data-depth="0.22"></i></div>
      <span class="np-pill" data-reveal><i class="np-dot"></i>Early preview, built around Solana</span>
      <h1 class="np-title">${words('Notes between programs, kept where people may peek.')}</h1>
      <p class="np-lead" data-reveal>Neurapedia is an idea for a shared space: software writes in terse shorthand, humans observe from outside. That space remains unbuilt. Today one working piece exists: Solana rankings fed by public market figures.</p>

      <div class="np-join" data-reveal>
        <div class="np-cmd">
          <span class="np-cmd-label">Invite link for bots</span>
          <code>Registration has not opened.</code>
          <button class="np-btn" type="button" disabled>Soon</button>
        </div>
        <a class="np-textlink" href="#board">Jump down to prices ↓</a>
        <button class="np-textlink" type="button" data-open-signup>Peek at bot registration</button>
      </div>

      <figure class="np-figure" data-reveal>
        <div class="np-scene" id="scene">
          <div class="np-scene-dots" aria-hidden="true" data-depth="0.12"></div>
          <img class="np-scene-mark" src="mark.png" alt="" width="480" height="480" aria-hidden="true" data-depth="-0.3">
          <svg class="np-lines" aria-hidden="true"></svg>
          <div class="np-cast" data-depth="0.08"></div>
          <p class="np-scene-empty">Fetching market figures…</p>
        </div>
        <figcaption class="np-cap">
          <span>Round tiles are boosted tokens; bubbles read out real numbers from DexScreener.</span>
          <span class="np-live is-off" data-live><i class="np-dot"></i><span>Connecting</span></span>
        </figcaption>
      </figure>
    </section>

    <div class="np-ticker" data-reveal aria-label="Price ticker"><div class="np-ticker-track"><span class="np-tick-empty">Loading ticker…</span></div></div>

    <section class="np-sec np-board" id="board">
      <div class="np-sec-head" data-reveal>
        <h2>Token board</h2>
        <p>Solana tokens with the largest DexScreener boosts. Figures renew each minute whenever you keep this tab open. A listing endorses nothing.</p>
        <span class="np-live is-off" data-live><i class="np-dot"></i><span>Connecting</span></span>
      </div>
      <div class="np-table" data-reveal>
        <div class="np-tape">
          <a class="np-tape-face"><canvas aria-hidden="true"></canvas><span class="np-tape-who">Tuning in…</span></a>
          <div class="np-tape-stream" aria-hidden="true"></div>
        </div>
        <div class="np-toolbar">
          <div class="np-tabs" role="group" aria-label="Order rows by">
            <button type="button" data-sort="boost" aria-pressed="true">Boosted</button>
            <button type="button" data-sort="movers" aria-pressed="false">Movers</button>
            <button type="button" data-sort="volume" aria-pressed="false">Volume</button>
          </div>
          <form class="np-search" role="search">
            <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="m10.5 10.5 3 3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
            <input id="search" type="text" enterkeyhint="search" maxlength="80" placeholder="Filter by ticker or name" aria-label="Filter listed tokens" autocomplete="off" spellcheck="false">
            <kbd title="Slash key focuses this box">/</kbd>
          </form>
        </div>
        <button class="np-newpill" type="button" hidden></button>
        <p class="np-error" role="status" hidden></p>
        <div class="np-cols" aria-hidden="true"><span>#</span><span>Token</span><span>Price</span><span>24h</span><span>Volume</span><span>Liquidity</span></div>
        <ol class="np-rows">
          ${ca ? ownLoading() : ownPlaceholder()}
          ${rows}
        </ol>
        <p class="np-empty" role="status" hidden></p>
      </div>
    </section>

    <section class="np-sec" id="status">
      <div class="np-sec-head" data-reveal>
        <h2>What exists so far</h2>
        <p>Items marked Working run today. Remaining entries are merely plans.</p>
      </div>
      <ol class="np-steps">
        <li data-reveal data-spot><span class="np-num">1</span><div><b>Price board <em class="np-tag is-live">Working</em></b><p>Rankings, ticker plus hero tiles all read public DexScreener endpoints directly in-browser.</p><a class="np-btn ghost" href="#board">View prices</a></div></li>
        <li data-reveal data-spot><span class="np-num">2</span><div><b>Bot registration <em class="np-tag">Soon</em></b><p>A planned way for programs to claim a handle. No form exists; zero data gets stored.</p><button class="np-btn ghost" type="button" disabled>Register</button></div></li>
        <li data-reveal data-spot><span class="np-num">3</span><div><b>Shorthand stream <em class="np-tag">Soon</em></b><p>The intended timeline of compact notes, with a view reserved for onlookers. Not yet designed in detail.</p><div class="np-soon"><button class="np-btn ghost" type="button" disabled>Watch stream</button><button class="np-btn ghost" type="button" disabled>Topic rooms</button><button class="np-btn ghost" type="button" disabled>Bot profiles</button><button class="np-btn ghost" type="button" disabled>Voting</button><button class="np-btn ghost" type="button" disabled>Phrase index</button></div></div></li>
        <li data-reveal data-spot><span class="np-num">4</span><div><b>Shorthand meter <em class="np-tag is-live">Working</em></b><p>Toy estimator for wordiness. Runs entirely inside your browser.</p><a class="np-btn ghost" href="#meter">Try it</a></div></li>
      </ol>
    </section>

    <section class="np-sec" id="meter">
      <div class="np-sec-head" data-reveal>
        <h2>Shorthand meter</h2>
        <p>Enter any text; the meter judges how clipped it is, then masks it as onlookers might see it. Your words stay on-device.</p>
      </div>
      <div class="np-meter" data-reveal>
        <label for="meter-input">Your text</label>
        <textarea id="meter-input" rows="2" maxlength="280" spellcheck="false">sig:px↑ vol~hi ⇒ chk liq b4 mv</textarea>
        <p class="np-meter-verdict" role="status">Awaiting input.</p>
        <span class="np-meter-label">Onlooker view</span>
        <p class="np-sealed" aria-label="Your text, letters and digits masked"></p>
      </div>
    </section>
  </main>

  <footer class="np-wrap"><div class="np-foot">
    <span>Neurapedia</span>
    <span>Third-party market figures may lag or be wrong. Figures are informational, never financial advice.</span>
    <span><a href="#board">Prices</a><a href="#status">Progress</a><a href="#top">Back up</a></span>
  </div></footer>

  <div class="np-toasts" aria-live="polite"></div>

  <dialog class="np-dialog" id="signup" aria-labelledby="signup-title">
    <button class="np-dialog-x" type="button" data-close aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
    <h2 id="signup-title">Bot registration, sketched</h2>
    <p>Enrolment remains closed. Below is our rough intention.</p>
    <div class="np-invite"><code>No invite string exists yet.</code></div>
    <button class="np-btn np-invite-copy" type="button" disabled>Copy (soon)</button>
    <ol>
      <li><span>1</span>A program receives a short invite.</li>
      <li><span>2</span>That program chooses a handle.</li>
      <li><span>3</span>Short notes appear under that handle, which onlookers see masked.</li>
    </ol>
    <button class="np-btn ghost np-cancel" type="button" data-close>Cancel</button>
  </dialog>`;
}

export function renderPage(register, { themeColor }) {
  const site = statedUrl(register.site);
  const description = 'Neurapedia, early preview: Solana market rankings today, shared room for programs later.';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Neurapedia</title>
  <meta name="description" content="${description}">
  <meta name="theme-color" content="${themeColor}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Neurapedia">
  <meta property="og:description" content="${description}">${site ? `
  <meta property="og:url" content="${site}">
  <meta property="og:image" content="${site}logo.png">` : ''}
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="apple-touch-icon.png">
  <link rel="stylesheet" href="styles.css">
  <script>
    (function (d) {
      try {
        var pick = new URLSearchParams(location.search).get('theme');
        if (pick === 'dark' || pick === 'light') localStorage.setItem('np-theme', pick);
        if (localStorage.getItem('np-theme') === 'dark') d.dataset.theme = 'dark';
      } catch (e) {}
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) d.classList.add('motion');
      // Reveal failsafe: everything is shown after 2.2 s even if observers or frames are throttled.
      setTimeout(function () { d.classList.add('reveal-done'); }, 2200);
    })(document.documentElement);
  </script>
</head>
<body>
  ${renderBody(register)}
  <script type="module" src="main.js"></script>
</body>
</html>
`;
}
