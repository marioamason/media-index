/* The Record's forms. Every one takes the same day rows ([date, value, key, title?]) and
   draws inside a box on a 2D context with colours from a theme `t`. Each returns a hover lookup (px, py) -> row.
   `limit` is the number of days to draw (the scrubber and the draw-in use it). */
(() => {
  const TAU = Math.PI * 2, DAY = 864e5;
  const parse = (s) => new Date(s + 'T00:00:00Z').getTime();
  const MONO = '"Gail Rock", monospace', TECH = '"Anacute", "Gail Rock", monospace', DISP = '"NHG Display", "Helvetica Neue", sans-serif';
  const fmt = (v) => Number(v).toLocaleString('en-US');

  // one cell per ISO-ish week of each year: minutes, the week's top key, start date, day count
  function weekGrid(days) {
    const grid = new Map();
    for (const [d, v, k] of days) {
      const yr = d.slice(0, 4); const t = parse(d); const jan1 = parse(yr + '-01-01');
      const wk = Math.min(52, Math.floor((t - jan1) / DAY / 7));
      if (!grid.has(yr)) grid.set(yr, Array.from({ length: 53 }, (_, i) => ({ v: 0, keys: new Map(), start: new Date(jan1 + i * 7 * DAY).toISOString().slice(0, 10), n: 0 })));
      const c = grid.get(yr)[wk]; c.v += v; c.n++; c.keys.set(k, (c.keys.get(k) || 0) + v);
    }
    const years = [...grid.keys()].sort();
    years.forEach((y) => grid.get(y).forEach((c) => { c.key = [...c.keys.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0])[0] || ''; }));
    const max = d3.quantile(years.flatMap((y) => grid.get(y).map((c) => c.v)).filter((v) => v > 0).sort(d3.ascending), 0.96) || 1;
    return { years, grid, max };
  }
  const weekRow = (c, yr) => [c.start, Math.round(c.v), c.key, `week · ${c.n} day${c.n === 1 ? '' : 's'}`];
  const dayIndex = (days) => { const d0 = parse(days[0][0]); return { d0, N: Math.round((parse(days[days.length - 1][0]) - d0) / DAY) + 1 }; };

  // ---------- Barcode: one bar per day, printed like a shipping label ----------
  function barcode(ctx, x, y, w, h, days, colorOf, t, { limit = Infinity, font = 11, label = true } = {}) {
    if (!days.length) return () => null;
    const { d0, N } = dayIndex(days);
    const max = d3.quantile(days.map((d) => d[1]).sort(d3.ascending), 0.95) || 1;
    const top = y + (label ? font * 2.2 : 0), bot = y + h - (label ? font * 3 : 0), H = bot - top;
    const bw = w / N;
    ctx.save();
    // guard bars
    ctx.fillStyle = t.ink; ctx.fillRect(x - 3, top - 6, 1.5, H + 12); ctx.fillRect(x + w + 1.5, top - 6, 1.5, H + 12);
    // year ticks + digits
    const years = []; for (let i = 0; i < N; i++) { const d = new Date(d0 + i * DAY); if (d.getUTCMonth() === 0 && d.getUTCDate() === 1) years.push([i, d.getUTCFullYear()]); }
    if (!years.length || years[0][0] !== 0) years.unshift([0, new Date(d0).getUTCFullYear()]);
    ctx.strokeStyle = t.line; ctx.lineWidth = 1; ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${TECH}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    years.forEach(([i, yr]) => { const px = x + i * bw; ctx.beginPath(); ctx.moveTo(px, top - 4); ctx.lineTo(px, bot + 8); ctx.stroke(); if (label) ctx.fillText(String(yr), px + 4, bot + font + 10); });
    // bars
    const byIndex = new Map();
    for (const row of days) {
      const i = Math.round((parse(row[0]) - d0) / DAY); byIndex.set(i, row); if (i > limit) continue;
      const v = Math.min(1, row[1] / max); const bh = H * (0.18 + 0.82 * v);
      ctx.fillStyle = colorOf(row[2]); ctx.globalAlpha = 0.45 + 0.55 * v;
      ctx.fillRect(x + i * bw, bot - bh, Math.max(bw * 0.72, 0.5), bh);
    }
    ctx.globalAlpha = 1;
    // scan line
    if (limit < N) { const px = x + Math.min(N, limit) * bw; ctx.fillStyle = t.accent; ctx.fillRect(px, top - 10, 1.5, H + 20); }
    if (label) { ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${MONO}`; ctx.textAlign = 'left'; ctx.fillText(`${fmt(days.length)} DAYS · ${fmt(N)} PRINTED`, x, y + font); ctx.textAlign = 'right'; ctx.fillText(`${days[0][0]} / ${days[days.length - 1][0]}`, x + w, y + font); }
    ctx.restore();
    return (px, py) => { if (py < top - 8 || py > bot + 8) return null; const i = Math.floor((px - x) / bw); return byIndex.get(i) || (i >= 0 && i < N ? [new Date(d0 + i * DAY).toISOString().slice(0, 10), 0, '', 'nothing'] : null); };
  }

  // ---------- Sleeve: the back of the record, a tracklist where every year is a track ----------
  function sleeve(ctx, x, y, w, h, days, colorOf, t, { limit = Infinity, unit = 'min', what = 'top pick', title = 'MEDIA INDEX', font = 12 } = {}) {
    if (!days.length) return () => null;
    const G = weekGrid(days); const { d0, N } = dayIndex(days);
    const limY = limit < N ? new Date(d0 + limit * DAY).toISOString().slice(0, 10) : '9999';
    const years = G.years; const n = years.length; const half = Math.ceil(n / 2);
    const twoCol = w > 640; const colW = twoCol ? (w - 40) / 2 : w;
    const head = font * 4.4; const rowsPer = twoCol ? half : n; const rowH = Math.min(font * 7.5, (h - head - font * 3) / rowsPer);
    const big = Math.min(rowH * 0.46, font * 3.4);
    const totals = years.map((yr) => ({ yr, v: d3.sum(G.grid.get(yr), (c) => c.v), key: [...d3.rollup(G.grid.get(yr).flatMap((c) => [...c.keys.entries()]), (v) => d3.sum(v, (e) => e[1]), (e) => e[0]).entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0])[0] || '' }));
    const hours = (v) => (unit === 'min' ? `${fmt(Math.round(v / 60))} H` : `${fmt(Math.round(v))} ${unit.toUpperCase()}`);
    const hits = [];
    ctx.save(); ctx.textBaseline = 'alphabetic';
    // header
    ctx.fillStyle = t.ink; ctx.font = `500 ${font * 1.15}px ${MONO}`; ctx.textAlign = 'left'; ctx.fillText(title.toUpperCase(), x, y + font * 1.3);
    ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${MONO}`; ctx.textAlign = 'right'; ctx.fillText(`MI-${years[0]}-${years[n - 1]} · ${fmt(days.length)} DAYS`, x + w, y + font * 1.3);
    ctx.fillStyle = t.line; ctx.fillRect(x, y + font * 2, w, 1);
    const tot = d3.sum(totals, (d) => d.v);
    totals.forEach((d, i) => {
      const col = twoCol && i >= half ? 1 : 0; const r = twoCol && i >= half ? i - half : i;
      const cx = x + col * (colW + 40), cy = y + head + r * rowH;
      const side = twoCol ? (col ? 'B' : 'A') : (i < half ? 'A' : 'B'); const num = `${side}${(twoCol ? r : (i < half ? i : i - half)) + 1}`;
      if (r === 0 && (twoCol || i === 0 || i === half)) { ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${MONO}`; ctx.textAlign = 'left'; ctx.fillText(`SIDE ${side}`, cx, cy - font * 0.6); }
      const on = d.yr <= limY.slice(0, 4);
      ctx.globalAlpha = on ? 1 : 0.18;
      ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${TECH}`; ctx.textAlign = 'left'; ctx.fillText(num, cx, cy + big);
      ctx.fillStyle = t.ink; ctx.font = `500 ${big}px ${DISP}`; ctx.fillText(d.yr, cx + font * 2.6, cy + big);
      const rt = hours(d.v); ctx.font = `400 ${font * 1.1}px ${MONO}`; ctx.textAlign = 'right'; ctx.fillText(rt, cx + colW, cy + big);
      const rtw = ctx.measureText(rt).width; ctx.textAlign = 'left'; ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${MONO}`;
      ctx.font = `500 ${big}px ${DISP}`; const yrw = ctx.measureText(d.yr).width; ctx.font = `400 ${font}px ${MONO}`;
      const feat = `feat. ${d.key}`.toUpperCase(); const fx = cx + font * 2.6 + yrw + 14;
      const maxFw = cx + colW - rtw - 16 - fx; let f = feat; while (ctx.measureText(f).width > maxFw && f.length > 4) f = f.slice(0, -2) + '…';
      ctx.fillText(f, fx, cy + big);
      // dot leaders
      const lead0 = fx + ctx.measureText(f).width + 8, lead1 = cx + colW - rtw - 10; ctx.fillStyle = t.dim || t.line;
      for (let lx = lead0; lx < lead1; lx += 6) ctx.fillRect(lx, cy + big - 2, 1.5, 1.5);
      // share bar + 53 week dots
      ctx.fillStyle = t.line; ctx.fillRect(cx, cy + big + font * 0.9, colW, 1);
      ctx.fillStyle = t.accent; ctx.fillRect(cx, cy + big + font * 0.9, colW * (d.v / tot) * Math.min(n, 6), 1);
      const dy = cy + big + font * 2.1; const step = colW / 53;
      G.grid.get(d.yr).forEach((c, wk) => { if (!c.n || (d.yr === limY.slice(0, 4) && c.start > limY)) return; const rr = Math.max(0.8, Math.min(step * 0.42, 1 + 3.2 * Math.min(1, c.v / G.max))); ctx.fillStyle = colorOf(c.key); ctx.beginPath(); ctx.arc(cx + wk * step + step / 2, dy, rr, 0, TAU); ctx.fill(); hits.push({ x: cx + wk * step, y: dy - 8, w: step, h: 16, row: weekRow(c, d.yr) }); });
      ctx.globalAlpha = 1;
    });
    // foot
    ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${MONO}`; ctx.textAlign = 'left'; ctx.fillText(`℗ ${years[n - 1]} MARI INDEX · RUNTIME ${hours(tot)}`, x, y + h - 4);
    ctx.textAlign = 'right'; ctx.fillText(`DOTS: ONE WEEK EACH, SIZE IS ${unit.toUpperCase()}, COLOUR IS THE ${what.toUpperCase()}`, x + w, y + h - 4);
    ctx.restore();
    return (px, py) => { for (let i = hits.length - 1; i >= 0; i--) { const h2 = hits[i]; if (px >= h2.x && px <= h2.x + h2.w && py >= h2.y && py <= h2.y + h2.h) return h2.row; } return null; };
  }

  // ---------- Punch card: 53 spokes of weeks, one dot per year from the hole outward ----------
  function punch(ctx, cx, cy, R, days, colorOf, t, { limit = Infinity, font = 11, label = true } = {}) {
    if (!days.length) return () => null;
    const G = weekGrid(days); const { d0, N } = dayIndex(days); const n = G.years.length;
    const limY = limit < N ? new Date(d0 + limit * DAY).toISOString().slice(0, 10) : '9999';
    const r0 = R * 0.3, ring = (R - r0) / Math.max(1, n); const stepA = TAU / 53;
    const hits = [];
    ctx.save();
    // month ticks
    ctx.strokeStyle = t.line; ctx.lineWidth = 1; ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${TECH}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'].forEach((m, i) => { const a = -Math.PI / 2 + TAU * (i / 12); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (R + 6), cy + Math.sin(a) * (R + 6)); ctx.lineTo(cx + Math.cos(a) * (R + 14), cy + Math.sin(a) * (R + 14)); ctx.stroke(); if (label) ctx.fillText(m, cx + Math.cos(a) * (R + 30), cy + Math.sin(a) * (R + 30)); });
    G.years.forEach((yr, yi) => {
      const rr = r0 + ring * (yi + 0.5);
      G.grid.get(yr).forEach((c, wk) => {
        if (!c.n || (yr === limY.slice(0, 4) && c.start > limY) || yr > limY.slice(0, 4)) return;
        const a = -Math.PI / 2 + wk * stepA; const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
        const dr = Math.max(0.9, Math.min(ring * 0.42, 0.9 + ring * 0.42 * Math.min(1, c.v / G.max)));
        ctx.fillStyle = colorOf(c.key); ctx.beginPath(); ctx.arc(px, py, dr, 0, TAU); ctx.fill();
        hits.push({ px, py, r: Math.max(5, dr + 2), row: weekRow(c, yr) });
      });
    });
    // hole + year rings labels on the top spoke
    ctx.fillStyle = t.ground; ctx.beginPath(); ctx.arc(cx, cy, r0 * 0.78, 0, TAU); ctx.fill();
    ctx.strokeStyle = t.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, r0 * 0.78, 0, TAU); ctx.stroke();
    if (label) { ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${MONO}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(`INNER RING ${G.years[0]} → OUTER RING ${G.years[n - 1]}`, cx - R - 30, cy + R + 44); ctx.textAlign = 'right'; ctx.fillText(`${fmt(days.length)} DAYS IN ${n} RINGS`, cx + R + 30, cy + R + 44); }
    ctx.restore();
    return (px, py) => { for (let i = hits.length - 1; i >= 0; i--) { const h2 = hits[i]; if (Math.hypot(px - h2.px, py - h2.py) <= h2.r) return h2.row; } return null; };
  }

  Object.assign(window.V, { barcode, sleeve, punch, weekGrid });
})();
