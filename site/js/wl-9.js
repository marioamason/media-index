
/* The backlog: time to clear by vibe, watchlist age */
(() => {
  const ttc = document.querySelector('.wl-ttc tbody'), ttcNote = document.querySelector('.wl-ttc-note'), ageBox = document.querySelector('.wl-age'), ageNote = document.querySelector('.wl-age-note');
  let model = null;

  function draw() {
    const V = dash.data('vibes');
    if (!model || model.status !== 'ok' || V.status !== 'ok') { ttc.replaceChildren(); wl.pending(ageBox, 'loading'); return; }
    const m = model;
    const months = m.monthly.slice(-12).map((r) => r.month);
    const paceH = m.watched.filter((w) => w.status === 'Finished' && months.includes(w.month)).reduce((s, w) => s + (w.minutes || 0), 0) / 60 / 52;
    const byId = new Map(V.data.map((r) => [String(r.id), r.vibe]));
    const groups = {};
    m.picks.forEach((p) => { const v = byId.get(String(p.id)) || 'Not sorted yet'; (groups[v] = groups[v] || { n: 0, h: 0 }); groups[v].n++; groups[v].h += (p.minutes || 0) / 60; });
    const rows = Object.entries(groups).map(([vibe, g]) => ({ vibe, ...g })).sort((a, b) => b.h - a.h);
    const totalH = rows.reduce((s, r) => s + r.h, 0);
    ttcNote.textContent = `I've averaged ${wl.fmt1(paceH)} hours a week over the last twelve months. The whole list is about ${d3.format(',')(Math.round(totalH))} hours, so ${paceH ? `${wl.fmt1(totalH / paceH / 52)} years` : 'forever'} at that pace. Lengths are missing for some titles, so these are floors.`;
    ttc.replaceChildren(...rows.map((r) => { const tr = document.createElement('tr'); tr.append(wl.td(r.vibe, 'wl-t'), wl.td(r.n, 'wl-num'), wl.td(d3.format(',')(Math.round(r.h)), 'wl-num'), wl.td(paceH ? wl.fmt1(r.h / paceH) : '', 'wl-num')); return tr; }));

    wl.ready(ageBox);
    const added = {};
    wl.state.logs.filter((l) => l.added && l.at).forEach((l) => { const d = l.at.slice(0, 10); added[d] = (added[d] || 0) + 1; });
    const logIds = new Set(wl.state.logs.filter((l) => l.added).map((l) => l.id));
    const original = m.picks.filter((p) => !logIds.has(p.id)).length;
    const data = [{ label: 'Original list', n: original }, ...Object.entries(added).sort().map(([d, n]) => ({ label: d3.utcFormat('%Y-%m-%d')(new Date(d + 'T00:00:00Z')), n }))];
    const W = ageBox.clientWidth, row = 24, H = data.length * row + 8;
    const svg = d3.select(ageBox).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const left = wl.measure(svg, data.map((d) => d.label)) + 12, right = wl.measure(svg, data.map((d) => String(d.n))) + 10;
    const x = d3.scaleLinear([0, d3.max(data, (d) => d.n) || 1], [left, W - right]);
    const g = svg.append('g').selectAll('g').data(data).join('g').attr('transform', (_, i) => `translate(0,${i * row + 4})`);
    g.append('text').attr('x', left - 10).attr('y', 12).attr('text-anchor', 'end').attr('dominant-baseline', 'middle').style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg)').text((d) => d.label);
    g.append('rect').attr('x', left).attr('y', 3).attr('height', 18).attr('rx', 3).attr('width', (d) => Math.max(1, x(d.n) - left)).attr('fill', (d, i) => (i === 0 ? 'var(--cds-chart-muted)' : dash.colors[0]));
    g.append('text').attr('x', (d) => x(d.n) + 6).attr('y', 12).attr('dominant-baseline', 'middle').style('font-size', 'var(--cds-font-size-caption)').attr('fill', 'var(--color-fg-muted)').text((d) => d.n);
    ageNote.textContent = `${m.picks.length} titles on the list in all; ${m.picks.length - original} added through this dashboard.`;
  }
  wl.onModel((m) => { model = m; draw(); });
  dash.onData(() => draw());
})();
