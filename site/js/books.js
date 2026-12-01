/* Books: Goodreads library. Uses the bundled export, or a newer one imported on the page (saved to the page's database). */
(() => {
  const { el, fmt } = M;
  let dbBooks = null, dbAt = null;
  // books I log on the page: kept apart from the Goodreads data and layered on top, so a new import never wipes them
  const logs = new Map();
  const squash = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s*\([^()]*\)\s*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const sameBook = (b, e) => (e.book_id != null && String(b.id) === String(e.book_id)) || (squash(b.title) === squash(e.title) && (!e.author || squash(b.author) === squash(e.author)));
  const overlay = (base) => {
    const out = base.slice();
    logs.forEach((e) => {
      const i = e.reread ? -1 : out.findIndex((b) => !b.reread && sameBook(b, e));
      const was = i >= 0 ? out[i] : (e.reread ? out.find((b) => !b.reread && sameBook(b, e)) : null);
      // a book that's already finished can't be pulled back to To read (or Reading, unless it's started after that finish) by an older log entry
      const stale = !!was && was.shelf === 'read' && !e.reread && (e.shelf === 'to-read' || (e.shelf === 'currently-reading' && !!was.date_read && was.date_read >= (e.started || e.date_added || '')));
      const shelf = stale ? 'read' : e.shelf;
      const row = {
        ...(was || { id: e.id, full_title: e.title, series: '', series_no: '', binding: '', year_pub: null, read_count: 0, review: false, rating: 0, pages: null, genre: '', date_added: e.date_added || '' }),
        title: was ? was.title : e.title, author: e.author || (was ? was.author : ''), shelf,
        date_read: shelf === 'read' ? (e.date_read || (was ? was.date_read : '')) : '',
        rating: e.rating != null ? e.rating : (was ? was.rating : 0), pages: e.pages || (was ? was.pages : null), genre: e.genre || (was ? was.genre : ''),
        notes: e.notes || '', tags: e.tags || [], line: e.line || '', rec: e.rec || '', format: e.format || '', source: e.source || '', review: !!e.notes || (was ? was.review : false), logged: true,
      };
      if (shelf === 'read' && !row.read_count) row.read_count = 1;
      if (e.reread) { row.id = e.id; row.reread = true; }
      if (i >= 0) out[i] = row; else out.unshift(row);
    });
    return out;
  };
  let memoBase = null, memoRev = -1, memoOut = null, rev = 0;
  const B = () => {
    const base = dbBooks ? { books: dbBooks, source: `Goodreads export imported ${M.day(dbAt)}`, genre_note: '' } : M.get('books');
    if (!base) return base;
    if (memoBase !== base.books || memoRev !== rev) { memoBase = base.books; memoRev = rev; memoOut = overlay(base.books); }
    return { ...base, books: memoOut, source: logs.size ? `${base.source}, plus ${logs.size} logged here` : base.source };
  };
  window.BK = B;
  const TODAY = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();

  // ---- load a newer import from the database, if one exists ----
  (async () => {
    const db = await M.cap('db'); if (!db) return;
    try {
      db.doc('books/meta').onSnapshot(async (snap) => {
        if (!snap.exists) return;
        const meta = snap.data(); const rows = [];
        for (let i = 0; i < meta.chunks; i++) { const d = await db.doc(`books/part-${i}`).get(); if (d.exists) rows.push(...d.data().rows); }
        if (rows.length) { dbBooks = rows; dbAt = meta.at; dash.refresh(); }
      }, () => {});
    } catch (e) { /* no stored import */ }
  })();

  // ---- the log ----
  const logDb = async () => { const db = await M.cap('db'); return db ? db.collection('booklog') : null; };
  (async () => {
    const col = await logDb(); if (!col) return;
    try {
      col.onSnapshot((snap) => { logs.clear(); snap.docs.forEach((d) => { if (d.exists) logs.set(d.id, { ...d.data(), id: d.id }); }); rev++; dash.refresh(); }, () => {});
    } catch (e) { /* the log just stays empty in this view */ }
  })();
  const logSlug = (t, a) => ('log-' + squash(t + ' ' + a).replace(/ /g, '-')).slice(0, 100);
  window.BKLOG = {
    squash,
    find: (title, author, bookId) => [...logs.values()].filter((e) => !e.reread).find((e) => sameBook({ id: bookId, title, author }, e) || sameBook({ id: e.book_id, title: e.title, author: e.author }, { book_id: bookId ?? null, title, author })),
    // returns true when it saved
    async save(entry) {
      const col = await logDb();
      if (!col) { M.toast('Saving isn\'t available in this view.'); return false; }
      const hit = entry.id || entry.reread ? null : BKLOG.find(entry.title, entry.author, entry.book_id);
      const base = logSlug(entry.title, entry.author);
      const id = entry.id || (hit && hit.id) || (entry.reread ? `${base}-r${[...logs.keys()].filter((k) => k.startsWith(base)).length + 1}` : base);
      const doc = { book_id: null, author: '', pages: null, genre: '', date_read: '', started: '', date_added: TODAY, rating: null, format: '', why: '', rec: '', tags: [], warnings: [], before: '', after: '', line: '', notes: '', reread: false, ...(logs.get(id) || {}), ...entry, id, at: new Date().toISOString() };
      try {
        await col.doc(id).set(doc);
        logs.set(id, doc); rev++; dash.refresh();
        if (window.RD) RD.sync(doc);
        // finishing or putting down a Libby loan, from anywhere on the page, returns it
        if (window.LIBBY && (doc.shelf === 'read' || doc.shelf === 'did-not-finish')) LIBBY.closeLoan(doc, doc.shelf === 'read' ? 'finished' : 'returned');
        return true;
      } catch (e) { M.toast('That couldn\'t be saved.'); return false; }
    },
    // open the log form with a book already picked (from Reading now, Libby, anywhere)
    log(x) { if (form) form.start(x); else pendingStart = x; },
    async remove(id) {
      const col = await logDb(); if (!col) return false;
      try { await col.doc(id).delete(); logs.delete(id); rev++; dash.refresh(); return true; }
      catch (e) { M.toast('That couldn\'t be removed.'); return false; }
    },
  };

  const SHELVES = [['read', 'Finished'], ['currently-reading', 'Reading'], ['to-read', 'To read'], ['did-not-finish', 'Did not finish']];
  const SHELF_NAME = Object.fromEntries(SHELVES);
  const TAG_GROUPS = [
    ['The feeling', ['Devastating', 'Comforting', 'Haunting', 'Funny', 'Thrilling', 'Thought-provoking', 'Beautiful writing', 'Slow burn', 'Page-turner', 'Stuck with me', 'Overhyped', 'Disappointing']],
    ['The verdict', ['Great vacation read', 'Great, but not for me', 'Right book, wrong time', 'Book club material', 'Recommend to everyone', 'Only for the right person', 'Loved it, can\'t defend it', 'Wish I could read it fresh', 'Will reread', 'Needed a break after', 'Should\'ve been shorter', 'Ending made it', 'Ending ruined it']],
    ['What it\'s like', ['Character-driven', 'Plot-driven', 'Experimental', 'Dense', 'Quick read', 'Big ideas']],
  ];
  const FEELINGS = TAG_GROUPS.flatMap((g) => g[1]);
  const MAX_TAGS = 4;
  const WARNINGS = ['Heavy subject matter', 'Graphic violence', 'Needs a warning'];
  const FORMATS = ['Physical', 'Kindle', 'Audiobook', 'Library copy'];
  const WHYS = ['Friend rec', 'TikTok made me', 'Book club pick', 'Loved the author', 'Cover got me', 'Prize winner', 'Next in a series', 'Just curious'];
  const RECS = [['yes', 'Yes'], ['right', 'To the right person'], ['no', 'No']];
  const REC_NAME = Object.fromEntries(RECS);
  const BEFORE = ['Curious', 'Restless', 'Tired', 'Low', 'Hyped'];
  const AFTER = ['Lifted', 'Calm', 'Wrecked', 'Drained', 'Fired up', 'Unchanged'];
  const MOODS = [['comfort', 'Something comforting'], ['thrill', 'Something thrilling'], ['vacation', 'A vacation read'], ['funny', 'Make me laugh'], ['wreck', 'Wreck me'], ['ideas', 'Big ideas'], ['quick', 'Quick, I\'m busy'], ['different', 'Something different']];
  // one-of chips: tapping the picked one clears it
  const pickOne = (box, items, cur, onPick) => M.chips(box, items.map((x) => (Array.isArray(x) ? x : [x, x])), cur, (v) => onPick(v === cur ? '' : v));
  const finishedLogs = () => [...logs.values()].filter((e) => e.shelf === 'read');
  const bookLine = (e) => [e.author, SHELF_NAME[e.shelf], e.date_read ? M.day(e.date_read) : '', e.rating ? stars(e.rating) : '', e.format, e.rec ? `recommend: ${REC_NAME[e.rec].toLowerCase()}` : '', e.reread ? 'reread' : ''].filter(Boolean).join(' · ');

  // Log a book, in three moves: pick the book (what I'm in the middle of is one tap away), say what happened, rate it.
  // Everything else lives behind More. A Libby loan logged finished or put down is returned at the same time.
  let form = null, pendingStart = null;
  dash.draw('b-log', (box) => {
    if (box.dataset.ready) { if (form) { form.genres(); form.quick(); } return; } box.dataset.ready = '1';
    const field = (label, input, cls, forId) => { const w = el('div', 'lg-field' + (cls ? ' ' + cls : '')); const l = el(forId ? 'label' : 'span', 'mx-label', label); if (forId) l.htmlFor = forId; w.append(l, input); return w; };
    const mk = (id, type = 'text') => { const i = el('input', 'mx-select'); i.type = type; i.id = id; i.autocomplete = 'off'; return i; };
    const title = mk('lg-title', 'search'), author = mk('lg-author'), pages = mk('lg-pages', 'number'), started = mk('lg-started', 'date'), date = mk('lg-date', 'date'), rating = mk('lg-rating', 'number'), genre = mk('lg-genre'), line = mk('lg-line');
    pages.min = 1; pages.inputMode = 'numeric'; rating.min = 0; rating.max = 5; rating.step = 0.25; rating.inputMode = 'decimal'; rating.placeholder = '0 to 5'; date.max = TODAY; started.max = TODAY; line.placeholder = 'A line worth keeping';
    title.placeholder = 'Title or author'; title.setAttribute('aria-label', 'Find the book');
    const list = el('datalist'); list.id = 'lg-genres'; genre.setAttribute('list', 'lg-genres');
    const notes = el('textarea', 'mx-select aotd-notes'); notes.id = 'lg-notes'; notes.rows = 3; notes.placeholder = 'What stayed with me';
    const shelfBox = el('div', 'mx-chips lg-shelf');
    const hint = el('p', 'mx-note lg-hint', ''); hint.setAttribute('role', 'status');
    const st = { stage: 'pick', shelf: 'read', bookId: null, editId: null, tags: [], warnings: [], format: '', why: '', rec: '', before: '', after: '', reread: false, libby: null };
    const tagBox = el('div', 'lg-taggroups'), tagNote = el('span', 'mx-note', '');
    const warnBox = el('div', 'mx-chips'), fmtBox = el('div', 'mx-chips'), whyBox = el('div', 'mx-chips'), recBox = el('div', 'mx-chips'), beforeBox = el('div', 'mx-chips'), afterBox = el('div', 'mx-chips'), rereadBox = el('div', 'mx-chips'), rateBox = el('div', 'lg-rate');
    const paintTags = () => {
      tagNote.textContent = `${st.tags.length} of ${MAX_TAGS} picked`;
      tagBox.replaceChildren(...TAG_GROUPS.map(([name, items]) => {
        const g = el('div', 'lg-taggroup'); const chips = el('div', 'mx-chips'); g.append(el('span', 'mx-sub', name), chips);
        chips.append(...items.map((t) => {
          const b = el('button', 'mx-chip', t); b.type = 'button'; b.setAttribute('aria-pressed', String(st.tags.includes(t)));
          b.addEventListener('click', () => {
            if (st.tags.includes(t)) st.tags = st.tags.filter((x) => x !== t);
            else if (st.tags.length >= MAX_TAGS) { hint.textContent = `I can pick up to ${MAX_TAGS}. Tap one to clear it first.`; return; }
            else st.tags = [...st.tags, t];
            hint.textContent = ''; paintTags();
          });
          return b;
        }));
        return g;
      }));
      M.chips(warnBox, WARNINGS.map((w) => [w, w]), null, () => {});
      warnBox.querySelectorAll('.mx-chip').forEach((b) => { const w = b.textContent; b.setAttribute('aria-pressed', String(st.warnings.includes(w))); b.addEventListener('click', () => { st.warnings = st.warnings.includes(w) ? st.warnings.filter((x) => x !== w) : [...st.warnings, w]; paintTags(); }); });
    };
    // one tap for the ratings I give most; the number field still takes any quarter
    const paintRate = () => M.chips(rateBox, [['3', '3'], ['3.5', '3.5'], ['4', '4'], ['4.5', '4.5'], ['5', '5']], rating.value ? String(Number(rating.value)) : '', (v) => { rating.value = rating.value && Number(rating.value) === Number(v) ? '' : v; paintRate(); });
    rating.addEventListener('input', paintRate);
    const paintOnes = () => {
      pickOne(fmtBox, FORMATS, st.format, (v) => { st.format = v; paintOnes(); });
      pickOne(whyBox, WHYS, st.why, (v) => { st.why = v; paintOnes(); });
      pickOne(recBox, RECS, st.rec, (v) => { st.rec = v; paintOnes(); });
      pickOne(beforeBox, BEFORE, st.before, (v) => { st.before = v; paintOnes(); });
      pickOne(afterBox, AFTER, st.after, (v) => { st.after = v; paintOnes(); });
      M.chips(rereadBox, [['y', 'This was a reread']], st.reread ? 'y' : '', () => { st.reread = !st.reread; paintOnes(); });
      paintRate();
    };
    const group = (label, chips, cls, sub) => { const w = el('div', 'lg-field ' + (cls || 'lg-wide')); w.setAttribute('role', 'group'); w.setAttribute('aria-label', label); const h = el('div', 'lg-taghead'); h.append(el('span', 'mx-label', label)); if (sub) h.append(sub); w.append(h, chips); return w; };
    const tagsF = group('How it felt', tagBox, 'lg-wide', tagNote), warnF = group('Content', warnBox), fmtF = group('Format', fmtBox), whyF = group('Why I picked it up', whyBox), recF = group('Would I recommend it?', recBox), rereadF = group('Reread', rereadBox);
    const moodF = el('div', 'lg-field lg-wide'); moodF.setAttribute('role', 'group'); moodF.setAttribute('aria-label', 'Mood before and after');
    const moodGrid = el('div', 'lg-moods'); const mb = el('div', 'lg-taggroup'), ma = el('div', 'lg-taggroup'); mb.append(el('span', 'mx-sub', 'Going in'), beforeBox); ma.append(el('span', 'mx-sub', 'Coming out'), afterBox); moodGrid.append(mb, ma);
    const moodHead = el('div', 'lg-taghead'); moodHead.append(el('span', 'mx-label', 'Mood before and after')); moodF.append(moodHead, moodGrid);
    // step one: the search, with what I'm in the middle of as one-tap picks under it
    const strip = el('div', 'lg-strip');
    const stepPick = el('span', 'lg-steps', '01 · Which book'), stepWhat = el('span', 'lg-steps', '02 · What happened'), stepRate = el('span', 'lg-steps', '03 · How it was');
    const titleWrap = el('div', 'lg-title-wrap'); const sug = el('ul', 'mx-suggest'); sug.hidden = true; titleWrap.append(title, sug);
    const quickBox = el('div', 'lg-quick');
    strip.append(stepPick, titleWrap, quickBox);
    const startedF = field('Started', started, '', 'lg-started'), dateF = field('Finished on', date, '', 'lg-date'), lineF = field('Standout line', line, 'lg-wide', 'lg-line'), notesF = field('Thoughts', notes, 'lg-wide', 'lg-notes');
    const ratingF = field('My rating', rating, 'lg-wide', 'lg-rating'); ratingF.classList.add('lg-rating-f'); { const row = el('div', 'lg-row'); row.append(rating, rateBox); ratingF.append(row); }
    const chosen = el('div', 'lg-chosen'); const chosenT = el('b'), chosenS = el('span', 'mx-sub'); const chosenEd = el('button', 'mx-mini', 'Edit title'); chosenEd.type = 'button';
    chosenEd.addEventListener('click', () => { titleWrap.hidden = false; chosenEd.hidden = true; title.focus(); });
    const chosenHead = el('div', 'lg-chosen-h'); chosenHead.append(chosenT, chosenEd); chosen.append(chosenHead, chosenS);
    const paint = () => {
      M.chips(shelfBox, SHELVES, st.shelf, (v) => { st.shelf = v; paint(); });
      const fin = st.shelf === 'read', done = fin || st.shelf === 'did-not-finish', tbr = st.shelf === 'to-read';
      dateF.hidden = !fin; rereadF.hidden = !fin; startedF.hidden = tbr; fmtF.hidden = tbr;
      [ratingF, tagsF, warnF, recF, moodF, lineF, notesF, stepRate].forEach((f) => { f.hidden = !done; });
      chosenT.textContent = title.value.trim() || 'New book';
      chosenS.textContent = [author.value.trim(), st.libby ? 'Libby loan' : '', st.format].filter(Boolean).join(' · ');
    };
    const genres = () => { const b = B(); if (!b) return; list.replaceChildren(...[...new Set(b.books.map((x) => x.genre).filter(Boolean))].sort().map((g) => new Option(g, g))); };
    const go = el('button', 'mx-btn mx-btn-accent', 'Log book'); go.type = 'button';
    const cancel = el('button', 'mx-btn', 'Start over'); cancel.type = 'button';
    const stage = (s) => { st.stage = s; const f = s === 'form'; grid.hidden = !f; actions.hidden = !f; shelfBox.hidden = !f; stepWhat.hidden = !f; chosen.hidden = !f; quickBox.hidden = f; titleWrap.hidden = f; chosenEd.hidden = !f; stepPick.hidden = f; if (f) paint(); };
    const reset = () => {
      [title, author, pages, rating, genre, notes, line, started].forEach((i) => { i.value = ''; }); date.value = TODAY;
      Object.assign(st, { shelf: 'read', bookId: null, editId: null, tags: [], warnings: [], format: '', why: '', rec: '', before: '', after: '', reread: false, libby: null });
      hint.textContent = ''; go.textContent = 'Log book'; more.open = false; sug.hidden = true; paint(); paintTags(); paintOnes(); stage('pick'); quick();
    };
    cancel.addEventListener('click', reset);
    const fill = (x, log) => {
      const L = log || {};
      title.value = x.title || ''; author.value = x.author || ''; pages.value = x.pages || ''; genre.value = x.genre || '';
      rating.value = (L.rating != null ? L.rating : x.rating) || ''; notes.value = L.notes || x.notes || ''; line.value = L.line || '';
      st.bookId = log ? (log.book_id ?? null) : (typeof x.id === 'number' ? x.id : null);
      date.value = L.date_read || x.date_read || TODAY; started.value = L.started || '';
      st.tags = (L.tags || x.tags || []).slice(0, MAX_TAGS); st.warnings = L.warnings || []; st.format = L.format || x.format || ''; st.why = L.why || ''; st.rec = L.rec || ''; st.before = L.before || ''; st.after = L.after || ''; st.reread = !!L.reread;
      st.libby = window.LIBBY ? LIBBY.loanFor(x.title) : null;
      if (st.libby && !st.format) st.format = 'Library copy';
      paintTags(); paintOnes();
      more.open = !!(st.why || st.reread || st.warnings.length || st.before || st.after);
    };
    const show = () => { const d = box.closest('details'); if (d) d.open = true; box.closest('.mx-card').scrollIntoView({ block: 'start', behavior: M.motion() ? 'smooth' : 'auto' }); };
    // picking a book: from a suggestion, a quick pick, or a typed title nobody has heard of
    const pick = (x, opts = {}) => {
      const log = BKLOG.find(x.title, x.author, typeof x.id === 'number' ? x.id : null);
      fill(x, log); st.editId = log ? log.id : null; sug.hidden = true;
      st.shelf = opts.shelf || 'read'; stage('form');
      const parts = [];
      if (x.shelf === 'read' && !opts.fresh) parts.push(`Already marked read${x.date_read ? ' on ' + M.day(x.date_read) : ''}. Logging updates that entry; tap Reread in More to count it again.`);
      else if (x.shelf && x.shelf !== 'currently-reading') parts.push(`On my ${(SHELF_NAME[x.shelf] || x.shelf).toLowerCase()} list. Logging moves it.`);
      if (st.libby) parts.push('A Libby loan: logging it finished or put down returns it too.');
      hint.textContent = parts.join(' ');
      if (opts.scroll) show();
      if (st.shelf === 'read' && !rating.value) rating.focus({ preventScroll: !opts.scroll });
    };
    const quick = () => {
      if (st.stage !== 'pick') return;
      quickBox.replaceChildren();
      const seen = new Set(), items = [];
      const push = (x, tag) => { const k = squash(x.title); if (!k || seen.has(k)) return; seen.add(k); items.push({ ...x, tag }); };
      (window.LIBBY ? LIBBY.loans() : []).forEach((l) => push({ title: l.title, author: l.author, format: 'Library copy' }, l.due ? `Libby · due ${M.day(l.due).replace(/,.*$/, '')}` : 'Libby loan'));
      (window.RD && RD.current ? RD.current() : []).forEach((r) => push({ title: r.title, author: r.author, pages: r.pages, id: /^gr-\d+$/.test(r.id) ? Number(r.id.slice(3)) : undefined }, r.pages && r.page ? `p. ${r.page} of ${r.pages}` : 'Reading now'));
      const b = B(); if (b) b.books.filter((x) => x.shelf === 'currently-reading').forEach((x) => push(x, 'Reading'));
      if (!items.length) { quickBox.append(el('p', 'mx-note', 'Nothing on the go. Search a title above, or type a new one and press return.')); return; }
      quickBox.append(el('span', 'mx-label', 'On the go · tap one'));
      const chips = el('div', 'mx-chips');
      items.slice(0, 8).forEach((x) => { const c = el('button', 'mx-chip lg-pick'); c.type = 'button'; c.append(el('b', '', x.title), el('span', '', x.tag)); c.addEventListener('click', () => pick(x)); chips.append(c); });
      quickBox.append(chips);
    };
    let hits = [];
    title.addEventListener('input', () => {
      st.bookId = null; const q = squash(title.value); sug.replaceChildren(); const b = B();
      if (st.stage === 'form') { paint(); st.libby = window.LIBBY ? LIBBY.loanFor(title.value) : null; }
      if (q.length < 2 || !b) { sug.hidden = true; hits = []; return; }
      const starts = [], rest = [];
      b.books.forEach((x) => { const t = squash(x.title); if (t.startsWith(q)) starts.push(x); else if (t.includes(q) || squash(x.author).includes(q)) rest.push(x); });
      hits = [...starts, ...rest].slice(0, 7);
      hits.forEach((x) => {
        const li = el('li'); const bt = el('button', '', x.title); bt.type = 'button';
        bt.append(el('span', '', `${x.author} · ${(SHELF_NAME[x.shelf] || x.shelf).toLowerCase()}${x.date_read ? ' ' + M.day(x.date_read) : ''}`));
        bt.addEventListener('click', () => pick(x));
        li.append(bt); sug.append(li);
      });
      if (st.stage === 'pick') { const li = el('li'); const bt = el('button', '', `Log “${clean(title.value)}” as a new book`); bt.type = 'button'; bt.append(el('span', '', hits.length ? 'Not one of these' : 'Not in my library yet')); bt.addEventListener('click', () => pick({ title: clean(title.value) }, { fresh: true })); li.append(bt); sug.append(li); }
      sug.hidden = !sug.children.length;
    });
    title.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { sug.hidden = true; return; }
      if (e.key !== 'Enter') return;
      e.preventDefault(); const q = squash(title.value); if (q.length < 2) return;
      const exact = hits.find((x) => squash(x.title) === q);
      if (exact) pick(exact); else if (st.stage === 'pick') pick({ title: clean(title.value) }, { fresh: true }); else sug.hidden = true;
    });
    document.addEventListener('click', (e) => { if (!titleWrap.contains(e.target)) sug.hidden = true; });
    author.addEventListener('input', paint);
    go.addEventListener('click', async () => {
      const t = clean(title.value);
      if (!t) { hint.textContent = 'Give it a title.'; title.focus(); return; }
      const fin = st.shelf === 'read', done = fin || st.shelf === 'did-not-finish';
      let r = null;
      if (done && rating.value !== '') { r = Number(rating.value); if (!(r >= 0 && r <= 5)) { hint.textContent = 'Ratings go from 0 to 5.'; rating.focus(); return; } r = Math.round(r * 4) / 4; }
      if (fin && date.value > TODAY) { hint.textContent = 'That date is in the future.'; date.focus(); return; }
      if (started.value && fin && date.value && started.value > date.value) { hint.textContent = 'It started after it finished.'; started.focus(); return; }
      go.disabled = true;
      const entry = { ...(st.editId ? { id: st.editId } : {}), book_id: st.bookId, title: t, author: clean(author.value), pages: Number(pages.value) || null, genre: clean(genre.value), shelf: st.shelf,
        date_read: fin ? (date.value || TODAY) : '', started: started.value || '', rating: r, format: st.format, why: st.why,
        rec: done ? st.rec : '', tags: done ? st.tags : [], warnings: done ? st.warnings : [], before: done ? st.before : '', after: done ? st.after : '', line: done ? line.value.trim() : '', notes: done ? notes.value.trim() : '', reread: fin && st.reread };
      const wasLoan = !!st.libby && done;
      const ok = await BKLOG.save(entry);
      go.disabled = false;
      if (ok) { M.toast(`${fin ? 'Finished' : st.shelf === 'did-not-finish' ? 'Put down' : st.shelf === 'currently-reading' ? 'Reading' : 'Logged'} ${t}.${wasLoan ? ' Returned on Libby.' : ''}`); reset(); }
    });
    const grid = el('div', 'lg-grid');
    const more = el('details', 'lg-more lg-wide'); const moreSum = el('summary', 'mx-btn', 'More: pages, genre, format, why, mood, content'); const moreGrid = el('div', 'lg-grid');
    moreGrid.append(field('Pages', pages, '', 'lg-pages'), field('Genre', genre, '', 'lg-genre'), fmtF, whyF, rereadF, warnF, moodF); more.append(moreSum, moreGrid);
    grid.append(field('Author', author, '', 'lg-author'), dateF, startedF, stepRate, ratingF, recF, tagsF, lineF, notesF, more);
    stepRate.classList.add('lg-wide');
    const actions = el('div', 'lg-actions'); actions.append(go, cancel);
    box.append(strip, chosen, stepWhat, shelfBox, grid, list, hint, actions);
    form = {
      genres, quick,
      start(x) { pick(x, { shelf: x.shelf === 'did-not-finish' ? 'did-not-finish' : 'read', scroll: true, fresh: !!x.fresh }); },
      edit(e) { const b = B(); const row = b && b.books.find((x) => sameBook(x, e)); fill(row || e, e); st.editId = e.id; st.shelf = e.shelf; stage('form'); go.textContent = 'Save changes'; hint.textContent = `Editing ${e.title}.`; show(); },
      past(x) { fill(x, null); st.editId = null; st.shelf = 'read'; stage('form'); go.textContent = 'Save tags'; hint.textContent = `Tagging ${x.title}. Its date and rating stay unless I change them.`; show(); },
      reread(x) { fill(x, null); st.editId = null; st.shelf = 'read'; st.reread = true; date.value = TODAY; rating.value = ''; st.tags = []; stage('form'); paintTags(); paintOnes(); go.textContent = 'Log reread'; hint.textContent = `A second read of ${x.title}. It counts on its own, and the first read keeps its date and rating.`; show(); },
    };
    reset(); genres();
    if (pendingStart) { const x = pendingStart; pendingStart = null; form.start(x); }
  });

  // the share card for Not A Book Club: a 4:5 canvas in the page's look
  async function clubCard(e) {
    await M.fontsReady;
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
    const ink = '#EDEAE4', ground = '#0A0A0A', muted = '#8E8A84', accent = '#FF4A1C', lineC = '#262522';
    ctx.fillStyle = ground; ctx.fillRect(0, 0, W, H);
    const grain = await M.img('grain'); if (grain) V.grain(ctx, grain, W, H, 0.16, 'screen');
    ctx.strokeStyle = '#3A3936'; ctx.lineWidth = 2; ctx.strokeRect(36, 36, W - 72, H - 72);
    const wrap = (text, x, y, maxW, lh, font, color, max = 99) => { ctx.font = font; ctx.fillStyle = color; const words = String(text).split(/\s+/); let ln = '', n = 0; for (const w of words) { const t = ln ? ln + ' ' + w : w; if (ctx.measureText(t).width > maxW && ln) { ctx.fillText(ln, x, y); y += lh; ln = w; if (++n >= max - 1) { ln += '…'; break; } } else ln = t; } ctx.fillText(ln, x, y); return y + lh; };
    const mono = (s) => `400 26px "Gail Rock", monospace`;
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.font = mono(); ctx.fillStyle = muted; ctx.fillText('NOT A BOOK CLUB', 80, 120); ctx.textAlign = 'right'; ctx.fillText((e.date_read ? M.day(e.date_read) : TODAY).toUpperCase(), W - 80, 120); ctx.textAlign = 'left';
    ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(W / 2, 112, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = lineC; ctx.fillRect(80, 150, W - 160, 2);
    let y = 300; const big = e.title.length > 40 ? 76 : e.title.length > 22 ? 96 : 118;
    y = wrap(e.title.toUpperCase(), 80, y, W - 160, big * 0.92, `900 ${big}px "NHG Display", "Helvetica Neue", sans-serif`, ink, 4);
    y = wrap(e.author || '', 80, y + 10, W - 160, 48, `italic 400 40px "PP Editorial New", serif`, muted, 2);
    if (e.rating) { ctx.font = `300 110px "NHG Display", sans-serif`; ctx.fillStyle = ink; ctx.fillText(String(e.rating).replace(/\.0+$/, ''), 80, y + 110); ctx.font = mono(); ctx.fillStyle = muted; ctx.fillText('/ 5', 80 + ctx.measureText(String(e.rating)).width + 120, y + 110); y += 150; }
    const chips = [...(e.tags || []), e.rec ? `recommend: ${REC_NAME[e.rec]}` : ''].filter(Boolean);
    let cx = 80, cy = y + 30; ctx.font = `400 24px "Gail Rock", monospace`;
    chips.forEach((t) => { const tw = ctx.measureText(t.toUpperCase()).width + 44; if (cx + tw > W - 80) { cx = 80; cy += 62; } ctx.strokeStyle = '#4A4946'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(cx, cy, tw, 48, 24); ctx.stroke(); ctx.fillStyle = ink; ctx.fillText(t.toUpperCase(), cx + 22, cy + 32); cx += tw + 12; });
    y = chips.length ? cy + 110 : y + 40;
    if (e.line) { ctx.fillStyle = accent; ctx.fillRect(80, y - 40, 6, 0); y = wrap(`“${e.line}”`, 80, y, W - 160, 50, `italic 400 38px "PP Editorial New", serif`, ink, 6); }
    else if (e.notes) y = wrap(e.notes, 80, y, W - 160, 42, `400 30px "Nohemi", sans-serif`, ink, 7);
    ctx.fillStyle = lineC; ctx.fillRect(80, H - 150, W - 160, 2);
    ctx.font = mono(); ctx.fillStyle = muted; ctx.fillText('MARI INDEX', 80, H - 100); ctx.textAlign = 'right'; ctx.fillText(`${e.pages ? e.pages + ' PAGES · ' : ''}${(e.format || 'READ').toUpperCase()}`, W - 80, H - 100);
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    await M.save(`book-club-${squash(e.title).replace(/ /g, '-')}.png`, blob);
  }

  dash.draw('b-logged', (box) => {
    box.replaceChildren();
    let all = [...logs.values()].sort((a, z) => (z.at || '').localeCompare(a.at || ''));
    const used = [...new Set(all.flatMap((e) => e.tags || []))].sort((a, z) => FEELINGS.indexOf(a) - FEELINGS.indexOf(z));
    const picked = used.includes(dash.params().btag) ? dash.params().btag : '';
    if (!all.length) { box.append(el('p', 'mx-note', 'Books I log here count everywhere on the page, and a new Goodreads import won\'t overwrite them. Goodreads itself still needs its own update.')); return; }
    box.append(el('span', 'mx-label', 'Logged here'));
    if (used.length) M.chips(box.appendChild(el('div', 'mx-chips lg-filter')), [['', 'All'], ...used.map((t) => [t, t])], picked, (v) => dash.setParams({ btag: v }));
    if (picked) all = all.filter((e) => (e.tags || []).includes(picked));
    const ol = el('ol', 'mx-list lg-list');
    all.slice(0, picked ? all.length : 8).forEach((e) => {
      const li = el('li'); const t = el('div', 't', e.title);
      t.append(el('span', '', bookLine(e)));
      const extra = [...(e.tags || []), ...(e.warnings || []).map((w) => '⚠ ' + w), e.before && e.after ? `${e.before} → ${e.after}` : ''].filter(Boolean);
      if (extra.length) t.append(el('span', 'lg-tags', extra.join(' · ')));
      if (e.line) t.append(el('span', 'lg-line', `“${e.line}”`));
      if (e.notes) t.append(el('span', '', e.notes));
      const v = el('div', 'lg-row-btns');
      const ed = el('button', 'mx-mini', 'Edit'); ed.type = 'button'; ed.setAttribute('aria-label', `Edit ${e.title}`); ed.addEventListener('click', () => form && form.edit(e));
      v.append(ed);
      if (e.shelf === 'read' || e.shelf === 'did-not-finish') { const cd = el('button', 'mx-mini', 'Card'); cd.type = 'button'; cd.setAttribute('aria-label', `Save a book club card for ${e.title}`); cd.addEventListener('click', () => clubCard(e).catch(() => M.toast('That card couldn\'t be made.'))); v.append(cd); }
      const rm = el('button', 'mx-mini', 'Remove'); rm.type = 'button'; rm.setAttribute('aria-label', `Remove ${e.title} from the log`); rm.addEventListener('click', async () => { if (await BKLOG.remove(e.id)) M.toast(`Removed ${e.title} from the log.`); });
      v.append(rm); li.append(t, v); ol.append(li);
    });
    box.append(ol);
    if (!picked && all.length > 8) box.append(el('p', 'mx-note', `And ${all.length - 8} more.`));
  });

  // tag books I've already read, newest first
  let pastQ = '';
  dash.draw('b-past', (box) => {
    const b = B(); if (!b) { box.replaceChildren(); return; }
    if (!box.dataset.ready) {
      box.dataset.ready = '1';
      const s = el('input', 'mx-search'); s.type = 'search'; s.id = 'lg-past-q'; s.placeholder = 'Search what I\'ve read'; s.setAttribute('aria-label', 'Search books I have read');
      s.addEventListener('input', () => { pastQ = squash(s.value); dash.draw('b-past'); });
      box.append(s, el('ol', 'mx-list lg-list lg-past'), el('p', 'mx-note', ''));
    }
    const ol = box.querySelector('.lg-past'), note = box.querySelector('.mx-note'); ol.replaceChildren();
    const rows = b.books.filter((x) => x.shelf === 'read' && !x.logged && (!pastQ || squash(x.title).includes(pastQ) || squash(x.author).includes(pastQ))).sort((a, z) => (z.date_read || '').localeCompare(a.date_read || ''));
    rows.slice(0, pastQ ? 20 : 8).forEach((x) => {
      const li = el('li'); const t = el('div', 't', x.title); t.append(el('span', '', [x.author, x.date_read ? M.day(x.date_read) : 'no date', x.rating ? stars(x.rating) : ''].filter(Boolean).join(' · ')));
      const v = el('div', 'lg-row-btns'); const tg = el('button', 'mx-mini', 'Tag'); tg.type = 'button'; tg.setAttribute('aria-label', `Tag ${x.title}`); tg.addEventListener('click', () => form && form.past(x));
      const rr = el('button', 'mx-mini', 'Reread'); rr.type = 'button'; rr.setAttribute('aria-label', `Log a reread of ${x.title}`); rr.addEventListener('click', () => form && form.reread(x));
      v.append(tg, rr); li.append(t, v); ol.append(li);
    });
    if (!rows.length) ol.append(el('li', 'mx-empty', pastQ ? 'Nothing matches.' : 'Everything I\'ve read is tagged.'));
    note.textContent = `${fmt(rows.length)} read books without tags yet. Tagging one keeps its Goodreads date and rating.`;
  });

  // what I'm like as a reader, from what I've logged
  dash.draw('b-profile', (box) => {
    box.replaceChildren();
    const done = finishedLogs(); const rated = done.filter((e) => e.rating);
    if (done.length < 2) { box.append(el('p', 'mx-note', 'After a few logged books this will say what I keep rating high: which feelings, formats and reasons for picking a book up.')); return; }
    const avgBy = (key, min = 2) => d3.rollups(rated.flatMap((e) => (Array.isArray(e[key]) ? e[key] : [e[key]]).filter(Boolean).map((k) => [k, e.rating])), (v) => ({ n: v.length, avg: d3.mean(v, (x) => x[1]) }), (x) => x[0]).filter(([, v]) => v.n >= min).sort((a, z) => z[1].avg - a[1].avg);
    const lines = [];
    const tg = avgBy('tags'); if (tg.length) lines.push(['Rate highest', `${tg[0][0]} books average ${tg[0][1].avg.toFixed(2)} (${tg[0][1].n})${tg.length > 1 ? `, then ${tg[1][0]} at ${tg[1][1].avg.toFixed(2)}` : ''}`]);
    if (tg.length > 2) { const low = tg[tg.length - 1]; lines.push(['Rate lowest', `${low[0]} books average ${low[1].avg.toFixed(2)} (${low[1].n})`]); }
    const fm = avgBy('format'); if (fm.length) lines.push(['Best format', fm.map(([k, v]) => `${k} ${v.avg.toFixed(2)}`).join(' · ')]);
    const wh = avgBy('why'); if (wh.length) lines.push(['Best reason to pick one up', wh.map(([k, v]) => `${k} ${v.avg.toFixed(2)}`).join(' · ')]);
    const recs = done.filter((e) => e.rec); if (recs.length) lines.push(['Would recommend', `${Math.round(100 * recs.filter((e) => e.rec === 'yes').length / recs.length)}% outright, ${Math.round(100 * recs.filter((e) => e.rec === 'right').length / recs.length)}% to the right person`]);
    const af = d3.rollups(done.filter((e) => e.after), (v) => v.length, (e) => e.after).sort((a, z) => z[1] - a[1]); if (af.length) lines.push(['How I finish', `Most often ${af[0][0].toLowerCase()} (${af[0][1]} of ${d3.sum(af, (x) => x[1])})`]);
    const shift = done.filter((e) => e.before && e.after); if (shift.length) { const top = d3.rollups(shift, (v) => v.length, (e) => `${e.before} → ${e.after}`).sort((a, z) => z[1] - a[1])[0]; lines.push(['Usual arc', `${top[0]} (${top[1]} time${top[1] === 1 ? '' : 's'})`]); }
    const rr = done.filter((e) => e.reread).length; if (rr) lines.push(['Rereads', `${rr} logged`]);
    const wn = done.filter((e) => e.warnings && e.warnings.length).length; if (wn) lines.push(['Heavy reads', `${wn} of ${done.length} carried a content note`]);
    const pace = done.filter((e) => e.started && e.date_read).map((e) => ({ d: Math.max(1, (Date.parse(e.date_read) - Date.parse(e.started)) / 864e5), p: e.pages })).filter((x) => x.p);
    if (pace.length) lines.push(['Pace', `about ${Math.round(d3.sum(pace, (x) => x.p) / d3.sum(pace, (x) => x.d))} pages a day across ${pace.length} timed book${pace.length === 1 ? '' : 's'}`]);
    const ol = el('ol', 'mx-list lg-profile');
    lines.forEach(([k, v]) => { const li = el('li'); const t = el('div', 't', v); li.append(el('span', 'n', k), t, el('span', 'v', '')); ol.append(li); });
    box.append(ol, el('p', 'mx-note', `From ${done.length} finished books logged here; a tag or format needs two books before it counts.`));
  });

  // what should I read next: a mood, then rule-based picks from my to-read shelf
  let mood = '', picks = null, picking = false, pickErr = '';
  const tasteBrief = () => {
    const b = B(); if (!b) return '';
    const read = b.books.filter((x) => x.shelf === 'read');
    const loved = d3.rollups(read.filter((x) => x.rating >= 4), (v) => v.length, (x) => x.author).sort((a, z) => z[1] - a[1]).slice(0, 12).map((x) => x[0]);
    const genres = d3.rollups(read.filter((x) => x.genre && x.rating), (v) => d3.mean(v, (x) => x.rating), (x) => x.genre).sort((a, z) => z[1] - a[1]).map(([g, a]) => `${g} ${a.toFixed(1)}`);
    const recent = [...logs.values()].filter((e) => e.shelf === 'read').sort((a, z) => (z.date_read || '').localeCompare(a.date_read || '')).slice(0, 15).map((e) => `- ${e.title} (${e.author}): ${e.rating ? e.rating + '/5' : 'unrated'}${e.tags && e.tags.length ? '; ' + e.tags.join(', ') : ''}${e.rec ? '; recommend: ' + REC_NAME[e.rec] : ''}${e.notes ? '; "' + e.notes.slice(0, 160) + '"' : ''}`);
    const tagAvg = d3.rollups([...logs.values()].filter((e) => e.rating && e.tags).flatMap((e) => e.tags.map((t) => [t, e.rating])), (v) => d3.mean(v, (x) => x[1]), (x) => x[0]).sort((a, z) => z[1] - a[1]).map(([t, a]) => `${t} ${a.toFixed(1)}`);
    return `Authors I rate 4+ most often: ${loved.join(', ') || 'none yet'}.\nMy average rating by genre: ${genres.join(', ') || 'unknown'}.\nMy average rating by how a book felt: ${tagAvg.join(', ') || 'none yet'}.\nRecently logged, with my notes:\n${recent.join('\n') || '- nothing yet'}`;
  };
  const fallbackPicks = (b, m) => {
    const tbr = b.books.filter((x) => x.shelf === 'to-read');
    const loved = new Set(b.books.filter((x) => x.shelf === 'read' && x.rating >= 4).map((x) => x.author));
    const seriesNext = tbr.filter((x) => x.series && b.books.some((r) => r.shelf === 'read' && r.series === x.series));
    let list;
    if (m === 'quick') list = tbr.filter((x) => x.pages).sort((a, z) => a.pages - z.pages);
    else if (m === 'thrill') list = [...seriesNext, ...tbr.filter((x) => loved.has(x.author))];
    else if (m === 'different') list = tbr.filter((x) => !loved.has(x.author) && !x.series).sort((a, z) => a.date_added.localeCompare(z.date_added));
    else list = [...tbr.filter((x) => loved.has(x.author) && (x.pages || 300) < 420), ...seriesNext, ...tbr.filter((x) => (x.pages || 300) < 320)];
    const seen = new Set(); return list.filter((x) => !seen.has(x.id) && seen.add(x.id)).slice(0, 5).map((x) => ({ book: x, why: m === 'quick' ? `${x.pages} pages` : loved.has(x.author) ? 'An author I keep rating 4 or higher' : x.series ? `Next in ${x.series}` : 'Short, and been on the shelf a while' }));
  };
  function pickNext() {
    const b = B(); if (!b || !mood) return;
    picks = fallbackPicks(b, mood); pickErr = ''; dash.draw('b-next');
  }
  dash.draw('b-next', (box) => {
    box.replaceChildren(); const b = B(); if (!b) return;
    pickOne(box.appendChild(el('div', 'mx-chips')), MOODS, mood, (v) => { mood = v; picks = null; pickErr = ''; dash.draw('b-next'); });
    const row = el('div', 'lg-actions'); const go = el('button', 'mx-btn mx-btn-accent', picking ? 'Thinking…' : picks ? 'Pick again' : 'Pick for me'); go.type = 'button'; go.disabled = !mood || picking; go.id = 'lg-pick';
    go.addEventListener('click', pickNext); row.append(go); box.append(row);
    if (!mood) box.append(el('p', 'mx-note', 'Pick a mood and the page reads my to-read shelf and my ratings, then suggests five.'));
    if (picks) {
      const ol = el('ol', 'mx-list lg-list');
      picks.forEach(({ book: x, why }) => {
        const li = el('li'); const t = el('div', 't', x.title); t.append(el('span', '', `${x.author}${x.pages ? ' · ' + x.pages + ' pp' : ''}`)); if (why) t.append(el('span', 'lg-why', why));
        const v = el('div', 'lg-row-btns'); const st = el('button', 'mx-mini', 'Start it'); st.type = 'button'; st.setAttribute('aria-label', `Start reading ${x.title}`);
        st.addEventListener('click', async () => { if (await BKLOG.save({ book_id: x.id, title: x.title, author: x.author, pages: x.pages, genre: x.genre, shelf: 'currently-reading', started: TODAY })) M.toast(`Started ${x.title}. It's on the home page now.`); });
        v.append(st); li.append(t, v); ol.append(li);
      });
      box.append(ol);
    }
    if (pickErr) box.append(el('p', 'mx-note', pickErr));
  });

  // a month of books, for the media roundup
  let recapMonth = '';
  dash.draw('b-recap', (box) => {
    box.replaceChildren(); const d = dated(); if (!d.length) return;
    const months = [...new Set(d.map((x) => x.date_read.slice(0, 7)))].sort().reverse();
    const m = months.includes(recapMonth) ? recapMonth : months[0];
    const sel = el('select', 'mx-select'); sel.id = 'lg-recap-month'; sel.setAttribute('aria-label', 'Month'); sel.replaceChildren(...months.slice(0, 36).map((k) => new Option(M.monLong(k), k))); sel.value = m;
    sel.addEventListener('change', () => { recapMonth = sel.value; dash.draw('b-recap'); });
    const rows = d.filter((x) => x.date_read.slice(0, 7) === m).sort((a, z) => z.rating - a.rating);
    const logsIn = rows.map((x) => BKLOG.find(x.title, x.author, x.id)).filter(Boolean);
    const pages = d3.sum(rows, (x) => x.pages || 0);
    const tags = d3.rollups(logsIn.flatMap((e) => e.tags || []), (v) => v.length, (t) => t).sort((a, z) => z[1] - a[1]).slice(0, 4).map((x) => x[0]);
    const best = rows[0], worst = rows.length > 1 && rows.at(-1).rating ? rows.at(-1) : null;
    const line = logsIn.find((e) => e.line);
    const text = [`${M.monLong(m)} in books`, `${rows.length} finished · ${fmt(pages)} pages`, best ? `Best: ${best.title} by ${best.author}${best.rating ? ' (' + stars(best.rating) + ')' : ''}` : '', worst && worst !== best ? `Weakest: ${worst.title} (${stars(worst.rating)})` : '', tags.length ? `The month felt: ${tags.join(', ').toLowerCase()}` : '', line ? `Line of the month: “${line.line}” (${line.title})` : '', '', ...rows.map((x) => `${x.title} by ${x.author}${x.rating ? ' · ' + stars(x.rating) : ''}`)].filter((s, i, a) => s !== '' || a[i - 1] !== '').join('\n');
    const tiles = el('div', 'mx-tiles');
    [['Finished', String(rows.length), rows.map((x) => x.title).slice(0, 3).join(' · ') + (rows.length > 3 ? ' · …' : '')], ['Pages', fmt(pages), `about ${fmt(Math.round(pages / Math.max(1, rows.length)))} per book`], ['Best', best ? best.title : '–', best ? `${best.author}${best.rating ? ' · ' + stars(best.rating) : ''}` : ''], ['Felt', tags.length ? tags[0] : '–', tags.slice(1).join(' · ') || 'tag books to fill this in']].forEach(([l, v, s]) => { const t = el('div', 'mx-tile'); t.append(el('span', 'mx-label', l), el('span', 'mx-big' + (v.length > 12 ? ' lg-smallbig' : ''), v), el('span', 'mx-sub', s)); tiles.append(t); });
    const copy = el('button', 'mx-btn', 'Copy recap'); copy.type = 'button'; copy.addEventListener('click', () => { navigator.clipboard.writeText(text).then(() => M.toast('Recap copied.'), () => window.prompt('Copy:', text)); });
    const top = el('div', 'lg-actions'); top.append(sel, copy);
    const pre = el('pre', 'lg-recap'); pre.textContent = text;
    box.append(top, tiles, pre);
  });

  dash.draw('b-feelings', (box) => {
    box.replaceChildren();
    const tagged = [...logs.values()].filter((e) => e.tags && e.tags.length);
    if (!tagged.length) { box.append(el('p', 'mx-note', 'The feelings I pick when I log a book will add up here.')); return; }
    const rows = d3.rollups(tagged.flatMap((e) => e.tags.map((t) => [t, e.rating])), (v) => ({ n: v.length, avg: d3.mean(v.filter((x) => x[1]), (x) => x[1]) }), (x) => x[0]).sort((a, z) => z[1].n - a[1].n || a[0].localeCompare(z[0]));
    const max = rows[0][1].n; const ol = el('ol', 'mx-bars');
    rows.forEach(([name, v]) => { const li = el('li'); const b = el('i'); b.style.width = (100 * v.n / max) + '%'; li.append(el('span', 't', name), b, el('span', 'v', `${v.n} · ${v.avg ? '★ ' + v.avg.toFixed(2) : '–'}`)); ol.append(li); });
    box.append(ol, el('p', 'mx-note', `From ${tagged.length} book${tagged.length === 1 ? '' : 's'} I've tagged. The number is how many books, then my average rating for them.`));
  });

  // ---- import ----
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  function fromCsv(text) {
    const known = new Map(((M.get('books') || {}).books || []).map((b) => [String(b.id), b.genre]));
    return d3.csvParse(text).map((d) => {
      const full = clean(d.Title);
      const ser = full.match(/\(([^()]*?),?\s*#([\d.]+)\)\s*$/);
      const n = (v) => (v === '' || v == null ? null : Number(v));
      return {
        id: Number(d['Book Id']), title: full.replace(/\s*\([^()]*#[\d.]+\)\s*$/, ''), full_title: full,
        series: ser ? ser[1].trim() : '', series_no: ser ? ser[2] : '', author: clean(d.Author), rating: Number(d['My Rating']) || 0,
        pages: n(d['Number of Pages']), year_pub: n(d['Original Publication Year']) || n(d['Year Published']),
        date_read: (d['Date Read'] || '').replace(/\//g, '-'), date_added: (d['Date Added'] || '').replace(/\//g, '-'),
        shelf: d['Exclusive Shelf'], binding: d.Binding || '', read_count: Number(d['Read Count']) || 0, review: !!d['My Review'],
        genre: known.get(String(d['Book Id'])) || '',
      };
    }).filter((b) => b.id);
  }
  dash.draw('b-import', (box) => {
    if (box.dataset.ready) return; box.dataset.ready = '1';
    const input = el('input'); input.type = 'file'; input.accept = '.csv,text/csv'; input.id = 'gr-file'; input.className = 'mx-file';
    const label = el('label', 'mx-btn', 'Import a new Goodreads export'); label.htmlFor = 'gr-file';
    const status = el('span', 'mx-note', '');
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0]; if (!f) return;
      const rows = fromCsv(await f.text());
      if (!rows.length || !rows[0].title) { status.textContent = 'That file doesn\'t look like a Goodreads library export.'; return; }
      dbBooks = rows; dbAt = TODAY; dash.refresh();
      const db = await M.cap('db');
      if (!db) { status.textContent = `Showing ${fmt(rows.length)} books from that file for this visit. Saving isn't available in this view.`; return; }
      try {
        const per = 250, chunks = Math.ceil(rows.length / per);
        for (let i = 0; i < chunks; i++) await db.doc(`books/part-${i}`).set({ rows: rows.slice(i * per, (i + 1) * per) });
        await db.doc('books/meta').set({ chunks, at: TODAY, count: rows.length });
        status.textContent = `Saved ${fmt(rows.length)} books. They'll be here next time.`;
      } catch (e) { status.textContent = 'Showing that file for this visit; saving it was refused.'; }
    });
    box.append(input, label, status);
  });

  // ---- helpers ----
  const read = () => (B() ? B().books.filter((b) => b.shelf === 'read') : []);
  const dated = () => read().filter((b) => b.date_read).sort((a, z) => a.date_read.localeCompare(z.date_read));
  const stars = (r) => (r ? `★ ${String(r).replace(/\.0+$/, '')}` : 'unrated');

  dash.draw('b-source', (box) => { const b = B(); box.textContent = b ? `${b.source}. ${b.genre_note}` : ''; });

  dash.draw('b-tiles', (box) => {
    box.replaceChildren(); const b = B(); if (!b) return;
    const all = b.books, r = read(), d = dated();
    const year = TODAY.slice(0, 4), md = TODAY.slice(5);
    const ytd = d.filter((x) => x.date_read.slice(0, 4) === year), prev = d.filter((x) => x.date_read.slice(0, 4) === String(year - 1) && x.date_read.slice(5) <= md);
    const pagesY = d3.sum(ytd, (x) => x.pages || 0);
    const tbr = all.filter((x) => x.shelf === 'to-read');
    const pace = ytd.length / Math.max(1, (Date.parse(TODAY) - Date.parse(year + '-01-01')) / 864e5) * 365;
    const cur = all.filter((x) => x.shelf === 'currently-reading');
    const rated = r.filter((x) => x.rating > 0);
    [['Read in ' + year, fmt(ytd.length), `${prev.length} by this date last year`],
      ['Pages in ' + year, fmt(pagesY), `about ${fmt(Math.round(pagesY / Math.max(1, ytd.length)))} per book`],
      ['Read, all time', fmt(r.length), `${fmt(d3.sum(r, (x) => x.pages || 0))} pages`],
      ['Average rating', rated.length ? d3.format('.2f')(d3.mean(rated, (x) => x.rating)) : '–', `${rated.length} rated`],
      ['To be read', fmt(tbr.length), `${fmt(d3.sum(tbr, (x) => x.pages || 0))} pages, ${pace ? (tbr.length / pace).toFixed(1) : '–'} years at this pace`],
      ['Reading now', fmt(cur.length), cur.map((x) => x.title).join(' · ') || '–'],
    ].forEach(([l, v, s]) => { const t = el('div', 'mx-tile'); t.append(el('span', 'mx-label', l), el('span', 'mx-big', v), el('span', 'mx-sub', s)); box.append(t); });
  });

  dash.draw('b-month', (box) => {
    const d = dated(); if (!d.length) { box.replaceChildren(); return; }
    const first = d[0].date_read.slice(0, 7), last = TODAY.slice(0, 7);
    const months = []; let [y, m] = first.split('-').map(Number);
    for (;;) { const k = `${y}-${String(m).padStart(2, '0')}`; months.push(k); if (k >= last) break; m++; if (m > 12) { m = 1; y++; } }
    const by = d3.group(d, (x) => x.date_read.slice(0, 7));
    const H = 220; const { ctx, w, c } = M.canvas(box, H);
    const bw = (w - 30) / months.length, max = d3.max(months, (k) => (by.get(k) || []).length) || 1;
    const gk = d3.rollups(d, (v) => v.length, (x) => x.genre || 'Untagged').sort((a, z) => z[1] - a[1]).map((x) => x[0]);
    const col = M.palette(gk, 8);
    months.forEach((k, i) => {
      let yy = H - 22; (by.get(k) || []).forEach((bk) => { const bh = (H - 40) / max; ctx.fillStyle = col(bk.genre || 'Untagged'); ctx.fillRect(30 + i * bw + bw * 0.12, yy - bh + 1, bw * 0.76, bh - 1); yy -= bh; });
    });
    ctx.fillStyle = M.muted(); ctx.font = '400 10px "Gail Rock", monospace'; ctx.textAlign = 'right';
    for (let v = 0; v <= max; v += Math.max(1, Math.ceil(max / 4))) { const yy = H - 22 - v * (H - 40) / max; ctx.fillText(v, 24, yy + 3); }
    ctx.textAlign = 'center'; months.forEach((k, i) => { if (k.endsWith('-01') || i === 0) ctx.fillText(k.endsWith('-01') ? k.slice(0, 4) : M.mon(k), 30 + i * bw + bw / 2, H - 6); });
    const tip = M.tip(box);
    c.addEventListener('mousemove', (e) => { const i = Math.floor((e.offsetX - 30) / bw); const k = months[i]; if (!k) return tip.hide(); const list = by.get(k) || []; tip.show(e, `${M.monLong(k)} · ${list.length} books`, list.map((x) => `${x.title} ${x.rating ? '· ' + stars(x.rating) : ''}`)); });
    c.addEventListener('mouseleave', () => tip.hide());
    const lg = el('div', 'mx-legend'); gk.slice(0, 8).forEach((g) => { const s = el('span'); const i = el('i'); i.style.background = col(g); s.append(i, el('span', '', g)); lg.append(s); }); box.append(lg);
  });

  // the year in books: one stack per month, first finished at the bottom, every title readable at once
  let yearPick = null, yearPlayed = false;
  const shortTitle = (t) => String(t || '').replace(/\s*\([^()]*\)\s*$/, '').split(': ')[0];
  dash.draw('b-year', (box) => {
    box.replaceChildren(); if (!B()) return;
    const year = TODAY.slice(0, 4), nowMonth = TODAY.slice(5, 7);
    const list = dated().filter((b) => b.date_read.slice(0, 4) === year);
    if (!list.length) { box.append(el('p', 'mx-note', `Nothing finished in ${year} yet.`)); return; }
    const count = d3.rollups(list, (v) => v.length, (x) => x.genre || 'Untagged').sort((a, z) => (a[0] === 'Untagged') - (z[0] === 'Untagged') || z[1] - a[1]);
    const col = M.palette(count.map((x) => x[0]).filter((g) => g !== 'Untagged'), 8);
    const keyOf = (b) => `${b.id}|${b.date_read}`;
    const animate = !yearPlayed && M.motion(); yearPlayed = true;
    const detail = el('div', 'by-detail'); detail.setAttribute('aria-live', 'polite');
    const showDetail = () => {
      const b = list.find((x) => keyOf(x) === yearPick);
      detail.replaceChildren();
      if (!b) { detail.append(el('span', 'mx-sub', 'Tap a book for the details.')); return; }
      detail.append(el('b', '', b.title), el('span', 'mx-sub', [b.author, `Finished ${M.day(b.date_read)}`, stars(b.rating), `${b.pages ? fmt(b.pages) : '?'} pages`, b.genre || 'Untagged'].join(' · ')));
      if (b.line) detail.append(el('span', 'mx-sub', b.line));
    };
    const grid = el('div', 'by-grid'); let n = 0;
    d3.range(1, 13).forEach((m) => {
      const key = String(m).padStart(2, '0');
      const books = list.filter((b) => b.date_read.slice(5, 7) === key);
      const cell = el('div', 'by-month'); const stack = el('div', 'by-stack');
      books.forEach((b) => {
        const s = el('button', 'by-book'); s.type = 'button';
        const g = b.genre || 'Untagged';
        s.style.height = Math.max(30, (b.pages || 300) * 0.075) + 'px';
        s.style.background = col(g);
        if (g === 'Untagged') s.classList.add('is-untagged');
        if (animate) { s.classList.add('is-new'); s.style.animationDelay = (n++ * 22) + 'ms'; }
        s.setAttribute('aria-pressed', String(keyOf(b) === yearPick));
        s.setAttribute('aria-label', `${b.title} by ${b.author}, ${stars(b.rating)}, finished ${M.day(b.date_read)}`);
        s.append(el('span', 'by-t', shortTitle(b.title)));
        if (b.rating) s.append(el('span', 'by-r', String(b.rating)));
        s.addEventListener('click', () => {
          yearPick = yearPick === keyOf(b) ? null : keyOf(b);
          grid.querySelectorAll('.by-book').forEach((x) => x.setAttribute('aria-pressed', 'false'));
          if (yearPick) s.setAttribute('aria-pressed', 'true');
          showDetail();
        });
        stack.append(s);
      });
      const label = el('div', 'by-label');
      label.append(el('b', '', d3.utcFormat('%b')(new Date(`${year}-${key}-01T00:00:00Z`))));
      const later = key > nowMonth;
      label.append(el('span', '', books.length ? `${books.length} · ${fmt(d3.sum(books, (x) => x.pages || 0))} pp` : (later ? '' : key === nowMonth ? 'none yet' : 'none')));
      if (later) cell.classList.add('is-later');
      cell.append(stack, label); grid.append(cell);
    });
    const lg = el('div', 'mx-legend');
    count.forEach(([g, c]) => { const s = el('span'); const i = el('i'); i.style.background = col(g); s.append(i, el('span', '', `${g} ${c}`)); lg.append(s); });
    showDetail();
    box.append(grid, detail, lg, el('p', 'mx-note', `All ${list.length} books I've finished in ${year}. Each stack is a month, first finished at the bottom. Thickness is pages, colour is genre, the number is my rating.`));
  });

  // the shelf: every book you've read as a spine, oldest left
  dash.draw('b-shelf', (box) => {
    box.replaceChildren(); const d = dated(); if (!d.length) return;
    const gk = d3.rollups(d, (v) => v.length, (x) => x.genre || 'Untagged').sort((a, z) => z[1] - a[1]).map((x) => x[0]);
    const col = M.palette(gk, 8);
    const shelf = el('div', 'mx-shelf');
    let yr = '';
    d.forEach((b) => {
      const y = b.date_read.slice(0, 4);
      if (y !== yr) { yr = y; shelf.append(el('span', 'mx-shelf-year', y)); }
      const s = el('button', 'mx-spine'); s.type = 'button';
      s.style.width = Math.max(14, Math.min(46, (b.pages || 300) / 14)) + 'px';
      s.style.height = (120 + (b.rating || 3) * 18) + 'px';
      s.style.background = col(b.genre || 'Untagged');
      s.append(el('span', '', b.title));
      s.title = '';
      s.setAttribute('aria-label', `${b.title} by ${b.author}, ${stars(b.rating)}, read ${M.day(b.date_read)}`);
      const tip = M.tip(box);
      s.addEventListener('mouseenter', (e) => tip.show(e, b.title, [b.author, `${stars(b.rating)} · ${b.pages || '?'} pages`, `Read ${M.day(b.date_read)}`, b.genre || 'Untagged']));
      s.addEventListener('mouseleave', () => tip.hide());
      shelf.append(s);
    });
    box.append(shelf, el('p', 'mx-note', 'Every dated book I\'ve read, oldest on the left. Width is pages, height is my rating, colour is genre.'));
  });

  dash.draw('b-genres', (box) => {
    box.replaceChildren(); const r = read().filter((x) => x.genre); if (!r.length) return;
    const g = d3.rollups(r, (v) => ({ n: v.length, avg: d3.mean(v.filter((x) => x.rating), (x) => x.rating) }), (x) => x.genre).sort((a, z) => z[1].n - a[1].n);
    const max = g[0][1].n; const ol = el('ol', 'mx-bars');
    g.forEach(([name, v]) => { const li = el('li'); const b = el('i'); b.style.width = (100 * v.n / max) + '%'; li.append(el('span', 't', name), b, el('span', 'v', `${v.n} · ${v.avg ? '★ ' + v.avg.toFixed(2) : '–'}`)); ol.append(li); });
    box.append(ol);
  });

  dash.draw('b-authors', (box) => {
    box.replaceChildren(); const b = B(); if (!b) return;
    const r = read(); const tbr = b.books.filter((x) => x.shelf === 'to-read');
    const a = d3.rollups(r, (v) => ({ n: v.length, avg: d3.mean(v.filter((x) => x.rating), (x) => x.rating), pages: d3.sum(v, (x) => x.pages || 0) }), (x) => x.author).sort((p, q) => q[1].n - p[1].n || q[1].pages - p[1].pages).slice(0, 12);
    const ol = el('ol', 'mx-list');
    a.forEach(([name, v], i) => { const li = el('li'); const t = el('div', 't', name); const queued = tbr.filter((x) => x.author === name).length; t.append(el('span', '', `${fmt(v.pages)} pages${queued ? ` · ${queued} more on my TBR` : ''}`)); li.append(el('span', 'n', String(i + 1)), t, el('span', 'v', `${v.n} read · ${v.avg ? '★ ' + v.avg.toFixed(1) : '–'}`)); ol.append(li); });
    box.append(ol);
  });

  dash.draw('b-ratings', (box) => {
    box.replaceChildren(); const r = read().filter((x) => x.rating > 0); if (!r.length) return;
    const buckets = [[2, '2'], [3, '3'], [3.25, '3¼'], [3.75, '3¾'], [4, '4'], [4.25, '4¼'], [5, '5']].filter(([v]) => r.some((x) => x.rating === v));
    const max = d3.max(buckets, ([v]) => r.filter((x) => x.rating === v).length);
    const g = el('div', 'mx-week');
    buckets.forEach(([v, l]) => { const n = r.filter((x) => x.rating === v).length; const c = el('div', 'mx-week-col'); const b = el('i'); b.style.height = (100 * n / max) + '%'; if (n === max) b.classList.add('hi'); c.append(el('span', 'mx-week-v', String(n)), b, el('span', 'mx-label', '★' + l)); g.append(c); });
    box.append(g, el('p', 'mx-note', `${read().length - r.length} read books have no rating.`));
  });

  dash.draw('b-series', (box) => {
    box.replaceChildren(); const b = B(); if (!b) return;
    const s = d3.rollups(b.books.filter((x) => x.series), (v) => ({ read: v.filter((x) => x.shelf === 'read').length, all: v.length, author: v[0].author, max: d3.max(v, (x) => +x.series_no || 0) }), (x) => x.series)
      .filter(([, v]) => v.read >= 1 && v.all >= 2).sort((p, q) => q[1].read - p[1].read);
    const ol = el('ol', 'mx-list');
    s.forEach(([name, v]) => { const li = el('li'); const t = el('div', 't', name); t.append(el('span', '', v.author)); const dots = el('span', 'v'); dots.textContent = '●'.repeat(v.read) + '○'.repeat(Math.max(0, v.all - v.read)); li.append(el('span', 'n', `${v.read}/${v.all}`), t, dots); ol.append(li); });
    box.append(ol, el('p', 'mx-note', 'Series where I\'ve read at least one book and have two or more on my shelves. ● read, ○ on my list.'));
  });

  // best and worst of each month, for Not A Book Club
  dash.draw('b-bestworst', (tb) => {
    tb.replaceChildren(); const d = dated().filter((x) => x.rating > 0); if (!d.length) return;
    const by = d3.groups(d, (x) => x.date_read.slice(0, 7)).sort((a, z) => z[0].localeCompare(a[0]));
    by.forEach(([m, v]) => {
      const s = [...v].sort((a, z) => z.rating - a.rating);
      const tr = el('tr'); tr.append(el('td', 'dim', M.monLong(m)), el('td', '', `${s[0].title} (${stars(s[0].rating)})`), el('td', 'dim', s.length > 1 ? `${s.at(-1).title} (${stars(s.at(-1).rating)})` : '–'), el('td', 'num', String(v.length)));
      tb.append(tr);
    });
  });

  dash.draw('b-tbr', (box) => {
    box.replaceChildren(); const b = B(); if (!b) return;
    const tbr = b.books.filter((x) => x.shelf === 'to-read');
    const loved = new Set(read().filter((x) => x.rating >= 4).map((x) => x.author));
    const sort = dash.params().tbr || 'loved';
    M.chips(box.appendChild(el('div', 'mx-chips')), [['loved', 'Authors I rate 4+'], ['short', 'Shortest'], ['oldest', 'Waiting longest'], ['newest', 'Just added']], sort, (v) => dash.setParams({ tbr: v }));
    let list = tbr;
    if (sort === 'loved') list = tbr.filter((x) => loved.has(x.author));
    if (sort === 'short') list = tbr.filter((x) => x.pages).sort((a, z) => a.pages - z.pages);
    if (sort === 'oldest') list = [...tbr].sort((a, z) => a.date_added.localeCompare(z.date_added));
    if (sort === 'newest') list = [...tbr].sort((a, z) => z.date_added.localeCompare(a.date_added));
    const ol = el('ol', 'mx-list');
    list.slice(0, 15).forEach((x, i) => { const li = el('li'); const t = el('div', 't', x.title); t.append(el('span', '', x.author)); li.append(el('span', 'n', String(i + 1)), t, el('span', 'v', `${x.pages || '?'} pp · added ${M.day(x.date_added)}`)); ol.append(li); });
    if (!list.length) ol.append(el('li', '', 'Nothing here.'));
    box.append(ol, el('p', 'mx-note', `${fmt(tbr.length)} books on my to-read shelf.`));
  });
})();

/* Libby: 10 loans and 5 holds at a time. Keep the hold slots full with books I don't already own on Audible. */
(() => {
  const { el } = M;
  const TODAY = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const sq = (s) => (window.BKLOG ? BKLOG.squash(s) : String(s || '').toLowerCase());
  const tbr = document.getElementById('tbr-card');
  if (tbr && !document.getElementById('libby-card')) {
    const card = el('div', 'mx-card'); card.id = 'libby-card';
    const box = el('div'); box.dataset.draw = 'b-libby';
    card.append(el('h3', '', 'Libby'), box);
    tbr.parentNode.insertBefore(card, tbr);
  }
  const css = document.createElement('style');
  css.textContent = `
  #libby-card .lb-meters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; background: var(--line); border: 1px solid var(--line); }
  #libby-card .lb-meter { background: var(--ground); padding: 14px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  #libby-card .lb-dots { display: flex; gap: 5px; flex-wrap: wrap; }
  #libby-card .lb-dots i { width: 14px; height: 14px; border-radius: 50%; border: 1px solid var(--muted); display: block; }
  #libby-card .lb-dots i.on { background: var(--ink); border-color: var(--ink); }
  #libby-card .lb-dots i.open { border-color: var(--accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 30%, transparent); }
  #libby-card .lb-alert { border-left: 3px solid var(--accent); padding: 10px 12px; font-size: 14px; line-height: 1.45; }
  #libby-card .lb-alert.ok { border-left-color: var(--muted); color: var(--muted); }
  #libby-card .lb-sec { display: flex; flex-direction: column; gap: 8px; }
  #libby-card .lb-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--line); }
  #libby-card .lb-row b { font: 500 15px/1.25 var(--display); overflow-wrap: anywhere; }
  #libby-card .lb-row .mx-sub { display: block; margin-top: 3px; }
  #libby-card .lb-row .soon { color: var(--accent); }
  #libby-card .lb-btns { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
  #libby-card .lb-btns .mx-mini, #libby-card .lb-add .mx-btn { min-height: 44px; }
  #libby-card .lb-why { font-size: 13px; color: var(--ink); opacity: .85; margin-top: 4px; line-height: 1.4; }
  #libby-card .lb-add { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) auto; gap: 8px; align-items: end; }
  #libby-card .lb-add .mx-select { min-height: 44px; font-size: 16px; width: 100%; box-sizing: border-box; }
  #libby-card .lb-due { min-height: 44px; font-size: 16px; }
  @media (max-width: 560px) { #libby-card .lb-row { grid-template-columns: minmax(0, 1fr); } #libby-card .lb-btns { justify-content: flex-start; } #libby-card .lb-add { grid-template-columns: minmax(0, 1fr); } }`;
  document.head.append(css);

  let db = null, S = null, ver = 0;
  const empty = () => ({ limits: { loans: 10, holds: 5 }, loans: [], holds: [], picks: [], owned: [], passed: [], history: [] });
  (async () => {
    db = await M.cap('db'); if (!db) { S = empty(); dash.refresh(); return; }
    try { db.doc('libby/state').onSnapshot((snap) => { S = snap.exists ? { ...empty(), ...snap.data() } : empty(); ver++; dash.draw('b-libby'); }, () => { S = empty(); dash.draw('b-libby'); }); }
    catch (e) { S = empty(); dash.refresh(); }
  })();
  async function save(next, msg) {
    S = { ...next, at: TODAY }; dash.draw('b-libby');
    if (!db) { M.toast('Saving isn\'t available in this view.'); return; }
    try { await db.doc('libby/state').set(S); if (msg) M.toast(msg); } catch (e) { M.toast('That couldn\'t be saved.'); }
  }
  const days = (d) => Math.round((Date.parse(d) - Date.parse(TODAY)) / 864e5);
  const addDays = (n) => { const d = new Date(Date.parse(TODAY) + n * 864e5); return d.toISOString().slice(0, 10); };
  const ownedSet = () => {
    const s = new Set((S.owned || []).map(([t]) => sq(t)));
    const b = window.BK && BK(); if (b) b.books.forEach((x) => { if (x.logged && x.format === 'Audiobook') s.add(sq(x.title)); });
    return s;
  };
  // what to queue next: my picks first, then my to-read shelf minus anything I own, have out, or passed on
  function queue() {
    const b = window.BK && BK(); const owned = ownedSet();
    const busy = new Set([...S.loans, ...S.holds].map((x) => sq(x.title)));
    const passed = new Set((S.passed || []).map(sq));
    const read = new Set(b ? b.books.filter((x) => x.shelf === 'read').map((x) => sq(x.title)) : []);
    const ok = (t) => !owned.has(sq(t)) && !busy.has(sq(t)) && !passed.has(sq(t)) && !read.has(sq(t));
    const picks = (S.picks || []).filter((p) => ok(p.title)).map((p) => ({ ...p, pick: true }));
    const seen = new Set(picks.map((p) => sq(p.title)));
    let rest = [];
    if (b) {
      const loved = new Set(b.books.filter((x) => x.shelf === 'read' && x.rating >= 4).map((x) => x.author));
      rest = b.books.filter((x) => x.shelf === 'to-read' && ok(x.title) && !seen.has(sq(x.title)))
        .map((x) => ({ title: x.title, author: x.author, why: loved.has(x.author) ? 'An author I rate 4 or higher.' : x.source === 'audible-wishlist' ? 'On my Audible wishlist. Borrowing saves a credit.' : 'On my to-read shelf.', score: (loved.has(x.author) ? 2 : 0) + (x.source === 'audible-wishlist' ? 1 : 0) }))
        .sort((p, q) => q.score - p.score);
    }
    return [...picks, ...rest];
  }

  let showAll = false;
  dash.draw('b-libby', (box) => {
    box.replaceChildren();
    if (!S) { box.textContent = '–'; return; }
    const L = S.limits || { loans: 10, holds: 5 };
    const meter = (name, n, max) => {
      const m = el('div', 'lb-meter'); m.append(el('span', 'mx-label', name), el('span', 'mx-big', `${n}/${max}`));
      const dots = el('div', 'lb-dots'); for (let i = 0; i < max; i++) dots.append(el('i', i < n ? 'on' : 'open')); m.append(dots); return m;
    };
    const mt = el('div', 'lb-meters'); mt.append(meter('Holds', S.holds.length, L.holds), meter('Loans', S.loans.length, L.loans)); box.append(mt);

    const openH = L.holds - S.holds.length, openL = L.loans - S.loans.length;
    const q = queue();
    const al = el('p', 'lb-alert' + (openH > 0 ? '' : ' ok'));
    al.textContent = openH > 0
      ? `${openH} hold slot${openH === 1 ? '' : 's'} open. Put ${q.slice(0, openH).map((x) => x.title).join(', ') || 'something'} on hold so the line keeps moving.`
      : `Holds are full. Next up when one comes in: ${q[0] ? q[0].title : 'nothing queued'}.`;
    box.append(al);
    const dueSoon = S.loans.filter((x) => x.due && days(x.due) <= 3);
    if (dueSoon.length) box.append(el('p', 'lb-alert', `Due within 3 days: ${dueSoon.map((x) => x.title).join(', ')}.`));
    const owned = ownedSet(); const dup = S.loans.filter((x) => owned.has(sq(x.title)));
    if (dup.length) box.append(el('p', 'lb-alert ok', `I own ${dup.map((x) => x.title).join(' and ')} on Audible. Returning ${dup.length === 1 ? 'it' : 'them'} frees ${dup.length} loan slot${dup.length === 1 ? '' : 's'}.`));

    const btn = (label, fn, cls = 'mx-mini') => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', fn); return b; };
    const without = (arr, x) => arr.filter((y) => y !== x);

    // holds
    const hs = el('div', 'lb-sec'); hs.append(el('span', 'mx-label', `On hold · ${S.holds.length}`));
    S.holds.forEach((h) => {
      const r = el('div', 'lb-row'); const t = el('div'); t.append(el('b', '', h.title));
      const sub = el('span', 'mx-sub' + (/soon/i.test(h.note || '') ? ' soon' : ''), [h.author, h.note, h.placed ? `placed ${M.day(h.placed)}` : ''].filter(Boolean).join(' · ')); t.append(sub);
      const bs = el('div', 'lb-btns');
      bs.append(btn('Borrowed', () => save({ ...S, holds: without(S.holds, h), loans: [...S.loans, { title: h.title, author: h.author, format: h.format || 'Audiobook', due: addDays(21), note: '' }] }, `${h.title} moved to loans. Due date set 3 weeks out; change it if Libby says otherwise.`)),
        btn('Note', () => { const v = prompt('Where am I in line?', h.note || ''); if (v != null) save({ ...S, holds: S.holds.map((x) => (x === h ? { ...x, note: v } : x)) }); }),
        btn('Cancel', () => save({ ...S, holds: without(S.holds, h), passed: [...(S.passed || []), h.title] }, `Cancelled ${h.title}.`)));
      r.append(t, bs); hs.append(r);
    });
    box.append(hs);

    // loans
    const ls = el('div', 'lb-sec'); ls.append(el('span', 'mx-label', `Borrowed · ${S.loans.length}`));
    [...S.loans].sort((a, z) => (a.due || '9').localeCompare(z.due || '9')).forEach((l) => {
      const r = el('div', 'lb-row'); const t = el('div'); t.append(el('b', '', l.title));
      const d = l.due ? days(l.due) : null;
      t.append(el('span', 'mx-sub' + (d != null && d <= 3 ? ' soon' : ''), [l.author, l.format, d != null ? (d < 0 ? 'overdue' : d === 0 ? 'due today' : `due in ${d} day${d === 1 ? '' : 's'}`) : '', owned.has(sq(l.title)) ? 'I own this on Audible' : '', l.note].filter(Boolean).join(' · ')));
      const due = el('input', 'mx-select lb-due'); due.type = 'date'; due.value = l.due || ''; due.setAttribute('aria-label', `Due date for ${l.title}`);
      due.addEventListener('change', () => save({ ...S, loans: S.loans.map((x) => (x === l ? { ...x, due: due.value } : x)) }));
      const bs = el('div', 'lb-btns');
      bs.append(due,
        btn('Finished', () => { if (window.BKLOG) BKLOG.log({ title: l.title, author: l.author, format: l.format === 'Audiobook' ? 'Audiobook' : 'Library copy' }); else save({ ...S, loans: without(S.loans, l), history: [...(S.history || []), { title: l.title, author: l.author, out: TODAY, how: 'finished' }] }, `Finished ${l.title}.`); }, 'mx-mini mx-mini-accent'),
        btn('Returned', () => save({ ...S, loans: without(S.loans, l), history: [...(S.history || []), { title: l.title, author: l.author, out: TODAY, how: 'returned' }] }, `Returned ${l.title}.`)));
      r.append(t, bs); ls.append(r);
    });
    box.append(ls);

    // queue
    const qs = el('div', 'lb-sec'); qs.append(el('span', 'mx-label', `Up next for Libby · not owned on Audible · ${q.length}`));
    (showAll ? q.slice(0, 40) : q.slice(0, 8)).forEach((x) => {
      const r = el('div', 'lb-row'); const t = el('div'); t.append(el('b', '', x.title), el('span', 'mx-sub', x.author + ''), el('p', 'lb-why', x.why));
      const bs = el('div', 'lb-btns');
      bs.append(btn('Placed hold', () => { if (S.holds.length >= L.holds) { M.toast('Holds are full. Cancel or borrow one first.'); return; } save({ ...S, holds: [...S.holds, { title: x.title, author: x.author, format: 'Audiobook', placed: TODAY, note: '' }] }, `${x.title} is on hold.`); }, 'mx-mini mx-mini-accent'),
        btn('Borrowed now', () => { if (S.loans.length >= L.loans) { M.toast('Loans are full. Return one first.'); return; } save({ ...S, loans: [...S.loans, { title: x.title, author: x.author, format: 'Audiobook', due: addDays(21), note: '' }] }, `${x.title} borrowed.`); }),
        btn('Skip', () => save({ ...S, passed: [...(S.passed || []), x.title] })));
      r.append(t, bs); qs.append(r);
    });
    if (q.length > 8) qs.append(btn(showAll ? 'Show fewer' : `Show more (${Math.min(40, q.length) - 8})`, () => { showAll = !showAll; dash.draw('b-libby'); }));
    box.append(qs);

    // add by hand
    const add = el('div', 'lb-add');
    const mk = (ph, id) => { const i = el('input', 'mx-select'); i.type = 'text'; i.placeholder = ph; i.id = id; i.setAttribute('aria-label', ph); return i; };
    const ti = mk('Title', 'lb-title'), au = mk('Author', 'lb-author');
    const go = (kind) => () => { if (!ti.value.trim()) { M.toast('Give it a title.'); return; } const row = { title: ti.value.trim(), author: au.value.trim(), format: 'Audiobook' };
      if (kind === 'hold') { if (S.holds.length >= L.holds) { M.toast('Holds are full.'); return; } save({ ...S, holds: [...S.holds, { ...row, placed: TODAY, note: '' }] }, 'Hold added.'); }
      else { if (S.loans.length >= L.loans) { M.toast('Loans are full.'); return; } save({ ...S, loans: [...S.loans, { ...row, due: addDays(21), note: '' }] }, 'Loan added.'); } };
    const bw = el('div', 'lb-btns'); bw.append(btn('Add hold', go('hold'), 'mx-btn'), btn('Add loan', go('loan'), 'mx-btn'));
    add.append(ti, au, bw); box.append(add);
    box.append(el('p', 'mx-note', 'Libby lets me have 10 loans and 5 holds at once. This keeps the holds full with books I don\'t already own on Audible, in my order. Libby doesn\'t share my shelf with this page, so I mark changes here when they happen in the app. Finishing a loan anywhere on this page, in Log a book, Reading now or here, returns it.'));
  });
  window.LIBBY = {
    loans: () => (S ? S.loans : []),
    loanFor: (t) => (S ? S.loans.find((l) => sq(l.title) === sq(t)) || null : null),
    // a finished or put-down loan is a returned one; the toast waits so the log's own message reads first
    closeLoan(e, how) {
      const l = LIBBY.loanFor(e.title); if (!l) return false;
      save({ ...S, loans: S.loans.filter((y) => y !== l), history: [...(S.history || []), { title: l.title, author: l.author, out: TODAY, how: how || 'returned' }] });
      setTimeout(() => M.toast(`${l.title} returned on Libby.`), 1800);
      return true;
    },
  };
  // re-rank when the book log changes
  let lastRev = -1;
  dash.onData(() => { const b = window.BK && BK(); const n = b ? b.books.length : 0; if (n !== lastRev) { lastRev = n; dash.draw('b-libby'); } });
})();
