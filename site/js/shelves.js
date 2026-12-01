/* The Index series engine: Unintentional Shelves (books) and Unintentional Marathons (watched).
   Each series keeps its tree in db <key>/tree and my picked one-liners in db <key>/lines; a quarterly run adds to the trees.
   Shared pieces: the post queue (db queue/plan: dates, order, posted) and the one-liner desk. */
(() => {
  const HANDLE = 'Mari Index';
  const SERIES = [];
  const niceDate = (d, opt = {}) => { if (!d) return ''; if (!opt.weekday) return d; const [y, m, dd] = d.split('-').map(Number); return `${d} ${new Date(y, m - 1, dd).toLocaleDateString('en-US', { weekday: 'short' })}`; };
  const iso = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  const today = () => iso(new Date());
  const slug = (s) => String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const safe = (fn) => { try { fn(); } catch (e) { /* ignore */ } };
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } } };

  function stars(K, x, y, r, rating, color) {
    const v = Math.round((+rating || 0) * 2) / 2; if (!v) return;
    const n = Math.ceil(v); const gap = r * 2.3; let cx = x - r - (n - 1) * gap; const ctx = K.ctx;
    const path = () => { ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5; const rr = k % 2 ? r * 0.45 : r; ctx.lineTo(cx + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); };
    for (let i = 0; i < n; i++, cx += gap) {
      ctx.save(); path();
      if (v - i === 0.5) { ctx.clip(); ctx.fillStyle = color; ctx.fillRect(cx - r, y - r, r, r * 2); ctx.restore(); ctx.save(); path(); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke(); }
      else { ctx.fillStyle = color; ctx.fill(); }
      ctx.restore();
    }
  }

  const css = `
.sv-card .sv-head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; }
.sv-card .sv-chips { display:flex; flex-wrap:wrap; gap:6px; }
.sv-card .mx-chip, .sv-card .mx-mini, .sv-card .mx-btn { min-height:44px; }
.sv-card .sv-group { border-top:1px solid var(--ink); }
.sv-card .sv-group > summary { list-style:none; cursor:pointer; display:grid; grid-template-columns:1fr auto; gap:4px 12px; padding:14px 0; min-height:44px; }
.sv-card .sv-group > summary::-webkit-details-marker { display:none; }
.sv-card .sv-gname { font:900 clamp(1.3rem,3vw,1.9rem)/1 var(--display); text-transform:uppercase; letter-spacing:-.02em; }
.sv-card .sv-gmeta { font:400 11px var(--mono); color:var(--muted); letter-spacing:.06em; text-transform:uppercase; align-self:center; white-space:nowrap; }
.sv-card .sv-gmeta::after { content:' +'; color:var(--accent); }
.sv-card .sv-group[open] .sv-gmeta::after { content:' −'; }
.sv-card .sv-blurb { font:italic 400 16px/1.35 "PP Editorial New", Georgia, serif; color:var(--muted); grid-column:1 / -1; }
.sv-card .sv-sub { margin:14px 0 8px; display:flex; align-items:center; gap:10px; }
.sv-card .sv-sub::after { content:''; flex:1; border-top:1px solid var(--line); }
.sv-card .sv-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap:1px; background:var(--line); border:1px solid var(--line); margin-bottom:16px; }
.sv-card .sv-shelf { background:var(--ground); padding:16px; display:flex; flex-direction:column; gap:8px; min-width:0; }
.sv-card .sv-name { font:500 18px/1.15 var(--display); letter-spacing:-.01em; overflow-wrap:anywhere; }
.sv-card .sv-shelf .sv-blurb { font-size:14px; }
.sv-card .sv-books { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:7px; }
.sv-card .sv-books li { font:500 14px/1.25 var(--display); overflow-wrap:anywhere; }
.sv-card .sv-books .a { font:400 11px var(--mono); color:var(--muted); letter-spacing:.03em; }
.sv-card .sv-books .w { display:block; font:italic 400 13px/1.3 "PP Editorial New", Georgia, serif; color:var(--muted); }
.sv-card .sv-books .ln { display:block; font:italic 400 14px/1.3 "PP Editorial New", Georgia, serif; color:var(--ink); }
.sv-card .sv-books .x { font:400 10px var(--mono); color:var(--accent); letter-spacing:.04em; white-space:nowrap; }
.sv-card details.sv-more > summary { cursor:pointer; font:400 11px var(--mono); letter-spacing:.07em; text-transform:uppercase; color:var(--ink); min-height:44px; display:flex; align-items:center; }
.sv-card .sv-foot { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:auto; padding-top:6px; }
.sv-card .sv-postrow { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin:4px 0 14px; }
.sv-card .sv-new { font:400 10px var(--mono); letter-spacing:.08em; text-transform:uppercase; color:var(--accent); border:1px solid var(--accent); padding:3px 6px; }
@media (max-width: 600px) { .sv-card .sv-gmeta { grid-column:1 / -1; } }
#post-queue-card .sq-top, #oneliner-desk-card .od-top { display:flex; flex-wrap:wrap; gap:10px; align-items:flex-start; justify-content:space-between; }
#post-queue-card .sq-ctl { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
#post-queue-card .sq-ctl .mx-label { width:100%; margin-top:4px; }
#post-queue-card .mx-chip, #post-queue-card .mx-btn, #post-queue-card .mx-mini, #oneliner-desk-card .mx-chip, #oneliner-desk-card .mx-btn, #oneliner-desk-card .mx-mini { min-height:44px; }
#post-queue-card input[type=date] { font-size:16px; min-height:44px; }
#post-queue-card .sq-post { border-top:1px solid var(--ink); }
#post-queue-card .sq-post > summary { list-style:none; cursor:pointer; display:grid; grid-template-columns:5.6rem 1fr auto auto; gap:4px 14px; align-items:center; padding:10px 0; min-height:44px; }
#post-queue-card .sq-post > summary::-webkit-details-marker { display:none; }
#post-queue-card .sq-date { font:400 12px/1.2 var(--mono); letter-spacing:.06em; text-transform:uppercase; color:var(--accent); }
#post-queue-card .sq-date.none { color:var(--muted); }
#post-queue-card .sq-t { min-width:0; display:flex; flex-direction:column; gap:3px; }
#post-queue-card .sq-name { font:900 clamp(1.05rem,2.3vw,1.45rem)/1.05 var(--display); text-transform:uppercase; letter-spacing:-.02em; overflow-wrap:anywhere; }
#post-queue-card .sq-meta { font:400 11px var(--mono); letter-spacing:.06em; text-transform:uppercase; color:var(--muted); }
#post-queue-card .sq-meta.warn { color:var(--accent); }
#post-queue-card .sq-move { display:flex; gap:6px; }
#post-queue-card .sq-move .mx-mini { min-width:44px; justify-content:center; }
#post-queue-card .sq-body { display:flex; flex-direction:column; gap:12px; padding-bottom:18px; }
#post-queue-card .sq-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(min(100%, 130px), 1fr)); gap:8px; }
#post-queue-card .sq-grid canvas { width:100%; height:auto; display:block; border:1px solid var(--line); background:var(--raised); }
#post-queue-card .sq-cap { white-space:pre-wrap; font:400 13px/1.5 var(--body); color:var(--ink); border:1px solid var(--line); padding:12px; margin:0; overflow-wrap:anywhere; }
#post-queue-card .sq-row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
#post-queue-card .sq-posted li { grid-template-columns:6rem minmax(0,1fr) auto; align-items:center; }
@media (max-width: 640px) { #post-queue-card .sq-post > summary { grid-template-columns:1fr auto; } #post-queue-card .sq-date { grid-column:1 / -1; } }
#oneliner-desk-card .od-stats { display:flex; flex-wrap:wrap; gap:18px; }
#oneliner-desk-card .od-stat { display:flex; flex-direction:column; gap:2px; }
#oneliner-desk-card .od-stat b { font:300 30px/1 var(--display); letter-spacing:-.02em; }
#oneliner-desk-card .od-timer { font:300 44px/1 var(--display); font-variant-numeric:tabular-nums; letter-spacing:-.02em; }
#oneliner-desk-card .od-timer.done { color:var(--accent); }
#oneliner-desk-card .od-item { border-top:1px solid var(--ink); padding-top:14px; display:flex; flex-direction:column; gap:10px; }
#oneliner-desk-card .od-title { font:900 clamp(1.5rem,4vw,2.6rem)/1 var(--display); text-transform:uppercase; letter-spacing:-.02em; overflow-wrap:anywhere; }
#oneliner-desk-card .od-where { font:italic 400 15px/1.4 "PP Editorial New", Georgia, serif; color:var(--muted); }
#oneliner-desk-card .od-opts { display:flex; flex-direction:column; gap:8px; }
#oneliner-desk-card .od-opt { appearance:none; text-align:left; background:transparent; color:var(--ink); border:1px solid var(--line); padding:12px 14px; min-height:52px; font:italic 400 19px/1.3 "PP Editorial New", Georgia, serif; cursor:pointer; }
#oneliner-desk-card .od-opt:focus-visible { outline:2px solid var(--accent); }
#oneliner-desk-card .od-own { display:flex; gap:8px; flex-wrap:wrap; }
#oneliner-desk-card .od-own input { flex:1 1 14rem; font-size:16px; min-height:44px; }
#oneliner-desk-card .od-row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
@media (hover: hover) { #oneliner-desk-card .od-opt:hover { border-color:var(--ink); } }
`;

  // ======================= one series =======================
  function makeSeries(C) {
    const S = { DOC: null, LINES: {}, linesExists: false, TPL: {}, pick: ls.get(C.lsKey, 'all') };
    const groups = () => (S.DOC && S.DOC.tree) || [];
    const isShelf = (n) => Array.isArray(n.books);
    const shelvesIn = (n, path = []) => isShelf(n) ? [{ s: n, path }] : (n.children || []).flatMap((c) => shelvesIn(c, [...path, n]));
    const allShelves = () => groups().flatMap((g) => shelvesIn(g));
    const countItems = (n) => isShelf(n) ? n.books.length : (n.children || []).reduce((a, c) => a + countItems(c), 0);
    const isNew = (n) => S.DOC && (S.DOC.runs || []).length > 1 && n.added && n.added >= S.DOC.lastRun;
    const short = C.short;
    const membership = () => { const m = new Map(); allShelves().forEach(({ s }) => s.books.forEach((b) => m.set(b.id || b.t, (m.get(b.id || b.t) || 0) + 1))); return m; };
    const lineOf = (b) => (S.LINES[b.id] && S.LINES[b.id].line) || '';
    // a set (series) inside one list collapses to one row; a list that is all one set stays item by item
    const rate = (b) => { if (!b.members) return C.rate(b); const v = b.members.map((m) => +C.rate(m) || 0).filter(Boolean); return v.length ? Math.round(v.reduce((a, x) => a + x, 0) / v.length * 2) / 2 : null; };
    function rowsOf(s) {
      const items = s.books || []; const keys = new Set(items.map((b) => b.set).filter(Boolean));
      if (s.noGroup || (keys.size === 1 && items.every((b) => b.set))) return items;
      const out = []; const seen = new Map();
      items.forEach((b) => {
        if (!b.set) { out.push(b); return; }
        if (seen.has(b.set)) { seen.get(b.set).members.push(b); return; }
        const row = { id: `set:${b.set}`, set: b.set, members: [b], t: b.setName || short(b.t) };
        seen.set(b.set, row); out.push(row);
      });
      return out.map((r) => {
        if (!r.members) return r; if (r.members.length === 1) return r.members[0];
        const f = r.members[0];
        const tail = (m) => { const parts = String(m.a).split(' · '); return parts.length > 1 ? parts.slice(1).join(' · ') : parts[0]; };
        const same = r.members.every((m) => tail(m) === tail(f));
        const names = r.members.map((m) => short(m.t)); const uniq = new Set(names).size === names.length;
        return { ...r, a: `${same ? `${tail(f)} · ` : ''}${r.members.length} ${T.items}`, why: (uniq ? names : r.members.map((m) => m.t)).join(', ') };
      });
    }
    const T = C.words;
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

    // ---------- page card ----------
    const openOver = (group, slide) => { dash.setParams({ tab: 'studio', st: C.over, detail: null, [`st_${C.over}_group`]: group || 'all', [`st_${C.over}_slide`]: String(slide || 0) }); dash.setLink('studio'); window.scrollTo({ top: 0 }); };
    const openPost = (gid) => { dash.setParams({ tab: 'studio', st: C.post, detail: null, [`st_${C.post}_group`]: gid, [`st_${C.post}_slide`]: '0' }); dash.setLink('studio'); window.scrollTo({ top: 0 }); };
    function shelfNode(s, gid, ix, mem) {
      const { el } = M; const box = el('div', 'sv-shelf');
      const top = el('div', 'sv-head'); top.append(el('span', 'sv-name', s.name)); if (isNew(s)) top.append(el('span', 'sv-new', 'New')); box.append(top);
      if (s.blurb) box.append(el('p', 'sv-blurb', s.blurb));
      const li = (b) => {
        const n = el('li'); n.append(document.createTextNode(short(b.t) + ' '), el('span', 'a', b.a));
        const k = (mem.get(b.id || b.t) || 1) - 1; if (k > 0) n.append(document.createTextNode(' '), el('span', 'x', `also on ${k} more`));
        const ln = lineOf(b); if (ln) n.append(el('span', 'ln', ln)); else if (b.why) n.append(el('span', 'w', b.why)); return n;
      };
      const R = rowsOf(s); const first = el('ol', 'sv-books'); R.slice(0, 4).forEach((b) => first.append(li(b))); box.append(first);
      if (R.length > 4) { const d = el('details', 'sv-more'); d.append(el('summary', null, `+${R.length - 4} more`)); const rest = el('ol', 'sv-books'); R.slice(4).forEach((b) => rest.append(li(b))); d.append(rest); box.append(d); }
      const foot = el('div', 'sv-foot'); foot.append(el('span', 'mx-label', plural(R.length, T.item, T.items)));
      const b = el('button', 'mx-mini', 'Slide'); b.type = 'button'; b.setAttribute('aria-label', `Open ${s.name} as a slide in Studio`); b.addEventListener('click', () => openOver(gid, ix)); foot.append(b); box.append(foot);
      return box;
    }
    function renderCard() {
      const card = document.getElementById(C.cardId); if (!card) return;
      const { el } = M; const body = card.querySelector('.sv-body'); const meta = card.querySelector('.sv-meta'); const chips = card.querySelector('.sv-chips');
      body.replaceChildren(); chips.replaceChildren();
      if (!S.DOC) { meta.textContent = `Loading ${T.units}…`; return; }
      const G = groups(); const mem = membership();
      meta.textContent = `${allShelves().length} ${T.units} in ${G.length} groups · ${mem.size} of ${S.DOC[C.totalField] || mem.size} ${T.items} placed · last sorted ${niceDate(S.DOC.lastRun)}`;
      if (S.pick !== 'all' && !G.some((g) => g.id === S.pick)) S.pick = 'all';
      [['all', 'All'], ...G.map((g) => [g.id, g.name])].forEach(([v, label]) => { const c = el('button', 'mx-chip', label); c.type = 'button'; c.setAttribute('aria-pressed', String(v === S.pick)); c.addEventListener('click', () => { S.pick = v; ls.set(C.lsKey, v); renderCard(); }); chips.append(c); });
      G.filter((g) => S.pick === 'all' || g.id === S.pick).forEach((g) => {
        const d = el('details', 'sv-group'); d.open = S.pick !== 'all';
        const sum = el('summary'); sum.append(el('span', 'sv-gname', g.name), el('span', 'sv-gmeta', plural(shelvesIn(g).length, T.unit, T.units))); if (g.blurb) sum.append(el('span', 'sv-blurb', g.blurb)); d.append(sum);
        const miss = missingLines(g);
        const pr = el('div', 'sv-postrow'); const pb = el('button', 'mx-btn', 'Make the Index post'); pb.type = 'button'; pb.setAttribute('aria-label', `Open the ${g.name} post in Studio`); pb.addEventListener('click', () => openPost(g.id));
        pr.append(pb, el('span', 'mx-note', miss ? `${plural(miss, 'line', 'lines')} still to pick at the one-liner desk.` : 'Every line picked. Ready to post.')); d.append(pr);
        let ix = 1; let grid = null; const flush = () => { if (grid) { d.append(grid); grid = null; } };
        (g.children || []).forEach((c) => {
          if (isShelf(c)) { if (!grid) grid = el('div', 'sv-grid'); grid.append(shelfNode(c, g.id, ix++, mem)); return; }
          flush(); const sub = el('div', 'sv-sub'); sub.append(el('span', 'mx-label', c.name)); d.append(sub);
          const sg = el('div', 'sv-grid');
          (c.children || []).forEach((cc) => { if (isShelf(cc)) { sg.append(shelfNode(cc, g.id, ix++, mem)); return; } shelvesIn(cc).forEach(({ s }) => { const node = shelfNode(s, g.id, ix++, mem); node.querySelector('.sv-name').prepend(el('span', 'mx-label', cc.name + ' › ')); sg.append(node); }); });
          d.append(sg);
        });
        flush(); body.append(d);
      });
    }
    function mountCard() {
      if (document.getElementById(C.cardId)) return true;
      const anchor = C.anchor(); if (!anchor) return false;
      const { el } = M; const card = el('div', 'mx-card sv-card'); card.id = C.cardId;
      const head = el('div', 'sv-head'); const left = el('div'); left.append(el('h3', null, C.cardTitle), el('p', 'mx-note sv-meta', `Loading ${T.units}…`));
      const car = el('button', 'mx-btn', 'Carousel'); car.type = 'button'; car.setAttribute('aria-label', `Open the ${C.series} overview carousel in Studio`); car.addEventListener('click', () => openOver(S.pick, 0));
      const desk = el('button', 'mx-btn', 'One-liner desk'); desk.type = 'button'; desk.addEventListener('click', () => goStudio('oneliner-desk-card'));
      const qb = el('button', 'mx-btn', 'Post queue'); qb.type = 'button'; qb.addEventListener('click', () => goStudio('post-queue-card'));
      const btns = el('div', 'sv-postrow'); btns.append(car, desk, qb); head.append(left, btns);
      card.append(head, el('p', 'mx-note', C.cardNote), el('div', 'sv-chips'), el('div', 'sv-body'));
      anchor.parentNode.insertBefore(card, anchor);
      renderCard(); return true;
    }

    // ---------- overview carousel ----------
    const pickParam = () => { const v = dash.params()[`st_${C.over}_group`]; return v && (v === 'all' || groups().some((g) => g.id === v)) ? v : 'all'; };
    function deck(pick) {
      const G = groups(); if (!G.length) return [{ kind: 'empty' }];
      if (pick === 'all') return [{ kind: 'cover' }, ...G.map((g) => ({ kind: 'group', g })), { kind: 'end' }];
      const g = G.find((x) => x.id === pick);
      return [{ kind: 'gcover', g }, ...shelvesIn(g).slice(0, 18).map(({ s, path }) => ({ kind: 'shelf', s, g, path: path.slice(1) })), { kind: 'end', g }];
    }
    const slideName = (d) => ({ cover: 'Cover', end: 'Ask', empty: 'Loading', group: d.g && d.g.name, gcover: d.g && d.g.name, shelf: d.s && d.s.name }[d.kind]);
    function drawKit(K) {
      const W = K.W, H = K.H, m = K.m, tall = H > 1500;
      const ital = (str, x, y, size, color, lines, maxW = W - m * 2) => { const L = K.wrap(str, maxW, size, 'PP Editorial New', 400, lines); L.forEach((l, j) => K.text(l, x, y + j * size * 1.15, { size, family: 'PP Editorial New', style: 'italic', color })); return y + (L.length - 1) * size * 1.15; };
      const big = (str, y, max, lines) => { let sz = max, L; for (;;) { L = K.wrap(str.toUpperCase(), W - m * 2, sz, 'NHG Display', 900, 9); if ((L.length <= lines && L.every((l) => K.width(l, sz, 'NHG Display', 900) <= W - m * 2)) || sz <= 48) break; sz -= 4; } L = L.slice(0, lines); L.forEach((l, j) => K.text(l, m - 4, y + sz * 0.86 + j * sz * 0.92, { size: sz, weight: 900, ls: -sz * 0.02 })); return y + sz * 0.86 + (L.length - 1) * sz * 0.92; };
      return { W, H, m, tall, ital, big };
    }
    function registerOver() {
      if (!window.ST || !ST.def || S.TPL.over) return;
      ST.def(S.TPL.over = {
        id: C.over, name: C.cardTitle, group: 'Carousel', sizes: ['4x5', '9x16'], pal: 'ink',
        get slides() { return deck(pickParam()).length; },
        controls: [
          ['group', 'Carousel', () => [['all', 'All groups'], ...groups().map((g) => [g.id, g.name])], 'all'],
          ['slide', 'Slide', () => deck(pickParam()).map((d, i) => [String(i), `${String(i + 1).padStart(2, '0')} ${slideName(d)}`]), '0'],
        ],
        async render(K, o) {
          const D = deck(o.group || 'all'); const i = Math.min(+o.slide || 0, D.length - 1); const d = D[i];
          const { W, H, m, tall, ital, big } = drawKit(K);
          const top = tall ? 260 : 150, bottom = tall ? H - 400 : H - 120;
          const num = `${String(i + 1).padStart(2, '0')} / ${String(D.length).padStart(2, '0')}`;
          const corners = (tl, tr) => { K.label(tl, m, m + 14); K.label(tr, W - m, m + 14, 'right'); K.label(HANDLE, m, H - m); K.label(num, W - m, H - m, 'right'); };
          K.ground();
          if (d.kind === 'empty') { corners(C.cardTitle, ''); K.text('Loading…', m, H / 2, { size: 48, family: 'PP Editorial New', style: 'italic', color: K.t.muted }); await K.finish(); return; }
          const G = groups();
          if (d.kind === 'cover') {
            corners(C.cardTitle, T.countLabel(S.DOC[C.totalField] || ''));
            let y = big(C.series, top, 210, 3);
            y = ital(`${T.coverLine} ${allShelves().length} ${T.units}, ${G.length} groups.`, m, y + 80, tall ? 46 : 40, K.t.ink, 3);
            const rowH = Math.min(58, (bottom - y - 40) / G.length); let ry = y + 40;
            G.forEach((g, j) => { ry += rowH; K.typed(String(j + 2).padStart(2, '0'), m, ry, { size: 22, color: K.t.accent }); K.text(K.clip(g.name, W - m * 2 - 160, Math.min(34, rowH * 0.6), 'NHG Display', 500), m + 58, ry, { size: Math.min(34, rowH * 0.6), weight: 500 }); K.typed(String(shelvesIn(g).length), W - m, ry, { size: 22, color: K.t.muted, align: 'right' }); });
            await K.finish(); return;
          }
          if (d.kind === 'end') {
            corners(d.g ? d.g.name : C.cardTitle, 'Your turn');
            let y = big(T.ask, top + (tall ? 200 : 120), 170, 4);
            y = ital(T.askOver, m, y + 90, tall ? 52 : 46, K.t.ink, 4);
            K.text('Comment below.', m, y + 70, { size: 34, weight: 700, color: K.t.accent });
            await K.finish(); return;
          }
          if (d.kind === 'group' || d.kind === 'gcover') {
            const g = d.g; corners(C.cardTitle, plural(shelvesIn(g).length, T.unit, T.units));
            let y = big(g.name, top, 170, 3);
            if (g.blurb) y = ital(g.blurb, m, y + 70, tall ? 44 : 38, K.t.ink, 2);
            const rows = []; (g.children || []).forEach((c) => { if (isShelf(c)) rows.push({ name: c.name, sub: rowsOf(c).slice(0, 3).map((b) => short(b.t)).join(' · '), n: rowsOf(c).length }); else rows.push({ name: c.name, sub: shelvesIn(c).map(({ s }) => s.name).join(' · '), n: countItems(c), grp: true }); });
            const rowH = Math.min(tall ? 150 : 120, (bottom - y - 50) / rows.length);
            const ts = Math.max(24, Math.min(40, rowH * 0.36)), ss = Math.max(17, Math.min(26, rowH * 0.22));
            let ry = y + 50;
            rows.forEach((r) => { K.rule(m, ry, W - m); const ty = ry + ts + 14; K.text(K.clip(r.name, W - m * 2 - 120, ts, 'NHG Display', 700), m, ty, { size: ts, weight: 700 }); K.typed(String(r.n), W - m, ty, { size: 22, color: r.grp ? K.t.accent : K.t.muted, align: 'right' }); if (rowH > ts + ss + 30) K.text(K.clip(r.sub, W - m * 2, ss, 'PP Editorial New'), m, ty + ss + 10, { size: ss, family: 'PP Editorial New', style: 'italic', color: K.t.muted }); ry += rowH; });
            await K.finish(); return;
          }
          const s = d.s; const kick = [d.g.name, ...d.path.map((p) => p.name)].join(' › ');
          corners(K.clip(kick, W * 0.62, 20, 'Gail Rock'), plural(rowsOf(s).length, T.item, T.items));
          let y = big(s.name, top, s.name.length > 22 ? 120 : 150, 3);
          if (s.blurb) y = ital(s.blurb, m, y + 64, tall ? 42 : 36, K.t.ink, 2);
          const books = rowsOf(s); const avail = bottom - y - 40;
          if (books.length > (tall ? 10 : 7)) {
            const rows = Math.ceil(books.length / 2); const gap = 40; const cw = (W - m * 2 - gap) / 2; const rowH = Math.min(tall ? 150 : 120, avail / rows);
            const ts = Math.max(22, Math.min(34, rowH * 0.3)), ss = Math.max(16, Math.min(22, rowH * 0.2));
            books.forEach((b, j) => { const col = j < rows ? 0 : 1, r = col ? j - rows : j; const x = m + col * (cw + gap); const ty = y + 40 + r * rowH + ts + 6; K.rule(x, ty - ts - 14, x + cw); K.typed(String(j + 1).padStart(2, '0'), x, ty, { size: Math.min(20, ts * 0.6), color: K.t.accent }); const L = K.wrap(short(b.t), cw - 46, ts, 'NHG Display', 700, rowH > ts * 2.2 + ss + 30 ? 2 : 1); L.forEach((l, li) => K.text(l, x + 46, ty + li * ts * 1.05, { size: ts, weight: 700 })); K.text(K.clip(b.a, cw - 46, ss, 'PP Editorial New'), x + 46, ty + (L.length - 1) * ts * 1.05 + ss + 8, { size: ss, family: 'PP Editorial New', style: 'italic', color: K.t.muted }); });
          } else {
            const rowH = Math.min(tall ? 120 : 100, avail / books.length); const ts = Math.max(20, Math.min(40, rowH * 0.4)), ss = Math.max(15, Math.min(25, rowH * 0.25)); let ry = y + 40;
            books.forEach((b, j) => { const ty = ry + ts + 6; K.typed(String(j + 1).padStart(2, '0'), m, ty, { size: Math.min(22, ts * 0.6), color: K.t.accent }); K.text(K.clip(short(b.t), W - m * 2 - 58, ts, 'NHG Display', 700), m + 58, ty, { size: ts, weight: 700 }); if (rowH > ts + ss + 16) K.text(K.clip(b.why ? `${b.a} · ${b.why}` : b.a, W - m * 2 - 58, ss, 'PP Editorial New'), m + 58, ty + ss + 8, { size: ss, family: 'PP Editorial New', style: 'italic', color: K.t.muted }); ry += rowH; });
          }
          await K.finish();
        },
      });
    }

    // ---------- The Index post: one group per carousel ----------
    const PER = 4;
    const postPick = () => { const v = dash.params()[`st_${C.post}_group`]; const G = groups(); return v && G.some((g) => g.id === v) ? v : (G[0] && G[0].id); };
    function postDeck(gid) {
      const G = groups(); const gi = G.findIndex((g) => g.id === gid); const g = G[gi]; if (!g) return [{ kind: 'empty' }];
      const out = [{ kind: 'cover', g, gi }];
      shelvesIn(g).forEach(({ s, path }) => { const R = rowsOf(s); const n = R.length; const parts = Math.max(1, Math.ceil(n / PER)); const size = Math.ceil(n / parts); for (let p = 0; p < parts; p++) out.push({ kind: 'shelf', g, s, path: path.slice(1), books: R.slice(p * size, (p + 1) * size), p, parts, start: p * size, total: n }); });
      out.push({ kind: 'end', g, next: G[gi + 1] });
      return out;
    }
    const postName = (d) => d.kind === 'shelf' ? d.s.name + (d.parts > 1 ? ` (${d.p + 1}/${d.parts})` : '') : d.kind === 'cover' ? 'Cover' : d.kind === 'end' ? 'Ask' : 'Loading';
    function registerPost() {
      if (!window.ST || !ST.def || S.TPL.post) return;
      ST.def(S.TPL.post = {
        id: C.post, name: `Index · ${C.series}`, group: 'Carousel', sizes: ['4x5', '9x16'], pal: 'ink',
        get slides() { return postDeck(postPick()).length; },
        controls: [
          ['group', 'Post', () => groups().map((g, i) => [g.id, `${String(i + 1).padStart(2, '0')} ${g.name}`]), null],
          ['slide', 'Slide', () => postDeck(postPick()).map((d, i) => [String(i), `${String(i + 1).padStart(2, '0')} ${postName(d)}`]), '0'],
        ],
        async render(K, o) {
          const D = postDeck(o.group || postPick()); const i = Math.min(+o.slide || 0, D.length - 1); const d = D[i];
          const { W, H, m, tall, ital, big } = drawKit(K);
          const top = tall ? 250 : 140, bottom = tall ? H - 400 : H - 110;
          const num = `${String(i + 1).padStart(2, '0')} / ${String(D.length).padStart(2, '0')}`;
          const corners = (tr) => { K.label(`The Index · ${C.series}`, m, m + 14); K.label(tr, W - m, m + 14, 'right'); K.label(HANDLE, m, H - m); K.label(num, W - m, H - m, 'right'); };
          K.ground();
          if (d.kind === 'empty') { corners(''); K.text('Loading…', m, H / 2, { size: 48, family: 'PP Editorial New', style: 'italic', color: K.t.muted }); await K.finish(); return; }
          const g = d.g;
          if (d.kind === 'cover') {
            corners(plural(shelvesIn(g).length, T.unit, T.units));
            K.label(C.cardTitle, m, top + 10, 'left', K.t.accent, 24);
            let y = big(g.name, top + 40, 230, 3);
            if (g.blurb) y = ital(g.blurb, m, y + 90, tall ? 54 : 48, K.t.ink, 2);
            const list = shelvesIn(g).map(({ s }) => s); const rowH = Math.min(tall ? 84 : 66, (bottom - y - 70) / list.length);
            let ry = y + 70; K.label(T.onThese, m, ry); ry += 16;
            list.forEach((s) => { ry += rowH; K.rule(m, ry - rowH + 12, W - m); K.text(K.clip(s.name, W - m * 2 - 130, Math.min(40, rowH * 0.55), 'NHG Display', 500), m, ry - rowH * 0.22, { size: Math.min(40, rowH * 0.55), weight: 500 }); K.typed(plural(rowsOf(s).length, T.item, T.items), W - m, ry - rowH * 0.22, { size: 22, color: K.t.muted, align: 'right' }); });
            await K.finish(); return;
          }
          if (d.kind === 'end') {
            corners(g.name);
            let y = big(T.ask, top + (tall ? 220 : 140), 170, 4);
            y = ital(T.askPost, m, y + 90, tall ? 54 : 48, K.t.ink, 3);
            if (d.next) { K.label(T.nextLabel, m, y + 110); K.text(d.next.name, m, y + 160, { size: 44, weight: 700, color: K.t.accent }); }
            await K.finish(); return;
          }
          const s = d.s; const kick = [g.name, ...d.path.map((p) => p.name)].join(' › ');
          corners(d.parts > 1 ? `Part ${d.p + 1} of ${d.parts}` : plural(d.total, T.item, T.items));
          K.label(kick, m, top + 10, 'left', K.t.accent, 22);
          let y = big(s.name, top + 34, s.name.length > 20 ? 110 : 140, 2);
          if (s.blurb) y = ital(s.blurb, m, y + 62, tall ? 44 : 38, K.t.ink, 2);
          const rows = d.books; const rowH = Math.min(tall ? 230 : 190, (bottom - y - 40) / rows.length);
          const ts = Math.max(28, Math.min(46, rowH * 0.25)), as = Math.max(18, Math.min(22, rowH * 0.12)), lz = Math.max(24, Math.min(38, rowH * 0.2));
          let ry = y + 40;
          rows.forEach((b, j) => {
            K.rule(m, ry, W - m); const ty = ry + ts + 16;
            K.typed(String(d.start + j + 1).padStart(2, '0'), m, ty, { size: 20, color: K.t.accent });
            const TL = K.wrap(short(b.t), W - m * 2 - 50 - 130, ts, 'NHG Display', 700, rowH > ts * 2.1 + as + lz * 2.4 + 50 ? 2 : 1);
            TL.forEach((l, k) => K.text(l, m + 50, ty + k * ts * 1.04, { size: ts, weight: 700 }));
            stars(K, W - m, ty - ts * 0.32, 11, rate(b), K.t.accent);
            const ay = ty + (TL.length - 1) * ts * 1.04 + as + 12; K.label(b.a, m + 50, ay, 'left', K.t.muted, as);
            const ln = lineOf(b);
            if (ln) ital(ln, m + 50, ay + lz + 14, lz, K.t.ink, rowH > ts + as + lz * 2.4 + 50 ? 2 : 1, W - m * 2 - 50);
            else ital(b.why, m + 50, ay + lz + 14, lz, K.t.muted, 1, W - m * 2 - 50);
            ry += rowH;
          });
          await K.finish();
        },
      });
    }

    // ---------- queue + desk feeds ----------
    function missingLines(g) { const seen = new Set(); shelvesIn(g).forEach(({ s }) => rowsOf(s).forEach((b) => { if (!lineOf(b)) seen.add(b.id); })); return seen.size; }
    function posts() {
      const G = groups(); if (!G.length) return [];
      const intro = { key: `${C.key}:intro`, sys, series: C.series, title: `${C.series}: Series intro`, tpl: () => S.TPL.over, o: { group: 'all' }, count: deck('all').length, ready: true, miss: 0,
        caption: `New series on The Index: ${C.series}.\n\n${T.coverLine} ${allShelves().length} ${T.units} in ${G.length} groups, one group a post.\n\n${T.ask}\n\n#${slug(C.series).replace(/-/g, '')} #theindex ${T.tags}`, open: () => openOver('all', 0) };
      return [intro, ...G.map((g) => { const miss = missingLines(g); return { key: `${C.key}:${g.id}`, sys, gid: g.id, series: C.series, title: g.name, tpl: () => S.TPL.post, o: { group: g.id }, count: postDeck(g.id).length, ready: miss === 0, miss,
        caption: `${C.series}: ${g.name}.\n${g.blurb || ''}\n\n${T.onThese}: ${shelvesIn(g).map(({ s }) => s.name).join(' · ')}.\n\n${T.ask} ${T.askPost}\n\n#${slug(C.series).replace(/-/g, '')} #theindex ${T.tags}`, open: () => openPost(g.id) }; })];
    }
    // items in group g that still need a line, each with every shelf it sits on in that group
    function backlog(gid) {
      const g = groups().find((x) => x.id === gid); if (!g) return [];
      const seen = new Map();
      shelvesIn(g).forEach(({ s }) => rowsOf(s).forEach((b) => { if (lineOf(b)) return; if (!seen.has(b.id)) seen.set(b.id, { b, g, sys, shelves: [] }); seen.get(b.id).shelves.push({ name: s.name, why: b.why }); }));
      return [...seen.values()];
    }
    async function saveLine(b, line) {
      const db = await M.cap('db'); if (!db) throw new Error('db');
      const patch = { lines: { [b.id]: { t: b.t, line } }, updatedAt: new Date().toISOString() };
      if (S.linesExists) await db.doc(`${C.db}/lines`).update(patch); else { await db.doc(`${C.db}/lines`).set({ ...patch, done: [] }); S.linesExists = true; }
      S.LINES[b.id] = { t: b.t, line };
    }
    async function load() {
      const db = await M.cap('db'); if (!db) { S.DOC = { tree: [], runs: [] }; changed(); return; }
      safe(() => db.doc(`${C.db}/lines`).onSnapshot((snap) => { S.linesExists = !!snap.exists; S.LINES = (snap.exists && snap.data().lines) || {}; changed(); }, () => {}));
      try { db.doc(`${C.db}/tree`).onSnapshot((snap) => { S.DOC = snap.exists ? snap.data() : { tree: [], runs: [] }; changed(); }, () => { S.DOC = { tree: [], runs: [] }; changed(); }); }
      catch (e) { S.DOC = { tree: [], runs: [] }; changed(); }
    }
    const sys = { C, S, rate, rowsOf, groups, shelvesIn, mountCard, renderCard, registerOver, registerPost, posts, backlog, saveLine, load, short, openPost, ready: () => !!S.DOC };
    return sys;
  }

  // ======================= shared: change fan-out =======================
  let pend = false;
  function changed() { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; SERIES.forEach((s) => s.renderCard()); renderQueue(); renderDesk(); safe(() => dash.refresh()); }); }
  function goStudio(id) { dash.setParams({ tab: 'studio', detail: null }); dash.setLink('studio'); setTimeout(() => { const q = document.getElementById(id); if (q) q.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 150); }

  // ======================= post queue =======================
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  let PLAN = null; const Q = ls.get('mx-post-queue', { size: '4x5', scope: 'ready' }); const openKeys = new Set();
  const planDefault = () => ({ start: today(), days: [0, 3], order: [], posted: {} });
  let saveT = null;
  function savePlan() { clearTimeout(saveT); saveT = setTimeout(async () => { const db = await M.cap('db'); if (!db) { M.toast('Saving the schedule isn\'t available in this view.'); return; } try { await db.doc('queue/plan').set({ ...PLAN, updatedAt: new Date().toISOString() }); } catch (e) { M.toast('The schedule couldn\'t be saved. Try again.'); } }, 350); }
  function queueModel() {
    const lists = SERIES.map((s) => s.posts()); const all = []; const maxL = Math.max(0, ...lists.map((l) => l.length));
    // default order: series intros first, then alternate series, ready posts before drafts
    const sorted = lists.map((l) => [l[0], ...l.slice(1).filter((p) => p.ready), ...l.slice(1).filter((p) => !p.ready)].filter(Boolean));
    for (let i = 0; i < maxL; i++) sorted.forEach((l) => { if (l[i]) all.push(l[i]); });
    const P = PLAN || planDefault(); const byKey = new Map(all.map((p) => [p.key, p]));
    const ordered = [...(P.order || []).filter((k) => byKey.has(k)).map((k) => byKey.get(k)), ...all.filter((p) => !(P.order || []).includes(p.key))];
    const upcoming = ordered.filter((p) => !(P.posted || {})[p.key]);
    const posted = ordered.filter((p) => (P.posted || {})[p.key]).sort((a, z) => P.posted[z.key].localeCompare(P.posted[a.key]));
    // dates for ready posts, in order, on the chosen weekdays
    const days = (P.days && P.days.length ? P.days : [0]); const startS = [P.start || today(), today()].sort().pop();
    const [y, mo, d] = startS.split('-').map(Number); const cur = new Date(y, mo - 1, d);
    upcoming.forEach((p) => { p.date = null; if (!p.ready) return; while (!days.includes(cur.getDay())) cur.setDate(cur.getDate() + 1); p.date = iso(cur); cur.setDate(cur.getDate() + 1); });
    return { ordered, upcoming, posted, P };
  }
  async function drawSlide(post, i, size, scale = 1) {
    await M.fontsReady;
    const [w, h] = ST.SIZES[size]; const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const K = ST.kit(c.getContext('2d'), c.width, c.height, ST.pal('ink'));
    await post.tpl().render(K, { ...post.o, slide: String(i) });
    return c;
  }
  let zipLib = null;
  const loadZip = () => zipLib || (zipLib = new Promise((res, rej) => { if (window.JSZip) return res(window.JSZip); const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; s.onload = () => res(window.JSZip); s.onerror = () => { zipLib = null; rej(new Error('zip')); }; document.head.append(s); }));
  const folder = (p, i) => `${p.date || 'draft'}_${String(i + 1).padStart(2, '0')}-${slug(p.series)}-${slug(p.title.replace(`${p.series}: `, ''))}/`;
  async function downloadPosts(list, status, name, idxOf) {
    let Z; try { Z = await loadZip(); } catch (e) { M.toast('Couldn\'t load the zip tool. Check the connection and try again.'); return; }
    const zip = new Z(); const total = list.reduce((a, p) => a + p.count, 0); let done = 0;
    for (const p of list) {
      const dir = folder(p, idxOf(p)); zip.file(dir + 'caption.txt', p.caption);
      for (let i = 0; i < p.count; i++) { const c = await drawSlide(p, i, Q.size); const blob = await new Promise((r) => c.toBlob(r, 'image/png')); zip.file(`${dir}${String(i + 1).padStart(2, '0')}.png`, blob); done++; status.textContent = `Drawing slide ${done} of ${total}…`; await new Promise((r) => setTimeout(r, 0)); }
    }
    status.textContent = 'Zipping…';
    const blob = await zip.generateAsync({ type: 'blob' }); const ok = await M.save(name, blob);
    status.textContent = ok ? `Saved ${name}: ${list.length} post${list.length === 1 ? '' : 's'}, ${total} slides.` : '';
  }
  function renderQueue() {
    const card = document.getElementById('post-queue-card'); if (!card || !SERIES.every((s) => s.ready()) || !PLAN) return;
    const { el } = M; const ctl = card.querySelector('.sq-ctl'); const body = card.querySelector('.sq-list'); const status = card.querySelector('.sq-status');
    const { ordered, upcoming, posted, P } = queueModel();
    const chip = (label, on, fn, aria) => { const b = el('button', 'mx-chip', label); b.type = 'button'; b.setAttribute('aria-pressed', String(on)); if (aria) b.setAttribute('aria-label', aria); b.addEventListener('click', fn); return b; };
    ctl.replaceChildren();
    const lab = el('label', 'st-field'); lab.append(el('span', 'mx-label', 'Start posting on'));
    const inp = el('input', 'mx-select'); inp.type = 'date'; inp.value = P.start || today(); inp.addEventListener('change', () => { if (!inp.value) return; PLAN.start = inp.value; savePlan(); renderQueue(); }); lab.append(inp); ctl.append(lab);
    ctl.append(el('span', 'mx-label', 'Post on'));
    DAYS.forEach((d, i) => ctl.append(chip(d, (P.days || []).includes(i), () => { const s = new Set(PLAN.days || []); if (s.has(i)) { if (s.size > 1) s.delete(i); } else s.add(i); PLAN.days = [...s].sort(); savePlan(); renderQueue(); }, `Post on ${d}`)));
    ctl.append(el('span', 'mx-label', 'Export'));
    ctl.append(chip('4:5', Q.size === '4x5', () => { Q.size = '4x5'; ls.set('mx-post-queue', Q); renderQueue(); }), chip('9:16', Q.size === '9x16', () => { Q.size = '9x16'; ls.set('mx-post-queue', Q); renderQueue(); }));
    const drafts = upcoming.filter((p) => !p.ready).length;
    ctl.append(chip('Ready posts', Q.scope === 'ready', () => { Q.scope = 'ready'; ls.set('mx-post-queue', Q); renderQueue(); }), chip(`Include ${drafts} drafts`, Q.scope === 'all', () => { Q.scope = 'all'; ls.set('mx-post-queue', Q); renderQueue(); }));
    const list = Q.scope === 'all' ? upcoming : upcoming.filter((p) => p.ready);
    const idxOf = (p) => upcoming.indexOf(p);
    const dl = card.querySelector('.sq-all'); const slides = list.reduce((a, p) => a + p.count, 0);
    dl.textContent = `Download all: ${list.length} posts, ${slides} slides`;
    dl.onclick = async () => { dl.disabled = true; try { await downloadPosts(list, status, `the-index-queue-${Q.size}${Q.scope === 'all' ? '-with-drafts' : ''}.zip`, idxOf); } finally { dl.disabled = false; } };
    const ready = upcoming.filter((p) => p.ready); const last = ready.length ? ready[ready.length - 1].date : null;
    card.querySelector('.sq-sum').textContent = ready.length ? `${ready.length} ready posts scheduled through ${niceDate(last, { weekday: 'short', month: 'short', day: 'numeric' })}. ${drafts} more go on the calendar as their lines get picked.` : 'Nothing ready yet.';
    const move = (p, dir) => { const keys = ordered.map((x) => x.key); const i = keys.indexOf(p.key); const up = upcoming.map((x) => x.key); const ui = up.indexOf(p.key); const other = up[ui + dir]; if (!other) return; const j = keys.indexOf(other); [keys[i], keys[j]] = [keys[j], keys[i]]; PLAN.order = keys; savePlan(); renderQueue(); };
    body.replaceChildren();
    upcoming.forEach((p, ui) => {
      const d = el('details', 'sq-post'); d.open = openKeys.has(p.key);
      const sum = el('summary');
      sum.append(el('span', p.date ? 'sq-date' : 'sq-date none', p.date ? niceDate(p.date, { weekday: 'short', month: 'short', day: 'numeric' }) : 'Not yet'));
      const t = el('span', 'sq-t'); t.append(el('span', 'sq-name', p.title.replace(`${p.series}: `, '')), el('span', p.ready ? 'sq-meta' : 'sq-meta warn', `${p.series} · ${p.count} slides${p.ready ? '' : ` · ${p.miss} lines to pick`}`)); sum.append(t);
      sum.append(el('span', 'sq-meta', String(ui + 1).padStart(2, '0')));
      const mv = el('span', 'sq-move');
      [['↑', -1, 'Move earlier'], ['↓', 1, 'Move later']].forEach(([s, dir, aria]) => { const b = el('button', 'mx-mini', s); b.type = 'button'; b.setAttribute('aria-label', `${aria}: ${p.title}`); b.disabled = !upcoming[ui + dir]; b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); move(p, dir); }); mv.append(b); });
      sum.append(mv); d.append(sum);
      const inner = el('div', 'sq-body'); d.append(inner); let drawn = false;
      const fill = async () => {
        if (drawn) return; drawn = true;
        if (!p.ready) inner.append(el('p', 'mx-note', 'Draft: items without one of my lines show the note instead. Finish its lines at the one-liner desk and it gets a date.'));
        const row = el('div', 'sq-row');
        const one = el('button', 'mx-btn', 'Download this post'); one.type = 'button'; const st = el('span', 'mx-note');
        one.addEventListener('click', async () => { one.disabled = true; try { await downloadPosts([p], st, `${folder(p, ui).slice(0, -1)}-${Q.size}.zip`, idxOf); } finally { one.disabled = false; } });
        const cp = el('button', 'mx-mini', 'Copy caption'); cp.type = 'button'; cp.addEventListener('click', async () => { try { await navigator.clipboard.writeText(p.caption); M.toast('Caption copied.'); } catch (e) { M.toast('Copy isn\'t available here. Select the caption and copy it.'); } });
        const ed = el('button', 'mx-mini', 'Open in Studio'); ed.type = 'button'; ed.addEventListener('click', () => p.open());
        const mk = el('button', 'mx-mini', 'Mark posted'); mk.type = 'button'; mk.addEventListener('click', () => { PLAN.posted = { ...(PLAN.posted || {}), [p.key]: today() }; if (!(PLAN.order || []).length) PLAN.order = ordered.map((x) => x.key); openKeys.delete(p.key); savePlan(); renderQueue(); M.toast(`${p.title} marked posted.`); });
        row.append(one, cp, ed, mk, st); const grid = el('div', 'sq-grid'); inner.append(row, grid, el('pre', 'sq-cap', p.caption));
        for (let i = 0; i < p.count; i++) { const c = await drawSlide(p, i, Q.size, 0.3); c.setAttribute('aria-label', `Slide ${i + 1}`); grid.append(c); }
      };
      d.addEventListener('toggle', () => { if (d.open) { openKeys.add(p.key); fill(); } else openKeys.delete(p.key); });
      if (d.open) fill();
      body.append(d);
    });
    if (!upcoming.length) body.append(el('p', 'mx-note', 'Everything in the queue is posted.'));
    const pbox = card.querySelector('.sq-postedbox'); pbox.replaceChildren();
    if (posted.length) {
      const det = el('details', 'mx-why'); det.append(el('summary', null, `Posted (${posted.length})`));
      const ol = el('ol', 'mx-list sq-posted');
      posted.forEach((p) => { const li = el('li'); const u = el('button', 'mx-mini', 'Undo'); u.type = 'button'; u.addEventListener('click', () => { const x = { ...PLAN.posted }; delete x[p.key]; PLAN.posted = x; savePlan(); renderQueue(); }); li.append(el('span', 'n', niceDate(P.posted[p.key], { month: 'short', day: 'numeric' })), el('div', 't', `${p.title.replace(`${p.series}: `, '')} · ${p.series}`), u); ol.append(li); });
      det.append(ol); pbox.append(det);
    }
  }
  function mountQueue() {
    if (document.getElementById('post-queue-card')) return true;
    const page = document.getElementById('p-studio'); if (!page) return false;
    const { el } = M; const card = el('div', 'mx-card'); card.id = 'post-queue-card';
    const top = el('div', 'sq-top'); const h = el('div');
    h.append(el('h3', null, 'Post queue: The Index'), el('p', 'mx-note', 'Every Unintentional Shelves and Unintentional Marathons carousel in posting order, dated by the days I pick. Reorder with the arrows; mark a post posted and the rest move up. The zip holds a dated folder per post with numbered slides and caption.txt.'));
    const dl = el('button', 'mx-btn mx-btn-accent sq-all', 'Download all'); dl.type = 'button';
    top.append(h, dl);
    card.append(top, el('div', 'sq-ctl'), el('p', 'mx-note sq-sum'), el('p', 'mx-note sq-status'), el('div', 'sq-list'), el('div', 'sq-postedbox'));
    page.append(card); renderQueue(); return true;
  }

  // ======================= one-liner desk =======================
  const DESK = { started: 0, timer: null, skip: new Set(), done: 0, opts: new Map(), busy: false, item: null };
  function deskQueue() {
    if (!SERIES.every((s) => s.ready())) return [];
    const { upcoming } = queueModel();
    return upcoming.filter((p) => !p.ready && p.gid).flatMap((p) => p.sys.backlog(p.gid)).filter((x, i, a) => a.findIndex((y) => y.sys === x.sys && y.b.id === x.b.id) === i);
  }
  async function suggest() { return null; }
  function tick() {
    const card = document.getElementById('oneliner-desk-card'); if (!card) return;
    const t = card.querySelector('.od-timer'); if (!t) return;
    if (!DESK.started) { t.textContent = '10:00'; return; }
    const left = Math.max(0, 600 - Math.floor((Date.now() - DESK.started) / 1000));
    t.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; t.classList.toggle('done', left === 0);
    if (left === 0) { clearInterval(DESK.timer); DESK.timer = null; M.toast('Ten minutes. Finish this one and call it a day.'); }
  }
  function renderDesk() {
    const card = document.getElementById('oneliner-desk-card'); if (!card || DESK.busy) return;
    const { el } = M; const body = card.querySelector('.od-body'); const stats = card.querySelector('.od-stats');
    if (!SERIES.every((s) => s.ready())) { body.replaceChildren(el('p', 'mx-note', 'Loading…')); return; }
    const q = deskQueue(); const bySeries = SERIES.map((s) => ({ s, n: q.filter((x) => x.sys === s).length }));
    const total = SERIES.map((s) => new Set(s.groups().flatMap((g) => s.backlog(g.id).map((x) => x.b.id))).size);
    stats.replaceChildren();
    SERIES.forEach((s, i) => { const d = el('div', 'od-stat'); d.append(el('b', null, String(total[i])), el('span', 'mx-label', `${s.C.words.items} left · ${s.C.series}`)); stats.append(d); });
    const dd = el('div', 'od-stat'); dd.append(el('b', null, String(DESK.done)), el('span', 'mx-label', 'picked today')); stats.append(dd);
    body.replaceChildren();
    if (!q.length) { body.append(el('p', 'mx-note', total.some(Boolean) ? 'Every queued post has its lines.' : 'All caught up. Every post in the queue has its lines.')); return; }
    const list = q.filter((x) => !DESK.skip.has(`${x.sys.C.key}:${x.b.id}`)); const x = list[0] || q[0]; DESK.item = x;
    const box = el('div', 'od-item');
    const nextPost = queueModel().upcoming.find((p) => p.gid === x.g.id && p.sys === x.sys);
    box.append(el('span', 'mx-label', `${x.sys.C.series} · ${x.g.name}${nextPost ? ` · ${nextPost.miss} left for this post` : ''}`));
    box.append(el('span', 'od-title', x.sys.short(x.b.t)));
    const r = x.sys.rate(x.b);
    box.append(el('span', 'mx-label', `${x.b.a}${r ? ` · ${'★'.repeat(Math.floor(r))}${r % 1 ? '½' : ''}` : ' · unrated'}`));
    box.append(el('p', 'od-where', x.shelves.map((s) => `${s.name}: ${s.why}`).join(' · ')));
    const opts = el('div', 'od-opts'); opts.append(el('p', 'mx-note', 'Getting options…')); box.append(opts);
    const own = el('div', 'od-own'); const inp = el('input', 'mx-select'); inp.type = 'text'; inp.placeholder = 'Or write my own'; inp.setAttribute('aria-label', 'Write my own line'); inp.setAttribute('autocapitalize', 'none');
    const save = el('button', 'mx-btn mx-btn-accent', 'Save mine'); save.type = 'button';
    own.append(inp, save); box.append(own);
    const row = el('div', 'od-row');
    const more = el('button', 'mx-mini', 'More options'); more.type = 'button';
    const skip = el('button', 'mx-mini', 'Skip for now'); skip.type = 'button';
    row.append(more, skip); box.append(row);
    body.append(box);
    const pick = async (line) => {
      line = String(line || '').trim().replace(/[\u2014\u2013]/g, ','); if (!line) return;
      if (!DESK.started) { DESK.started = Date.now(); DESK.timer = setInterval(tick, 1000); tick(); }
      DESK.busy = true; box.style.opacity = '.5';
      try { await x.sys.saveLine(x.b, line); DESK.done++; M.toast(`Saved: ${line}`); }
      catch (e) { M.toast('That line couldn\'t be saved. Try again.'); }
      finally { DESK.busy = false; renderDesk(); changed(); }
    };
    save.addEventListener('click', () => pick(inp.value)); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(inp.value); });
    skip.addEventListener('click', () => { DESK.skip.add(`${x.sys.C.key}:${x.b.id}`); renderDesk(); });
    const show = (fresh) => {
      opts.replaceChildren(el('p', 'mx-note', 'Getting options…'));
      suggest(x, fresh).then((arr) => {
        if (DESK.item !== x) return; opts.replaceChildren();
        if (!arr) { opts.append(el('p', 'mx-note', 'Suggestions aren\'t available in this view. Write my own below.')); more.hidden = true; return; }
        if (!arr.length) { opts.append(el('p', 'mx-note', 'No options came back. Try More options or write my own.')); return; }
        arr.forEach((l) => { const b = el('button', 'od-opt', l); b.type = 'button'; b.addEventListener('click', () => pick(l)); opts.append(b); });
      }).catch((e) => { if (DESK.item !== x) return; opts.replaceChildren(el('p', 'mx-note', e && e.code === 'rate_limited' ? 'Too many asks at once. Wait a moment, then More options.' : 'Couldn\'t get options. Try More options or write my own.')); });
    };
    more.addEventListener('click', () => { if (!DESK.started) { DESK.started = Date.now(); DESK.timer = setInterval(tick, 1000); tick(); } show(true); });
    show(false);
    const nx = list[1]; if (nx) suggest(nx, false).catch(() => {});
  }
  function mountDesk() {
    if (document.getElementById('oneliner-desk-card')) return true;
    const page = document.getElementById('p-studio'); if (!page) return false;
    const { el } = M; const card = el('div', 'mx-card'); card.id = 'oneliner-desk-card';
    const top = el('div', 'od-top'); const h = el('div');
    h.append(el('h3', null, 'One-liner desk'), el('p', 'mx-note', 'Ten minutes a day. One book or title at a time, in the order the posts are queued: tap a line, write my own, or skip. The timer starts on my first pick.'));
    top.append(h, el('span', 'od-timer', '10:00'));
    card.append(top, el('div', 'od-stats'), el('div', 'od-body'));
    page.append(card); renderDesk(); return true;
  }

  // ======================= the two series =======================
  const BKR = new Map();
  const bookRate = (b) => { if (!BKR.size && window.BK) safe(() => BK().books.forEach((x) => BKR.set(String(x.id), x.rating))); return BKR.get(String(b.id)); };
  SERIES.push(makeSeries({
    key: 'shelves', db: 'shelves', series: 'Unintentional Shelves', cardTitle: 'Unintentional shelves', cardId: 'shelves-card', lsKey: 'mx-shelves-pick',
    over: 'shelves', post: 'shelf-post', totalField: 'booksRead',
    anchor: () => document.getElementById('shelf-card'),
    cardNote: 'Books I never meant to group. I re-sort every quarter and add new shelves when new patterns show up.',
    short: (t) => String(t).replace(/\s*\([^()]*\)\s*$/, '').split(/:\s/)[0],
    rate: bookRate,
    words: { unit: 'shelf', units: 'shelves', item: 'book', items: 'books', onThese: 'On these shelves', ask: 'Which shelf are you on?', askPost: 'Tell me the book I forgot and where it goes.', askOver: 'Tell me the book that belongs on one of these and the shelf I forgot to make.', nextLabel: 'Next on the shelves', countLabel: (n) => `${n} books read`, coverLine: 'I sorted every book I\'ve read by what they accidentally have in common.', tags: '#booktok #bookstagram' },
  }));
  SERIES.push(makeSeries({
    key: 'marathons', db: 'marathons', series: 'Unintentional Marathons', cardTitle: 'Unintentional marathons', cardId: 'marathons-card', lsKey: 'mx-marathons-pick',
    over: 'marathons', post: 'marathon-post', totalField: 'watchedCount',
    anchor: () => document.getElementById('trends') || document.getElementById('vibes'),
    cardNote: 'Movies and shows I never meant to group. I re-sort every quarter and add new marathons when new patterns show up.',
    short: (t) => String(t).replace(/\s*\([^()]*\)\s*$/, ''),
    rate: (b) => (b.r == null ? null : b.r / 2),
    words: { unit: 'marathon', units: 'marathons', item: 'title', items: 'titles', onThese: 'The lineup', ask: 'Which marathon are you on?', askPost: 'Tell me what I should have watched next.', askOver: 'Tell me what belongs in one of these and the marathon I forgot.', nextLabel: 'Next marathon', countLabel: (n) => `${n} titles watched`, coverLine: 'I sorted everything I\'ve watched by what it accidentally has in common.', tags: '#letterboxd #filmtok #tvtok' },
  }));

  async function loadPlan() {
    const db = await M.cap('db'); if (!db) { PLAN = planDefault(); changed(); return; }
    try { db.doc('queue/plan').onSnapshot((snap) => { PLAN = snap.exists ? { ...planDefault(), ...snap.data() } : planDefault(); changed(); }, () => { PLAN = planDefault(); changed(); }); }
    catch (e) { PLAN = planDefault(); changed(); }
  }

  let tries = 0, loaded = false;
  (function boot() {
    const ready = window.M && window.dash && M.el;
    if (ready) {
      if (!document.getElementById('sv-style')) { const st = document.createElement('style'); st.id = 'sv-style'; st.textContent = css; document.head.append(st); }
      SERIES.forEach((s) => { s.mountCard(); s.registerOver(); s.registerPost(); });
      mountDesk(); mountQueue();
      if (!loaded && window.ST) { loaded = true; SERIES.forEach((s) => s.load()); loadPlan(); safe(() => dash.refresh()); }
    }
    const allMounted = ready && SERIES.every((s) => document.getElementById(s.C.cardId)) && window.ST && SERIES.every((s) => s.S.TPL.post);
    if (allMounted && loaded) return;
    if (++tries < 300) setTimeout(boot, 100);
  })();
})();
