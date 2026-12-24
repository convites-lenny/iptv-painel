/* Lenny TV — agrupamento de séries (série → temporadas → episódios) estilo Netflix */
(function () {
  'use strict';
  const A = () => window.IPTVApp;
  const esc = (s) => A().esc(s);
  const fmtNum = (n) => A().fmtNum(n);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const SERIES_HINT = /(s[eé]ries?|series|temporada|season|anime|novela|dorama|epis[oó]dio)/i;

  // ---------- Parser de nomes de episódios ----------
  const PATTERNS = [
    // S01E02 / S01 E02 / S01.E02 / S01-EP02 / S1E2
    { re: /\bS(\d{1,2})[\s._-]*E(?:P)?[\s._-]*(\d{1,3})\b/i, s: 1, e: 2 },
    // Temporada 1 Episódio 2 / Temp. 1 Ep. 2 / T1 E2 / Season 2 Episode 3 / Temporada 1 Cap 2
    { re: /\b(?:Temporada|Temp\.?|Season|T)\s*(\d{1,2})\s*[-–.:]?\s*(?:Epis[oó]dio|Ep\.?|Epis|Cap[ií]tulo|Cap\.?|E)\s*[.:-]?\s*(\d{1,3})\b/i, s: 1, e: 2 },
    // 1x02 / 01x02 / Serie X - 1x02
    { re: /(?:^|[\s._\-–(\[|])(\d{1,2})\s*[xX]\s*(\d{1,3})(?=$|[\s._\-–)\]|])/, s: 1, e: 2, offset: 1 },
    // Ep 2 / EP02 / Episódio 2 / Capítulo 2 / Cap 2
    { re: /\b(?:Epis[oó]dio|Ep\.?|Epis|Cap[ií]tulo|Cap\.?|E)\s*[.:-]?\s*(\d{1,3})\b/i, e: 1 },
    // Temporada 1 Completa / Temporada 2 / Season 3
    { re: /\b(?:Temporada|Temp\.?|Season|T)\s*(\d{1,2})\b/i, s: 1, complete: true },
    // 1ª Temporada / 2 Temporada
    { re: /(\d{1,2})\s*[ªa°º]?\s*(?:Temporada|Season)\b/i, s: 1, complete: true },
  ];

  function groupSeason(group) {
    const g = String(group || '');
    let m = /\b(?:Temporada|Temp\.?|Season|T)\s*(\d{1,2})\b/i.exec(g);
    if (m) return parseInt(m[1], 10);
    m = /(\d{1,2})\s*[ªa°º]?\s*(?:Temporada|Season)\b/i.exec(g);
    if (m) return parseInt(m[1], 10);
    return null;
  }
  function cleanSeriesName(s) {
    return String(s || '').replace(/[\s\-–—:.,|(]+$/g, '').replace(/\s{2,}/g, ' ').trim();
  }
  function cleanGroupName(group) {
    return cleanSeriesName(String(group || '').replace(/\b(?:temporada|temp\.?|season)\s*\d{1,2}\b/ig, '').replace(/[-–—|]+$/g, '').trim()) || 'Série';
  }

  /**
   * Interpreta um nome de canal e retorna { seriesName, season, episode, matched, complete }.
   * episode = null quando a entrada é a série/temporada completa (ex.: "Temporada 1 Completa").
   */
  function parseName(rawName, rawGroup) {
    const name = String(rawName || '').trim();
    const gSeason = groupSeason(rawGroup);
    let best = null;
    for (const p of PATTERNS) {
      const m = p.re.exec(name);
      if (!m) continue;
      const idx = m.index + (p.offset || 0);
      const season = p.s !== undefined ? parseInt(m[p.s], 10) : null;
      const episode = p.e !== undefined ? parseInt(m[p.e], 10) : null;
      if (p.e !== undefined && (!isFinite(episode) || episode < 0)) continue;
      if (season !== null && (!isFinite(season) || season < 0 || season > 60)) continue;
      if (episode !== null && episode > 999) continue;
      // prefere o padrão que aparece mais cedo (nome da série mais longo) e que tem episódio
      const score = (episode !== null ? 1000 : 0) - idx;
      if (!best || score > best.score) best = { idx, season, episode, complete: !!p.complete, score };
    }
    const prefix = best ? cleanSeriesName(name.slice(0, best.idx)) : '';
    const seriesName = prefix || cleanGroupName(rawGroup) || 'Série';
    const season = best && best.season !== null && isFinite(best.season) ? best.season : (gSeason !== null ? gSeason : 1);
    const episode = best && best.episode !== null && isFinite(best.episode) ? best.episode : null;
    const matched = !!best;
    const complete = !episode;
    return { seriesName, season, episode, matched, complete, groupSeason: gSeason };
  }

  function isSeriesChannel(ch) {
    if (!ch || ch.type === 'adult') return false;
    if (ch.type === 'series') return true;
    const text = (ch.group || '') + ' ' + (ch.name || '');
    if (ch.type === 'movie') return false;
    const parsed = parseName(ch.name, ch.group);
    if (parsed.matched) return true;
    return SERIES_HINT.test(text) && ch.type !== 'movie';
  }

  // ---------- Índice (cache por versão do banco) ----------
  let cache = null;
  const state = { openKey: null, season: null, query: '', limit: 0 };

  function buildIndex() {
    const A1 = A();
    const db = A1.db;
    if (!db) return { list: [], map: new Map(), byChannel: new Map(), ver: -1 };
    if (cache && cache.ver === A1.version && cache.len === db.channels.length) return cache;
    const map = new Map();
    const byChannel = new Map();
    for (let i = 0; i < db.channels.length; i++) {
      const ch = db.channels[i];
      if (!isSeriesChannel(ch)) continue;
      const info = parseName(ch.name, ch.group);
      const key = A1.normText(info.seriesName).replace(/[^a-z0-9]+/g, ' ').trim() || ('serie-' + i);
      let s = map.get(key);
      if (!s) { s = { key, name: info.seriesName, logo: '', group: ch.group || '', seasons: new Map(), count: 0, channelIds: [] }; map.set(key, s); }
      if (!s.logo && ch.logo) s.logo = ch.logo;
      if (!s.seasons.has(info.season)) s.seasons.set(info.season, []);
      s.seasons.get(info.season).push({ ch, season: info.season, episode: info.episode, complete: info.complete, title: ch.name });
      s.count++;
      s.channelIds.push(ch.id);
      byChannel.set(ch.id, { key, season: info.season, episode: info.episode, complete: info.complete });
    }
    const list = [];
    for (const s of map.values()) {
      for (const arr of s.seasons.values()) {
        arr.sort((a, b) => {
          const ae = a.episode === null ? 99999 : a.episode, be = b.episode === null ? 99999 : b.episode;
          return ae - be || String(a.title).localeCompare(String(b.title), 'pt-BR');
        });
      }
      s.seasonNumbers = Array.from(s.seasons.keys()).sort((a, b) => a - b);
      s.episodeCount = s.seasons.size ? Array.from(s.seasons.values()).reduce((n, arr) => n + arr.length, 0) : 0;
      if (!s.logo) {
        for (const arr of s.seasons.values()) { const withLogo = arr.find((e) => e.ch.logo); if (withLogo) { s.logo = withLogo.ch.logo; break; } }
      }
      list.push(s);
    }
    list.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    cache = { list, map, byChannel, ver: A1.version, len: db.channels.length };
    return cache;
  }
  let building = null;
  async function buildIndexAsync() {
    if (building) return building;
    building = (async () => {
      const A1 = A();
      const db = A1.db;
      const lite = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
      const CH = lite ? 2500 : 8000;
      const map = new Map();
      const byChannel = new Map();
      for (let start = 0; start < db.channels.length; start += CH) {
        const end = Math.min(db.channels.length, start + CH);
        for (let i = start; i < end; i++) {
          const ch = db.channels[i];
          if (!isSeriesChannel(ch)) continue;
          const info = parseName(ch.name, ch.group);
          const key = A1.normText(info.seriesName).replace(/[^a-z0-9]+/g, ' ').trim() || ('serie-' + i);
          let sr = map.get(key);
          if (!sr) { sr = { key, name: info.seriesName, logo: '', group: ch.group || '', seasons: new Map(), count: 0, channelIds: [] }; map.set(key, sr); }
          if (!sr.logo && ch.logo) sr.logo = ch.logo;
          if (!sr.seasons.has(info.season)) sr.seasons.set(info.season, []);
          sr.seasons.get(info.season).push({ ch, season: info.season, episode: info.episode, complete: info.complete, title: ch.name });
          sr.count++; sr.channelIds.push(ch.id);
          byChannel.set(ch.id, { key, season: info.season, episode: info.episode, complete: info.complete });
        }
        await new Promise((r) => setTimeout(r, 0));
      }
      const list = [];
      for (const sr of map.values()) {
        for (const arr of sr.seasons.values()) arr.sort((a, b) => { const ae = a.episode === null ? 99999 : a.episode, be = b.episode === null ? 99999 : b.episode; return ae - be || String(a.title).localeCompare(String(b.title), 'pt-BR'); });
        sr.seasonNumbers = Array.from(sr.seasons.keys()).sort((a, b) => a - b);
        sr.episodeCount = sr.seasons.size ? Array.from(sr.seasons.values()).reduce((n, arr) => n + arr.length, 0) : 0;
        if (!sr.logo) { for (const arr of sr.seasons.values()) { const w = arr.find((e) => e.ch.logo); if (w) { sr.logo = w.ch.logo; break; } } }
        list.push(sr);
      }
      list.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
      cache = { list, map, byChannel, ver: A1.version, len: db.channels.length };
      return cache;
    })();
    try { return await building; } finally { building = null; }
  }
  function _peek() { return cache ? cache.list : null; }
  function byKey(key) { return buildIndex().map.get(key) || null; }
  function infoFor(chId) { return buildIndex().byChannel.get(chId) || null; }
  function channelsOf(key) {
    const s = byKey(key);
    if (!s) return [];
    const out = [];
    for (const n of s.seasonNumbers) for (const e of s.seasons.get(n)) out.push(e.ch);
    return out;
  }
  function allowedSeries(list) {
    if (!window.IPTVHome || !window.IPTVHome.allows) return list;
    return list.filter((s) => {
      for (const arr of s.seasons.values()) for (const e of arr) if (window.IPTVHome.allows(e.ch)) return true;
      return false;
    });
  }
  function subtitle(ch) {
    const info = infoFor(ch.id);
    if (!info) return '';
    if (info.complete) return `T${info.season} · completa`;
    return `T${info.season} · E${String(info.episode).padStart(2, '0')}`;
  }

  // ---------- UI ----------
  function coverHtml(s, cls) {
    const initial = esc((s.name || '?').trim().charAt(0).toUpperCase());
    if (s.logo) return `<img class="${cls}" src="${esc(s.logo)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><div class="serie-fb ${cls}-fb" style="display:none">${initial}</div>`;
    return `<div class="serie-fb ${cls}-fb">${initial}</div>`;
  }
  function render(view) {
    const liteR = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
    if (liteR && !cache) {
      view.innerHTML = '<div class="card"><div class="empty"><div class="spinner" style="margin:0 auto 10px"></div><div>Organizando séries...</div></div></div>';
      buildIndexAsync().then(() => { try { render(view); } catch (_) {} }).catch(() => { view.innerHTML = '<div class="card"><div class="notice">Não foi possível montar a lista de séries.</div></div>'; });
      return;
    }
    if (state.openKey && byKey(state.openKey)) { renderDetail(view, byKey(state.openKey)); return; }
    state.openKey = null;
    const all = allowedSeries(buildIndex().list);
    const q = A().normText(state.query.trim());
    const list = q ? all.filter((s) => A().normText(s.name).includes(q) || A().normText(s.group).includes(q)) : all;
    const liteS = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
    const step = liteS ? 24 : 60;
    const lim = state.limit > 0 ? state.limit : step;
    const shown = list.slice(0, lim);
    const cards = shown.map((s) => `<button class="serie-card" data-serie="${esc(s.key)}" title="${esc(s.name)}" aria-label="Abrir série ${esc(s.name)}">
            <div class="serie-poster">${coverHtml(s, 'serie-img')}
              <span class="serie-badge">${s.seasonNumbers.length} temp. · ${s.episodeCount} ep.</span>
            </div>
            <div class="serie-body"><div class="serie-name">${esc(s.name)}</div><div class="serie-sub">${esc(s.group || '')}</div></div>
          </button>`).join('');
    const gridHtml = list.length
      ? `<div class="series-grid" id="seriesGrid">${cards}</div>${list.length > shown.length ? `<div class="row mt-12" style="justify-content:center"><button class="btn" id="serieMore">Mostrar mais (${fmtNum(list.length - shown.length)} restantes)</button></div>` : ''}`
      : `<div class="card empty"><h4>${all.length ? 'Nenhuma série encontrada' : 'Nenhuma série na sua lista'}</h4><div class="small">${all.length ? 'Tente outro termo de busca.' : 'Envie uma lista M3U com episódios (ex.: "Serie X S01E02", "Serie X Temporada 1 Ep 2", "Serie X 1x02") em Player → Abrir M3U ou Fontes.'}</div></div>`;
    view.innerHTML = `
      <div class="series-page">
        <div class="card series-head">
          <div class="row-between">
            <div>
              <h3 class="card-title" style="margin-bottom:4px">🎬 Séries <span class="badge badge-purple">${fmtNum(all.length)} séries</span></h3>
              <div class="small muted">Episódios agrupados por série, temporada e ordem — capa → temporadas → episódios, estilo Netflix.</div>
            </div>
            <div class="search-wrap" style="max-width:320px">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
              <input class="input" id="serieSearch" placeholder="Buscar série..." value="${esc(state.query)}" autocomplete="off">
            </div>
          </div>
        </div>
        ${gridHtml}
      </div>`;
    const more = $('#serieMore', view);
    if (more) more.onclick = () => { state.limit = lim + step; render(view); };
    const inp = $('#serieSearch', view);
    if (inp) inp.addEventListener('input', () => {
      state.query = inp.value;
      state.limit = 0;
      clearTimeout(render._t);
      render._t = setTimeout(() => {
        const pos = inp.selectionStart; render(view);
        const ni = $('#serieSearch', view); if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (_) {} }
      }, 160);
    });
    view.querySelectorAll('[data-serie]').forEach((b) => b.onclick = () => open(b.dataset.serie, view));
  }

  function renderDetail(view, s) {
    const allowed = (ch) => !window.IPTVHome || !window.IPTVHome.allows || window.IPTVHome.allows(ch);
    const seasons = s.seasonNumbers.filter((n) => s.seasons.get(n).some((e) => allowed(e.ch)));
    if (!seasons.length) seasons.push(...s.seasonNumbers);
    if (!state.season || !seasons.includes(state.season)) state.season = seasons[0] || 1;
    const eps = (s.seasons.get(state.season) || []).filter((e) => allowed(e.ch));
    const total = s.seasonNumbers.reduce((n, sn) => n + s.seasons.get(sn).filter((e) => allowed(e.ch)).length, 0);
    view.innerHTML = `
      <div class="series-page">
        <div class="serie-hero" style="--serie-grad:${esc(heroGradient(s))}">
          <div class="serie-hero-art">${s.logo ? `<img src="${esc(s.logo)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><div class="serie-fb serie-hero-fb" style="display:none">${esc((s.name || '?').charAt(0).toUpperCase())}</div>` : `<div class="serie-fb serie-hero-fb">${esc((s.name || '?').charAt(0).toUpperCase())}</div>`}</div>
          <div class="serie-hero-info">
            <button class="btn btn-sm btn-glass" id="serieBack">← Todas as séries</button>
            <h2>${esc(s.name)}</h2>
            <div class="serie-hero-meta">${seasons.length} temporada${seasons.length > 1 ? 's' : ''} · ${fmtNum(total)} episódio${total !== 1 ? 's' : ''}${s.group ? ' · ' + esc(s.group) : ''}</div>
            <div class="row mt-12">
              <button class="btn btn-primary" id="seriePlayFirst">${A().ICON.play} Assistir T${state.season} E${String((eps[0] && eps[0].episode) || 1).padStart(2, '0')}</button>
              <button class="btn btn-glass" id="seriePlayAll">${A().ICON.tv} Abrir série no Player</button>
            </div>
          </div>
        </div>
        <div class="serie-seasons" id="serieSeasons">
          ${seasons.map((n) => `<button class="serie-season-chip ${n === state.season ? 'on' : ''}" data-season="${n}">Temporada ${n} <span class="muted">${s.seasons.get(n).filter((e) => allowed(e.ch)).length}</span></button>`).join('')}
        </div>
        <div class="card serie-episodes" id="serieEpisodes">
          <div class="row-between mb-12"><strong>Temporada ${state.season}</strong><span class="small muted">${fmtNum(eps.length)} episódios</span></div>
          ${eps.map((e) => `
            <div class="serie-ep ${e.ch.favorite ? 'fav' : ''}" data-ep="${esc(e.ch.id)}">
              <div class="serie-ep-num">${e.complete ? '★' : esc(String(e.episode).padStart(2, '0'))}</div>
              <div class="serie-ep-info">
                <div class="serie-ep-title">${esc(e.complete ? 'Temporada completa' : (cleanEpTitle(e.ch.name, s.name) || e.ch.name))}</div>
                <div class="serie-ep-sub">${e.complete ? 'Entrada única da temporada' : 'Temporada ' + e.season + ' · Episódio ' + e.episode}${e.ch.group ? ' · ' + esc(e.ch.group) : ''}</div>
              </div>
              <button class="btn btn-sm btn-primary serie-ep-play" data-play-ep="${esc(e.ch.id)}" title="Assistir episódio" aria-label="Assistir ${esc(e.ch.name)}">${A().ICON.play} Assistir</button>
            </div>`).join('') || '<div class="empty small">Nenhum episódio nesta temporada.</div>'}
        </div>
      </div>`;
    $('#serieBack', view).onclick = () => { state.openKey = null; state.season = null; render(view); };
    view.querySelectorAll('[data-season]').forEach((b) => b.onclick = () => { state.season = parseInt(b.dataset.season, 10); renderDetail(view, s); });
    const play = (id) => { if (window.IPTVPlayer) window.IPTVPlayer.openChannel(id); };
    view.querySelectorAll('[data-play-ep]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); play(b.dataset.playEp); });
    view.querySelectorAll('[data-ep]').forEach((d) => d.onclick = () => play(d.dataset.ep));
    const pf = $('#seriePlayFirst', view); if (pf) pf.onclick = () => { if (eps[0]) play(eps[0].ch.id); };
    const pa = $('#seriePlayAll', view); if (pa) pa.onclick = () => { if (window.IPTVPlayer) { window.IPTVPlayer.openSeries(s.key); } };
  }
  function cleanEpTitle(name, serieName) {
    let t = String(name || '');
    try {
      const idx = A().normText(t).indexOf(A().normText(serieName));
      if (idx === 0) t = t.slice(serieName.length).replace(/^[\s\-–—:.,|]+/, '');
    } catch (_) {}
    return t.trim() || name;
  }
  function heroGradient(s) {
    const palettes = [['#FF8A7A', '#B388FF'], ['#FFA48F', '#9B7EDE'], ['#FF6F61', '#C9A7FF'], ['#B388FF', '#FF8A7A'], ['#FF8A7A', '#9B7EDE']];
    let h = 0; for (let i = 0; i < s.key.length; i++) h = (h * 31 + s.key.charCodeAt(i)) >>> 0;
    const p = palettes[h % palettes.length];
    return `linear-gradient(120deg, ${p[0]}33, ${p[1]}22 55%, transparent)`;
  }
  function open(key, view) {
    state.openKey = key; state.season = null; state.limit = 0;
    if (A().state.route !== 'series') A().navigate('series');
    else { const v = view || $('#view'); if (v) render(v); }
  }

  function navCount() {
    if (window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite()) { const el0 = $('#navSeries'); if (el0) el0.textContent = '—'; return -1; }
    const n = buildIndex().list.length;
    const el = $('#navSeries'); if (el) el.textContent = fmtNum(n);
    return n;
  }
  function bind() {
    document.addEventListener('iptv:data', () => navCount());
    navCount();
  }
  window.IPTVSeries = { parseName, isSeriesChannel, buildIndex, buildIndexAsync, _peek, byKey, infoFor, channelsOf, subtitle, open, render, navCount, state, cleanEpTitle };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
})();
