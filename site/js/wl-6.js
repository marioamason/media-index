
/* Your year so far (Wrapped) */
(() => {
  const set = (k, v) => { document.querySelector(`#wrapped [data-w="${k}"]`).textContent = v; };
  wl.onModel((m) => {
    if (m.status !== 'ok') { ['n','hours','genre','platform','best','worst','longest','month'].forEach((k) => set(k, '–')); set('foot', ''); return; }
    const year = m.summary.year;
    const rows = m.watched.filter((w) => w.status === 'Finished' && w.date && w.date.startsWith(year));
    if (!rows.length) { set('foot', `Nothing finished in ${year} yet.`); return; }
    const mins = rows.reduce((s, w) => s + (w.minutes || 0), 0);
    const byG = {}; rows.forEach((w) => (w.genres || '').split(', ').filter(Boolean).forEach((g) => { byG[g] = (byG[g] || 0) + 1; }));
    const topG = Object.entries(byG).sort((a, b) => b[1] - a[1])[0];
    const byP = {}; rows.forEach((w) => { const p = w.platform || 'Unknown'; byP[p] = (byP[p] || 0) + (w.minutes || 0); });
    const topP = Object.entries(byP).filter(([p]) => p !== 'Unknown').sort((a, b) => b[1] - a[1])[0];
    const rated = rows.filter((w) => w.rating != null);
    const best = [...rated].sort((a, b) => b.rating - a.rating || (b.minutes || 0) - (a.minutes || 0))[0];
    const worst = [...rated].sort((a, b) => a.rating - b.rating)[0];
    const longest = [...rows].sort((a, b) => (b.minutes || 0) - (a.minutes || 0))[0];
    const byM = {}; rows.forEach((w) => { byM[w.month] = (byM[w.month] || 0) + 1; });
    const topM = Object.entries(byM).sort((a, b) => b[1] - a[1])[0];
    set('n', d3.format(',')(rows.length));
    set('hours', d3.format(',')(Math.round(mins / 60)));
    set('genre', topG ? `${topG[0]} · ${topG[1]} titles` : '–');
    set('platform', topP ? `${topP[0]} · ${Math.round(topP[1] / 60)}h` : '–');
    set('best', best ? `${best.title} · ${wl.fmt1(best.rating)}` : '–');
    set('worst', worst ? `${worst.title} · ${wl.fmt1(worst.rating)}` : '–');
    set('longest', longest ? `${longest.title} · ${Math.round((longest.minutes || 0) / 60)}h` : '–');
    set('month', topM ? `${wl.monthName(topM[0])} · ${topM[1]} finished` : '–');
    const avg = rated.length ? rated.reduce((s, w) => s + w.rating, 0) / rated.length : null;
    set('foot', `${rows.filter((w) => w.kind === 'Movie').length} movies, ${rows.filter((w) => w.kind === 'Series').length} series, ${rows.filter((w) => w.kind === 'Anime').length} anime${avg != null ? ` · average rating ${wl.fmt1(avg)}` : ''}. Updates as I mark things off.`);
  });
})();
