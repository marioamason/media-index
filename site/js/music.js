/* Music in depth, and the Record: my history as objects, across music, TV, books and the watch log. */
(() => {
  const { el, fmt } = M;
  const P = () => dash.params();
  const RANGES = [['4w', '4 weeks'], ['6m', '6 months'], ['12m', '12 months'], ['life', 'Lifetime']];
  const KINDS = [['artists', 'Artists'], ['tracks', 'Songs'], ['albums', 'Albums'], ['genres', 'Genres']];
  const range = () => P().mrange || '6m';
  const kind = () => P().mkind || 'artists';
  const theme = () => ({ ground: M.ground(), raised: M.raised(), ink: M.ink(), muted: M.muted(), dim: M.dim(), line: M.line(), accent: M.accent(), onAccent: M.css('--on-accent') });

  // ---------- lookups ----------
  let artistIdx = null, trackIdx = null, albumIdx = null;
  const idx = () => {
    if (!artistIdx && M.ok('artists')) artistIdx = dash.raw('artists');
    if (!trackIdx && M.ok('tracks')) { trackIdx = new Map(); dash.raw('tracks').forEach((t) => trackIdx.set(t.t + '\u0001' + t.a, t)); }
    if (!albumIdx && M.ok('albums')) { albumIdx = new Map(); dash.raw('albums').forEach((a) => albumIdx.set(a.al, a)); }
  };
  const open = (type, ...k) => dash.setParams({ detail: [type, ...k].join('\u0001') });
  window.MX = { open };

  // ---------- controls ----------
  dash.draw('m-range', (box) => M.chips(box, RANGES, range(), (v) => dash.setParams({ mrange: v })));
  dash.draw('m-kind', (box) => M.chips(box, KINDS, kind(), (v) => dash.setParams({ mkind: v })));

  dash.draw('m-totals', (box) => {
    box.replaceChildren();
    const R = M.get('ranges'); if (!R) { box.textContent = '—'; return; }
    const r = R[range()], t = r.totals;
    const delta = (cur, prev) => {
      if (prev == null || !prev) return '';
      const d = (cur - prev) / prev * 100;
      return `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(0)}% vs the ${r.label.replace('Last ', 'previous ')}`;
    };
    const tiles = [
      ['Minutes', fmt(t.mins), delta(t.mins, t.prev_mins)],
      ['Plays', fmt(t.plays), delta(t.plays, t.prev_plays)],
      ['Per day', fmt(t.per_day_mins), 'minutes on average'],
      ['Artists', fmt(t.artists), `${fmt(t.songs)} songs · ${fmt(t.albums)} albums`],
      ['Skip rate', t.skip_rate + '%', 'stopped before half'],
    ];
    tiles.forEach(([l, v, s]) => {
      const d = el('div', 'mx-tile'); d.append(el('span', 'mx-label', l), el('span', 'mx-big', v), el('span', 'mx-sub', s)); box.append(d);
    });
    box.append(Object.assign(el('div', 'mx-tile mx-tile-note'), {}));
    box.lastChild.append(el('span', 'mx-label', 'Window'), el('span', 'mx-sub', `${M.day(r.from)} to ${M.day(r.to)}`), el('span', 'mx-sub', 'My Apple export ends Oct 24, 2026.'));
  });

  const move = (rank, prev) => {
    if (prev == null) return ['new', 'NEW'];
    if (prev === rank) return ['same', '='];
    return prev > rank ? ['up', '▲' + (prev - rank)] : ['down', '▼' + (rank - prev)];
  };
  dash.draw('m-list', (box) => {
    box.replaceChildren();
    const R = M.get('ranges'); if (!R) return;
    const r = R[range()], k = kind();
    const rows = r[k] || [];
    const max = d3.max(rows, (d) => (k === 'genres' ? d.mins : d.plays)) || 1;
    const ol = el('ol', 'mx-rank');
    rows.forEach((d, i) => {
      const li = el('li');
      const name = k === 'artists' ? d.artist : k === 'tracks' ? d.track : k === 'albums' ? d.album : d.genre;
      const sub = k === 'tracks' || k === 'albums' ? d.artist : k === 'genres' ? `${d.pct}% of minutes` : '';
      const val = k === 'genres' ? `${fmt(d.mins)} min` : `${fmt(d.plays)} plays`;
      const [cls, txt] = range() === 'life' || k === 'genres' ? ['', ''] : move(d.rank, d.prev);
      const n = el('span', 'mx-rank-n', String(i + 1).padStart(2, '0'));
      const mv = el('span', 'mx-move ' + cls, txt);
      const body = el('div', 'mx-rank-b');
      const nm = el(k === 'genres' ? 'span' : 'button', 'mx-rank-name', name);
      if (k !== 'genres') { nm.type = 'button'; nm.addEventListener('click', () => (k === 'artists' ? open('artist', d.artist) : k === 'tracks' ? open('track', d.track, d.artist) : open('album', d.album))); }
      if (k === 'artists') { li.addEventListener('mouseenter', () => { if (hoverArtist === d.artist) return; hoverArtist = d.artist; dash.draw('m-clock'); dash.draw('m-week'); }); li.addEventListener('mouseleave', () => { hoverArtist = null; dash.draw('m-clock'); dash.draw('m-week'); }); }
      body.append(nm); if (sub) body.append(el('span', 'mx-rank-sub', sub));
      const bar = el('div', 'mx-rank-bar'); const fill = el('i'); fill.style.width = (100 * (k === 'genres' ? d.mins : d.plays) / max) + '%'; bar.append(fill); body.append(bar);
      const v = el('span', 'mx-rank-v'); v.append(el('b', '', val)); if (k !== 'genres') v.append(el('span', '', `${fmt(d.mins)} min`));
      li.append(n, mv, body, v); ol.append(li);
    });
    box.append(ol);
  });

  let hoverArtist = null; // hovering a row in the top list swaps the clock and the week to that artist's own
  const hoverA = () => { const A = hoverArtist && M.get('artists'); return A && A[hoverArtist] ? A[hoverArtist] : null; };
  dash.draw('m-clock', (box) => {
    const R = M.get('ranges'); if (!R) { box.replaceChildren(); return; }
    const ha = hoverA(); const vals = ha ? ha.clock : R[range()].clock;
    const hi = d3.maxIndex(vals);
    const H = Math.min(320, Math.max(240, box.clientWidth * 0.8));
    const { ctx, w } = M.canvas(box, H);
    V.clock(ctx, w / 2, H / 2, Math.min(w, H) / 2 - 22, vals, theme(), { hi });
    const cap = el('p', 'mx-note', `${ha ? hoverArtist + ', all time — peak hour' : 'Peak hour'}: ${hi === 0 ? '12' : hi > 12 ? hi - 12 : hi}${hi < 12 ? ' AM' : ' PM'}, ${fmt(vals[hi])} minutes.`);
    box.append(cap);
  });
  dash.draw('m-week', (box) => {
    box.replaceChildren();
    const R = M.get('ranges'); if (!R) return;
    const ha = hoverA(); const v = ha ? ha.week : R[range()].week, max = d3.max(v) || 1;
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const g = el('div', 'mx-week');
    v.forEach((m, i) => {
      const c = el('div', 'mx-week-col'); const b = el('i'); b.style.height = Math.max(2, 100 * m / max) + '%';
      if (m === max) b.classList.add('hi');
      c.append(el('span', 'mx-week-v', M.compact(m)), b, el('span', 'mx-label', days[i])); g.append(c);
    });
    box.append(g);
  });

  dash.draw('m-recent', (box) => {
    box.replaceChildren();
    const m = M.get('moments'); if (!m) return;
    const ol = el('ol', 'mx-list');
    m.recent.slice(0, 30).forEach((r) => {
      const li = el('li'); const t = el('div', 't'); const b = el('button', 'mx-link', r.t); b.type = 'button';
      b.addEventListener('click', () => open('track', r.t, r.a)); t.append(b, el('span', '', r.a + (r.skip ? ' · skipped' : '')));
      li.append(el('span', 'n', r.at.slice(5, 10).replace('-', '/')), t, el('span', 'v', r.at.slice(11))); ol.append(li);
    });
    box.append(ol);
  });

  dash.draw('m-miles', (box) => {
    box.replaceChildren();
    const m = M.get('moments'); if (!m) return;
    const ol = el('ol', 'mx-miles');
    m.milestones.forEach((x) => {
      const li = el('li', 'k-' + x.kind);
      const what = x.kind === 'play' ? (x.n === 1 ? 'First play' : `Play #${fmt(x.n)}`) : x.kind === 'hours' ? `Hour ${fmt(x.n)}` : `First play of my #${x.n} artist`;
      li.append(el('span', 'mx-label', M.day(x.date)), el('b', '', what), el('span', '', `${x.track} — ${x.artist}`));
      ol.append(li);
    });
    box.append(ol);
  });

  dash.draw('m-compare', (box) => {
    box.replaceChildren();
    const m = M.get('moments'); if (!m) return;
    const years = Object.keys(m.years).sort();
    const a = P().ya || years[years.length - 2], b = P().yb || years[years.length - 1];
    const row = el('div', 'mx-row');
    [['ya', a], ['yb', b]].forEach(([k, v]) => {
      const s = el('select', 'mx-select'); s.setAttribute('aria-label', k === 'ya' ? 'First year' : 'Second year');
      years.forEach((y) => s.append(new Option(y, y))); s.value = v;
      s.addEventListener('change', () => dash.setParams({ [k]: s.value }));
      row.append(s); if (k === 'ya') row.append(el('span', 'mx-label', 'vs'));
    });
    box.append(row);
    const cols = el('div', 'mx-compare');
    [a, b].forEach((y) => {
      const Y = m.years[y]; const c = el('div');
      c.append(el('div', 'mx-label', `${y} · ${fmt(Math.round(Y.mins / 60))} h · ${fmt(Y.plays)} plays`));
      const ol = el('ol', 'mx-list');
      const other = new Set(m.years[y === a ? b : a].artists.slice(0, 10).map((r) => r[0]));
      Y.artists.slice(0, 10).forEach(([name, plays], i) => {
        const li = el('li', other.has(name) ? 'both' : '');
        const bt = el('button', 'mx-link', name); bt.type = 'button'; bt.addEventListener('click', () => open('artist', name));
        const t = el('div', 't'); t.append(bt);
        li.append(el('span', 'n', String(i + 1)), t, el('span', 'v', fmt(plays))); ol.append(li);
      });
      c.append(ol); cols.append(c);
    });
    box.append(cols, el('p', 'mx-note', 'Artists in both top tens are marked with the dot.'));
  });

  // search: any artist or song with a page
  dash.draw('m-search', (box) => {
    if (box.dataset.ready) return;
    idx(); if (!artistIdx || !trackIdx) return;
    box.dataset.ready = '1';
    const input = el('input', 'mx-search'); input.type = 'search'; input.placeholder = 'Find an artist, song or album'; input.setAttribute('aria-label', 'Find an artist, song or album');
    const out = el('ul', 'mx-suggest'); out.hidden = true;
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase(); out.replaceChildren();
      if (q.length < 2) { out.hidden = true; return; }
      const hits = [];
      for (const a of Object.keys(artistIdx)) if (a.toLowerCase().includes(q)) hits.push(['artist', a, a, 'Artist']);
      for (const t of trackIdx.values()) if (t.t.toLowerCase().includes(q)) hits.push(['track', t.t, t.a, 'Song · ' + t.a]);
      for (const al of albumIdx.values()) if (al.al.toLowerCase().includes(q)) hits.push(['album', al.al, al.al, 'Album · ' + al.a]);
      hits.slice(0, 12).forEach(([type, k1, k2, sub]) => {
        const li = el('li'); const b = el('button', '', k1); b.type = 'button'; b.append(el('span', '', sub));
        b.addEventListener('click', () => { out.hidden = true; input.value = ''; type === 'track' ? open('track', k1, k2) : open(type, k1); });
        li.append(b); out.append(li);
      });
      out.hidden = !hits.length;
    });
    box.append(input, out);
  });

  // ---------- detail drawer ----------
  const sparkBars = (box, rows, valueOf, labelOf, h = 120) => {
    const { ctx, w, c } = M.canvas(box, h);
    const max = d3.max(rows, valueOf) || 1; const bw = w / rows.length;
    rows.forEach((r, i) => { ctx.fillStyle = valueOf(r) === max ? M.accent() : M.ink(); ctx.globalAlpha = valueOf(r) === max ? 1 : 0.7; const bh = (h - 18) * valueOf(r) / max; ctx.fillRect(i * bw + bw * 0.15, h - 16 - bh, Math.max(1, bw * 0.7), bh); });
    ctx.globalAlpha = 1; ctx.fillStyle = M.muted(); ctx.font = '400 10px "Gail Rock", monospace'; ctx.textBaseline = 'bottom';
    let last = -99; rows.forEach((r, i) => { const l = labelOf(r, i); if (l && i * bw - last > 40) { ctx.fillText(l, i * bw, h); last = i * bw; } });
    const tip = M.tip(box);
    c.addEventListener('mousemove', (e) => { const i = Math.floor((e.offsetX) / bw); const r = rows[i]; if (r) tip.show(e, r.label, [r.text]); });
    c.addEventListener('mouseleave', () => tip.hide());
  };
  const monthsBetween = (a, b) => { const out = []; let [y, m] = a.split('-').map(Number); const [Y, Mo] = b.split('-').map(Number); while (y < Y || (y === Y && m <= Mo)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } } return out; };
  const stat = (label, value, sub) => { const d = el('div', 'mx-stat'); d.append(el('span', 'mx-label', label), el('b', '', value)); if (sub) d.append(el('span', 'mx-sub', sub)); return d; };

  dash.draw('m-detail', (box) => {
    const det = P().detail;
    const panel = box.querySelector('.mx-drawer-body') || box;
    panel.replaceChildren();
    if (!det) return;
    idx();
    const [type, k1, k2] = det.split('\u0001');
    const head = el('div', 'mx-dhead');
    const close = el('button', 'mx-close', 'Close'); close.type = 'button'; close.addEventListener('click', () => dash.setParams({ detail: null }));
    if (type === 'artist') {
      const a = artistIdx && artistIdx[k1];
      head.append(el('span', 'mx-label', a && a.rank ? `Artist · #${a.rank} all time` : 'Artist'), el('h2', 'mx-dtitle', k1), close);
      panel.append(head);
      if (!a) { panel.append(el('p', 'mx-note', 'No page for this artist yet: only my top 400 or so artists have one.')); return; }
      const g = el('div', 'mx-stats');
      g.append(stat('Plays', fmt(a.plays)), stat('Minutes', fmt(a.mins), `${fmt(Math.round(a.mins / 60))} hours`), stat('Songs', fmt(a.songs)), stat('Share', a.share + '%', 'of all listening'),
        stat('First play', M.day(a.first[0]), a.first[1]), stat('Last play', M.day(a.last)), stat('Best day', `${a.best_day[1]} plays`, M.day(a.best_day[0])), stat('Peak month', M.mon(a.peak_month[0]), `${fmt(a.peak_month[1])} min`),
        stat('Skip rate', a.skip + '%'), stat('Genre', a.genre || '—'));
      panel.append(g);
      const mm = new Map(a.monthly); const months = monthsBetween(a.monthly[0][0], a.monthly[a.monthly.length - 1][0]);
      panel.append(el('h3', '', 'Minutes per month'));
      const b1 = el('div', 'mx-chart'); panel.append(b1);
      sparkBars(b1, months.map((m) => ({ v: mm.get(m) || 0, label: M.mon(m), text: `${fmt(mm.get(m) || 0)} min` })), (r) => r.v, (r, i) => (months[i].endsWith('-01') ? months[i].slice(0, 4) : ''));
      const two = el('div', 'mx-two');
      const c1 = el('div'); c1.append(el('h3', '', 'Around the clock')); const b2 = el('div', 'mx-chart'); c1.append(b2);
      const c2 = el('div'); c2.append(el('h3', '', 'Rank by year'));
      const yl = el('ol', 'mx-list'); a.years.forEach(([y, m, rk]) => { const li = el('li'); li.append(el('span', 'n', String(y)), el('div', 't', rk ? `#${rk}` : '—'), el('span', 'v', `${fmt(m)} min`)); yl.append(li); }); c2.append(yl);
      two.append(c1, c2); panel.append(two);
      requestAnimationFrame(() => { const H = 220; const { ctx, w } = M.canvas(b2, H); V.clock(ctx, w / 2, H / 2, Math.min(w, H) / 2 - 18, a.clock, theme(), { hi: d3.maxIndex(a.clock) }); });
      panel.append(el('h3', '', 'Top songs'));
      const tl = el('ol', 'mx-list'); a.tracks.forEach(([t, pl, mi], i) => { const li = el('li'); const b = el('button', 'mx-link', t); b.type = 'button'; b.addEventListener('click', () => open('track', t, k1)); const tt = el('div', 't'); tt.append(b); li.append(el('span', 'n', String(i + 1)), tt, el('span', 'v', `${fmt(pl)} plays · ${fmt(mi)} min`)); tl.append(li); }); panel.append(tl);
      if (a.albums.length) { panel.append(el('h3', '', 'Albums')); const al = el('ol', 'mx-list'); a.albums.forEach(([n, pl], i) => { const li = el('li'); const b = el('button', 'mx-link', n); b.type = 'button'; b.addEventListener('click', () => open('album', n)); const tt = el('div', 't'); tt.append(b); li.append(el('span', 'n', String(i + 1)), tt, el('span', 'v', `${fmt(pl)} plays`)); al.append(li); }); panel.append(al); }
    } else if (type === 'track') {
      const t = trackIdx && trackIdx.get(k1 + '\u0001' + k2);
      const ab = el('button', 'mx-link', k2); ab.type = 'button'; ab.addEventListener('click', () => open('artist', k2));
      head.append(el('span', 'mx-label', t && t.rank ? `Song · #${t.rank} all time` : 'Song'), el('h2', 'mx-dtitle', k1), ab, close); panel.append(head);
      if (!t) { panel.append(el('p', 'mx-note', 'No page for this song: pages cover my top 1,500 songs and current top lists.')); return; }
      const g = el('div', 'mx-stats');
      g.append(stat('Plays', fmt(t.plays)), stat('Minutes', fmt(t.mins)), stat('Skip rate', t.skip + '%'), stat('First play', M.day(t.first)), stat('Last play', M.day(t.last)), stat('Best day', `${t.best_day[1]} plays`, M.day(t.best_day[0])));
      if (t.al) { const b = el('button', 'mx-link', t.al); b.type = 'button'; b.addEventListener('click', () => open('album', t.al)); const s = stat('Album', ''); s.querySelector('b').append(b); g.append(s); }
      panel.append(g);
      const mm = new Map(t.monthly); const months = monthsBetween(t.monthly[0][0], t.monthly[t.monthly.length - 1][0]);
      panel.append(el('h3', '', 'Plays per month')); const b1 = el('div', 'mx-chart'); panel.append(b1);
      sparkBars(b1, months.map((m) => ({ v: mm.get(m) || 0, label: M.mon(m), text: `${mm.get(m) || 0} plays` })), (r) => r.v, (r, i) => (months[i].endsWith('-01') ? months[i].slice(0, 4) : ''));
      panel.append(el('h3', '', 'Plays by hour of day')); const b2 = el('div', 'mx-chart'); panel.append(b2);
      sparkBars(b2, t.clock.map((v, h) => ({ v, label: `${h}:00`, text: `${v} plays` })), (r) => r.v, (r, i) => (i % 6 === 0 ? `${i}:00` : ''), 100);
    } else if (type === 'album') {
      const a = albumIdx && albumIdx.get(k1);
      head.append(el('span', 'mx-label', a && a.rank ? `Album · #${a.rank} all time` : 'Album'), el('h2', 'mx-dtitle', k1), close);
      if (a) { const ab = el('button', 'mx-link', a.a); ab.type = 'button'; ab.addEventListener('click', () => open('artist', a.a)); head.insertBefore(ab, close); }
      panel.append(head);
      if (!a) { panel.append(el('p', 'mx-note', 'No page for this album: pages cover my top 400 albums.')); return; }
      const g = el('div', 'mx-stats'); g.append(stat('Plays', fmt(a.plays)), stat('Minutes', fmt(a.mins)), stat('Songs played', fmt(a.songs)), stat('First play', M.day(a.first)), stat('Last play', M.day(a.last))); panel.append(g);
      const mm = new Map(a.monthly); const months = monthsBetween(a.monthly[0][0], a.monthly[a.monthly.length - 1][0]);
      panel.append(el('h3', '', 'Plays per month')); const b1 = el('div', 'mx-chart'); panel.append(b1);
      sparkBars(b1, months.map((m) => ({ v: mm.get(m) || 0, label: M.mon(m), text: `${mm.get(m) || 0} plays` })), (r) => r.v, (r, i) => (months[i].endsWith('-01') ? months[i].slice(0, 4) : ''));
      panel.append(el('h3', '', 'Songs')); const tl = el('ol', 'mx-list'); a.tracks.forEach(([t, pl], i) => { const li = el('li'); const b = el('button', 'mx-link', t); b.type = 'button'; b.addEventListener('click', () => open('track', t, a.a)); const tt = el('div', 't'); tt.append(b); li.append(el('span', 'n', String(i + 1)), tt, el('span', 'v', `${fmt(pl)} plays`)); tl.append(li); }); panel.append(tl);
    }
  });
  dash.onData(() => { document.querySelectorAll('.mx-drawer').forEach((d) => { d.hidden = !P().detail; }); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && P().detail) dash.setParams({ detail: null }); });

  // =====================================================================
  // RECORD: history as objects, for music, TV, books and the watch log
  // =====================================================================
  const MEDIA = [['music', 'Music'], ['tv', 'TV'], ['books', 'Books'], ['watch', 'Watch log']];
  const medium = () => P().rmedium || 'music';
  dash.draw('r-medium', (box) => M.chips(box, MEDIA, medium(), (v) => dash.setParams({ rmedium: v })));
  dash.onData(() => {
    const md = medium();
    document.querySelectorAll('[data-media]').forEach((s) => { s.hidden = !s.dataset.media.split(' ').includes(md); });
  });

  // per-medium "record" rows: [date, amount, key]
  function recordRows(md) {
    if (md === 'music') { const v = M.get('views'); return v ? { rows: v.record, unit: 'min', what: 'top artist' } : null; }
    if (md === 'tv') { const v = M.get('tv'); return v ? { rows: v.record, unit: 'min', what: 'top show' } : null; }
    if (md === 'books') {
      const b = window.BK ? BK() : M.get('books'); if (!b) return null;
      const r = b.books.filter((x) => x.shelf === 'read' && x.date_read).map((x) => [x.date_read, x.pages || 250, x.genre || 'Untagged', x.title]).sort((a, z) => a[0].localeCompare(z[0]));
      return { rows: r, unit: 'pages', what: 'genre' };
    }
    if (md === 'watch') {
      const m = window.WLMODEL; if (!m || m.status !== 'ok') return null;
      const r = m.watched.filter((w) => w.date && w.status === 'Finished').map((w) => [w.date, w.minutes || 100, w.kind, w.title]).sort((a, z) => a[0].localeCompare(z[0]));
      return { rows: r, unit: 'min', what: 'type' };
    }
    return null;
  }
  const topKeys = (rows) => d3.rollups(rows, (v) => d3.sum(v, (d) => d[1]), (d) => d[2]).filter((d) => d[0]).sort((a, b) => b[1] - a[1]).map((d) => d[0]);
  window.MXREC = { recordRows, topKeys, theme };

  const FORMS = [['barcode', 'Barcode'], ['sleeve', 'Sleeve'], ['punch', 'Punch card']];
  const form = () => (FORMS.some((f) => f[0] === P().rform) ? P().rform : 'barcode');
  const FORM_SUB = { barcode: 'One bar per day · colour is the day\'s top pick', sleeve: 'Every year a track · dots are weeks', punch: 'A spoke per week, a ring per year' };
  dash.draw('r-form', (box) => M.chips(box, FORMS, form(), (v) => dash.setParams({ rform: v })));
  // draws one form of the record into a box; shared with the Studio so the poster matches the page
  function drawForm(ctx, fm, x, y, w, h, days, colorOf, t, R, o = {}) {
    const years = new Set(days.map((r) => r[0].slice(0, 4)));
    if (fm === 'sleeve') return V.sleeve(ctx, x, y, w, h, days, colorOf, t, { unit: R.unit, what: R.what, title: `Media Index · ${o.mediumName || MEDIA_NAME[medium()] || medium()}`, ...o });
    if (fm === 'punch') return V.punch(ctx, x + w / 2, y + h / 2, Math.min(w, h) / 2 - 44, days, colorOf, t, o);
    return V.barcode(ctx, x, y, w, h, days, colorOf, t, o);
  }
  const MEDIA_NAME = { music: 'Music', tv: 'Apple TV', books: 'Books', watch: 'Watch log' };
  const formHeight = (fm, w, yrs = 12) => (fm === 'barcode' ? Math.max(300, Math.min(420, w * 0.42)) : fm === 'sleeve' ? (w > 640 ? 110 + Math.ceil(yrs / 2) * 92 : 110 + yrs * 92) : Math.min(760, Math.max(360, w)));
  window.MXREC.drawForm = drawForm; window.MXREC.FORMS = FORMS; window.MXREC.formHeight = formHeight;

  dash.draw('r-record', (box) => {
    const R = recordRows(medium());
    if (!R) { box.replaceChildren(); box.textContent = 'Loading…'; return; }
    const fm = form();
    document.querySelectorAll('#record-card .mx-row .mx-label').forEach((n) => { n.textContent = FORM_SUB[fm]; });
    const keys = topKeys(R.rows); const colorOf = M.palette(keys, 8);
    const days = R.rows.map((r) => [r[0], r[1], r[2]]);
    const H = formHeight(fm, box.clientWidth, new Set(days.map((r) => r[0].slice(0, 4))).size);
    const { ctx, w, c } = M.canvas(box, H);
    const d0 = Date.parse(days[0][0] + 'T00:00:00Z'), N = Math.round((Date.parse(days[days.length - 1][0] + 'T00:00:00Z') - d0) / 864e5) + 1;
    let look = null;
    const paint = (limit) => { ctx.clearRect(0, 0, w, H); look = drawForm(ctx, fm, 0, 0, w, H, days, colorOf, theme(), R, { limit }); };
    // the record draws itself the first time it is seen, then a scrubber lets me wind it back
    const scrub = el('input', 'mx-scrub'); scrub.type = 'range'; scrub.min = 0; scrub.max = N; scrub.value = N; scrub.setAttribute('aria-label', 'Wind the record back');
    const scrubL = el('span', 'mx-label', 'Today');
    const setScrub = (v) => { scrub.value = v; scrubL.textContent = v >= N ? 'Today' : M.day(new Date(d0 + v * 864e5).toISOString().slice(0, 10)); };
    let cancel = M.once(`record-${fm}-${medium()}`, 2600, (t) => { paint(Math.round(t * N)); setScrub(Math.round(t * N)); });
    scrub.addEventListener('input', () => { if (cancel) { cancel(); cancel = null; } paint(+scrub.value); setScrub(+scrub.value); });
    const tip = M.tip(box);
    const byDay = new Map(R.rows.map((r) => [r[0], r]));
    c.addEventListener('mousemove', (e) => { const r = look && look(e.offsetX, e.offsetY); if (!r) return tip.hide(); const full = byDay.get(r[0]); const extra = typeof r[3] === 'string' ? r[3] : (full && full[3]) || ''; tip.show(e, (r[3] && r[3].startsWith('week') ? 'Week of ' : '') + M.day(r[0]), [`${fmt(r[1])} ${R.unit}`, `${R.what}: ${r[2] || '—'}`, extra].filter(Boolean)); });
    c.addEventListener('mouseleave', () => tip.hide());
    const sr = el('div', 'mx-scrubrow'); sr.append(el('span', 'mx-label', days[0][0].slice(0, 4)), scrub, scrubL); box.append(sr);
    const lg = el('div', 'mx-legend'); keys.slice(0, 8).forEach((k) => { const s = el('span'); const i = el('i'); i.style.background = colorOf(k); s.append(i, el('span', '', k)); lg.append(s); });
    box.append(lg);
  });

  // ---- The Race ----
  let raceTimer = null;
  function raceFrames(md) {
    if (md === 'music') {
      if (!M.ok('artists')) return null;
      const A = dash.raw('artists');
      const names = Object.keys(A).filter((a) => A[a].rank && A[a].rank <= 60);
      const months = [...new Set(names.flatMap((a) => A[a].monthly.map((m) => m[0])))].sort();
      return { months, series: names.map((a) => ({ k: a, m: new Map(A[a].monthly) })), unit: 'hours', div: 60 };
    }
    if (md === 'tv') {
      const t = M.get('tv'); if (!t) return null;
      const by = d3.group(t.monthly_shows, (r) => r[1]);
      const months = [...new Set(t.monthly_shows.map((r) => r[0]))].sort();
      return { months, series: [...by].map(([k, v]) => ({ k, m: new Map(v.map((r) => [r[0], r[2]])) })), unit: 'hours', div: 60 };
    }
    if (md === 'books' || md === 'watch') {
      const R = recordRows(md); if (!R) return null;
      const by = d3.group(R.rows, (r) => r[2]);
      const months = [...new Set(R.rows.map((r) => r[0].slice(0, 7)))].sort();
      return { months, series: [...by].map(([k, v]) => ({ k, m: d3.rollup(v, (x) => x.length, (r) => r[0].slice(0, 7)) })), unit: md === 'books' ? 'books' : 'titles', div: 1 };
    }
    return null;
  }
  window.MXREC.raceFrames = raceFrames;
  dash.draw('r-race', (box) => {
    const F = raceFrames(medium());
    box.replaceChildren();
    if (!F) { box.textContent = 'Loading…'; return; }
    const allMonths = (() => { const out = []; let [y, m] = F.months[0].split('-').map(Number); const last = F.months[F.months.length - 1]; for (;;) { const k = `${y}-${String(m).padStart(2, '0')}`; out.push(k); if (k >= last) break; m++; if (m > 12) { m = 1; y++; } } return out; })();
    const cum = F.series.map((s) => { let acc = 0; return { k: s.k, v: allMonths.map((mo) => (acc += (s.m.get(mo) || 0) / F.div)) }; });
    const ctrl = el('div', 'mx-row');
    const play = el('button', 'mx-btn mx-race-play', 'Play'); play.type = 'button';
    const slider = el('input', 'mx-slider'); slider.type = 'range'; slider.min = 0; slider.max = allMonths.length - 1; slider.value = allMonths.length - 1; slider.setAttribute('aria-label', 'Month');
    const lab = el('span', 'mx-label', '');
    ctrl.append(play, slider, lab); box.append(ctrl);
    const area = el('div', 'mx-race'); box.append(area);
    const colorOf = M.palette(cum.map((c) => c.k).sort((a, b) => cum.find((x) => x.k === b).v.at(-1) - cum.find((x) => x.k === a).v.at(-1)), 8);
    const N = 10;
    const render = (i) => {
      lab.textContent = M.monLong(allMonths[i]);
      const top = cum.map((c) => ({ k: c.k, v: c.v[i] })).filter((d) => d.v > 0).sort((a, b) => b.v - a.v).slice(0, N);
      const max = top[0] ? top[0].v : 1;
      const have = new Map([...area.children].map((n) => [n.dataset.k, n]));
      top.forEach((d, rank) => {
        let row = have.get(d.k);
        if (!row) { row = el('div', 'mx-race-row'); row.dataset.k = d.k; row.append(el('span', 'mx-race-name', d.k), el('i'), el('b')); area.append(row); }
        have.delete(d.k);
        row.style.transform = `translateY(${rank * 34}px)`; row.style.opacity = 1;
        const bar = row.querySelector('i'); bar.style.width = `calc((100% - 13rem) * ${d.v / max})`; bar.style.background = colorOf(d.k);
        row.querySelector('b').textContent = `${fmt(Math.round(d.v))} ${F.unit}`;
      });
      have.forEach((n) => { n.style.opacity = 0; n.style.transform = `translateY(${N * 34}px)`; });
    };
    area.style.height = (N * 34) + 'px';
    slider.addEventListener('input', () => { stop(); render(+slider.value); });
    const stop = () => { clearInterval(raceTimer); raceTimer = null; play.textContent = 'Play'; };
    play.addEventListener('click', () => {
      if (raceTimer) return stop();
      if (+slider.value >= allMonths.length - 1) slider.value = 0;
      play.textContent = 'Pause';
      raceTimer = setInterval(() => { const v = +slider.value + 1; if (v >= allMonths.length) return stop(); slider.value = v; render(v); }, 260);
    });
    render(+slider.value);
  });

  // ---- Eras streamgraph ----
  function erasData(md) {
    if (md === 'music') {
      if (!M.ok('artists')) return null;
      const A = dash.raw('artists'); const keys = Object.keys(A).filter((a) => A[a].rank && A[a].rank <= 14).sort((a, b) => A[a].rank - A[b].rank);
      const cols = [...new Set(keys.flatMap((k) => A[k].monthly.map((m) => m[0])))].sort();
      const maps = Object.fromEntries(keys.map((k) => [k, new Map(A[k].monthly)]));
      return { cols, keys, val: (c, k) => maps[k].get(c) || 0, label: (c) => c };
    }
    if (md === 'tv') {
      const t = M.get('tv'); if (!t) return null;
      const keys = t.shows.slice(0, 12).map((s) => s.show); const cols = [...new Set(t.monthly_shows.map((r) => r[0]))].sort();
      const m = new Map(t.monthly_shows.map((r) => [r[0] + '|' + r[1], r[2]]));
      return { cols, keys, val: (c, k) => m.get(c + '|' + k) || 0, label: (c) => c };
    }
    const R = recordRows(md); if (!R) return null;
    const keys = topKeys(R.rows).slice(0, 10);
    const q = (d) => `${d.slice(0, 4)} Q${Math.floor((+d.slice(5, 7) - 1) / 3) + 1}`;
    const cols = [...new Set(R.rows.map((r) => q(r[0])))].sort();
    const m = d3.rollup(R.rows, (v) => v.length, (r) => q(r[0]), (r) => r[2]);
    return { cols, keys, val: (c, k) => (m.get(c) && m.get(c).get(k)) || 0, label: (c) => c };
  }
  dash.draw('r-eras', (box) => {
    const E = erasData(medium()); if (!E) { box.replaceChildren(); box.textContent = 'Loading…'; return; }
    const H = 380; const { ctx, w, c } = M.canvas(box, H);
    const colorOf = M.palette(E.keys, 8);
    const keyColor = (k) => { const i = E.keys.indexOf(k); return i < 8 ? colorOf(k) : M.css(i % 2 ? '--dim' : '--muted'); };
    let S = null; let grow = 1;
    const paintEras = () => {
      ctx.clearRect(0, 0, w, H); S = V.stream(ctx, 0, 10, w, H - 40, E.cols, E.keys, (c, k) => E.val(c, k) * grow, keyColor, theme());
      ctx.fillStyle = M.muted(); ctx.font = '400 10px "Gail Rock", monospace'; ctx.textAlign = 'center';
      let last = -99; E.cols.forEach((col, i) => { const x = S.xs(i); const yr = col.slice(0, 4); if ((col.endsWith('-01') || col.endsWith('Q1') || i === 0) && x - last > 44) { ctx.fillText(yr, x, H - 6); last = x; } });
    };
    M.once('eras-' + medium(), 1800, (t) => { grow = Math.max(0.02, t); paintEras(); });
    const tip = M.tip(box);
    c.addEventListener('mousemove', (e) => {
      const i = Math.round(S.xs.invert(e.offsetX)); if (i < 0 || i >= E.cols.length) return tip.hide();
      const y = S.ys.invert(e.offsetY); const s = S.st.find((s) => s[i][0] <= y && y <= s[i][1]);
      if (!s) return tip.hide();
      tip.show(e, E.cols[i], [`${s.key}: ${fmt(Math.round(s[i][1] - s[i][0]))}`]);
    });
    c.addEventListener('mouseleave', () => tip.hide());
    const lg = el('div', 'mx-legend'); E.keys.forEach((k) => { const s = el('span'); const i = el('i'); i.style.background = keyColor(k); s.append(i, el('span', '', k)); lg.append(s); }); box.append(lg);
  });

  // ---- Around the clock ----
  dash.draw('r-clock', (box) => {
    box.replaceChildren();
    const md = medium();
    const rows = md === 'music' ? (M.get('views') || {}).clock_artists?.[P().rclock || 'life'] : md === 'tv' ? (M.get('tv') || {}).clock?.map((h) => ({ hour: h.hour, mins: h.mins, artists: h.shows })) : null;
    if (!rows) return;
    if (md === 'music') M.chips(box.appendChild(el('div', 'mx-chips')), [['life', 'Lifetime'], ['12m', 'Last 12 months']], P().rclock || 'life', (v) => dash.setParams({ rclock: v }));
    const three = rows[3];
    const hero = el('p', 'mx-hero-line');
    hero.append(el('span', 'mx-label', md === 'music' ? 'My 3 AM artist' : 'My 3 AM show'), el('b', '', three.artists[0] ? three.artists[0][0] : 'Nothing at 3 AM'));
    box.append(hero);
    const two = el('div', 'mx-clockgrid');
    const cbox = el('div', 'mx-chart'); two.append(cbox);
    const list = el('ol', 'mx-hours');
    const max = d3.max(rows, (r) => r.mins) || 1;
    rows.forEach((r) => {
      const li = el('li'); const h = r.hour;
      li.append(el('span', 'mx-label', `${h === 0 ? 12 : h > 12 ? h - 12 : h}${h < 12 ? 'a' : 'p'}`));
      const b = el('i'); b.style.width = (100 * r.mins / max) + '%'; if (h === 3) b.classList.add('hi');
      li.append(b, el('span', 't', r.artists[0] ? r.artists[0][0] : '—'), el('span', 'v', r.artists[1] ? r.artists[1][0] : ''));
      list.append(li);
    });
    two.append(list); box.append(two);
    requestAnimationFrame(() => { const H = 300; const { ctx, w } = M.canvas(cbox, H); V.clock(ctx, w / 2, H / 2, Math.min(w, H) / 2 - 20, rows.map((r) => r.mins), theme(), { hi: 3 }); });
  });

  // ---- Love / hate ----
  dash.draw('r-love', (box) => {
    box.replaceChildren();
    const md = medium();
    if (md === 'music') {
      if (!M.ok('tracks')) return;
      const T = dash.raw('tracks').filter((t) => t.plays >= 20);
      const H = 420; const { ctx, w, c } = M.canvas(box, H);
      const x = d3.scaleLog([20, d3.max(T, (t) => t.plays)], [44, w - 10]); const y = d3.scaleLinear([0, 100], [H - 30, 12]);
      ctx.strokeStyle = M.line(); ctx.lineWidth = 1; ctx.fillStyle = M.muted(); ctx.font = '400 10px "Gail Rock", monospace';
      [0, 25, 50, 75, 100].forEach((v) => { ctx.beginPath(); ctx.moveTo(44, y(v)); ctx.lineTo(w, y(v)); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(v + '%', 38, y(v) + 3); });
      [20, 50, 100, 200, 500, 1000].forEach((v) => { if (v <= x.domain()[1]) { ctx.textAlign = 'center'; ctx.fillText(v, x(v), H - 10); } });
      const q = [['LOVED', 'many plays, rarely skipped', w - 10, y(4), 'right'], ['SKIP BAIT', 'played, then skipped', 50, y(96), 'left'], ['WORN OUT', 'many plays, often skipped', w - 10, y(96), 'right']];
      ctx.textAlign = 'left';
      T.forEach((t) => { ctx.fillStyle = t.skip < 8 && t.plays > 150 ? M.accent() : M.ink(); ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.arc(x(t.plays), y(t.skip), 2.4, 0, Math.PI * 2); ctx.fill(); });
      ctx.globalAlpha = 1;
      q.forEach(([a, b, px, py, al]) => { ctx.textAlign = al; ctx.fillStyle = M.ink(); ctx.font = '700 11px "Gail Rock", monospace'; ctx.fillText(a, px, py); ctx.fillStyle = M.muted(); ctx.font = '400 10px "Gail Rock", monospace'; ctx.fillText(b, px, py + 13); });
      const tip = M.tip(box); const pts = T.map((t) => [x(t.plays), y(t.skip), t]);
      c.addEventListener('mousemove', (e) => { const p = d3.least(pts, (p) => Math.hypot(p[0] - e.offsetX, p[1] - e.offsetY)); if (!p || Math.hypot(p[0] - e.offsetX, p[1] - e.offsetY) > 10) return tip.hide(); tip.show(e, p[2].t, [p[2].a, `${fmt(p[2].plays)} plays · skipped ${p[2].skip}%`]); });
      c.addEventListener('mouseleave', () => tip.hide());
      c.addEventListener('click', (e) => { const p = d3.least(pts, (p) => Math.hypot(p[0] - e.offsetX, p[1] - e.offsetY)); if (p && Math.hypot(p[0] - e.offsetX, p[1] - e.offsetY) < 10) open('track', p[2].t, p[2].a); });
      box.append(el('p', 'mx-note', 'Songs with 20 plays or more. Across: plays (log scale). Up: share of plays I skipped. Orange: my most-loved songs. Click a dot for its page.'));
    } else if (md === 'books') {
      const b = window.BK ? BK() : M.get('books'); if (!b) return;
      const r = b.books.filter((x) => x.shelf === 'read' && x.rating > 0);
      const two = el('div', 'mx-two');
      [['Loved', [...r].sort((a, z) => z.rating - a.rating).slice(0, 10)], ['Not for me', [...r].sort((a, z) => a.rating - z.rating).slice(0, 10)]].forEach(([h, list]) => {
        const c = el('div'); c.append(el('h3', '', h)); const ol = el('ol', 'mx-list');
        list.forEach((x, i) => { const li = el('li'); const t = el('div', 't', x.title); t.append(el('span', '', x.author)); li.append(el('span', 'n', String(i + 1)), t, el('span', 'v', '★ ' + x.rating)); ol.append(li); });
        c.append(ol); two.append(c);
      });
      box.append(two);
    } else if (md === 'watch' || md === 'tv') {
      box.append(el('p', 'mx-note', 'For films and shows, "love or hate" is my rating against the crowd: see Me vs the crowd in the Watch section.'));
      const b = el('button', 'mx-btn', 'Open Watch'); b.type = 'button'; b.addEventListener('click', () => { dash.setParams({ tab: 'watch' }); setTimeout(() => document.getElementById('I-vs-crowd')?.scrollIntoView(), 60); }); box.append(b);
    }
  });

  // ---- Constellation ----
  let constCache = {};
  function constData(md) {
    if (md === 'music') { const v = M.get('views'); if (!v) return null; return { nodes: v.constellation.nodes, edges: v.constellation.edges.sort((a, b) => b[2] - a[2]).slice(0, 220), colorKey: 'genre', note: 'My top 60 artists. Lines join artists played in the same sitting (no 30-minute gap); thicker means more shared sessions. Colour is genre.' }; }
    if (md === 'watch') {
      const m = window.WLMODEL; if (!m || m.status !== 'ok') return null;
      const cnt = new Map(), pairs = new Map();
      m.watched.forEach((w) => { const gs = [...new Set((w.genres || '').split(', ').filter(Boolean))]; gs.forEach((g) => cnt.set(g, (cnt.get(g) || 0) + 1)); for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) { const k = [gs[i], gs[j]].sort().join('|'); pairs.set(k, (pairs.get(k) || 0) + 1); } });
      const nodes = [...cnt].filter(([, n]) => n >= 3).map(([g, n]) => ({ id: g, mins: n, genre: g }));
      const ids = new Set(nodes.map((n) => n.id));
      const edges = [...pairs].map(([k, n]) => [...k.split('|'), n]).filter((e) => ids.has(e[0]) && ids.has(e[1]) && e[2] >= 2);
      return { nodes, edges, colorKey: 'id', note: 'Genres from everything I\'ve finished. Lines join genres that share a title; bigger means more titles.' };
    }
    if (md === 'books') {
      const b = window.BK ? BK() : M.get('books'); if (!b) return null;
      const r = b.books.filter((x) => x.shelf === 'read' && x.genre);
      const authors = d3.rollups(r, (v) => v.length, (x) => x.author).filter((a) => a[1] >= 1);
      const genres = d3.rollups(r, (v) => v.length, (x) => x.genre);
      const nodes = [...genres.map(([g, n]) => ({ id: g, mins: n * 3, genre: g })), ...authors.filter((a) => a[1] >= 2).map(([a, n]) => ({ id: a, mins: n, genre: r.find((x) => x.author === a).genre }))];
      const ids = new Set(nodes.map((n) => n.id));
      const edges = d3.rollups(r, (v) => v.length, (x) => x.author, (x) => x.genre).flatMap(([a, gs]) => gs.map(([g, n]) => [a, g, n])).filter((e) => ids.has(e[0]) && ids.has(e[1]));
      return { nodes, edges, colorKey: 'genre', note: 'Genres I read (big) and the authors I\'ve read twice or more, joined to their genre.' };
    }
    return null;
  }
  dash.draw('r-const', (box) => {
    const md = medium(); const C = constData(md);
    if (!C) { box.replaceChildren(); box.textContent = md === 'tv' ? 'TV viewing has no co-watching links; try Music, Books or Watch log.' : 'Loading…'; return; }
    const H = Math.min(640, Math.max(420, box.clientWidth * 0.7)); const { ctx, w, c } = M.canvas(box, H);
    const key = md + w;
    const L = constCache[key] || (constCache[key] = V.layout(C.nodes, C.edges, w, H));
    const gkeys = topKeys(C.nodes.map((n) => [0, n.mins, n.genre]));
    const colorOf = M.palette(gkeys, 8);
    V.constellation(ctx, 0, 0, w, H, L, colorOf, theme(), { labels: md === 'music' ? 24 : 40 });
    const tip = M.tip(box);
    c.addEventListener('mousemove', (e) => { const n = d3.least(L.ns, (n) => Math.hypot(n.x - e.offsetX, n.y - e.offsetY)); if (!n || Math.hypot(n.x - e.offsetX, n.y - e.offsetY) > n.r + 6) return tip.hide(); const links = L.ls.filter((l) => l.source === n || l.target === n).sort((a, b) => b.w - a.w).slice(0, 4).map((l) => (l.source === n ? l.target.id : l.source.id)); tip.show(e, n.id, [n.genre && n.genre !== n.id ? n.genre : '', links.length ? 'Closest: ' + links.join(', ') : ''].filter(Boolean)); });
    c.addEventListener('mouseleave', () => tip.hide());
    if (md === 'music') c.addEventListener('click', (e) => { const n = d3.least(L.ns, (n) => Math.hypot(n.x - e.offsetX, n.y - e.offsetY)); if (n && Math.hypot(n.x - e.offsetX, n.y - e.offsetY) < n.r + 6) open('artist', n.id); });
    const lg = el('div', 'mx-legend'); gkeys.slice(0, 8).forEach((k) => { const s = el('span'); const i = el('i'); i.style.background = colorOf(k); s.append(i, el('span', '', k)); lg.append(s); }); box.append(lg, el('p', 'mx-note', C.note));
  });

  // ---- Pulse ----
  function pulseRows(md) {
    if (md === 'music') { const v = M.get('views'); return v ? Object.entries(v.pulse).map(([y, values]) => ({ label: y, values })) : null; }
    if (md === 'tv') { const t = M.get('tv'); return t ? Object.entries(t.pulse).map(([y, values]) => ({ label: y, values })) : null; }
    const R = recordRows(md); if (!R) return null;
    const wk = (d) => { const dt = new Date(d + 'T00:00:00Z'); const s = Date.UTC(dt.getUTCFullYear(), 0, 1); return Math.min(51, Math.floor((dt - s) / 864e5 / 7)); };
    const by = d3.group(R.rows, (r) => r[0].slice(0, 4));
    return [...by].sort().map(([y, v]) => { const a = new Array(52).fill(0); v.forEach((r) => { a[wk(r[0])] += r[1]; }); return { label: y, values: a }; });
  }
  window.MXREC.pulseRows = pulseRows; window.MXREC.erasData = erasData; window.MXREC.constData = constData;
  dash.draw('r-pulse', (box) => {
    const rows = pulseRows(medium()); if (!rows) { box.replaceChildren(); box.textContent = 'Loading…'; return; }
    const H = Math.max(320, rows.length * 46 + 80); const { ctx, w } = M.canvas(box, H);
    M.once('pulse-' + medium(), 2000, (t) => { ctx.clearRect(0, 0, w, H); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 60 + (w - 60) * t, H); ctx.clip(); V.pulse(ctx, 0, 0, w, H, rows, theme(), { font: 11 }); ctx.restore(); });
    box.append(el('p', 'mx-note', 'One line per year, January on the left. Height is how much I listened, watched or read that week; the orange line is the latest year.'));
  });
})();
