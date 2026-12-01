/* Watch › Visuals & patterns: the watch log as objects (year wheel, strands, punch card, flow),
   plus eras: dense runs where one genre took over, found and labelled from the log itself. */
(() => {
  const { el, fmt } = M;
  const DAY = 864e5;
  const parse = (s) => new Date(s + 'T00:00:00Z').getTime();
  const WM = () => (window.WLMODEL && WLMODEL.status === 'ok' ? WLMODEL : null);
  const done = () => { const m = WM(); return m ? m.watched.filter((w) => w.date && w.status === 'Finished').slice().sort((a, b) => a.date.localeCompare(b.date)) : null; };
  const genresOf = (w) => String(w.genres || '').split(',').map((g) => g.trim()).filter(Boolean);
  const primary = (w) => genresOf(w)[0] || 'Untagged';
  const theme = () => MXREC.theme();

  // jump tabs across the Watch sections
  dash.draw('wl-jump', (box) => {
    if (box.dataset.ready) return; box.dataset.ready = '1';
    const secs = [['now', 'Now'], ['ranked', 'Ranked'], ['pick', 'Pick'], ['vibes', 'Vibes'], ['trends', 'Trends'], ['visuals', 'Visuals & patterns'], ['wrapped', 'Wrapped'], ['taste', 'Taste'], ['habits', 'Habits'], ['backlog', 'Backlog'], ['directors', 'Directors']];
    secs.forEach(([id, label]) => { const b = el('button', 'mx-chip', label); b.type = 'button'; b.addEventListener('click', () => { const t = document.getElementById(id); if (t) t.scrollIntoView({ behavior: M.motion() ? 'smooth' : 'auto', block: 'start' }); }); box.append(b); });
  });

  // ---------- eras: dense runs of one genre ----------
  function findEras(list) {
    const n = list.length; if (n < 8) return [];
    const all = new Map(); list.forEach((w) => genresOf(w).forEach((g) => all.set(g, (all.get(g) || 0) + 1)));
    const WIN = 28 * DAY; const eras = [];
    for (const [g, tot] of all) {
      if (tot < 3) continue; const base = tot / n;
      let cur = null;
      for (let i = 0; i < n; i++) {
        const t0 = parse(list[i].date); const win = list.filter((w) => { const t = parse(w.date); return t >= t0 && t < t0 + WIN; });
        const hits = win.filter((w) => genresOf(w).includes(g));
        const share = hits.length / Math.max(1, win.length);
        const dense = hits.length >= 3 && share >= 0.34 && share / base >= 1.7;
        if (dense) { const end = hits[hits.length - 1].date; if (cur && parse(list[i].date) <= parse(cur.end) + 10 * DAY) { cur.end = end > cur.end ? end : cur.end; hits.forEach((h) => cur.set.add(h)); cur.peak = Math.max(cur.peak, hits.length); cur.share = Math.max(cur.share, share); } else { if (cur) eras.push(cur); cur = { genre: g, start: hits[0].date, end, set: new Set(hits), peak: hits.length, share }; } }
      }
      if (cur) eras.push(cur);
    }
    return eras.map((e) => ({ ...e, titles: [...e.set].sort((a, b) => a.date.localeCompare(b.date)), n: e.set.size })).filter((e) => e.n >= 3).sort((a, b) => b.n - a.n || a.start.localeCompare(b.start)).slice(0, 8);
  }

  dash.draw('wv-eras', (box) => {
    box.replaceChildren();
    const list = done(); if (!list) { box.textContent = 'Loading…'; return; }
    const eras = findEras(list);
    const t0 = parse(list[0].date), t1 = parse(list[list.length - 1].date); const span = Math.max(1, t1 - t0);
    const pct = (ts) => (100 * (ts - t0) / span).toFixed(2) + '%';
    // the strip: every finish a tick, the eras as accent spans, years underneath
    const strip = el('div', 'wv-strip');
    const ticks = el('div', 'wv-ticks'); list.forEach((w) => { const i = el('i'); i.style.left = pct(parse(w.date)); i.title = `${w.title} · ${M.day(w.date)}`; ticks.append(i); }); strip.append(ticks);
    eras.forEach((e, n) => { const b = el('b'); b.style.left = pct(parse(e.start)); b.style.width = `max(4px, calc(${pct(parse(e.end))} - ${pct(parse(e.start))}))`; b.title = `${e.genre} · ${M.day(e.start)} to ${M.day(e.end)}`; b.textContent = String(n + 1).padStart(2, '0'); strip.append(b); });
    const yrs = el('div', 'wv-years'); for (let y = new Date(t0).getUTCFullYear(); y <= new Date(t1).getUTCFullYear(); y++) { const ts = parse(`${y}-01-01`); if (ts < t0) continue; const s2 = el('span', '', String(y)); s2.style.left = pct(ts); yrs.append(s2); } strip.append(yrs);
    box.append(strip);
    if (!eras.length) { box.append(el('p', 'mx-note', 'No dense runs yet: an era is three or more titles of one genre inside four weeks, well above that genre\'s usual share.')); return; }
    const ol = el('ol', 'wv-eras');
    eras.forEach((e, n) => {
      const li = el('li');
      const head = el('div', 'wv-era-head'); head.append(el('span', 'wv-era-n', String(n + 1).padStart(2, '0')), el('h4', 'wv-era-word', e.genre)); li.append(head);
      const days = Math.max(1, Math.round((parse(e.end) - parse(e.start)) / DAY) + 1);
      const inWin = list.filter((w) => w.date >= e.start && w.date <= e.end).length;
      li.append(el('p', 'wv-era-meta', [`${M.day(e.start)} to ${M.day(e.end)}`, `${days} days`, `${e.n} titles`, `${Math.round(100 * e.n / Math.max(1, inWin))}% of what I finished`, `peak ${e.peak} in 4 weeks`].join('  /  ').toUpperCase()));
      // tick ruler for the era: one tick per title
      const r = el('div', 'wv-era-ruler'); const s0 = parse(e.start), s1 = Math.max(parse(e.end), s0 + DAY);
      e.titles.forEach((w) => { const i = el('i'); i.style.left = ((parse(w.date) - s0) / (s1 - s0) * 100).toFixed(2) + '%'; i.title = `${w.title} · ${M.day(w.date)}${w.rating ? ' · ' + w.rating + '/10' : ''}`; r.append(i); }); li.append(r);
      const names = el('p', 'wv-era-titles'); e.titles.forEach((w, k) => { const sp = el('span', '', w.title); if (w.rating >= 8) sp.classList.add('hi'); names.append(sp); if (k < e.titles.length - 1) names.append(el('em', '', ' / ')); }); li.append(names);
      ol.append(li);
    });
    box.append(ol, el('p', 'mx-note', 'An era is three or more titles sharing a genre inside four weeks, at least a third of what I finished then and well above that genre\'s usual share. Runs that touch are joined. Bold titles are ones I rated 8 or more.'));
  });

  // ---------- the objects, for the watch log ----------
  const colorKeys = (list) => { const keys = d3.rollups(list, (v) => v.length, (w) => w.kind).sort((a, b) => b[1] - a[1]).map((d) => d[0]); return [keys, M.palette(keys, 8)]; };
  dash.draw('wv-wheel', (box) => {
    const D = window.MXW && MXW.wheelData('watch'); if (!D) { box.replaceChildren(); box.textContent = 'Loading…'; return; }
    const H = Math.max(520, Math.min(760, box.clientWidth)); const { ctx, w, c } = M.canvas(box, H); const t = theme();
    const R = Math.min(w, H) / 2 - (w > 700 ? 135 : 110); let hi = null, look = null;
    const paint = (lim) => { ctx.clearRect(0, 0, w, H); look = V.wheel(ctx, w / 2, H / 2, R, D.days, D.events, t, { limit: lim, hi, big: D.big, bigLabel: `${D.bigLabel} · last 365 days`, unit: D.unit, font: w > 700 ? 10 : 9 }); };
    M.once('wv-wheel', 2600, (tt) => paint(tt));
    const tip = M.tip(box);
    c.addEventListener('mousemove', (e) => { const d = look && look(e.offsetX, e.offsetY); const i = d && d.kind === 'event' ? d.i : null; if (i !== hi) { hi = i; paint(1); } if (d && d.kind === 'event') tip.show(e, d.e.label, [M.day(d.e.date)]); else if (d && d.kind === 'day') tip.show(e, M.day(d.date), [d.row ? `${fmt(d.row[1])} min · ${d.row[3] || d.row[2] || ''}` : 'nothing finished']); else tip.hide(); });
    c.addEventListener('mouseleave', () => { tip.hide(); if (hi != null) { hi = null; paint(1); } });
    box.append(el('p', 'mx-note', `${M.day(D.from)} to ${M.day(D.to)}: one bar per day I finished something, the spikes are the titles.`));
  });
  dash.draw('wv-strands', (box) => {
    const D = window.MXW && MXW.strandData('watch'); if (!D) { box.replaceChildren(); box.textContent = 'Loading…'; return; }
    const years = [...new Set(D.list.map((d) => d.year))].sort(); const groups = years.map((y) => ({ label: y, n: D.list.filter((d) => d.year === y).length })); groups.order = D.order;
    const items = D.list.map((d) => ({ ...d, g: years.indexOf(d.year) }));
    const H = Math.max(380, Math.min(560, box.clientWidth * 0.62)); const { ctx, w, c } = M.canvas(box, H); const t = theme();
    let hi = null, look = null;
    const paint = (lim) => { ctx.clearRect(0, 0, w, H); look = V.strands(ctx, 0, 0, w, H, groups, items, t, { limit: lim, hi }); };
    M.once('wv-strands', 2000, (tt) => paint(tt));
    const tip = M.tip(box);
    c.addEventListener('mousemove', (e) => { const d = look && look(e.offsetX, e.offsetY); const i = d ? d.i : null; if (i !== hi) { hi = i; paint(1); } if (d) tip.show(e, d.label, [d.sub, `finished ${d.year}`]); else tip.hide(); });
    c.addEventListener('mouseleave', () => { tip.hide(); if (hi != null) { hi = null; paint(1); } });
    box.append(el('p', 'mx-note', 'Every title hangs from the year I finished it and lands by my rating, best on the left. Hover the dots.'));
  });
  dash.draw('wv-punch', (box) => {
    const R = window.MXREC && MXREC.recordRows('watch'); if (!R || !R.rows.length) { box.replaceChildren(); box.textContent = 'Loading…'; return; }
    const days = R.rows.map((r) => [r[0], r[1], r[2]]); const [keys, colorOf] = colorKeys(done() || []);
    const H = Math.max(380, Math.min(620, box.clientWidth)); const { ctx, w, c } = M.canvas(box, H); const t = theme();
    let look = null; const d0 = parse(days[0][0]), N = Math.round((parse(days[days.length - 1][0]) - d0) / DAY) + 1;
    const paint = (lim) => { ctx.clearRect(0, 0, w, H); look = V.punch(ctx, w / 2, H / 2, Math.min(w, H) / 2 - 44, days, colorOf, t, { limit: lim }); };
    M.once('wv-punch', 2400, (tt) => paint(Math.round(tt * N)));
    const tip = M.tip(box);
    c.addEventListener('mousemove', (e) => { const r = look && look(e.offsetX, e.offsetY); if (!r) return tip.hide(); tip.show(e, 'Week of ' + M.day(r[0]), [`${fmt(r[1])} min`, `mostly ${r[2]}`, r[3] || '']); });
    c.addEventListener('mouseleave', () => tip.hide());
    const lg = el('div', 'mx-legend'); keys.forEach((k) => { const s = el('span'); const i = el('i'); i.style.background = colorOf(k); s.append(i, el('span', '', k)); lg.append(s); }); box.append(lg);
  });
  dash.draw('wv-flow', (box) => {
    const list = done(); if (!list) { box.replaceChildren(); box.textContent = 'Loading…'; return; }
    const mins = (w) => w.minutes || (w.kind === 'Series' ? 400 : 110);
    const plats = d3.rollups(list, (v) => d3.sum(v, mins), (w) => w.platform || 'Unknown').sort((a, b) => b[1] - a[1]).slice(0, 8); const pset = new Set(plats.map((d) => d[0]));
    const gens = d3.rollups(list, (v) => d3.sum(v, mins), primary).sort((a, b) => b[1] - a[1]).slice(0, 10); const gset = new Set(gens.map((d) => d[0]));
    const L = list.filter((w) => pset.has(w.platform || 'Unknown') && gset.has(primary(w)));
    const l1 = d3.rollups(L, (v) => d3.sum(v, mins), (w) => w.platform || 'Unknown', primary).flatMap(([a, m]) => m.map(([b, v]) => ({ a, b, v })));
    const l2 = d3.rollups(L, (v) => d3.sum(v, mins), primary, (w) => w.kind).flatMap(([a, m]) => m.map(([b, v]) => ({ a, b, v })));
    const kinds = d3.rollups(L, (v) => d3.sum(v, mins), (w) => w.kind).sort((a, b) => b[1] - a[1]);
    const cols = [{ title: 'Platform', nodes: plats.map(([k, v]) => ({ k, v })) }, { title: 'Genre', nodes: gens.map(([k, v]) => ({ k, v })) }, { title: 'Kind', nodes: kinds.map(([k, v]) => ({ k, v })) }];
    const colorOf0 = M.palette(plats.map((d) => d[0]), 8); const dom = new Map(gens.map(([g]) => [g, (l1.filter((l) => l.b === g).sort((p, q) => q.v - p.v)[0] || {}).a]));
    const colorOf = (l, g) => colorOf0(g === 0 ? l.a : dom.get(l.a));
    const H = Math.max(420, Math.min(620, 30 * Math.max(plats.length, gens.length, kinds.length) + 80)); const { ctx, w, c } = M.canvas(box, H); const t = theme();
    let hi = null, look = null;
    const paint = (lim) => { ctx.clearRect(0, 0, w, H); look = V.flow(ctx, 0, 0, w, H, cols, [l1, l2], colorOf, t, { limit: lim, hi }); };
    M.once('wv-flow', 1600, (tt) => paint(tt));
    const tip = M.tip(box);
    c.addEventListener('mousemove', (e) => { const d = look && look(e.offsetX, e.offsetY); const k = d ? d.k : null; if (k !== hi) { hi = k; paint(1); } if (d) tip.show(e, d.k, [`${fmt(Math.round(d.v / 60))} h`]); else tip.hide(); });
    c.addEventListener('mouseleave', () => { tip.hide(); if (hi) { hi = null; paint(1); } });
    box.append(el('p', 'mx-note', 'Hours by platform, the genre they went to, and whether it was a series or a movie. Hover a platform or a genre.'));
  });
  dash.draw('wv-week', (box) => {
    box.replaceChildren();
    const list = done(); if (!list) { box.textContent = 'Loading…'; return; }
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']; const v = new Array(7).fill(0); const rt = new Array(7).fill(0);
    list.forEach((w) => { const d = (new Date(w.date + 'T00:00:00Z').getUTCDay() + 6) % 7; v[d]++; if (w.rating) rt[d] += w.rating; });
    const max = d3.max(v) || 1; const g = el('div', 'mx-week');
    v.forEach((m, i) => { const col = el('div', 'mx-week-col'); const b = el('i'); b.style.height = Math.max(2, 100 * m / max) + '%'; if (m === max) b.classList.add('hi'); col.append(el('span', 'mx-week-v', String(m)), b, el('span', 'mx-label', days[i])); col.title = m ? `${m} finished · average ${(rt[i] / m).toFixed(1)}/10` : ''; g.append(col); });
    box.append(g, el('p', 'mx-note', `Finishes by weekday, all time. ${days[d3.maxIndex(v)]} is finishing day; hover a bar for the average rating that day.`));
  });
  window.WLV = { findEras, done };
})();
