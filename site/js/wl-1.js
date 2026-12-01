
/* Header and tiles */
(() => {
  const take = document.querySelector('.wl-take');
  wl.onModel((m) => {
    const tiles = document.querySelectorAll('#headline [data-k]');
    if (m.status !== 'ok') { take.classList.add('dash-skeleton'); take.textContent = ''; tiles.forEach((t) => { t.textContent = t.classList.contains('wl-big') ? '—' : ''; }); return; }
    const s = m.summary;
    take.classList.remove('dash-skeleton');
    const diff = s.finished_ytd - s.finished_prev;
    const pace = diff === 0 ? 'the same pace as' : `${Math.abs(diff)} ${diff > 0 ? 'ahead of' : 'behind'}`;
    take.textContent = `${s.finished_ytd} finished in ${s.year}, ${pace} this point last year.${s.top_genre ? ` ${s.top_genre} is my best-rated genre (${wl.fmt1(s.top_genre_avg)} avg), so it gets a boost in the picker.` : ''}`;
    const set = (k, v) => { document.querySelector(`#headline [data-k="${k}"]`).textContent = v; };
    set('finished_ytd', d3.format(',')(s.finished_ytd));
    set('finished_prev', `${d3.format(',')(s.finished_prev)} by this date last year`);
    set('avg_ytd', s.avg_ytd == null ? '—' : wl.fmt1(s.avg_ytd));
    set('avg_all', `${wl.fmt1(s.avg_all)} all time`);
    set('hours_ytd', d3.format(',')(s.hours_ytd));
    set('watching', d3.format(',')(s.watching));
    set('watchlist', d3.format(',')(s.watchlist));
    set('watchlist_hours', `About ${d3.format(',')(s.watchlist_hours)} hours of watching`);
  });
})();
// Unintentional shelves (Books page + Studio carousel)
(function(){ if (document.querySelector('script[data-shelves]')) return; var s=document.createElement('script'); s.src='js/shelves.js?v=1'; s.setAttribute('data-shelves','1'); document.head.appendChild(s); })();
