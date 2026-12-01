/* Home: what I'm reading now, with progress saved to the page; plus watching now and today's album. */
(() => {
  const { el, fmt } = M;
  const TODAY = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  let db = null, ready = false, items = new Map();
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'book';

  (async () => {
    db = await M.cap('db');
    if (!db) { ready = true; dash.refresh(); return; }
    try { db.collection('reading').onSnapshot((snap) => { items = new Map(snap.docs.filter((d) => d.exists).map((d) => [d.id, d.data()])); ready = true; dash.refresh(); }, () => { ready = true; dash.refresh(); }); }
    catch (e) { ready = true; dash.refresh(); }
  })();
  async function save(id, data) { if (!db) { M.toast('Saving isn\'t available in this view.'); return false; } try { await db.collection('reading').doc(id).set(data); return true; } catch (e) { M.toast('That couldn\'t be saved.'); return false; } }

  // Goodreads' currently-reading shelf seeds the list until I've saved anything
  function current() {
    const saved = [...items.values()].filter((r) => r.status === 'reading').sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    const b = window.BK && BK(); if (!b) return saved;
    const known = new Set([...items.values()].map((r) => BKLOG.squash(r.title)));
    return [...saved, ...b.books.filter((x) => x.shelf === 'currently-reading' && !known.has(BKLOG.squash(x.title))).map((x) => ({ id: 'gr-' + x.id, title: x.title, author: x.author, pages: x.pages, page: 0, started: x.date_added, status: 'reading', seed: true, history: [] }))];
  }
  // a finished or dropped book on this list also lands in Books
  const logIt = (r, shelf, rating) => { if (!window.BKLOG) return; BKLOG.save({ book_id: /^gr-\d+$/.test(r.id) ? Number(r.id.slice(3)) : null, title: r.title, author: r.author || '', pages: r.pages || null, shelf, date_read: shelf === 'read' ? TODAY : '', ...(rating ? { rating } : {}) }); };
  // and logging one in Books closes it here
  window.RD = {
    current: () => current(),
    sync(e) {
      const status = e.shelf === 'read' ? 'finished' : e.shelf === 'did-not-finish' ? 'dropped' : e.shelf === 'currently-reading' ? 'reading' : null;
      const r = [...items.values()].find((x) => BKLOG.squash(x.title) === BKLOG.squash(e.title));
      // logged as Reading in Books and not on this list yet: put it on the go here
      if (!r) { if (status === 'reading') { const id = slug(e.title); save(id, { id, title: e.title, author: e.author || '', pages: e.pages || null, page: 0, started: e.started || TODAY, status: 'reading', at: TODAY, history: [] }); } return; }
      if (!status || r.status === status) return;
      const doc = { ...r, status, at: TODAY }; if (status === 'finished') { doc.finished = e.date_read || TODAY; if (e.rating) doc.rating = e.rating; if (r.pages) doc.page = r.pages; }
      save(r.id, doc);
    },
  };
  const pct = (r) => (r.pages ? Math.min(100, Math.round(100 * (r.page || 0) / r.pages)) : 0);
  const paceOf = (r) => { const h = (r.history || []).filter((x) => x[1] > 0); if (h.length < 2) return null; const days = Math.max(1, (Date.parse(h[h.length - 1][0]) - Date.parse(h[0][0])) / 864e5); return (h[h.length - 1][1] - h[0][1]) / days; };

  dash.draw('n-reading', (box) => {
    box.replaceChildren();
    const list = current();
    if (!ready && !list.length) { box.textContent = '–'; return; }
    if (!list.length) box.append(el('p', 'mx-note', 'Nothing on the go. Add a book below.'));
    list.forEach((r) => {
      const card = el('div', 'rd-card');
      const top = el('div', 'rd-top');
      const t = el('div', 'rd-title'); t.append(el('b', '', r.title), el('span', '', r.author || ''));
      const p = pct(r); const big = el('div', 'rd-pct'); big.append(el('b', '', p + '%'), el('span', 'mx-label', r.pages ? `p. ${r.page || 0} of ${r.pages}` : 'no page count'));
      top.append(t, big); card.append(top);
      const bar = el('div', 'rd-bar'); const fill = el('i'); fill.style.width = p + '%'; bar.append(fill); card.append(bar);
      const pace = paceOf(r); const left = r.pages && pace ? Math.ceil((r.pages - (r.page || 0)) / pace) : null;
      card.append(el('p', 'mx-sub', [r.started ? `Started ${M.day(r.started)}` : '', pace ? `${Math.round(pace)} pages a day` : '', left ? `about ${left} day${left === 1 ? '' : 's'} left` : '', r.seed ? 'From my Goodreads shelf; saving a page makes it mine here.' : ''].filter(Boolean).join(' · ')));
      const row = el('div', 'rd-row');
      const inp = el('input', 'mx-select rd-page'); inp.type = 'number'; inp.min = 0; inp.max = r.pages || 9999; inp.value = r.page || 0; inp.setAttribute('aria-label', 'Current page'); inp.id = 'page-' + r.id;
      const upd = el('button', 'mx-btn', 'Save page'); upd.type = 'button';
      upd.addEventListener('click', async () => { const page = Math.max(0, Number(inp.value) || 0); const hist = [...(r.history || []).filter((x) => x[0] !== TODAY), [TODAY, page]]; const doc = { id: r.id, title: r.title, author: r.author || '', pages: r.pages || null, page, started: r.started || TODAY, status: page >= (r.pages || Infinity) ? 'finished' : 'reading', at: TODAY, history: hist }; if (doc.status === 'finished') doc.finished = TODAY; if (await save(r.id, doc)) { if (doc.status === 'finished') logIt(doc, 'read'); M.toast(doc.status === 'finished' ? `Finished ${r.title}.` : `Page ${page} saved.`); } });
      const fin = el('button', 'mx-btn', 'Finished'); fin.type = 'button';
      const rating = el('input', 'mx-select rd-rating'); rating.type = 'number'; rating.min = 0; rating.max = 5; rating.step = 0.25; rating.placeholder = '★'; rating.setAttribute('aria-label', 'Rating out of 5'); rating.id = 'rating-' + r.id;
      fin.addEventListener('click', async () => { const doc = { id: r.id, title: r.title, author: r.author || '', pages: r.pages || null, page: r.pages || r.page || 0, started: r.started || TODAY, status: 'finished', finished: TODAY, rating: Number(rating.value) || null, at: TODAY, history: [...(r.history || []), [TODAY, r.pages || r.page || 0]] }; if (await save(r.id, doc)) { logIt(doc, 'read', doc.rating); M.toast(`Finished ${r.title}. It's in Books now; mark it read on Goodreads too.`); } });
      const drop = el('button', 'mx-mini', 'Put down'); drop.type = 'button';
      drop.addEventListener('click', async () => { const { seed, ...keep } = r; if (await save(r.id, { ...keep, status: 'dropped', at: TODAY })) { logIt(keep, 'did-not-finish'); M.toast(`Put down ${r.title}.`); } });
      // the full log (tags, a line, thoughts) lives in Books; this jumps there with the book already picked
      const full = el('button', 'mx-mini', 'Log with tags'); full.type = 'button';
      full.addEventListener('click', () => { dash.setParams({ tab: 'books' }); window.scrollTo({ top: 0 }); if (window.BKLOG) BKLOG.log({ title: r.title, author: r.author || '', pages: r.pages || null, id: /^gr-\d+$/.test(r.id) ? Number(r.id.slice(3)) : undefined }); });
      row.append(inp, upd, rating, fin, drop, full); card.append(row); box.append(card);
    });
  });

  dash.draw('n-add', (box) => {
    if (box.dataset.ready) return; box.dataset.ready = '1';
    const f = el('div', 'rd-add');
    const mk = (ph, type = 'text', w) => { const i = el('input', 'mx-select'); i.type = type; i.placeholder = ph; i.setAttribute('aria-label', ph); i.id = 'add-' + slug(ph); if (w) i.style.width = w; return i; };
    const title = mk('Title'), author = mk('Author'), pages = mk('Pages', 'number', '6rem'), page = mk('Page I\'m on', 'number', '7rem');
    const go = el('button', 'mx-btn', 'Add to reading now'); go.type = 'button';
    go.addEventListener('click', async () => { if (!title.value.trim()) { M.toast('Give it a title.'); return; } const id = slug(title.value); const pg = Number(page.value) || 0; if (await save(id, { id, title: title.value.trim(), author: author.value.trim(), pages: Number(pages.value) || null, page: pg, started: TODAY, status: 'reading', at: TODAY, history: pg ? [[TODAY, pg]] : [] })) { title.value = author.value = pages.value = page.value = ''; M.toast('Added.'); } });
    f.append(title, author, pages, page, go); box.append(f);
    box.append(el('p', 'mx-note', 'Anything on my reading shelf shows up here. Finishing a book here logs it in Books and returns it if it was a Libby loan; Goodreads still needs its own update.'));
  });

  dash.draw('n-done', (box) => {
    box.replaceChildren();
    const done = [...items.values()].filter((r) => r.status !== 'reading').sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    if (!done.length) { box.append(el('p', 'mx-note', 'Books I finish or put down here will show up in this list.')); return; }
    const ol = el('ol', 'mx-list');
    done.slice(0, 10).forEach((r, i) => { const li = el('li'); const t = el('div', 't', r.title); t.append(el('span', '', r.author || '')); li.append(el('span', 'n', M.day(r.finished || r.at).replace(/,.*$/, '')), t, el('span', 'v', r.status === 'finished' ? (r.rating ? `★ ${r.rating}` : 'finished') : 'put down')); ol.append(li); });
    box.append(ol);
  });

  dash.draw('n-pages', (box) => {
    box.replaceChildren();
    const days = []; for (let i = 13; i >= 0; i--) { const d = new Date(Date.parse(TODAY) - i * 864e5); days.push(d.toISOString().slice(0, 10)); }
    const per = new Map(days.map((d) => [d, 0]));
    [...items.values()].forEach((r) => { const h = (r.history || []).slice().sort((a, b) => a[0].localeCompare(b[0])); for (let i = 1; i < h.length; i++) if (per.has(h[i][0])) per.set(h[i][0], per.get(h[i][0]) + Math.max(0, h[i][1] - h[i - 1][1])); });
    const max = d3.max([...per.values()]) || 1;
    const g = el('div', 'mx-week rd-days');
    days.forEach((d) => { const c = el('div', 'mx-week-col'); const b = el('i'); const v = per.get(d); b.style.height = Math.max(2, 100 * v / max) + '%'; if (d === TODAY) b.classList.add('hi'); c.append(el('span', 'mx-week-v', v ? String(v) : ''), b, el('span', 'mx-label', d.slice(8))); g.append(c); });
    box.append(g, el('p', 'mx-note', `${fmt(d3.sum([...per.values()]))} pages in the last two weeks, from the pages I've saved.`));
  });

  dash.draw('n-watching', (box) => {
    box.replaceChildren();
    const m = window.WLMODEL; if (!m || m.status !== 'ok') { box.textContent = '–'; return; }
    const now = m.list.filter((w) => w.list === 'Watching');
    if (!now.length) { box.append(el('p', 'mx-note', 'Nothing in progress.')); return; }
    const ol = el('ol', 'mx-list');
    now.slice(0, 6).forEach((w, i) => { const li = el('li'); const t = el('div', 't', w.title); t.append(el('span', '', `${w.kind} · ${w.platform}${w.time ? ' · ' + w.time : ''}`)); li.append(el('span', 'n', String(i + 1)), t, el('span', 'v', '')); ol.append(li); });
    const go = el('button', 'mx-mini', 'Open the watch log'); go.type = 'button'; go.addEventListener('click', () => { dash.setParams({ tab: 'watch' }); window.scrollTo({ top: 0 }); });
    box.append(ol, go);
  });

  dash.draw('n-album', (box) => {
    box.replaceChildren();
    const ps = window.AOTD ? AOTD.picks().filter((x) => x.album) : []; if (!ps.length) { box.textContent = '–'; return; }
    const ol = el('ol', 'mx-list');
    ps.forEach(({ lane, album: a }, i) => { const li = el('li'); const t = el('div', 't', a.album); t.append(el('span', '', `${a.artist}${a.year ? ' · ' + a.year : ''} · ${a.tracks} songs · ${a.mins} min`)); li.append(el('span', 'n', String(i + 1)), t, el('span', 'v', lane[1])); ol.append(li); });
    const go = el('button', 'mx-mini', 'Open'); go.type = 'button'; go.addEventListener('click', () => { dash.setParams({ tab: 'daily' }); window.scrollTo({ top: 0 }); });
    box.append(ol, go);
  });
})();
