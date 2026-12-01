
/* Watching now: add, start, finish, drop, undo */
(() => {
  const $ = (s) => document.querySelector(s);
  const addPanel = $('.wl-add'), addToggle = $('.wl-add-toggle');
  const a = { title: $('.wl-a-title'), kind: $('.wl-a-kind'), plat: $('.wl-a-plat'), list: $('.wl-a-list'), rating: $('.wl-a-rating'), ratingWrap: $('.wl-a-rating-wrap'), hours: $('.wl-a-hours'), save: $('.wl-a-save'), msg: $('.wl-a-msg') };
  const fin = { panel: $('.wl-finish'), title: $('.wl-f-title'), rating: $('.wl-f-rating'), date: $('.wl-f-date'), dnf: $('.wl-f-dnf'), save: $('.wl-f-save'), cancel: $('.wl-f-cancel'), msg: $('.wl-f-msg') };
  const cur = $('.wl-cur'), curEmpty = $('.wl-cur-empty'), recent = $('.wl-recent'), log = $('.wl-log'), note = $('.wl-save-note');
  let model = null, finishing = null;

  const slug = (t) => 'n-' + t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '-' + Date.now().toString(36);
  const errText = (e) => (e && e.code === 'quota_exceeded' ? 'Storage is full, so this could not be saved.' : 'Could not save that. Try again in a moment.');

  addToggle.addEventListener('click', () => {
    addPanel.hidden = !addPanel.hidden;
    addToggle.setAttribute('aria-expanded', String(!addPanel.hidden));
    if (!addPanel.hidden) a.title.focus();
  });
  a.list.addEventListener('change', () => { a.ratingWrap.hidden = a.list.value !== 'Finished'; });
  a.save.addEventListener('click', async () => {
    const title = a.title.value.trim();
    if (!title) { a.msg.textContent = 'Add a title first.'; a.title.focus(); return; }
    const status = a.list.value;
    const rating = a.rating.value === '' ? null : Math.max(0, Math.min(10, Number(a.rating.value)));
    const hours = a.hours.value === '' ? null : Number(a.hours.value);
    a.save.disabled = true; a.msg.textContent = 'Saving…';
    try {
      await wl.save(slug(title), { title, kind: a.kind.value, platform: a.plat.value.trim() || 'Unknown', list: status, minutes: hours ? Math.round(hours * 60) : null, my_rating: status === 'Finished' ? rating : null, date: status === 'Finished' ? wl.today() : null, added: true });
      a.msg.textContent = `Added ${title}.`;
      a.title.value = ''; a.rating.value = ''; a.hours.value = '';
    } catch (e) { a.msg.textContent = errText(e); }
    a.save.disabled = false;
  });

  const openFinish = (row) => {
    finishing = row;
    fin.title.textContent = row.title;
    fin.rating.value = ''; fin.dnf.checked = false; fin.date.value = wl.today(); fin.msg.textContent = '';
    fin.panel.hidden = false;
    fin.panel.scrollIntoView({ block: 'nearest' });
    fin.rating.focus();
  };
  window.wlOpenFinish = openFinish;
  fin.cancel.addEventListener('click', () => { fin.panel.hidden = true; finishing = null; });
  fin.save.addEventListener('click', async () => {
    if (!finishing) return;
    const r = fin.rating.value === '' ? null : Math.max(0, Math.min(10, Number(fin.rating.value)));
    const date = fin.date.value && fin.date.validity.valid ? fin.date.value : wl.today();
    fin.save.disabled = true; fin.msg.textContent = 'Saving…';
    try {
      await wl.save(finishing.id, { title: finishing.title, kind: finishing.kind, platform: finishing.platform, list: fin.dnf.checked ? 'Did not finish' : 'Finished', my_rating: r, date });
      fin.panel.hidden = true; finishing = null;
    } catch (e) { fin.msg.textContent = errText(e); }
    fin.save.disabled = false;
  });

  window.wlMove = async (row, list) => {
    try { await wl.save(row.id, { title: row.title, kind: row.kind, platform: row.platform, list }); } catch (e) { note.textContent = errText(e); }
  };

  const drawRecent = () => {
    const logs = [...wl.state.logs].sort((x, y) => (y.at || '').localeCompare(x.at || '')).slice(0, 12);
    recent.hidden = !logs.length;
    log.replaceChildren(...logs.map((l) => {
      const li = document.createElement('li');
      const s = document.createElement('span');
      const what = { Watching: 'Started', Watchlist: 'Added to watchlist', Finished: 'Finished', 'Did not finish': "Didn't finish", Removed: 'Removed' }[l.list] || l.list;
      s.textContent = `${what}: ${l.title}${l.my_rating != null && l.my_rating !== '' ? ` · ${l.my_rating}/10` : ''}`;
      li.append(s, wl.btn('Undo', '', () => wl.undo(l.id).catch(() => {}), `Undo ${what.toLowerCase()} ${l.title}`));
      return li;
    }));
  };

  wl.onModel((m) => {
    model = m;
    const can = wl.canSave();
    addToggle.hidden = !can;
    if (!can && wl.state.dbReady) note.textContent = "Changes made here stay in this browser tab only.";
    const dl = $('#wl-plats');
    if (m.status === 'ok') dl.replaceChildren(...m.plats.map((p) => new Option(p, p)));
    if (m.status !== 'ok') { cur.replaceChildren(); curEmpty.hidden = true; return; }
    const rows = m.picks.filter((r) => r.list === 'Watching').sort((x, y) => x.title.localeCompare(y.title));
    curEmpty.hidden = rows.length > 0;
    cur.replaceChildren(...rows.map((r) => {
      const li = document.createElement('li');
      const t = document.createElement('div'); t.className = 'wl-cur-t';
      t.append(document.createTextNode(r.title));
      const sub = document.createElement('span'); sub.textContent = [r.kind, r.platform !== 'Unknown' ? r.platform : '', r.time, r.rating != null ? `audience ${wl.fmt1(r.rating)}` : ''].filter(Boolean).join(' · ');
      t.appendChild(sub);
      li.appendChild(t);
      if (can) {
        li.append(
          wl.btn('Finished', 'wl-go', () => openFinish(r), `Mark ${r.title} as finished`),
          wl.btn('Back to watchlist', '', () => window.wlMove(r, 'Watchlist'), `Move ${r.title} back to the watchlist`),
          wl.btn('Remove', '', () => window.wlMove(r, 'Removed'), `Remove ${r.title}`),
        );
      }
      return li;
    }));
    drawRecent();
  });
})();
