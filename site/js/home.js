/* Index (cross-media home), Discover, and Data (download every source). */
(() => {
  const { el, fmt } = M;
  const P = () => dash.params();
  const TODAY = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const YEAR = TODAY.slice(0, 4);

  // keep a copy of the Watch Log model for the cross-media views
  let sig = '';
  if (window.wl) wl.onModel((m) => {
    window.WLMODEL = m;
    const s = m.status === 'ok' ? `${m.watched.length}|${m.list.length}|${wl.state.logs.length}` : m.status;
    if (s !== sig) { sig = s; ['h-tiles', 'h-month', 'h-cal', 'r-record', 'r-race', 'r-eras', 'r-const', 'r-pulse', 'r-wheel', 'r-strands', 'wv-eras', 'wv-wheel', 'wv-strands', 'wv-punch', 'wv-flow', 'wv-week', 'st-preview'].forEach((n) => dash.draw(n)); }
  });

  // ---------------- Index ----------------
  dash.draw('h-tiles', (box) => {
    box.replaceChildren();
    const hd = dash.data('headline'), mo = M.get('moments'), tv = M.get('tv'), b = window.BK && BK(), wm = window.WLMODEL;
    const tiles = [
      ['Music, all time', hd.status === 'ok' ? fmt(Math.round(+hd.data[0].hours)) : '–', 'hours since 2015-07'],
      [`Music, ${YEAR}`, mo && mo.years[YEAR] ? fmt(Math.round(mo.years[YEAR].mins / 60)) : '–', 'hours, through 2026-10-24'],
      ['Finished watching', wm && wm.status === 'ok' ? fmt(wm.summary.finished_ytd) : '–', `titles in ${YEAR}, from my watch log`],
      ['Books read', b ? fmt(b.books.filter((x) => x.shelf === 'read' && (x.date_read || '').startsWith(YEAR)).length) : '–', `in ${YEAR}, from my shelf`],
      ['Apple TV app', tv ? fmt(tv.totals.hours) : '–', `hours across ${tv ? fmt(tv.totals.shows) : '–'} shows since 2019`],
      ['Workouts with music', M.ok('wk_sport_kpi') ? fmt(d3.sum(dash.data('wk_sport_kpi').data, (r) => +r.workouts)) : '–', 'Strava sessions matched to what played'],
    ];
    tiles.forEach(([l, v, s]) => { const t = el('div', 'mx-tile'); t.append(el('span', 'mx-label', l), el('span', 'mx-big', v), el('span', 'mx-sub', s)); box.append(t); });
  });

  // months that have anything in them, newest first
  function allMonths() {
    const mo = M.get('moments'); const set = new Set(mo ? Object.keys(mo.months) : []);
    const b = window.BK && BK(); if (b) b.books.forEach((x) => x.date_read && set.add(x.date_read.slice(0, 7)));
    const wm = window.WLMODEL; if (wm && wm.status === 'ok') wm.watched.forEach((w) => w.month && set.add(w.month));
    return [...set].filter((m) => m >= '2015-07').sort().reverse();
  }
  window.MXH = { allMonths, monthMedia };
  function monthMedia(m) {
    const mo = M.get('moments'), tv = M.get('tv'), b = window.BK && BK(), wm = window.WLMODEL;
    const mm = mo && mo.months[m];
    return {
      music: mm || null,
      watched: wm && wm.status === 'ok' ? wm.watched.filter((w) => w.month === m && w.status === 'Finished').sort((a, z) => (z.rating ?? -1) - (a.rating ?? -1)) : [],
      books: b ? b.books.filter((x) => x.shelf === 'read' && (x.date_read || '').startsWith(m)).sort((a, z) => z.rating - a.rating) : [],
      tv: tv ? tv.monthly_shows.filter((r) => r[0] === m).sort((a, z) => z[2] - a[2]) : [],
    };
  }
  dash.draw('h-month-pick', (box) => {
    const months = allMonths(); if (!months.length) return;
    let s = box.querySelector('select');
    if (!s) { s = el('select', 'mx-select'); s.id = 'h-month-select'; s.setAttribute('aria-label', 'Month'); s.addEventListener('change', () => dash.setParams({ hmonth: s.value })); box.append(s); }
    s.replaceChildren(...months.map((m) => new Option(M.monLong(m), m)));
    s.value = P().hmonth || months[0];
  });
  dash.draw('h-month', (box) => {
    box.replaceChildren();
    const months = allMonths(); if (!months.length) return;
    const m = P().hmonth || months[0];
    const D = monthMedia(m);
    const col = (title, items, empty) => {
      const c = el('div', 'mx-mcol'); c.append(el('span', 'mx-label', title));
      const ol = el('ol', 'mx-list'); items.forEach(([a, b, v], i) => { const li = el('li'); const t = el('div', 't', a); if (b) t.append(el('span', '', b)); li.append(el('span', 'n', String(i + 1)), t, el('span', 'v', v || '')); ol.append(li); });
      if (!items.length) ol.append(el('li', 'mx-empty', empty));
      c.append(ol); return c;
    };
    const g = el('div', 'mx-month');
    g.append(
      col('Albums', D.music ? D.music.albums.map(([a, ar, n]) => [a, ar, `${n} plays`]) : [], 'No music logged.'),
      col('Songs', D.music ? D.music.tracks.map(([t, a, n]) => [t, a, `${n}×`]) : [], 'No music logged.'),
      col('Watched', D.watched.slice(0, 6).map((w) => [w.title, `${w.kind} · ${w.platform}`, w.rating != null ? `${w.rating}/10` : ''])
        .concat(D.watched.length ? [] : D.tv.slice(0, 4).map(([, s, mins]) => [s, 'Apple TV app', `${fmt(mins)} min`])), 'Nothing finished.'),
      col('Read', D.books.map((x) => [x.title, x.author, x.rating ? `★ ${x.rating}` : '']), 'No books finished.'));
    box.append(g);
    if (D.music) box.append(el('p', 'mx-note', `${fmt(Math.round(D.music.mins / 60))} hours of music, ${fmt(D.music.plays)} plays, mostly ${D.music.genre || 'mixed'}. Turn this month into a carousel in Studio › Month in media.`));
  });

  // media calendar: last 365 days, one strip per medium
  dash.draw('h-cal', (box) => {
    const v = M.get('views'), tv = M.get('tv'), b = window.BK && BK(), wm = window.WLMODEL;
    if (!v) { box.replaceChildren(); return; }
    const end = new Date(v.record[v.record.length - 1][0] + 'T00:00:00Z').getTime() > Date.parse(TODAY) ? Date.parse(TODAY) : Date.parse(TODAY);
    const days = 365, start = end - (days - 1) * 864e5;
    const key = (t) => new Date(t).toISOString().slice(0, 10);
    const rows = [
      ['Music', new Map(v.record.map((r) => [r[0], r[1]])), 'min'],
      ['Apple TV', new Map((tv ? tv.record : []).map((r) => [r[0], r[1]])), 'min'],
      ['Watched', d3.rollup(wm && wm.status === 'ok' ? wm.watched.filter((w) => w.date) : [], (x) => x.length, (w) => w.date), 'finished'],
      ['Read', d3.rollup(b ? b.books.filter((x) => x.date_read) : [], (x) => x.length, (x) => x.date_read), 'finished'],
    ];
    const H = rows.length * 34 + 30; const { ctx, w, c } = M.canvas(box, H);
    const left = 70, cw = (w - left) / days;
    const acc = M.accent(), ink = M.ink();
    rows.forEach(([name, map, unit], ri) => {
      const y = 6 + ri * 34; const vals = [...map.values()]; const max = d3.quantile(vals.sort(d3.ascending), 0.95) || 1;
      ctx.fillStyle = M.muted(); ctx.font = '400 10px "Gail Rock", monospace'; ctx.textAlign = 'left'; ctx.fillText(name.toUpperCase(), 0, y + 16);
      for (let i = 0; i < days; i++) {
        const k = key(start + i * 864e5), val = map.get(k) || 0;
        ctx.fillStyle = M.line(); ctx.fillRect(left + i * cw, y, Math.max(1, cw - 0.6), 24);
        if (val) { ctx.fillStyle = unit === 'finished' ? acc : ink; ctx.globalAlpha = unit === 'finished' ? 1 : 0.15 + 0.85 * Math.min(1, val / max); ctx.fillRect(left + i * cw, y, Math.max(1, cw - 0.6), 24); ctx.globalAlpha = 1; }
      }
    });
    ctx.fillStyle = M.muted(); ctx.textAlign = 'center';
    for (let i = 0; i < days; i++) { const d = new Date(start + i * 864e5); if (d.getUTCDate() === 1) ctx.fillText(d3.utcFormat('%b')(d).toUpperCase(), left + i * cw, H - 4); }
    const tip = M.tip(box);
    c.addEventListener('mousemove', (e) => { const i = Math.floor((e.offsetX - left) / cw); const ri = Math.floor((e.offsetY - 6) / 34); if (i < 0 || i >= days || ri < 0 || ri >= rows.length) return tip.hide(); const k = key(start + i * 864e5); const val = rows[ri][1].get(k) || 0; tip.show(e, M.day(k), [`${rows[ri][0]}: ${val ? fmt(val) + ' ' + rows[ri][2] : 'nothing'}`]); });
    c.addEventListener('mouseleave', () => tip.hide());
  });

  // ---------------- Discover ----------------
  const STATUS = { new: 'New to me', artist: 'Know the artist', sampled: 'Barely played', played: 'Played' };
  dash.draw('d-controls', (box) => {
    box.replaceChildren();
    M.chips(box.appendChild(el('div', 'mx-chips')), [['vibe', 'By vibe'], ['era', 'By era']], P().dgroup || 'vibe', (v) => dash.setParams({ dgroup: v }));
    M.chips(box.appendChild(el('div', 'mx-chips')), [['all', 'All picks'], ['fresh', 'New or barely played'], ['new', 'Never played']], P().dfilter || 'fresh', (v) => dash.setParams({ dfilter: v }));
  });
  dash.draw('d-picks', (box) => {
    box.replaceChildren(); const r = M.get('recs'); if (!r) return;
    const f = P().dfilter || 'fresh', g = P().dgroup || 'vibe';
    const list = r.filter((x) => f === 'all' || (f === 'new' ? x.status === 'new' : ['new', 'artist', 'sampled'].includes(x.status)));
    const ERA = ['70s', '80s', '90s', '2000s', '2010s', '2020s'];
    const groups = d3.groups(list, (x) => x[g]).sort((a, z) => (g === 'era' ? ERA.indexOf(a[0]) - ERA.indexOf(z[0]) : z[1].length - a[1].length));
    groups.forEach(([name, items]) => {
      const sec = el('section', 'mx-pickgroup');
      sec.append(el('h3', 'mx-grouphead', name), el('span', 'mx-label', `${items.length} picks`));
      const grid = el('div', 'mx-picks');
      items.sort((a, z) => a.year - z.year).forEach((x) => {
        const c = el('article', 'mx-pick s-' + x.status);
        c.append(el('span', 'mx-label', `${x.year} · ${g === 'era' ? x.vibe : x.era}`), el('b', 'mx-pick-al', x.album), el('span', 'mx-pick-ar', x.artist), el('p', '', x.why));
        const st = el('span', 'mx-tag', x.status === 'played' ? `Played ${fmt(x.album_plays)}×` : x.status === 'sampled' ? `${x.album_plays} plays so far` : x.status === 'artist' ? `${fmt(x.artist_plays)} plays of the artist, none of this` : 'New to me');
        c.append(st); grid.append(c);
      });
      sec.append(grid); box.append(sec);
    });
    if (!list.length) box.append(el('p', 'mx-note', 'Nothing in this filter.'));
  });
  dash.draw('d-lapsed', (box) => {
    box.replaceChildren(); const L = M.get('library'); if (!L) return;
    const ol = el('ol', 'mx-list');
    L.lapsed.slice(0, 15).forEach((x, i) => { const li = el('li'); const b = el('button', 'mx-link', x.artist); b.type = 'button'; b.addEventListener('click', () => MX.open('artist', x.artist)); const t = el('div', 't'); t.append(b, el('span', '', `${fmt(x.hours)} hours all time · peak ${x.peak_year} (${x.peak_hours} h)`)); li.append(el('span', 'n', String(i + 1)), t, el('span', 'v', x.last12_min ? `${x.last12_min} min this year` : `last ${M.day(x.last)}`)); ol.append(li); });
    box.append(ol);
  });
  dash.draw('d-deep', (box) => {
    box.replaceChildren(); const L = M.get('library'); if (!L) return;
    const by = d3.groups(L.deep_cuts, (x) => x.artist).slice(0, 14);
    const ol = el('ol', 'mx-list');
    by.forEach(([a, v], i) => { const li = el('li'); const t = el('div', 't', a); t.append(el('span', '', v.map((x) => x.track).join(' · '))); li.append(el('span', 'n', String(i + 1)), t, el('span', 'v', `${v.length} unplayed`)); ol.append(li); });
    box.append(ol, el('p', 'mx-note', 'Songs already in my library by my top 30 artists that I\'ve played twice or less.'));
  });
  dash.draw('d-unfinished', (box) => {
    box.replaceChildren(); const L = M.get('library'); if (!L) return;
    const ol = el('ol', 'mx-list');
    L.unfinished.slice(0, 14).forEach((x, i) => { const li = el('li'); const t = el('div', 't', x.album); t.append(el('span', '', x.artist)); const bar = `${x.heard}/${x.tracks}`; li.append(el('span', 'n', String(i + 1)), t, el('span', 'v', `${bar} songs heard`)); ol.append(li); });
    box.append(ol, el('p', 'mx-note', 'Albums in my library by my top 60 artists where I\'ve heard under half the songs.'));
  });

  // ---------------- Data ----------------
  dash.draw('x-sources', (tb) => {
    if (tb.dataset.ready) return; tb.dataset.ready = '1';
    Object.entries(dash.sources).forEach(([id, [title, desc]]) => {
      const tr = el('tr'); const b = el('button', 'mx-mini', 'Download'); b.type = 'button';
      const file = dash.fileOf(id);
      b.addEventListener('click', async () => { const r = await fetch(file); const blob = await r.blob(); M.save(file.split('/').pop(), blob); });
      tr.append(el('td', '', title), el('td', 'dim', desc), el('td', 'dim mono', file.split('/').pop()), Object.assign(el('td'), {}));
      tr.lastChild.append(b); tb.append(tr);
    });
  });
})();
