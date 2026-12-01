/* Watch › Ranked. Every finished movie and show placed in one ranking with the same "more than this one?"
   questions my albums use. One list, so the movie ranking, the TV ranking, every genre ranking and the
   movies-vs-TV comparison are all the same answers read different ways. My 0–10 scores stay as they are.
   Saved as one document: wrank/order { order: [ids, best first], at }. */
(() => {
  const { el, fmt } = M;
  const SIZE = 15;
  const S = { open: false, pool: 'all', cards: [], i: 0, done: [], skipped: new Set(), lo: 0, hi: 0, hist: [], placed: false, gallop: false, dir: 0, step: 2, last: 0, p: -1, busy: false };
  const V = { fmt: 'all', genre: 'all', all: false };
  let model = null, saved = [], ready = false, db = null;

  // movies vs TV: series are TV, movies are movies, anime goes by length (a film-length anime is a movie)
  const fmtOf = (w) => (w.kind === 'Movie' ? 'movie' : w.kind === 'Anime' && w.minutes && w.minutes <= 180 ? 'movie' : 'tv');
  const FMT = { movie: 'Movie', tv: 'TV' };
  const genresOf = (w) => (w.genres || '').split(',').map((g) => g.trim()).filter(Boolean);
  const finished = () => (model && model.status === 'ok' ? model.watched.filter((w) => w.status === 'Finished') : []);
  const byId = () => new Map(finished().map((w) => [w.id, w]));
  // my ranking, limited to titles that are still in my finished log
  const order = () => { const m = byId(); const seen = new Set(); return saved.filter((id) => m.has(id) && !seen.has(id) && seen.add(id)).map((id) => m.get(id)); };
  const unranked = () => { const r = new Set(saved); return finished().filter((w) => !r.has(w.id) && !S.skipped.has(w.id)); };
  const score = (w) => (w.rating == null ? '—' : (Math.round(w.rating * 10) / 10).toString());
  const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const redraw = () => ['wr-session', 'wr-lists', 'wr-compare'].forEach((n) => dash.draw(n));

  wl.onModel((m) => { model = m; redraw(); });
  (async () => {
    try {
      db = await window.localCaps.use('db');
      if (db) db.collection('wrank').onSnapshot((snap) => {
        const d = snap.docs.find((x) => x.exists && x.id === 'order'); const o = d ? d.data().order : null;
        saved = Array.isArray(o) ? o : []; ready = true; redraw();
      }, () => { ready = true; redraw(); });
      else { ready = true; redraw(); }
    } catch (e) { db = null; ready = true; redraw(); }
  })();
  async function persist(ids) {
    if (!db) { M.toast('My ranking can\'t be saved in this view.'); return false; }
    try { await db.collection('wrank').doc('order').set({ order: ids, at: new Date().toISOString() }); saved = ids; return true; }
    catch (e) { M.toast('That placement didn\'t save. Try again.'); return false; }
  }

  // ---------- a session ----------
  function build() {
    const p = unranked().filter((w) => S.pool === 'all' || fmtOf(w) === S.pool);
    // newest first, because those are the ones I remember best
    return p.sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, SIZE);
  }
  function reset() {
    const o = order(), a = S.cards[S.i];
    S.lo = 0; S.hi = o.length; S.hist = []; S.placed = o.length === 0; S.gallop = false; S.dir = 0; S.step = 2; S.p = -1;
    // first question starts where my score says it should sit, so a title whose rank agrees with its score takes fewer questions
    S.est = !a || a.rating == null ? o.length >> 1 : o.filter((w) => w.rating != null && w.rating > a.rating).length + (o.filter((w) => w.rating === a.rating).length >> 1);
  }
  function start(pool) { if (pool) S.pool = pool; S.cards = build(); S.i = 0; S.done = []; S.open = true; reset(); redraw(); }
  function probe(o, a) {
    if (S.lo >= S.hi) return -1;
    const clamp = (x) => Math.max(S.lo, Math.min(S.hi - 1, x));
    let p = !S.hist.length ? clamp(S.est) : S.gallop ? clamp(S.last + S.dir * S.step) : (S.lo + S.hi) >> 1;
    // ask against the same format while one is still in range; the last question or two cross over to the other format
    const f = fmtOf(a); let best = -1, bd = Infinity;
    for (let i = S.lo; i < S.hi; i++) if (fmtOf(o[i]) === f) { const d = Math.abs(i - p); if (d < bd) { bd = d; best = i; } }
    return best >= 0 ? best : p;
  }
  function answer(more) {
    if (S.placed || S.p < 0) return;
    S.hist.push({ lo: S.lo, hi: S.hi, gallop: S.gallop, dir: S.dir, step: S.step, last: S.last });
    const d = more ? -1 : 1;
    if (S.hist.length === 1) { S.dir = d; S.step = 2; S.gallop = true; } else if (S.gallop && d === S.dir) S.step *= 2; else S.gallop = false;
    S.last = S.p; if (more) S.hi = S.p; else S.lo = S.p + 1;
    if (S.lo >= S.hi) S.placed = true;
    dash.draw('wr-session');
  }
  function undo() { const h = S.hist.pop(); if (!h) return; Object.assign(S, h); S.placed = false; dash.draw('wr-session'); }
  async function saveCurrent() {
    const a = S.cards[S.i]; if (!a || !S.placed || S.busy) return;
    S.busy = true;
    const ids = order().map((w) => w.id).filter((id) => id !== a.id); const pos = Math.min(S.lo, ids.length);
    const next = ids.slice(0, pos).concat([a.id], ids.slice(pos));
    const ok = await persist(next); S.busy = false; if (!ok) { dash.draw('wr-session'); return; }
    S.done.push({ a, pos: pos + 1, of: next.length }); S.i++; reset(); redraw();
  }
  function skip() { const a = S.cards[S.i]; if (!a) return; S.skipped.add(a.id); const more = build().filter((x) => !S.cards.includes(x)); S.cards.splice(S.i, 1, ...(more.length ? [more[0]] : [])); reset(); dash.draw('wr-session'); }
  async function unrank(id) { const ids = order().map((w) => w.id).filter((x) => x !== id); if (await persist(ids)) { M.toast('Taken out of my ranking. It\'s back in the queue.'); redraw(); } }

  document.addEventListener('keydown', (e) => {
    if (!S.open || e.altKey || e.metaKey || e.ctrlKey) return; const sec = document.getElementById('p-watch'); if (!sec || sec.hidden) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    if (!S.placed && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); answer(e.key === 'ArrowUp'); }
    else if (e.key === 'Enter' && S.placed && S.cards[S.i]) { e.preventDefault(); saveCurrent(); }
  });

  const meta = (w) => [w.kind, genresOf(w).slice(0, 3).join(', '), w.platform && w.platform !== 'Unknown' ? w.platform : '', w.date ? `finished ${M.day(w.date)}` : ''].filter(Boolean).join(' · ');
  const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };

  dash.draw('wr-session', (box) => {
    if (!model || model.status !== 'ok' || !ready) { box.textContent = 'Loading my watch log…'; return; }
    box.replaceChildren();
    const o = order(), un = unranked(), tot = finished().length;
    if (!S.open) {
      const intro = el('div', 'rt-intro');
      intro.append(el('p', 'rt-lede', 'Every movie and show I\'ve finished, placed in one ranking with a few "more than this one?" questions each. My scores stay; the ranking is what settles the ties.'));
      const nm = un.filter((w) => fmtOf(w) === 'movie').length, nt = un.length - nm;
      const b = el('div', 'aotd-btns');
      if (un.length) b.append(btn('mx-btn mx-btn-accent', o.length ? `Rank ${Math.min(SIZE, un.length)} more` : 'Start ranking', () => start('all')));
      if (nm) b.append(btn('mx-btn', 'Movies only', () => start('movie')));
      if (nt) b.append(btn('mx-btn', 'TV only', () => start('tv')));
      intro.append(b);
      intro.append(el('p', 'mx-note', un.length ? `${fmt(o.length)} of ${fmt(tot)} finished titles ranked · ${fmt(nm)} movies and ${fmt(nt)} shows still waiting, newest first. The first question starts where my score puts a title, so most take three to five answers. On a keyboard: ↑ more, ↓ not more, Enter saves.` : `All ${fmt(tot)} finished titles are ranked. New ones show up here the day I mark them finished.`));
      box.append(intro); return;
    }
    const a = S.cards[S.i];
    const strip = el('div', 'rt-strip'); const cells = el('div', 'rt-cells'); const n = Math.max(1, S.done.length + (S.cards.length - S.i));
    cells.style.gridTemplateColumns = `repeat(${Math.min(SIZE, n)}, minmax(0, 1fr))`;
    for (let i = 0; i < Math.min(SIZE, n); i++) { const c = el('i'); if (i < S.done.length) { c.className = 'on'; c.style.setProperty('--v', 1 - (S.done[i].pos - 1) / Math.max(1, S.done[i].of)); } else if (i === S.done.length && a) c.className = 'cur'; cells.append(c); }
    strip.append(el('span', 'mx-label', `Ranking · ${String(Math.min(S.done.length + (a ? 1 : 0), n)).padStart(2, '0')} / ${String(Math.min(SIZE, n)).padStart(2, '0')}`), cells); box.append(strip);
    if (!a) {
      const wrap = el('div', 'rt-done'); const tiles = el('div', 'mx-tiles');
      [['Placed this session', String(S.done.length), 'titles'], ['Ranked, all time', fmt(o.length), `of ${fmt(tot)} finished`], ['Still waiting', fmt(un.length), 'unranked']].forEach(([l, v, s]) => { const t = el('div', 'mx-tile'); t.append(el('span', 'mx-label', l), el('span', 'mx-big', v), el('span', 'mx-sub', s)); tiles.append(t); });
      wrap.append(tiles);
      if (S.done.length) { const ol = el('ol', 'mx-list'); const ids = o.map((w) => w.id); S.done.map((x) => ({ ...x, now: ids.indexOf(x.a.id) + 1 })).sort((x, y) => x.now - y.now).forEach((x) => { const li = el('li'); const t = el('div', 't', x.a.title); t.append(el('span', '', `${FMT[fmtOf(x.a)]} · my score ${score(x.a)}`)); li.append(el('span', 'n', `#${x.now}`), t, el('span', 'v', `of ${o.length}`)); ol.append(li); }); wrap.append(ol); }
      const b = el('div', 'aotd-btns'); if (un.length) b.append(btn('mx-btn mx-btn-accent', `Rank ${Math.min(SIZE, un.length)} more`, () => start())); b.append(btn('mx-mini', 'Done for now', () => { S.open = false; redraw(); }));
      wrap.append(b); box.append(wrap); return;
    }
    const others = o.filter((w) => w.id !== a.id); if (S.hi > others.length) S.hi = others.length; if (S.lo >= S.hi) S.placed = true;
    const card = el('article', 'rt-card'); const head = el('div', 'rt-head');
    head.append(el('span', 'mx-label', meta(a)), el('h3', 'aotd-title rt-title', a.title), el('p', 'mx-sub', `My score: ${score(a)}${a.rating == null ? ' (not scored yet)' : ' / 10'}`));
    card.append(head);
    const body = el('div', 'rt-body'); const rk = el('div', 'aotd-rank rt-block');
    if (!S.placed) {
      S.p = probe(others, a); const other = others[S.p]; const left = Math.ceil(Math.log2(S.hi - S.lo + 1));
      rk.append(el('span', 'mx-label', `Where it sits · up to ${left} more question${left === 1 ? '' : 's'}`));
      const q = el('p', 'aotd-q'); q.append('Do I like ', el('b', '', a.title), ' more than ', el('b', '', other.title), el('span', 'aotd-q-by', ` (${other.kind}, my score ${score(other)}${other.title === a.title && other.date ? `, the one I finished ${M.day(other.date)}` : ''})`), '?'); rk.append(q);
      const b = el('div', 'aotd-btns'); b.append(btn('mx-btn mx-btn-accent', 'More', () => answer(true)), btn('mx-btn', 'Not more', () => answer(false))); if (S.hist.length) b.append(btn('mx-mini', 'Undo', undo)); rk.append(b);
    } else {
      const pos = S.lo, nn = others.length + 1;
      rk.append(el('span', 'mx-label', 'Where it sits'));
      const line = el('p', 'aotd-q'); line.append(el('b', 'aotd-rankno', `#${pos + 1}`), ` of ${nn}`);
      if (nn > 1) line.append(el('span', 'aotd-q-by', pos === 0 ? ` · above ${others[0].title}` : pos >= others.length ? ` · below ${others[others.length - 1].title}` : ` · between ${others[pos - 1].title} and ${others[pos].title}`));
      rk.append(line);
      const f = fmtOf(a); const inF = others.slice(0, pos).filter((w) => fmtOf(w) === f).length + 1; const ofF = others.filter((w) => fmtOf(w) === f).length + 1;
      rk.append(el('p', 'mx-sub', `#${inF} of ${ofF} ${f === 'movie' ? 'movies' : 'shows'}`));
      if (S.hist.length) rk.append(btn('mx-mini', 'Undo last answer', undo));
    }
    body.append(rk);
    const btns = el('div', 'aotd-btns rt-btns');
    if (S.placed) { const ok = btn('mx-btn mx-btn-accent', S.i + 1 >= S.cards.length ? 'Save & finish' : 'Save & next', () => { ok.disabled = true; saveCurrent(); }); btns.append(ok); }
    btns.append(btn('mx-mini', 'Skip this one', skip), btn('mx-mini', 'Stop here', () => { S.cards = S.cards.slice(0, S.i); dash.draw('wr-session'); }));
    body.append(btns); card.append(body); box.append(card);
  });

  // ---------- the lists: overall, by format, by genre ----------
  dash.draw('wr-lists', (box) => {
    if (!model || model.status !== 'ok' || !ready) return;
    box.replaceChildren();
    const o = order();
    if (!o.length) { box.append(el('p', 'mx-note', 'Nothing ranked yet. The lists fill in as I place titles above.')); return; }
    const overall = new Map(o.map((w, i) => [w.id, i + 1]));
    const seenT = new Set(), dup = new Set(); o.forEach((w) => (seenT.has(w.title) ? dup.add(w.title) : seenT.add(w.title)));
    const fpos = new Map(); ['movie', 'tv'].forEach((f) => o.filter((w) => fmtOf(w) === f).forEach((w, i) => fpos.set(w.id, i + 1)));
    const inFmt = o.filter((w) => V.fmt === 'all' || fmtOf(w) === V.fmt);
    const gc = new Map(); inFmt.forEach((w) => genresOf(w).forEach((g) => gc.set(g, (gc.get(g) || 0) + 1)));
    const genres = [...gc.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (V.genre !== 'all' && !gc.has(V.genre)) V.genre = 'all';
    const f1 = el('div', 'mx-chips'); M.chips(f1, [['all', `Everything · ${o.length}`], ['movie', `Movies · ${o.filter((w) => fmtOf(w) === 'movie').length}`], ['tv', `TV · ${o.filter((w) => fmtOf(w) === 'tv').length}`]], V.fmt, (v) => { V.fmt = v; V.all = false; dash.draw('wr-lists'); });
    const f2 = el('div', 'mx-chips wr-genres'); M.chips(f2, [['all', 'All genres'], ...genres.map(([g, n]) => [g, `${g} · ${n}`])], V.genre, (v) => { V.genre = v; V.all = false; dash.draw('wr-lists'); });
    box.append(f1, f2);
    const rows = inFmt.filter((w) => V.genre === 'all' || genresOf(w).includes(V.genre));
    const what = `${V.genre === 'all' ? '' : V.genre + ' '}${V.fmt === 'movie' ? 'movies' : V.fmt === 'tv' ? 'shows' : 'titles'}`;
    box.append(el('p', 'mx-note', `${rows.length} ranked ${what}. The number on the left is the rank inside this list; on the right is where the same title sits ${V.fmt === 'all' && V.genre === 'all' ? 'among its own format' : 'overall'}. A title with two genres is ranked in both.`));
    const ol = el('ol', 'wr-list'); const show = V.all ? rows : rows.slice(0, 25);
    show.forEach((w, i) => {
      const li = el('li'); const t = el('div', 't', w.title); t.append(el('span', '', [w.kind, genresOf(w).join(', '), dup.has(w.title) && w.date ? `finished ${M.day(w.date)}` : ''].filter(Boolean).join(' · ')));
      const side = V.fmt === 'all' && V.genre === 'all' ? `${FMT[fmtOf(w)]} #${fpos.get(w.id)}` : `Overall #${overall.get(w.id)}`;
      const x = btn('mx-mini wr-x', 'Re-rank', () => unrank(w.id)); x.setAttribute('aria-label', `Take ${w.title} out of my ranking so I can place it again`);
      li.append(el('span', 'n', `#${i + 1}`), t, el('span', 's', score(w)), el('span', 'v', side), x); ol.append(li);
    });
    box.append(ol);
    if (rows.length > 25) box.append(btn('mx-mini', V.all ? 'Show the top 25' : `Show all ${rows.length}`, () => { V.all = !V.all; dash.draw('wr-lists'); }));
  });

  // ---------- movies against TV ----------
  dash.draw('wr-compare', (box) => {
    if (!model || model.status !== 'ok' || !ready) return;
    box.replaceChildren();
    const o = order(); const N = o.length;
    const mv = o.filter((w) => fmtOf(w) === 'movie'), tv = o.filter((w) => fmtOf(w) === 'tv');
    if (mv.length < 5 || tv.length < 5) { box.append(el('p', 'mx-note', `This needs at least 5 ranked movies and 5 ranked shows. So far: ${mv.length} movies, ${tv.length} shows.`)); return; }
    // standing: 100 is the top of the combined ranking, 0 the bottom
    const stand = new Map(o.map((w, i) => [w.id, N > 1 ? 100 * (1 - i / (N - 1)) : 100]));
    const st = (a) => Math.round(median(a.map((w) => stand.get(w.id))));
    const q = Math.max(1, Math.round(N / 4)); const topQ = o.slice(0, q);
    const sc = (a) => { const r = a.filter((w) => w.rating != null).map((w) => w.rating); return r.length ? (Math.round(mean(r) * 10) / 10).toFixed(1) : '—'; };
    const tiles = el('div', 'mx-tiles');
    [['Typical movie sits at', String(st(mv)), `of 100 · ${mv.length} ranked · avg score ${sc(mv)}`], ['Typical show sits at', String(st(tv)), `of 100 · ${tv.length} ranked · avg score ${sc(tv)}`],
      ['My top quarter', `${Math.round(100 * topQ.filter((w) => fmtOf(w) === 'movie').length / q)}%`, `movies · they are ${Math.round(100 * mv.length / N)}% of everything ranked`], ['#1 movie · #1 show', `#${o.indexOf(mv[0]) + 1} · #${o.indexOf(tv[0]) + 1}`, `${mv[0].title} · ${tv[0].title}`]]
      .forEach(([l, v, s]) => { const t = el('div', 'mx-tile'); t.append(el('span', 'mx-label', l), el('span', 'mx-big', v), el('span', 'mx-sub', s)); tiles.append(t); });
    box.append(tiles);
    // the whole ranking as one strip, best on the left
    const wrap = el('div', 'wr-stripwrap'); wrap.append(el('span', 'mx-label', 'My whole ranking, best on the left · tall marks are shows'));
    const strip = el('div', 'wr-strip'); strip.setAttribute('role', 'img'); strip.setAttribute('aria-label', `Combined ranking of ${N} titles; movies and shows marked separately`);
    o.forEach((w) => { const i = el('i', fmtOf(w) === 'tv' ? 'tv' : ''); strip.append(i); }); wrap.append(strip);
    const lg = el('p', 'mx-note'); lg.append(el('i', 'wr-key'), ' Movie   ', el('i', 'wr-key tv'), ' Show'); wrap.append(lg); box.append(wrap);
    // by genre
    const gs = new Map(); o.forEach((w) => genresOf(w).forEach((g) => { const e = gs.get(g) || { movie: [], tv: [] }; e[fmtOf(w)].push(w); gs.set(g, e); }));
    const rows = [...gs.entries()].filter(([, e]) => e.movie.length + e.tv.length >= 3).sort((a, b) => (b[1].movie.length + b[1].tv.length) - (a[1].movie.length + a[1].tv.length));
    if (rows.length) {
      box.append(el('h3', '', 'Genre by genre'), el('p', 'wl-note', 'Standing is where that genre\'s typical title sits in my combined ranking (100 = top). An edge is only called when both formats have 3 or more ranked titles in the genre and the gap is 10 points or more.'));
      const ol = el('ol', 'wr-list wr-gl'); const head = el('li', 'h'); head.append(el('span', 'n', ''), el('div', 't', 'Genre'), el('span', 's', 'Movies'), el('span', 's', 'TV'), el('span', 'v', 'Edge')); ol.append(head);
      rows.forEach(([g, e]) => {
        const li = el('li'); const cell = (a) => (a.length ? `${st(a)} · ${a.length}` : '—');
        const both = e.movie.length >= 3 && e.tv.length >= 3; const d = both ? st(e.movie) - st(e.tv) : 0;
        const best = [...e.movie, ...e.tv].sort((x, y) => stand.get(y.id) - stand.get(x.id))[0];
        const t = el('div', 't', g); t.append(el('span', '', `Best: ${best.title}`));
        li.append(el('span', 'n', ''), t, el('span', 's', cell(e.movie)), el('span', 's', cell(e.tv)), el('span', 'v', !both ? 'too few' : Math.abs(d) < 10 ? 'even' : d > 0 ? `Movies +${d}` : `TV +${-d}`)); ol.append(li);
      });
      box.append(ol);
    }
    // where my ranking and my scores disagree
    const scored = o.filter((w) => w.rating != null);
    if (scored.length >= 12) {
      const byScore = [...scored].sort((a, b) => b.rating - a.rating); const n = scored.length;
      // a score's expected place is the middle of its block of ties
      const exp = new Map(); for (let i = 0; i < n;) { let j = i; while (j < n && byScore[j].rating === byScore[i].rating) j++; for (let k = i; k < j; k++) exp.set(byScore[k].id, (i + j - 1) / 2); i = j; }
      const gaps = scored.map((w, i) => ({ w, gap: exp.get(w.id) - i })).filter((x) => Math.abs(x.gap) >= Math.max(3, n * 0.12));
      const up = gaps.filter((x) => x.gap > 0).sort((a, b) => b.gap - a.gap).slice(0, 5), down = gaps.filter((x) => x.gap < 0).sort((a, b) => a.gap - b.gap).slice(0, 5);
      box.append(el('h3', '', 'Where my ranking and my scores disagree'), el('p', 'wl-note', 'Titles I placed well above or below where their score says they belong. These are the scores worth a second look.'));
      const grid = el('div', 'wl-grid');
      [['Ranked above its score', up, 'higher'], ['Ranked below its score', down, 'lower']].forEach(([h, list, word]) => {
        const c = el('div', 'wr-col'); c.append(el('span', 'mx-label', h));
        if (!list.length) c.append(el('p', 'mx-note', 'None stand out yet.'));
        else { const ol = el('ol', 'mx-list'); list.forEach((x) => { const li = el('li'); const t = el('div', 't', x.w.title); t.append(el('span', '', `${FMT[fmtOf(x.w)]} · my score ${score(x.w)}`)); li.append(el('span', 'n', `#${o.indexOf(x.w) + 1}`), t, el('span', 'v', `${Math.round(Math.abs(x.gap))} ${word}`)); ol.append(li); }); c.append(ol); }
        grid.append(c);
      });
      box.append(grid);
    }
  });

  window.WRANK = { order, fmtOf, unranked };
})();
