// Liner Notes chart kit: small d3 helpers shared by the page's drawings.
window.LN = (() => {
  const N = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
  const fmt = d3.format(',');
  const fmt1 = d3.format(',.1f');
  const pct = (v) => (isNaN(v) ? '—' : d3.format(',.1~f')(v) + '%');
  const root = () => document.getElementById('dash-root') || document.body;
  const css = (name) => getComputedStyle(root()).getPropertyValue(name).trim();
  const accent = () => dash.colors[0];
  const muted = () => css('--cds-chart-muted') || css('--color-fg-muted');
  const series = (i) => dash.colors[i % dash.colors.length];
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' ? d.data : []; };
  const ready = (...ids) => ids.every((id) => dash.data(id).status === 'ok');
  const errored = (...ids) => ids.some((id) => dash.data(id).status === 'error');
  const pace = (m) => {
    if (isNaN(m)) return '—';
    let mm = Math.floor(m), ss = Math.round((m - mm) * 60);
    if (ss === 60) { mm += 1; ss = 0; }
    return `${mm}:${String(ss).padStart(2, '0')}`;
  };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  // A drawing's common prologue: shows "Failed to load" or leaves it empty until data arrives.
  function gate(box, ids, { empty = '' } = {}) {
    box.replaceChildren();
    if (errored(...ids)) {
      const f = el('div', 'ln-fail'); f.append(el('span', 'ln-fail-dot'), el('span', '', 'Failed to load'));
      box.append(f); box.classList.remove('dash-skeleton'); return false;
    }
    if (!ready(...ids)) { if (empty) box.textContent = empty; return false; }
    box.classList.remove('dash-skeleton');
    return true;
  }

  // ---------- tooltip ----------
  function tip(box) {
    let t = box.querySelector(':scope > .ln-tip');
    if (!t) { t = el('div', 'ln-tip'); t.hidden = true; box.append(t); }
    return t;
  }
  function showTip(box, event, head, lines) {
    const t = tip(box);
    t.replaceChildren(el('div', 'ln-tip-head', head));
    for (const [label, value, color] of lines) {
      const r = el('div', 'ln-tip-row');
      if (color) { const s = el('i'); s.style.background = color; r.append(s); }
      r.append(el('span', '', label), el('b', '', value));
      t.append(r);
    }
    t.hidden = false;
    const br = box.getBoundingClientRect();
    const tw = t.offsetWidth, th = t.offsetHeight;
    let x = event.clientX - br.left + 14, y = event.clientY - br.top + 14;
    if (x + tw > br.width) x = Math.max(0, event.clientX - br.left - tw - 14);
    if (y + th > br.height) y = Math.max(0, event.clientY - br.top - th - 14);
    t.style.left = x + 'px'; t.style.top = y + 'px';
  }
  const hideTip = (box) => { const t = box.querySelector(':scope > .ln-tip'); if (t) t.hidden = true; };

  function svgIn(box, h) {
    const W = Math.max(280, box.clientWidth || 600);
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${h}`)
      .attr('class', 'ln-svg').attr('role', 'img');
    return { svg, W };
  }
  function textWidth(svg, text, cls = 'ln-tick') {
    const t = svg.append('text').attr('class', cls).text(text);
    const w = t.node().getComputedTextLength(); t.remove(); return w;
  }
  function yAxis(svg, y, W, left, right, tickFmt, n = 4) {
    const g = svg.append('g');
    for (const v of y.ticks(n)) {
      g.append('line').attr('class', 'ln-grid').attr('x1', left).attr('x2', W - right).attr('y1', y(v)).attr('y2', y(v));
      g.append('text').attr('class', 'ln-tick').attr('x', left - 6).attr('y', y(v)).attr('dy', '0.32em').attr('text-anchor', 'end').text(tickFmt(v));
    }
  }
  // label every k-th band so labels never meet
  function xLabels(svg, x, domain, labelOf, y0, W) {
    const widest = d3.max(domain, (d) => textWidth(svg, labelOf(d))) || 20;
    const step = Math.max(1, Math.ceil((widest + 10) / Math.max(1, x.step())));
    domain.forEach((d, i) => {
      if (i % step) return;
      const cx = x(d) + x.bandwidth() / 2;
      svg.append('text').attr('class', 'ln-tick').attr('x', Math.min(Math.max(cx, widest / 2), W - widest / 2))
        .attr('y', y0 + 16).attr('text-anchor', 'middle').text(labelOf(d));
    });
  }

  // ---------- vertical bars, optionally stacked ----------
  // data: rows; key: x value; parts: [{name, value: row => n, color}]
  function bars(box, { data, key, parts, h = 220, label = String, yFmt = fmt, head = String, extra = () => [], pick }) {
    const { svg, W } = svgIn(box, h);
    const top = 10, bottom = 24;
    const totals = data.map((d) => d3.sum(parts, (p) => p.value(d) || 0));
    const y = d3.scaleLinear([0, d3.max(totals) || 1], [h - bottom, top]).nice();
    const left = textWidth(svg, yFmt(y.ticks(4).at(-1))) + 10;
    const x = d3.scaleBand(data.map(key), [left, W - 4]).paddingInner(data.length > 40 ? 0.15 : 0.3);
    yAxis(svg, y, W, left, 4, yFmt);
    data.forEach((d) => {
      let acc = 0;
      parts.forEach((p) => {
        const v = p.value(d) || 0;
        if (v <= 0) return;
        svg.append('rect').attr('x', x(key(d))).attr('width', x.bandwidth())
          .attr('y', y(acc + v)).attr('height', Math.max(0.5, y(acc) - y(acc + v)))
          .attr('fill', typeof p.color === 'function' ? p.color(d) : p.color);
        acc += v;
      });
    });
    svg.append('line').attr('class', 'ln-axis').attr('x1', left).attr('x2', W - 4).attr('y1', y(0)).attr('y2', y(0));
    xLabels(svg, x, data.map(key), label, h - bottom, W);
    const hover = svg.append('rect').attr('class', 'ln-hover').attr('y', top).attr('height', h - bottom - top).attr('width', x.step()).attr('opacity', 0);
    svg.append('rect').attr('x', left).attr('y', 0).attr('width', W - left).attr('height', h).attr('fill', 'transparent')
      .style('cursor', pick ? 'pointer' : 'default')
      .on('mousemove', (event) => {
        const [mx] = d3.pointer(event);
        const i = Math.max(0, Math.min(data.length - 1, Math.floor((mx - left) / x.step())));
        const d = data[i];
        hover.attr('x', x(key(d)) - (x.step() - x.bandwidth()) / 2).attr('opacity', 1);
        showTip(box, event, head(d), [...parts.map((p) => [p.name, yFmt(p.value(d) || 0), parts.length > 1 ? (typeof p.color === 'function' ? p.color(d) : p.color) : null]), ...extra(d)]);
      })
      .on('mouseleave', () => { hover.attr('opacity', 0); hideTip(box); })
      .on('click', (event) => {
        if (!pick) return;
        const [mx] = d3.pointer(event);
        pick(data[Math.max(0, Math.min(data.length - 1, Math.floor((mx - left) / x.step())))]);
      });
  }

  // ---------- lines over a band of categories ----------
  function lines(box, { cats, list, h = 200, yFmt = fmt, label = String, head = String, yMax, endLabels = true }) {
    const { svg, W } = svgIn(box, h);
    const top = 12, bottom = 24;
    const all = list.flatMap((s) => s.values.map((v) => v.y)).filter((v) => !isNaN(v));
    const y = d3.scaleLinear([0, yMax ?? (d3.max(all) || 1)], [h - bottom, top]).nice();
    const left = textWidth(svg, yFmt(y.ticks(4).at(-1))) + 10;
    const endW = endLabels ? d3.max(list, (s) => textWidth(svg, s.name, 'ln-endlabel')) + 10 : 8;
    const x = d3.scalePoint(cats, [left + 6, W - endW]).padding(0.1);
    yAxis(svg, y, W, left, endW - 8, yFmt);
    const xb = Object.assign((d) => x(d), { bandwidth: () => 0, step: () => x.step() });
    xLabels(svg, xb, cats, label, h - bottom, W);
    const line = d3.line().defined((v) => !isNaN(v.y)).x((v) => x(v.x)).y((v) => y(v.y));
    list.forEach((s) => {
      svg.append('path').attr('d', line(s.values)).attr('fill', 'none').attr('stroke', s.color)
        .attr('stroke-width', s.width || 2).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
      const last = [...s.values].reverse().find((v) => !isNaN(v.y));
      if (last) {
        svg.append('circle').attr('cx', x(last.x)).attr('cy', y(last.y)).attr('r', 3).attr('fill', s.color);
        if (endLabels) svg.append('text').attr('class', 'ln-endlabel').attr('x', x(last.x) + 7).attr('y', y(last.y)).attr('dy', '0.32em').text(s.name);
      }
    });
    const rule = svg.append('line').attr('class', 'ln-rule').attr('y1', top).attr('y2', h - bottom).attr('opacity', 0);
    const dots = list.map((s) => svg.append('circle').attr('r', 4).attr('fill', s.color).attr('opacity', 0));
    svg.append('rect').attr('x', left).attr('y', 0).attr('width', W - left).attr('height', h).attr('fill', 'transparent')
      .on('mousemove', (event) => {
        const [mx] = d3.pointer(event);
        const c = cats[d3.minIndex(cats, (c2) => Math.abs(x(c2) - mx))];
        rule.attr('x1', x(c)).attr('x2', x(c)).attr('opacity', 1);
        const ls = [];
        list.forEach((s, i) => {
          const v = s.values.find((p) => p.x === c);
          if (v && !isNaN(v.y)) { dots[i].attr('cx', x(c)).attr('cy', y(v.y)).attr('opacity', 1); ls.push([s.name, yFmt(v.y), list.length > 1 ? s.color : null]); }
          else dots[i].attr('opacity', 0);
        });
        showTip(box, event, head(c), ls);
      })
      .on('mouseleave', () => { rule.attr('opacity', 0); dots.forEach((d) => d.attr('opacity', 0)); hideTip(box); });
  }

  // ---------- horizontal bar list (HTML) ----------
  // items: [{label, sub, value, display, note, color}]
  function hlist(box, items, { max } = {}) {
    const m = max ?? (d3.max(items, (d) => d.value) || 1);
    const ul = el('ol', 'ln-hlist');
    for (const it of items) {
      const li = el('li');
      const name = el('div', 'ln-hl-name');
      name.append(el('span', 'ln-hl-label', it.label));
      if (it.sub) name.append(el('span', 'ln-hl-sub', it.sub));
      const track = el('div', 'ln-hl-track');
      const bar = el('div', 'ln-hl-bar'); bar.style.width = Math.max(0.5, (100 * it.value) / m) + '%';
      bar.style.background = it.color || accent();
      track.append(bar);
      if (it.ghost !== undefined) {
        const g = el('div', 'ln-hl-ghost'); g.style.left = Math.min(100, (100 * it.ghost) / m) + '%'; track.append(g);
      }
      const val = el('div', 'ln-hl-val'); val.append(el('b', '', it.display));
      if (it.note) val.append(el('span', '', it.note));
      li.append(name, track, val);
      ul.append(li);
    }
    box.append(ul);
  }

  // ---------- table body ----------
  function tbody(tb, data, keyOf, cells, { onPick, picked } = {}) {
    tb.replaceChildren();
    for (const d of data) {
      const tr = el('tr'); tr.dataset.key = keyOf(d);
      if (onPick) { tr.tabIndex = 0; tr.classList.add('ln-pickable'); }
      if (picked && picked === keyOf(d)) tr.classList.add('is-picked');
      for (const c of cells) {
        const td = el('td', c.cls || '');
        const v = c.value(d);
        if (c.bar) {
          const w = el('div', 'ln-cellbar');
          const b = el('i'); b.style.width = Math.max(1, 100 * c.bar(d)) + '%'; b.style.background = accent();
          w.append(b, el('span', '', v)); td.append(w);
        } else td.textContent = v;
        tr.append(td);
      }
      if (onPick) {
        tr.addEventListener('click', () => onPick(d));
        tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(d); } });
      }
      tb.append(tr);
    }
  }

  return { N, fmt, fmt1, pct, pace, css, accent, muted, series, rows, ready, errored, el, gate, showTip, hideTip, svgIn, textWidth, bars, lines, hlist, tbody };
})();
