/* Three views borrowed from the poster wall: a flow (what pulls in what), strands (every title hangs from its year)
   and the year wheel (365 days around a ring, the moments as spikes). Renderers live on V so the Studio can print them. */
(() => {
  const TAU = Math.PI * 2, DAY = 864e5;
  const { el, fmt } = M;
  const P = () => dash.params();
  const MONO = '"Gail Rock", monospace', TECH = '"Anacute", "Gail Rock", monospace', DISP = '"NHG Display", "Helvetica Neue", sans-serif';
  const parse = (s) => new Date(s + 'T00:00:00Z').getTime();

  // ---------- Flow: columns of nodes joined by ribbons ----------
  function flow(ctx, x, y, w, h, cols, links, colorOf, t, { font = 11, limit = 1, hi = null, nodeW = 6, gap = 5 } = {}) {
    const n = cols.length; const top = y + font * 2.2, H = h - font * 2.2;
    const cx = (i) => x + (i === 0 ? font * 9 : 0) + (i / (n - 1)) * (w - font * 9 - (n > 2 ? font * 13 : font * 9) - nodeW);
    const minH = font * 1.15;
    const nodes = cols.map((c, ci) => { const tot = d3.sum(c.nodes, (d) => d.v) || 1; const free = H - gap * (c.nodes.length - 1); let hs = c.nodes.map((d) => Math.max(minH, free * d.v / tot)); const over = d3.sum(hs) - free; if (over > 0) { const bigSum = d3.sum(hs.filter((v) => v > minH)) - minH * hs.filter((v) => v > minH).length; hs = hs.map((v) => (v > minH ? minH + (v - minH) * (1 - over / Math.max(1, bigSum)) : v)); } let yy = top; return c.nodes.map((d, i) => { const o = { k: d.k, v: d.v, x: cx(ci), y: yy, h: hs[i], so: 0, to: 0, ci }; yy += hs[i] + gap; return o; }); });
    const find = (ci, k) => nodes[ci].find((d) => d.k === k);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w * limit, h); ctx.clip();
    // ribbons, gap by gap
    links.forEach((L, g) => {
      const A = nodes[g], B = nodes[g + 1]; const tot = d3.sum(L, (l) => l.v) || 1;
      const sorted = L.slice().sort((p, q) => (A.findIndex((d) => d.k === p.a) - A.findIndex((d) => d.k === q.a)) || (B.findIndex((d) => d.k === p.b) - B.findIndex((d) => d.k === q.b)));
      const offs = new Map(); const offt = new Map();
      sorted.forEach((l) => { const a = find(g, l.a), b = find(g + 1, l.b); if (!a || !b) return; const sa = d3.sum(L.filter((m) => m.a === l.a), (m) => m.v) || 1, sb = d3.sum(L.filter((m) => m.b === l.b), (m) => m.v) || 1; const ha = a.h * l.v / sa, hb = b.h * l.v / sb; const oa = offs.get(l.a) || 0, ob = offt.get(l.b) || 0; offs.set(l.a, oa + ha); offt.set(l.b, ob + hb);
        const x0 = a.x + nodeW, x1 = b.x, y0 = a.y + oa, y1 = b.y + ob; const cxm = (x0 + x1) / 2;
        const on = hi == null || hi === l.a || hi === l.b;
        ctx.globalAlpha = on ? (hi == null ? 0.38 : 0.85) : 0.08; ctx.fillStyle = colorOf(l, g);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(cxm, y0, cxm, y1, x1, y1); ctx.lineTo(x1, y1 + hb); ctx.bezierCurveTo(cxm, y1 + hb, cxm, y0 + ha, x0, y0 + ha); ctx.closePath(); ctx.fill(); });
    });
    ctx.globalAlpha = 1;
    // nodes + labels
    ctx.font = `400 ${font}px ${MONO}`; ctx.textBaseline = 'middle';
    nodes.forEach((N, ci) => N.forEach((d) => { const on = hi == null || hi === d.k || links.some((L) => L.some((l) => (l.a === hi && l.b === d.k) || (l.b === hi && l.a === d.k))); ctx.globalAlpha = on ? 1 : 0.25; ctx.fillStyle = hi === d.k ? t.accent : t.ink; ctx.fillRect(d.x, d.y, nodeW, d.h); if (d.h >= font * 0.8 || hi === d.k || ci === 0) { ctx.fillStyle = hi === d.k ? t.accent : (ci === 0 ? t.ink : t.muted); ctx.textAlign = ci === 0 ? 'right' : 'left'; const lab = d.k.length > 26 ? d.k.slice(0, 25) + '…' : d.k; const txt = ci === 0 ? lab.toUpperCase() : lab; const tx = ci === 0 ? d.x - 8 : d.x + nodeW + 8; if (ci > 0 && ci < n - 1) { const tw = ctx.measureText(txt).width; const keep = ctx.fillStyle; ctx.fillStyle = t.ground; ctx.globalAlpha = 0.78; ctx.fillRect(tx - 3, d.y + d.h / 2 - font * 0.7, tw + 6, font * 1.4); ctx.globalAlpha = on ? 1 : 0.25; ctx.fillStyle = keep; } ctx.fillText(txt, tx, d.y + d.h / 2); } }));
    ctx.globalAlpha = 1; ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${TECH}`; ctx.textBaseline = 'alphabetic';
    cols.forEach((c, ci) => { ctx.textAlign = ci === 0 ? 'right' : 'left'; ctx.fillText(`${String(ci + 1).padStart(2, '0')} ${c.title.toUpperCase()}`, ci === 0 ? cx(0) + nodeW : cx(ci), y + font); });
    ctx.restore();
    return (px, py) => { for (const N of nodes) for (const d of N) { const lx = d.ci === 0 ? d.x - font * 9 : d.x, lw = d.ci === 0 ? font * 9 + nodeW : nodeW + font * 13; if (px >= lx && px <= lx + lw && py >= d.y - 2 && py <= d.y + d.h + 2) return d; } return null; };
  }

  // ---------- Strands: every item a thread from its year to its place in another order ----------
  function strands(ctx, x, y, w, h, groups, items, t, { font = 11, limit = 1, hi = null, barH = 10 } = {}) {
    const total = d3.sum(groups, (g) => g.n) || 1; const minW = font * 3.2;
    let gx = x; const segs = groups.map((g) => { const sw = Math.max(minW, (w - minW * groups.length) * g.n / total + minW); const s = { ...g, x: gx, w: sw }; gx += sw; return s; });
    const scale = w / (gx - x); segs.forEach((s) => { s.x = x + (s.x - x) * scale; s.w *= scale; });
    const topY = y + font * 2.6, botY = y + h - font * 2.4; const counters = new Map();
    const pts = items.map((it, i) => { const s = segs[it.g]; const c = counters.get(it.g) || 0; counters.set(it.g, c + 1); const tx = s.x + ((c + 0.5) / Math.max(1, s.n)) * s.w; const bx = x + ((i + 0.5) / items.length) * w; return { it, tx, bx }; });
    ctx.save();
    ctx.beginPath(); ctx.rect(x - 4, y, w + 8, (topY - y) + (h - (topY - y)) * limit); ctx.clip();
    // threads
    ctx.lineWidth = Math.max(0.5, Math.min(1, 320 / items.length)); const mid = (topY + botY) / 2;
    pts.forEach((p, i) => { const on = hi === i; ctx.strokeStyle = on ? t.ink : t.accent; ctx.globalAlpha = hi == null ? Math.min(0.5, 0.12 + 60 / items.length) : (on ? 1 : 0.06); ctx.lineWidth = on ? 1.6 : Math.max(0.5, Math.min(1, 320 / items.length)); ctx.beginPath(); ctx.moveTo(p.tx, topY + barH); ctx.bezierCurveTo(p.tx, mid, p.bx, mid, p.bx, botY - 4); ctx.stroke(); });
    ctx.globalAlpha = 1;
    pts.forEach((p, i) => { ctx.fillStyle = hi === i ? t.accent : t.ink; ctx.beginPath(); ctx.arc(p.bx, botY, hi === i ? 3 : 1.4, 0, TAU); ctx.fill(); });
    ctx.restore();
    // the year bar
    ctx.save(); ctx.font = `400 ${font}px ${TECH}`; ctx.textBaseline = 'alphabetic';
    segs.forEach((s, i) => { ctx.fillStyle = t.accent; ctx.fillRect(s.x, topY, s.w - 2, barH); ctx.fillStyle = t.muted; ctx.textAlign = 'left'; ctx.fillText(s.label, s.x, y + font); ctx.fillStyle = t.ink; ctx.fillText(fmt(s.n), s.x, topY + barH + font + 4); });
    ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${MONO}`; ctx.textAlign = 'left'; ctx.fillText((groups.order || '').toUpperCase(), x, y + h - 4);
    ctx.textAlign = 'right'; ctx.fillText(`${fmt(items.length)} THREADS`, x + w, y + h - 4);
    if (hi != null && pts[hi]) { const p = pts[hi]; ctx.fillStyle = t.ink; ctx.font = `500 ${font * 1.1}px ${MONO}`; ctx.textAlign = p.bx > x + w / 2 ? 'right' : 'left'; ctx.fillText(p.it.label, p.bx + (p.bx > x + w / 2 ? -8 : 8), botY - 10); }
    ctx.restore();
    return (px, py) => { if (Math.abs(py - botY) > 14) return null; let best = -1, bd = 7; pts.forEach((p, i) => { const d = Math.abs(p.bx - px); if (d < bd) { bd = d; best = i; } }); return best < 0 ? null : { i: best, ...pts[best].it }; };
  }

  // ---------- Year wheel: 365 days around a ring, moments as spikes ----------
  function wheel(ctx, cx, cy, R, days, events, t, { font = 10, limit = 1, hi = null, big = '', bigLabel = '', unit = 'min' } = {}) {
    if (!days.length) return () => null;
    const end = parse(days[days.length - 1][0]); const start = end - 364 * DAY;
    const r0 = R * 0.5, r1 = R * 0.8; const max = d3.quantile(days.map((d) => d[1]).filter((v) => v > 0).sort(d3.ascending), 0.95) || 1;
    const ang = (ts) => -Math.PI / 2 + TAU * ((ts - start) / DAY / 365);
    const byDay = new Map(days.map((d) => [d[0], d]));
    ctx.save();
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R * 1.6, -Math.PI / 2, -Math.PI / 2 + TAU * limit); ctx.closePath(); ctx.clip();
    // month ring
    ctx.strokeStyle = t.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, r0 - 4, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, r1 + 6, 0, TAU); ctx.stroke();
    ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${TECH}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let ts = start; ts <= end; ts += DAY) { const d = new Date(ts); if (d.getUTCDate() !== 1) continue; const a = ang(ts); ctx.strokeStyle = t.muted; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r1 + 6), cy + Math.sin(a) * (r1 + 6)); ctx.lineTo(cx + Math.cos(a) * (r1 + 14), cy + Math.sin(a) * (r1 + 14)); ctx.stroke(); const la = a + TAU / 24; ctx.fillText(d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase(), cx + Math.cos(la) * (r1 + 24), cy + Math.sin(la) * (r1 + 24)); }
    // day bars
    for (let ts = start; ts <= end; ts += DAY) { const key = new Date(ts).toISOString().slice(0, 10); const row = byDay.get(key); const v = row ? Math.min(1, row[1] / max) : 0; const a = ang(ts); const rr = r0 + (r1 - r0) * v; ctx.strokeStyle = v ? t.ink : t.line; ctx.globalAlpha = v ? 0.35 + 0.65 * v : 0.6; ctx.lineWidth = Math.max(0.8, TAU * r0 / 365 * 0.55); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * (v ? rr : r0 + 2), cy + Math.sin(a) * (v ? rr : r0 + 2)); ctx.stroke(); }
    ctx.globalAlpha = 1;
    // events as spikes with radial labels
    const hits = [];
    const ev = events.filter((e) => parse(e.date) >= start && parse(e.date) <= end).sort((a, b) => a.date.localeCompare(b.date));
    let lastA = -99; let lane = 0;
    ev.forEach((e, i) => { const a = ang(parse(e.date)); lane = a - lastA < 0.09 ? (lane + 1) % 3 : 0; lastA = a; const len = R * (0.9 + lane * 0.05) + (e.kind === 'milestone' ? R * 0.03 : 0); const x0 = cx + Math.cos(a) * (r1 + 8), y0 = cy + Math.sin(a) * (r1 + 8), x1 = cx + Math.cos(a) * len, y1 = cy + Math.sin(a) * len; const on = hi == null || hi === i; ctx.globalAlpha = on ? 1 : 0.3; ctx.strokeStyle = e.kind === 'milestone' ? t.accent : t.muted; ctx.lineWidth = hi === i ? 1.6 : 0.8; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.fillStyle = e.kind === 'milestone' ? t.accent : t.ink; ctx.beginPath(); ctx.arc(x1, y1, hi === i ? 4 : 2.2, 0, TAU); ctx.fill(); hits.push({ x: x1, y: y1, i, e });
      if (ev.length <= 90 || e.kind === 'milestone' || hi === i) { ctx.save(); ctx.translate(x1, y1); const flip = Math.cos(a) < 0; ctx.rotate(a + (flip ? Math.PI : 0)); ctx.fillStyle = hi === i ? t.ink : t.muted; ctx.font = `${hi === i ? 500 : 400} ${font}px ${MONO}`; ctx.textAlign = flip ? 'right' : 'left'; ctx.textBaseline = 'middle'; const lab = e.label.length > 18 ? e.label.slice(0, 17) + '…' : e.label; ctx.fillText(lab, flip ? -8 : 8, 0); ctx.restore(); }
      ctx.globalAlpha = 1; });
    ctx.restore();
    // centre
    ctx.fillStyle = t.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `300 ${r0 * 0.42}px ${DISP}`; ctx.fillText(big, cx, cy - r0 * 0.06);
    ctx.fillStyle = t.muted; ctx.font = `400 ${font}px ${MONO}`; ctx.fillText(bigLabel.toUpperCase(), cx, cy + r0 * 0.26);
    return (px, py) => { for (let i = hits.length - 1; i >= 0; i--) { const h2 = hits[i]; if (Math.hypot(px - h2.x, py - h2.y) <= 7) return { kind: 'event', ...h2 }; } const d = Math.hypot(px - cx, py - cy); if (d >= r0 - 6 && d <= r1 + 8) { let a = Math.atan2(py - cy, px - cx) + Math.PI / 2; if (a < 0) a += TAU; const ts = start + Math.round(a / TAU * 365) * DAY; const key = new Date(ts).toISOString().slice(0, 10); return { kind: 'day', date: key, row: byDay.get(key) }; } return null; };
  }
  Object.assign(window.V, { flow, strands, wheel });

  // ================= data for the page =================
  const theme = () => MXREC.theme();
  const medium = () => P().rmedium || 'music';
  const genreOf = (a) => { const A = M.ok('artists') ? dash.raw('artists') : null; return (A && A[a] && A[a].genre) || 'Other'; };

  function trainingFlow() {
    if (!M.ok('wk_sport_artists')) return null;
    const r = dash.data('wk_sport_artists').data;
    const sports = ['Run', 'Lift', 'Ride', 'Walk', 'Stairs', 'Row', 'Swim', 'HYROX', 'Other'].filter((s) => r.some((d) => d.cat === s));
    const byA = d3.rollups(r, (v) => d3.sum(v, (d) => +d.minutes), (d) => d.artist).sort((a, b) => b[1] - a[1]).slice(0, 16);
    const artists = byA.map((d) => d[0]); const aset = new Set(artists);
    const l1 = r.filter((d) => aset.has(d.artist)).map((d) => ({ a: d.cat, b: d.artist, v: +d.minutes }));
    const l2 = byA.map(([a, v]) => ({ a, b: genreOf(a), v }));
    const genres = d3.rollups(l2, (v) => d3.sum(v, (d) => d.v), (d) => d.b).sort((a, b) => b[1] - a[1]);
    const dom = new Map(artists.map((a) => [a, (l1.filter((l) => l.b === a).sort((p, q) => q.v - p.v)[0] || {}).a]));
    return { dom, cols: [{ title: 'Sport', nodes: sports.map((s) => ({ k: s, v: d3.sum(l1.filter((l) => l.a === s), (l) => l.v) || 1 })) }, { title: 'Artist', nodes: byA.map(([k, v]) => ({ k, v })) }, { title: 'Genre', nodes: genres.map(([k, v]) => ({ k, v })) }], links: [l1, l2], keys: sports, by: 'a', note: 'Minutes of each artist inside my workouts, by sport, and the genre they add up to. Hover a sport or an artist.' };
  }
  function musicFlow() {
    if (!M.ok('artist_by_year')) return null;
    const r = dash.data('artist_by_year').data;
    const years = [...new Set(r.map((d) => d.year))].sort();
    const byA = d3.rollups(r, (v) => d3.sum(v, (d) => +d.hours), (d) => d.artist).sort((a, b) => b[1] - a[1]).slice(0, 18);
    const artists = byA.map((d) => d[0]); const aset = new Set(artists);
    const l1 = r.filter((d) => aset.has(d.artist) && +d.hours > 0).map((d) => ({ a: d.year, b: d.artist, v: +d.hours }));
    const l2 = byA.map(([a, v]) => ({ a, b: genreOf(a), v }));
    const genres = d3.rollups(l2, (v) => d3.sum(v, (d) => d.v), (d) => d.b).sort((a, b) => b[1] - a[1]);
    return { cols: [{ title: 'Year', nodes: years.map((y) => ({ k: y, v: d3.sum(l1.filter((l) => l.a === y), (l) => l.v) || 0.1 })) }, { title: 'Artist', nodes: byA.map(([k, v]) => ({ k, v })) }, { title: 'Genre', nodes: genres.map(([k, v]) => ({ k, v })) }], links: [l1, l2], keys: genres.map((g) => g[0]), by: 'genre', note: 'Hours of my biggest artists by year, and the genres they belong to. Hover a year, an artist or a genre.' };
  }
  function strandData(md) {
    const yr = (d) => (d || '').slice(0, 4);
    if (md === 'music') {
      if (!M.ok('artists')) return null; const A = dash.raw('artists');
      const list = Object.entries(A).filter(([, a]) => a.rank && a.rank <= 700 && a.first).map(([k, a]) => ({ label: k, year: yr(a.first[0]), rank: a.rank, sub: `${fmt(a.plays)} plays · first ${M.day(a.first[0])}` }));
      return { list: list.sort((a, b) => a.rank - b.rank), order: 'bottom: all-time rank, biggest first', what: 'artists by the year I first played them' };
    }
    if (md === 'books') { const b = window.BK && BK(); if (!b) return null; const list = b.books.filter((x) => x.shelf === 'read' && x.date_read).map((x) => ({ label: x.title, year: yr(x.date_read), sub: `${x.author} · ${x.rating ? '★ ' + x.rating : 'unrated'} · ${M.day(x.date_read)}`, r: x.rating || 0 })); return { list: list.sort((a, b) => b.r - a.r || a.label.localeCompare(b.label)), order: 'bottom: my rating, best first', what: 'books by the year I finished them' }; }
    if (md === 'watch') { const m = window.WLMODEL; if (!m || m.status !== 'ok') return null; const list = m.watched.filter((w) => w.date && w.status === 'Finished').map((w) => ({ label: w.title, year: yr(w.date), sub: `${w.kind} · ${w.platform} · ${w.rating ? w.rating + '/10' : 'unrated'}`, r: w.rating || 0 })); return { list: list.sort((a, b) => b.r - a.r || a.label.localeCompare(b.label)), order: 'bottom: my rating, best first', what: 'titles by the year I finished them' }; }
    if (md === 'tv') { const t = M.get('tv'); if (!t) return null; const list = t.shows.filter((s) => s.first).map((s) => ({ label: s.show, year: yr(s.first), sub: `${s.hours} h · ${s.provider || ''} · first ${M.day(s.first)}`, r: s.hours })); return { list: list.sort((a, b) => b.r - a.r), order: 'bottom: hours watched, most first', what: 'shows by the year I started them' }; }
    return null;
  }
  function wheelData(md) {
    const R = MXREC.recordRows(md); if (!R || !R.rows.length) return null;
    const days = R.rows.map((r) => [r[0], r[1], r[2], r[3]]); const end = parse(days[days.length - 1][0]), start = end - 364 * DAY;
    const inWin = (d) => d && parse(d) >= start && parse(d) <= end;
    const win = days.filter((d) => inWin(d[0]));
    let events = [];
    if (md === 'music') { const mo = M.get('moments'); if (mo) events = mo.milestones.filter((m) => inWin(m.date)).map((m) => ({ date: m.date, label: `${m.track || m.artist || m.kind}`, kind: 'milestone' })); const byM = d3.rollups(win, (v) => v.sort((a, b) => b[1] - a[1])[0], (d) => d[0].slice(0, 7)); byM.forEach(([, top]) => events.push({ date: top[0], label: top[2], kind: 'top', sub: `${fmt(top[1])} min` })); }
    else if (md === 'books' || md === 'watch') events = win.map((d) => ({ date: d[0], label: d[3] || d[2], kind: 'item' }));
    else if (md === 'tv') { const t = M.get('tv'); if (t) events = t.shows.filter((s) => inWin(s.first)).map((s) => ({ date: s.first, label: `Started ${s.show}`, kind: 'milestone' })); const byM = d3.rollups(win, (v) => v.sort((a, b) => b[1] - a[1])[0], (d) => d[0].slice(0, 7)); byM.forEach(([, top]) => events.push({ date: top[0], label: top[2], kind: 'top', sub: `${fmt(top[1])} min` })); }
    const tot = d3.sum(win, (d) => d[1]);
    const big = R.unit === 'min' ? fmt(Math.round(tot / 60)) : fmt(Math.round(tot)); const bigLabel = R.unit === 'min' ? 'hours' : R.unit;
    return { days, events, big, bigLabel, unit: R.unit, what: R.what, from: new Date(start).toISOString().slice(0, 10), to: days[days.length - 1][0] };
  }
  window.MXW = { trainingFlow, musicFlow, strandData, wheelData };

  // ================= page draws =================
  function flowCard(name, data) {
    dash.draw(name, (box) => {
      const D = data(); if (!D) { box.replaceChildren(); box.textContent = 'Loading…'; return; }
      const H = Math.max(420, Math.min(680, 26 * Math.max(...D.cols.map((c) => c.nodes.length)) + 60));
      const { ctx, w, c } = M.canvas(box, H); const t = theme();
      const colorOf0 = M.palette(D.keys, 8);
      const colorOf = (l, g) => (D.by === 'a' ? colorOf0(g === 0 ? l.a : D.dom.get(l.a)) : colorOf0(g === 1 ? l.b : genreOf(l.b)));
      let hi = null, look = null;
      const paint = (lim) => { ctx.clearRect(0, 0, w, H); look = V.flow(ctx, 0, 0, w, H, D.cols, D.links, colorOf, t, { limit: lim, hi }); };
      M.once(name, 1600, (tt) => paint(tt));
      const tip = M.tip(box);
      c.addEventListener('mousemove', (e) => { const d = look && look(e.offsetX, e.offsetY); const k = d ? d.k : null; if (k !== hi) { hi = k; paint(1); } if (d) tip.show(e, d.k, [`${fmt(Math.round(d.v))} ${name === 'tr-flow' ? 'min' : 'h'}`]); else tip.hide(); });
      c.addEventListener('mouseleave', () => { tip.hide(); if (hi) { hi = null; paint(1); } });
      box.append(el('p', 'mx-note', D.note));
    });
  }
  flowCard('tr-flow', trainingFlow); flowCard('m-flow', musicFlow);

  dash.draw('r-strands', (box) => {
    const D = strandData(medium()); if (!D) { box.replaceChildren(); box.textContent = 'Loading…'; return; }
    const years = [...new Set(D.list.map((d) => d.year))].sort(); const groups = years.map((y) => ({ label: y, n: D.list.filter((d) => d.year === y).length })); groups.order = D.order;
    const items = D.list.map((d) => ({ ...d, g: years.indexOf(d.year) }));
    const H = Math.max(420, Math.min(640, box.clientWidth * 0.62)); const { ctx, w, c } = M.canvas(box, H); const t = theme();
    let hi = null, look = null;
    const paint = (lim) => { ctx.clearRect(0, 0, w, H); look = V.strands(ctx, 0, 0, w, H, groups, items, t, { limit: lim, hi }); };
    M.once('strands-' + medium(), 2200, (tt) => paint(tt));
    const tip = M.tip(box);
    c.addEventListener('mousemove', (e) => { const d = look && look(e.offsetX, e.offsetY); const i = d ? d.i : null; if (i !== hi) { hi = i; paint(1); } if (d) tip.show(e, d.label, [d.sub, `from ${d.year}`]); else tip.hide(); });
    c.addEventListener('mouseleave', () => { tip.hide(); if (hi != null) { hi = null; paint(1); } });
    box.append(el('p', 'mx-note', `Every thread is one of my ${D.what}; it hangs from the year at the top and lands in its place at the bottom (${D.order.replace('bottom: ', '')}). Hover the dots.`));
  });

  dash.draw('r-wheel', (box) => {
    const D = wheelData(medium()); if (!D) { box.replaceChildren(); box.textContent = 'Loading…'; return; }
    const H = Math.max(520, Math.min(820, box.clientWidth)); const { ctx, w, c } = M.canvas(box, H); const t = theme();
    const R = Math.min(w, H) / 2 - (w > 700 ? 135 : 110);
    let hi = null, look = null;
    const paint = (lim) => { ctx.clearRect(0, 0, w, H); look = V.wheel(ctx, w / 2, H / 2, R, D.days, D.events, t, { limit: lim, hi, big: D.big, bigLabel: `${D.bigLabel} · last 365 days`, unit: D.unit, font: w > 700 ? 10 : 9 }); };
    M.once('wheel-' + medium(), 2800, (tt) => paint(tt));
    const tip = M.tip(box);
    c.addEventListener('mousemove', (e) => { const d = look && look(e.offsetX, e.offsetY); const i = d && d.kind === 'event' ? d.i : null; if (i !== hi) { hi = i; paint(1); } if (d && d.kind === 'event') tip.show(e, d.e.label, [d.e.sub || '', M.day(d.e.date)].filter(Boolean)); else if (d && d.kind === 'day') tip.show(e, M.day(d.date), [d.row ? `${fmt(d.row[1])} ${D.unit} · ${d.row[2] || ''}` : 'nothing']); else tip.hide(); });
    c.addEventListener('mouseleave', () => { tip.hide(); if (hi != null) { hi = null; paint(1); } });
    box.append(el('p', 'mx-note', `${M.day(D.from)} to ${M.day(D.to)}, one bar per day (${D.unit}). The spikes are the moments: ${medium() === 'music' ? 'milestones in orange, each month\'s biggest day in white' : medium() === 'tv' ? 'shows I started in orange, each month\'s biggest day in white' : 'everything I finished'}.`));
  });
})();
