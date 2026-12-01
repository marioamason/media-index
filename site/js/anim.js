/* Motion: numbers count up when they first appear, the race plays itself once, the index stack flips in,
   arrow keys move between sections, and the URL carries the view so a link opens the same page.
   Everything here respects prefers-reduced-motion. */
(() => {
  const { el } = M;
  const motion = M.motion();

  // ---------- shareable state: #x<hex of json> ----------
  const KEYS = ['tab', 'sport', 'mrange', 'mkind', 'rmedium', 'rform', 'year', 'hyear', 'detail', 'st', 'workout', 'hmonth', 'bshelf', 'dsort'];
  const hex = (s) => [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const unhex = (h) => new TextDecoder().decode(new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16))));
  const fromHash = () => { const h = location.hash.slice(1); if (!h.startsWith('x')) return null; try { return JSON.parse(unhex(h.slice(1))); } catch (e) { return null; } };
  const saved = fromHash();
  if (saved && typeof saved === 'object') { const p = {}; KEYS.forEach((k) => { if (saved[k] != null) p[k] = saved[k]; }); dash.setParams(p); }
  let lastHash = '';
  const writeHash = () => {
    const DEF = { sport: 'Run', year: '2024', hyear: 'All', mrange: '6m', mkind: 'artists', rmedium: 'music', rform: 'barcode' };
    const P = dash.params(); const o = {}; KEYS.forEach((k) => { if (P[k] != null && P[k] !== '' && String(P[k]) !== DEF[k]) o[k] = P[k]; });
    const keys = Object.keys(o).filter((k) => k !== 'tab');
    const h = keys.length ? 'x' + hex(JSON.stringify(o)) : (o.tab || 'index');
    if (h === lastHash) return; lastHash = h;
    try { history.replaceState(null, '', '#' + h); } catch (e) { /* ignore */ }
  };
  dash.setLink = () => writeHash();
  dash.onData(writeHash);

  // ---------- keyboard: ← → between sections ----------
  const order = () => [...document.querySelectorAll('.ln-tabs [data-tab]')].map((b) => b.dataset.tab);
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const tabs = order(); if (!tabs.length) return;
    const cur = dash.params().tab || 'index'; const i = Math.max(0, tabs.indexOf(cur));
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    dash.setParams({ tab: next, detail: null }); window.scrollTo({ top: 0 });
  });

  if (!motion) return;

  // ---------- count-up numbers ----------
  const counted = new Map(); // "draw|label|value" -> true, so a number counts once per value, not on every redraw
  const NUM = /^([^\d\-−]*)([\-−]?[\d,]+(?:\.\d+)?)(.*)$/s;
  function countUp(node) {
    const text = node.textContent; const m = text.match(NUM); if (!m) return;
    const draw = node.closest('[data-draw]'); const key = `${draw ? draw.dataset.draw : ''}|${node.className}|${text}`;
    if (counted.has(key)) return; counted.set(key, true);
    const [, pre, num, post] = m; const neg = /^[\-−]/.test(num); const clean = num.replace(/[,\-−]/g, '');
    const dec = (clean.split('.')[1] || '').length; const target = parseFloat(clean); if (!isFinite(target) || target === 0) return;
    const fmt = (v) => (neg ? '−' : '') + v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const t0 = performance.now(), ms = 900 + Math.min(600, Math.log10(target + 1) * 150);
    node.dataset.counted = '1';
    const step = (now) => { const t = M.ease(Math.min(1, (now - t0) / ms)); if (!node.isConnected) return; node.textContent = pre + fmt(target * t) + post; if (t < 1) requestAnimationFrame(step); else node.textContent = text; };
    requestAnimationFrame(step);
  }
  const SEL = '.mx-big, .ln-big, .wl-big, .rd-pct b';
  const io = new IntersectionObserver((es) => { es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); countUp(e.target); } }); }, { threshold: 0.4 });
  const watch = (root) => { if (!(root instanceof Element)) return; const list = root.matches(SEL) ? [root] : root.querySelectorAll(SEL); list.forEach((n) => { if (!n.dataset.counted && !n.closest('[hidden]')) io.observe(n); }); };
  new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach(watch))).observe(document.body, { childList: true, subtree: true });
  watch(document.body);

  // ---------- the race plays itself the first time it is seen ----------
  const raceBox = document.querySelector('[data-draw="r-race"]');
  if (raceBox) { let played = false; new IntersectionObserver((es) => { if (played || !es.some((e) => e.isIntersecting)) return; const b = raceBox.querySelector('.mx-race-play'); if (b && b.textContent === 'Play') { played = true; setTimeout(() => b.click(), 500); } }, { threshold: 0.5 }).observe(raceBox); }

  // ---------- split-flap on the index stack, once per line ----------
  const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789·—/';
  const flipped = new Set();
  function flap(btn) {
    const final = btn.textContent; if (flipped.has(final)) return; flipped.add(final);
    const n = final.length; const t0 = performance.now(); const ms = Math.min(1400, 500 + n * 22);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms); const settled = Math.floor(t * n);
      if (!btn.isConnected) return;
      btn.textContent = final.slice(0, settled) + [...final.slice(settled)].map((ch) => (ch === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');
      if (t < 1) requestAnimationFrame(step); else btn.textContent = final;
    };
    requestAnimationFrame(step);
  }
  const stack = document.querySelector('[data-draw="n-stack"]');
  if (stack) new MutationObserver(() => stack.querySelectorAll('b button').forEach((b, i) => setTimeout(() => flap(b), i * 120))).observe(stack, { childList: true });
})();
