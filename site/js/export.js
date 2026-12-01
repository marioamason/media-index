/* Export any chart on the page as a card. Page-specific Studio templates (interactive: click to
   highlight, toggle rows off, edit the title), plus the Export button on every card. */
(() => {
  const { el, fmt } = M;
  const P = () => dash.params();
  const { def, opts } = ST;
  const SZ = ['4x5', '9x16', 'square', 'poster'];
  const rows = (id) => (dash.data(id).status === 'ok' ? dash.data(id).data : null);
  const N = (v) => (v === '' || v == null ? NaN : Number(v));
  const pace = (m) => { if (isNaN(m)) return '—'; let mm = Math.floor(m), ss = Math.round((m - mm) * 60); if (ss === 60) { mm++; ss = 0; } return `${mm}:${String(ss).padStart(2, '0')}`; };
  const SPORTN = { Run: 'runs', Lift: 'lifts', Ride: 'rides', Walk: 'walks', Stairs: 'stair sessions', Row: 'rows', Swim: 'swims', HYROX: 'HYROX sessions', Other: 'other sessions' };
  const vis = (o, list, keyOf) => list.filter((d) => !o.hide.has(keyOf(d)));
  const color = (K, o) => (r, i) => (o.hi ? (r.key === o.hi ? K.t.accent : K.t.ink) : i === 0 ? K.t.accent : K.t.ink);

  // ---------- card primitives (each registers hit regions for the interactive preview) ----------
  function head(K, o, kicker, title, sub, right) {
    const top = K.H > 1500 ? 280 : 130;
    K.corners(o.kicker || kicker, right || '', 'Media Index');
    const lines = K.wrap(o.title || title, K.W - K.m * 2, 64, 'NHG Display', 700, 2);
    lines.forEach((l, i) => K.text(l, K.m, top + i * 66, { size: 64, weight: 700, ls: -1.5, color: i ? K.t.muted : K.t.ink }));
    let y = top + lines.length * 66 - 20;
    const s = o.sub !== undefined && o.sub !== '' ? o.sub : sub;
    if (s) { K.wrap(s, K.W - K.m * 2, 26, 'PP Editorial New', 400, 2).forEach((l, i) => K.text(l, K.m, y + 36 + i * 32, { size: 26, family: 'PP Editorial New', style: 'italic', color: K.t.muted })); y += 46 + (s.length > 70 ? 32 : 0); }
    K.rule(K.m, y + 24, K.W - K.m, K.t.ink, 2);
    return y + 60;
  }
  const bottom = (K) => K.H - (K.H > 1500 ? 420 : 110);
  function hbars(K, o, x, y, w, list, { max, rowH = 66, labelW, big = 28, col } = {}) {
    const lw = labelW ?? Math.round(w * 0.36), vw = 170;
    const m = max ?? (d3.max(list, (r) => Math.max(r.v, r.ghost || 0)) || 1);
    const c = col || color(K, o);
    list.forEach((r, i) => {
      const yy = y + i * rowH;
      K.hit(r.key, x, yy, w, rowH, r.tip || `${r.label}: ${r.display}`);
      K.text(K.clip(r.label, lw - 14, big, 'NHG Display', 500), x, yy + big, { size: big, weight: 500, color: o.hi === r.key ? K.t.accent : K.t.ink });
      if (r.sub) K.label(r.sub, x, yy + big + 24, 'left', K.t.muted, 16);
      const bx = x + lw, bw = w - lw - vw;
      K.ctx.fillStyle = K.t.line; K.ctx.fillRect(bx, yy + 8, bw, 14);
      K.ctx.fillStyle = c(r, i); K.ctx.fillRect(bx, yy + 8, bw * Math.min(1, r.v / m), 14);
      if (r.ghost != null) { K.ctx.fillStyle = K.t.ink; K.ctx.fillRect(bx + bw * Math.min(1, r.ghost / m) - 2, yy + 1, 4, 28); }
      K.text(r.display, x + w, yy + big, { size: big * 0.9, weight: 700, align: 'right' });
      if (r.note) K.label(r.note, x + w, yy + big + 24, 'right', K.t.muted, 16);
    });
    return y + list.length * rowH;
  }
  function vbars(K, o, x, y, w, h, data, parts, { label = (d) => d.k, yFmt = fmt } = {}) {
    const totals = data.map((d) => d3.sum(parts, (p) => p.v(d) || 0)); const max = d3.max(totals) || 1;
    const bw = w / data.length, base = y + h - 30;
    [0, 0.5, 1].forEach((f) => { const yy = base - (h - 40) * f; K.rule(x, yy, x + w, K.t.line, 1); K.label(yFmt(Math.round(max * f)), x - 8, yy + 6, 'right', K.t.muted, 14); });
    data.forEach((d, i) => {
      let acc = 0; const hi = o.hi === d.k;
      K.hit(d.k, x + i * bw, y, bw, h, d.tip || `${label(d, i) || d.k}: ${yFmt(Math.round(totals[i]))}`);
      if (hi) { K.ctx.fillStyle = K.t.ink; K.ctx.globalAlpha = 0.08; K.ctx.fillRect(x + i * bw, y, bw, h - 30); K.ctx.globalAlpha = 1; }
      parts.forEach((p) => { const v = p.v(d) || 0; if (v <= 0) return; const hh = (h - 40) * v / max; K.ctx.fillStyle = hi && parts.length === 1 ? K.t.accent : p.c; K.ctx.fillRect(x + i * bw + bw * 0.12, base - acc - hh, bw * 0.76, hh); acc += hh; });
      if (hi) K.label(yFmt(Math.round(totals[i])), x + i * bw + bw / 2, base - acc - 10, 'center', K.t.ink, 14);
    });
    let last = -1e9; data.forEach((d, i) => { const l = label(d, i); if (!l) return; const cx = x + i * bw + bw / 2; if (cx - last < 46) return; K.label(l, cx, base + 22, 'center', K.t.muted, 14); last = cx; });
    return base + 30;
  }
  function line(K, o, x, y, w, h, pts, { yFmt = (v) => v, label = () => '' } = {}) {
    const xs = d3.scalePoint(pts.map((p, i) => i), [x + 60, x + w]); const ymax = d3.max(pts, (p) => p.y) || 1;
    const ys = d3.scaleLinear([0, ymax], [y + h - 30, y + 10]).nice();
    ys.ticks(4).forEach((v) => { K.rule(x + 60, ys(v), x + w, K.t.line, 1); K.label(yFmt(v), x + 50, ys(v) + 6, 'right', K.t.muted, 14); });
    K.ctx.strokeStyle = K.t.accent; K.ctx.lineWidth = 4; K.ctx.lineJoin = 'round'; K.ctx.beginPath();
    pts.forEach((p, i) => (i ? K.ctx.lineTo(xs(i), ys(p.y)) : K.ctx.moveTo(xs(i), ys(p.y)))); K.ctx.stroke();
    pts.forEach((p, i) => { const l = label(p, i); if (l) K.label(l, xs(i), y + h - 6, 'center', K.t.muted, 14); K.hit(p.key, xs(i) - xs.step() / 2, y, xs.step(), h, `${p.name}: ${yFmt(p.y)}`); });
    const peak = o.hi && pts.some((p) => p.key === o.hi) ? pts.findIndex((p) => p.key === o.hi) : d3.maxIndex(pts, (p) => p.y);
    K.dot(xs(peak), ys(pts[peak].y), 9); K.label(`${pts[peak].name} · ${yFmt(pts[peak].y)}`, xs(peak), ys(pts[peak].y) - 18, peak > pts.length * 0.7 ? 'right' : 'left', K.t.ink, 15);
    return y + h;
  }
  function heat(K, o, x, y, w, cells) {
    const cw = (w - 50) / 24, ch = Math.min(cw, 54); const max = d3.max(cells, (c) => c.v) || 1;
    ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].forEach((d, i) => K.label(d, x + 42, y + i * ch + ch * 0.65, 'right', K.t.muted, 13));
    const col = d3.interpolateRgb(K.t.raised, K.t.accent);
    cells.forEach((c) => { const k = `${c.dow}-${c.hr}`; K.ctx.fillStyle = o.hi === k ? K.t.ink : col(Math.sqrt(c.v / max)); K.ctx.fillRect(x + 50 + c.hr * cw + 1, y + c.dow * ch + 1, cw - 2, ch - 2); K.hit(k, x + 50 + c.hr * cw, y + c.dow * ch, cw, ch, `${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][c.dow]} ${c.hr}:00 · ${fmt(c.v)} h`); });
    [0, 6, 12, 18].forEach((h) => K.label(h === 0 ? '12A' : h === 12 ? '12P' : h < 12 ? h + 'A' : (h - 12) + 'P', x + 50 + h * cw + cw / 2, y + 7 * ch + 22, 'center', K.t.muted, 13));
    return y + 7 * ch + 30;
  }
  function list(K, o, x, y, w, items, { rowH = 66, size = 28 } = {}) {
    items.forEach((it, i) => {
      const yy = y + i * rowH; K.rule(x, yy, x + w, K.t.line, 1);
      K.hit(it.key, x, yy, w, rowH, it.tip || `${it.a}${it.v ? ' · ' + it.v : ''}`);
      const hi = o.hi === it.key;
      K.label(it.n ?? String(i + 1).padStart(2, '0'), x, yy + size + 8, 'left', hi || (!o.hi && i === 0) ? K.t.accent : K.t.muted, 18);
      const vw = it.v ? K.width(it.v, 20, 'Gail Rock') + 20 : 0;
      K.text(K.clip(it.a, w - 60 - vw, size, 'NHG Display', 500), x + 56, yy + size + 8, { size, weight: 500, color: hi ? K.t.accent : K.t.ink });
      if (it.b) K.label(K.clip(it.b, w - 60 - vw, 15, 'Gail Rock'), x + 56, yy + size + 30, 'left', K.t.muted, 15);
      if (it.v) K.text(it.v, x + w, yy + size + 8, { size: 20, family: 'Gail Rock', color: K.t.muted, align: 'right' });
    });
    return y + items.length * rowH;
  }
  function tiles(K, o, x, y, w, items, cols = 3, { big = 64 } = {}) {
    const cw = w / cols, rh = big + 90;
    items.forEach(([l, v, s], i) => {
      const cx = x + (i % cols) * cw, cy = y + Math.floor(i / cols) * rh;
      K.rule(cx, cy, cx + cw - 16, K.t.line, 1); K.label(l, cx, cy + 30, 'left', K.t.muted, 16);
      const sz = K.fit(String(v), cw - 24, 'NHG Display', 300, big, 26);
      K.text(v, cx - 2, cy + 36 + sz, { size: sz, weight: 300, ls: -sz * 0.03 });
      if (s) K.label(K.clip(s, cw - 20, 15, 'Gail Rock'), cx, cy + big + 74, 'left', K.t.muted, 15);
      K.hit(`t-${i}`, cx, cy, cw, rh, `${l}: ${v}${s ? ' · ' + s : ''}`);
    });
    return y + Math.ceil(items.length / cols) * rh;
  }
  function dotgrid(K, o, x, y, w, artists, years, val) {
    const lw = Math.min(w * 0.4, (d3.max(artists, (a) => K.width(a, 24, "NHG Display", 500)) || 0) + 24);
    const cw = (w - lw) / years.length, rh = Math.min(cw, 58); const max = d3.max(artists, (a) => d3.max(years, (yv) => val(a, yv))) || 1;
    const rs = d3.scaleSqrt([0, max], [0, Math.min(cw, rh) / 2 - 2]);
    artists.forEach((a, i) => {
      const cy = y + i * rh + rh / 2; const hi = o.hi === a;
      K.text(K.clip(a, lw - 20, 24, 'NHG Display', 500), x, cy + 8, { size: 24, weight: 500, color: hi ? K.t.accent : K.t.ink }); K.rule(x + lw, cy, x + w, K.t.line, 1);
      K.hit(a, x, cy - rh / 2, w, rh, `${a}: ${fmt(Math.round(d3.sum(years, (yv) => val(a, yv))))} h all time`);
      const peak = d3.maxIndex(years, (yv) => val(a, yv));
      years.forEach((yv, j) => { const v = val(a, yv); if (v > 0) K.dot(x + lw + j * cw + cw / 2, cy, rs(v), j === peak || hi ? K.t.accent : K.t.ink); });
    });
    years.forEach((yv, j) => { if (years.length <= 8 || j % 2 === 0) K.label(String(yv).slice(2), x + lw + j * cw + cw / 2, y + artists.length * rh + 24, 'center', K.t.muted, 14); });
    return y + artists.length * rh + 36;
  }
  function legend(K, x, y, items) { let xx = x; items.forEach(([l, c]) => { K.ctx.fillStyle = c; K.ctx.fillRect(xx, y - 13, 14, 14); K.label(l, xx + 22, y, 'left', K.t.muted, 15); xx += K.width(l.toUpperCase(), 15, 'Gail Rock') * 1.1 + 52; }); return y + 30; }
  function scatter(K, o, x, y, w, h, pts, { xLabel, yLabel, xFmt = String, yFmt = String, quad = [] } = {}) {
    const xs = d3.scaleLinear(d3.extent(pts, (p) => p.x), [x + 50, x + w - 10]).nice(), ys = d3.scaleLinear(d3.extent(pts, (p) => p.y), [y + h - 40, y + 10]).nice();
    ys.ticks(4).forEach((v) => { K.rule(x + 50, ys(v), x + w, K.t.line, 1); K.label(yFmt(v), x + 40, ys(v) + 5, 'right', K.t.muted, 13); });
    xs.ticks(5).forEach((v) => K.label(xFmt(v), xs(v), y + h - 14, 'center', K.t.muted, 13));
    pts.forEach((p) => { const hi = o.hi === p.key; K.ctx.globalAlpha = hi ? 1 : 0.6; K.dot(xs(p.x), ys(p.y), hi ? 11 : p.r || 6, hi || p.accent ? K.t.accent : K.t.ink); K.ctx.globalAlpha = 1; K.hit(p.key, xs(p.x) - 10, ys(p.y) - 10, 20, 20, p.tip || p.key); if (hi) K.label(p.key, xs(p.x) + 16, ys(p.y) + 5, xs(p.x) > x + w * 0.65 ? 'right' : 'left', K.t.ink, 15); });
    quad.forEach(([t, px, py, al]) => K.label(t, px, py, al, K.t.muted, 13));
    K.label(xLabel, x + w, y + h + 12, 'right', K.t.muted, 13); K.label(yLabel, x + 50, y - 4, 'left', K.t.muted, 13);
    return y + h + 20;
  }

  const sportCtl = ['sport', 'Sport', opts.sportsOpt, 'Run'];
  const rangeCtl = ['range', 'Range', opts.rangesOpt, '6m'];
  const mediumCtl = ['medium', 'Medium', opts.mediumOpt, 'music'];
  const T = (o) => def({ sizes: SZ, pal: 'warm', interactive: true, ...o });
  const W2 = (K) => K.W - K.m * 2;

  // ================= TRAINING =================
  T({ id: 'tr-artists', name: 'Artists this sport pulls in', group: 'Training', controls: [sportCtl], async render(K, o) {
    const r = rows('wk_sport_artists'); if (!r) return; const L = vis(o, r.filter((d) => d.cat === o.sport), (d) => d.artist).slice(0, 10); if (!L.length) return;
    K.ground(); const y = head(K, o, `Training · ${o.sport}`, `Artists my ${SPORTN[o.sport]} pull in`, 'Share of plays during this sport. The tick is the artist\'s share of everything I play.', `${L.length} artists`);
    const max = d3.max(L, (d) => Math.max(N(d.share_pct), N(d.overall_pct)));
    hbars(K, o, K.m, y, W2(K), L.map((d) => { const lift = N(d.lift); return { key: d.artist, label: d.artist, sub: `${fmt(N(d.plays))} plays`, v: N(d.share_pct), ghost: N(d.overall_pct), display: N(d.share_pct) + '%', note: isNaN(lift) ? 'only here' : `${lift.toFixed(1)}× usual`, tip: `${d.artist}: ${N(d.share_pct)}% of plays here, ${N(d.overall_pct)}% everywhere` }; }), { max, rowH: Math.min(72, (bottom(K) - y) / L.length) });
    await K.finish(); } });
  T({ id: 'tr-genre', name: 'Genre mix vs everyday', group: 'Training', controls: [sportCtl], async render(K, o) {
    const r = rows('wk_sport_genre'); if (!r) return; const L = vis(o, r.filter((d) => d.cat === o.sport).sort((a, b) => N(b.pct) - N(a.pct)), (d) => d.genre).slice(0, 9); if (!L.length) return;
    K.ground(); const y = head(K, o, `Training · ${o.sport}`, `What my ${SPORTN[o.sport]} sound like`, 'Genre share of plays during this sport. The tick is the genre\'s share of all my listening.');
    hbars(K, o, K.m, y, W2(K), L.map((d) => ({ key: d.genre, label: d.genre, v: N(d.pct), ghost: N(d.overall_pct), display: N(d.pct) + '%', note: `everyday ${N(d.overall_pct)}%` })), { max: d3.max(L, (d) => Math.max(N(d.pct), N(d.overall_pct))), rowH: Math.min(78, (bottom(K) - y) / L.length), big: 32 });
    await K.finish(); } });
  T({ id: 'tr-phase', name: 'Warm-up, middle, finish', group: 'Training', controls: [sportCtl], async render(K, o) {
    const r = rows('wk_phase'); if (!r) return; const ph = ['Warm-up', 'Middle', 'Finish'].map((p) => r.find((d) => d.cat === o.sport && d.phase === p)).filter(Boolean); if (!ph.length) return;
    K.ground(); let y = head(K, o, `Training · ${o.sport}`, 'Warm-up, middle, finish', 'First 15%, middle, and last 15% of each session.');
    const colH = (bottom(K) - y) / ph.length;
    ph.forEach((p, i) => { const yy = y + i * colH; K.rule(K.m, yy, K.W - K.m, K.t.ink, 2); K.label(p.phase, K.m, yy + 34, 'left', K.t.accent);
      const sz = K.fit(p.top_artist.toUpperCase(), W2(K), 'NHG Display', 900, 84, 36); K.text(p.top_artist.toUpperCase(), K.m - 3, yy + 34 + sz, { size: sz, weight: 900, ls: -sz * 0.02 });
      K.text(K.clip(`Most played: ${p.top_song}`, W2(K), 24, 'NHG Display', 500), K.m, yy + 34 + sz + 40, { size: 24, weight: 500 });
      K.label(`${p.top_genre || 'mixed'} · ${fmt(N(p.plays))} plays · skips ${N(p.skip_rate)}%`, K.m, yy + 34 + sz + 72, 'left', K.t.muted, 16);
      K.hit(p.phase, K.m, yy, W2(K), colH, `${p.phase}: ${p.top_artist}, ${p.top_song}`); });
    await K.finish(); } });
  T({ id: 'tr-skipmin', name: 'Skip rate by minute in', group: 'Training', controls: [sportCtl], async render(K, o) {
    const r = rows('wk_skip_by_minute'); if (!r) return; const L = r.filter((d) => d.cat === o.sport).sort((a, b) => N(a.bin) - N(b.bin)); if (L.length < 2) return;
    K.ground(); const y = head(K, o, `Training · ${o.sport}`, 'When I start skipping', 'Share of songs skipped, by minute into the session. Five-minute steps.');
    line(K, o, K.m, y + 10, W2(K), Math.min(620, bottom(K) - y - 20), L.map((d) => ({ key: d.bin, name: `${d.bin}–${N(d.bin) + 5} min`, y: N(d.skip_rate) })), { yFmt: (v) => v + '%', label: (p, i) => (N(p.key) % 30 === 0 ? p.key + '\'' : '') });
    await K.finish(); } });
  T({ id: 'tr-mode', name: 'What I trained to, by year', group: 'Training', controls: [sportCtl], async render(K, o) {
    const r = rows('wk_mode_year'); if (!r) return; const L = r.filter((d) => d.cat === o.sport); const years = [...new Set(L.map((d) => d.year))].sort(); if (!years.length) return;
    const MODES = ['Music', 'Some music', 'Watching', 'Quiet']; const cols = [K.t.accent, K.t.ink, K.t.muted, K.t.dim];
    const data = years.map((yv) => { const d = { k: yv }; MODES.forEach((m) => { d[m] = d3.sum(L.filter((x) => x.year === yv && x.mode === m), (x) => N(x.workouts)); }); d.tip = `${yv}: ` + MODES.map((m) => `${d[m]} ${m.toLowerCase()}`).join(', '); return d; });
    K.ground(); let y = head(K, o, `Training · ${o.sport}`, `What my ${SPORTN[o.sport]} ran on`, 'Sessions per year by what was playing: music for half the session or more, some music, the TV app, or nothing logged.');
    y = legend(K, K.m, y + 6, MODES.map((m, i) => [m, cols[i]]));
    vbars(K, o, K.m + 40, y + 10, W2(K) - 40, Math.min(560, bottom(K) - y - 20), data, MODES.map((m, i) => ({ v: (d) => d[m], c: cols[i] })));
    await K.finish(); } });
  T({ id: 'tr-years', name: 'Go-to artist each year', group: 'Training', controls: [sportCtl], async render(K, o) {
    const r = rows('wk_sport_year'); if (!r) return; const L = vis(o, r.filter((d) => d.cat === o.sport && d.top_artist).sort((a, b) => N(b.year) - N(a.year)), (d) => d.year); if (!L.length) return;
    K.ground(); const y = head(K, o, `Training · ${o.sport}`, `My ${o.sport.toLowerCase()} artist, year by year`, 'The most-played artist during this sport each year.');
    list(K, o, K.m, y, W2(K), L.map((d) => ({ key: d.year, n: d.year, a: d.top_artist, b: `${d.top_genre || ''} · ${fmt(N(d.music_hours))} music hours · ${fmt(N(d.workouts))} sessions`, v: `skips ${N(d.skip_rate).toFixed(0)}%` })), { rowH: Math.min(80, (bottom(K) - y) / L.length), size: 34 });
    await K.finish(); } });
  T({ id: 'tr-songs', name: 'Openers and most played', group: 'Training', controls: [sportCtl], async render(K, o) {
    const s = rows('wk_sport_songs'), op = rows('wk_openers'); if (!s || !op) return;
    const S = vis(o, s.filter((d) => d.cat === o.sport), (d) => 's' + d.rid).slice(0, 7), O = vis(o, op.filter((d) => d.cat === o.sport), (d) => 'o' + d.rid).slice(0, 5);
    K.ground(); let y = head(K, o, `Training · ${o.sport}`, `The ${o.sport.toLowerCase()} rotation`, 'What I open with, and what comes back most.');
    K.label('Openers · first song of a session', K.m, y); y = list(K, o, K.m, y + 14, W2(K), O.map((d) => ({ key: 'o' + d.rid, a: d.track, b: d.artist, v: `${d.times}×` })), { rowH: 62, size: 26 });
    K.label('Most played during ' + SPORTN[o.sport], K.m, y + 40); list(K, o, K.m, y + 54, W2(K), S.map((d) => ({ key: 's' + d.rid, a: d.track, b: d.artist, v: `${d.plays} plays · ${d.workouts} sessions` })), { rowH: Math.min(66, (bottom(K) - y - 60) / Math.max(1, S.length)), size: 26 });
    await K.finish(); } });
  T({ id: 'tr-pace', name: 'Run pace with and without music', group: 'Training', pal: 'ink', controls: [], async render(K, o) {
    const r = rows('wk_run_pace_by_music'), g = rows('wk_run_pace_by_genre'); if (!r || !g) return;
    K.ground(); let y = head(K, o, 'Training · Run', 'Pace, with and without music', 'Median moving pace per mile. Runs under half a mile and treadmill-looking paces left out.');
    y = hbars(K, o, K.m, y, W2(K), vis(o, r, (d) => d.band).map((d) => ({ key: d.band, label: d.band, sub: `${d.runs} runs · median ${(+d.median_miles).toFixed(1)} mi`, v: N(d.median_pace), display: `${pace(N(d.median_pace))} /mi` })), { rowH: 80, big: 32, max: d3.max(r, (d) => N(d.median_pace)) });
    K.label('By the run\'s main genre', K.m, y + 44);
    hbars(K, o, K.m, y + 60, W2(K), vis(o, g, (d) => d.top_genre).map((d) => ({ key: d.top_genre, label: d.top_genre, sub: `${d.runs} runs`, v: N(d.median_pace), display: `${pace(N(d.median_pace))} /mi` })), { rowH: Math.min(72, (bottom(K) - y - 70) / Math.max(1, g.length)), big: 28, max: d3.max(g, (d) => N(d.median_pace)) });
    await K.finish(); } });

  // ================= MUSIC =================
  T({ id: 'mu-when', name: 'When I listen', group: 'Music', controls: [rangeCtl], async render(K, o) {
    const R = M.get('ranges'); if (!R) return; const r = R[o.range];
    K.ground(); let y = head(K, o, 'Music · ' + r.label, 'When I listen', `${fmt(r.totals.mins)} minutes, ${M.day(r.from)} to ${M.day(r.to)}.`, r.label);
    const R0 = Math.min(W2(K) * 0.42, (bottom(K) - y) * 0.36); const hi = o.hi && o.hi.startsWith('h') ? +o.hi.slice(1) : d3.maxIndex(r.clock);
    V.clock(K.ctx, K.W / 2, y + R0 + 30, R0, r.clock, K.t, { hi, font: 18 });
    r.clock.forEach((v, h) => { const a0 = -Math.PI / 2 + (h / 24) * Math.PI * 2, a1 = a0 + Math.PI / 12, mid = (a0 + a1) / 2; K.hit('h' + h, K.W / 2 + Math.cos(mid) * R0 * 0.66 - 18, y + R0 + 30 + Math.sin(mid) * R0 * 0.66 - 18, 36, 36, `${h}:00 · ${fmt(v)} min`); });
    K.label(`Peak hour ${hi === 0 ? '12 AM' : hi < 12 ? hi + ' AM' : hi === 12 ? '12 PM' : (hi - 12) + ' PM'} · ${fmt(r.clock[hi])} min`, K.W / 2, y + R0 * 2 + 90, 'center', K.t.ink);
    y = y + R0 * 2 + 120; const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    vbars(K, o, K.m + 40, y, W2(K) - 40, Math.min(300, bottom(K) - y), r.week.map((v, i) => ({ k: days[i], v })), [{ v: (d) => d.v, c: K.t.ink }], { yFmt: M.compact });
    await K.finish(); } });
  T({ id: 'mu-genres', name: 'Genre share', group: 'Music', controls: [rangeCtl], async render(K, o) {
    const R = M.get('ranges'); if (!R) return; const r = R[o.range]; const L = vis(o, r.genres, (d) => d.genre).slice(0, 10);
    K.ground(); const y = head(K, o, 'Music · ' + r.label, 'What I actually listen to', 'Share of minutes by genre, from my library\'s tags.', r.label);
    hbars(K, o, K.m, y, W2(K), L.map((d) => ({ key: d.genre, label: d.genre, v: d.pct, display: d.pct + '%', note: `${fmt(d.mins)} min` })), { rowH: Math.min(76, (bottom(K) - y) / L.length), big: 30 });
    await K.finish(); } });
  T({ id: 'mu-compare', name: 'Year against year', group: 'Music', controls: [['ya', 'Year', opts.yearsOpt, null], ['yb', 'Against', opts.yearsOpt, null]], async render(K, o) {
    const mo = M.get('moments'); if (!mo) return; const A = mo.years[o.ya], B = mo.years[o.yb]; if (!A || !B) return;
    K.ground(); const y = head(K, o, 'Music', `${o.ya} against ${o.yb}`, `${fmt(Math.round(A.mins / 60))} hours against ${fmt(Math.round(B.mins / 60))}. Dots mark artists in both top tens.`);
    const half = (W2(K) - 30) / 2; const both = new Set(A.artists.slice(0, 10).map((a) => a[0])).intersection ? null : null;
    const inB = new Set(B.artists.slice(0, 10).map((a) => a[0])), inA = new Set(A.artists.slice(0, 10).map((a) => a[0]));
    [[o.ya, A, inB, 0], [o.yb, B, inA, 1]].forEach(([yv, Y, other, c]) => { const x = K.m + c * (half + 30); K.label(yv, x, y);
      list(K, o, x, y + 14, half, Y.artists.slice(0, 10).map((a) => ({ key: `${yv}-${a[0]}`, n: (other.has(a[0]) ? '●' : '') + String(Y.artists.indexOf(a) + 1).padStart(2, ' '), a: a[0], v: fmt(a[1]) })), { rowH: Math.min(62, (bottom(K) - y - 20) / 10), size: 24 }); });
    await K.finish(); } });
  T({ id: 'mu-miles', name: 'Milestones', group: 'Music', pal: 'ink', controls: [], async render(K, o) {
    const mo = M.get('moments'); if (!mo) return; const L = vis(o, mo.milestones, (m) => m.date + m.kind + m.n);
    K.ground(); const y = head(K, o, 'Music', 'Milestones', 'Every play counted, first plays of my biggest artists, and the hour marks.');
    const rowH = Math.min(58, (bottom(K) - y) / L.length);
    L.forEach((m, i) => { const yy = y + i * rowH; const what = m.kind === 'play' ? (m.n === 1 ? 'First play' : `Play #${fmt(m.n)}`) : m.kind === 'hours' ? `Hour ${fmt(m.n)}` : `First play of my #${m.n}`;
      K.dot(K.m + 6, yy + 18, 6, m.kind === 'hours' ? K.t.accent : m.kind === 'first' ? K.t.muted : K.t.ink); K.label(m.date.replace(/-/g, '.'), K.m + 24, yy + 24, 'left', K.t.muted, 15);
      K.text(what, K.m + 190, yy + 26, { size: 24, weight: 700, color: o.hi === m.date + m.kind + m.n ? K.t.accent : K.t.ink }); K.text(K.clip(`${m.track} — ${m.artist}`, W2(K) - 190 - K.width(what, 24, 'NHG Display', 700) - 20, 18, 'PP Editorial New'), K.m + 190 + K.width(what, 24, 'NHG Display', 700) + 16, yy + 26, { size: 18, family: 'PP Editorial New', style: 'italic', color: K.t.muted });
      K.hit(m.date + m.kind + m.n, K.m, yy, W2(K), rowH, `${what}: ${m.track} — ${m.artist}`); });
    await K.finish(); } });
  T({ id: 'mu-artist', name: 'Artist file', group: 'Music', pal: 'ink', controls: [['artist', 'Artist', opts.topArtistsOpt, null]], async render(K, o) {
    const A = M.ok('artists') ? dash.raw('artists') : null; const a = A && A[o.artist]; if (!a) return;
    K.ground(); let y = head(K, o, `Artist file · #${a.rank} all time`, o.artist, `${a.genre || 'Mixed'}. First play ${M.day(a.first[0])}, ${a.first[1]}.`);
    y = tiles(K, o, K.m, y, W2(K), [['Plays', fmt(a.plays)], ['Hours', fmt(Math.round(a.mins / 60))], ['Share', a.share + '%'], ['Songs', fmt(a.songs)], ['Peak month', M.mon(a.peak_month[0])], ['Skip rate', a.skip + '%']], 3, { big: 48 });
    K.label('Minutes by year', K.m, y + 36);
    y = vbars(K, o, K.m + 40, y + 46, W2(K) - 40, Math.min(260, (bottom(K) - y) * 0.35), a.years.map(([yv, m, rk]) => ({ k: String(yv), v: m, tip: `${yv}: ${fmt(m)} min${rk ? ', #' + rk : ''}` })), [{ v: (d) => d.v, c: K.t.ink }], { yFmt: M.compact });
    K.label('Top songs', K.m, y + 36);
    list(K, o, K.m, y + 50, W2(K), vis(o, a.tracks, (t) => t[0]).slice(0, 6).map(([t, p, m]) => ({ key: t, a: t, v: `${fmt(p)} plays` })), { rowH: Math.min(58, (bottom(K) - y - 60) / 6), size: 26 });
    await K.finish(); } });

  // ================= RECORD =================
  T({ id: 'rc-clock', name: 'Around the clock', group: 'Record', controls: [['medium', 'Medium', () => [['music', 'Music'], ['tv', 'Apple TV']], 'music']], async render(K, o) {
    const src = o.medium === 'music' ? (M.get('views') || {}).clock_artists?.life : (M.get('tv') || {}).clock?.map((h) => ({ hour: h.hour, mins: h.mins, artists: h.shows })); if (!src) return;
    const three = src[3];
    K.ground(); let y = head(K, o, 'Record · ' + (o.medium === 'music' ? 'Music' : 'Apple TV'), `My 3 AM ${o.medium === 'music' ? 'artist' : 'show'} is ${three.artists[0] ? three.artists[0][0] : 'nobody'}`, 'The top pick for every hour of the day, all time.');
    const R0 = Math.min(W2(K) * 0.3, (bottom(K) - y) * 0.25); const vals = src.map((h) => h.mins); const hi = o.hi ? +o.hi : 3;
    V.clock(K.ctx, K.m + R0 + 10, y + R0 + 24, R0, vals, K.t, { hi, font: 16 });
    const lx = K.m + R0 * 2 + 60, lw = K.W - K.m - lx; K.label('Hour · top pick', lx, y + 10);
    const show = [0, 3, 6, 9, 12, 15, 18, 21]; const rh = Math.min(50, (R0 * 2) / show.length);
    show.forEach((h, i) => { const r = src[h]; const yy = y + 24 + i * rh; K.label(`${h === 0 ? 12 : h > 12 ? h - 12 : h}${h < 12 ? 'A' : 'P'}`, lx, yy + 22, 'left', h === hi ? K.t.accent : K.t.muted, 16); K.text(K.clip(r.artists[0] ? r.artists[0][0] : '—', lw - 60, 22, 'NHG Display', 500), lx + 50, yy + 22, { size: 22, weight: 500, color: h === hi ? K.t.accent : K.t.ink }); });
    src.forEach((r, h) => { const a0 = -Math.PI / 2 + (h / 24) * Math.PI * 2 + Math.PI / 24; K.hit(String(h), K.m + R0 + 10 + Math.cos(a0) * R0 * 0.66 - 16, y + R0 + 24 + Math.sin(a0) * R0 * 0.66 - 16, 32, 32, `${h}:00 · ${r.artists[0] ? r.artists[0][0] : '—'} · ${fmt(r.mins)} min`); });
    y = y + R0 * 2 + 70; K.rule(K.m, y, K.W - K.m, K.t.ink, 2);
    const sel = src[hi]; K.label(`${hi === 0 ? '12 AM' : hi < 12 ? hi + ' AM' : hi === 12 ? '12 PM' : (hi - 12) + ' PM'} · ${fmt(sel.mins)} minutes`, K.m, y + 34, 'left', K.t.accent);
    sel.artists.slice(0, 3).forEach(([a, m], i) => { const sz = i ? 34 : K.fit(a.toUpperCase(), W2(K), 'NHG Display', 900, 80, 30); K.text(i ? a : a.toUpperCase(), K.m, y + 54 + (i ? 80 + (i - 1) * 42 + sz : sz), { size: sz, weight: i ? 500 : 900, color: i ? K.t.ink : K.t.ink }); K.label(`${fmt(m)} min`, K.W - K.m, y + 54 + (i ? 80 + (i - 1) * 42 + sz : sz), 'right', K.t.muted, 16); });
    await K.finish(); } });
  T({ id: 'rc-love', name: 'Love / hate', group: 'Record', controls: [], async render(K, o) {
    if (!M.ok('tracks')) return; const Tt = dash.raw('tracks').filter((t) => t.plays >= 20);
    K.ground(); const y = head(K, o, 'Record · Music', 'Love / hate', 'Every song with 20+ plays: how often I play it against how often I skip it. Orange is loved.');
    const h = Math.min(760, bottom(K) - y - 40);
    scatter(K, o, K.m, y + 20, W2(K), h, Tt.map((t) => ({ key: `${t.t} — ${t.a}`, x: Math.log10(t.plays), y: t.skip, r: 5, accent: t.skip < 8 && t.plays > 150, tip: `${t.t} — ${t.a}: ${fmt(t.plays)} plays, skipped ${t.skip}%` })), { xLabel: 'plays (log)', yLabel: 'skipped', xFmt: (v) => fmt(Math.round(Math.pow(10, v))), yFmt: (v) => v + '%', quad: [['LOVED', K.W - K.m, y + h - 10, 'right'], ['SKIP BAIT', K.m + 60, y + 36, 'left'], ['WORN OUT', K.W - K.m, y + 36, 'right']] });
    await K.finish(); } });
  // the race as a film: running totals month by month, bars sliding into rank
  const MEDN = { music: 'Music', tv: 'Apple TV', books: 'Books', watch: 'Watch log' };
  async function raceFrame(K, o) {
    const F = MXREC.raceFrames(o.medium); if (!F || !F.months.length) return;
    const months = F.months, n = months.length;
    if (!F.cum) { const run = new Map(F.series.map((s) => [s.k, 0])); F.cum = months.map((m) => { F.series.forEach((s) => run.set(s.k, run.get(s.k) + (s.m.get(m) || 0))); return new Map(run); }); F.ranks = F.cum.map((c) => new Map([...c.entries()].sort((a, b) => b[1] - a[1]).map((e, i) => [e[0], i]))); }
    const tau = o.t * (n - 1), i = Math.min(n - 1, Math.floor(tau)), j = Math.min(n - 1, i + 1), f = tau - i;
    const val = (k) => F.cum[i].get(k) * (1 - f) + F.cum[j].get(k) * f;
    const SHOW = 10; const pos = (k) => Math.min(SHOW + 1, F.ranks[i].get(k)) * (1 - f) + Math.min(SHOW + 1, F.ranks[j].get(k)) * f;
    const keys = [...F.cum[j].keys()].filter((k) => !o.hide.has(k)).sort((a, b) => val(b) - val(a)); const top = keys.slice(0, SHOW + 2);
    const finalKeys = [...F.cum[n - 1].entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]).slice(0, 12); const col = ST.colorFor(finalKeys, K.t);
    const unit = F.unit, div = F.div;
    K.ground(); const y = head(K, o, 'Record · ' + MEDN[o.medium], 'The Race', `Running ${unit} by ${(MXREC.recordRows(o.medium) || {}).what || 'name'}, ${months[0].slice(0, 4)} to ${months[n - 1].slice(0, 4)}.`);
    const rowH = Math.min(78, (bottom(K) - y - 120) / SHOW), lw = Math.round(W2(K) * 0.34), vw = 150, bx = K.m + lw, bw = W2(K) - lw - vw;
    const max = val(keys[0]) || 1;
    K.ctx.save(); K.ctx.beginPath(); K.ctx.rect(0, y - 10, K.W, rowH * SHOW + 20); K.ctx.clip();
    top.forEach((k) => {
      const yy = y + pos(k) * rowH; const v = val(k); if (v <= 0) return;
      const alpha = Math.max(0, Math.min(1, SHOW + 0.5 - pos(k))); K.ctx.globalAlpha = alpha;
      K.text(K.clip(k, lw - 14, 28, 'NHG Display', 500), K.m, yy + 28, { size: 28, weight: 500, color: finalKeys.includes(k) ? K.t.ink : K.t.muted });
      K.ctx.fillStyle = K.t.line; K.ctx.fillRect(bx, yy + 8, bw, 14);
      K.ctx.fillStyle = finalKeys.includes(k) ? col(k) : K.t.muted; K.ctx.fillRect(bx, yy + 8, bw * Math.min(1, v / max), 14);
      K.label(`${fmt(Math.round(v / div))} ${unit}`, K.m + W2(K), yy + 24, 'right', K.t.muted, 18);
      K.ctx.globalAlpha = 1;
    });
    K.ctx.restore();
    const my = y + rowH * SHOW + 70;
    K.text(M.monLong(months[i]), K.W - K.m, my + 50, { size: 56, weight: 300, color: K.t.ink, align: 'right' });
    K.ctx.fillStyle = K.t.line; K.ctx.fillRect(K.m, my + 70, W2(K), 2); K.ctx.fillStyle = K.t.accent; K.ctx.fillRect(K.m, my + 70, W2(K) * o.t, 2);
    K.label(`${i + 1} / ${n} months`, K.m, my + 50, 'left', K.t.muted, 16);
    await K.finish();
  }
  T({ id: 'rc-race', name: 'The Race', group: 'Record', controls: [mediumCtl], motion: 14000, async render(K, o) {
    if (o.t != null) return raceFrame(K, o);
    const F = window.MXREC && MXREC.recordRows(o.medium); if (!F) return;
    const tot = d3.rollups(F.rows, (v) => d3.sum(v, (d) => d[1]), (d) => d[2]).filter((d) => d[0]).sort((a, b) => b[1] - a[1]);
    const L = vis(o, tot, (d) => d[0]).slice(0, 10); if (!L.length) return;
    const unit = F.unit === 'pages' ? 'pages' : 'hours', div = F.unit === 'pages' ? 1 : 60;
    K.ground(); const y = head(K, o, 'Record · ' + { music: 'Music', tv: 'Apple TV', books: 'Books', watch: 'Watch log' }[o.medium], 'The Race, final standings', `All-time ${unit} by ${F.what}, ${F.rows[0][0].slice(0, 4)} to ${F.rows[F.rows.length - 1][0].slice(0, 4)}.`);
    hbars(K, o, K.m, y, W2(K), L.map(([k, v]) => ({ key: k, label: k, v, display: `${fmt(Math.round(v / div))} ${unit}` })), { rowH: Math.min(74, (bottom(K) - y) / L.length), big: 30 });
    await K.finish(); } });

  // ================= WEAVE (flow, strands, wheel) =================
  const flowColor = (D, K) => { const c0 = ST.colorFor(D.keys, K.t); const gen = (a) => { const A = M.ok('artists') ? dash.raw('artists') : null; return (A && A[a] && A[a].genre) || 'Other'; }; return (l, g) => (D.by === 'a' ? c0(g === 0 ? l.a : D.dom.get(l.a)) : c0(g === 1 ? l.b : gen(l.b))); };
  T({ id: 'tr-flow', name: 'What each sport pulls in', group: 'Training', controls: [], motion: 3000, async render(K, o) {
    const D = window.MXW && MXW.trainingFlow(); if (!D) return;
    K.ground(); const y = head(K, o, 'Training · all sports', 'What each sport pulls in', 'Sport → artist → genre, by minutes inside my workouts.');
    V.flow(K.ctx, K.m, y, W2(K), bottom(K) - y, D.cols, D.links, flowColor(D, K), K.t, { font: 18, limit: o.t == null ? 1 : M.ease(o.t), hi: o.hi, nodeW: 10, gap: 8 });
    D.cols.forEach((c, ci) => c.nodes.forEach((n) => K.hit(n.k, 0, 0, 0, 0, '')));
    await K.finish(); } });
  T({ id: 'mu-flow', name: 'Where the years went', group: 'Music', controls: [], motion: 3000, async render(K, o) {
    const D = window.MXW && MXW.musicFlow(); if (!D) return;
    K.ground(); const y = head(K, o, 'Music · all time', 'Where the years went', 'Year → artist → genre, by hours of my biggest artists.');
    V.flow(K.ctx, K.m, y, W2(K), bottom(K) - y, D.cols, D.links, flowColor(D, K), K.t, { font: 18, limit: o.t == null ? 1 : M.ease(o.t), hi: o.hi, nodeW: 10, gap: 8 });
    await K.finish(); } });
  T({ id: 'rc-strands', name: 'Strands', group: 'Record', controls: [mediumCtl], motion: 4000, async render(K, o) {
    const D = window.MXW && MXW.strandData(o.medium); if (!D) return;
    const years = [...new Set(D.list.map((d) => d.year))].sort(); const groups = years.map((yr) => ({ label: yr, n: D.list.filter((d) => d.year === yr).length })); groups.order = D.order;
    const items = D.list.map((d) => ({ ...d, g: years.indexOf(d.year) }));
    K.ground(); const y = head(K, o, 'Record · ' + MEDN[o.medium], 'Strands', `${fmt(items.length)} ${D.what}; each hangs from its year and lands in its place (${D.order.replace('bottom: ', '')}).`);
    V.strands(K.ctx, K.m, y, W2(K), bottom(K) - y, groups, items, K.t, { font: 18, limit: o.t == null ? 1 : M.ease(o.t), barH: 16 });
    await K.finish(); } });
  T({ id: 'rc-wheel', name: 'The year', group: 'Record', controls: [mediumCtl], motion: 5000, async render(K, o) {
    const D = window.MXW && MXW.wheelData(o.medium); if (!D) return;
    K.ground(); const y = head(K, o, 'Record · ' + MEDN[o.medium], 'The year', `${M.day(D.from)} to ${M.day(D.to)}: one bar per day, the moments as spikes.`);
    const R = Math.min(W2(K), bottom(K) - y) / 2 - 190;
    V.wheel(K.ctx, K.W / 2, y + (bottom(K) - y) / 2, R, D.days, D.events, K.t, { font: 16, limit: o.t == null ? 1 : M.ease(o.t), big: D.big, bigLabel: `${D.bigLabel} · 365 days`, unit: D.unit });
    await K.finish(); } });

  T({ id: 'wa-eras', name: 'Watch eras', group: 'Watch', controls: [], async render(K, o) {
    const list = window.WLV && WLV.done(); if (!list || !list.length) return;
    const eras = WLV.findEras(list).slice(0, K.H > 1500 ? 7 : 5);
    K.ground(); const y = head(K, o, 'Watch log · eras', 'Eras', eras.length ? `${eras.length} runs where one genre took over, four weeks at a time.` : 'No dense runs yet.');
    const avail = bottom(K) - y - 20; const rowH = Math.min(230, avail / Math.max(1, eras.length));
    eras.forEach((e, i) => {
      const yy = y + 10 + i * rowH; const word = e.genre.toUpperCase();
      const sz = K.fit(word, W2(K) - 90, 'NHG Display', 500, Math.min(150, rowH * 0.56), 40);
      K.hit(e.genre, K.m, yy, W2(K), rowH - 10, `${e.genre}: ${e.titles.map((w) => w.title).join(', ')}`);
      K.label(String(i + 1).padStart(2, '0'), K.m, yy + sz * 0.8, 'left', K.t.muted, 18);
      K.text(word, K.m + 60, yy + sz * 0.8, { size: sz, weight: 500, ls: -sz * 0.045, color: o.hi === e.genre ? K.t.accent : K.t.ink });
      const days = Math.max(1, Math.round((Date.parse(e.end) - Date.parse(e.start)) / 864e5) + 1);
      K.label(`${M.day(e.start)} — ${M.day(e.end)}  /  ${days} days  /  ${e.n} titles  /  peak ${e.peak} in 4 weeks`, K.m + 60, yy + sz * 0.8 + 34, 'left', K.t.muted, 16);
      const ry = yy + sz * 0.8 + 58; K.rule(K.m + 60, ry, K.W - K.m, K.t.dim, 1);
      const s0 = Date.parse(e.start), s1 = Math.max(Date.parse(e.end), s0 + 864e5);
      e.titles.forEach((w) => { const x = K.m + 60 + (W2(K) - 60) * (Date.parse(w.date) - s0) / (s1 - s0); K.ctx.fillStyle = K.t.accent; K.ctx.fillRect(x - 1, ry - 14, 3, 14); });
      const names = K.clip(e.titles.map((w) => w.title).join(' / ').toUpperCase(), (W2(K) - 60) * 0.86, 15, 'Gail Rock'); K.label(names, K.m + 60, ry + 26, 'left', K.t.ink, 15);
    });
    await K.finish(); } });
  T({ id: 'wa-flow', name: 'Where the hours went', group: 'Watch', controls: [], motion: 3000, async render(K, o) {
    const list = window.WLV && WLV.done(); if (!list || !list.length) return;
    const mins = (w) => w.minutes || (w.kind === 'Series' ? 400 : 110); const gen = (w) => String(w.genres || '').split(',')[0].trim() || 'Untagged';
    const plats = d3.rollups(list, (v) => d3.sum(v, mins), (w) => w.platform || 'Unknown').sort((a, b) => b[1] - a[1]).slice(0, 8); const pset = new Set(plats.map((d) => d[0]));
    const gens = d3.rollups(list, (v) => d3.sum(v, mins), gen).sort((a, b) => b[1] - a[1]).slice(0, 10); const gset = new Set(gens.map((d) => d[0]));
    const L = list.filter((w) => pset.has(w.platform || 'Unknown') && gset.has(gen(w)));
    const l1 = d3.rollups(L, (v) => d3.sum(v, mins), (w) => w.platform || 'Unknown', gen).flatMap(([a, m]) => m.map(([b, v]) => ({ a, b, v })));
    const l2 = d3.rollups(L, (v) => d3.sum(v, mins), gen, (w) => w.kind).flatMap(([a, m]) => m.map(([b, v]) => ({ a, b, v })));
    const kinds = d3.rollups(L, (v) => d3.sum(v, mins), (w) => w.kind).sort((a, b) => b[1] - a[1]);
    const cols = [{ title: 'Platform', nodes: plats.map(([k, v]) => ({ k, v })) }, { title: 'Genre', nodes: gens.map(([k, v]) => ({ k, v })) }, { title: 'Kind', nodes: kinds.map(([k, v]) => ({ k, v })) }];
    const c0 = ST.colorFor(plats.map((d) => d[0]), K.t); const dom = new Map(gens.map(([g]) => [g, (l1.filter((l) => l.b === g).sort((p, q) => q.v - p.v)[0] || {}).a]));
    K.ground(); const y = head(K, o, 'Watch log · all time', 'Where the hours went', 'Hours by platform, the genre they went to, and series against movies.');
    V.flow(K.ctx, K.m, y, W2(K), bottom(K) - y, cols, [l1, l2], (l, g) => c0(g === 0 ? l.a : dom.get(l.a)), K.t, { font: 18, limit: o.t == null ? 1 : M.ease(o.t), hi: o.hi, nodeW: 10, gap: 8 });
    await K.finish(); } });

  // ================= LIFETIME (Liner Notes) =================
  T({ id: 'lt-monthly', name: 'Hours per month', group: 'Lifetime', controls: [], async render(K, o) {
    const r = rows('monthly'); if (!r) return;
    K.ground(); const y = head(K, o, 'Music · all time', 'Every month since July 2015', 'Hours of music per month. Click a bar for its most-played song.');
    const hiRow = o.hi && r.find((d) => d.month === o.hi);
    vbars(K, o, K.m + 40, y + 10, W2(K) - 40, Math.min(620, bottom(K) - y - (hiRow ? 120 : 20)), r.map((d) => ({ k: d.month, v: N(d.hours), tip: `${M.monLong(d.month)}: ${fmt(N(d.hours))} h${d.song_of_month ? ' · ' + d.song_of_month : ''}` })), [{ v: (d) => d.v, c: K.t.ink }], { label: (d) => (d.k.endsWith('-01') ? d.k.slice(0, 4) : '') });
    if (hiRow) { K.rule(K.m, bottom(K) - 90, K.W - K.m, K.t.ink, 2); K.label(M.monLong(hiRow.month) + ` · ${fmt(N(hiRow.hours))} hours`, K.m, bottom(K) - 56, 'left', K.t.accent); K.text(K.clip(hiRow.song_of_month || '', W2(K), 30, 'NHG Display', 700), K.m, bottom(K) - 16, { size: 30, weight: 700 }); }
    await K.finish(); } });
  T({ id: 'lt-ears', name: 'In my ears or in the room', group: 'Lifetime', controls: [], async render(K, o) {
    const r = rows('yearly'); if (!r) return;
    K.ground(); let y = head(K, o, 'Music · all time', 'In my ears or in the room', 'Hours through my phone, Watch and computer against the HomePod and Apple TV.');
    y = legend(K, K.m, y + 6, [['In my ears', K.t.accent], ['In the room', K.t.dim]]);
    vbars(K, o, K.m + 40, y + 10, W2(K) - 40, Math.min(600, bottom(K) - y - 20), r.map((d) => ({ k: d.year, ears: N(d.ears_hours), room: N(d.room_hours), tip: `${d.year}: ${fmt(N(d.ears_hours))} h in my ears, ${fmt(N(d.room_hours))} h in the room` })), [{ v: (d) => d.ears, c: K.t.accent }, { v: (d) => d.room, c: K.t.dim }]);
    await K.finish(); } });
  T({ id: 'lt-dotgrid', name: 'Ten biggest artists, year by year', group: 'Lifetime', controls: [], async render(K, o) {
    const r = rows('artist_by_year'); if (!r) return; const arts = vis(o, d3.groupSort(r, (g) => -d3.sum(g, (d) => N(d.hours)), (d) => d.artist), (a) => a); const years = [...new Set(r.map((d) => d.year))].sort();
    const m = new Map(r.map((d) => [d.artist + d.year, N(d.hours)]));
    K.ground(); const y = head(K, o, 'Music · all time', 'My ten biggest artists, year by year', 'Dot area is hours that year; the orange dot is each artist\'s peak.');
    dotgrid(K, o, K.m, y + 10, W2(K), arts, years, (a, yv) => m.get(a + yv) || 0);
    await K.finish(); } });
  T({ id: 'lt-genreyear', name: 'Genre share by year', group: 'Lifetime', controls: [], async render(K, o) {
    const r = rows('genre_by_year'); if (!r) return; const order = d3.groupSort(r.filter((d) => d.genre !== 'Unknown' && d.genre !== 'Other'), (g) => -d3.sum(g, (d) => N(d.pct)), (d) => d.genre).slice(0, 6);
    const years = [...new Set(r.map((d) => d.year))].sort(); const cols = [K.t.accent, K.t.ink, '#E9A752', '#7F95F0', K.t.muted, '#B9BCA3'];
    K.ground(); let y = head(K, o, 'Music · all time', 'How my genres moved', 'Share of each year\'s hours by genre, top six.');
    y = legend(K, K.m, y + 6, order.map((g, i) => [g, cols[i]]));
    vbars(K, o, K.m + 40, y + 10, W2(K) - 40, Math.min(600, bottom(K) - y - 20), years.map((yv) => { const d = { k: yv }; order.forEach((g) => { d[g] = N(r.find((x) => x.year === yv && x.genre === g)?.pct) || 0; }); d.tip = `${yv}: ` + order.map((g) => `${g} ${d[g]}%`).join(', '); return d; }), order.map((g, i) => ({ v: (d) => d[g], c: cols[i] })), { yFmt: (v) => v + '%' });
    await K.finish(); } });
  T({ id: 'lt-heat', name: 'Hours by day and time', group: 'Lifetime', controls: [['year', 'Year', () => [['All', 'All years'], ...opts.yearsOpt()], 'All']], async render(K, o) {
    const r = rows('heatmap'); if (!r) return; const cells = r.filter((d) => d.year === o.year).map((d) => ({ dow: N(d.dow), hr: N(d.hr), v: N(d.hours) }));
    K.ground(); const y = head(K, o, 'Music · ' + (o.year === 'All' ? 'all time' : o.year), 'Hours by day and time', 'Local time where each play happened. Darker is more.');
    heat(K, o, K.m, y + 10, W2(K), cells);
    const top = [...cells].sort((a, b) => b.v - a.v)[0]; if (top) { K.rule(K.m, bottom(K) - 70, K.W - K.m, K.t.ink, 2); K.label(`Busiest hour: ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][top.dow]} ${top.hr}:00 · ${fmt(top.v)} hours`, K.m, bottom(K) - 34, 'left', K.t.accent); }
    await K.finish(); } });
  T({ id: 'lt-devices', name: 'Where it played', group: 'Lifetime', controls: [], async render(K, o) {
    const r = rows('devices_by_year'); if (!r) return; const DEV = { IPHONE: 'iPhone', HOMEPOD: 'HomePod', APPLETV: 'Apple TV', IPAD: 'iPad', MACINTOSH: 'Mac', WINDOWS: 'PC', THIRD_PARTY_TV: 'Other TV', UNKNOWN_DEVICE: 'Unknown', WATCH: 'Watch' };
    const order = d3.groupSort(r, (g) => -d3.sum(g, (d) => N(d.hours)), (d) => d.device).slice(0, 5); const years = [...new Set(r.map((d) => d.year))].sort(); const cols = [K.t.accent, K.t.ink, '#E9A752', K.t.muted, K.t.dim];
    K.ground(); let y = head(K, o, 'Music · all time', 'Where it played', 'Hours per year by the device that played them.');
    y = legend(K, K.m, y + 6, order.map((d, i) => [DEV[d] || d, cols[i]]));
    vbars(K, o, K.m + 40, y + 10, W2(K) - 40, Math.min(600, bottom(K) - y - 20), years.map((yv) => { const d = { k: yv }; order.forEach((dv) => { d[dv] = d3.sum(r.filter((x) => x.year === yv && x.device === dv), (x) => N(x.hours)); }); return d; }), order.map((dv, i) => ({ v: (d) => d[dv], c: cols[i] })));
    await K.finish(); } });
  T({ id: 'lt-habits', name: 'Skips and discovery by year', group: 'Lifetime', controls: [], async render(K, o) {
    const r = rows('yearly'); if (!r) return;
    K.ground(); let y = head(K, o, 'Music · all time', 'Skips and discovery', 'Share of plays skipped, and artists I played for the first time, each year.');
    const h = Math.min(330, (bottom(K) - y - 80) / 2);
    K.label('Skip rate', K.m, y + 10); y = line(K, o, K.m, y + 20, W2(K), h, r.map((d) => ({ key: 'skip' + d.year, name: d.year, y: N(d.skip_rate) })), { yFmt: (v) => v + '%', label: (p) => p.name.slice(2) });
    K.label('New artists', K.m, y + 50); line(K, o, K.m, y + 60, W2(K), h, r.map((d) => ({ key: 'new' + d.year, name: d.year, y: N(d.new_artists) })), { yFmt: fmt, label: (p) => p.name.slice(2) });
    await K.finish(); } });
  T({ id: 'lt-repeat', name: 'On repeat, skipped, never skipped', group: 'Lifetime', pal: 'ink', controls: [], async render(K, o) {
    const a = rows('obsessions'), b = rows('most_skipped'), c = rows('never_skipped'); if (!a || !b || !c) return;
    K.ground(); let y = head(K, o, 'Music · all time', 'Habits', 'Most plays of one song in a day, the songs I skip most, and the ones I never have.');
    const n = K.H > 1500 ? 5 : 4, rowH = Math.min(58, (bottom(K) - y - 120) / (n * 3));
    [['On repeat', a.slice(0, n).map((d) => ({ key: 'r' + d.rank, a: d.key, v: `${d.plays}× on ${M.day(d.date)}` }))], ['Most skipped', b.slice(0, n).map((d) => ({ key: 's' + d.rank, a: d.key, v: `${N(d.skip_rate).toFixed(0)}% of ${d.plays}` }))], ['Never skipped', c.slice(0, n).map((d) => ({ key: 'n' + d.rank, a: d.key, v: `${d.plays} plays` }))]].forEach(([h, L]) => { K.label(h, K.m, y + 34, 'left', K.t.accent); y = list(K, o, K.m, y + 46, W2(K), vis(o, L, (d) => d.key), { rowH, size: 22 }) + 10; });
    await K.finish(); } });

  // ================= WATCH =================
  const WM = () => (window.WLMODEL && WLMODEL.status === 'ok' ? WLMODEL : null);
  T({ id: 'wa-year', name: 'Watching, this year so far', group: 'Watch', pal: 'cherry', controls: [], async render(K, o) {
    const m = WM(); if (!m) return; const s = m.summary;
    K.ground(); let y = head(K, o, 'Watch log · ' + s.year, `${s.year} so far`, `${s.finished_ytd} titles finished, ${s.finished_prev} by this date last year.`);
    y = tiles(K, o, K.m, y, W2(K), [['Finished', fmt(s.finished_ytd)], ['Hours', fmt(s.hours_ytd)], ['Avg rating', s.avg_ytd == null ? '—' : String(s.avg_ytd)], ['Watching', fmt(s.watching)], ['Watchlist', fmt(s.watchlist)], ['Best genre', s.top_genre || '—']], 3, { big: 54 });
    K.label('My 9s and 10s', K.m, y + 36); list(K, o, K.m, y + 50, W2(K), vis(o, m.favs, (w) => w.id).slice(0, 8).map((w) => ({ key: w.id, a: w.title, b: `${w.kind} · ${w.platform}${w.date ? ' · ' + M.day(w.date) : ''}`, v: `${w.rating}/10` })), { rowH: Math.min(64, (bottom(K) - y - 60) / 8), size: 26 });
    await K.finish(); } });
  T({ id: 'wa-genres', name: 'How I rate each genre', group: 'Watch', pal: 'cherry', controls: [], async render(K, o) {
    const m = WM(); if (!m) return; const L = vis(o, m.genres.filter((g) => g.titles >= 3), (g) => g.genre).slice(0, 10);
    K.ground(); const y = head(K, o, 'Watch log', 'How I rate each genre', 'My average rating by genre, three titles or more. The tick is my overall average.');
    hbars(K, o, K.m, y, W2(K), L.map((g) => ({ key: g.genre, label: g.genre, sub: `${g.titles} titles`, v: g.avg_rating, ghost: m.summary.avg_all, display: String(g.avg_rating) })), { max: 10, rowH: Math.min(74, (bottom(K) - y) / L.length), big: 30 });
    await K.finish(); } });
  T({ id: 'wa-month', name: 'Finished per month', group: 'Watch', pal: 'cherry', controls: [], async render(K, o) {
    const m = WM(); if (!m) return; const L = m.monthly.slice(-24);
    K.ground(); const y = head(K, o, 'Watch log', 'What I got through', 'Titles finished per month, with the month\'s average rating.');
    vbars(K, o, K.m + 40, y + 10, W2(K) - 40, Math.min(600, bottom(K) - y - 20), L.map((d) => ({ k: d.month, v: d.finished, tip: `${M.monLong(d.month)}: ${d.finished} finished${d.avg_rating != null ? ', avg ' + d.avg_rating : ''}, ${d.hours} h` })), [{ v: (d) => d.v, c: K.t.ink }], { label: (d) => (d.k.endsWith('-01') || d.k.endsWith('-07') ? M.mon(d.k) : '') });
    await K.finish(); } });
  T({ id: 'wa-now', name: 'Watching now, up next', group: 'Watch', pal: 'cherry', controls: [], async render(K, o) {
    const m = WM(); if (!m) return; const now = vis(o, m.list.filter((w) => w.list === 'Watching'), (w) => w.id).slice(0, 5); const next = vis(o, [...m.picks].filter((w) => w.list === 'Watchlist').sort((a, b) => b.fit - a.fit), (w) => w.id).slice(0, 6);
    K.ground(); let y = head(K, o, 'Watch log', 'Now and next', 'What I\'m in the middle of, and the picker\'s best fits from my watchlist.');
    K.label('Watching now', K.m, y, 'left', K.t.accent); y = list(K, o, K.m, y + 14, W2(K), now.map((w) => ({ key: w.id, a: w.title, b: `${w.kind} · ${w.platform}`, v: w.time || '' })), { rowH: 62, size: 26 });
    K.label('Up next', K.m, y + 40); list(K, o, K.m, y + 54, W2(K), next.map((w) => ({ key: w.id, a: w.title, b: w.hook ? K.clip(w.hook, 700, 15, 'Gail Rock') : `${w.kind} · ${w.platform}`, v: `fit ${w.fit}` })), { rowH: Math.min(66, (bottom(K) - y - 60) / 6), size: 26 });
    await K.finish(); } });
  T({ id: 'wa-crowd', name: 'Me vs the crowd', group: 'Watch', pal: 'cherry', controls: [], async render(K, o) {
    const m = WM(); const meta = M.get('watched_meta'); if (!m || !meta) return; const aud = new Map(meta.map((r) => [r.id, r.audience]));
    const pts = m.watched.filter((w) => w.rating != null && aud.get(w.id) != null).map((w) => ({ key: w.title, x: Number(aud.get(w.id)), y: w.rating, r: 7, accent: w.rating - Number(aud.get(w.id)) >= 1.5, tip: `${w.title}: me ${w.rating}, crowd ${aud.get(w.id)}` }));
    K.ground(); const y = head(K, o, 'Watch log', 'Me against the crowd', 'My rating against the audience score. Orange is where I liked it more than everyone else.');
    const h = Math.min(760, bottom(K) - y - 40);
    scatter(K, o, K.m, y + 20, W2(K), h, pts, { xLabel: 'audience', yLabel: 'me', xFmt: String, yFmt: String });
    await K.finish(); } });

  // ================= BOOKS =================
  const BKS = () => (window.BK ? BK() : null);
  T({ id: 'bk-year', name: 'Reading, this year so far', group: 'Books', pal: 'cherry', controls: [['year', 'Year', opts.bookYearsOpt, null]], async render(K, o) {
    const b = BKS(); if (!b) return; const r = b.books.filter((x) => x.shelf === 'read' && (x.date_read || '').startsWith(o.year)).sort((a, z) => z.rating - a.rating); if (!r.length) return;
    const rated = r.filter((x) => x.rating > 0);
    K.ground(); let y = head(K, o, 'Not a book club · ' + o.year, `${o.year} in books`, `${r.length} finished, ${fmt(d3.sum(r, (x) => x.pages || 0))} pages.`);
    y = tiles(K, o, K.m, y, W2(K), [['Books', fmt(r.length)], ['Pages', fmt(d3.sum(r, (x) => x.pages || 0))], ['Avg rating', rated.length ? d3.mean(rated, (x) => x.rating).toFixed(2) : '—'], ['Top genre', d3.greatest(d3.rollups(r.filter((x) => x.genre), (v) => v.length, (x) => x.genre), (d) => d[1])?.[0] || '—'], ['Longest', `${d3.max(r, (x) => x.pages || 0)} pp`], ['Per month', (r.length / Math.max(1, new Set(r.map((x) => x.date_read.slice(0, 7))).size)).toFixed(1)]], 3, { big: 54 });
    K.label('Highest rated', K.m, y + 36); list(K, o, K.m, y + 50, W2(K), vis(o, rated, (x) => String(x.id)).slice(0, 8).map((x) => ({ key: String(x.id), a: x.title, b: x.author, v: `★ ${x.rating}` })), { rowH: Math.min(64, (bottom(K) - y - 60) / 8), size: 26 });
    await K.finish(); } });
  T({ id: 'bk-month', name: 'Books finished each month', group: 'Books', pal: 'cherry', controls: [], async render(K, o) {
    const b = BKS(); if (!b) return; const d = b.books.filter((x) => x.shelf === 'read' && x.date_read).sort((a, z) => a.date_read.localeCompare(z.date_read)); if (!d.length) return;
    const months = []; let [yy, mm] = d[0].date_read.slice(0, 7).split('-').map(Number); const last = d[d.length - 1].date_read.slice(0, 7); for (;;) { const k = `${yy}-${String(mm).padStart(2, '0')}`; months.push(k); if (k >= last) break; mm++; if (mm > 12) { mm = 1; yy++; } }
    const gk = d3.rollups(d, (v) => v.length, (x) => x.genre || 'Untagged').sort((a, z) => z[1] - a[1]).map((x) => x[0]).slice(0, 6); const cols = [K.t.accent, K.t.ink, '#6B3A26', '#1E40FF', K.t.muted, '#B53324'];
    K.ground(); let y = head(K, o, 'Not a book club', 'Books finished each month', 'Stacked by genre.');
    y = legend(K, K.m, y + 6, gk.map((g, i) => [g, cols[i]]));
    vbars(K, o, K.m + 40, y + 10, W2(K) - 40, Math.min(600, bottom(K) - y - 20), months.map((k) => { const r = { k }; const list = d.filter((x) => x.date_read.startsWith(k)); gk.forEach((g) => { r[g] = list.filter((x) => (x.genre || 'Untagged') === g).length; }); r.tip = `${M.monLong(k)}: ${list.map((x) => x.title).join(', ') || 'nothing'}`; return r; }), gk.map((g, i) => ({ v: (r) => r[g], c: cols[i] })), { label: (r) => (r.k.endsWith('-01') ? r.k.slice(0, 4) : '') });
    await K.finish(); } });
  T({ id: 'bk-taste', name: 'Genres and authors', group: 'Books', pal: 'cherry', controls: [], async render(K, o) {
    const b = BKS(); if (!b) return; const r = b.books.filter((x) => x.shelf === 'read');
    const g = vis(o, d3.rollups(r.filter((x) => x.genre), (v) => ({ n: v.length, avg: d3.mean(v.filter((x) => x.rating), (x) => x.rating) }), (x) => x.genre).sort((a, z) => z[1].n - a[1].n), (x) => x[0]).slice(0, 7);
    const a = vis(o, d3.rollups(r, (v) => ({ n: v.length, avg: d3.mean(v.filter((x) => x.rating), (x) => x.rating) }), (x) => x.author).sort((p, q) => q[1].n - p[1].n), (x) => x[0]).slice(0, 6);
    K.ground(); let y = head(K, o, 'Not a book club', 'What I read, and who', 'Genres by books read with my average rating, and the authors I return to.');
    y = hbars(K, o, K.m, y, W2(K), g.map(([name, v]) => ({ key: name, label: name, v: v.n, display: String(v.n), note: v.avg ? `★ ${v.avg.toFixed(2)}` : '' })), { rowH: 56, big: 26 });
    K.label('Authors', K.m, y + 44); list(K, o, K.m, y + 58, W2(K), a.map(([name, v]) => ({ key: name, a: name, v: `${v.n} read${v.avg ? ' · ★ ' + v.avg.toFixed(1) : ''}` })), { rowH: Math.min(56, (bottom(K) - y - 70) / 6), size: 24 });
    await K.finish(); } });
  T({ id: 'bk-tbr', name: 'Next up from the TBR', group: 'Books', pal: 'cherry', controls: [], async render(K, o) {
    const b = BKS(); if (!b) return; const loved = new Set(b.books.filter((x) => x.shelf === 'read' && x.rating >= 4).map((x) => x.author)); const tbr = b.books.filter((x) => x.shelf === 'to-read');
    const L = vis(o, [...tbr.filter((x) => loved.has(x.author)), ...tbr.filter((x) => !loved.has(x.author) && x.pages && x.pages < 260)], (x) => String(x.id)).slice(0, 10);
    K.ground(); const y = head(K, o, 'Not a book club', 'Next up', `${fmt(tbr.length)} on the shelf. Authors I rate 4+ first, then the short ones.`);
    list(K, o, K.m, y, W2(K), L.map((x) => ({ key: String(x.id), a: x.title, b: x.author + (loved.has(x.author) ? ' · an author I rate 4+' : ''), v: `${x.pages || '?'} pp` })), { rowH: Math.min(72, (bottom(K) - y) / L.length), size: 28 });
    await K.finish(); } });

  // ================= DAILY =================
  T({ id: 'dl-today', name: 'Album of the day', group: 'Daily', pal: 'ink', controls: [], async render(K, o) {
    const a = window.AOTD && AOTD.current(); if (!a) return;
    K.ground(); K.corners('Album of the day', M.day(AOTD.TODAY).replace(/, /g, ' · '), a.plays ? `${a.heard_pct}% heard before` : 'never played');
    const top = K.H > 1500 ? 300 : 150;
    const lines = K.wrap(a.album.toUpperCase(), W2(K), 110, 'NHG Display', 900, 3); const sz = Math.min(...lines.map((l) => K.fit(l, W2(K), 'NHG Display', 900, 120, 46)));
    lines.forEach((l, i) => K.text(l, K.m - 4, top + sz * 0.85 + i * sz * 0.92, { size: sz, weight: 900, ls: -sz * 0.03 }));
    let y = top + sz * 0.85 + lines.length * sz * 0.92 + 24;
    K.text(a.artist, K.m, y + 30, { size: 44, family: 'PP Editorial New', style: 'italic', color: K.t.muted }); y += 50;
    K.label([a.year || '', a.genre || '', `${a.tracks} songs`, `${a.mins} min`, `added ${M.day(a.added)}`].filter(Boolean).join(' · '), K.m, y + 30); y += 60;
    K.rule(K.m, y, K.W - K.m, K.t.ink, 2);
    const rowH = Math.min(40, (bottom(K) - y - 20) / Math.ceil(a.titles.length / 2)); const half = (W2(K) - 30) / 2;
    a.titles.forEach((t, i) => { const c = i < Math.ceil(a.titles.length / 2) ? 0 : 1, r = c ? i - Math.ceil(a.titles.length / 2) : i; const x = K.m + c * (half + 30), yy = y + 30 + r * rowH; K.label(String(i + 1).padStart(2, '0'), x, yy, 'left', o.hi === t ? K.t.accent : K.t.muted, 14); K.text(K.clip(t, half - 44, 20, 'NHG Display', 500), x + 40, yy, { size: 20, weight: 500, color: o.hi === t ? K.t.accent : K.t.ink }); K.hit(t, x, yy - 24, half, rowH, t); });
    K.dot(K.W - K.m - 12, top - 70, 12);
    await K.finish(); } });

  // ---- today's pulls: the four lanes on one card, then one slide per album ----
  const PULLS = () => { if (!window.AOTD) return []; const L = [...AOTD.picks(), AOTD.outsidePick()].filter((x) => x && x.album); return L.map((x) => ({ lane: x.lane[1], album: x.album, outside: !!x.outside })); };
  const pullStatus = (a) => { const d = AOTD.log().get(String(a.id)); if (!d || !d.status) return ''; const rk = window.AOTD_RANK && AOTD_RANK.rankOf(a.id); return d.status === 'listened' ? `listened${rk ? ' · #' + rk[0] : ''}` : d.status === 'rated' ? `ranked #${rk ? rk[0] : '?'}` : d.status; };
  const pullMeta = (a) => (a.kind ? [a.year, a.country, a.genre].filter(Boolean).join(' · ') : [a.year || '', a.genre || '', `${a.tracks} songs`, `${a.mins} min`, a.plays ? `${fmt(a.plays)} plays · ${a.heard_pct}% heard` : 'never played'].filter(Boolean).join(' · '));
  function drawAlbumSlide(K, o, a, laneName, idx, total) {
    K.ground(); K.corners(`Album of the day · ${laneName}`, M.day(AOTD.TODAY).replace(/, /g, ' · '), `${String(idx).padStart(2, '0')} / ${String(total).padStart(2, '0')}`);
    const top = K.H > 1500 ? 300 : 150;
    const lines = K.wrap(a.album.toUpperCase(), W2(K), 110, 'NHG Display', 900, 3); const sz = Math.min(...lines.map((l) => K.fit(l, W2(K), 'NHG Display', 900, 120, 46)));
    lines.forEach((l, i) => K.text(l, K.m - 4, top + sz * 0.85 + i * sz * 0.92, { size: sz, weight: 900, ls: -sz * 0.03 }));
    let y = top + sz * 0.85 + lines.length * sz * 0.92 + 24;
    K.text(a.artist, K.m, y + 30, { size: 44, family: 'PP Editorial New', style: 'italic', color: K.t.muted }); y += 50;
    K.label(pullMeta(a), K.m, y + 30); y += 60;
    const st = pullStatus(a); if (st) { K.label(st, K.W - K.m, y - 30, 'right', K.t.accent); }
    K.rule(K.m, y, K.W - K.m, K.t.ink, 2);
    if (a.titles && a.titles.length) {
      const rowH = Math.min(40, (bottom(K) - y - 20) / Math.ceil(a.titles.length / 2)); const half = (W2(K) - 30) / 2;
      a.titles.forEach((t, i) => { const c = i < Math.ceil(a.titles.length / 2) ? 0 : 1, r = c ? i - Math.ceil(a.titles.length / 2) : i; const x = K.m + c * (half + 30), yy = y + 30 + r * rowH; K.label(String(i + 1).padStart(2, '0'), x, yy, 'left', K.t.muted, 16); K.text(K.clip(t, half - 50, Math.min(26, rowH * 0.62), 'NHG Display', 500), x + 40, yy, { size: Math.min(26, rowH * 0.62), weight: 500 }); });
    } else if (a.why) { const KIND = { world: 'International', genre: 'A genre I don\'t play', canon: 'The canon', bridge: 'Next door to what I love' }; K.label(KIND[a.kind] || 'Off the map', K.m, y + 50, 'left', K.t.accent); K.wrap(a.why, W2(K), 56, 'PP Editorial New', 400, 6).forEach((l, i) => K.text(l, K.m, y + 130 + i * 68, { size: 56, family: 'PP Editorial New', style: 'italic' })); K.label('Not in my library. Found on Apple Music.', K.m, bottom(K) - 10, 'left', K.t.muted); }
    K.dot(K.W - K.m - 12, top - 70, 12);
  }
  T({ id: 'dl-pulls', name: "Today's pulls", group: 'Daily', pal: 'ink', slides: 5, interactive: false,
    controls: [['slide', 'Slide', () => [['0', '01 The four pulls'], ...PULLS().map((p, i) => [String(i + 1), `${String(i + 2).padStart(2, '0')} ${p.lane}`])], '0']],
    async render(K, o) {
      const pulls = PULLS(); if (!pulls.length) return; const i = Number(o.slide || 0);
      if (i > 0) { const p = pulls[i - 1]; if (!p) { K.ground(); K.corners("Today's pulls", M.day(AOTD.TODAY).replace(/, /g, ' · '), ''); K.text('Nothing left in this lane.', K.m, K.H / 2, { size: 40, family: 'PP Editorial New', style: 'italic', color: K.t.muted }); await K.finish(); return; } drawAlbumSlide(K, o, p.album, p.lane, i + 1, pulls.length + 1); await K.finish(); return; }
      K.ground(); K.corners(o.kicker || "Today's pulls", M.day(AOTD.TODAY).replace(/, /g, ' · '), `01 / ${String(pulls.length + 1).padStart(2, '0')}`);
      const top = K.H > 1500 ? 290 : 140;
      K.text(o.title || 'Four for today.', K.m, top, { size: 64, weight: 700, ls: -1.5 });
      K.text(o.sub || 'Never played, barely played, on repeat, off the map.', K.m, top + 44, { size: 26, family: 'PP Editorial New', style: 'italic', color: K.t.muted });
      const y0 = top + 90, slot = (bottom(K) - y0) / pulls.length;
      pulls.forEach((p, j) => {
        const a = p.album, y = y0 + j * slot; K.rule(K.m, y, K.W - K.m, K.t.ink, 2);
        K.label(`${String(j + 1).padStart(2, '0')} · ${p.lane}`, K.m, y + 34, 'left', j ? K.t.muted : K.t.accent);
        const st = pullStatus(a); if (st) K.label(st, K.W - K.m, y + 34, 'right', K.t.accent);
        const name = a.album.toUpperCase(); const maxSz = Math.min(76, slot * 0.36);
        const lines = K.wrap(name, W2(K), maxSz, 'NHG Display', 900, 2); const sz = Math.min(...lines.map((l) => K.fit(l, W2(K), 'NHG Display', 900, maxSz, 28)));
        lines.forEach((l, k) => K.text(l, K.m - 3, y + 34 + sz * 0.95 + k * sz * 0.92, { size: sz, weight: 900, ls: -sz * 0.02 }));
        const ay = y + 34 + sz * 0.95 + (lines.length - 1) * sz * 0.92;
        K.text(a.artist, K.m, ay + 38, { size: 30, family: 'PP Editorial New', style: 'italic', color: K.t.muted });
        K.label(K.clip(pullMeta(a), W2(K), 18, 'Gail Rock'), K.m, ay + 70, 'left', K.t.muted, 18);
      });
      K.rule(K.m, bottom(K), K.W - K.m, K.t.ink, 2);
      K.dot(K.W - K.m - 12, top - 60, 12);
      await K.finish();
    } });

  const RANKED = () => { if (!window.AOTD_RANK || !window.AOTD || !AOTD.log) return []; const lg = AOTD.log(); return AOTD_RANK.rankOrder().map((id) => Object.assign({ id }, lg.get(String(id)) || {})); };
  T({ id: 'dl-rank', name: 'My album ranking', group: 'Daily', pal: 'ink', controls: [['count', 'Show', () => [['10', 'Top 10'], ['20', 'Top 20'], ['all', 'All']], '10']], async render(K, o) {
    const all = RANKED(); if (!all.length) return;
    const L = vis(o, all, (d) => String(d.id)), n = o.count === 'all' ? L.length : Math.min(L.length, +o.count || 10);
    K.ground(); let y = head(K, o, 'Album of the day', 'My ranking', `${all.length} album${all.length > 1 ? 's' : ''} ranked, best first. Each one placed by "do I like it more than this?"`, M.day(AOTD.TODAY));
    const rowH = Math.max(34, Math.min(120, (bottom(K) - y) / Math.max(1, n))), size = Math.round(Math.min(44, rowH * 0.4));
    list(K, o, K.m, y, W2(K), L.slice(0, n).map((d) => ({ key: String(d.id), n: '#' + (all.indexOf(d) + 1), a: d.album || '—', b: rowH >= 56 ? [d.artist, d.replay === 'yes' ? 'would listen again' : d.replay === 'no' ? 'once was enough' : '', ...(d.verdict || []).slice(0, 2)].filter(Boolean).join(' · ') : '', v: rowH >= 56 ? '' : (d.artist || '') })), { rowH, size });
    await K.finish(); } });

  // ================= INDEX =================
  T({ id: 'ix-cal', name: 'The last 365 days', group: 'Index', controls: [], async render(K, o) {
    const v = M.get('views'), tv = M.get('tv'), b = BKS(), wm = WM(); if (!v) return;
    const end = Date.parse(new Date().toISOString().slice(0, 10)), days = 365, start = end - (days - 1) * 864e5; const key = (t) => new Date(t).toISOString().slice(0, 10);
    const R = [['Music', new Map(v.record.map((r) => [r[0], r[1]])), 'min'], ['Apple TV', new Map((tv ? tv.record : []).map((r) => [r[0], r[1]])), 'min'], ['Watched', d3.rollup(wm ? wm.watched.filter((w) => w.date) : [], (x) => x.length, (w) => w.date), 'finished'], ['Read', d3.rollup(b ? b.books.filter((x) => x.date_read) : [], (x) => x.length, (x) => x.date_read), 'finished']];
    K.ground(); let y = head(K, o, 'Media Index', 'The last 365 days', 'Music and Apple TV minutes, and every title and book I finished. Darker is more.');
    const left = K.m + 110, cw = (K.W - K.m - left) / days, rh = Math.min(70, (bottom(K) - y - 40) / 4);
    R.forEach(([name, map, unit], ri) => { const yy = y + ri * rh; const vals = [...map.values()].sort(d3.ascending); const max = d3.quantile(vals, 0.95) || 1; K.label(name, K.m, yy + rh * 0.55, 'left', K.t.muted, 16);
      for (let i = 0; i < days; i++) { const k = key(start + i * 864e5), val = map.get(k) || 0; K.ctx.fillStyle = K.t.line; K.ctx.fillRect(left + i * cw, yy, Math.max(1, cw - 0.4), rh - 10); if (val) { K.ctx.fillStyle = unit === 'finished' ? K.t.accent : K.t.ink; K.ctx.globalAlpha = unit === 'finished' ? 1 : 0.15 + 0.85 * Math.min(1, val / max); K.ctx.fillRect(left + i * cw, yy, Math.max(1, cw - 0.4), rh - 10); K.ctx.globalAlpha = 1; } } });
    for (let i = 0; i < days; i++) { const d = new Date(start + i * 864e5); if (d.getUTCDate() === 1) K.label(d3.utcFormat('%b')(d), left + i * cw, y + 4 * rh + 10, 'left', K.t.muted, 13); }
    await K.finish(); } });

  // ================= Export buttons on the page's cards =================
  const MAP = [
    ['calendar-card', 'ix-cal'], ['month-card', 'month', () => ({ month: P().hmonth })],
    ['top-list', 'top5', () => ({ range: P().mrange || '6m', kind: ['artists', 'tracks', 'albums'].includes(P().mkind) ? P().mkind : 'artists' })], ['clock-card', 'mu-when', () => ({ range: P().mrange || '6m' })], ['week-card', 'mu-when', () => ({ range: P().mrange || '6m' })], ['compare-card', 'mu-compare', () => ({ ya: P().ya, yb: P().yb })], ['milestones-card', 'mu-miles'],
    ['record-card', 'p-record', () => ({ medium: P().rmedium || 'music', form: P().rform || 'barcode' })], ['wheel-card', 'rc-wheel', () => ({ medium: P().rmedium || 'music' })], ['wv-wheel-card', 'rc-wheel', () => ({ medium: 'watch' })], ['wv-strands-card', 'rc-strands', () => ({ medium: 'watch' })], ['wv-punch-card', 'p-record', () => ({ medium: 'watch', form: 'punch' })], ['wv-eras-card', 'wa-eras'], ['wv-flow-card', 'wa-flow'], ['strands-card', 'rc-strands', () => ({ medium: P().rmedium || 'music' })], ['flow-card', 'tr-flow'], ['flow-music-card', 'mu-flow'], ['race-card', 'rc-race', () => ({ medium: P().rmedium || 'music' })], ['eras-stream-card', 'p-eras', () => ({ medium: P().rmedium || 'music' })], ['clock-art-card', 'rc-clock', () => ({ medium: P().rmedium === 'tv' ? 'tv' : 'music' })], ['love-card', 'rc-love'], ['const-card', 'p-const', () => ({ medium: P().rmedium || 'music' })], ['pulse-card', 'p-pulse', () => ({ medium: P().rmedium || 'music' })],
    ['aotd-card', 'dl-pulls'], ['aotd-rank-card', 'dl-rank'],
    ['monthly-card', 'lt-monthly'], ['yearly-card', 'lt-ears'], ['albums-card', 'top5', () => ({ range: 'life', kind: 'albums' })], ['artists-card', 'top5', () => ({ range: 'life', kind: 'artists' })], ['songs-card', 'top5', () => ({ range: 'life', kind: 'tracks' })],
    ['mode-card', 'tr-mode', () => ({ sport: P().sport })], ['sport-year-card', 'tr-years', () => ({ sport: P().sport })], ['phase-card', 'tr-phase', () => ({ sport: P().sport })], ['lift-card', 'tr-artists', () => ({ sport: P().sport })], ['genre-card', 'tr-genre', () => ({ sport: P().sport })], ['skipmin-card', 'tr-skipmin', () => ({ sport: P().sport })], ['openers-card', 'tr-songs', () => ({ sport: P().sport })], ['sport-songs-card', 'tr-songs', () => ({ sport: P().sport })], ['watch-card', 'sport', () => ({ sport: P().sport })], ['pace-music-card', 'tr-pace'], ['pace-genre-card', 'tr-pace'], ['log-card', 'run', () => ({ run: P().workout })],
    ['dotgrid-card', 'lt-dotgrid'], ['genre-year-card', 'lt-genreyear'], ['year-artists-card', 'p-year', () => ({ year: P().year })], ['year-songs-card', 'p-year', () => ({ year: P().year })],
    ['heatmap-card', 'lt-heat', () => ({ year: P().hyear || 'All' })], ['devices-card', 'lt-devices'], ['sources-card', 'lt-devices'],
    ['skipyear-card', 'lt-habits'], ['discovery-card', 'lt-habits'], ['obsession-card', 'lt-repeat'], ['skipped-card', 'lt-repeat'], ['never-card', 'lt-repeat'],
    ['now', 'wa-now'], ['wrapped', 'wa-year'], ['per-month', 'wa-month'], ['by-genre', 'wa-genres'], ['I-vs-crowd', 'wa-crowd'], ['favorites', 'wa-year'],
    ['shelf-card', 'p-shelf'], ['books-month-card', 'bk-month'], ['bestworst-card', 'books'], ['tbr-card', 'bk-tbr'],
  ];
  // the books section's genre/author cards have no ids: find them by heading
  document.querySelectorAll('#p-books .mx-card > h3').forEach((h) => { if (/Genres I read|Authors I return/.test(h.textContent)) { h.parentElement.id = h.parentElement.id || 'bk-' + h.textContent.slice(0, 6).toLowerCase(); MAP.push([h.parentElement.id, 'bk-taste']); } });
  MAP.forEach(([cardId, tid, extra]) => {
    const card = document.getElementById(cardId); if (!card || card.querySelector(':scope > .mx-export, :scope > * > .mx-export')) return;
    const h = card.querySelector('h2, h3'); if (!h) return;
    const b = el('button', 'mx-export', 'Export'); b.type = 'button'; b.setAttribute('aria-label', 'Export this as a card');
    b.addEventListener('click', () => {
      const ex = extra ? extra() : {}; const p = { tab: 'studio', st: tid, detail: null, ['st_' + tid + '_hide']: null, ['st_' + tid + '_hi']: null };
      Object.entries(ex).forEach(([k, v]) => { if (v != null) p['st_' + tid + '_' + k] = String(v); });
      dash.setParams(p); dash.setLink('studio'); window.scrollTo({ top: 0 });
    });
    const row = h.parentElement;
    if (/\b(mx-row|ln-row|wl-row|mx-sechead)\b/.test(row.className)) row.append(b);
    else { const wrap = el('div', 'mx-row'); h.replaceWith(wrap); wrap.append(h, b); }
  });
})();
