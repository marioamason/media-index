/* Studio: social cards, carousels and print posters drawn on canvas in the Mari design system. */
(() => {
  const { el, fmt } = M;
  const P = () => dash.params();
  const PAL = {
    warm: ['Warm black', '#110F0D', '#1D1A17', '#F2EFE9', '#9C978F', '#FF4A1C', '#2E2B27'],
    oak: ['Pale oak', '#DDD9CE', '#E9E6DE', '#1A1714', '#5C564D', '#C2340C', '#C9C4B7'],
    olive: ['Black olive', '#3B3C36', '#45463F', '#F1F1E6', '#B9BCA3', '#FF7A45', '#55574E'],
    navy: ['Charcoal blue', '#202833', '#2A3340', '#EAE0C8', '#A9A491', '#FF7A45', '#353F4C'],
    khaki: ['Swiss khaki', '#BBAF97', '#C7BCA6', '#141414', '#3E392F', '#141414', '#A89C84'],
    volt: ['Volt', '#0A0A0A', '#161616', '#FFFFFF', '#9A9A9A', '#D9FF00', '#262626'],
    pine: ['Deep pine', '#20383C', '#2A444A', '#F1E3C2', '#C4B97A', '#E9A752', '#334D52'],
    cherry: ['Cotton and cherry', '#EDEBDD', '#E2DFCF', '#1B1717', '#5A5250', '#810100', '#D6D3C4'],
    styx: ['River Styx', '#13191F', '#1E252C', '#EFE6D6', '#CA9C68', '#CA9C68', '#2A3138'],
    paprika: ['Paprika', '#F5E2CE', '#EED3B8', '#2E140D', '#6B3A26', '#B53324', '#E5CDB4'],
    agenda: ['Agenda yellow', '#FFC000', '#FFFFFF', '#0A0A0A', '#4A3B00', '#0A0A0A', '#E0A900'],
    cobalt: ['Cobalt', '#FFFFFF', '#F2F4FF', '#1E40FF', '#4B63E0', '#1E40FF', '#D5DCFF'],
    poster: ['Red poster', '#FF2B1C', '#E8241A', '#0A0A0A', '#5C0E08', '#F5F1EA', '#D8231A'],
    ink: ['Labels black', '#0A0A0A', '#141414', '#EDEAE4', '#8E8A84', '#FF4A1C', '#222222'],
  };
  const pal = (id) => { const p = PAL[id] || PAL.warm; return { id, name: p[0], ground: p[1], raised: p[2], ink: p[3], muted: p[4], accent: p[5], dim: p[6], line: p[6], onAccent: p[1], disc: p[2] }; };
  const SIZES = { '4x5': [1080, 1350, 'Instagram 4:5'], '9x16': [1080, 1920, 'TikTok 9:16'], poster: [3600, 4800, 'Poster 12×16 in at 300 dpi'], square: [1080, 1080, 'Square'] };
  const HANDLE = 'Mari Index';

  // ---------------- drawing kit ----------------
  function kit(ctx, Wpx, Hpx, t) {
    const s = Wpx / 1080, W = 1080, H = Hpx / s;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    const K = {
      ctx, s, W, H, t, m: 56, hits: [],
      hit(key, x, y, w, h, tip) { if (key != null) K.hits.push({ key: String(key), x, y, w, h, tip }); },
      font: (size, family = 'NHG Display', weight = 400, style = '') => `${style} ${weight} ${size}px "${family}", "Helvetica Neue", Arial, sans-serif`,
      text(str, x, y, { size = 24, family = 'NHG Display', weight = 400, color = K.t.ink, align = 'left', base = 'alphabetic', ls = 0, style = '' } = {}) {
        ctx.font = K.font(size, family, weight, style); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
        if ('letterSpacing' in ctx) ctx.letterSpacing = ls ? `${ls}px` : '0px';
        ctx.fillText(String(str), x, y);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      },
      width(str, size, family = 'NHG Display', weight = 400) { ctx.font = K.font(size, family, weight); return ctx.measureText(String(str)).width; },
      fit(str, maxW, family = 'NHG Display', weight = 900, max = 300, min = 20) { let sz = max; while (sz > min && K.width(str, sz, family, weight) > maxW) sz -= 2; return sz; },
      wrap(str, maxW, size, family = 'NHG Display', weight = 400, maxLines = 3) {
        const words = String(str).split(/\s+/); const lines = []; let cur = '';
        words.forEach((w) => { const t2 = cur ? cur + ' ' + w : w; if (K.width(t2, size, family, weight) > maxW && cur) { lines.push(cur); cur = w; } else cur = t2; });
        if (cur) lines.push(cur);
        if (lines.length > maxLines) { const keep = lines.slice(0, maxLines); let last = keep[maxLines - 1]; while (K.width(last + '…', size, family, weight) > maxW && last.length) last = last.slice(0, -1); keep[maxLines - 1] = last + '…'; return keep; }
        return lines;
      },
      clip(str, maxW, size, family = 'NHG Display', weight = 400) { let x = String(str); if (K.width(x, size, family, weight) <= maxW) return x; while (x.length && K.width(x + '…', size, family, weight) > maxW) x = x.slice(0, -1); return x + '…'; },
      label(str, x, y, align = 'left', color = K.t.muted, size = 20) { K.text(String(str).toUpperCase(), x, y, { size, family: 'Gail Rock', weight: 400, color, align, ls: size * 0.08 }); },
      typed(str, x, y, { size = 24, weight = 400, color = K.t.ink, align = 'left' } = {}) { K.text(str, x, y, { size, family: 'Gail Rock', weight, color, align }); },
      rule(x1, y, x2, color = K.t.line, w = 2) { ctx.fillStyle = color; ctx.fillRect(x1, y, x2 - x1, w); },
      dot(x, y, r = 10, color = K.t.accent) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); },
      ground() { ctx.fillStyle = K.t.ground; ctx.fillRect(0, 0, W, H); },
      corners(tl, tr, br) { K.label(tl, K.m, K.m + 14); K.label(tr, W - K.m, K.m + 14, 'right'); K.label(HANDLE, K.m, H - K.m); K.label(br, W - K.m, H - K.m, 'right'); },
      image(img, x, y, w, h, { op = 'source-over', alpha = 1, cover = true } = {}) {
        if (!img) return; ctx.save(); ctx.globalCompositeOperation = op; ctx.globalAlpha = alpha;
        const sc = cover ? Math.max(w / img.width, h / img.height) : Math.min(w / img.width, h / img.height);
        const iw = img.width * sc, ih = img.height * sc; ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); ctx.restore();
      },
      scrim(alpha) { ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = K.t.ground; ctx.fillRect(0, 0, W, H); ctx.restore(); },
      dark: () => d3.hsl(K.t.ground).l < 0.5,
      async finish() { const g = await M.img('grain'); if (g) K.image(g, 0, 0, W, H, { op: K.dark() ? 'screen' : 'multiply', alpha: K.dark() ? 0.22 : 0.08 }); },
      stat(v, x, y, size, unit) { K.text(v, x, y, { size, weight: 300, ls: -size * 0.03 }); if (unit) K.text(unit, x + K.width(v, size, 'NHG Display', 300) + 8, y - size * 0.62, { size: size * 0.22, family: 'Gail Rock', color: K.t.muted }); },
    };
    return K;
  }

  // ---------------- data helpers ----------------
  const rangesOpt = () => [['4w', 'Last 4 weeks'], ['6m', 'Last 6 months'], ['12m', 'Last 12 months'], ['life', 'Lifetime']];
  const topArtistsOpt = () => { const A = M.ok('artists') ? dash.raw('artists') : {}; return Object.keys(A).filter((a) => A[a].rank).sort((a, b) => A[a].rank - A[b].rank).slice(0, 80).map((a) => [a, `#${A[a].rank} ${a}`]); };
  const runsOpt = () => (M.ok('wk_workouts') ? dash.data('wk_workouts').data.filter((w) => w.cat === 'Run' && +w.tracks > 0).slice(0, 80).map((w) => [w.activity_id, `${w.date} · ${w.activity_name}`]) : []);
  const sportsOpt = () => (M.ok('wk_sport_kpi') ? dash.data('wk_sport_kpi').data.filter((r) => +r.plays > 0).map((r) => [r.cat, r.cat]) : [['Run', 'Run']]);
  const monthsOpt = () => (window.MXH ? MXH.allMonths().slice(0, 36).map((m) => [m, M.monLong(m)]) : []);
  const milesOpt = () => { const m = M.get('moments'); return m ? m.milestones.filter((x) => x.kind !== 'first').map((x, i) => [String(i), x.kind === 'play' ? (x.n === 1 ? 'First play ever' : `Play #${fmt(x.n)}`) : `Hour ${fmt(x.n)} of music`]) : []; };
  const watchedOpt = () => { const m = window.WLMODEL; return m && m.status === 'ok' ? m.watched.filter((w) => w.status === 'Finished' && w.rating != null).sort((a, z) => (z.date || '').localeCompare(a.date || '')).slice(0, 60).map((w) => [w.id, `${w.title} · ${w.rating}/10`]) : []; };
  const yearsOpt = () => { const m = M.get('moments'); return m ? Object.keys(m.years).sort().reverse().map((y) => [y, y]) : []; };
  const mediumOpt = () => [['music', 'Music'], ['tv', 'Apple TV'], ['books', 'Books'], ['watch', 'Watch log']];
  const bookYearsOpt = () => { const b = window.BK && BK(); return b ? [...new Set(b.books.filter((x) => x.date_read).map((x) => x.date_read.slice(0, 4)))].sort().reverse().map((y) => [y, y]) : []; };
  const colorFor = (keys, t) => { const S = [t.accent, t.ink, t.muted, '#E9A752', '#7F95F0', '#B9BCA3', '#D9FF00', '#CA9C68']; const m = new Map(keys.slice(0, 8).map((k, i) => [k, S[i]])); return (k) => m.get(k) || t.dim; };

  // ---------------- templates ----------------
  const T = [];
  const def = (o) => T.push(o);

  def({ id: 'recap', name: 'Listening recap', group: 'Social', sizes: ['4x5', '9x16'], pal: 'warm',
    controls: [['range', 'Range', rangesOpt, '6m']],
    async render(K, o) {
      const R = M.get('ranges'); if (!R) return; const r = R[o.range];
      K.ground(); K.corners('Listening recap', `${r.from.replace(/-/g, '.')} – ${r.to.replace(/-/g, '.')}`, 'Media Index');
      const top = K.H > 1500 ? 300 : 150;
      K.text(r.label.replace('Last ', ''), K.m, top, { size: 64, weight: 700, ls: -1 });
      K.text('on repeat.', K.m, top + 66, { size: 64, weight: 700, color: K.t.muted, ls: -1 });
      K.stat(fmt(r.totals.mins), K.m - 6, top + 290, 210, 'MIN');
      K.label(`${fmt(r.totals.plays)} plays · ${fmt(r.totals.artists)} artists · ${fmt(r.totals.songs)} songs`, K.m, top + 330);
      const y0 = top + 420, colW = (K.W - K.m * 3) / 2;
      [['Top artists', r.artists.slice(0, 5).map((a) => [a.artist, `${fmt(a.plays)}`])], ['Top songs', r.tracks.slice(0, 5).map((a) => [a.track, `${fmt(a.plays)}`])]].forEach(([h, rows], c) => {
        const x = K.m + c * (colW + K.m); K.label(h, x, y0); K.rule(x, y0 + 16, x + colW);
        rows.forEach(([n, v], i) => { const y = y0 + 70 + i * 66; K.text(String(i + 1).padStart(2, '0'), x, y, { size: 22, family: 'Gail Rock', color: i ? K.t.muted : K.t.accent }); K.text(K.clip(n, colW - 140, 34, 'NHG Display', 500), x + 52, y, { size: 34, weight: 500 }); K.text(v, x + colW, y, { size: 22, family: 'Gail Rock', color: K.t.muted, align: 'right' }); });
      });
      K.dot(K.W - K.m - 10, top - 60, 12);
      await K.finish();
    } });

  def({ id: 'top5', name: 'Top 5 manifest', group: 'Social', sizes: ['4x5', '9x16'], pal: 'ink',
    controls: [['range', 'Range', rangesOpt, '12m'], ['kind', 'List', () => [['artists', 'Artists'], ['tracks', 'Songs'], ['albums', 'Albums']], 'artists']],
    async render(K, o) {
      const R = M.get('ranges'); if (!R) return; const r = R[o.range]; const rows = r[o.kind].slice(0, 5);
      K.ground(); K.corners(`Manifest · top 5 ${o.kind === 'tracks' ? 'songs' : o.kind}`, r.label, '01 / 01');
      const top = K.H > 1500 ? 320 : 170, step = (K.H - top - (K.H > 1500 ? 460 : 170)) / 5;
      rows.forEach((d, i) => {
        const y = top + i * step; const name = o.kind === 'artists' ? d.artist : o.kind === 'tracks' ? d.track : d.album;
        K.rule(K.m, y, K.W - K.m, K.t.ink, 2);
        K.label(`Item ${String(i + 1).padStart(3, '0')}`, K.m, y + 34, 'left', i ? K.t.muted : K.t.accent);
        K.label(`${fmt(d.plays)} plays / ${fmt(d.mins)} min`, K.W - K.m, y + 34, 'right');
        const sz = K.fit(name.toUpperCase(), K.W - K.m * 2, 'NHG Display', 900, 92, 30);
        K.text(name.toUpperCase(), K.m - 3, y + 34 + sz * 0.95, { size: sz, weight: 900, ls: -sz * 0.02 });
        if (o.kind !== 'artists') K.label(d.artist, K.m, y + 34 + sz * 0.95 + 34);
        if (d.prev && o.range !== 'life') K.label(d.prev > d.rank ? `▲ ${d.prev - d.rank}` : d.prev < d.rank ? `▼ ${d.rank - d.prev}` : '= hold', K.W - K.m, y + 34 + sz * 0.95, 'right');
      });
      K.rule(K.m, top + 5 * step, K.W - K.m, K.t.ink, 2);
      await K.finish();
    } });

  def({ id: 'artist', name: 'Artist spotlight', group: 'Social', sizes: ['4x5', '9x16'], pal: 'poster',
    controls: [['artist', 'Artist', topArtistsOpt, null]],
    async render(K, o) {
      const A = M.ok('artists') ? dash.raw('artists') : null; const a = A && A[o.artist]; if (!a) return;
      K.ground(); K.corners(`Artist file · #${a.rank}`, `Since ${a.first[0].slice(0, 4)}`, 'Media Index');
      const name = o.artist.toUpperCase(); const words = name.split(' ');
      const top = K.H > 1500 ? 300 : 150;
      let y = top; words.slice(0, 4).forEach((w) => { const sz = K.fit(w, K.W - K.m * 2, 'Druk', 900, 330, 80); y += sz * 0.9; K.text(w, K.m - 6, y, { size: sz, family: 'Druk', weight: 900 }); });
      const by = Math.max(y + 70, K.H - (K.H > 1500 ? 760 : 520));
      const cells = [['Plays', fmt(a.plays)], ['Hours', fmt(Math.round(a.mins / 60))], ['Songs', fmt(a.songs)], ['First play', a.first[0].replace(/-/g, '.')]];
      const cw = (K.W - K.m * 2) / 4;
      cells.forEach(([l, v], i) => { const x = K.m + i * cw; K.label(l, x, by, 'left', K.t.muted); K.text(v, x, by + 64, { size: 52, weight: 700 }); });
      K.rule(K.m, by + 96, K.W - K.m, K.t.ink, 3);
      K.label('Most played', K.m, by + 150);
      a.tracks.slice(0, 3).forEach(([t, p], i) => { K.text(K.clip(t, K.W - K.m * 2 - 160, 40, 'NHG Display', 700), K.m, by + 210 + i * 58, { size: 40, weight: 700 }); K.text(fmt(p), K.W - K.m, by + 210 + i * 58, { size: 26, family: 'Gail Rock', align: 'right' }); });
      ctx_square(K, K.W - K.m - 72, top - 100, 72);
      await K.finish();
    } });
  function ctx_square(K, x, y, s) { K.ctx.fillStyle = K.t.ink; K.ctx.fillRect(x, y, s, s); }

  def({ id: 'run', name: 'Run tracklist', group: 'Social', sizes: ['9x16', '4x5'], pal: 'warm',
    controls: [['run', 'Run', runsOpt, null]],
    async render(K, o) {
      if (!M.ok('wk_workouts', 'wk_plays')) return;
      const w = dash.data('wk_workouts').data.find((x) => x.activity_id === o.run); if (!w) return;
      const tr = dash.data('wk_plays').data.filter((p) => p.activity_id === o.run).sort((a, z) => +a.min_into_workout - +z.min_into_workout);
      K.ground(); K.image(await M.img('t-route'), 0, 0, K.W, K.H, { alpha: 1 }); K.scrim(0.55);
      const g = K.ctx.createLinearGradient(0, 0, 0, K.H * 0.6); g.addColorStop(0, K.t.ground); g.addColorStop(1, 'rgba(0,0,0,0)'); K.ctx.fillStyle = g; K.ctx.fillRect(0, 0, K.W, K.H * 0.6);
      K.corners('Run tracklist', w.date.replace(/-/g, '.'), `${tr.length} songs`);
      const top = K.H > 1500 ? 280 : 140;
      K.wrap(w.activity_name, K.W - K.m * 2, 54, 'NHG Display', 700, 2).forEach((l, i) => K.text(l, K.m, top + i * 58, { size: 54, weight: 700, ls: -1 }));
      const pace = +w.pace_min_mi; const ps = pace ? `${Math.floor(pace)}:${String(Math.round((pace % 1) * 60)).padStart(2, '0')}` : '—';
      const sy = top + 150;
      [['Miles', (+w.miles).toFixed(2)], ['Pace /mi', ps], ['Minutes', String(Math.round(+w.elapsed_sec / 60))], ['Music', w.music_pct + '%']].forEach(([l, v], i) => { const x = K.m + i * ((K.W - K.m * 2) / 4); K.label(l, x, sy); K.text(v, x, sy + 56, { size: 50, weight: 300 }); });
      const ly = sy + 120, rowH = K.H > 1500 ? 56 : 44, maxRows = Math.floor((K.H - ly - (K.H > 1500 ? 420 : 120)) / rowH);
      K.rule(K.m, ly, K.W - K.m, K.t.ink, 2);
      tr.slice(0, maxRows).forEach((p, i) => {
        const y = ly + 40 + i * rowH, m = +p.min_into_workout; const mm = `${m < 0 ? '-' : ''}${Math.floor(Math.abs(m))}'${String(Math.round((Math.abs(m) % 1) * 60)).padStart(2, '0')}`;
        const sk = p.skipped === '1';
        K.text(mm, K.m, y, { size: 20, family: 'Gail Rock', color: K.t.muted });
        K.text(K.clip(p.track, K.W * 0.48, 26, 'NHG Display', 500), K.m + 110, y, { size: 26, weight: 500, color: sk ? K.t.muted : K.t.ink });
        K.text(K.clip(p.artist, K.W * 0.28, 20, 'Gail Rock'), K.W - K.m, y, { size: 20, family: 'Gail Rock', color: K.t.muted, align: 'right' });
        if (sk) K.rule(K.m + 110, y - 9, K.m + 110 + Math.min(K.W * 0.48, K.width(p.track, 26, 'NHG Display', 500)), K.t.muted, 2);
      });
      if (tr.length > maxRows) K.label(`+ ${tr.length - maxRows} more`, K.m + 110, ly + 40 + maxRows * rowH);
      await K.finish();
    } });

  def({ id: 'sport', name: 'Training soundtrack', group: 'Social', sizes: ['4x5', '9x16'], pal: 'ink',
    controls: [['sport', 'Sport', sportsOpt, 'Run']],
    async render(K, o) {
      if (!M.ok('wk_sport_kpi', 'wk_sport_songs', 'wk_openers')) return;
      const k = dash.data('wk_sport_kpi').data.find((r) => r.cat === o.sport); if (!k) return;
      const songs = dash.data('wk_sport_songs').data.filter((r) => r.cat === o.sport).slice(0, 4);
      const op = dash.data('wk_openers').data.find((r) => r.cat === o.sport);
      K.ground();
      const obj = await M.img(o.sport === 'Lift' ? 'x-bell' : 'x-shoe');
      const ox = K.W * 0.38, oy = K.H > 1500 ? 380 : 210, ow = K.W * 0.56, oh = K.H * 0.42;
      K.image(obj, ox, oy, ow, oh, { op: 'screen', cover: false });
      K.ctx.strokeStyle = K.t.ink; K.ctx.lineWidth = 1.5; K.ctx.strokeRect(ox + ow * 0.18, oy + oh * 0.25, ow * 0.6, oh * 0.5);
      K.ctx.setLineDash([3, 6]); K.ctx.beginPath(); K.ctx.moveTo(ox + ow * 0.18, oy + oh * 0.5); K.ctx.lineTo(K.m + 300, oy + oh * 0.5); K.ctx.stroke(); K.ctx.setLineDash([]);
      K.corners(`Training soundtrack · ${o.sport}`, `${k.first.slice(0, 4)}–${k.last.slice(0, 4)}`, 'Media Index');
      const ly = oy + oh * 0.35;
      K.typed('object (1)', K.m, ly, { size: 22, color: K.t.muted }); K.typed(`${o.sport.toLowerCase()}.soundtrack`, K.m, ly + 32, { size: 22 }); K.typed(`${fmt(+k.workouts)} sessions logged`, K.m, ly + 64, { size: 22, color: K.t.muted });
      const by = oy + oh + 60;
      K.label('Go-to artist', K.m, by); const an = K.fit(k.top_artist.toUpperCase(), K.W - K.m * 2, 'NHG Display', 900, 110, 40); K.text(k.top_artist.toUpperCase(), K.m - 4, by + an, { size: an, weight: 900, ls: -an * 0.02 });
      const sy = by + an + 70;
      [['Soundtracked', k.soundtracked_pct + '%'], ['Music hours', fmt(+k.music_hours)], ['Skip rate', (+k.skip_rate).toFixed(0) + '%']].forEach(([l, v], i) => { const x = K.m + i * ((K.W - K.m * 2) / 3); K.label(l, x, sy); K.text(v, x, sy + 64, { size: 60, weight: 300, color: i === 2 ? K.t.accent : K.t.ink }); });
      const ty = sy + 130; K.rule(K.m, ty, K.W - K.m);
      songs.forEach((s, i) => { const y = ty + 50 + i * 46; K.typed(String(i + 1).padStart(2, '0'), K.m, y, { size: 22, color: K.t.muted }); K.text(K.clip(`${s.track} — ${s.artist}`, K.W - K.m * 2 - 180, 28, 'NHG Display', 500), K.m + 56, y, { size: 28, weight: 500 }); K.typed(`${s.plays}×`, K.W - K.m, y, { size: 22, color: K.t.muted, align: 'right' }); });
      if (op && K.H > 1500) K.label(`Usual opener: ${op.track}`, K.m, ty + 50 + 4 * 46 + 20);
      const dust = await M.img('dust'); K.image(dust, 0, 0, K.W, K.H, { op: 'screen', alpha: 0.4 });
      await K.finish();
    } });

  // ---- month in media carousel ----
  const SLIDES = ['Cover', 'Music', 'Watched', 'Read'];
  def({ id: 'month', name: 'Month in media', group: 'Carousel', sizes: ['4x5', '9x16'], pal: 'warm', slides: 4,
    controls: [['month', 'Month', monthsOpt, null], ['slide', 'Slide', () => SLIDES.map((s, i) => [String(i), `${String(i + 1).padStart(2, '0')} ${s}`]), '0']],
    async render(K, o) {
      if (!window.MXH || !o.month) return;
      const D = MXH.monthMedia(o.month); const mon = M.monLong(o.month); const i = +o.slide;
      K.ground(); K.corners(`Media roundup · ${SLIDES[i]}`, mon, `${String(i + 1).padStart(2, '0')} / 04`);
      const top = K.H > 1500 ? 320 : 170;
      if (i === 0) {
        const [mName, yr] = mon.split(' ');
        const sz = K.fit(mName.toUpperCase(), K.W - K.m * 2, 'NHG Display', 900, 240, 80);
        K.text(mName.toUpperCase(), K.m - 6, top + sz * 0.8, { size: sz, weight: 900, ls: -sz * 0.03 });
        K.text(yr, K.m, top + sz * 0.8 + 90, { size: 90, weight: 200, color: K.t.muted });
        K.text('In media.', K.m, top + sz * 0.8 + 190, { size: 64, family: 'PP Editorial New', style: 'italic' });
        const rows = [['Hours of music', D.music ? fmt(Math.round(D.music.mins / 60)) : '0'], ['Songs played', D.music ? fmt(D.music.plays) : '0'], ['Titles finished', String(D.watched.length)], ['Books read', String(D.books.length)]];
        const y0 = K.H - (K.H > 1500 ? 820 : 520);
        rows.forEach(([l, v], j) => { const y = y0 + j * 86; K.rule(K.m, y, K.W - K.m); K.label(l, K.m, y + 52); K.text(v, K.W - K.m, y + 60, { size: 60, weight: 300, align: 'right' }); });
        K.dot(K.m + K.width(mName.toUpperCase(), sz, 'NHG Display', 900) + 26, top + sz * 0.8 - 14, 14);
      } else {
        const heads = { 1: ['Music', 'on repeat.'], 2: ['Watched', 'and rated.'], 3: ['Read', 'and rated.'] }[i];
        K.text(heads[0], K.m, top, { size: 72, weight: 700, ls: -1 }); K.text(heads[1], K.m, top + 74, { size: 72, weight: 700, color: K.t.muted, ls: -1 });
        let rows = [];
        if (i === 1 && D.music) rows = [...D.music.albums.map(([a, ar, n]) => ['Album', a, ar, `${n} plays`]), ...D.music.tracks.slice(0, 4).map(([t, a, n]) => ['Song', t, a, `${n}×`])];
        if (i === 2) rows = D.watched.slice(0, 7).map((w) => [w.kind, w.title, w.platform, w.rating != null ? `${w.rating}/10` : '']);
        if (i === 3) rows = D.books.slice(0, 7).map((b) => ['Book', b.title, b.author, b.rating ? `★ ${b.rating}` : '']);
        const y0 = top + 200, step = K.H > 1500 ? 128 : 112;
        if (!rows.length) K.text('Nothing logged this month.', K.m, y0 + 60, { size: 36, family: 'PP Editorial New', style: 'italic', color: K.t.muted });
        rows.slice(0, Math.floor((K.H - y0 - 160) / step)).forEach(([kind, a, b, v], j) => {
          const y = y0 + j * step; K.rule(K.m, y, K.W - K.m);
          K.label(kind, K.m, y + 40, 'left', j ? K.t.muted : K.t.accent); K.label(v, K.W - K.m, y + 40, 'right', K.t.ink);
          K.text(K.clip(a, K.W - K.m * 2, 44, 'NHG Display', 700), K.m, y + 88, { size: 44, weight: 700 });
          K.text(K.clip(b, K.W - K.m * 2, 24, 'PP Editorial New'), K.m, y + 88 + 34 - (K.H > 1500 ? 0 : 8), { size: 24, family: 'PP Editorial New', style: 'italic', color: K.t.muted });
        });
      }
      await K.finish();
    } });

  def({ id: 'books', name: 'Best and worst book', group: 'Social', sizes: ['4x5', '9x16'], pal: 'cherry',
    controls: [['month', 'Month', () => monthsOpt().filter(([m]) => window.BK && BK() && BK().books.some((b) => b.shelf === 'read' && (b.date_read || '').startsWith(m) && b.rating > 0)), null]],
    async render(K, o) {
      const b = window.BK && BK(); if (!b || !o.month) return;
      const list = b.books.filter((x) => x.shelf === 'read' && (x.date_read || '').startsWith(o.month) && x.rating > 0).sort((a, z) => z.rating - a.rating);
      K.ground(); K.corners('Not a book club', M.monLong(o.month), `${list.length} read`);
      const top = K.H > 1500 ? 330 : 190;
      K.text('Not a Book Club', K.W / 2, top, { size: 92, family: 'Crowveil', align: 'center' });
      K.text(M.monLong(o.month), K.W / 2, top + 60, { size: 34, family: 'Thornville', align: 'center', color: K.t.muted });
      const half = (K.H - top - 260) / 2;
      [['Best', list[0]], ['Worst', list.length > 1 ? list[list.length - 1] : null]].forEach(([h, x], i) => {
        const y = top + 150 + i * half; K.rule(K.m, y, K.W - K.m, K.t.ink, 2);
        K.typed(h.toLowerCase() + ' of the month ....................', K.m, y + 50, { size: 24, color: i ? K.t.muted : K.t.accent });
        if (!x) { K.text('Only one rated book.', K.m, y + 130, { size: 36, family: 'Thornville', color: K.t.muted }); return; }
        const lines = K.wrap(x.title, K.W - K.m * 2, 70, 'NHG Display', 700, 2);
        lines.forEach((l, j) => K.text(l, K.m, y + 130 + j * 72, { size: 70, weight: 700, ls: -1 }));
        const ly = y + 130 + lines.length * 72;
        K.text(x.author, K.m, ly + 6, { size: 34, family: 'Thornville', color: K.t.muted });
        K.typed(`rating ......... ★ ${x.rating}`, K.m, ly + 60, { size: 24 }); K.typed(`pages .......... ${x.pages || '?'}`, K.m, ly + 92, { size: 24 });
      });
      K.dot(K.W - K.m - 12, top - 30, 12);
      await K.finish();
    } });

  def({ id: 'watch', name: 'Watch card', group: 'Social', sizes: ['4x5', '9x16'], pal: 'cherry',
    controls: [['title', 'Title', watchedOpt, null]],
    async render(K, o) {
      const m = window.WLMODEL; const w = m && m.status === 'ok' && m.watched.find((x) => x.id === o.title); if (!w) return;
      K.ground(); const paper = await M.img('paper'); K.image(paper, 0, 0, K.W, K.H);
      const t = { ...K.t, ink: '#141210', muted: '#5A5250' }; K.t = t;
      K.corners(`Watch log · ${w.kind}`, (w.date || '').replace(/-/g, '.'), w.platform);
      const top = K.H > 1500 ? 340 : 200;
      const lines = K.wrap(w.title.toUpperCase(), K.W - K.m * 2, 120, 'NHG Display', 900, 3);
      const sz = Math.min(...lines.map((l) => K.fit(l, K.W - K.m * 2, 'NHG Display', 900, 150, 60)));
      lines.forEach((l, i) => K.text(l, K.m - 4, top + sz * 0.85 + i * sz * 0.92, { size: sz, weight: 900, color: t.ink, ls: -sz * 0.03 }));
      const y = top + sz * 0.85 + lines.length * sz * 0.92 + 30;
      K.text(`${w.kind}${w.genres ? ', ' + w.genres.split(', ').slice(0, 2).join(' and ').toLowerCase() : ''}.`, K.m, y, { size: 44, family: 'PP Editorial New', style: 'italic', color: t.muted });
      const ry = K.H - (K.H > 1500 ? 720 : 470);
      K.label('My rating', K.m, ry, 'left', t.muted); const r = String(w.rating);
      K.text(r, K.m - 10, ry + 250, { size: 300, weight: 300, color: t.ink, ls: -10 }); K.text('/10', K.m + K.width(r, 300, 'NHG Display', 300) + 4, ry + 250, { size: 70, family: 'Gail Rock', color: t.muted });
      K.dot(K.W - K.m - 20, ry + 180, 20, '#FF4A1C');
      [['runtime', w.minutes ? `${Math.round(w.minutes / 60 * 10) / 10} h` : '—'], ['platform', w.platform || '—'], ['finished', M.day(w.date)]].forEach(([l, v], i) => K.typed(`${l} ${'.'.repeat(Math.max(3, 18 - l.length))} ${v}`, K.m, ry + 320 + i * 34, { size: 24, color: t.ink }));
    } });

  def({ id: 'earned', name: 'EARNED milestone', group: 'Social', sizes: ['4x5', '9x16'], pal: 'ink', fixedPal: true,
    controls: [['mile', 'Milestone', milesOpt, null]],
    async render(K, o) {
      const mo = M.get('moments'); if (!mo) return; const list = mo.milestones.filter((x) => x.kind !== 'first'); const x = list[+o.mile || 0]; if (!x) return;
      K.t = { ...K.t, ground: '#0A0A0A', ink: '#EDEAE4', muted: '#8E8A84', accent: '#FF4A1C', line: '#222' };
      K.ground(); K.corners('Earned', x.date.replace(/-/g, '.'), 'Media Index');
      const sz = K.fit('EARNED', K.W - K.m * 2, 'Nohemi', 900, 300, 80);
      const cy = K.H / 2 - 120;
      K.text('EARNED', K.m - 6, cy, { size: sz, family: 'Nohemi', weight: 900, ls: -sz * 0.02 });
      K.dot(K.m + K.width('EARNED', sz, 'Nohemi', 900) + 20, cy - 16, 18);
      const num = x.kind === 'play' ? fmt(x.n) : fmt(x.n);
      K.text(num, K.m - 6, cy + 260, { size: 220, weight: 300, ls: -8 });
      K.label(`${x.kind === 'play' ? (x.n === 1 ? 'First play' : 'Plays') : 'Hours of music'} · ${M.day(x.date)}`, K.m, cy + 320, 'left', K.t.ink);
      K.label(`${x.track} — ${x.artist}`, K.m, cy + 360);
      await K.finish();
    } });

  // ---------------- posters ----------------
  const posterHead = (K, title, sub, right) => {
    const sz = K.fit(title.toUpperCase(), K.W - K.m * 2, 'NHG Display', 900, 150, 50);
    K.text(title.toUpperCase(), K.m - 4, K.m + 60 + sz * 0.8, { size: sz, weight: 900, ls: -sz * 0.03 });
    K.text(sub, K.m, K.m + 60 + sz * 0.8 + 50, { size: 36, family: 'PP Editorial New', style: 'italic', color: K.t.muted });
    K.label('Media Index', K.m, K.m + 14); K.label(right, K.W - K.m, K.m + 14, 'right'); K.label(HANDLE, K.m, K.H - K.m);
    return K.m + 60 + sz * 0.8 + 90;
  };
  const legend = (K, keys, colorOf, y) => { let x = K.m; keys.forEach((k) => { const w = K.width(k.toUpperCase(), 16, 'Gail Rock') + 50; if (x + w > K.W - K.m) { x = K.m; y += 34; } K.ctx.fillStyle = colorOf(k); K.ctx.fillRect(x, y - 14, 16, 16); K.label(k, x + 24, y, 'left', K.t.ink, 16); x += w; }); return y; };
  const MED = { music: 'Music', tv: 'Apple TV', books: 'Books', watch: 'Watch log' };

  const FORM_LINE = { barcode: 'one bar per day, printed like a label.', sleeve: 'as the back of the sleeve, every year a track.', punch: 'punched as a card, a spoke per week, a ring per year.' };
  def({ id: 'p-record', name: 'Poster · The Record', group: 'Poster', sizes: ['poster', '4x5', '9x16'], pal: 'warm', motion: 5000,
    controls: [['medium', 'Medium', mediumOpt, 'music'], ['form', 'Form', () => (window.MXREC && MXREC.FORMS) || [['barcode', 'Barcode']], 'barcode']],
    async render(K, o) {
      const R = window.MXREC && MXREC.recordRows(o.medium); if (!R || !R.rows.length) return;
      K.ground();
      const keys = MXREC.topKeys(R.rows); const col = colorFor(keys, K.t);
      const days = R.rows.map((r) => [r[0], r[1], r[2]]); const N = Math.round((Date.parse(days[days.length - 1][0] + 'T00:00:00Z') - Date.parse(days[0][0] + 'T00:00:00Z')) / 864e5) + 1;
      const limit = o.t == null ? Infinity : Math.round(M.ease(o.t) * N);
      const y0 = posterHead(K, 'The Record', `Every day of ${MED[o.medium].toLowerCase()}, ${FORM_LINE[o.form] || FORM_LINE.barcode}`, `${days[0][0].slice(0, 4)}–${days[days.length - 1][0].slice(0, 4)}`);
      const fm = o.form || 'barcode'; const bx = K.m, bw = K.W - K.m * 2, by = y0 + 20, bh = K.H - y0 - 260;
      const sc = K.W / 1080; const fo = { limit, font: Math.round(16 * sc), mediumName: MED[o.medium] };
      MXREC.drawForm(K.ctx, fm, bx, by, bw, bh, days, col, K.t, R, fo);
      legend(K, keys.slice(0, 8), col, K.H - K.m - 110);
      K.label(`Colour: ${R.what}. ${fm === 'barcode' ? 'Height' : 'Size'}: ${R.unit}.`, K.W - K.m, K.H - K.m, 'right');
      await K.finish();
    } });

  def({ id: 'p-pulse', name: 'Poster · Pulse', group: 'Poster', sizes: ['poster', '4x5', '9x16'], pal: 'ink', motion: 4000,
    controls: [['medium', 'Medium', mediumOpt, 'music']],
    async render(K, o) {
      const rows = window.MXREC && MXREC.pulseRows(o.medium); if (!rows) return;
      K.ground();
      const y0 = posterHead(K, 'Pulse', `${MED[o.medium]}, week by week, one line per year.`, `${rows[0].label}–${rows[rows.length - 1].label}`);
      K.ctx.save(); if (o.t != null) { K.ctx.beginPath(); K.ctx.rect(0, 0, K.m + 80 + (K.W - K.m - 80) * M.ease(o.t), K.H); K.ctx.clip(); }
      V.pulse(K.ctx, K.m, y0, K.W - K.m * 2, K.H - y0 - 120, rows, K.t, { font: 16 });
      K.ctx.restore();
      K.label('Jan → Dec', K.W - K.m, K.H - K.m, 'right');
      await K.finish();
    } });

  def({ id: 'p-eras', name: 'Poster · Eras', group: 'Poster', sizes: ['poster', '4x5', '9x16'], pal: 'navy', motion: 4000,
    controls: [['medium', 'Medium', mediumOpt, 'music']],
    async render(K, o) {
      const E = window.MXREC && MXREC.erasData(o.medium); if (!E) return;
      K.ground();
      const y0 = posterHead(K, 'Eras', `Who ran my ${MED[o.medium].toLowerCase()}, and when.`, `${E.cols[0].slice(0, 4)}–${E.cols[E.cols.length - 1].slice(0, 4)}`);
      const col = colorFor(E.keys, K.t);
      const keyColor = (k) => { const i = E.keys.indexOf(k); return i < 8 ? col(k) : (i % 2 ? K.t.dim : K.t.muted); };
      const h = K.H - y0 - 300;
      const grow = o.t == null ? 1 : Math.max(0.02, M.ease(o.t));
      const S = V.stream(K.ctx, K.m, y0 + 20, K.W - K.m * 2, h, E.cols, E.keys, (c, k) => E.val(c, k) * grow, keyColor, K.t);
      let last = -99; E.cols.forEach((c, i) => { const x = S.xs(i); if ((c.endsWith('-01') || c.endsWith('Q1')) && x - last > 80) { K.label(c.slice(0, 4), x, y0 + h + 60, 'center'); last = x; } });
      legend(K, E.keys, keyColor, y0 + h + 120);
      await K.finish();
    } });

  def({ id: 'p-const', name: 'Poster · Constellation', group: 'Poster', sizes: ['poster', '4x5', 'square'], pal: 'warm',
    controls: [['medium', 'Medium', () => mediumOpt().filter(([v]) => v !== 'tv'), 'music']],
    async render(K, o) {
      const C = window.MXREC && MXREC.constData(o.medium); if (!C) return;
      K.ground();
      const y0 = posterHead(K, 'Constellation', o.medium === 'music' ? 'Artists I play in the same sitting.' : o.medium === 'books' ? 'What I read, and who wrote it.' : 'Genres that share a title.', MED[o.medium]);
      const w = K.W - K.m * 2, h = K.H - y0 - 200;
      const L = V.layout(C.nodes, C.edges, w, h);
      const gk = MXREC.topKeys(C.nodes.map((n) => [0, n.mins, n.genre]));
      const col = colorFor(gk, K.t);
      V.constellation(K.ctx, K.m, y0, w, h, L, col, K.t, { labels: 30, font: 18 });
      legend(K, gk.slice(0, 8), col, K.H - 140);
      await K.finish();
    } });

  def({ id: 'p-year', name: 'Poster · Year in music', group: 'Poster', sizes: ['poster', '4x5', '9x16'], pal: 'khaki',
    controls: [['year', 'Year', yearsOpt, null]],
    async render(K, o) {
      const mo = M.get('moments'); const Y = mo && mo.years[o.year]; if (!Y) return;
      K.ground();
      const sz = K.fit(o.year, K.W - K.m * 2, 'NHG Display', 900, 520, 120);
      K.text(o.year, K.m - 12, K.m + 40 + sz * 0.78, { size: sz, weight: 900, ls: -sz * 0.05 });
      K.label('A year in music', K.m, K.m + 14); K.label('Media Index', K.W - K.m, K.m + 14, 'right'); K.label(HANDLE, K.m, K.H - K.m);
      let y = K.m + 70 + sz * 0.78;
      const cells = [['Hours', fmt(Math.round(Y.mins / 60))], ['Plays', fmt(Y.plays)], ['#1 artist', Y.artists[0] ? Y.artists[0][0] : '—'], ['#1 song', Y.tracks[0] ? Y.tracks[0][0] : '—']];
      const cw = (K.W - K.m * 2) / 4;
      K.rule(K.m, y, K.W - K.m, K.t.ink, 3);
      cells.forEach(([l, v], i) => { const x = K.m + i * cw; K.label(l, x, y + 40); K.wrap(v, cw - 20, 40, 'NHG Display', 700, 2).forEach((ln, j) => K.text(ln, x, y + 96 + j * 44, { size: 40, weight: 700 })); });
      y += 220; K.rule(K.m, y, K.W - K.m, K.t.ink, 3);
      const half = (K.W - K.m * 3) / 2, rowH = Math.min(58, (K.H - y - 160) / 10.5);
      [['Artists', Y.artists.slice(0, 10).map((a) => [a[0], fmt(a[1])])], ['Songs', Y.tracks.slice(0, 10).map((t) => [t[0], fmt(t[2])])]].forEach(([h, rows], c) => {
        const x = K.m + c * (half + K.m); K.label(h, x, y + 44);
        rows.forEach(([n, v], i) => { const yy = y + 100 + i * rowH; K.text(String(i + 1).padStart(2, '0'), x, yy, { size: rowH * 0.42, family: 'Gail Rock', color: K.t.muted }); K.text(K.clip(n, half - 140, rowH * 0.56, 'NHG Display', 500), x + rowH * 1.1, yy, { size: rowH * 0.56, weight: 500 }); K.text(v, x + half, yy, { size: rowH * 0.4, family: 'Gail Rock', color: K.t.muted, align: 'right' }); });
      });
      await K.finish();
    } });

  def({ id: 'p-shelf', name: 'Poster · The shelf', group: 'Poster', sizes: ['poster', '4x5', '9x16'], pal: 'cherry',
    controls: [['year', 'Year', bookYearsOpt, null]],
    async render(K, o) {
      const b = window.BK && BK(); if (!b) return;
      const list = b.books.filter((x) => x.shelf === 'read' && (x.date_read || '').startsWith(o.year)).sort((a, z) => a.date_read.localeCompare(z.date_read));
      K.ground();
      const y0 = posterHead(K, `${o.year} shelf`, `${list.length} books, ${fmt(d3.sum(list, (x) => x.pages || 0))} pages, in the order I read them.`, 'Not a book club');
      const gk = d3.rollups(list, (v) => v.length, (x) => x.genre || 'Untagged').sort((a, z) => z[1] - a[1]).map((x) => x[0]);
      const S = [K.t.accent, K.t.ink, K.t.muted, '#6B3A26', '#1E40FF', '#C4B97A', '#3E392F', '#B53324'];
      const col = (g) => S[gk.indexOf(g) % S.length];
      const avail = K.W - K.m * 2; const totalW = d3.sum(list, (x) => Math.max(18, (x.pages || 300) / 9));
      const rows = Math.max(1, Math.ceil(totalW / avail)); const shelfH = (K.H - y0 - 260) / rows;
      let x = K.m, row = 0;
      list.forEach((bk) => {
        const w = Math.max(18, (bk.pages || 300) / 9) * Math.min(1, avail * rows / totalW * 0.96);
        if (x + w > K.W - K.m) { x = K.m; row++; }
        const base = y0 + (row + 1) * shelfH; const h = shelfH * (0.55 + (bk.rating || 3) * 0.08);
        K.ctx.fillStyle = col(bk.genre || 'Untagged'); K.ctx.fillRect(x, base - h, w - 3, h);
        K.ctx.save(); K.ctx.translate(x + w / 2, base - 14); K.ctx.rotate(-Math.PI / 2);
        const fs = Math.min(w * 0.5, 20); K.ctx.font = K.font(fs, 'NHG Display', 700); K.ctx.fillStyle = d3.hsl(col(bk.genre || 'Untagged')).l > 0.5 ? '#141210' : '#F2EFE9'; K.ctx.textBaseline = 'middle';
        let tt = bk.title; while (tt.length && K.ctx.measureText(tt).width > h - 28) tt = tt.slice(0, -1); K.ctx.fillText(tt, 0, 0); K.ctx.restore();
        x += w;
        K.rule(K.m, base, K.W - K.m, K.t.ink, 3);
      });
      legend(K, gk, col, K.H - 150);
      K.label('Width: pages · Height: rating', K.W - K.m, K.H - K.m, 'right');
      await K.finish();
    } });

  // ---------------- UI ----------------
  const cur = () => T.find((t) => t.id === (P().st || 'recap')) || T[0];
  const optsFor = (tp) => {
    const o = {};
    tp.controls.forEach(([k, , opts, d]) => { const list = opts(); const v = P()['st_' + tp.id + '_' + k]; o[k] = v != null && list.some((x) => x[0] === v) ? v : (d != null && list.some((x) => x[0] === d) ? d : (list[0] ? list[0][0] : null)); });
    const g = (k) => P()['st_' + tp.id + '_' + k];
    o.hide = new Set((g('hide') || '').split('\u0001').filter(Boolean)); o.hi = g('hi') || null; o.title = g('title') || ''; o.sub = g('sub'); o.kicker = g('kicker') || '';
    return o;
  };
  const size = (tp) => { const s = P().stsize; return tp.sizes.includes(s) ? s : tp.sizes[0]; };
  const palette = (tp) => (tp.fixedPal ? tp.pal : P().stpal && P().stpal !== 'auto' ? P().stpal : tp.pal);

  const GROUPS = ['Index', 'Music', 'Record', 'Daily', 'Lifetime', 'Training', 'Watch', 'Books', 'Social', 'Carousel', 'Poster'];
  dash.draw('st-templates', (box) => {
    box.replaceChildren();
    d3.groups(T, (t) => t.group).sort((a, b) => GROUPS.indexOf(a[0]) - GROUPS.indexOf(b[0])).forEach(([g, list]) => {
      const sec = el('div', 'st-group'); sec.append(el('span', 'mx-label', g));
      list.forEach((t) => { const b = el('button', 'st-tpl', t.name); b.type = 'button'; b.setAttribute('aria-pressed', String(t.id === cur().id)); b.addEventListener('click', () => dash.setParams({ st: t.id })); sec.append(b); });
      box.append(sec);
    });
  });
  dash.draw('st-controls', (box) => {
    box.replaceChildren(); const tp = cur(); const o = optsFor(tp);
    const field = (label, node) => { const l = el('label', 'st-field'); l.append(el('span', 'mx-label', label), node); return l; };
    const sel = (list, v, onCh, aria) => { const s = el('select', 'mx-select'); s.setAttribute('aria-label', aria); list.forEach(([a, b]) => s.append(new Option(b, a))); if (v != null) s.value = v; s.addEventListener('change', () => onCh(s.value)); return s; };
    box.append(field('Size', sel(tp.sizes.map((s) => [s, SIZES[s][2]]), size(tp), (v) => dash.setParams({ stsize: v }), 'Size')));
    if (!tp.fixedPal) box.append(field('Palette', sel([['auto', `Default (${PAL[tp.pal][0]})`], ...Object.entries(PAL).map(([k, v]) => [k, v[0]])], P().stpal || 'auto', (v) => dash.setParams({ stpal: v }), 'Palette')));
    tp.controls.forEach(([k, label, opts]) => { const list = opts(); box.append(field(label, list.length ? sel(list, o[k], (v) => dash.setParams({ ['st_' + tp.id + '_' + k]: v }), label) : el('span', 'mx-note', 'Loading…'))); });
    if (tp.interactive) {
      const txt = (k, label, ph) => { const i = el('input', 'mx-select'); i.type = 'text'; i.placeholder = ph; i.value = o[k] || ''; i.setAttribute('aria-label', label); let t; i.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => dash.setParams({ ['st_' + tp.id + '_' + k]: i.value || null }), 350); }); return field(label, i); };
      box.append(txt('title', 'Title', 'Use the card\'s own'), txt('sub', 'Subtitle', 'Use the card\'s own'), txt('kicker', 'Top-left label', 'Use the card\'s own'));
      const hid = el('div', 'st-field'); hid.append(el('span', 'mx-label', 'Hidden items'));
      const chips = el('div', 'mx-chips');
      [...o.hide].forEach((k) => { const c = el('button', 'mx-chip', k + ' ×'); c.type = 'button'; c.setAttribute('aria-pressed', 'true'); c.addEventListener('click', () => { const h = new Set(o.hide); h.delete(k); dash.setParams({ ['st_' + tp.id + '_hide']: [...h].join('\u0001') || null }); }); chips.append(c); });
      if (!o.hide.size) chips.append(el('span', 'mx-note', 'Click an item in the preview to highlight it; use the × on it to hide it and let the next one in.'));
      hid.append(chips); box.append(hid);
      if (o.hide.size || o.hi || o.title || o.sub || o.kicker) { const r = el('button', 'mx-mini', 'Reset card'); r.type = 'button'; r.addEventListener('click', () => dash.setParams({ ['st_' + tp.id + '_hide']: null, ['st_' + tp.id + '_hi']: null, ['st_' + tp.id + '_title']: null, ['st_' + tp.id + '_sub']: null, ['st_' + tp.id + '_kicker']: null })); box.append(r); }
    }
    const go = el('button', 'mx-btn mx-btn-accent', 'Export PNG'); go.type = 'button'; go.addEventListener('click', () => exportOne(tp, o));
    if (tp.motion) { const vid = el('button', 'mx-btn', videoMime() ? 'Export video' : 'Video needs Chrome or Safari'); vid.type = 'button'; vid.disabled = !videoMime(); vid.addEventListener('click', () => exportVideo(tp, o)); box.append(vid); const pl = el('button', 'mx-mini', '▶ Play'); pl.type = 'button'; pl.addEventListener('click', () => playPreview(tp, o)); box.append(pl); }
    box.append(go);
    if (tp.slides) { const all = el('button', 'mx-btn', `Export all ${tp.slides} slides`); all.type = 'button'; all.addEventListener('click', async () => { for (let i = 0; i < tp.slides; i++) { const ok = await exportOne(tp, { ...o, slide: String(i) }); if (!ok) break; } }); box.append(all); }
    const [w, h] = SIZES[size(tp)]; box.append(el('p', 'mx-note', `${w} × ${h} px PNG.${size(tp) === '9x16' ? ' The top 220 and bottom 380 px stay clear of numbers for the app buttons.' : ''}`));
  });
  let seq = 0;
  dash.draw('st-preview', async (box) => {
    const tp = cur(); const o = optsFor(tp); const [w, h] = SIZES[size(tp)];
    const my = ++seq;
    await M.fontsReady; if (my !== seq) return;
    const maxW = Math.min(box.clientWidth || 420, 520), sc = Math.min(maxW / w, 760 / h);
    const c = document.createElement('canvas'); const r = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * sc * r); c.height = Math.round(h * sc * r); c.style.width = Math.round(w * sc) + 'px'; c.style.height = Math.round(h * sc) + 'px'; c.className = 'st-canvas';
    const K = kit(c.getContext('2d'), c.width, c.height, pal(palette(tp)));
    try { await tp.render(K, o); } catch (e) { console.error(e); }
    if (my !== seq) return;
    box.replaceChildren(c);
    if (!tp.interactive || !K.hits.length) return;
    const wrap = el('div', 'st-wrap'); if (o.hi) wrap.classList.add('hi'); c.replaceWith(wrap); wrap.append(c);
    const tip = M.tip(wrap); const unit = () => c.clientWidth / 1080;
    const find = (e) => { const u = unit(); const x = e.offsetX / u, y = e.offsetY / u; for (let i = K.hits.length - 1; i >= 0; i--) { const h = K.hits[i]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; } return null; };
    let hover = null;
    c.addEventListener('mousemove', (e) => { const h = find(e); c.style.cursor = h ? 'pointer' : 'default'; if (h) { tip.show(e, h.tip, [o.hide.has(h.key) ? '' : (o.hi === h.key ? 'Click to clear highlight · × to hide' : 'Click to highlight · × to hide')].filter(Boolean)); hover = h; } else { tip.hide(); hover = null; } });
    c.addEventListener('mouseleave', () => { tip.hide(); hover = null; });
    c.addEventListener('click', (e) => { const h = find(e); if (!h) return; dash.setParams({ ['st_' + tp.id + '_hi']: o.hi === h.key ? null : h.key }); });
    const x = el('button', 'st-x', '× hide'); x.type = 'button'; x.hidden = true; wrap.append(x);
    c.addEventListener('mousemove', (e) => { if (hover) { x.hidden = false; x.style.left = (e.offsetX + 14) + 'px'; x.style.top = (e.offsetY - 34) + 'px'; x.dataset.key = hover.key; } else x.hidden = true; });
    x.addEventListener('mouseenter', () => { x.hidden = false; });
    x.addEventListener('click', () => { const h = new Set(o.hide); h.add(x.dataset.key); dash.setParams({ ['st_' + tp.id + '_hide']: [...h].join('\u0001'), ['st_' + tp.id + '_hi']: o.hi === x.dataset.key ? null : o.hi }); x.hidden = true; });
  });
  async function exportOne(tp, o) {
    const [w, h] = SIZES[size(tp)];
    await M.fontsReady;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const K = kit(c.getContext('2d'), w, h, pal(palette(tp)));
    await tp.render(K, o);
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    const stage = document.querySelector('.st-stage'); if (stage && M.motion()) { const fl = el('div', 'st-flash'); stage.append(fl); setTimeout(() => fl.remove(), 500); }
    const name = `${tp.id}-${Object.values(o).filter(Boolean).join('-')}-${size(tp)}`.replace(/[^a-z0-9\-]+/gi, '-').slice(0, 80) + '.png';
    return M.save(name, blob);
  }
  // ---- motion: templates with a `motion` duration render with o.t in 0..1 ----
  const MIMES = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const videoMime = () => (window.MediaRecorder && HTMLCanvasElement.prototype.captureStream ? MIMES.find((m) => MediaRecorder.isTypeSupported(m)) : null);
  let playing = null;
  async function playPreview(tp, o) {
    const c = document.querySelector('.st-stage canvas'); if (!c || !tp.motion) return;
    if (playing) { playing.stop = true; }
    const me = { stop: false }; playing = me;
    const K = kit(c.getContext('2d'), c.width, c.height, pal(palette(tp)));
    const ms = tp.motion; const t0 = performance.now();
    while (!me.stop) {
      const t = Math.min(1, (performance.now() - t0) / ms);
      K.hits.length = 0; try { await tp.render(K, { ...o, t }); } catch (e) { console.error(e); break; }
      if (t >= 1) break;
      await new Promise((r) => requestAnimationFrame(r));
    }
    if (playing === me) playing = null;
  }
  async function exportVideo(tp, o) {
    const mime = videoMime(); if (!mime) { M.toast('This browser can\'t record video.'); return false; }
    const [w, h] = SIZES[size(tp)];
    await M.fontsReady;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const K = kit(c.getContext('2d'), w, h, pal(palette(tp)));
    await tp.render(K, { ...o, t: 0 });
    const fps = 30; const stream = c.captureStream(fps);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 14e6 });
    const chunks = []; rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });
    M.toast('Recording…'); rec.start(250);
    const ms = tp.motion, lead = 600, hold = 1500; const t0 = performance.now();
    await new Promise((res) => { const step = async (now) => { const t = Math.max(0, Math.min(1, (now - t0 - lead) / ms)); K.hits.length = 0; try { await tp.render(K, { ...o, t }); } catch (e) { console.error(e); } if (now - t0 < lead + ms + hold) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
    rec.stop(); await done;
    const blob = new Blob(chunks, { type: mime }); const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
    const name = `${tp.id}-${Object.values(o).filter((v) => typeof v === 'string' && v).join('-')}-${size(tp)}`.replace(/[^a-z0-9\-]+/gi, '-').slice(0, 80) + '.' + ext;
    return M.save(name, blob);
  }
  window.ST = { def, kit, pal, PAL, SIZES, HANDLE, colorFor, posterHead, legend, exportOne, exportVideo, playPreview, videoMime, cur, size, palette, GROUPS,
    opts: { rangesOpt, topArtistsOpt, runsOpt, sportsOpt, monthsOpt, milesOpt, watchedOpt, yearsOpt, mediumOpt, bookYearsOpt } };
})();
