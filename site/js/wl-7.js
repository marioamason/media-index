
/* Your taste: you vs crowd, harsh by genre, rating shape, director streaks */
(() => {
  const crowdBox = document.querySelector('.wl-crowd'), harshBox = document.querySelector('.wl-harsh'), shapeBox = document.querySelector('.wl-shape'), streaks = document.querySelector('.wl-streaks tbody');
  let model = null;

  function joined() {
    const META = dash.data('watched_meta');
    if (!model || model.status !== 'ok' || META.status !== 'ok') return null;
    const meta = new Map(META.data.map((r) => [String(r.id), r]));
    return model.watched.filter((w) => w.status === 'Finished').map((w) => { const x = meta.get(String(w.id)) || {}; return { ...w, audience: x.audience == null || x.audience === '' ? null : Number(x.audience), director: x.director || '' }; });
  }

  function drawCrowd(rows) {
    wl.ready(crowdBox);
    const pts = rows.filter((r) => r.rating != null && r.audience != null);
    const W = crowdBox.clientWidth, H = 300, left = 34, bottom = 28, top = 8, right = 8;
    const svg = d3.select(crowdBox).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const x = d3.scaleLinear([3, 10], [left, W - right]), y = d3.scaleLinear([0, 10], [H - bottom, top]);
    svg.append('g').attr('transform', `translate(${left},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(W - left - right))).call(wl.styleAxis).call((g) => g.select('.domain').remove());
    svg.append('g').attr('transform', `translate(0,${H - bottom})`).call(d3.axisBottom(x).ticks(7).tickSize(0).tickPadding(8)).call(wl.styleAxis);
    svg.append('text').attr('x', W - right).attr('y', H - 4).attr('text-anchor', 'end').style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg-muted)').text('audience score →');
    svg.append('text').attr('x', left + 4).attr('y', top + 10).style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg-muted)').text('↑ my rating');
    svg.append('line').attr('x1', x(3)).attr('y1', y(3)).attr('x2', x(10)).attr('y2', y(10)).attr('stroke', 'var(--cds-chart-axis)').attr('stroke-dasharray', '4 4');
    const t = wl.tip(crowdBox);
    svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (r) => x(r.audience)).attr('cy', (r) => y(r.rating)).attr('r', 4.5)
      .attr('fill', (r) => (r.rating - r.audience >= 0 ? dash.colors[0] : dash.colors[1])).attr('fill-opacity', .75).attr('stroke', 'var(--color-panel)').attr('stroke-width', 1)
      .on('mousemove', (e, r) => t.show(e, r.title, `I ${wl.fmt1(r.rating)} · audience ${wl.fmt1(r.audience)} (${r.rating - r.audience >= 0 ? '+' : ''}${wl.fmt1(r.rating - r.audience)})`)).on('mouseleave', t.hide);
    const out = [...pts].sort((a, b) => Math.abs(b.rating - b.audience) - Math.abs(a.rating - a.audience)).slice(0, 6)
      .map((r) => ({ r, lx: x(r.audience) > W * 0.7 ? x(r.audience) - 7 : x(r.audience) + 7, anchor: x(r.audience) > W * 0.7 ? 'end' : 'start', ly: y(r.rating) + 4 }))
      .sort((a, b) => a.ly - b.ly);
    for (let i = 1; i < out.length; i++) if (out[i].anchor === out[i - 1].anchor && Math.abs(out[i].lx - out[i - 1].lx) < 120 && out[i].ly - out[i - 1].ly < 13) out[i].ly = out[i - 1].ly + 13;
    svg.append('g').selectAll('text').data(out).join('text').attr('x', (d) => d.lx).attr('y', (d) => Math.min(H - bottom - 2, d.ly)).attr('text-anchor', (d) => d.anchor).style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg)')
      .text((d) => d.r.title.length > 22 ? d.r.title.slice(0, 21) + '…' : d.r.title);
  }

  function drawHarsh(rows) {
    wl.ready(harshBox);
    const byG = {};
    rows.filter((r) => r.rating != null && r.audience != null).forEach((r) => (r.genres || '').split(', ').filter(Boolean).forEach((g) => { (byG[g] = byG[g] || []).push(r.rating - r.audience); }));
    const data = Object.entries(byG).filter(([, a]) => a.length >= 3).map(([genre, a]) => ({ genre, n: a.length, diff: a.reduce((s, v) => s + v, 0) / a.length })).sort((a, b) => b.diff - a.diff);
    if (!data.length) { crowdBox && wl.failed(harshBox); return; }
    const W = harshBox.clientWidth, row = 24, H = data.length * row + 8;
    const svg = d3.select(harshBox).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const lab = (d) => `${d.diff >= 0 ? '+' : ''}${wl.fmt1(d.diff)} · ${d.n}`;
    const side = wl.measure(svg, data.map(lab)) + 10;
    const left = wl.measure(svg, data.map((d) => d.genre)) + 12 + side, right = side;
    const ext = Math.max(0.5, d3.max(data, (d) => Math.abs(d.diff)));
    const x = d3.scaleLinear([-ext, ext], [left, W - right]);
    const g = svg.append('g').selectAll('g').data(data).join('g').attr('transform', (_, i) => `translate(0,${i * row + 4})`);
    g.append('text').attr('x', left - 10).attr('y', 12).attr('text-anchor', 'end').attr('dominant-baseline', 'middle').style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg)').text((d) => d.genre);
    g.append('rect').attr('x', (d) => Math.min(x(0), x(d.diff))).attr('y', 3).attr('height', 18).attr('rx', 3).attr('width', (d) => Math.max(1, Math.abs(x(d.diff) - x(0)))).attr('fill', (d) => (d.diff >= 0 ? dash.colors[0] : dash.colors[1]));
    g.append('text').attr('x', (d) => (d.diff >= 0 ? x(d.diff) + 6 : x(d.diff) - 6)).attr('y', 12).attr('text-anchor', (d) => (d.diff >= 0 ? 'start' : 'end')).attr('dominant-baseline', 'middle').style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg-muted)').text(lab);
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 0).attr('y2', H).attr('stroke', 'var(--cds-chart-axis)');
  }

  function drawShape(rows) {
    wl.ready(shapeBox);
    const rated = rows.filter((r) => r.rating != null);
    const byG = {};
    rated.forEach((r) => (r.genres || '').split(', ').filter(Boolean).forEach((g) => { (byG[g] = byG[g] || []).push(Math.floor(r.rating)); }));
    const genres = Object.entries(byG).filter(([, a]) => a.length >= 5).sort((a, b) => b[1].length - a[1].length).slice(0, 12);
    const W = shapeBox.clientWidth, row = 22, H = genres.length * row + 30;
    const svg = d3.select(shapeBox).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const left = wl.measure(svg, genres.map(([g]) => g)) + 12;
    const scores = d3.range(0, 11);
    const x = d3.scaleBand(scores.map(String), [left, W - 6]).padding(0.12);
    const t = wl.tip(shapeBox);
    genres.forEach(([genre, a], i) => {
      const n = a.length, counts = scores.map((s) => a.filter((v) => v === s).length), mx = d3.max(counts) || 1;
      const gg = svg.append('g').attr('transform', `translate(0,${i * row + 4})`);
      gg.append('text').attr('x', left - 10).attr('y', 11).attr('text-anchor', 'end').attr('dominant-baseline', 'middle').style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg)').text(genre);
      gg.selectAll('rect').data(scores).join('rect').attr('x', (s) => x(String(s))).attr('y', 2).attr('width', x.bandwidth()).attr('height', row - 4).attr('rx', 3)
        .attr('fill', 'var(--wl-accent)').attr('fill-opacity', (s) => (counts[s] ? 0.15 + 0.85 * counts[s] / mx : 0.04))
        .on('mousemove', (e, s) => t.show(e, `${genre} rated ${s}`, `${counts[s]} of ${n} titles`)).on('mouseleave', t.hide);
    });
    svg.append('g').attr('transform', `translate(0,${genres.length * row + 6})`).call(d3.axisBottom(x).tickSize(0).tickPadding(6)).call(wl.styleAxis).call((g) => g.select('.domain').remove());
  }

  function drawStreaks(rows) {
    const byD = {};
    rows.filter((r) => r.director && r.rating != null).forEach((r) => { (byD[r.director] = byD[r.director] || []).push(r); });
    const data = Object.entries(byD).filter(([, a]) => a.length >= 2).map(([director, a]) => {
      const you = a.reduce((s, r) => s + r.rating, 0) / a.length;
      const aud = a.filter((r) => r.audience != null);
      const crowd = aud.length ? aud.reduce((s, r) => s + r.audience, 0) / aud.length : null;
      return { director, n: a.length, you, crowd, diff: crowd == null ? null : you - crowd, films: a.map((r) => `${r.title} (${wl.fmt1(r.rating)})`).join(', ') };
    }).sort((a, b) => b.n - a.n || b.you - a.you);
    streaks.replaceChildren(...data.map((d) => { const tr = document.createElement('tr'); tr.append(wl.td(d.director, 'wl-t'), wl.td(d.n, 'wl-num'), wl.td(wl.fmt1(d.you), 'wl-num'), wl.td(d.crowd == null ? '' : wl.fmt1(d.crowd), 'wl-num'), wl.td(d.diff == null ? '' : `${d.diff >= 0 ? '+' : ''}${wl.fmt1(d.diff)}`, 'wl-num'), wl.td(d.films, 'wl-hook')); return tr; }));
  }

  function draw() {
    const rows = joined();
    if (!rows) { [crowdBox, harshBox, shapeBox].forEach((b) => wl.pending(b, (model && model.status === 'error') || dash.data('watched_meta').status === 'error' ? 'error' : 'loading')); streaks.replaceChildren(); return; }
    drawCrowd(rows); drawHarsh(rows); drawShape(rows); drawStreaks(rows);
  }
  wl.onModel((m) => { model = m; draw(); });
  dash.onData(() => draw());
})();
