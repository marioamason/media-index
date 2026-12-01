
/* Trends */
(() => {
  const monthBox = document.querySelector('.wl-month');
  const avgBox = document.querySelector('.wl-avg');
  const tick = (m) => d3.utcFormat('%Y-%m')(new Date(m + '-01T00:00:00Z'));

  const drawMonths = (m) => {
    const rows = m.monthly;
    [monthBox, avgBox].forEach(wl.ready);
    {
      const W = monthBox.clientWidth, H = 220;
      const svg = d3.select(monthBox).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
      const y = d3.scaleLinear([0, d3.max(rows, (r) => r.finished) || 1], [H - 28, 8]).nice();
      const left = wl.measure(svg, y.ticks(4).map(String)) + 10;
      const hw = wl.measure(svg, ['2026-09']) / 2 + 4;
      const x = d3.scaleBand(rows.map((r) => r.month), [Math.max(left, hw), W - hw]).padding(0.25);
      const every = Math.max(1, Math.ceil(70 / x.step()));
      svg.append('g').attr('transform', `translate(${left},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - left - 4))).call(wl.styleAxis).call((g) => g.select('.domain').remove());
      svg.append('g').attr('transform', `translate(0,${H - 28})`).call(d3.axisBottom(x).tickValues(rows.map((r) => r.month).filter((_, i) => i % every === 0)).tickFormat(tick).tickSize(0).tickPadding(8)).call(wl.styleAxis);
      const t = wl.tip(monthBox);
      svg.append('g').selectAll('rect').data(rows).join('rect')
        .attr('x', (r) => x(r.month)).attr('width', x.bandwidth()).attr('y', (r) => y(r.finished)).attr('height', (r) => y(0) - y(r.finished))
        .attr('rx', Math.min(4, x.bandwidth() / 2)).attr('fill', dash.colors[0])
        .on('mousemove', (e, r) => t.show(e, wl.monthName(r.month), `${r.finished} finished${r.avg_rating != null ? ` · avg ${wl.fmt1(r.avg_rating)}` : ''} · ${r.hours}h`))
        .on('mouseleave', t.hide);
    }
    {
      const pts = rows.filter((r) => r.avg_rating != null);
      const W = avgBox.clientWidth, H = 220;
      const svg = d3.select(avgBox).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
      const lo = Math.floor(Math.min(4, d3.min(pts, (r) => r.avg_rating) ?? 4));
      const y = d3.scaleLinear([lo, 10], [H - 28, 8]);
      const left = wl.measure(svg, y.ticks(4).map(String)) + 10;
      const hw = wl.measure(svg, ['2026-09']) / 2 + 4;
      const x = d3.scalePoint(rows.map((r) => r.month), [Math.max(left + 6, hw), W - hw]);
      const every = Math.max(1, Math.ceil(70 / (x.step() || 1)));
      svg.append('g').attr('transform', `translate(${left},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - left - 4))).call(wl.styleAxis).call((g) => g.select('.domain').remove());
      svg.append('g').attr('transform', `translate(0,${H - 28})`).call(d3.axisBottom(x).tickValues(rows.map((r) => r.month).filter((_, i) => i % every === 0)).tickFormat(tick).tickSize(0).tickPadding(8)).call(wl.styleAxis);
      svg.append('path').datum(pts).attr('fill', 'none').attr('stroke', dash.colors[1]).attr('stroke-width', 2).attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round')
        .attr('d', d3.line((r) => x(r.month), (r) => y(r.avg_rating)));
      const t = wl.tip(avgBox);
      svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (r) => x(r.month)).attr('cy', (r) => y(r.avg_rating)).attr('r', 3.5).attr('fill', dash.colors[1])
        .on('mousemove', (e, r) => t.show(e, wl.monthName(r.month), `Avg ${wl.fmt1(r.avg_rating)} across ${r.finished} finished`))
        .on('mouseleave', t.hide);
    }
  };

  const hbars = (box, rows, { label, value, max, text, color }) => {
    wl.ready(box);
    const W = box.clientWidth, row = 26, H = rows.length * row + 8;
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const left = wl.measure(svg, rows.map(label)) + 12;
    const right = wl.measure(svg, rows.map(text)) + 10;
    const x = d3.scaleLinear([0, max], [left, Math.max(left + 1, W - right - 4)]);
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (_, i) => `translate(0,${i * row + 4})`);
    g.append('text').attr('x', left - 10).attr('y', 13).attr('text-anchor', 'end').attr('dominant-baseline', 'middle').style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg)').text(label);
    g.append('rect').attr('x', left).attr('y', 4).attr('height', 18).attr('rx', 4).attr('width', (r) => Math.max(1, x(value(r)) - left)).attr('fill', (r, i) => color(r, i));
    g.append('text').attr('x', (r) => x(value(r)) + 6).attr('y', 13).attr('dominant-baseline', 'middle').style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg-muted)').text(text);
  };

  const drawHist = (m) => {
    const box = document.querySelector('.wl-hist');
    wl.ready(box);
    const rows = m.ratings, W = box.clientWidth, H = 200;
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const y = d3.scaleLinear([0, d3.max(rows, (r) => r.titles) || 1], [H - 28, 8]).nice();
    const left = wl.measure(svg, y.ticks(4).map(String)) + 10;
    const x = d3.scaleBand(rows.map((r) => String(r.score)), [left, W - 6]).padding(0.25);
    svg.append('g').attr('transform', `translate(${left},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - left - 4))).call(wl.styleAxis).call((g) => g.select('.domain').remove());
    svg.append('g').attr('transform', `translate(0,${H - 28})`).call(d3.axisBottom(x).tickSize(0).tickPadding(8)).call(wl.styleAxis);
    const t = wl.tip(box);
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(String(r.score))).attr('width', x.bandwidth()).attr('y', (r) => y(r.titles)).attr('height', (r) => y(0) - y(r.titles)).attr('rx', 4).attr('fill', dash.colors[2])
      .on('mousemove', (e, r) => t.show(e, `Rated ${r.score}`, `${r.titles} titles`)).on('mouseleave', t.hide);
  };

  wl.onModel((m) => {
    const boxes = ['.wl-month', '.wl-avg', '.wl-genres', '.wl-plats', '.wl-hist'].map((s) => document.querySelector(s));
    const kinds = document.querySelector('.wl-kinds tbody'), favs = document.querySelector('.wl-favs tbody');
    if (m.status !== 'ok') { boxes.forEach((b) => wl.pending(b, m.status)); kinds.replaceChildren(); favs.replaceChildren(); return; }
    drawMonths(m);
    hbars(document.querySelector('.wl-genres'), m.genres.filter((r) => r.titles >= 3), { label: (r) => r.genre, value: (r) => r.avg_rating, max: 10, text: (r) => `${wl.fmt1(r.avg_rating)} · ${r.titles}`, color: (r, i) => (i === 0 ? 'var(--wl-accent)' : 'var(--cds-chart-muted)') });
    hbars(document.querySelector('.wl-plats'), m.platforms, { label: (r) => r.platform, value: (r) => r.finished, max: d3.max(m.platforms, (r) => r.finished) || 1, text: (r) => `${r.finished}${r.avg_rating != null ? ` · avg ${wl.fmt1(r.avg_rating)}` : ''}`, color: () => dash.colors[0] });
    drawHist(m);
    kinds.replaceChildren(...m.kinds.map((r) => { const tr = document.createElement('tr'); tr.append(wl.td(r.kind), wl.td(d3.format(',')(r.finished), 'wl-num'), wl.td(wl.fmt1(r.avg_rating), 'wl-num'), wl.td(d3.format(',')(r.hours), 'wl-num')); return tr; }));
    favs.replaceChildren(...m.favs.map((r) => { const tr = document.createElement('tr'); tr.append(wl.td(r.title), wl.td(r.kind), wl.td(r.platform), wl.td(r.date), wl.td(wl.fmt1(r.rating), 'wl-num')); return tr; }));
  });
})();
