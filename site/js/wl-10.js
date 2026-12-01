
/* Director's cut */
(() => {
  const box = document.querySelector('.wl-dir'), count = document.querySelector('.wl-d-count'), filter = document.querySelector('.wl-d-filter'), openAll = document.querySelector('.wl-d-open');
  let model = null, openState = {};
  const norm = (s) => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/^the /, '').replace(/[^a-z0-9]+/g, '');
  filter.addEventListener('change', () => draw());
  openAll.addEventListener('change', () => { openState = {}; draw(); });

  function status(film) {
    const key = norm(film);
    const hit = (t) => { const k = norm(t); return k === key || (k.length > 6 && key.length > 6 && (k.startsWith(key) || key.startsWith(k))); };
    const w = model.watched.find((r) => hit(r.title));
    if (w) return w.status === 'Finished' ? { kind: 'done', text: w.rating != null ? `Watched · I ${wl.fmt1(w.rating)}` : 'Watched' } : { kind: 'dropped', text: "Didn't finish" };
    const q = model.picks.find((r) => hit(r.title));
    if (q) return { kind: 'queued', text: q.list === 'Watching' ? 'Watching now' : 'On my list' };
    return { kind: 'none', text: 'Not on my list' };
  }

  function draw() {
    const D = dash.data('directors');
    if (!model || model.status !== 'ok' || D.status !== 'ok') { box.replaceChildren(); count.textContent = D.status === 'error' ? 'Failed to load' : ''; return; }
    const byD = new Map();
    D.data.forEach((r) => { if (!byD.has(r.director)) byD.set(r.director, { director: r.director, order: Number(r.director_order), note: r.director_note, films: [] }); byD.get(r.director).films.push({ ...r, order: Number(r.order), st: status(r.film) }); });
    let dirs = [...byD.values()].sort((a, b) => a.order - b.order);
    dirs.forEach((d) => { d.films.sort((a, b) => a.order - b.order); d.done = d.films.filter((f) => f.st.kind === 'done').length; d.queued = d.films.filter((f) => f.st.kind === 'queued').length; });
    if (filter.value === 'started') dirs = dirs.filter((d) => d.done > 0);
    if (filter.value === 'fresh') dirs = dirs.filter((d) => d.done === 0);
    count.textContent = `${dirs.length} directors · ${dirs.reduce((s, d) => s + d.films.length, 0)} films · ${dirs.reduce((s, d) => s + d.done, 0)} already watched`;
    box.replaceChildren(...dirs.map((d) => {
      const det = document.createElement('details'); det.className = 'wl-vibe';
      det.open = openState[d.director] ?? openAll.checked;
      det.addEventListener('toggle', () => { openState[d.director] = det.open; });
      const s = document.createElement('summary');
      const h = document.createElement('h3'); h.textContent = d.director;
      const n = document.createElement('span'); n.className = 'wl-vibe-n';
      const b = document.createElement('b'); b.textContent = `${d.done} of ${d.films.length}`; n.append(b, document.createTextNode(` watched${d.queued ? ` · ${d.queued} queued` : ''}`));
      const note = document.createElement('span'); note.className = 'wl-vibe-note'; note.textContent = d.note;
      s.append(h, n, note); det.appendChild(s);
      const ol = document.createElement('ol');
      ol.append(...d.films.map((f, i) => {
        const li = document.createElement('li');
        const idx = document.createElement('span'); idx.className = 'wl-vibe-i'; idx.textContent = String(i + 1);
        const t = document.createElement('div'); t.className = 'wl-vibe-t';
        t.append(document.createTextNode(`${f.film} (${f.year})`));
        const sub = document.createElement('span'); sub.textContent = f.note || ''; t.appendChild(sub);
        const badge = document.createElement('span'); badge.className = `wl-badge wl-b-${f.st.kind}`; badge.textContent = f.st.text;
        li.append(idx, t, badge);
        return li;
      }));
      det.appendChild(ol);
      return det;
    }));
  }
  wl.onModel((m) => { model = m; draw(); });
  dash.onData(() => draw());
})();
