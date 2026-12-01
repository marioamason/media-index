/* Media Index core: data registry, a small `dash` runtime (so the Liner Notes and Watch Log
   code runs unchanged inside this page), shared helpers and canvas utilities. */
(() => {
  const D = 'data/';
  const SOURCES = {
    // Liner Notes (Apple Music export, cleaned)
    headline: ['Lifetime listening totals', 'Apple Music play history, all-time figures.'],
    yearly: ['Listening by year', 'Hours, plays, skips, new artists, in-ears vs in-room per year.'],
    monthly: ['Listening by month', 'Hours per month with that month\'s most-played song.'],
    top_artists: ['Top 50 artists', 'Ranked by hours.'], top_songs: ['Top 50 songs', 'Ranked by plays of 30 s or more.'],
    top_albums: ['Top 30 albums', 'Ranked by hours.'], year_tops: ['Each year\'s top artists and songs', 'Top five per year plus genre.'],
    artist_by_year: ['Top 10 artists by year', 'Hours per year for my ten biggest artists.'],
    genre_by_year: ['Genre share by year', 'From my library\'s genre tags.'], heatmap: ['Hours by weekday and hour', 'Local time, per year and all years.'],
    devices_by_year: ['Hours by device', 'Which device played it.'], sources_by_year: ['Hours by what I played from', 'Album, playlist, station.'],
    most_skipped: ['Most-skipped songs', 'Songs with 25 plays or more.'], never_skipped: ['Never-skipped songs', 'Most-played songs with no skips.'],
    obsessions: ['Most plays in one day', 'One song, one day.'],
    wk_workouts: ['Workouts with their soundtrack', '6,242 Strava workouts joined to Apple Music by time.'],
    wk_plays: ['Songs played during workouts', 'Minute-by-minute tracklists.'], wk_sport_kpi: ['Training totals by sport', 'Per sport.'],
    wk_mode_year: ['Music, TV or quiet by year', 'Per sport and year.'], wk_sport_year: ['Training soundtrack by year', 'Per sport and year.'],
    wk_sport_artists: ['Artists by sport', 'Share of plays vs all listening.'], wk_sport_songs: ['Songs by sport', 'Top 25 per sport.'],
    wk_sport_genre: ['Genre mix by sport', 'Against everyday listening.'], wk_phase: ['Warm-up, middle, finish', 'Per sport.'],
    wk_skip_by_minute: ['Skip rate by minute in', 'Five-minute steps.'], wk_openers: ['First songs of sessions', 'Per sport.'],
    wk_sport_watch: ['Shows watched by sport', 'Apple TV app viewing during workouts.'],
    wk_run_pace_by_music: ['Run pace by music share', 'Median moving pace.'], wk_run_pace_by_genre: ['Run pace by main genre', 'Median pace.'],
    // Watch Log
    watched: ['Watched titles', 'Everything finished or dropped, with my rating and date. My adds and changes are saved separately and layered on top.'],
    watchlist: ['Watchlist and in progress', 'Unwatched and current titles with runtime, IMDb rating and genres.'],
    vibes: ['Vibe groups', 'Watchlist sorted into mood groups with a suggested order.'],
    watched_meta: ['Audience scores & directors', 'IMDb user ratings and directors for finished titles, AI-supplied where nothing matched.'],
    directors: ['Director\'s cut list', '22 directors with films in suggested viewing order.'],
    // New
    ranges: ['Top lists by time range', 'Last 4 weeks, 6 months, 12 months and lifetime, with rank changes.'],
    artists: ['Artist pages', 'Plays, minutes, firsts, monthly and hourly listening per artist.'],
    tracks: ['Song pages', 'Plays, skips, monthly listening per song.'], albums: ['Album pages', 'Plays and top songs per album.'],
    moments: ['Milestones and recently played', 'Play milestones, last 60 plays, per-year and per-month tops.'],
    views: ['Record, clock, constellation, pulse', 'Day-by-day listening, top artist by hour, shared sessions, weekly pulse.'],
    library: ['Library deep cuts', 'Lapsed favourites, unplayed songs by top artists, unfinished albums.'],
    recs: ['Discover picks', 'Picks by era and vibe, tagged with my play counts.'],
    books: ['Goodreads library', 'My Goodreads export (Oct 31, 2026). Genres are AI-assisted tags, with Open Library subjects for the rest.'],
    tv: ['Apple TV app viewing', 'Video Play Activity from my Apple export. Other apps aren\'t in it.'],
    outside: ['Albums from outside my library', 'Hand-picked international records, genres I don\'t play and the canon, for the fourth Album of the day.'],
    picks: ['Discover pool', 'The essentials and the off-the-map albums merged into one list, checked against my plays and my library.'],
    run_songs: ['Songs on my runs', 'Every song that has played during a run: plays, skips, runs, where in the run, and pace against my usual that year. Plus well-played songs that have never been on one.'],
    library_albums: ['Full albums in my library', 'Every album with 5+ songs and 60%+ of it in my Apple Music library, with how much of it I\'ve played.'],
  };
  const fileOf = (id) => {
    const json = ['watched', 'watchlist', 'vibes', 'watched_meta', 'directors', 'ranges', 'artists', 'tracks', 'albums', 'moments', 'views', 'library', 'recs', 'books', 'tv', 'library_albums', 'outside', 'picks', 'run_songs'];
    return D + id + (json.includes(id) ? '.json' : '.csv');
  };

  // ---------------- dash runtime ----------------
  const store = {}, calcs = {}, listeners = [], draws = new Map();
  const DEFAULTS = { tab: 'index', year: '2024', hyear: 'All', sport: 'Run', workout: null };
  let params = { ...DEFAULTS };
  let queued = false;
  const schedule = () => {
    if (queued) return; queued = true;
    requestAnimationFrame(() => {
      queued = false;
      listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
      runDraws();
    });
  };
  function load(id) {
    if (store[id] || calcs[id]) return;
    if (!SOURCES[id]) { store[id] = { status: 'missing', data: [] }; return; }
    store[id] = { status: 'loading', data: [] };
    const f = fileOf(id);
    fetch(f).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return f.endsWith('.csv') ? r.text() : r.json(); })
      .then((x) => {
        let data, columns;
        if (typeof x === 'string') { data = d3.csvParse(x); columns = data.columns; }
        else data = Array.isArray(x) ? x : (x.rows || x.data || x.results || x);
        store[id] = { status: 'ok', data, columns, rows: data, raw: x };
        schedule();
      })
      .catch((e) => { store[id] = { status: 'error', data: [], message: String(e) }; schedule(); });
  }
  function calcResult(id) {
    const c = calcs[id];
    const ins = c.inputs.map((i) => dash.data(i));
    const bad = ins.find((d) => d.status !== 'ok');
    if (bad) return { status: bad.status, data: [] };
    if (!c.memo || c.memo.some((d, i) => d !== ins[i].data)) { c.memo = ins.map((d) => d.data); c.out = c.fn(...c.memo); }
    return { status: 'ok', data: c.out, rows: c.out };
  }
  function runDraws(only) {
    for (const [name, fn] of draws) {
      if (only && name !== only) continue;
      document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
        if (el.closest('[hidden]')) return;
        try { fn(el); } catch (e) { console.error('draw', name, e); }
      });
    }
  }
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  window.dash = {
    data(id) { if (calcs[id]) return calcResult(id); load(id); return store[id]; },
    raw(id) { load(id); return store[id] && store[id].raw; },
    onData(fn) { listeners.push(fn); try { fn(); } catch (e) { console.error(e); } },
    draw(name, fn) { if (fn) { draws.set(name, fn); schedule(); } else runDraws(name); },
    calc(id, { inputs, fn }) { calcs[id] = { inputs, fn }; },
    loader() {},
    params: () => ({ ...params }),
    setParams(p) { params = { ...params, ...p }; schedule(); },
    resetParams() { params = { ...DEFAULTS }; schedule(); },
    setLink(name) { try { history.replaceState(null, '', '#' + name); } catch (e) { /* ignore */ } },
    refresh: schedule,
    get colors() { return [0, 1, 2, 3, 4, 5, 6, 7].map((i) => css('--s' + i)); },
    sources: SOURCES, fileOf,
  };
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(schedule, 150); });
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener && mq.addEventListener('change', schedule);
  new MutationObserver(schedule).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // ---------------- helpers ----------------
  const fmt = d3.format(',');
  const M = {
    css, fmt,
    f1: d3.format(',.1f'),
    compact: (v) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(v),
    hrs: (mins) => fmt(Math.round(mins / 60)),
    day: (s) => (s ? d3.utcFormat('%b %-d, %Y')(new Date(String(s).slice(0, 10) + 'T00:00:00Z')) : '—'),
    mon: (s) => d3.utcFormat('%b %Y')(new Date(s + '-01T00:00:00Z')),
    monLong: (s) => d3.utcFormat('%B %Y')(new Date(s + '-01T00:00:00Z')),
    el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; },
    ok: (...ids) => ids.every((i) => dash.data(i).status === 'ok'),
    get: (id) => (dash.data(id).status === 'ok' ? dash.raw(id) : null),
    accent: () => css('--accent'), ink: () => css('--ink'), muted: () => css('--muted'), dim: () => css('--dim'), ground: () => css('--ground'), raised: () => css('--raised'), line: () => css('--line'),
    series: (i) => css('--s' + (i % 8)),
    // canvas sized for the box at device pixel ratio
    // motion: `once(key, ms, fn)` runs fn(t) 0..1 the first time a key is seen, then fn(1); honours reduced motion
    motion: () => !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches),
    _once: new Set(),
    ease: (t) => 1 - Math.pow(1 - t, 3),
    once(key, ms, fn) {
      if (!M.motion() || M._once.has(key)) { M._once.add(key); fn(1); return null; }
      M._once.add(key); fn(0);
      const t0 = performance.now(); let raf;
      const step = (now) => { const t = Math.min(1, (now - t0) / ms); fn(M.ease(t)); if (t < 1) raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
      return () => cancelAnimationFrame(raf);
    },
    canvas(box, h, cls = 'mx-canvas') {
      box.replaceChildren();
      const w = Math.max(280, box.clientWidth || 600);
      const c = document.createElement('canvas'); c.className = cls;
      const r = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(w * r); c.height = Math.round(h * r); c.style.width = '100%'; c.style.height = h + 'px';
      const ctx = c.getContext('2d'); ctx.scale(r, r); box.append(c);
      return { c, ctx, w, h };
    },
    tip(box) {
      let t = box.querySelector(':scope > .mx-tip');
      if (!t) { t = document.createElement('div'); t.className = 'mx-tip'; t.hidden = true; box.append(t); }
      return {
        show(ev, head, lines = []) {
          t.replaceChildren(M.el('div', 'mx-tip-h', head));
          lines.forEach((l) => t.append(M.el('div', '', l)));
          t.hidden = false;
          const br = box.getBoundingClientRect();
          let x = ev.clientX - br.left + 14, y = ev.clientY - br.top + 14;
          if (x + t.offsetWidth > br.width) x = Math.max(0, ev.clientX - br.left - t.offsetWidth - 14);
          if (y + t.offsetHeight > br.height) y = Math.max(0, ev.clientY - br.top - t.offsetHeight - 14);
          t.style.left = x + 'px'; t.style.top = y + 'px';
        },
        hide() { t.hidden = true; },
      };
    },
    // colour per artist / show / genre: top N get series colours, the rest muted
    palette(keys, n = 8) { const m = new Map(); keys.slice(0, n).forEach((k, i) => m.set(k, M.series(i))); return (k) => m.get(k) || M.dim(); },
    chips(box, items, cur, onPick) {
      box.replaceChildren();
      items.forEach(([v, label]) => {
        const b = M.el('button', 'mx-chip', label); b.type = 'button'; b.setAttribute('aria-pressed', String(v === cur));
        b.addEventListener('click', () => onPick(v)); box.append(b);
      });
    },
    // runtime capabilities, resolved lazily
    cap: (name) => window.localCaps.use(name),
    async save(filename, data) {
      const dl = await M.cap('downloads');
      if (!dl) { M.toast('Saving files isn\'t available in this view.'); return false; }
      try { await dl.save({ filename, data }); return true; }
      catch (e) {
        const c = e && e.code;
        if (c === 'declined') return false;
        M.toast(c === 'rate_limited' ? 'Another save is still open. Try again in a moment.' : 'That file couldn\'t be saved here.');
        return false;
      }
    },
    toast(msg) {
      let t = document.querySelector('.mx-toast');
      if (!t) { t = M.el('div', 'mx-toast'); t.setAttribute('role', 'status'); document.body.append(t); }
      t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3200);
    },
    fontsReady: null,
  };
  M.fontsReady = Promise.all([
    '900 40px "NHG Display"', '700 40px "NHG Display"', '500 40px "NHG Display"', '300 40px "NHG Display"', '200 40px "NHG Display"',
    '400 20px "Nohemi"', '800 20px "Nohemi"', '400 20px "Gail Rock"', '100 20px "Gail Rock"', '900 20px "Anacute"',
    '900 40px "Druk"', '900 40px "Druk XXCond"', '400 20px "PP Editorial New"', 'italic 400 20px "PP Editorial New"',
    '400 40px "Crowveil"', '400 20px "Thornville"', '400 20px "Gail Rock"', '700 20px "Gail Rock"', '400 20px "Anacute"', '700 20px "Anacute"',
  ].map((f) => document.fonts.load(f).catch(() => null))).then(() => document.fonts.ready);
  M.img = () => Promise.resolve(null);
  window.M = M;
})();
