/* The hero reticle, the "right now" stack, section numbers and the footer strip. */
(() => {
  const { el, fmt } = M;
  const P = () => dash.params();
  const TODAY = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const T0 = Date.UTC(2027, 9, 24); // IRONMAN California, the campaign's T-0
  const tminus = Math.max(0, Math.round((T0 - Date.parse(TODAY)) / 864e5));
  const SECTIONS = [['index', 'Index'], ['music', 'Music'], ['record', 'The Record'], ['daily', 'Album of the day'], ['overview', 'Lifetime'], ['eras', 'Eras'], ['rhythms', 'Rhythms'], ['habits', 'Habits'], ['training', 'Training'], ['watch', 'Watch'], ['books', 'Books'], ['discover', 'Discover'], ['playlists', 'Playlists'], ['studio', 'Studio'], ['data', 'Data']];

  document.querySelectorAll('.mx-cta [data-go]').forEach((b) => b.addEventListener('click', () => { dash.setParams({ tab: b.dataset.go }); dash.setLink(b.dataset.go); document.querySelector('.mx-nav')?.scrollIntoView({ block: 'start' }); }));
  // numbered section heads
  document.querySelectorAll('.mx-sechead h2').forEach((h) => { const sec = h.closest('[data-page]'); const i = SECTIONS.findIndex((s) => s[0] === sec?.dataset.page); if (i >= 0) h.dataset.n = String(i + 1).padStart(2, '0'); });

  // the eye: a record seen edge-on
  const eye = document.querySelector('.mx-eye');
  if (eye) { const c = eye.getContext('2d'); const r = Math.min(2, devicePixelRatio || 1); eye.width = 150 * r; eye.height = 70 * r; eye.style.width = '150px'; eye.style.height = '70px'; c.scale(r, r);
    const draw = () => { c.clearRect(0, 0, 150, 70); c.strokeStyle = M.ink(); c.lineWidth = 1.2; c.beginPath(); c.ellipse(75, 35, 70, 22, 0, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.ellipse(75, 35, 52, 30, 0, 0, Math.PI * 2); c.stroke(); c.fillStyle = M.ink(); c.beginPath(); c.arc(75, 35, 21, 0, Math.PI * 2); c.fill(); c.fillStyle = M.ground(); c.beginPath(); c.arc(75, 35, 5, 0, Math.PI * 2); c.fill(); };
    draw(); dash.onData(draw); }

  dash.draw('hud-count', (n) => { n.replaceChildren(`T-${String(tminus).padStart(3, '0')} `, el('i', '', '>>>>>>>')); });
  dash.draw('hud-top', (n) => {
    const R = M.get('ranges'); const mo = M.get('moments');
    if (!R || !mo) return;
    const r = R['4w']; const last = mo.recent[0];
    n.textContent = `${fmt(r.totals.per_day_mins)} min a day\nlast 4 weeks ---\n${last ? last.a : ''}`.toUpperCase();
  });

  // the reticle: the listening clock as a tick ring, the current hour's artist in the focus box.
  // It scans the hours on a slow loop while it is on screen; hovering the ruler picks an hour, and the mouse leaving brings it back to now.
  let hour = new Date().getHours(), hover = false, ruler = null, seen = false;
  const hudBox = document.querySelector('[data-draw="hud"]');
  if (hudBox && 'IntersectionObserver' in window) new IntersectionObserver((es) => { seen = es.some((e) => e.isIntersecting); }).observe(hudBox);
  if (M.motion()) setInterval(() => { if (!seen || hover || document.hidden) return; hour = (hour + 1) % 24; dash.draw('hud'); }, 1400);
  if (hudBox) {
    hudBox.addEventListener('mousemove', (e) => { hover = true; if (!ruler) return; const { x0, x1, y } = ruler; if (Math.abs(e.offsetY - y) < 26 && e.offsetX >= x0 - 8 && e.offsetX <= x1 + 8) { const h = Math.round(23 * (e.offsetX - x0) / (x1 - x0)); const hh = Math.max(0, Math.min(23, h)); if (hh !== hour) { hour = hh; dash.draw('hud'); } } });
    hudBox.addEventListener('mouseleave', () => { hover = false; const now = new Date().getHours(); if (now !== hour) { hour = now; dash.draw('hud'); } });
  }
  dash.draw('hud', (box) => {
    const v = M.get('views'); const R = M.get('ranges');
    const H = Math.max(300, Math.min(420, box.clientWidth * 0.78));
    const { ctx, w } = M.canvas(box, H);
    const ink = M.ink(), mut = M.muted(), acc = M.accent();
    const cx = w / 2, cy = H / 2 + 6, Rr = Math.min(w, H) / 2 - 36;
    ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.font = '400 11px "Anacute", "Gail Rock", monospace'; ctx.fillStyle = ink; ctx.textBaseline = 'middle';
    // bracket corners
    const br = 22; [[8, 8, 1, 1], [w - 8, 8, -1, 1], [8, H - 8, 1, -1], [w - 8, H - 8, -1, -1]].forEach(([x, y, sx, sy]) => { ctx.beginPath(); ctx.moveTo(x, y + sy * br); ctx.lineTo(x, y); ctx.lineTo(x + sx * br, y); ctx.stroke(); });
    ctx.textAlign = 'left'; ctx.fillText('START', 22, 36); ctx.textAlign = 'right'; ctx.fillText('OP', w - 22, H - 36);
    // circle + crosshair
    ctx.beginPath(); ctx.arc(cx, cy, Rr, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - Rr * 1.2, cy); ctx.lineTo(cx + Rr * 1.2, cy); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy - Rr * 0.58, 5, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx - 12, cy - Rr * 0.58); ctx.lineTo(cx + 12, cy - Rr * 0.58); ctx.moveTo(cx, cy - Rr * 0.58 - 12); ctx.lineTo(cx, cy - Rr * 0.58 + 12); ctx.stroke();
    ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(cx - 9, cy - Rr * 0.3); ctx.lineTo(cx + 9, cy - Rr * 0.3); ctx.lineTo(cx, cy - Rr * 0.3 + 12); ctx.closePath(); ctx.fill();
    // arrow top-right
    ctx.beginPath(); ctx.moveTo(w - 30, 44); ctx.lineTo(w - 30, 74); ctx.lineTo(w - 70, 74); ctx.stroke(); ctx.beginPath(); ctx.moveTo(w - 70, 74); ctx.lineTo(w - 60, 68); ctx.lineTo(w - 60, 80); ctx.closePath(); ctx.fill();
    // tick ruler = the listening clock (24 hours)
    const clock = R ? R['12m'].clock : null; const max = clock ? d3.max(clock) : 1;
    const rx = Rr * 0.72, ry = cy + Rr * 0.3; ruler = { x0: cx - rx, x1: cx + rx, y: ry };
    for (let h = 0; h < 24; h++) { const x = cx - rx + (2 * rx) * (h / 23); const len = clock ? 8 + 18 * clock[h] / max : 10; ctx.strokeStyle = h === hour ? acc : ink; ctx.lineWidth = h === hour ? 2 : 1; ctx.beginPath(); ctx.moveTo(x, ry - len / 2); ctx.lineTo(x, ry + len / 2); ctx.stroke(); }
    ctx.strokeStyle = ink; ctx.lineWidth = 1;
    // focus box: the top artist at this hour
    const ca = v && v.clock_artists && v.clock_artists['12m'] ? v.clock_artists['12m'][hour] : null;
    const name = ca && ca.artists[0] ? ca.artists[0][0].toUpperCase() : 'FOCUS';
    ctx.font = '400 11px "Anacute", "Gail Rock", monospace'; const tw = Math.min(w * 0.6, ctx.measureText(name).width + 24);
    ctx.fillStyle = M.ground(); ctx.fillRect(cx - tw / 2, cy - 12, tw, 24); ctx.strokeRect(cx - tw / 2, cy - 12, tw, 24);
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.fillText(name.length > 26 ? name.slice(0, 25) + '…' : name, cx, cy);
    ctx.textAlign = 'left'; ctx.fillStyle = mut; ctx.fillText(`${hour % 12 || 12}${hour < 12 ? 'A' : 'P'} · ${hour === new Date().getHours() ? 'WHAT USUALLY PLAYS NOW' : 'WHAT USUALLY PLAYS'}`, 22, H - 36);
  });

  // right now, stacked huge like a work index
  dash.draw('n-stack', (box) => {
    box.replaceChildren();
    const a = window.AOTD && AOTD.current(); const wm = window.WLMODEL; const mo = M.get('moments'); const b = window.BK && BK();
    const rd = b ? b.books.filter((x) => x.shelf === 'currently-reading') : [];
    const wk = M.ok('wk_workouts') ? dash.data('wk_workouts').data[0] : null;
    const rows = [
      ['Reading', rd.map((x) => x.title).join(' · ') || null, 'books', M.series(3)],
      ['Watching', wm && wm.status === 'ok' ? wm.list.filter((w) => w.list === 'Watching').map((w) => w.title).join(' · ') : null, 'watch', M.series(2)],
      ['Album today', a ? `${a.album} — ${a.artist}` : null, 'daily', M.accent()],
      ['Last played', mo && mo.recent[0] ? `${mo.recent[0].t} — ${mo.recent[0].a}` : null, 'music', M.ink()],
      ['Last workout', wk ? `${wk.activity_name} · ${wk.top_artist || (wk.watched ? 'watched ' + wk.watched : 'quiet')}` : null, 'training', M.series(1)],
    ];
    rows.forEach(([label, text, tab, col]) => { if (!text) return; const li = el('li'); const sw = el('i'); sw.style.background = col; const bb = el('b'); const bt = el('button', '', text); bt.type = 'button'; bt.addEventListener('click', () => { dash.setParams({ tab }); dash.setLink(tab); }); bb.append(bt); li.append(sw, bb, el('span', 'mx-label', label)); box.append(li); });
  });

  // footer follows the open section
  dash.onData(() => {
    const tab = P().tab || 'index'; const i = Math.max(0, SECTIONS.findIndex((s) => s[0] === tab));
    document.querySelectorAll('[data-draw="foot-n"]').forEach((n) => { n.textContent = `${String(i + 1).padStart(2, '0')}/${SECTIONS.length}`; });
    document.querySelectorAll('[data-draw="foot-name"]').forEach((n) => { n.textContent = SECTIONS[i][1]; });
    const hd = dash.data('headline');
    document.querySelectorAll('[data-draw="foot-date"]').forEach((n) => { n.textContent = `${TODAY.replace(/-/g, '.')}${hd.status === 'ok' ? ` — ${fmt(Math.round(+hd.data[0].hours))} H LOGGED` : ''}`; });
  });
})();
