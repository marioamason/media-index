// Liner Notes page logic. Fixed text lives in index.html; everything the data decides is a drawing.
(() => {
  const { N, fmt, pct, pace, el, gate, rows } = LN;
  const TABS = ['index', 'music', 'record', 'daily', 'overview', 'training', 'eras', 'rhythms', 'habits', 'watch', 'books', 'discover', 'playlists', 'studio', 'data'];
  const dateFmt = d3.utcFormat('%b %-d, %Y');
  const day = (s) => (s ? dateFmt(new Date(String(s).slice(0, 10) + 'T00:00:00Z')) : '—');
  const hrs = (v) => (isNaN(N(v)) ? '—' : fmt(N(v)));
  const enc = (v) => encodeURIComponent(String(v));
  const sport = () => dash.params().sport || 'Run';
  const year = () => String(dash.params().year || '2024');
  const where = (node, pairs) => node.setAttribute('data-where', Object.entries(pairs).map(([k, v]) => `${k}=${enc(v)}`).join('&'));

  dash.calc('wk_total', {
    inputs: ['wk_sport_kpi'],
    title: 'Workouts matched',
    description: 'All logged workouts across every sport.',
    fn: (wk_sport_kpi) => [{ workouts: wk_sport_kpi.reduce((s, r) => s + Number(r.workouts), 0) }],
  });

  // ---------- navigation and filters ----------
  document.querySelectorAll('.ln-tabs [data-tab]').forEach((b) => b.addEventListener('click', () => {
    dash.setParams({ tab: b.dataset.tab, detail: null }); dash.setLink(b.dataset.tab); window.scrollTo({ top: 0 });
  }));
  document.querySelectorAll('.ln-chip[data-sport]').forEach((b) => b.addEventListener('click', () => {
    dash.setParams({ sport: b.dataset.sport, workout: null });
  }));
  document.querySelectorAll('#heat-year').forEach((s) => s.addEventListener('change', () => dash.setParams({ hyear: s.value || 'All' })));
  [['#artist-search', 'artists-table'], ['#song-search', 'songs-table'], ['#log-search', 'worklog']].forEach(([sel, name]) =>
    document.querySelectorAll(sel).forEach((i) => i.addEventListener('input', () => dash.draw(name))));
  const named = location.hash.slice(1);
  if (TABS.includes(named)) dash.setParams({ tab: named });

  dash.onData(() => {
    const p = dash.params();
    const tab = TABS.includes(p.tab) ? p.tab : 'index';
    document.querySelectorAll('[data-page]').forEach((s) => { s.hidden = s.dataset.page !== tab; });
    document.querySelectorAll('.ln-tabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    document.querySelectorAll('.ln-chip[data-sport]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sport === sport())));
    if (tab === 'training') {
      const k = dash.data('wk_sport_kpi');
      if (k.status === 'ok') {
        const have = new Set(k.data.map((r) => r.cat));
        document.querySelectorAll('.ln-chip[data-sport]').forEach((b) => { b.hidden = !have.has(b.dataset.sport); });
      }
    }
    document.querySelectorAll('#run-only').forEach((s) => { s.hidden = sport() !== 'Run'; });
    document.querySelectorAll('.ln').forEach((r) => r.style.setProperty('--ln-accent', LN.accent()));
    document.querySelectorAll('.ln-sw-0').forEach((s) => { s.style.background = LN.series(0); });
    document.querySelectorAll('.ln-sw-1').forEach((s) => { s.style.background = LN.series(1); });
    document.querySelectorAll('.ln-sw-2').forEach((s) => { s.style.background = LN.series(2); });
    document.querySelectorAll('.ln-sw-m').forEach((s) => { s.style.background = LN.muted(); });
  });

  // ---------- single values ----------
  function value(name, id, field, show = (v) => v, pick) {
    dash.draw(name, (node) => {
      const d = dash.data(id);
      if (d.status !== 'ok' || !d.data.length) { node.textContent = '—'; return; }
      const r = pick ? pick(d.data, node) : d.data[0];
      node.textContent = r && r[field] !== '' && r[field] !== undefined ? show(r[field], r) : '—';
    });
  }
  const P = (v) => pct(N(v));
  value('h-first', 'headline', 'first_play', day);
  value('h-last', 'headline', 'last_play', day);
  value('h-hours', 'headline', 'hours', hrs);
  value('h-years', 'headline', 'years', hrs);
  value('h-dayspct', 'headline', 'days_pct', P);
  value('h-top', 'headline', 'top_artist');
  value('h-tophrs', 'headline', 'top_artist_hours', hrs);
  value('h-ears', 'headline', 'ears_pct', P);
  value('h-wk', 'wk_total', 'workouts', hrs);
  value('t-hours', 'headline', 'hours', hrs);
  value('t-plays', 'headline', 'plays', hrs);
  value('t-songs', 'headline', 'songs', hrs);
  value('t-artists', 'headline', 'artists', hrs);
  value('t-days', 'headline', 'days_listened', hrs);
  value('t-totaldays', 'headline', 'total_days', hrs);
  value('t-streak', 'headline', 'longest_streak_days', hrs);
  value('t-streakend', 'headline', 'streak_end', day);
  value('b-day', 'headline', 'biggest_day_hours', hrs);
  value('b-daydate', 'headline', 'biggest_day', day);
  value('b-sess', 'headline', 'longest_session_hours', hrs);
  value('b-sesstracks', 'headline', 'longest_session_tracks', hrs);
  value('b-skip', 'headline', 'skip_rate', P);
  value('b-streak', 'headline', 'longest_streak_days', hrs);
  value('b-streakstart', 'headline', 'streak_start', day);
  value('k-skipall', 'headline', 'skip_rate', P);

  const bySport = (data, node) => { where(node, { cat: sport() }); return data.find((r) => r.cat === sport()); };
  value('k-workouts', 'wk_sport_kpi', 'workouts', hrs, bySport);
  value('k-first', 'wk_sport_kpi', 'first', day, bySport);
  value('k-last', 'wk_sport_kpi', 'last', day, bySport);
  value('k-sound', 'wk_sport_kpi', 'soundtracked_pct', P, bySport);
  value('k-hours', 'wk_sport_kpi', 'music_hours', hrs, bySport);
  value('k-plays', 'wk_sport_kpi', 'plays', hrs, bySport);
  value('k-songs', 'wk_sport_kpi', 'songs', hrs, bySport);
  value('k-skip', 'wk_sport_kpi', 'skip_rate', P, bySport);
  value('k-watch', 'wk_sport_kpi', 'watching_pct', P, bySport);
  value('k-artist', 'wk_sport_kpi', 'top_artist', (v) => v, bySport);

  const byPhase = (data, node) => { where(node, { cat: sport(), phase: node.dataset.phase }); return data.find((r) => r.cat === sport() && r.phase === node.dataset.phase); };
  value('ph-artist', 'wk_phase', 'top_artist', (v) => v, byPhase);
  value('ph-song', 'wk_phase', 'top_song', (v) => v, byPhase);
  value('ph-genre', 'wk_phase', 'top_genre', (v) => v, byPhase);
  value('ph-skip', 'wk_phase', 'skip_rate', P, byPhase);

  const byYear = (data, node) => { where(node, { year: year() }); return data.find((r) => String(r.year) === year()); };
  value('y-hours', 'yearly', 'hours', hrs, byYear);
  value('y-plays', 'yearly', 'plays', hrs, byYear);
  value('y-new', 'yearly', 'new_artists', hrs, byYear);
  value('y-skip', 'yearly', 'skip_rate', P, byYear);
  value('y-genre', 'year_tops', 'top_genre', (v) => v, byYear);

  // ---------- overview ----------
  dash.draw('monthly', (box) => {
    if (!gate(box, ['monthly'])) return;
    const data = rows('monthly');
    LN.bars(box, {
      data, key: (d) => d.month, h: 240,
      parts: [{ name: 'Hours', value: (d) => N(d.hours), color: LN.accent() }],
      label: (m) => (m.endsWith('-01') ? m.slice(0, 4) : ''),
      head: (d) => d3.utcFormat('%B %Y')(new Date(d.month + '-01T00:00:00Z')),
      extra: (d) => (d.song_of_month ? [['Most played', d.song_of_month], ['Plays that month', fmt(N(d.song_plays))]] : []),
    });
  });

  dash.draw('yearly', (box) => {
    if (!gate(box, ['yearly'])) return;
    LN.bars(box, {
      data: rows('yearly'), key: (d) => String(d.year), h: 220,
      parts: [
        { name: 'In my ears', value: (d) => N(d.ears_hours), color: LN.series(0) },
        { name: 'In the room', value: (d) => N(d.room_hours), color: LN.muted() },
      ],
      head: (d) => `${d.year} · ${fmt(N(d.hours))} hours`,
    });
  });

  dash.draw('albums', (box) => {
    if (!gate(box, ['top_albums'])) return;
    LN.hlist(box, rows('top_albums').slice(0, 12).map((d) => ({ label: d.album, sub: d.artist, value: N(d.hours), display: `${fmt(N(d.hours))} h`, note: `${fmt(N(d.plays))} plays` })));
  });

  const matches = (sel, ...texts) => {
    const q = (document.querySelector(sel)?.value || '').trim().toLowerCase();
    return !q || texts.some((t) => String(t || '').toLowerCase().includes(q));
  };
  dash.draw('artists-table', (tb) => {
    tb.replaceChildren();
    if (!LN.ready('top_artists')) return;
    const data = rows('top_artists');
    const max = d3.max(data, (d) => N(d.hours));
    LN.tbody(tb, data.filter((d) => matches('#artist-search', d.artist)), (d) => d.rank, [
      { cls: 'rank', value: (d) => d.rank },
      { cls: 'wrap', value: (d) => d.artist },
      { value: (d) => fmt(N(d.hours)), bar: (d) => N(d.hours) / max },
      { cls: 'num', value: (d) => fmt(N(d.plays)) },
      { cls: 'num ln-hide-sm', value: (d) => fmt(N(d.songs)) },
      { cls: 'dim ln-hide-sm', value: (d) => day(d.first) },
    ]);
  });
  dash.draw('songs-table', (tb) => {
    tb.replaceChildren();
    if (!LN.ready('top_songs')) return;
    LN.tbody(tb, rows('top_songs').filter((d) => matches('#song-search', d.track, d.artist)), (d) => d.rank, [
      { cls: 'rank', value: (d) => d.rank },
      { cls: 'wrap', value: (d) => d.track },
      { cls: 'dim', value: (d) => d.artist },
      { cls: 'num', value: (d) => fmt(N(d.plays)) },
      { cls: 'num ln-hide-sm', value: (d) => d.peak_year },
    ]);
  });

  // ---------- training ----------
  const MODES = [['Music', () => LN.series(0)], ['Some music', () => LN.series(1)], ['Watching', () => LN.series(2)], ['Quiet', () => LN.muted()]];
  dash.draw('mode', (box) => {
    if (!gate(box, ['wk_mode_year'])) return;
    const r = rows('wk_mode_year').filter((d) => d.cat === sport());
    const years = [...new Set(r.map((d) => String(d.year)))].sort();
    const data = years.map((y) => {
      const o = { year: y };
      MODES.forEach(([m]) => { o[m] = d3.sum(r.filter((d) => String(d.year) === y && d.mode === m), (d) => N(d.workouts)); });
      return o;
    });
    LN.bars(box, {
      data, key: (d) => d.year, h: 220,
      parts: MODES.map(([m, c]) => ({ name: m, value: (d) => d[m], color: c() })),
      head: (d) => `${d.year} · ${fmt(d3.sum(MODES, ([m]) => d[m]))} workouts`,
    });
  });

  dash.draw('sport-years', (box) => {
    if (!gate(box, ['wk_sport_year'])) return;
    const r = rows('wk_sport_year').filter((d) => d.cat === sport()).sort((a, b) => N(b.year) - N(a.year));
    const ul = el('ol', 'ln-list');
    for (const d of r) {
      const li = el('li');
      const t = el('div', 't', d.top_artist || 'No music logged');
      t.append(el('span', '', [d.top_genre, N(d.music_hours) ? `${fmt(N(d.music_hours))} music hours` : ''].filter(Boolean).join(' · ')));
      li.append(el('span', 'n', d.year), t, el('span', 'v', `${fmt(N(d.workouts))} sessions · skips ${pct(N(d.skip_rate))}`));
      ul.append(li);
    }
    box.append(ul);
  });

  dash.draw('sport-artists', (box) => {
    if (!gate(box, ['wk_sport_artists'])) return;
    const r = rows('wk_sport_artists').filter((d) => d.cat === sport()).slice(0, 12);
    if (!r.length) { box.append(el('p', 'ln-note', 'No music logged during this sport.')); return; }
    LN.hlist(box, r.map((d) => {
      const lift = N(d.lift);
      return {
        label: d.artist, sub: `${fmt(N(d.plays))} plays`, value: N(d.share_pct), ghost: N(d.overall_pct),
        display: pct(N(d.share_pct)),
        note: isNaN(lift) ? 'only here' : lift >= 1.1 ? `${d3.format('.1f')(lift)}× usual` : lift <= 0.9 ? `${d3.format('.1f')(lift)}× usual` : 'as usual',
      };
    }), { max: d3.max(r, (d) => Math.max(N(d.share_pct), N(d.overall_pct))) });
  });

  dash.draw('sport-genre', (box) => {
    if (!gate(box, ['wk_sport_genre'])) return;
    const r = rows('wk_sport_genre').filter((d) => d.cat === sport()).sort((a, b) => N(b.pct) - N(a.pct)).slice(0, 8);
    if (!r.length) { box.append(el('p', 'ln-note', 'No tagged genres during this sport.')); return; }
    LN.hlist(box, r.map((d) => ({ label: d.genre, value: N(d.pct), ghost: N(d.overall_pct), display: pct(N(d.pct)), note: `everyday ${pct(N(d.overall_pct))}` })),
      { max: d3.max(r, (d) => Math.max(N(d.pct), N(d.overall_pct))) });
  });

  dash.draw('skipmin', (box) => {
    if (!gate(box, ['wk_skip_by_minute'])) return;
    const r = rows('wk_skip_by_minute').filter((d) => d.cat === sport()).sort((a, b) => N(a.bin) - N(b.bin));
    if (r.length < 2) { box.append(el('p', 'ln-note', 'Not enough plays during this sport to chart.')); return; }
    const cats = r.map((d) => String(d.bin));
    LN.lines(box, {
      cats, h: 190, yFmt: (v) => `${v}%`, endLabels: false,
      list: [{ name: 'Skip rate', color: LN.accent(), values: r.map((d) => ({ x: String(d.bin), y: N(d.skip_rate) })) }],
      label: (b) => (N(b) % 30 === 0 ? `${b} min` : ''),
      head: (b) => `${b}–${N(b) + 5} min in · ${fmt(N(r.find((d) => String(d.bin) === b).plays))} plays`,
    });
  });

  dash.draw('openers', (box) => {
    if (!gate(box, ['wk_openers'])) return;
    const r = rows('wk_openers').filter((d) => d.cat === sport()).slice(0, 8);
    if (!r.length) { box.append(el('p', 'ln-note', 'No music logged during this sport.')); return; }
    const ul = el('ol', 'ln-list');
    r.forEach((d, i) => {
      const li = el('li'); const t = el('div', 't', d.track); t.append(el('span', '', d.artist));
      li.append(el('span', 'n', String(i + 1)), t, el('span', 'v', `${fmt(N(d.times))}×`)); ul.append(li);
    });
    box.append(ul);
  });

  dash.draw('sport-songs', (tb) => {
    tb.replaceChildren();
    if (!LN.ready('wk_sport_songs')) return;
    LN.tbody(tb, rows('wk_sport_songs').filter((d) => d.cat === sport()), (d) => d.rid, [
      { cls: 'wrap', value: (d) => d.track },
      { cls: 'dim', value: (d) => d.artist },
      { cls: 'num', value: (d) => fmt(N(d.plays)) },
      { cls: 'num', value: (d) => fmt(N(d.workouts)) },
      { cls: 'num ln-hide-sm', value: (d) => fmt(N(d.skips)) },
    ]);
  });

  dash.draw('sport-watch', (box) => {
    box.replaceChildren();
    const d0 = dash.data('wk_sport_watch');
    if (d0.status === 'error') { gate(box, ['wk_sport_watch']); return; }
    if (d0.status !== 'ok') return;
    const r = d0.data.filter((d) => d.cat === sport()).slice(0, 10);
    if (!r.length) { box.append(el('p', 'ln-note', 'Nothing from the Apple TV app during this sport.')); return; }
    const ul = el('ol', 'ln-list');
    r.forEach((d, i) => {
      const li = el('li'); li.append(el('span', 'n', String(i + 1)), el('div', 't', d.title), el('span', 'v', `${fmt(N(d.minutes))} min · ${fmt(N(d.sessions))} sessions`)); ul.append(li);
    });
    box.append(ul);
  });

  dash.draw('pace-music', (box) => {
    if (!gate(box, ['wk_run_pace_by_music'])) return;
    const r = rows('wk_run_pace_by_music');
    LN.hlist(box, r.map((d) => ({ label: d.band, sub: `${fmt(N(d.runs))} runs · median ${d3.format('.1f')(N(d.median_miles))} mi`, value: N(d.median_pace), display: `${pace(N(d.median_pace))} /mi` })),
      { max: d3.max(r, (d) => N(d.median_pace)) });
  });
  dash.draw('pace-genre', (box) => {
    if (!gate(box, ['wk_run_pace_by_genre'])) return;
    const r = rows('wk_run_pace_by_genre');
    LN.hlist(box, r.map((d) => ({ label: d.top_genre, sub: `${fmt(N(d.runs))} runs`, value: N(d.median_pace), display: `${pace(N(d.median_pace))} /mi` })),
      { max: d3.max(r, (d) => N(d.median_pace)) });
  });

  const picked = () => {
    const w = rows('wk_workouts').filter((d) => d.cat === sport());
    const id = dash.params().workout;
    return w.find((d) => d.activity_id === String(id)) || w.find((d) => N(d.tracks) > 0) || w[0];
  };
  dash.draw('worklog', (tb) => {
    tb.replaceChildren();
    if (!LN.ready('wk_workouts')) return;
    const cur = picked();
    const data = rows('wk_workouts').filter((d) => d.cat === sport() && matches('#log-search', d.activity_name, d.top_artist, d.watched, d.date));
    LN.tbody(tb, data, (d) => d.activity_id, [
      { cls: 'dim', value: (d) => day(d.date) },
      { cls: 'wrap', value: (d) => d.activity_name },
      { cls: 'num', value: (d) => (N(d.music_pct) > 0 ? pct(N(d.music_pct)) : d.watched ? 'TV' : '—') },
      { cls: 'dim ln-hide-sm', value: (d) => d.top_artist || d.watched || '' },
    ], { onPick: (d) => dash.setParams({ workout: d.activity_id }), picked: cur && cur.activity_id });
  });

  dash.draw('tracklist', (box) => {
    box.replaceChildren();
    if (LN.errored('wk_plays', 'wk_workouts')) { gate(box, ['wk_plays', 'wk_workouts']); return; }
    if (!LN.ready('wk_plays', 'wk_workouts')) { box.textContent = '—'; return; }
    const w = picked();
    if (!w) { box.textContent = '—'; return; }
    const head = el('div', 'ln-trackhead');
    head.append(el('b', '', w.activity_name), el('span', 'ln-sub', `${day(w.date)} · ${w.time} · ${fmt(Math.round(N(w.elapsed_sec) / 60))} min`));
    const facts = [];
    if (N(w.miles) > 0) facts.push(`${d3.format('.2f')(N(w.miles))} mi`);
    if (!isNaN(N(w.pace_min_mi))) facts.push(`${pace(N(w.pace_min_mi))} /mi`);
    if (N(w.tracks) > 0) facts.push(`${fmt(N(w.tracks))} songs`, `music for ${pct(N(w.music_pct))} of it`, `skips ${pct(N(w.skip_pct))}`);
    if (w.watched) facts.push(`watched ${w.watched}`);
    if (facts.length) head.append(el('span', 'ln-sub', facts.join(' · ')));
    box.append(head);
    const t = rows('wk_plays').filter((d) => d.activity_id === w.activity_id).sort((a, b) => N(a.min_into_workout) - N(b.min_into_workout));
    if (!t.length) { box.append(el('p', 'ln-note', w.watched ? 'No Apple Music during this one; the TV was on.' : 'No Apple Music logged during this one.')); return; }
    const ul = el('ol', 'ln-tracks');
    for (const d of t) {
      const m = N(d.min_into_workout);
      const li = el('li', N(d.skipped) ? 'skip' : '');
      const s = el('div', 's', d.track); s.append(el('span', '', d.artist + (N(d.skipped) ? ' · skipped' : '')));
      li.append(el('span', 'm', (m < 0 ? '−' : '') + pace(Math.abs(m))), s);
      ul.append(li);
    }
    box.append(ul);
  });

  // ---------- eras ----------
  dash.draw('year-chips', (box) => {
    box.replaceChildren();
    if (!LN.ready('yearly')) return;
    for (const d of rows('yearly')) {
      const b = el('button', 'ln-chip', String(d.year)); b.type = 'button';
      b.setAttribute('aria-pressed', String(String(d.year) === year()));
      b.addEventListener('click', () => dash.setParams({ year: String(d.year) }));
      box.append(b);
    }
  });
  function splitTops(s, re) { return String(s || '').split(' | ').map((x) => x.match(re)).filter(Boolean); }
  dash.draw('y-artists', (box) => {
    box.replaceChildren();
    if (!LN.ready('year_tops')) { box.textContent = '—'; return; }
    const r = rows('year_tops').find((d) => String(d.year) === year());
    where(box, { year: year() });
    const ul = el('ol', 'ln-list');
    splitTops(r?.top_artists, /^(.*) \((\d+)h\)$/).forEach((m, i) => {
      const li = el('li'); li.append(el('span', 'n', String(i + 1)), el('div', 't', m[1]), el('span', 'v', `${m[2]} h`)); ul.append(li);
    });
    box.append(ul);
  });
  dash.draw('y-songs', (box) => {
    box.replaceChildren();
    if (!LN.ready('year_tops')) { box.textContent = '—'; return; }
    const r = rows('year_tops').find((d) => String(d.year) === year());
    where(box, { year: year() });
    const ul = el('ol', 'ln-list');
    splitTops(r?.top_songs, /^(.*) — (.*) \((\d+)\)$/).forEach((m, i) => {
      const li = el('li'); const t = el('div', 't', m[1]); t.append(el('span', '', m[2]));
      li.append(el('span', 'n', String(i + 1)), t, el('span', 'v', `${m[3]} plays`)); ul.append(li);
    });
    box.append(ul);
  });

  dash.draw('dotgrid', (box) => {
    if (!gate(box, ['artist_by_year'])) return;
    const r = rows('artist_by_year').map((d) => ({ ...d, h: N(d.hours) }));
    const artists = d3.groupSort(r, (g) => -d3.sum(g, (d) => d.h), (d) => d.artist);
    const years = [...new Set(r.map((d) => String(d.year)))].sort();
    const rowH = 30, top = 8, bottom = 24, H = top + artists.length * rowH + bottom;
    const { svg, W } = LN.svgIn(box, H);
    const left = d3.max(artists, (a) => LN.textWidth(svg, a, 'ln-endlabel')) + 14;
    const x = d3.scaleBand(years, [left, W - 4]).padding(0.1);
    const y = d3.scaleBand(artists, [top, H - bottom]).padding(0.1);
    const rMax = Math.min(x.bandwidth(), y.bandwidth()) / 2;
    const rs = d3.scaleSqrt([0, d3.max(r, (d) => d.h) || 1], [0, rMax]);
    const peak = new Map(artists.map((a) => [a, d3.greatest(r.filter((d) => d.artist === a), (d) => d.h)]));
    artists.forEach((a) => {
      svg.append('text').attr('class', 'ln-endlabel').attr('x', left - 10).attr('y', y(a) + y.bandwidth() / 2).attr('dy', '0.32em').attr('text-anchor', 'end').text(a);
      svg.append('line').attr('class', 'ln-grid').attr('x1', left).attr('x2', W - 4).attr('y1', y(a) + y.bandwidth() / 2).attr('y2', y(a) + y.bandwidth() / 2);
    });
    svg.selectAll('circle.dot').data(r.filter((d) => d.h > 0)).join('circle')
      .attr('cx', (d) => x(String(d.year)) + x.bandwidth() / 2).attr('cy', (d) => y(d.artist) + y.bandwidth() / 2)
      .attr('r', (d) => Math.max(1.5, rs(d.h)))
      .attr('fill', (d) => (peak.get(d.artist) === d ? LN.accent() : LN.css('--color-fg')))
      .attr('fill-opacity', (d) => (peak.get(d.artist) === d ? 1 : 0.75))
      .on('mousemove', (event, d) => LN.showTip(box, event, `${d.artist} · ${d.year}`, [['Hours', fmt(d.h)]]))
      .on('mouseleave', () => LN.hideTip(box));
    const xb = Object.assign((d) => x(d), { bandwidth: () => x.bandwidth(), step: () => x.step() });
    let last = -Infinity;
    years.forEach((yv) => {
      const cx = xb(yv) + x.bandwidth() / 2;
      if (cx - last < 34) return;
      svg.append('text').attr('class', 'ln-tick').attr('x', cx).attr('y', H - bottom + 16).attr('text-anchor', 'middle').text(yv);
      last = cx;
    });
  });

  const genreOrder = (r) => {
    const g = d3.groupSort(r, (v) => -d3.sum(v, (d) => N(d.pct)), (d) => d.genre).filter((x) => x !== 'Unknown' && x !== 'Other');
    return [...g, ...['Other', 'Unknown'].filter((x) => r.some((d) => d.genre === x))];
  };
  const genreColor = (g, i) => (g === 'Unknown' ? LN.css('--cds-chart-grid') : g === 'Other' ? LN.muted() : LN.series(i));
  dash.draw('genre-legend', (box) => {
    box.replaceChildren();
    if (!LN.ready('genre_by_year')) return;
    genreOrder(rows('genre_by_year')).forEach((g, i) => {
      const s = el('span'); const sw = el('i'); sw.style.background = genreColor(g, i); s.append(sw, el('span', '', g)); box.append(s);
    });
  });
  dash.draw('genre-year', (box) => {
    if (!gate(box, ['genre_by_year'])) return;
    const r = rows('genre_by_year');
    const order = genreOrder(r);
    const years = [...new Set(r.map((d) => String(d.year)))].sort();
    const data = years.map((y) => Object.fromEntries([['year', y], ...order.map((g) => [g, N(r.find((d) => String(d.year) === y && d.genre === g)?.pct) || 0])]));
    LN.bars(box, {
      data, key: (d) => d.year, h: 240, yFmt: (v) => `${v}%`,
      parts: order.map((g, i) => ({ name: g, value: (d) => d[g], color: genreColor(g, i) })),
      head: (d) => d.year,
    });
  });

  // ---------- rhythms ----------
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const hourLabel = (h) => (h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`);
  dash.draw('heat-years', (sel) => {
    sel.replaceChildren();
    if (!LN.ready('heatmap')) return;
    const ys = [...new Set(rows('heatmap').map((d) => String(d.year)))].filter((y) => y !== 'All').sort();
    sel.append(new Option('All years', 'All'), ...ys.map((y) => new Option(y, y)));
    sel.value = String(dash.params().hyear || 'All');
  });
  dash.draw('heatmap', (box) => {
    if (!gate(box, ['heatmap'])) return;
    const yv = String(dash.params().hyear || 'All');
    const r = rows('heatmap').filter((d) => String(d.year) === yv);
    const val = new Map(r.map((d) => [`${d.dow}-${d.hr}`, N(d.hours)]));
    const W0 = Math.max(280, box.clientWidth || 600);
    const left = 34, top = 4, bottom = 22;
    const cell = Math.max(8, Math.min(34, (W0 - left - 4) / 24));
    const H = top + cell * 7 + bottom;
    const { svg } = LN.svgIn(box, H);
    const max = d3.max(r, (d) => N(d.hours)) || 1;
    const color = d3.scaleSequentialSqrt([0, max], d3.interpolateRgb(LN.css('--color-panel'), LN.accent()));
    DAYS.forEach((dn, di) => svg.append('text').attr('class', 'ln-tick').attr('x', left - 6).attr('y', top + di * cell + cell / 2).attr('dy', '0.32em').attr('text-anchor', 'end').text(dn));
    for (let h = 0; h < 24; h += cell < 18 ? 6 : 3) svg.append('text').attr('class', 'ln-tick').attr('x', left + h * cell + cell / 2).attr('y', top + 7 * cell + 15).attr('text-anchor', 'middle').text(hourLabel(h));
    for (let di = 0; di < 7; di++) for (let h = 0; h < 24; h++) {
      const v = val.get(`${di}-${h}`) || 0;
      svg.append('rect').attr('x', left + h * cell + 1).attr('y', top + di * cell + 1).attr('width', cell - 2).attr('height', cell - 2)
        .attr('fill', color(v))
        .on('mousemove', (event) => LN.showTip(box, event, `${DAYS[di]} ${hourLabel(h)}–${hourLabel((h + 1) % 24)}`, [['Hours', fmt(v)]]))
        .on('mouseleave', () => LN.hideTip(box));
    }
  });

  const DEVICE = { IPHONE: 'iPhone', HOMEPOD: 'HomePod', APPLETV: 'Apple TV', IPAD: 'iPad', MACINTOSH: 'Mac', WINDOWS: 'Windows PC', THIRD_PARTY_TV: 'Other TV', UNKNOWN_DEVICE: 'Unknown', WATCH: 'Apple Watch' };
  function stackedBy(id, field, nameOf) {
    const r = rows(id);
    const order = d3.groupSort(r, (v) => -d3.sum(v, (d) => N(d.hours)), (d) => d[field]);
    const years = [...new Set(r.map((d) => String(d.year)))].sort();
    const data = years.map((y) => Object.fromEntries([['year', y], ...order.map((k) => [k, d3.sum(r.filter((d) => String(d.year) === y && d[field] === k), (d) => N(d.hours))])]));
    const color = (k, i) => (/unknown/i.test(k) ? LN.muted() : LN.series(i));
    return { data, order, color, nameOf };
  }
  function legendFor(box, s) {
    s.order.forEach((k, i) => { const sp = el('span'); const sw = el('i'); sw.style.background = s.color(k, i); sp.append(sw, el('span', '', s.nameOf(k))); box.append(sp); });
  }
  const devices = () => stackedBy('devices_by_year', 'device', (k) => DEVICE[k] || k);
  const sources = () => stackedBy('sources_by_year', 'source', (k) => k);
  dash.draw('device-legend', (box) => { box.replaceChildren(); if (LN.ready('devices_by_year')) legendFor(box, devices()); });
  dash.draw('source-legend', (box) => { box.replaceChildren(); if (LN.ready('sources_by_year')) legendFor(box, sources()); });
  const stackChart = (box, s) => LN.bars(box, {
    data: s.data, key: (d) => d.year, h: 220,
    parts: s.order.map((k, i) => ({ name: s.nameOf(k), value: (d) => d[k], color: s.color(k, i) })),
    head: (d) => d.year,
  });
  dash.draw('devices', (box) => { if (gate(box, ['devices_by_year'])) stackChart(box, devices()); });
  dash.draw('sources', (box) => { if (gate(box, ['sources_by_year'])) stackChart(box, sources()); });

  // ---------- habits ----------
  dash.draw('skip-year', (box) => {
    if (!gate(box, ['yearly'])) return;
    const r = rows('yearly');
    LN.lines(box, {
      cats: r.map((d) => String(d.year)), h: 190, yFmt: (v) => `${v}%`, endLabels: false,
      list: [{ name: 'Skip rate', color: LN.accent(), values: r.map((d) => ({ x: String(d.year), y: N(d.skip_rate) })) }],
      head: (y) => y,
    });
  });
  dash.draw('discovery', (box) => {
    if (!gate(box, ['yearly'])) return;
    LN.bars(box, {
      data: rows('yearly'), key: (d) => String(d.year), h: 190,
      parts: [{ name: 'New artists', value: (d) => N(d.new_artists), color: LN.series(0) }],
      head: (d) => String(d.year),
      extra: (d) => [['Hours on new artists', pct(N(d.hours_new_artists_pct))]],
    });
  });
  const songTable = (name, id, cols) => dash.draw(name, (tb) => {
    tb.replaceChildren();
    if (!LN.ready(id)) return;
    LN.tbody(tb, rows(id), (d) => d.rank, cols);
  });
  songTable('obsessions', 'obsessions', [
    { cls: 'rank', value: (d) => d.rank }, { cls: 'wrap', value: (d) => d.key }, { cls: 'dim', value: (d) => day(d.date) }, { cls: 'num', value: (d) => fmt(N(d.plays)) },
  ]);
  songTable('skipped', 'most_skipped', [
    { cls: 'rank', value: (d) => d.rank }, { cls: 'wrap', value: (d) => d.key }, { cls: 'num', value: (d) => pct(N(d.skip_rate)) }, { cls: 'num', value: (d) => fmt(N(d.plays)) },
  ]);
  songTable('never', 'never_skipped', [
    { cls: 'rank', value: (d) => d.rank }, { cls: 'wrap', value: (d) => d.key }, { cls: 'num', value: (d) => fmt(N(d.plays)) },
  ]);

  // open a named section once the first draw exists
  const target = document.getElementById(location.hash.slice(1));
  if (target && !TABS.includes(target.id)) setTimeout(() => target.scrollIntoView(), 0);
})();
