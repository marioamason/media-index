
/* Your habits: calendar, finished vs dropped, runtime appetite, genre drift, platform ROI */
(() => {
  const cal = document.querySelector('.wl-calgrid'), finBox = document.querySelector('.wl-fin'), rtBox = document.querySelector('.wl-runtime'), driftBox = document.querySelector('.wl-drift'), roiBox = document.querySelector('.wl-roi');
  const driftLeg = document.querySelector('.wl-drift-legend'), roiLeg = document.querySelector('.wl-roi-legend'), sf = document.querySelector('.wl-start-finish');
  const legend = (el, names, colors) => { el.replaceChildren(...names.map((n, i) => { const s = document.createElement('span'); s.style.setProperty('--sw', colors[i]); s.textContent = n; return s; })); };
  const iso = (d) => d.toISOString().slice(0, 10);

  function drawCalendar(m) {
    wl.ready(cal);
    const end = new Date(wl.today() + 'T00:00:00Z');
    const start = new Date(end); start.setUTCDate(start.getUTCDate() - 364); start.setUTCDate(start.getUTCDate() - start.getUTCDay());
    const byDay = {};
    m.watched.filter((w) => w.date && w.status === 'Finished').forEach((w) => { byDay[w.date] = (byDay[w.date] || { h: 0, titles: [] }); byDay[w.date].h += (w.minutes || 0) / 60; byDay[w.date].titles.push(w.title); });
    const days = []; for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) days.push(new Date(d));
    const left = 28, top = 18, weeks = Math.ceil(days.length / 7), W = cal.clientWidth;
    const step = Math.max(7, Math.floor((W - left - 4) / weeks)), gap = step >= 10 ? 3 : 1, cell = step - gap, H = top + 7 * step + 4;
    const svg = d3.select(cal).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const mx = d3.max(days, (d) => (byDay[iso(d)] || { h: 0 }).h) || 1;
    const t = wl.tip(cal);
    ['Mon', 'Wed', 'Fri'].forEach((lab, i) => svg.append('text').attr('x', 0).attr('y', top + (1 + i * 2) * step + cell / 2 + 4).style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg-muted)').text(lab));
    let lastM = '', lastWk = -9;
    const labW = wl.measure(svg, ['Sep']) + 6, minWk = Math.ceil(labW / step);
    days.forEach((d, i) => {
      const wk = Math.floor(i / 7), dow = d.getUTCDay(), key = iso(d), v = byDay[key];
      if (dow === 0 && key.slice(0, 7) !== lastM) { lastM = key.slice(0, 7); if (wk - lastWk >= minWk && (weeks - wk) * step >= labW) { lastWk = wk; svg.append('text').attr('x', left + wk * step).attr('y', 11).style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg-muted)').text(d3.utcFormat('%b')(d)); } }
      svg.append('rect').attr('x', left + wk * step).attr('y', top + dow * step).attr('width', cell).attr('height', cell).attr('rx', Math.min(3, cell / 3))
        .attr('fill', 'var(--wl-accent)').attr('fill-opacity', v ? 0.2 + 0.8 * Math.min(1, v.h / mx) : 0.06)
        .on('mousemove', (e) => t.show(e, d3.utcFormat('%a %b %-d, %Y')(d), v ? `${wl.fmt1(v.h)}h · ${v.titles.join(', ')}` : 'Nothing finished')).on('mouseleave', t.hide);
    });
  }

  function drawFinish(m) {
    wl.ready(finBox);
    const months = m.monthly.slice(-18).map((r) => r.month);
    const rows = months.map((month) => ({ month, finished: m.watched.filter((w) => w.month === month && w.status === 'Finished').length, dropped: m.watched.filter((w) => w.month === month && w.status === 'Did not finish').length }));
    const W = finBox.clientWidth, H = 220, bottom = 28, top = 8;
    const svg = d3.select(finBox).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const y = d3.scaleLinear([0, d3.max(rows, (r) => r.finished + r.dropped) || 1], [H - bottom, top]).nice();
    const left = wl.measure(svg, y.ticks(4).map(String)) + 10;
    const x = d3.scaleBand(months, [left, W - 6]).padding(0.25);
    const every = Math.max(1, Math.ceil(60 / x.step()));
    svg.append('g').attr('transform', `translate(${left},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - left - 4))).call(wl.styleAxis).call((g) => g.select('.domain').remove());
    svg.append('g').attr('transform', `translate(0,${H - bottom})`).call(d3.axisBottom(x).tickValues(months.filter((_, i) => i % every === 0)).tickFormat((mo) => d3.utcFormat('%b %y')(new Date(mo + '-01T00:00:00Z'))).tickSize(0).tickPadding(8)).call(wl.styleAxis);
    const t = wl.tip(finBox);
    const g = svg.append('g').selectAll('g').data(rows).join('g');
    g.append('rect').attr('x', (r) => x(r.month)).attr('width', x.bandwidth()).attr('y', (r) => y(r.finished)).attr('height', (r) => y(0) - y(r.finished)).attr('rx', 3).attr('fill', 'var(--wl-accent)')
      .on('mousemove', (e, r) => t.show(e, wl.monthName(r.month), `${r.finished} finished · ${r.dropped} dropped`)).on('mouseleave', t.hide);
    g.append('rect').attr('x', (r) => x(r.month)).attr('width', x.bandwidth()).attr('y', (r) => y(r.finished + r.dropped) ).attr('height', (r) => Math.max(0, y(r.finished) - y(r.finished + r.dropped) - (r.dropped ? 2 : 0))).attr('rx', 3).attr('fill', 'var(--cds-chart-muted)')
      .on('mousemove', (e, r) => t.show(e, wl.monthName(r.month), `${r.finished} finished · ${r.dropped} dropped`)).on('mouseleave', t.hide);
    const starts = {}, gaps = [];
    [...wl.state.logs].sort((a, b) => (a.at || '').localeCompare(b.at || '')).forEach((l) => {
      if (l.list === 'Watching') starts[l.id] = l.at;
      else if ((l.list === 'Finished' || l.list === 'Did not finish') && starts[l.id]) { gaps.push((new Date(l.at) - new Date(starts[l.id])) / 864e5); delete starts[l.id]; }
    });
    sf.textContent = gaps.length ? `Since the dashboard started logging, a title takes a median ${wl.fmt1(d3.median(gaps))} days from "start" to "finished" (${gaps.length} measured).` : 'Start-to-finish time will appear here once a few titles go from "Start" to "Watched" in this dashboard.';
  }

  function drawRuntime(m) {
    wl.ready(rtBox);
    const pts = m.watched.filter((w) => w.kind === 'Movie' && w.status === 'Finished' && w.rating != null && w.minutes);
    const W = rtBox.clientWidth, H = 220, left = 30, bottom = 28, top = 8, right = 8;
    const svg = d3.select(rtBox).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const x = d3.scaleLinear([d3.min(pts, (p) => p.minutes) - 5, d3.max(pts, (p) => p.minutes) + 5], [left, W - right]), y = d3.scaleLinear([0, 10], [H - bottom, top]);
    svg.append('g').attr('transform', `translate(${left},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(W - left - right))).call(wl.styleAxis).call((g) => g.select('.domain').remove());
    svg.append('g').attr('transform', `translate(0,${H - bottom})`).call(d3.axisBottom(x).ticks(Math.max(3, Math.floor((W - left - right) / 70))).tickFormat((v) => `${v}m`).tickSize(0).tickPadding(8)).call(wl.styleAxis);
    const t = wl.tip(rtBox);
    svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (p) => x(p.minutes)).attr('cy', (p) => y(p.rating)).attr('r', 4).attr('fill', dash.colors[2]).attr('fill-opacity', .6)
      .on('mousemove', (e, p) => t.show(e, p.title, `${p.minutes} min · I ${wl.fmt1(p.rating)}`)).on('mouseleave', t.hide);
    const buckets = [[0, 100], [100, 120], [120, 140], [140, 170], [170, 999]].map(([a, b]) => { const s = pts.filter((p) => p.minutes >= a && p.minutes < b); return s.length >= 3 ? { x: d3.mean(s, (p) => p.minutes), y: d3.mean(s, (p) => p.rating), n: s.length } : null; }).filter(Boolean);
    svg.append('path').datum(buckets).attr('fill', 'none').attr('stroke', 'var(--color-fg)').attr('stroke-width', 2).attr('d', d3.line((b) => x(b.x), (b) => y(b.y)));
    svg.append('g').selectAll('circle').data(buckets).join('circle').attr('cx', (b) => x(b.x)).attr('cy', (b) => y(b.y)).attr('r', 4).attr('fill', 'var(--color-fg)')
      .on('mousemove', (e, b) => t.show(e, `Around ${Math.round(b.x)} min`, `avg ${wl.fmt1(b.y)} across ${b.n} movies`)).on('mouseleave', t.hide);
  }

  function drawDrift(m) {
    wl.ready(driftBox);
    const q = (w) => `${w.date.slice(0, 4)} Q${Math.ceil(Number(w.date.slice(5, 7)) / 3)}`;
    const rows = m.watched.filter((w) => w.date && w.date >= '2024-01-01' && w.status === 'Finished');
    const tally = {}; rows.forEach((w) => (w.genres || '').split(', ').filter(Boolean).forEach((g) => { tally[g] = (tally[g] || 0) + 1; }));
    const top = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([g]) => g);
    const quarters = [...new Set(rows.map(q))].sort();
    const data = quarters.map((qq) => { const d = { q: qq }; top.concat('Other').forEach((g) => { d[g] = 0; }); let tot = 0; rows.filter((w) => q(w) === qq).forEach((w) => { const gs = (w.genres || '').split(', ').filter(Boolean); if (!gs.length) return; gs.forEach((g) => { d[top.includes(g) ? g : 'Other'] += 1 / gs.length; tot += 1 / gs.length; }); }); if (tot) top.concat('Other').forEach((g) => { d[g] /= tot; }); d.n = rows.filter((w) => q(w) === qq).length; return d; });
    const keys = top.concat('Other'), colors = keys.map((k, i) => (k === 'Other' ? 'var(--cds-chart-muted)' : dash.colors[i]));
    legend(driftLeg, keys, colors);
    const W = driftBox.clientWidth, H = 300, bottom = 28, top_ = 8, left = 36, right = 8;
    const svg = d3.select(driftBox).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const x = d3.scalePoint(quarters, [left, W - right]), y = d3.scaleLinear([0, 1], [H - bottom, top_]);
    svg.append('g').attr('transform', `translate(${left},0)`).call(d3.axisLeft(y).ticks(4, '.0%').tickSize(-(W - left - right))).call(wl.styleAxis).call((g) => g.select('.domain').remove());
    const everyQ = Math.max(1, Math.ceil(64 / (x.step() || 1)));
    svg.append('g').attr('transform', `translate(0,${H - bottom})`).call(d3.axisBottom(x).tickValues(quarters.filter((_, i) => i % everyQ === 0)).tickSize(0).tickPadding(8)).call(wl.styleAxis);
    const series = d3.stack().keys(keys)(data);
    const t = wl.tip(driftBox);
    svg.append('g').selectAll('path').data(series).join('path').attr('fill', (s, i) => colors[i]).attr('fill-opacity', .85).attr('stroke', 'var(--color-panel)').attr('stroke-width', 2)
      .attr('d', d3.area((d) => x(d.data.q), (d) => y(d[0]), (d) => y(d[1])).curve(d3.curveMonotoneX))
      .on('mousemove', function (e, s) { const [px] = d3.pointer(e, driftBox); const qq = quarters[d3.leastIndex(quarters, (a) => Math.abs(x(a) - px))]; const d = data.find((r) => r.q === qq); t.show(e, `${s.key} · ${qq}`, `${d3.format('.0%')(d[s.key])} of ${d.n} titles`); }).on('mouseleave', t.hide);
  }

  function drawRoi(m) {
    wl.ready(roiBox);
    const months = m.monthly.slice(-12).map((r) => r.month);
    const rows = m.watched.filter((w) => w.status === 'Finished' && months.includes(w.month) && w.platform && w.platform !== 'Unknown');
    const tally = {}; rows.forEach((w) => { tally[w.platform] = (tally[w.platform] || 0) + (w.minutes || 0); });
    const top = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([p]) => p);
    const keys = top.concat('Other'), colors = keys.map((k, i) => (k === 'Other' ? 'var(--cds-chart-muted)' : dash.colors[i]));
    const data = months.map((month) => { const d = { month }; keys.forEach((k) => { d[k] = 0; }); rows.filter((w) => w.month === month).forEach((w) => { d[top.includes(w.platform) ? w.platform : 'Other'] += (w.minutes || 0) / 60; }); return d; });
    legend(roiLeg, keys, colors);
    const W = roiBox.clientWidth, H = 300, bottom = 28, top_ = 8;
    const svg = d3.select(roiBox).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const y = d3.scaleLinear([0, d3.max(data, (d) => keys.reduce((s, k) => s + d[k], 0)) || 1], [H - bottom, top_]).nice();
    const left = wl.measure(svg, y.ticks(4).map((v) => `${v}h`)) + 10;
    const x = d3.scaleBand(months, [left, W - 6]).padding(0.25);
    svg.append('g').attr('transform', `translate(${left},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => `${v}h`).tickSize(-(W - left - 4))).call(wl.styleAxis).call((g) => g.select('.domain').remove());
    svg.append('g').attr('transform', `translate(0,${H - bottom})`).call(d3.axisBottom(x).tickFormat((mo) => d3.utcFormat('%b')(new Date(mo + '-01T00:00:00Z'))).tickSize(0).tickPadding(8)).call(wl.styleAxis);
    const series = d3.stack().keys(keys)(data);
    const t = wl.tip(roiBox);
    svg.append('g').selectAll('g').data(series).join('g').attr('fill', (s, i) => colors[i]).selectAll('rect').data((s) => s.map((d) => ({ ...d, key: s.key }))).join('rect')
      .attr('x', (d) => x(d.data.month)).attr('width', x.bandwidth()).attr('y', (d) => y(d[1])).attr('height', (d) => Math.max(0, y(d[0]) - y(d[1]) - (d[1] > d[0] ? 2 : 0))).attr('rx', 2)
      .on('mousemove', (e, d) => t.show(e, `${d.key} · ${wl.monthName(d.data.month)}`, `${wl.fmt1(d[1] - d[0])}h`)).on('mouseleave', t.hide);
  }

  wl.onModel((m) => {
    const boxes = [cal, finBox, rtBox, driftBox, roiBox];
    if (m.status !== 'ok') { boxes.forEach((b) => wl.pending(b, m.status)); return; }
    drawCalendar(m); drawFinish(m); drawRuntime(m); drawDrift(m); drawRoi(m);
  });
})();
