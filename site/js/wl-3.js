
/* Picker */
(() => {
  const $ = (s) => document.querySelector(s);
  const f = { time: $('.wl-p-time'), kind: $('.wl-p-kind'), plat: $('.wl-p-plat'), genre: $('.wl-p-genre'), list: $('.wl-p-list'), sort: $('.wl-p-sort'), q: $('.wl-p-q'), rel: $('.wl-p-rel') };
  const tbody = $('.wl-picks tbody'), count = $('.wl-count'), card = $('#pick-card');
  let pickedId = null, model = null;

  const filtered = (rows) => {
    const t = f.time.value, q = f.q.value.trim().toLowerCase();
    const out = rows.filter((r) =>
      (!f.list.value || r.list === f.list.value) &&
      (!f.kind.value || r.kind === f.kind.value) &&
      (!f.plat.value || r.platform === f.plat.value) &&
      (!f.genre.value || (r.genres || '').split(', ').includes(f.genre.value)) &&
      (!f.rel.checked || r.released !== false) &&
      (t === 'any' || (t === 'long' ? r.minutes >= 900 : r.minutes && r.minutes <= Number(t))) &&
      (!q || `${r.title} ${r.matched || ''} ${r.genres || ''}`.toLowerCase().includes(q)));
    const by = {
      fit: (a, b) => (b.fit ?? 0) - (a.fit ?? 0) || (b.rating ?? 0) - (a.rating ?? 0),
      rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || (b.fit ?? 0) - (a.fit ?? 0),
      short: (a, b) => (a.minutes ?? 1e9) - (b.minutes ?? 1e9) || (b.fit ?? 0) - (a.fit ?? 0),
    }[f.sort.value];
    return out.sort(by);
  };
  const fillSelect = (sel, label, values) => {
    const keep = sel.value;
    sel.replaceChildren(new Option(label, ''), ...values.map((v) => new Option(v, v)));
    sel.value = values.includes(keep) ? keep : '';
  };
  const showPick = (rows) => {
    const r = rows.find((x) => x.id === pickedId);
    if (!r) { card.hidden = true; return; }
    card.hidden = false;
    $('.wl-k-title').textContent = r.title;
    $('.wl-k-kind').textContent = r.kind;
    $('.wl-k-plat').textContent = r.platform;
    $('.wl-k-time').textContent = r.time;
    $('.wl-k-rating').textContent = r.rating == null ? 'n/a' : wl.fmt1(r.rating);
    $('.wl-k-fit').textContent = wl.fmt1(r.fit);
    $('.wl-k-hook').textContent = r.hook || '';
    const start = $('.wl-k-start');
    start.hidden = !wl.canSave() || r.list === 'Watching';
  };

  const draw = () => {
    const m = model;
    if (!m || m.status !== 'ok') { tbody.replaceChildren(); count.textContent = m && m.status === 'error' ? 'Failed to load' : ''; return; }
    const all = m.picks, can = wl.canSave();
    $('.wl-act-h').parentElement.hidden = !can;
    fillSelect(f.plat, 'All', [...new Set(all.map((r) => r.platform))].filter((p) => p && p !== 'Unknown').sort().concat('Unknown'));
    fillSelect(f.genre, 'All', m.genres.map((x) => x.genre).sort());
    const rows = filtered(all);
    const shown = rows.slice(0, 60);
    count.textContent = rows.length ? `Showing ${shown.length} of ${rows.length} matches` : 'Nothing matches. Try a longer time or another genre.';
    tbody.replaceChildren(...shown.map((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = r.id;
      tr.append(wl.td(r.title, 'wl-t'), wl.td(r.kind), wl.td(r.platform), wl.td(r.time), wl.td(r.rating == null ? '' : wl.fmt1(r.rating), 'wl-num'), wl.td(r.rating_source), wl.td(wl.fmt1(r.fit), 'wl-num wl-fit'), wl.td(r.genres), wl.td(r.hook, 'wl-hook'));
      if (can) {
        const c = wl.td('', 'wl-act');
        if (r.list !== 'Watching') c.appendChild(wl.btn('Start', 'wl-go', () => window.wlMove(r, 'Watching'), `Start watching ${r.title}`));
        c.appendChild(wl.btn('Watched', '', () => window.wlOpenFinish(r), `Mark ${r.title} as watched`));
        tr.appendChild(c);
      }
      return tr;
    }));
    showPick(all);
  };

  Object.values(f).forEach((el) => el.addEventListener(el.type === 'search' ? 'input' : 'change', draw));
  $('.wl-roll').addEventListener('click', () => {
    if (!model || model.status !== 'ok') return;
    const top = filtered(model.picks).slice(0, 8);
    if (!top.length) { pickedId = null; draw(); return; }
    const others = top.filter((r) => r.id !== pickedId);
    const pool = others.length ? others : top;
    pickedId = pool[Math.floor(Math.random() * pool.length)].id;
    draw();
  });
  $('.wl-k-start').addEventListener('click', () => {
    const r = model && model.picks.find((x) => x.id === pickedId);
    if (r) window.wlMove(r, 'Watching');
  });
  $('.wl-reset').addEventListener('click', () => {
    f.time.value = 'any'; f.kind.value = ''; f.plat.value = ''; f.genre.value = ''; f.list.value = 'Watchlist'; f.sort.value = 'fit'; f.q.value = ''; f.rel.checked = true; pickedId = null;
    draw();
  });
  wl.onModel((m) => { model = m; draw(); });
})();
