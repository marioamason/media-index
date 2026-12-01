
/* By vibe: every unwatched title grouped by mood, with a suggested-order / A-to-Z toggle */
(() => {
  const $ = (s) => document.querySelector(s);
  const box = $('.wl-vibes'), count = $('.wl-v-count'), vibeSel = $('.wl-v-vibe'), kindSel = $('.wl-v-kind'), openAll = $('.wl-v-open');
  const orderBtns = [...document.querySelectorAll('.wl-v-order')];
  let order = 'suggested', model = null, openState = {};
  const UNSORTED = 'Not sorted yet';

  orderBtns.forEach((b) => b.addEventListener('click', () => { order = b.dataset.order; orderBtns.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); draw(); }));
  vibeSel.addEventListener('change', () => draw());
  kindSel.addEventListener('change', () => draw());
  openAll.addEventListener('change', () => { openState = {}; draw(); });

  const groups = () => {
    const V = dash.data('vibes');
    if (!model || model.status !== 'ok' || V.status !== 'ok') return null;
    const byId = new Map();
    V.data.forEach((r) => { const k = String(r.id); if (!byId.has(k)) byId.set(k, []); byId.get(k).push(r); });
    const notes = new Map(), names = [];
    V.data.forEach((r) => { if (!notes.has(r.vibe)) { notes.set(r.vibe, r.vibe_note || ''); names.push(r.vibe); } });
    const buckets = new Map(names.map((n) => [n, []]));
    buckets.set(UNSORTED, []);
    model.picks.forEach((p) => {
      if (kindSel.value && p.kind !== kindSel.value) return;
      const vs = (byId.get(String(p.id)) || []).filter((v) => buckets.has(v.vibe));
      if (!vs.length) { buckets.get(UNSORTED).push({ ...p, order: 1e9 }); return; }
      vs.forEach((v) => buckets.get(v.vibe).push({ ...p, order: Number(v.order) }));
    });
    return [...buckets.entries()].filter(([, rows]) => rows.length).map(([name, rows]) => ({ name, note: notes.get(name) || (name === UNSORTED ? 'Added after the groups were made. Not sorted yet.' : ''), rows }));
  };

  const draw = () => {
    const gs = groups();
    const V = dash.data('vibes');
    if (!gs) { box.replaceChildren(); count.textContent = (model && model.status === 'error') || V.status === 'error' ? 'Failed to load' : ''; return; }
    const keep = vibeSel.value;
    vibeSel.replaceChildren(new Option('All vibes', ''), ...gs.map((g) => new Option(`${g.name} (${g.rows.length})`, g.name)));
    vibeSel.value = gs.some((g) => g.name === keep) ? keep : '';
    const shown = vibeSel.value ? gs.filter((g) => g.name === vibeSel.value) : gs;
    const total = new Set(shown.flatMap((g) => g.rows.map((r) => r.id))).size;
    count.textContent = `${total} titles in ${shown.length} ${shown.length === 1 ? 'vibe' : 'vibes'}`;
    const can = wl.canSave();
    box.replaceChildren(...shown.map((g) => {
      const d = document.createElement('details'); d.className = 'wl-vibe';
      d.open = openState[g.name] ?? (openAll.checked || !!vibeSel.value);
      d.addEventListener('toggle', () => { openState[g.name] = d.open; });
      const s = document.createElement('summary');
      const h = document.createElement('h3'); h.textContent = g.name;
      const n = document.createElement('span'); n.className = 'wl-vibe-n'; n.textContent = `${g.rows.length} · ${order === 'suggested' ? 'suggested order' : 'A to Z'}`;
      const note = document.createElement('span'); note.className = 'wl-vibe-note'; note.textContent = g.note;
      s.append(h, n, note);
      d.appendChild(s);
      const rows = [...g.rows].sort(order === 'suggested' ? (a, b) => a.order - b.order || a.title.localeCompare(b.title) : (a, b) => a.title.localeCompare(b.title));
      const ol = document.createElement('ol');
      ol.append(...rows.map((r, i) => {
        const li = document.createElement('li'); li.dataset.key = r.id;
        if (r.list === 'Watching') li.classList.add('wl-now');
        const idx = document.createElement('span'); idx.className = 'wl-vibe-i'; idx.textContent = order === 'suggested' ? String(i + 1) : '';
        const t = document.createElement('div'); t.className = 'wl-vibe-t';
        t.append(document.createTextNode(r.title));
        const sub = document.createElement('span');
        sub.textContent = [r.kind, r.platform !== 'Unknown' ? r.platform : '', r.time, r.rating != null ? `audience ${wl.fmt1(r.rating)}` : '', r.list === 'Watching' ? 'watching now' : ''].filter(Boolean).join(' · ');
        t.appendChild(sub);
        li.append(idx, t);
        if (can) {
          if (r.list !== 'Watching') li.appendChild(wl.btn('Start', 'wl-go', () => window.wlMove(r, 'Watching'), `Start watching ${r.title}`));
          li.appendChild(wl.btn('Watched', '', () => window.wlOpenFinish(r), `Mark ${r.title} as watched`));
        }
        if (r.hook) { const hk = document.createElement('div'); hk.className = 'wl-vibe-s'; hk.textContent = r.hook; li.appendChild(hk); }
        return li;
      }));
      d.appendChild(ol);
      return d;
    }));
  };

  wl.onModel((m) => { model = m; draw(); });
  dash.onData(() => draw());
})();
