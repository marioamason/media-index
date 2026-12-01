/* Canvas renderers shared by the page and the Studio's poster exports.
   Every function draws inside (x, y, w, h) on a 2D context with colours from `t` (a theme). */
window.V = (() => {
  const TAU = Math.PI * 2;
  const DAY = 864e5;
  const parse = (s) => new Date(s + 'T00:00:00Z').getTime();

  // ---------- The Record: one groove per day, one ring per year ----------
  function record(ctx, cx, cy, R, days, colorOf, t, { label = true, labelText = '', labelSub = '', limit = Infinity } = {}) {
    if (!days.length) return () => null;
    const d0 = parse(days[0][0]), d1 = parse(days[days.length - 1][0]);
    const N = Math.round((d1 - d0) / DAY) + 1;
    const r0 = R * 0.24, turns = N / 365.25, gap = (R - r0) / Math.max(1, turns);
    const max = d3.quantile(days.map((d) => d[1]).sort(d3.ascending), 0.95) || 1;
    // vinyl body
    ctx.save();
    ctx.fillStyle = t.disc || t.raised; ctx.beginPath(); ctx.arc(cx, cy, R + gap * 0.9, 0, TAU); ctx.fill();
    ctx.strokeStyle = t.line; ctx.globalAlpha = 0.35; ctx.lineWidth = Math.max(0.5, gap * 0.06);
    for (let r = r0; r <= R; r += gap / 3) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); }
    ctx.globalAlpha = 1;
    const step = TAU / 365.25;
    ctx.lineCap = 'butt';
    for (const [d, mins, key] of days) {
      const i = Math.round((parse(d) - d0) / DAY);
      if (i > limit) break;
      const a = -Math.PI / 2 + i * step;
      const r = r0 + (R - r0) * (i / N);
      ctx.strokeStyle = colorOf(key);
      ctx.globalAlpha = 0.25 + 0.75 * Math.min(1, mins / max);
      ctx.lineWidth = gap * 0.78;
      ctx.beginPath(); ctx.arc(cx, cy, r, a, a + step * 1.05); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (label) {
      ctx.fillStyle = t.accent; ctx.beginPath(); ctx.arc(cx, cy, r0 * 0.82, 0, TAU); ctx.fill();
      ctx.fillStyle = t.ground; ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, r0 * 0.06), 0, TAU); ctx.fill();
      ctx.fillStyle = t.onAccent || t.ground; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const fs = r0 * 0.2;
      ctx.font = `900 ${fs}px "NHG Display", "Helvetica Neue", sans-serif`; ctx.fillText(labelText, cx, cy - fs * 0.85);
      ctx.font = `400 ${fs * 0.42}px "Gail Rock", monospace`; ctx.fillText(labelSub, cx, cy + fs * 0.75);
    }
    ctx.restore();
    // hover lookup: (px, py) -> day row
    const byIndex = new Map(days.map((d) => [Math.round((parse(d[0]) - d0) / DAY), d]));
    return (px, py) => {
      const dx = px - cx, dy = py - cy, dist = Math.hypot(dx, dy);
      if (dist < r0 - gap || dist > R + gap) return null;
      let ang = Math.atan2(dy, dx) + Math.PI / 2; if (ang < 0) ang += TAU;
      const frac = ang / TAU;
      const turn = Math.round((dist - r0) / gap - frac);
      const i = Math.round((turn + frac) * 365.25);
      return byIndex.get(i) || null;
    };
  }

  // ---------- Pulse: a ridgeline of weekly listening, one line per year ----------
  function pulse(ctx, x, y, w, h, rows, t, { labels = true, accentLast = true, font = 12 } = {}) {
    const n = rows.length; if (!n) return;
    const pad = labels ? font * 4 : 0;
    const step = h / (n + 2.2), amp = step * 3.2;
    const max = d3.max(rows, (r) => d3.max(r.values)) || 1;
    const xs = d3.scaleLinear([0, rows[0].values.length - 1], [x + pad, x + w]);
    rows.forEach((r, i) => {
      const base = y + step * (i + 3);
      const vals = r.values.map((v) => Math.pow(v / max, 0.8));
      const line = d3.line().x((_, j) => xs(j)).y((v) => base - v * amp).curve(d3.curveBasis).context(ctx);
      ctx.beginPath(); line(vals); ctx.lineTo(xs(vals.length - 1), base + 2); ctx.lineTo(xs(0), base + 2); ctx.closePath();
      ctx.fillStyle = t.ground; ctx.fill();
      ctx.beginPath(); line(vals);
      ctx.strokeStyle = accentLast && i === n - 1 ? t.accent : t.ink; ctx.lineWidth = Math.max(1, font / 8); ctx.stroke();
      if (labels) {
        ctx.fillStyle = t.muted; ctx.font = `400 ${font}px "Gail Rock", monospace`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(r.label, x, base);
      }
    });
  }

  // ---------- Eras: a streamgraph of who dominated when ----------
  function stream(ctx, x, y, w, h, cols, keys, val, colorOf, t) {
    const data = cols.map((c) => Object.fromEntries([['c', c], ...keys.map((k) => [k, val(c, k)])]));
    const st = d3.stack().keys(keys).offset(d3.stackOffsetWiggle).order(d3.stackOrderInsideOut)(data);
    const lo = d3.min(st, (s) => d3.min(s, (d) => d[0])), hi = d3.max(st, (s) => d3.max(s, (d) => d[1]));
    const xs = d3.scaleLinear([0, cols.length - 1], [x, x + w]);
    const ys = d3.scaleLinear([lo, hi], [y + h, y]);
    const area = d3.area().x((_, i) => xs(i)).y0((d) => ys(d[0])).y1((d) => ys(d[1])).curve(d3.curveBasis).context(ctx);
    st.forEach((s) => { ctx.beginPath(); area(s); ctx.fillStyle = colorOf(s.key); ctx.fill(); });
    return { st, xs, ys };
  }

  // ---------- Constellation: artists linked by shared sessions ----------
  function layout(nodes, edges, w, h, seed = 1) {
    const ns = nodes.map((n, i) => ({ ...n, x: w / 2 + Math.cos(i * 2.4) * w * 0.3, y: h / 2 + Math.sin(i * 2.4) * h * 0.3 }));
    const byId = new Map(ns.map((n) => [n.id, n]));
    const maxE = d3.max(edges, (e) => e[2]) || 1;
    const ls = edges.map(([a, b, n]) => ({ source: byId.get(a), target: byId.get(b), w: n / maxE })).filter((l) => l.source && l.target);
    const rs = d3.scaleSqrt([0, d3.max(ns, (n) => n.mins) || 1], [3, Math.min(w, h) * 0.055]);
    ns.forEach((n) => { n.r = rs(n.mins); });
    const sim = d3.forceSimulation(ns)
      .force('link', d3.forceLink(ls).distance((l) => 40 + (1 - l.w) * Math.min(w, h) * 0.32).strength((l) => 0.15 + l.w * 0.6))
      .force('charge', d3.forceManyBody().strength(-Math.min(w, h) * 0.6))
      .force('collide', d3.forceCollide((n) => n.r + 3))
      .force('x', d3.forceX(w / 2).strength(0.06)).force('y', d3.forceY(h / 2).strength(0.08)).stop();
    for (let i = 0; i < 320; i++) sim.tick();
    const [x0, x1] = d3.extent(ns, (n) => n.x), [y0, y1] = d3.extent(ns, (n) => n.y);
    const s = Math.min((w * 0.86) / (x1 - x0 || 1), (h * 0.86) / (y1 - y0 || 1));
    ns.forEach((n) => { n.x = w / 2 + (n.x - (x0 + x1) / 2) * s; n.y = h / 2 + (n.y - (y0 + y1) / 2) * s; });
    return { ns, ls };
  }
  function constellation(ctx, x, y, w, h, L, colorOf, t, { labels = 22, font = 11 } = {}) {
    ctx.save(); ctx.translate(x, y);
    L.ls.forEach((l) => {
      ctx.strokeStyle = t.ink; ctx.globalAlpha = 0.05 + l.w * 0.45; ctx.lineWidth = 0.5 + l.w * 2.2;
      ctx.beginPath(); ctx.moveTo(l.source.x, l.source.y); ctx.lineTo(l.target.x, l.target.y); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    const top = new Set([...L.ns].sort((a, b) => b.mins - a.mins).slice(0, labels).map((n) => n.id));
    L.ns.forEach((n) => {
      ctx.fillStyle = colorOf(n.genre); ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = t.ground; ctx.lineWidth = 1; ctx.stroke();
    });
    ctx.font = `500 ${font}px "Nohemi", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    L.ns.forEach((n) => {
      if (!top.has(n.id)) return;
      ctx.fillStyle = t.ground; ctx.globalAlpha = 0.75;
      const tw = ctx.measureText(n.id).width; ctx.fillRect(n.x - tw / 2 - 3, n.y + n.r + 2, tw + 6, font + 4);
      ctx.globalAlpha = 1; ctx.fillStyle = t.ink; ctx.fillText(n.id, n.x, n.y + n.r + 3);
    });
    ctx.restore();
  }

  // ---------- Around the clock: 24 radial bars ----------
  function clock(ctx, cx, cy, R, values, t, { hi = null, font = 10 } = {}) {
    const max = d3.max(values) || 1, r0 = R * 0.32;
    values.forEach((v, h) => {
      const a0 = -Math.PI / 2 + (h / 24) * TAU + 0.02, a1 = -Math.PI / 2 + ((h + 1) / 24) * TAU - 0.02;
      const r = r0 + (R - r0) * Math.sqrt(v / max);
      ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.arc(cx, cy, r0, a1, a0, true); ctx.closePath();
      ctx.fillStyle = h === hi ? t.accent : t.ink; ctx.globalAlpha = h === hi ? 1 : 0.25 + 0.6 * (v / max); ctx.fill();
    });
    ctx.globalAlpha = 1; ctx.fillStyle = t.muted; ctx.font = `400 ${font}px "Gail Rock", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    [[0, '12A'], [6, '6A'], [12, '12P'], [18, '6P']].forEach(([h, s]) => {
      const a = -Math.PI / 2 + (h / 24) * TAU;
      ctx.fillText(s, cx + Math.cos(a) * (R + font * 1.4), cy + Math.sin(a) * (R + font * 1.4));
    });
  }

  // ---------- grain / textures ----------
  function grain(ctx, img, w, h, alpha = 0.35, op = 'screen') {
    if (!img) return;
    ctx.save(); ctx.globalCompositeOperation = op; ctx.globalAlpha = alpha;
    const s = Math.max(w / img.width, h / img.height);
    ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
    ctx.restore();
  }
  return { record, pulse, stream, layout, constellation, clock, grain, parse };
})();
