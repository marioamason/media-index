
/* Shared helpers, the model built from the two files plus your saved updates, and the store link. */
window.wl = (() => {
  const fmt1 = (v) => (v == null || Number.isNaN(v) ? '' : d3.format('.1f')(v));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
  const timeOf = (w) => {
    if (!w.minutes) return '';
    const h = w.minutes / 60;
    const t = h < 2.5 ? `${Math.floor(h)}h ${String(Math.round(w.minutes % 60)).padStart(2, '0')}m` : `${Math.round(h * 10) / 10}h`;
    return w.kind === 'Movie' || !w.episodes ? t : `${t} · ${w.episodes} eps`;
  };

  const state = { logs: [], db: null, dbReady: false, listeners: [] };

  const merge = (watchedRows, listRows) => {
    const watched = new Map(watchedRows.map((r) => [r.id, { ...r }]));
    const list = new Map(listRows.map((r) => [r.id, { ...r }]));
    const logs = [...state.logs].sort((a, b) => (a.at || '').localeCompare(b.at || ''));
    for (const l of logs) {
      const base = list.get(l.id) || watched.get(l.id) || { id: l.id, title: l.title, kind: 'Movie', platform: 'Unknown', minutes: null, genres: '', rating: null, rating_source: '', hook: '', released: true, episodes: null, matched: l.title };
      const fields = {};
      ['title', 'kind', 'platform', 'minutes', 'genres', 'hook', 'episodes'].forEach((k) => { if (l[k] != null && l[k] !== '') fields[k] = l[k]; });
      if (Array.isArray(fields.genres)) fields.genres = fields.genres.join(', ');
      if (fields.title != null) fields.title = String(fields.title);
      if (l.list === 'Watching' || l.list === 'Watchlist') {
        const prev = list.get(l.id) || base;
        list.set(l.id, { ...prev, ...fields, list: l.list, matched: prev.matched || fields.title || prev.title });
        watched.delete(l.id);
      } else if (l.list === 'Finished' || l.list === 'Did not finish') {
        const src = list.get(l.id) || base;
        list.delete(l.id);
        const date = l.date || '';
        watched.set(l.id, { id: l.id, title: fields.title || src.title, kind: fields.kind || src.kind, platform: fields.platform || src.platform || 'Unknown', date, month: date.slice(0, 7), rating: l.my_rating == null || l.my_rating === '' ? null : Number(l.my_rating), status: l.list, genres: fields.genres || src.genres || '', minutes: fields.minutes || src.minutes || null });
      } else if (l.list === 'Removed') {
        list.delete(l.id);
      }
    }
    return { watched: [...watched.values()], list: [...list.values()] };
  };

  const build = () => {
    const W = dash.data('watched'), L = dash.data('watchlist');
    if (W.status !== 'ok' || L.status !== 'ok') return { status: W.status !== 'ok' ? W.status : L.status };
    const { watched, list } = merge(W.data, L.data);
    const rated = watched.filter((w) => w.rating != null);
    const base = mean(rated.map((w) => w.rating));
    const byG = {};
    rated.forEach((w) => (w.genres || '').split(', ').filter(Boolean).forEach((g) => { (byG[g] = byG[g] || []).push(w.rating); }));
    const genres = Object.entries(byG).map(([genre, r]) => { const avg = mean(r); return { genre, titles: r.length, avg_rating: r1(avg), lift: (avg - base) * r.length / (r.length + 5) }; })
      .sort((a, b) => b.avg_rating - a.avg_rating || b.titles - a.titles);
    const lift = Object.fromEntries(genres.map((g) => [g.genre, g.lift]));
    const picks = list.map((w) => {
      const gs = (w.genres || '').split(', ').filter(Boolean);
      const you = base + (gs.length ? gs.reduce((s, g) => s + (lift[g] || 0), 0) / gs.length : 0);
      return { ...w, time: timeOf(w), fit: r1(((w.rating ?? base) + you) / 2) };
    });

    const asOf = today(), year = asOf.slice(0, 4), md = asOf.slice(5);
    const inYear = (y) => watched.filter((w) => w.date && w.date.slice(0, 4) === y && w.date.slice(5) <= md);
    const now = inYear(year), prev = inYear(String(Number(year) - 1));
    const top = genres.filter((g) => g.titles >= 5)[0];
    const wl = list.filter((w) => w.list === 'Watchlist');
    const summary = {
      finished_ytd: now.filter((w) => w.status === 'Finished').length,
      finished_prev: prev.filter((w) => w.status === 'Finished').length,
      avg_ytd: r1(mean(now.filter((w) => w.rating != null).map((w) => w.rating))),
      avg_all: r1(base),
      hours_ytd: Math.round(now.reduce((s, w) => s + (w.minutes || 0), 0) / 60),
      watching: list.filter((w) => w.list === 'Watching').length,
      watchlist: wl.length,
      watchlist_hours: Math.round(wl.reduce((s, w) => s + (w.minutes || 0), 0) / 60),
      top_genre: top ? top.genre : null, top_genre_avg: top ? top.avg_rating : null, year,
    };

    const last = [asOf.slice(0, 7), ...watched.map((w) => w.month).filter(Boolean)].sort().pop();
    const monthly = [];
    for (let y = 2024, m = 1; `${y}-${String(m).padStart(2, '0')}` <= last; m === 12 ? (y++, m = 1) : m++) {
      const month = `${y}-${String(m).padStart(2, '0')}`;
      const got = watched.filter((w) => w.month === month && w.status === 'Finished');
      monthly.push({ month, finished: got.length, avg_rating: r1(mean(got.filter((w) => w.rating != null).map((w) => w.rating))), hours: Math.round(got.reduce((s, w) => s + (w.minutes || 0), 0) / 60) });
    }
    const byP = {};
    watched.filter((w) => w.status === 'Finished').forEach((w) => { (byP[w.platform || 'Unknown'] = byP[w.platform || 'Unknown'] || []).push(w); });
    const platforms = Object.entries(byP).map(([platform, a]) => ({ platform, finished: a.length, avg_rating: r1(mean(a.filter((w) => w.rating != null).map((w) => w.rating))) }))
      .sort((a, b) => (a.platform === 'Unknown') - (b.platform === 'Unknown') || b.finished - a.finished);
    const kinds = ['Movie', 'Series', 'Anime'].map((kind) => { const a = watched.filter((w) => w.kind === kind && w.status === 'Finished'); return { kind, finished: a.length, avg_rating: r1(mean(a.filter((w) => w.rating != null).map((w) => w.rating))), hours: Math.round(a.reduce((s, w) => s + (w.minutes || 0), 0) / 60) }; });
    const ratings = Array.from({ length: 11 }, (_, score) => ({ score, titles: rated.filter((w) => Math.floor(w.rating) === score).length }));
    const favs = rated.filter((w) => w.rating >= 9).sort((a, b) => b.rating - a.rating || (b.date || '').localeCompare(a.date || ''));
    const plats = [...new Set([...watched, ...list].map((w) => w.platform).filter((p) => p && p !== 'Unknown'))].sort();
    return { status: 'ok', watched, list, picks, genres, summary, monthly, platforms, kinds, ratings, favs, plats };
  };

  const render = () => { const m = build(); state.listeners.forEach((fn) => { try { fn(m); } catch (e) { setTimeout(() => { throw e; }); } }); };
  const onModel = (fn) => { state.listeners.push(fn); try { fn(build()); } catch (e) { setTimeout(() => { throw e; }); } };

  const save = async (id, patch) => {
    if (!state.db) throw new Error('not_available');
    const doc = { ...patch, id, at: new Date().toISOString() };
    Object.keys(doc).forEach((k) => doc[k] === undefined && delete doc[k]);
    await state.db.collection('log').doc(id).set(doc);
  };
  const undo = async (id) => { if (state.db) await state.db.collection('log').doc(id).delete(); };

  (async () => {
    try {
      const db = await window.localCaps.use('db');
      state.db = db;
      if (db) {
        db.collection('log').onSnapshot((snap) => {
          state.logs = snap.docs.filter((d) => d.exists).map((d) => ({ ...d.data(), id: d.id }));
          state.dbReady = true;
          render();
        }, () => { state.dbReady = true; render(); });
      }
    } catch (e) { state.db = null; }
    state.dbReady = true;
    render();
  })();

  const tip = (box) => {
    let t = box.querySelector('.wl-tip');
    if (!t) { t = document.createElement('div'); t.className = 'wl-tip'; box.appendChild(t); }
    return {
      show(event, head, line) {
        t.replaceChildren();
        const h = document.createElement('div'); h.className = 'wl-tip-h'; h.textContent = head; t.appendChild(h);
        const l = document.createElement('div'); l.textContent = line; t.appendChild(l);
        const [x, y] = d3.pointer(event, box);
        const w = t.offsetWidth, bw = box.clientWidth;
        t.style.left = Math.max(0, Math.min(bw - w, x - w / 2)) + 'px';
        t.style.top = Math.max(0, y - t.offsetHeight - 12) + 'px';
        t.style.opacity = 1;
      },
      hide() { t.style.opacity = 0; },
    };
  };
  const measure = (svg, texts) => {
    const g = svg.append('g').attr('opacity', 0);
    const w = d3.max(texts, (s) => g.append('text').style('font-size', 'var(--cds-font-size-caption)').text(s).node().getComputedTextLength()) || 0;
    g.remove();
    return w;
  };
  const failed = (el) => { el.replaceChildren(); const d = document.createElement('div'); d.className = 'wl-fail'; d.textContent = 'Failed to load'; el.appendChild(d); };
  const pending = (el, st) => { if (st === 'error') { el.classList.remove('dash-skeleton'); failed(el); } else { el.replaceChildren(); el.classList.add('dash-skeleton'); } };
  const ready = (el) => { el.classList.remove('dash-skeleton'); el.replaceChildren(); };
  const styleAxis = (g) => { g.attr('font-size', null).attr('font-family', null); g.selectAll('text').style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg-muted)'); g.select('.domain').attr('stroke', 'var(--cds-chart-axis)'); g.selectAll('.tick line').attr('stroke', 'var(--cds-chart-grid)'); };
  const monthName = (m) => d3.utcFormat('%Y-%m')(new Date(m + '-01T00:00:00Z'));
  const td = (text, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = text == null ? '' : String(text); return c; };
  const btn = (text, cls, fn, label) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'wl-mini' + (cls ? ' ' + cls : ''); b.textContent = text; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; };

  return { state, fmt1, today, save, undo, onModel, render, tip, measure, failed, pending, ready, styleAxis, monthName, td, btn, canSave: () => !!state.db };
})();
dash.onData(() => wl.render());
