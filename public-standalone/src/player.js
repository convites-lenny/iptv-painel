/* IPTV Player — player estilo VLC integrado ao painel standalone (arquivo único) */
(function () {
  'use strict';

  const A = () => window.IPTVApp;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => A().esc(s);
  const fmtNum = (n) => A().fmtNum(n);
  const KIND_LABEL = { live: 'Ao vivo', movie: 'Filme', series: 'Série', adult: 'Adulto' };
  const KIND_BADGE = { live: 'badge-green', movie: 'badge-purple', series: 'badge-blue', adult: 'badge-amber' };

  const I = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5.5v13l11-6.5-11-6.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2.4v14H6zM20 5.5v13L9.5 12z"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.6 5H18v14h-2.4zM4 5.5v13L14.5 12z"/></svg>',
    vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 010 6M18 6.5a7.5 7.5 0 010 11"/></svg>',
    mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>',
    full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    pip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1" fill="currentColor" stroke="none"/></svg>',
    cast: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 6.5A2.5 2.5 0 015.5 4h13A2.5 2.5 0 0121 6.5v9a2.5 2.5 0 01-2.5 2.5H14"/><path d="M3 20a0 0 0 000 0M3 16.5a3.5 3.5 0 013.5 3.5M3 12.5a7.5 7.5 0 017.5 7.5"/><circle cx="3.6" cy="19.4" r="1" fill="currentColor" stroke="none"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M9.5 10.5l2.5-2.5 2.5 2.5M12 8v5"/></svg>',
    reload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8L12 3.6z"/></svg>',
    tv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="12" rx="2.5"/><path d="M8 21h8M12 17v4"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20V9M7 13l5-5 5 5M4 4h16"/></svg>',
    caret: '<svg class="caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 6l6 6-6 6"/></svg>',
  };

  const S = {
    mounted: false,
    cat: '', metrics: null, metricsBound: false, metricsTimer: null, reconnect: 0, qualityManual: -1, rvfcId: null, lastQ: null,
    currentId: null,
    hls: null,
    token: 0,
    timeoutId: null,
    search: '',
    favOnly: false,
    drawerOpen: false,
    shareStream: null,
    pendingView: null,
    pendingChannel: null,
    pendingAutoPlay: false,
    keyHandler: null,
    fsHandler: null,
    lastPosSave: 0,
    resumePos: 0,
    rows: [],
    viewCache: null,
    sortedCache: null,
    prevChannelId: null,
    mini: null,
    docPip: null,
    hideTimer: null,
  };
  const ROW_H = 46;

  function playerSettings() {
    const db = A().db;
    if (!db.settings.player || typeof db.settings.player !== 'object') db.settings.player = {};
    const p = db.settings.player;
    if (p.lastChannelId === undefined) p.lastChannelId = '';
    if (p.volume === undefined) p.volume = 1;
    if (p.muted === undefined) p.muted = false;
    if (p.rate === undefined) p.rate = 1;
    if (p.showAdult === undefined) p.showAdult = false;
    if (p.activeView === undefined) p.activeView = null;
    if (!p.positions || typeof p.positions !== 'object') p.positions = {};
    if (!Array.isArray(p.openGroups)) p.openGroups = [];
    if (!Array.isArray(p.closedGroups)) p.closedGroups = [];
    return p;
  }
  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) return '00:00';
    const s = Math.floor(sec % 60);
    const m = Math.floor(sec / 60) % 60;
    const h = Math.floor(sec / 3600);
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  // ---------- Lista / visão ----------
  function profileAllows(c, p) {
    if (!window.IPTVHome || !window.IPTVHome.allows) return true;
    if (window.IPTVHome.allows(c)) return true;
    try {
      if ((c.type === 'adult' || (window.IPTVAdult && window.IPTVAdult.isAdult(c))) && p && p.showAdult) return !!(window.IPTVAdult && window.IPTVAdult.adultUnlocked());
    } catch (_) {}
    return false;
  }

  function getViewChannels() {
    const A1 = A();
    const db = A1.db;
    const p = playerSettings();
    const v = p.activeView;
    const key = (v && v.id ? v.type + ':' + v.id : 'all') + '|' + A1.version + '|' + db.channels.length;
    if (S.viewCache && S.viewCache.key === key) return S.viewCache.val;
    let val;
    if (v && v.type === 'source' && v.id) {
      const src = db.sources.find((s) => s.id === v.id);
      if (src) {
        const chans = [];
        for (const c of db.channels) if (c.sourceId === v.id) chans.push(c);
        val = { label: 'Fonte: ' + src.name, channels: chans };
      }
    }
    if (!val && v && v.type === 'playlist' && v.id) {
      const pl = db.playlists.find((x) => x.id === v.id);
      if (pl) val = { label: 'Playlist: ' + pl.name, channels: A1.filterChannelsForPlaylist(pl) };
    }
    if (!val && v && v.type === 'series' && v.id && window.IPTVSeries) {
      const s = window.IPTVSeries.byKey(v.id);
      if (s) val = { label: 'Série: ' + s.name, channels: window.IPTVSeries.channelsOf(v.id), series: true };
    }
    if (!val) val = { label: 'Todos os canais', channels: db.channels.slice() };
    S.viewCache = { key, val };
    return val;
  }
  function getDisplayChannels() {
    const A1 = A();
    const p = playerSettings();
    const q = A1.normText(S.search.trim());
    const base = getViewChannels().channels;
    const viewKey = (p.activeView && p.activeView.id ? p.activeView.type + ':' + p.activeView.id : 'all') + '|' + A1.version + '|' + base.length + '|' + (p.showAdult ? 1 : 0) + '|' + (S.favOnly ? 1 : 0) + '|' + (S.cat || '');
    let sorted;
    if (S.sortedCache && S.sortedCache.key === viewKey) {
      sorted = S.sortedCache.list;
    } else {
      sorted = [];
      for (let i = 0; i < base.length; i++) {
        const c = base[i];
        if (!profileAllows(c, p)) continue;
        if (c.type === 'adult' && !p.showAdult) continue;
        if (S.favOnly && !c.favorite) continue;
        if (S.cat && window.IPTVEpg && window.IPTVEpg.taxonomy && window.IPTVEpg.taxonomy.catOf(c).cat !== S.cat) continue;
        sorted.push(c);
      }
      sorted.sort((a, b) => { const an = A1.nameKey(a), bn = A1.nameKey(b); return an < bn ? -1 : an > bn ? 1 : 0; });
      S.sortedCache = { key: viewKey, list: sorted };
    }
    if (!q) return sorted.slice();
    const list = [];
    for (let i = 0; i < sorted.length; i++) if (A1.searchKey(sorted[i]).includes(q)) list.push(sorted[i]);
    return list;
  }
  function groupChannels(list) {
    const map = new Map();
    for (const c of list) {
      const g = c.group || 'Sem grupo';
      if (!map.has(g)) map.set(g, []);
      map.get(g).push(c);
    }
    return Array.from(map.entries()).map(([name, items]) => ({ name, items })).sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name, 'pt-BR'));
  }
  function updateViewLabel() {
    const el = $('#pvViewLabel'); if (!el) return;
    const v = getViewChannels();
    const p = playerSettings();
    let extra = '';
    if (p.activeView && p.activeView.type === 'source') { const s = A().db.sources.find((x) => x.id === p.activeView.id); if (s && s.enabled === false) extra = ' (fonte desativada)'; }
    el.textContent = `${v.label}${extra} · ${fmtNum(v.channels.length)} canais`;
  }
  function setView(view) {
    const p = playerSettings();
    p.activeView = view || null;
    (A().saveSettingsOnly ? A().saveSettingsOnly() : A().save());
    updateViewLabel();
    renderSide();
  }

  // ---------- Render lateral (grupos) ----------
  function isGroupOpen(group, currentGroup, firstGroup) {
    const p = playerSettings();
    if (S.search) return true;
    if ((p.openGroups || []).includes(group)) return true;
    if ((p.closedGroups || []).includes(group)) return false;
    return group === currentGroup || (!currentGroup && group === firstGroup);
  }
  function toggleGroup(group) {
    const p = playerSettings();
    p.openGroups = p.openGroups || []; p.closedGroups = p.closedGroups || [];
    const cur = getChannel(S.currentId);
    const groups = groupChannels(getDisplayChannels());
    const firstGroup = groups.length ? groups[0].name : null;
    const open = isGroupOpen(group, cur ? cur.group : null, firstGroup);
    p.openGroups = p.openGroups.filter((g) => g !== group);
    p.closedGroups = p.closedGroups.filter((g) => g !== group);
    if (open) p.closedGroups.push(group); else p.openGroups.push(group);
    (A().saveSettingsOnly ? A().saveSettingsOnly() : A().save());
    renderSide(true);
  }
  function itemInner(ch) {
    const logo = ch.logo
      ? `<img class="pv-item-logo" src="${esc(ch.logo)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><div class="pv-item-logo-fb" style="display:none">${esc((ch.name || '?').charAt(0).toUpperCase())}</div>`
      : `<div class="pv-item-logo-fb">${esc((ch.name || '?').charAt(0).toUpperCase())}</div>`;
    return `${logo}
      <span class="pv-item-meta"><span class="pv-item-name">${esc(ch.name)}</span><span class="pv-item-sub">${esc(((window.IPTVSeries && window.IPTVSeries.subtitle && !(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite())) ? window.IPTVSeries.subtitle(ch) : null) || (KIND_LABEL[ch.type] || ch.type))}${epgSub(ch)}${ch.status === 'online' ? ' · online' : ch.status === 'offline' ? ' · offline' : ''}${ch.blocked ? ' · bloqueado' : ''}</span></span>
      <span class="pv-item-fav ${ch.favorite ? 'on' : ''}" data-fav="${esc(ch.id)}" role="button" tabindex="0" title="${ch.favorite ? 'Remover dos favoritos' : 'Favoritar'}" aria-label="Favoritar">${I.star}</span>`;
  }
  function populateCatFilter() {
    const sel = $('#pvCat'); if (!sel || !window.IPTVEpg || !window.IPTVEpg.taxonomy) return;
    try {
      const base = getViewChannels().channels;
      const cs = window.IPTVEpg.taxonomy.categoryCounts(base);
      const cur = S.cat;
      sel.innerHTML = `<option value="">Todas categorias</option>` + cs.map((x) => `<option value="${esc(x.cat)}" ${cur === x.cat ? 'selected' : ''}>${esc(x.cat)} (${fmtNum(x.count)})</option>`).join('');
      sel.value = cur;
    } catch (_) {}
  }
  function renderSide(keepScroll) {
    const box = $('#pvGroups');
    if (!box) return;
    const list = getDisplayChannels();
    const cur = getChannel(S.currentId);
    const groups = groupChannels(list);
    populateCatFilter();
    const countEl = $('#pvCount');
    if (countEl) countEl.textContent = `${fmtNum(list.length)} canais · ${groups.length} grupos`;
    const prevScroll = keepScroll ? box.scrollTop : 0;
    if (!list.length) {
      S.rows = [];
      box.innerHTML = `<div class="pv-empty"><div style="font-size:26px">📺</div><div class="mt-8">Nenhum canal nesta visualização.</div><div class="small mt-8">Envie uma lista M3U/M3U8 em <strong>Abrir M3U</strong> ou carregue o catálogo embutido.</div></div>`;
      return;
    }
    const firstGroup = groups[0].name;
    const curGroup = (cur && list.indexOf(cur) !== -1) ? cur.group : null;
    const rows = [];
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi];
      const open = isGroupOpen(g.name, curGroup, firstGroup);
      rows.push({ t: 'g', name: g.name, count: g.items.length, open });
      if (open) { for (let i = 0; i < g.items.length; i++) rows.push({ t: 'i', ch: g.items[i] }); }
    }
    S.rows = rows;
    box.innerHTML = `<div class="pv-vlist" id="pvVList" style="height:${rows.length * ROW_H}px"></div>`;
    box.scrollTop = prevScroll;
    renderWindow();
  }
  function renderWindow() {
    const box = $('#pvGroups'); const inner = $('#pvVList');
    if (!box || !inner) return;
    const rows = S.rows;
    if (!rows.length) return;
    const h = box.clientHeight || 480;
    const st = box.scrollTop;
    const start = Math.max(0, Math.floor(st / ROW_H) - 6);
    const end = Math.min(rows.length, Math.ceil((st + h) / ROW_H) + 6);
    let html = '';
    for (let i = start; i < end; i++) {
      const r = rows[i];
      const top = i * ROW_H;
      if (r.t === 'g') {
        html += `<button class="pv-vrow pv-group-head ${r.open ? 'open' : ''}" style="top:${top}px" data-toggle="${esc(r.name)}" aria-expanded="${r.open}" title="${esc(r.name)}">${I.caret}<span class="pv-group-name">${esc(r.name)}</span><span class="pv-group-count">${fmtNum(r.count)}</span></button>`;
      } else {
        const ch = r.ch;
        html += `<button class="pv-vrow pv-item ${ch.id === S.currentId ? 'current' : ''}" style="top:${top}px" data-ch="${esc(ch.id)}" title="${esc(ch.name)}" aria-label="Reproduzir ${esc(ch.name)}">${itemInner(ch)}</button>`;
      }
    }
    inner.innerHTML = html;
  }
  function scrollCurrentIntoView() {
    const box = $('#pvGroups');
    if (!box || !S.rows || !S.rows.length) return;
    const idx = S.rows.findIndex((r) => r.t === 'i' && r.ch.id === S.currentId);
    if (idx < 0) return;
    const h = box.clientHeight || 480;
    const top = idx * ROW_H;
    if (top < box.scrollTop || top + ROW_H > box.scrollTop + h) {
      box.scrollTop = Math.max(0, top - h / 2 + ROW_H / 2);
    }
    renderWindow();
  }

  // ---------- Reprodução ----------
  function getChannel(id) { return A().db.channels.find((c) => c.id === id); }
  function currentChannel() { return S.currentId ? getChannel(S.currentId) : null; }

  function setOverlay(html, interactive) {
    const ov = $('#pvOverlay'); if (!ov) return;
    if (!html) { ov.classList.add('hidden'); ov.innerHTML = ''; ov.style.pointerEvents = 'none'; return; }
    ov.classList.remove('hidden');
    ov.innerHTML = html;
    ov.style.pointerEvents = interactive ? 'auto' : 'none';
  }
  function loadingOverlay(text) {
    setOverlay(`<div class="spinner"></div><div>${esc(text || 'Carregando stream...')}</div>`, false);
  }
  function hideUnmute() { const u = $('#pvUnmute'); if (u) u.classList.add('hidden'); }
  function showUnmute() { const u = $('#pvUnmute'); if (u) u.classList.remove('hidden'); }

  function savePosition(force) {
    const v = $('#pvVideo'); const ch = currentChannel();
    if (!v || !ch) return;
    const p = playerSettings();
    const now = Date.now();
    if (!force && now - S.lastPosSave < 4000) return;
    S.lastPosSave = now;
    if (!ch.__live && isFinite(v.duration) && v.duration > 0 && v.currentTime > 3) {
      p.positions = p.positions || {};
      p.positions[ch.id] = Math.floor(v.currentTime);
      const keys = Object.keys(p.positions);
      if (keys.length > 120) { for (const k of keys.slice(0, keys.length - 120)) delete p.positions[k]; }
      (A().saveSettingsOnly ? A().saveSettingsOnly() : A().save());
    }
  }

  function stopPlayback() {
    clearTimeout(S.timeoutId); S.timeoutId = null;
    const v = $('#pvVideo');
    if (S.hls) { try { S.hls.destroy(); } catch (_) {} S.hls = null; }
    if (v) {
      try { v.pause(); v.removeAttribute('src'); v.load(); } catch (_) {}
      v.classList.remove('hidden');
    }
    const f = $('#pvFrame');
    if (f) { f.classList.add('hidden'); try { f.src = 'about:blank'; } catch (_) {} }
    hideUnmute();
    const subs = $('#pvSubs'); if (subs) { subs.classList.add('hidden'); subs.innerHTML = ''; }
  }

  function updateNowPlaying(ch) {
    const t = $('#pvNowTitle'), s = $('#pvNowSub');
    if (t) t.textContent = ch ? ch.name : 'Nenhum canal selecionado';
    if (s) s.textContent = ch ? [ch.group, KIND_LABEL[ch.type] || ch.type, ch.source].filter(Boolean).join(' · ') : 'Escolha um canal na lista ao lado';
    const fav = $('#pvFav');
    if (fav) {
      fav.classList.toggle('btn-primary', !!(ch && ch.favorite));
      fav.innerHTML = `${I.star} ${ch && ch.favorite ? 'Favorito' : 'Favoritar'}`;
      fav.disabled = !ch;
    }
    ['pvCopy', 'pvOpenTab', 'pvVlc', 'pvReload', 'pvCast'].forEach((id) => { const b = $('#' + id); if (b) b.disabled = !ch; });
    const warn = $('#pvOptsWarn');
    if (warn) {
      if (ch && ch.opts && (ch.opts.userAgent || ch.opts.referrer)) {
        warn.textContent = '⚠ Este canal exige User-Agent/Referer (#EXTVLCOPT), que o navegador não envia. Se não abrir, use VLC/TiviMate/Smarters.';
      } else if (ch && /\.(mkv|avi|mov|ts)(\?|$)/i.test(ch.url)) {
        warn.textContent = '⚠ Formato possivelmente não suportado pelo navegador (MKV/AVI/TS). Se não tocar, abra no VLC.';
      } else warn.textContent = '';
    }
    const link = $('#pvVlc'); if (link) link.setAttribute('href', ch ? 'vlc://' + ch.url : '#');
  }

  function attemptPlay(v) {
    let p;
    try { p = v.play(); } catch (_) { return; }
    if (p && p.catch) {
      p.catch((err) => {
        if (err && err.name === 'NotAllowedError') {
          v.muted = true;
          syncVolumeUI();
          try { const p2 = v.play(); if (p2 && p2.catch) p2.catch(() => {}); } catch (_) {}
          showUnmute();
        }
      });
    }
  }

  function populateSubtitles() {
    const v = $('#pvVideo'); const sel = $('#pvSubs');
    if (!v || !sel) return;
    const tracks = v.textTracks ? Array.from(v.textTracks) : [];
    if (!tracks.length) { sel.classList.add('hidden'); sel.innerHTML = ''; return; }
    sel.classList.remove('hidden');
    sel.innerHTML = `<option value="-1">Legendas: off</option>` + tracks.map((t, i) => `<option value="${i}">${esc(t.label || t.language || 'Legenda ' + (i + 1))}</option>`).join('');
    const active = tracks.findIndex((t) => t.mode === 'showing');
    sel.value = String(active);
  }

  function loadChannel(ch, opts = {}) {
    if (!ch) return;
    if (S.mini) closeMini(true);
    const autoplay = opts.autoplay !== false;
    const token = ++S.token;
    if (S.currentId && S.currentId !== ch.id) { savePosition(true); S.prevChannelId = S.currentId; }
    S.currentId = ch.id;
    S.resumePos = 0;
    const p = playerSettings();
    p.lastChannelId = ch.id;
    (A().saveSettingsOnly ? A().saveSettingsOnly() : A().save());
    try { document.dispatchEvent(new CustomEvent('iptv:playing', { detail: { id: ch.id } })); } catch (_) {}
    updateNowPlaying(ch);
    refreshEpgAndMeta(ch);
    resetMetrics();
    S.reconnect = 0;
    renderSide(true);
    scrollCurrentIntoView();
    stopPlayback();
    const v = $('#pvVideo');
    const frame = $('#pvFrame');
    const liveBadge = $('#pvLiveBadge');
    if (liveBadge) liveBadge.classList.add('hidden');
    const chLive = ch.type === 'live';
    ch.__live = chLive;

    // Embed (YouTube, Vimeo, HTML...)
    if (A().isEmbedUrl(ch.url)) {
      v.classList.add('hidden');
      frame.classList.remove('hidden');
      frame.src = A().toEmbedUrl(ch.url);
      setOverlay(`<div class="pv-big-ico">▶</div><div><strong>${esc(ch.name)}</strong> é um player incorporado (iframe).</div><div class="small">Use os controles do próprio player incorporado. Tela cheia e PiP dependem do site de origem.</div>`, true);
      updateControlsEnabled(false);
      return;
    }
    updateControlsEnabled(true);
    v.classList.remove('hidden');
    loadingOverlay('Carregando stream...');
    S.timeoutId = setTimeout(() => {
      if (token === S.token && v.readyState < 2) fail('Tempo esgotado ao carregar o stream.', ch);
    }, 15000);

    const isHls = A().isHlsUrl(ch.url);
    if (isHls) {
      A().ensureHls().then((Hls) => {
        if (token !== S.token) return;
        if (Hls && Hls.isSupported()) {
          const liteHls = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
          const hls = new Hls(liteHls ? {
            enableWorker: true, lowLatencyMode: false,
            maxBufferLength: 14, maxMaxBufferLength: 28, backBufferLength: 12, maxBufferSize: 24 * 1024 * 1024,
            startLevel: -1, capLevelToPlayerSize: true, abrEwmaDefaultEstimate: 700000, abrBandWidthFactor: 0.85, abrBandWidthUpFactor: 0.65,
            liveSyncDuration: 3, liveMaxLatencyDuration: 15, liveDurationInfinity: true, maxFragLookUpTolerance: 0.3,
            manifestLoadingTimeOut: 10000, fragLoadingTimeOut: 16000,
            manifestLoadingMaxRetry: 1, levelLoadingMaxRetry: 1, fragLoadingMaxRetry: 2,
          } : {
            enableWorker: true, lowLatencyMode: false,
            maxBufferLength: 30, maxMaxBufferLength: 60, backBufferLength: 30, maxBufferSize: 60 * 1024 * 1024,
            startLevel: -1, capLevelToPlayerSize: true, abrEwmaDefaultEstimate: 1000000, abrBandWidthFactor: 0.9, abrBandWidthUpFactor: 0.7,
            liveSyncDuration: 3, liveMaxLatencyDuration: 15, liveDurationInfinity: true, maxFragLookUpTolerance: 0.25,
            manifestLoadingTimeOut: 10000, fragLoadingTimeOut: 16000,
            manifestLoadingMaxRetry: 2, levelLoadingMaxRetry: 2, fragLoadingMaxRetry: 3,
          });
          S.hls = hls;
          S.qualityManual = -1;
          S.hls = hls;
          S.qualityManual = -1;
          hls.loadSource(ch.url);
          hls.attachMedia(v);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (token !== S.token) return;
            S.reconnect = 0;
            populateQuality(hls);
            startMetrics();
            if (autoplay) attemptPlay(v);
          });
          hls.on(Hls.Events.LEVEL_SWITCHED, () => { updateQualityLabel(); });
          hls.on(Hls.Events.FRAG_LOADED, (_, d) => { try { if (d && d.frag && d.payload && d.stats) S.lastQ = { bytes: d.payload.byteLength || d.stats.total, ms: d.stats.loading && d.stats.loading.end ? d.stats.loading.end - d.stats.loading.start : 0, bw: d.stats.loading && d.stats.loading.first ? d.stats.total / (d.stats.loading.first - d.stats.loading.start) * 8000 : 0 }; } catch (_) {} });
          hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, populateSubtitles);
          hls.on(Hls.Events.ERROR, (_, data) => {
            if (token !== S.token || !data || !data.fatal) return;
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR && S.reconnect < 3) {
              S.reconnect++;
              setOverlay(`<div class="spinner"></div><div>Reconectando... tentativa ${S.reconnect} de 3</div>`, false);
              const wait = 800 * Math.pow(2, S.reconnect - 1);
              setTimeout(() => {
                if (token !== S.token || S.hls !== hls) return;
                try { hls.startLoad(); } catch (_) {}
              }, wait);
              return;
            }
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              const alt = A().findAlternatives(ch).find((a) => a.url !== ch.url);
              if (alt) { try { hls.destroy(); } catch (_) {} if (S.hls === hls) S.hls = null; A().toast('Tentando stream alternativo: ' + alt.name, 'info', 2500); loadChannel(alt, { autoplay: true }); return; }
            }
            try { hls.destroy(); } catch (_) {}
            if (S.hls === hls) S.hls = null;
            if (v.canPlayType('application/vnd.apple.mpegurl')) {
              startNative(ch, token, autoplay, 'Stream indisponível ou formato não suportado (HLS).');
            } else {
              fail('Stream indisponível ou formato não suportado (HLS).', ch);
            }
          });
        } else if (v.canPlayType('application/vnd.apple.mpegurl')) {
          startNative(ch, token, autoplay, 'Não foi possível reproduzir este stream.');
        } else {
          fail('Seu navegador não suporta HLS e o hls.js não pôde ser carregado (sem internet ou CDN bloqueado).', ch);
        }
      });
    } else {
      startNative(ch, token, autoplay, 'Não foi possível reproduzir este stream. O formato pode não ser suportado pelo navegador.');
    }
  }

  function startNative(ch, token, autoplay, failMsg) {
    const v = $('#pvVideo');
    if (!v) return;
    try { v.pause(); v.removeAttribute('src'); v.load(); } catch (_) {}
    v.classList.remove('hidden');
    v.src = ch.url;
    v.load();
    const onErr = () => { if (token === S.token) fail(failMsg, ch); };
    v.addEventListener('error', onErr, { once: true });
    if (autoplay) attemptPlay(v);
  }

  function fail(msg, ch) {
    clearTimeout(S.timeoutId);
    const alts = A().findAlternatives(ch);
    const altHtml = alts.length
      ? `<div class="small muted">Streams alternativos com o mesmo nome:</div><div class="pv-alt-list">${alts.map((a) => `<button class="btn btn-sm" data-alt="${esc(a.id)}">${esc(a.name)}${a.group ? ' · ' + esc(a.group) : ''}</button>`).join('')}</div>`
      : '';
    setOverlay(`<div class="pv-big-ico">📺</div>
      <h3>Não foi possível reproduzir</h3>
      <div class="small" style="max-width:520px">${esc(msg)}</div>
      <div class="small muted" style="max-width:520px">Diagnóstico: status <strong>${esc(ch.status || 'desconhecido')}</strong>${ch.checkedAt ? ' (checado ' + A().timeAgo(ch.checkedAt) + ')' : ''} · tipo ${A().isHlsUrl(ch.url) ? 'HLS' : A().isEmbedUrl(ch.url) ? 'embed' : 'vídeo direto'} · ${esc(String(ch.url).split(':')[0])}:// · origem ${esc(ch.source || '—')}</div>
      <div class="row">
        <button class="btn btn-sm btn-primary" id="pvRetry2">${I.reload} Tentar novamente</button>
        <button class="btn btn-sm" id="pvNext2">Próximo canal</button>
        <a class="btn btn-sm" href="${esc(ch.url)}" target="_blank" rel="noopener">Abrir URL</a>
        <a class="btn btn-sm" href="vlc://${esc(ch.url)}">Abrir no VLC</a>
      </div>
      ${ch && ch.opts && (ch.opts.userAgent || ch.opts.referrer) ? '<div class="notice small" style="max-width:520px">Este canal exige User-Agent/Referer (#EXTVLCOPT). O navegador não permite alterar esses cabeçalhos — use VLC, TiviMate ou Smarters.</div>' : ''}
      ${altHtml}`, true);
    const rb = $('#pvRetry2'); if (rb) rb.onclick = () => { const cur = currentChannel(); if (cur) loadChannel(cur, { autoplay: true }); };
    const nb = $('#pvNext2'); if (nb) nb.onclick = () => nextChannel();
    $$('#pvOverlay [data-alt]').forEach((b) => b.onclick = () => { const alt = getChannel(b.dataset.alt); if (alt) loadChannel(alt, { autoplay: true }); });
  }

  function updateControlsEnabled(enabled) {
    ['pvPlay', 'pvSeek', 'pvPrev', 'pvNext', 'pvMute', 'pvVolume', 'pvRate'].forEach((id) => { const b = $('#' + id); if (b) b.disabled = !enabled; });
  }

  // ---------- Controles ----------
  function syncPlayUI() {
    const v = $('#pvVideo'); const b = $('#pvPlay');
    if (!v || !b) return;
    const playing = !v.paused && !v.ended;
    b.innerHTML = playing ? I.pause : I.play;
    b.title = playing ? 'Pausar (Espaço)' : 'Reproduzir (Espaço)';
    b.setAttribute('aria-label', playing ? 'Pausar' : 'Reproduzir');
  }
  function syncVolumeUI() {
    const v = $('#pvVideo'); const sl = $('#pvVolume'); const mb = $('#pvMute');
    if (!v || !sl || !mb) return;
    const vol = v.muted ? 0 : v.volume;
    sl.value = String(vol);
    mb.innerHTML = (v.muted || v.volume === 0) ? I.mute : I.vol;
    mb.title = (v.muted || v.volume === 0) ? 'Ativar som (M)' : 'Mudo (M)';
  }
  function onMeta() {
    const v = $('#pvVideo'); const ch = currentChannel();
    if (!v || !ch) return;
    clearTimeout(S.timeoutId);
    const dur = v.duration;
    const live = ch.type === 'live' || !isFinite(dur) || !dur;
    ch.__live = live;
    const liveBadge = $('#pvLiveBadge');
    if (liveBadge) liveBadge.classList.toggle('hidden', !live);
    const seek = $('#pvSeek');
    if (seek) seek.disabled = live || !isFinite(dur) || !dur;
    const durEl = $('#pvDur'); if (durEl) durEl.textContent = live ? 'AO VIVO' : fmtTime(dur);
    const rate = $('#pvRate'); if (rate) { rate.value = String(playerSettings().rate || 1); v.playbackRate = Number(playerSettings().rate) || 1; }
    // retomar posição salva (VOD)
    if (!live && isFinite(dur) && dur > 0) {
      const pos = (playerSettings().positions || {})[ch.id] || 0;
      const minLeft = Math.min(10, dur * 0.2);
      if (pos > 2 && pos < dur - minLeft) {
        try { v.currentTime = pos; S.resumePos = pos; A().toast(`Retomando ${ch.name} de ${fmtTime(pos)}`, 'info', 2200); } catch (_) {}
      }
    }
    populateSubtitles();
  }
  function onTime() {
    const v = $('#pvVideo'); const ch = currentChannel();
    if (!v || !ch) return;
    const live = ch.__live || !isFinite(v.duration) || !v.duration;
    const cur = $('#pvCur'); const seek = $('#pvSeek'); const dur = $('#pvDur');
    if (cur) cur.textContent = fmtTime(v.currentTime);
    if (!live && isFinite(v.duration) && v.duration > 0) {
      if (seek && !seek.disabled) seek.value = String(Math.min(1000, Math.round((v.currentTime / v.duration) * 1000)));
      if (dur) dur.textContent = fmtTime(v.duration);
    } else if (dur) dur.textContent = 'AO VIVO';
    if (!live) savePosition(false);
    if (S.statsOpen) updateStatsPanel();
  }
  function orderedList() {
    // navegação anterior/próximo percorre a visualização atual (ignora busca/favoritos)
    const p = playerSettings();
    const A1 = A();
    const vc = getViewChannels();
    if (vc.series) return vc.channels.filter((c) => profileAllows(c, p));
    return vc.channels
      .filter((c) => !(c.type === 'adult' && !p.showAdult) && profileAllows(c, p))
      .sort((a, b) => { const an = A1.nameKey(a), bn = A1.nameKey(b); return an < bn ? -1 : an > bn ? 1 : 0; });
  }
  function stepChannel(dir) {
    const list = orderedList();
    if (!list.length) return;
    let idx = list.findIndex((c) => c.id === S.currentId);
    if (idx === -1) idx = dir > 0 ? -1 : 0;
    const next = list[(idx + dir + list.length) % list.length];
    if (next) loadChannel(next, { autoplay: true });
  }
  function nextChannel() { stepChannel(1); }
  function prevChannel() { stepChannel(-1); }

  function togglePlay() {
    const v = $('#pvVideo');
    if (!v || v.classList.contains('hidden')) return;
    if (v.paused || v.ended) attemptPlay(v); else v.pause();
  }
  function toggleMute() {
    const v = $('#pvVideo'); if (!v) return;
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 0.5;
    syncVolumeUI(); savePlayerPrefs();
  }
  function setVolume(val) {
    const v = $('#pvVideo'); if (!v) return;
    const n = Math.min(1, Math.max(0, Number(val)));
    v.volume = n; v.muted = n === 0;
    syncVolumeUI(); savePlayerPrefs();
  }
  function savePlayerPrefs() {
    const v = $('#pvVideo'); const p = playerSettings();
    if (v) { p.volume = v.volume; p.muted = v.muted; p.rate = v.playbackRate || 1; }
    (A().saveSettingsOnly ? A().saveSettingsOnly() : A().save());
  }
  function seekBy(sec) {
    const v = $('#pvVideo'); if (!v || v.disabled || v.classList.contains('hidden')) return;
    if (!isFinite(v.duration) || !v.duration) return;
    v.currentTime = Math.min(v.duration - 0.5, Math.max(0, v.currentTime + sec));
  }
  function lockLandscapeIfMobile() {
    try {
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      const small = Math.min(window.innerWidth, window.innerHeight) < 900;
      if ((coarse || small) && screen.orientation && typeof screen.orientation.lock === 'function') {
        const pr = screen.orientation.lock('landscape');
        if (pr && pr.catch) pr.catch(() => {});
      }
    } catch (_) {}
  }
  function unlockOrientation() {
    try { if (screen.orientation && typeof screen.orientation.unlock === 'function') screen.orientation.unlock(); } catch (_) {}
  }
  function toggleFullscreen() {
    const wrap = $('#pvFs');
    if (!wrap) return;
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        (document.exitFullscreen || document.webkitExitFullscreen || function () {}).call(document);
        unlockOrientation();
      } else {
        const req = wrap.requestFullscreen || wrap.webkitRequestFullscreen;
        if (req) {
          const p = req.call(wrap);
          if (p && p.catch) p.catch(() => A().toast('Não foi possível entrar em tela cheia neste navegador.', 'err'));
          lockLandscapeIfMobile();
        } else A().toast('Tela cheia não suportada neste navegador.', 'err');
      }
    } catch (_) { A().toast('Tela cheia não disponível aqui.', 'err'); }
  }
  function togglePiP() {
    const v = $('#pvVideo');
    if (!v || !document.pictureInPictureEnabled || typeof v.requestPictureInPicture !== 'function') {
      A().toast('Picture-in-Picture não é suportado neste navegador (ou o vídeo está em iframe).', 'info', 4500);
      return;
    }
    if (document.pictureInPictureElement) { document.exitPictureInPicture().catch(() => {}); return; }
    v.requestPictureInPicture().catch((e) => A().toast('Não foi possível abrir o PiP: ' + (e.message || e), 'err'));
  }

  // ---------- Transmitir para TV / compartilhar tela ----------
  function castSupport() {
    const v = $('#pvVideo');
    const remote = v && v.remote && typeof v.remote.prompt === 'function';
    const castSdk = !!(window.chrome && window.chrome.cast && window.chrome.cast.requestSession && window.cast && window.cast.framework);
    const airplay = typeof window.WebKitPlaybackTargetAvailabilityEvent !== 'undefined' || /^((?!chrome|android).)*safari/i.test(navigator.userAgent || '');
    return { remote, castSdk, airplay };
  }
  function updateCastUI() {
    const b = $('#pvCast'); if (!b) return;
    const sup = castSupport();
    b.classList.toggle('pv-unsupported', !(sup.remote || sup.castSdk));
    const v = $('#pvVideo');
    const casting = v && v.remote && v.remote.state && v.remote.state !== 'disconnected';
    b.classList.toggle('pv-casting', !!casting);
    b.title = casting ? 'Transmitindo para TV — clique para gerenciar' : 'Transmitir para TV (AirPlay / Chromecast)';
    const badge = $('#pvCastBadge');
    if (badge) badge.classList.toggle('hidden', !casting);
  }
  function tryRemotePlayback() {
    const v = $('#pvVideo');
    if (!v || !v.remote || typeof v.remote.prompt !== 'function') return Promise.reject(new Error('unsupported'));
    return v.remote.prompt();
  }
  async function tryCastSdk() {
    if (!(window.chrome && window.chrome.cast && window.cast && window.cast.framework)) throw new Error('unsupported');
    const ctx = window.cast.framework.CastContext.getInstance();
    ctx.setOptions({
      receiverApplicationId: window.chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID,
      autoJoinPolicy: window.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED,
    });
    const session = await ctx.requestSession();
    const ch = currentChannel();
    const v = $('#pvVideo');
    if (session && ch && v) {
      const mediaInfo = new window.chrome.cast.media.MediaInfo(ch.url, ch.type === 'movie' ? 'video/mp4' : 'application/x-mpegURL');
      mediaInfo.metadata = new window.chrome.cast.media.GenericMediaMetadata();
      mediaInfo.metadata.title = ch.name;
      const req = new window.chrome.cast.media.LoadRequest(mediaInfo);
      req.autoplay = true;
      req.currentTime = isFinite(v.currentTime) ? v.currentTime : 0;
      await session.loadMedia(req);
    }
  }
  function openCastModal() {
    const sup = castSupport();
    const st = (ok, label, detail) => `<div class="row" style="gap:8px;align-items:flex-start"><span class="badge ${ok ? 'badge-green' : 'badge-gray'}" style="margin-top:2px">${ok ? 'Disponível' : 'Indisponível'}</span><div class="small"><strong>${label}</strong>${detail ? '<br><span class="muted">' + detail + '</span>' : ''}</div></div>`;
    A().openModal({
      title: 'Transmitir para TV',
      wide: true,
      body: `
        <div class="stack" style="gap:12px">
          <div class="notice blue small">${sup.remote || sup.castSdk ? 'Seu navegador suporta transmissão direta. Se a TV não aparecer, siga as alternativas abaixo.' : 'Este navegador não expõe a API de transmissão direta (Remote Playback/Cast). Use o espelhamento de tela ou HDMI — funciona em qualquer TV.'}</div>
          <div class="stack" style="gap:8px">
            ${st(sup.remote, 'Remote Playback API (AirPlay / Chromecast)', 'Usada pelo Chrome, Edge e Safari para enviar o vídeo a dispositivos compatíveis.')}
            ${st(sup.castSdk, 'Google Cast SDK', 'Disponível quando a página carrega o Cast SDK (não é o caso desta versão offline).')}
            ${st(sup.airplay, 'AirPlay (Safari / iOS / macOS)', 'Ícone de transmissão do próprio player ou Central de Controle → Espelhamento de Tela.')}
          </div>
          <div class="row">
            <button class="btn btn-primary btn-sm" id="castTryBtn">${I.cast} Tentar transmitir agora</button>
            <button class="btn btn-sm" id="castMirrorBtn">Espelhar esta aba/janela</button>
            <button class="btn btn-sm" id="castShareBtn">${I.share} Compartilhar tela</button>
          </div>
          <div class="hr"></div>
          <h4 style="margin:0;font-size:14px">Passo a passo</h4>
          <div class="small muted" style="line-height:1.85">
            <strong>1. Chromecast / Google TV (TV nova ou antiga com Chromecast):</strong> conecte o Chromecast e o PC/celular na mesma rede Wi-Fi. No Chrome/Edge, clique em <em>Transmitir para TV</em> (ou menu ⋮ → Transmitir) e escolha o dispositivo. Em apps de IPTV (TiviMate, Smarters) você também pode carregar o arquivo M3U exportado em <em>Playlists</em>.<br>
            <strong>2. AirPlay (Apple TV / TVs compatíveis):</strong> no iPhone/iPad/Mac, toque no ícone de AirPlay (ou Central de Controle → Espelhamento de Tela) e escolha a TV.<br>
            <strong>3. Espelhar a tela (funciona com qualquer TV conectada a um aparelho):</strong> Android → Configurações → Transmitir / Smart View; iPhone → Central de Controle → Espelhamento de Tela; Windows → <span class="pv-kbd">Win</span> + <span class="pv-kbd">K</span>; Chrome → menu ⋮ → Transmitir → <em>Transmitir guia</em> (compartilha esta aba com o vídeo).<br>
            <strong>4. TV antiga (sem internet/smart):</strong> conecte o PC ou celular por <strong>HDMI</strong> (ou adaptador USB-C→HDMI / Lightning→HDMI), selecione a entrada HDMI na TV e use o botão <em>Tela cheia</em> (F). É a forma mais universal — funciona em qualquer TV com entrada HDMI.<br>
            <strong>5. TV antiga com aparelho de streaming:</strong> Fire TV Stick, Chromecast ou TV Box na entrada HDMI; instale um app de IPTV e importe o arquivo .m3u baixado em <em>Playlists</em>.
          </div>
        </div>`,
      footer: `<button class="btn" data-close>Fechar</button>`,
      onMount(root, close) {
        root.querySelector('#castTryBtn').onclick = async () => {
          try {
            if (sup.castSdk) await tryCastSdk();
            else if (sup.remote) await tryRemotePlayback();
            else throw new Error('unsupported');
            close();
          } catch (e) {
            if (e && (e.name === 'AbortError' || e.name === 'NotAllowedError')) return; // usuário cancelou
            if (e && e.message === 'unsupported') { A().toast('Transmissão direta não suportada neste navegador. Use espelhar tela ou HDMI.', 'info', 5000); return; }
            A().toast('Não foi possível conectar à TV: ' + (e.message || e) + '. Tente espelhar a tela ou usar HDMI.', 'err', 6000);
          }
        };
        root.querySelector('#castMirrorBtn').onclick = () => { close(); openMirrorModal(); };
        root.querySelector('#castShareBtn').onclick = () => { close(); startScreenShare(); };
      },
    });
  }
  function onCastClick() {
    const sup = castSupport();
    if (sup.castSdk || sup.remote) {
      const run = sup.castSdk ? tryCastSdk() : tryRemotePlayback();
      Promise.resolve(run).then(() => { updateCastUI(); A().toast('Transmissão iniciada', 'ok'); }).catch((e) => {
        if (e && (e.name === 'AbortError' || e.name === 'NotAllowedError')) return;
        if (sup.remote && !sup.castSdk && e && e.message === 'unsupported') { openCastModal(); return; }
        openCastModal();
      });
      updateCastUI();
    } else {
      openCastModal();
    }
  }
  function openMirrorModal() {
    A().openModal({
      title: 'Espelhar esta aba / janela para a TV',
      wide: true,
      body: `<div class="small muted" style="line-height:1.9">
        <strong>Chrome / Edge no computador:</strong> menu ⋮ → <em>Transmitir…</em> → escolha <em>Transmitir guia</em> (mais fluido) ou <em>Transmitir tela</em> → selecione a aba/janela deste player → escolha o Chromecast/TV.<br>
        <strong>Windows 10/11:</strong> <span class="pv-kbd">Win</span> + <span class="pv-kbd">K</span> → escolha a TV (Miracast) — a tela inteira é espelhada, então deixe o player em tela cheia (F).<br>
        <strong>Android:</strong> Configurações rápidas → <em>Transmitir</em> / <em>Smart View</em> / <em>SmartThings</em> → escolha a TV. Ou use o botão <em>Transmitir para TV</em> dentro do player.<br>
        <strong>iPhone / iPad:</strong> Central de Controle → <em>Espelhamento de Tela</em> → escolha a Apple TV ou TV AirPlay 2.<br>
        <strong>Dica:</strong> para o espelhamento ficar fluido, use o botão <em>Tela cheia</em> (F) e mantenha o computador/celular na mesma rede Wi-Fi da TV. Se o navegador oferecer <em>Compartilhar tela</em>, ele exibe a tela capturada dentro do próprio painel.
      </div>`,
      footer: `<button class="btn" data-close>Entendi</button>`,
    });
  }
  function stopScreenShare() {
    if (S.shareStream) { try { S.shareStream.getTracks().forEach((t) => t.stop()); } catch (_) {} S.shareStream = null; }
    const wrap = $('#pvScreenWrap'); if (wrap) wrap.classList.add('hidden');
    const sv = $('#pvScreenVideo'); if (sv) sv.srcObject = null;
    const btn = $('#pvShare'); if (btn) btn.classList.remove('pv-casting');
  }
  async function startScreenShare() {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      A().openModal({
        title: 'Compartilhar tela não suportado',
        body: `<div class="small muted" style="line-height:1.8">Este navegador (ou o contexto <span class="mono">file://</span>) não oferece a API <span class="mono">getDisplayMedia</span> para capturar a tela. Alternativas:<br><br>• <strong>Espelhar esta aba/janela</strong> pelo menu do navegador (Transmitir guia) ou pelo sistema (Win+K, Smart View, Espelhamento de Tela).<br>• <strong>HDMI</strong> do PC/celular para a TV.<br>• Em navegadores compatíveis (Chrome/Edge no desktop, https ou localhost), o botão funciona diretamente.</div>`,
        footer: `<button class="btn btn-primary" data-close>Entendi</button>`,
      });
      return;
    }
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: true });
    } catch (e1) {
      if (e1 && e1.name === 'NotAllowedError') { A().toast('Compartilhamento de tela cancelado.', 'info'); return; }
      try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }); }
      catch (e2) { A().toast('Não foi possível compartilhar a tela: ' + (e2.message || e2), 'err', 5000); return; }
    }
    S.shareStream = stream;
    const wrap = $('#pvScreenWrap'); const sv = $('#pvScreenVideo');
    if (wrap && sv) {
      wrap.classList.remove('hidden');
      sv.srcObject = stream;
      const p = sv.play(); if (p && p.catch) p.catch(() => {});
      wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    const btn = $('#pvShare'); if (btn) btn.classList.add('pv-casting');
    const vt = stream.getVideoTracks()[0];
    if (vt) vt.addEventListener('ended', stopScreenShare, { once: true });
    A().toast('Tela compartilhada. Use "Parar compartilhamento" para encerrar.', 'ok', 3500);
  }

  // ---------- Ajuda / atalhos ----------
  function openHelpModal() {
    A().openModal({
      title: 'Player — atalhos e dicas',
      wide: true,
      body: `<div class="small muted" style="line-height:1.9">
        <div class="row" style="gap:6px 14px">
          <span><span class="pv-kbd">Espaço</span> play/pause</span>
          <span><span class="pv-kbd">←</span>/<span class="pv-kbd">→</span> avançar/voltar 10s (VOD)</span>
          <span><span class="pv-kbd">↑</span>/<span class="pv-kbd">↓</span> volume</span>
          <span><span class="pv-kbd">M</span> mudo</span>
          <span><span class="pv-kbd">F</span> tela cheia</span>
          <span><span class="pv-kbd">N</span> próximo canal</span>
          <span><span class="pv-kbd">P</span> canal anterior</span>
          <span><span class="pv-kbd">Esc</span> sair da tela cheia / fechar</span>
        </div>
        <div class="hr"></div>
        <strong>Como usar:</strong> envie sua lista M3U/M3U8 em <em>Abrir M3U</em> (ou arraste o arquivo para a área de vídeo). Os canais são organizados por grupo na lista lateral; clique em um grupo para abrir e em um canal para tocar. Use a busca e o botão <em>Favoritos</em> para filtrar.<br>
        <strong>Último canal e posição:</strong> o player lembra o último canal e o tempo de filmes/séries no seu navegador.<br>
        <strong>TV:</strong> botão <em>Transmitir para TV</em> (AirPlay/Chromecast quando o navegador suporta) ou <em>Compartilhar tela</em>; para TV antiga, use HDMI ou aparelho de streaming (veja a seção "TV antiga / nova").
      </div>`,
      footer: `<button class="btn btn-primary" data-close>Fechar</button>`,
    });
  }

  // ---------- Upload / fontes no Player ----------
  async function importFile(file) {
    if (!file) return;
    const name = file.name.replace(/\.[^.]+$/, '') || 'Lista enviada';
    const prog = A().openImportProgress(`Abrindo ${file.name}...`);
    try {
      const r = await A().importBlobSmart(file, {
        name, sourceType: 'upload',
        onProgress: (info) => prog.update(info),
        isCancelled: () => prog.isCancelled(),
      });
      prog.close();
      if (r.cancelled) { A().toast('Importação cancelada', 'info'); return; }
      let sourceId = r.source ? r.source.id : null;
      if (!sourceId) {
        const existing = A().db.sources.find((s) => s.name === name);
        if (existing) sourceId = existing.id;
      }
      if (sourceId) setView({ type: 'source', id: sourceId });
      if (r.source && window.IPTVServer && window.IPTVServer.autoSaveSource) { try { await window.IPTVServer.autoSaveSource(r.source, 'upload'); } catch (_) {} }
      A().refreshBadges();
      renderSavedPlaylists();
      if (r.added) A().toast(`Lista organizada: ${fmtNum(r.added)} canais adicionados${r.skipped ? ` (${fmtNum(r.skipped)} ignorados)` : ''}.`, 'ok', 4500);
      else A().toast('Essa lista já estava importada — exibindo os canais existentes.', 'info', 4000);
      renderSide();
      const list = orderedList();
      if (list.length) loadChannel(list[0], { autoplay: true });
      closeDrawer();
    } catch (e) {
      prog.close();
      A().toast('Erro ao abrir a lista: ' + (e.message || e), 'err', 6000);
    }
  }
  function renderSavedPlaylists() {
    const sel = $('#pvSaved'); if (!sel) return;
    const pls = A().db.playlists || [];
    sel.innerHTML = `<option value="">Abrir playlist salva (${pls.length})...</option>` + pls.map((p) => `<option value="pl:${esc(p.id)}">${esc(p.name)}</option>`).join('') + `<option value="src:all">Todos os canais (${fmtNum(A().db.channels.length)})</option>`;
    sel.value = '';
  }
  function closeDrawer() { S.drawerOpen = false; const s = $('#pvSide'); if (s) s.classList.remove('open'); const b = $('#pvSheetBackdrop'); if (b) b.classList.remove('show'); }
  function openDrawer() { S.drawerOpen = true; const s = $('#pvSide'); if (s) s.classList.add('open'); const b = $('#pvSheetBackdrop'); if (b) b.classList.add('show'); }

  // ---------- Montagem ----------
  function mount(view) {
    const A1 = A();
    const p = playerSettings();
    S.mounted = true;
    S.currentId = null;
    S.search = '';
    S.favOnly = false;
    if (!p.positions) p.positions = {};
    if (!Array.isArray(p.openGroups)) p.openGroups = [];
    if (!Array.isArray(p.closedGroups)) p.closedGroups = [];

    view.innerHTML = `
      <div class="player-page" id="playerPage">
        <div class="card player-top">
          <div class="player-top-row">
            <button class="btn btn-primary" id="pvOpenFile" title="Enviar arquivo M3U/M3U8, Xtream, TXT, JSON, XSPF, PLS ou W3U">${I.upload} Abrir M3U / lista</button>
            <input type="file" id="pvFile" class="hidden" accept=".m3u,.m3u8,.txt,.json,.xspf,.pls,.w3u,text/*,application/json">
            <button class="btn" id="pvSeedBtn" title="Carregar o catálogo iptv-org embutido no arquivo">${I.tv} Carregar catálogo embutido</button>
            <select class="select" id="pvSaved" title="Abrir uma playlist salva ou todos os canais"><option value="">Abrir playlist salva...</option></select>
            <span class="pv-view-label" id="pvViewLabel"></span>
            <span style="flex:1"></span>
            <button class="btn btn-sm" id="pvTvGuideBtn" title="Dicas para TV antiga e TV nova">TV antiga / nova</button>
            <button class="btn btn-sm" id="pvHelpBtn" title="Atalhos e ajuda">Ajuda</button>
            <button class="btn btn-sm pv-drawer-btn" id="pvDrawerBtn" title="Abrir/fechar lista de canais">${I.list} Playlist</button>
          </div>
        </div>

        <div class="player-layout">
          <div class="player-main">
            <div class="pv-fs" id="pvFs">
              <div class="pv-stage" id="pvStage">
                <video id="pvVideo" playsinline preload="metadata" controlslist="nodownload"></video>
                <iframe id="pvFrame" class="hidden" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="no-referrer" title="Player incorporado"></iframe>
                <div class="pv-titlebar">
                  <div><div class="pv-now-title" id="pvNowTitle">Nenhum canal selecionado</div><div class="pv-now-sub" id="pvNowSub">Escolha um canal na lista ao lado</div>
                  <div class="pv-meta-badges" id="pvMetaBadges"></div></div>
                  <div class="row" style="gap:6px;pointer-events:none"><span class="pv-live-badge hidden" id="pvLiveBadge">● AO VIVO</span><span class="pv-live-badge hidden" id="pvCastBadge" style="background:rgba(37,208,122,.92);box-shadow:0 2px 10px rgba(37,208,122,.45)">📺 TV</span></div>
                </div>
                <div class="pv-epg-layer" style="position:absolute;left:0;right:0;top:50px;z-index:3;padding:0 12px;pointer-events:none">
                  <div class="pv-epg" id="pvEpgBox">
                    <div class="pv-epg-line" id="pvEpgNow">EPG não carregado</div>
                    <div class="pv-epg-bar"><i id="pvEpgBar"></i></div>
                    <div class="pv-epg-next" id="pvEpgNext"></div>
                    <button class="pv-epg-guide" id="pvEpgGuideBtn" title="Abrir guia EPG (agora e a seguir)">Guia EPG</button>
                  </div>
                  <div class="pv-metrics-mini" id="pvMetricsMini"></div>
                </div>
                <div class="pv-overlay" id="pvOverlay"></div>
                <button class="pv-unmute hidden" id="pvUnmute" title="Ativar som">🔇 Sem som — clique para ativar</button>
                <div class="pv-stats-panel" id="pvStatsPanel"></div>
                <div class="pv-drop" id="pvDrop">Solte a lista M3U/M3U8 aqui para abrir no Player</div>
              </div>
              <div class="card pv-controls" id="pvControls">
                <div class="pv-progress-row">
                  <span class="pv-time" id="pvCur">00:00</span>
                  <input type="range" class="pv-seek" id="pvSeek" min="0" max="1000" step="1" value="0" aria-label="Barra de progresso" title="Progresso (arraste para avançar/voltar)" disabled>
                  <span class="pv-time" id="pvDur">00:00</span>
                </div>
                <div class="pv-btns">
                  <button class="pv-btn" id="pvPrev" title="Canal anterior (P)" aria-label="Canal anterior">${I.prev}</button>
                  <button class="pv-btn-main" id="pvPlay" title="Reproduzir (Espaço)" aria-label="Reproduzir" disabled>${I.play}</button>
                  <button class="pv-btn" id="pvNext" title="Próximo canal (N)" aria-label="Próximo canal">${I.next}</button>
                  <div class="pv-vol">
                    <button class="pv-btn" id="pvMute" title="Mudo (M)" aria-label="Mudo">${I.vol}</button>
                    <input type="range" id="pvVolume" min="0" max="1" step="0.01" value="1" aria-label="Volume" title="Volume">
                  </div>
                  <span class="pv-spacer"></span>
                  <select class="select pv-rate" id="pvRate" title="Velocidade de reprodução" aria-label="Velocidade">
                    <option value="0.5">0.5x</option><option value="0.75">0.75x</option><option value="1" selected>1x</option>
                    <option value="1.25">1.25x</option><option value="1.5">1.5x</option><option value="2">2x</option>
                  </select>
                  <select class="select pv-quality hidden" id="pvQuality" title="Qualidade do stream (HLS)" aria-label="Qualidade"></select>
                  <button class="pv-btn" id="pvDiag" title="Diagnóstico do stream (buffering, bitrate, fps)" aria-label="Diagnóstico">🩺</button>
                  <select class="select pv-subs hidden" id="pvSubs" title="Legendas" aria-label="Legendas"></select>
                  <button class="pv-btn" id="pvLast" title="Canal anterior (zapping)" aria-label="Canal anterior (zapping)">↩</button>
                  <button class="pv-btn" id="pvStats" title="Estatísticas do stream (resolução, buffer, qualidade)" aria-label="Estatísticas">ⓘ</button>
                  <button class="pv-btn" id="pvDocPip" title="Janela flutuante (Document Picture-in-Picture)" aria-label="Janela flutuante">🗗</button>
                  <button class="pv-btn" id="pvReload" title="Recarregar stream" aria-label="Recarregar stream">${I.reload}</button>
                  <button class="pv-btn" id="pvPiP" title="Picture-in-Picture (janela flutuante)" aria-label="Picture-in-Picture">${I.pip}</button>
                  <button class="pv-btn" id="pvCast" title="Transmitir para TV (AirPlay/Chromecast)" aria-label="Transmitir para TV">${I.cast}</button>
                  <button class="pv-btn" id="pvShare" title="Compartilhar tela" aria-label="Compartilhar tela">${I.share}</button>
                  <button class="pv-btn" id="pvFull" title="Tela cheia (F)" aria-label="Tela cheia">${I.full}</button>
                </div>
              </div>
            </div>

            <div class="row pv-extra" id="pvExtra">
              <button class="btn btn-sm" id="pvCopy" title="Copiar URL do stream" disabled>${I.copy} Copiar URL</button>
              <button class="btn btn-sm" id="pvOpenTab" title="Abrir o stream em nova aba" disabled>Abrir em nova aba</button>
              <a class="btn btn-sm" id="pvVlc" href="#" title="Abrir no VLC (se instalado)">Abrir no VLC</a>
              <button class="btn btn-sm" id="pvFav" title="Favoritar canal" disabled>${I.star} Favoritar</button>
              <button class="btn btn-sm" id="pvMirrorBtn" title="Instruções para espelhar esta aba/janela">Espelhar esta aba/janela</button>
              <button class="btn btn-sm btn-primary" id="pvExtend" title="Abrir o player em uma janela separada (segunda tela / outro monitor)">🖥 Abrir em janela estendida / 2ª tela</button>
              <button class="btn btn-sm" id="pvExtendGuide" title="Guia de tela estendida (Windows, Android, iOS, HDMI)">Guia tela estendida</button>
              <span class="pv-opts-warn" id="pvOptsWarn"></span>
            </div>

            <div class="card pv-screen-wrap hidden" id="pvScreenWrap">
              <div class="row-between"><strong class="small">🖥 Tela compartilhada</strong><button class="btn btn-sm btn-danger" id="pvShareStop">Parar compartilhamento</button></div>
              <video id="pvScreenVideo" autoplay muted playsinline></video>
              <div class="small muted">Prévia do que está sendo compartilhado. Para transmitir a tela para a TV, use o espelhamento do sistema/navegador ou conecte por HDMI.</div>
            </div>

            <details class="card pv-tvguide" id="pvTvGuide">
              <summary>📺 TV antiga / TV nova — como assistir na TV</summary>
              <div class="tv-cols">
                <div>
                  <h4>TV nova (Smart TV / com navegador)</h4>
                  <ul>
                    <li>Hospede este HTML (ou o projeto Node.js) em um endereço https e abra o navegador da TV.</li>
                    <li>Use <strong>Transmitir para TV</strong> (Chromecast/AirPlay) pelo Chrome, Edge ou Safari.</li>
                    <li>Instale TiviMate, IPTV Smarters ou SS IPTV e importe o arquivo <span class="mono">.m3u</span> gerado em <em>Playlists</em>.</li>
                    <li>Android TV / Google TV: app <em>Cast</em> ou "Transmitir tela" do celular.</li>
                  </ul>
                </div>
                <div>
                  <h4>TV antiga (sem internet/smart)</h4>
                  <ul>
                    <li><strong>HDMI é a forma mais universal:</strong> conecte o PC ou celular na TV (adaptador USB-C→HDMI ou Lightning→HDMI) e use Tela cheia (F).</li>
                    <li>Fire TV Stick, Chromecast ou TV Box na entrada HDMI + app de IPTV com o arquivo .m3u.</li>
                    <li>Notebook com saída VGA/HDMI ou cabo auxiliar de vídeo.</li>
                    <li>Se a TV só tem entrada RCA, use um conversor HDMI→RCA.</li>
                  </ul>
                </div>
              </div>
            </details>
          </div>

          <div class="pv-sheet-backdrop" id="pvSheetBackdrop"></div>
          <aside class="player-side card" id="pvSide" aria-label="Lista de canais do player">
            <div class="pv-sheet-handle" id="pvSheetHandle" aria-hidden="true"></div>
            <div class="pv-side-head">
              <div class="search-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
                <input class="input" id="pvSearch" placeholder="Buscar canal ou grupo..." aria-label="Buscar canal" autocomplete="off">
              </div>
              <button class="btn btn-sm pv-side-close" id="pvSideClose" title="Fechar lista" aria-label="Fechar lista">✕</button>
            </div>
            <div class="pv-side-opts">
              <button class="btn btn-sm" id="pvFavOnly" title="Mostrar somente favoritos">${I.star} Favoritos</button>
              <label class="row small" style="gap:4px;cursor:pointer" title="Mostrar canais adultos"><input type="checkbox" class="checkbox" id="pvShowAdult"> Adulto</label>
              <select class="select pv-cat-select" id="pvCat" title="Filtrar por categoria"><option value="">Todas categorias</option></select>
              <span class="small muted" id="pvCount"></span>
            </div>
            <div class="pv-groups" id="pvGroups"></div>
          </aside>
        </div>
      </div>`;

    try { if (window.IPTVEpg && window.IPTVEpg.ensureEpgLoaded && !window.IPTVEpg._state.loaded) window.IPTVEpg.ensureEpgLoaded().catch(() => {}); } catch (_) {}
    bindEvents();
    renderSavedPlaylists();
    updateViewLabel();
    renderSide();

    const v = $('#pvVideo');
    // preferências de volume/velocidade
    v.volume = Math.min(1, Math.max(0, Number(p.volume) || 1));
    v.muted = !!p.muted;
    v.playbackRate = Number(p.rate) || 1;
    syncVolumeUI();
    $('#pvShowAdult').checked = !!p.showAdult;
    $('#pvRate').value = String(v.playbackRate);
    $('#pvPiP').classList.toggle('pv-unsupported', !(document.pictureInPictureEnabled && typeof v.requestPictureInPicture === 'function'));
    updateCastUI();
    updateControlsEnabled(false);
    updateNowPlaying(null);
    const cv = $('#pvCur'), cd = $('#pvDur'); if (cv) cv.textContent = '00:00'; if (cd) cd.textContent = '00:00';
    const seek = $('#pvSeek'); if (seek) seek.value = '0';

    // aplica navegação pendente (abrir canal/fonte/playlist vindo de outra aba)
    if (S.pendingView) { setView(S.pendingView); S.pendingView = null; }
    if (S.pendingAutoPlay && !S.pendingChannel) {
      S.pendingAutoPlay = false;
      const list = orderedList();
      if (list.length) { loadChannel(list[0], { autoplay: true }); return; }
    }
    if (S.pendingChannel) {
      const ch = getChannel(S.pendingChannel); S.pendingChannel = null;
      if (ch) {
        const sinfo = (window.IPTVSeries && window.IPTVSeries.infoFor && !(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite())) ? window.IPTVSeries.infoFor(ch.id) : null;
        if (sinfo) setView({ type: 'series', id: sinfo.key });
        else if (!getViewChannels().channels.some((c) => c.id === ch.id)) {
          if (ch.sourceId && A1.db.sources.some((s) => s.id === ch.sourceId)) setView({ type: 'source', id: ch.sourceId });
          else setView(null);
        }
        loadChannel(ch, { autoplay: true });
      }
      return;
    }
    if (!getViewChannels().channels.length) {
      setOverlay(`<div class="pv-big-ico">📺</div><h3>Seu player está pronto</h3><div class="small" style="max-width:460px">Envie uma lista <strong>M3U/M3U8</strong> (ou arraste o arquivo aqui) para organizar os canais por grupo e começar a assistir — como no VLC.</div><div class="row"><button class="btn btn-primary btn-sm" id="pvOvOpen">${I.upload} Abrir M3U</button><button class="btn btn-sm" id="pvOvSeed">Carregar catálogo embutido</button></div>`, true);
      const oo = $('#pvOvOpen'); if (oo) oo.onclick = () => $('#pvFile').click();
      const os = $('#pvOvSeed'); if (os) os.onclick = () => loadSeed();
      return;
    }
    // último canal salvo → oferece continuar
    const last = p.lastChannelId ? getChannel(p.lastChannelId) : null;
    if (last) {
      const inView = getViewChannels().channels.some((c) => c.id === last.id);
      if (!inView) { /* fora da visualização atual: apenas mostra dica */ }
      setOverlay(`<div class="pv-big-ico">▶</div><h3>Continuar de onde parou?</h3><div class="small">Último canal: <strong>${esc(last.name)}</strong>${last.group ? ' · ' + esc(last.group) : ''}</div><div class="row"><button class="btn btn-primary btn-sm" id="pvResume">${I.play} Assistir agora</button><button class="btn btn-sm" id="pvPick">Escolher na lista</button></div>`, true);
      const rb = $('#pvResume'); if (rb) rb.onclick = () => loadChannel(last, { autoplay: true });
      const pb = $('#pvPick'); if (pb) pb.onclick = () => setOverlay('', false);
    } else {
      setOverlay(`<div class="pv-big-ico">📺</div><h3>Escolha um canal para começar</h3><div class="small">Clique em um grupo e depois em um canal na lista ao lado.</div>`, false);
    }
  }

  function loadSeed() {
    const src = A().db.sources.find((s) => s.id === 'catalog');
    if (src) setView({ type: 'source', id: 'catalog' });
    else setView(null);
    const list = getDisplayChannels();
    if (list.length) loadChannel(list[0], { autoplay: true });
    else A().toast('O catálogo embutido está vazio. Use "Restaurar catálogo inicial" em Configurações.', 'info', 4500);
  }

  function bindEvents() {
    const A1 = A();
    const v = $('#pvVideo');
    const fileInput = $('#pvFile');
    $('#pvOpenFile').onclick = () => fileInput.click();
    fileInput.onchange = () => { const f = fileInput.files[0]; fileInput.value = ''; if (f) importFile(f); };
    $('#pvSeedBtn').onclick = () => loadSeed();
    $('#pvSaved').onchange = (e) => {
      const val = e.target.value; e.target.value = '';
      if (!val) return;
      if (val.startsWith('pl:')) { setView({ type: 'playlist', id: val.slice(3) }); const l = getDisplayChannels(); if (l.length) loadChannel(l[0], { autoplay: true }); }
      else if (val === 'src:all') { setView(null); const l = getDisplayChannels(); if (l.length) loadChannel(l[0], { autoplay: true }); }
    };
    $('#pvTvGuideBtn').onclick = () => { const d = $('#pvTvGuide'); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } };
    $('#pvHelpBtn').onclick = openHelpModal;
    $('#pvDrawerBtn').onclick = () => { const s = $('#pvSide'); if (s.classList.contains('open')) closeDrawer(); else openDrawer(); };
    $('#pvSideClose').onclick = closeDrawer;
    const sheetBd = $('#pvSheetBackdrop'); if (sheetBd) sheetBd.onclick = closeDrawer;
    const sheetHandle = $('#pvSheetHandle'); if (sheetHandle) sheetHandle.onclick = closeDrawer;

    // lista lateral (delegação)
    const groupsBox = $('#pvGroups');
    let scrollRaf = false;
    groupsBox.addEventListener('scroll', () => {
      if (scrollRaf) return;
      scrollRaf = true;
      requestAnimationFrame(() => { scrollRaf = false; renderWindow(); });
    });
    groupsBox.addEventListener('click', (e) => {
      const favEl = e.target.closest('[data-fav]');
      if (favEl) {
        e.stopPropagation();
        const ch = getChannel(favEl.dataset.fav);
        if (ch) { ch.favorite = !ch.favorite; (A1.saveSettingsOnly ? A1.saveSettingsOnly() : A1.save()); renderSide(true); if (ch.id === S.currentId) updateNowPlaying(ch); }
        return;
      }
      const head = e.target.closest('[data-toggle]');
      if (head) { toggleGroup(head.dataset.toggle); return; }
      const item = e.target.closest('.pv-item');
      if (item) { const ch = getChannel(item.dataset.ch); if (ch) { loadChannel(ch, { autoplay: true }); closeDrawer(); } }
    });
    groupsBox.addEventListener('keydown', (e) => {
      const favEl = e.target.closest('[data-fav]');
      if (favEl && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault(); e.stopPropagation();
        const ch = getChannel(favEl.dataset.fav);
        if (ch) { ch.favorite = !ch.favorite; (A1.saveSettingsOnly ? A1.saveSettingsOnly() : A1.save()); renderSide(true); }
      }
    });
    const searchInput = $('#pvSearch');
    let searchTimer = null;
    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { S.search = searchInput.value; renderSide(); }, 140);
    });
    $('#pvFavOnly').onclick = (e) => {
      S.favOnly = !S.favOnly;
      e.currentTarget.classList.toggle('on', S.favOnly);
      renderSide();
    };
    $('#pvShowAdult').onchange = async (e) => {
      if (e.target.checked) {
        const ok = window.IPTVAdult ? await window.IPTVAdult.ensureAdultUnlocked() : false;
        if (!ok) { e.target.checked = false; playerSettings().showAdult = false; (A1.saveSettingsOnly ? A1.saveSettingsOnly() : A1.save()); renderSide(); return; }
      }
      playerSettings().showAdult = e.target.checked; (A1.saveSettingsOnly ? A1.saveSettingsOnly() : A1.save()); renderSide();
    };

    // controles
    $('#pvPlay').onclick = togglePlay;
    $('#pvPrev').onclick = prevChannel;
    $('#pvNext').onclick = nextChannel;
    $('#pvMute').onclick = toggleMute;
    $('#pvVolume').oninput = (e) => setVolume(e.target.value);
    $('#pvSeek').oninput = (e) => {
      if (!isFinite(v.duration) || !v.duration) return;
      v.currentTime = (Number(e.target.value) / 1000) * v.duration;
    };
    $('#pvRate').onchange = (e) => { v.playbackRate = Number(e.target.value) || 1; savePlayerPrefs(); };
    $('#pvSubs').onchange = (e) => {
      const tracks = v.textTracks ? Array.from(v.textTracks) : [];
      const idx = Number(e.target.value);
      tracks.forEach((t, i) => { t.mode = i === idx ? 'showing' : 'disabled'; });
    };
    $('#pvReload').onclick = () => { const ch = currentChannel(); if (ch) { loadChannel(ch, { autoplay: true }); A1.toast('Recarregando stream...', 'info', 1500); } };
    const lastBtn = $('#pvLast'); if (lastBtn) lastBtn.onclick = () => goPrevChannel();
    const statsBtn = $('#pvStats'); if (statsBtn) statsBtn.onclick = () => toggleStats();
    const diagBtn = $('#pvDiag'); if (diagBtn) diagBtn.onclick = () => openDiagnostics();
    { const eb = $('#pvEpgGuideBtn'); if (eb) eb.onclick = (ev) => { ev.stopPropagation(); if (window.IPTVEpg) window.IPTVEpg.openGuide(); }; }
    { const pc = $('#pvCat'); if (pc) pc.onchange = () => { S.cat = pc.value; renderSide(); }; }
    const docPipBtn = $('#pvDocPip'); if (docPipBtn) docPipBtn.onclick = () => toggleDocPip();
    const extBtn = $('#pvExtend'); if (extBtn) extBtn.onclick = () => openExtendedWindow(currentChannel());
    const extGuide = $('#pvExtendGuide'); if (extGuide) extGuide.onclick = () => openExtendGuide();
    $('#pvPiP').onclick = togglePiP;
    $('#pvCast').onclick = onCastClick;
    $('#pvShare').onclick = startScreenShare;
    $('#pvFull').onclick = toggleFullscreen;
    $('#pvUnmute').onclick = () => { v.muted = false; if (v.volume === 0) v.volume = 0.7; syncVolumeUI(); hideUnmute(); attemptPlay(v); savePlayerPrefs(); };
    $('#pvCopy').onclick = () => { const ch = currentChannel(); if (ch) A1.copyText(ch.url, 'URL copiada!'); };
    $('#pvOpenTab').onclick = () => { const ch = currentChannel(); if (ch) window.open(ch.url, '_blank', 'noopener'); };
    $('#pvFav').onclick = () => { const ch = currentChannel(); if (!ch) return; ch.favorite = !ch.favorite; (A1.saveSettingsOnly ? A1.saveSettingsOnly() : A1.save()); updateNowPlaying(ch); renderSide(true); A1.toast(ch.favorite ? 'Adicionado aos favoritos' : 'Removido dos favoritos', 'ok', 1500); };
    $('#pvMirrorBtn').onclick = openMirrorModal;
    $('#pvShareStop').onclick = stopScreenShare;

    // vídeo
    v.addEventListener('loadedmetadata', onMeta);
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('play', syncPlayUI);
    v.addEventListener('pause', () => { syncPlayUI(); savePosition(true); });
    v.addEventListener('seeked', () => savePosition(true));
    v.addEventListener('playing', () => { clearTimeout(S.timeoutId); setOverlay('', false); });
    v.addEventListener('canplay', () => { if (v.readyState >= 2) { clearTimeout(S.timeoutId); setOverlay('', false); } });
    v.addEventListener('waiting', () => { if (S.currentId && v.currentTime > 0) loadingOverlay('Armazenando...'); });
    v.addEventListener('ended', () => {
      const ch = currentChannel();
      if (!ch || ch.__live) return;
      savePosition(true);
      const list = orderedList();
      if (list.length > 1) { A1.toast('Fim do vídeo — próximo canal', 'info', 1800); nextChannel(); }
    });
    v.addEventListener('error', () => {
      const ch = currentChannel();
      if (ch && !A1.isEmbedUrl(ch.url) && v.getAttribute('src')) {
        // só reporta se o erro veio do vídeo nativo (HLS fatal é tratado no hls.js)
        if (!S.hls) fail('Não foi possível reproduzir este stream. O link pode estar expirado/offline ou o formato não é suportado pelo navegador.', ch);
      }
    });
    v.addEventListener('volumechange', syncVolumeUI);
    if (v.remote && v.remote.addEventListener) {
      try { v.remote.addEventListener('connect', updateCastUI); v.remote.addEventListener('disconnect', updateCastUI); } catch (_) {}
    }

    // gestos de toque: duplo toque = play/pause, arrastar horizontal = seek, vertical (lado direito) = volume
    const stageEl = $('#pvStage');
    if (stageEl) {
      let ts = null;
      const isControl = (t) => !!(t && t.closest && t.closest('button, a, input, select, .pv-overlay, .pv-unmute'));
      stageEl.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1 || isControl(e.target)) { ts = null; return; }
        const t = e.touches[0];
        ts = { x: t.clientX, y: t.clientY, t: Date.now(), moved: false, mode: null };
      }, { passive: true });
      stageEl.addEventListener('touchmove', (e) => {
        if (!ts || e.touches.length !== 1) return;
        const t = e.touches[0];
        const dx = t.clientX - ts.x, dy = t.clientY - ts.y;
        if (!ts.moved && Math.max(Math.abs(dx), Math.abs(dy)) > 14) { ts.moved = true; ts.mode = Math.abs(dx) > Math.abs(dy) ? 'seek' : 'vol'; }
        if (ts.moved) { try { e.preventDefault(); } catch (_) {} }
      }, { passive: false });
      stageEl.addEventListener('touchend', (e) => {
        if (!ts) return;
        const t = (e.changedTouches && e.changedTouches[0]) || null;
        const dx = t ? t.clientX - ts.x : 0, dy = t ? t.clientY - ts.y : 0;
        const dt = Date.now() - ts.t;
        if (!ts.moved && dt < 350) {
          // duplo toque = play/pause
          const now = Date.now();
          if (S.lastTap && now - S.lastTap < 320) { S.lastTap = 0; togglePlay(); }
          else S.lastTap = now;
        } else if (ts.moved) {
          if (ts.mode === 'seek' && Math.abs(dx) > 40) { seekBy((dx > 0 ? 1 : -1) * Math.min(60, Math.round(Math.abs(dx) / 6) * 5)); }
          else if (ts.mode === 'vol' && Math.abs(dy) > 40) {
            const v = $('#pvVideo');
            if (v) { const cur = v.muted ? 0 : v.volume; const next = Math.min(1, Math.max(0, cur + (dy < 0 ? 0.1 : -0.1))); setVolume(next); A1.toast(next === 0 ? 'Volume: mudo' : 'Volume: ' + Math.round(next * 100) + '%', 'info', 900); }
          }
        }
        ts = null;
      }, { passive: true });
      stageEl.addEventListener('touchcancel', () => { ts = null; }, { passive: true });
    }

    // arrastar e soltar arquivo
    const stage = $('#pvStage');
    const drop = $('#pvDrop');
    const page = $('#playerPage');
    let dragDepth = 0;
    const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    page.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; drop.classList.add('show'); });
    page.addEventListener('dragover', (e) => { if (!hasFiles(e)) return; e.preventDefault(); });
    page.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) drop.classList.remove('show'); });
    page.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); dragDepth = 0; drop.classList.remove('show');
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) importFile(f);
    });

    // fullscreen
    S.fsHandler = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      const btn = $('#pvFull');
      if (btn) { btn.title = fsEl ? 'Sair da tela cheia (Esc)' : 'Tela cheia (F)'; btn.innerHTML = fsEl ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>' : I.full; }
      const wrap = $('#pvFs');
      if (wrap) { if (!fsEl) wrap.classList.remove('controls-hidden'); else wakeControls(); }
    };
    const wakeControls = () => {
      const wrap = $('#pvFs'); if (!wrap) return;
      wrap.classList.remove('controls-hidden');
      clearTimeout(S.hideTimer);
      S.hideTimer = setTimeout(() => { if ((document.fullscreenElement || document.webkitFullscreenElement) && !document.querySelector('#modalRoot .modal')) wrap.classList.add('controls-hidden'); }, 3200);
    };
    S.wakeControls = wakeControls;
    const fsWrap = $('#pvFs');
    if (fsWrap) { fsWrap.addEventListener('mousemove', wakeControls); fsWrap.addEventListener('touchstart', wakeControls, { passive: true }); }
    document.addEventListener('fullscreenchange', S.fsHandler);
    document.addEventListener('webkitfullscreenchange', S.fsHandler);

    // atalhos de teclado
    S.keyHandler = (e) => {
      if (!S.mounted || A1.state.route !== 'player') return;
      const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (document.querySelector('#modalRoot .modal')) return;
      const k = e.key;
      if (k === ' ' || k === 'Spacebar') { e.preventDefault(); togglePlay(); }
      else if (k === 'ArrowRight') { e.preventDefault(); seekBy(10); }
      else if (k === 'ArrowLeft') { e.preventDefault(); seekBy(-10); }
      else if (k === 'ArrowUp') { e.preventDefault(); setVolume((v.muted ? 0 : v.volume) + 0.05); }
      else if (k === 'ArrowDown') { e.preventDefault(); setVolume((v.muted ? 0 : v.volume) - 0.05); }
      else if (k === 'm' || k === 'M') { e.preventDefault(); toggleMute(); }
      else if (k === 'f' || k === 'F') { e.preventDefault(); toggleFullscreen(); }
      else if (k === 'n' || k === 'N') { e.preventDefault(); nextChannel(); }
      else if (k === 'p' || k === 'P') { e.preventDefault(); prevChannel(); }
      else if (k === 'Escape') { if (S.drawerOpen) closeDrawer(); }
    };
    document.addEventListener('keydown', S.keyHandler);
  }

  // ---------- Zapping (canal anterior) ----------
  function goPrevChannel() {
    if (S.prevChannelId) {
      const prev = getChannel(S.prevChannelId);
      if (prev) {
        const cur = S.currentId;
        loadChannel(prev, { autoplay: true });
        S.prevChannelId = cur;
        return;
      }
    }
    prevChannel();
  }

  // ---------- Estatísticas do stream ----------
  function toggleStats() {
    S.statsOpen = !S.statsOpen;
    const panel = $('#pvStatsPanel'); if (!panel) return;
    panel.classList.toggle('show', S.statsOpen);
    const btn = $('#pvStats'); if (btn) btn.classList.toggle('pv-casting', S.statsOpen);
    if (S.statsOpen) updateStatsPanel();
  }
  function computeMetrics() {
    const v = $('#pvVideo'); const ch = currentChannel();
    const hls = S.hls;
    const m = { res: '—', bitrateKbps: 0, fps: 0, bufferAhead: 0, latency: null, dropped: 0, totalFrames: 0, level: '—', stalls: 0, bufferMs: 0, live: false, status: 'warn', protocol: '—', quality: '—' };
    if (!v) return m;
    if (v.videoWidth && v.videoHeight) m.res = `${v.videoWidth}×${v.videoHeight}`;
    try { if (v.buffered && v.buffered.length) m.bufferAhead = Math.max(0, v.buffered.end(v.buffered.length - 1) - v.currentTime); } catch (_) {}
    try { const q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null; if (q) { m.dropped = q.droppedVideoFrames || 0; m.totalFrames = q.totalVideoFrames || 0; } } catch (_) {}
    m.fps = Math.round((S.metrics && S.metrics.fps) || 0);
    if (hls) {
      m.protocol = 'HLS';
      if (hls.levels && hls.currentLevel >= 0 && hls.levels[hls.currentLevel]) {
        const l = hls.levels[hls.currentLevel];
        m.level = `${l.height || '?'}p`;
        m.quality = l.height ? (l.height >= 2160 ? '4K' : l.height >= 1080 ? 'FHD' : l.height >= 720 ? 'HD' : 'SD') : '—';
        if (l.bitrate) m.bitrateKbps = Math.round(l.bitrate / 1000);
      }
      if (S.lastQ && S.lastQ.bw > 0) m.bitrateKbps = Math.round(S.lastQ.bw / 1000);
      else if (!m.bitrateKbps && hls.bandwidthEstimate) m.bitrateKbps = Math.round(hls.bandwidthEstimate / 1000);
      if (typeof hls.latency === 'number' && isFinite(hls.latency)) m.latency = hls.latency;
    } else if (ch && !A().isEmbedUrl(ch.url)) {
      m.protocol = 'direto';
      try {
        const entries = performance.getEntriesByType('resource').filter((e) => ch.url && e.name && (e.name.includes(ch.url.split('?')[0]) || e.name.includes('sample')));
        const last = entries[entries.length - 1];
        if (last && last.duration > 0 && last.transferSize > 0) m.bitrateKbps = Math.round((last.transferSize * 8) / last.duration);
      } catch (_) {}
      if (ch.type === 'live') m.latency = m.bufferAhead;
    }
    m.live = !!(ch && (ch.__live || !isFinite(v.duration) || !v.duration));
    if (S.metrics) {
      m.stalls = S.metrics.stalls || 0;
      let buf = S.metrics.bufferMs || 0;
      if (S.metrics.stallStart) buf += Date.now() - S.metrics.stallStart;
      m.bufferMs = buf;
    }
    if (m.live) {
      const bad = m.bufferAhead < 1.5 || m.stalls >= 3 || m.dropped > 30;
      const warn = m.bufferAhead < 4 || m.stalls >= 1 || m.dropped > 5;
      m.status = bad ? 'bad' : warn ? 'warn' : 'good';
    } else {
      const ratio = m.totalFrames ? m.dropped / m.totalFrames : 0;
      m.status = (m.stalls >= 3 || ratio > 0.05) ? 'bad' : (m.stalls >= 1 || ratio > 0.01) ? 'warn' : 'good';
    }
    return m;
  }
  function fmtBitrate(kbps) { if (!kbps) return '—'; return kbps >= 1000 ? (kbps / 1000).toFixed(2) + ' Mbps' : Math.round(kbps) + ' kbps'; }
  function statusWord(s) { return s === 'good' ? 'Bom' : s === 'bad' ? 'Ruim' : 'Atenção'; }
  function updateStatsPanel() {
    const panel = $('#pvStatsPanel'); const mini = $('#pvMetricsMini');
    const m = computeMetrics();
    if (mini) {
      const cls = m.status === 'good' ? 'm-good' : m.status === 'bad' ? 'm-bad' : 'm-warn';
      mini.innerHTML = `<span class="m-pill ${cls}">● ${statusWord(m.status)}</span><span class="m-pill">${esc(m.res)}</span><span class="m-pill">${fmtBitrate(m.bitrateKbps)}</span><span class="m-pill">${m.fps ? m.fps + ' fps' : '— fps'}</span><span class="m-pill">buf ${m.bufferAhead.toFixed(1)}s</span>${m.live && m.latency !== null ? `<span class="m-pill">lat ${m.latency.toFixed(1)}s</span>` : ''}`;
    }
    if (!panel || !S.statsOpen) return;
    const cls = m.status === 'good' ? 'good' : m.status === 'bad' ? 'bad' : 'warn';
    panel.innerHTML = `
      <div class="row-between mb-8"><strong>Estatísticas ao vivo</strong><span class="st-badge ${cls}">${statusWord(m.status)}</span></div>
      <div class="st-row"><span>Resolução</span><span>${esc(m.res)}</span></div>
      <div class="st-row"><span>Qualidade</span><span>${esc(m.quality)} · ${esc(m.level)}</span></div>
      <div class="st-row"><span>Bitrate estimado</span><span>${fmtBitrate(m.bitrateKbps)}</span></div>
      <div class="st-row"><span>FPS / refresh</span><span>${m.fps ? m.fps + ' fps' : '—'}</span></div>
      <div class="st-row"><span>Buffer à frente</span><span>${m.bufferAhead.toFixed(1)} s</span></div>
      <div class="st-row"><span>Latência ao vivo</span><span>${m.latency !== null ? m.latency.toFixed(1) + ' s' : '—'}</span></div>
      <div class="st-row"><span>Frames perdidos</span><span>${m.dropped}/${m.totalFrames}</span></div>
      <div class="st-row"><span>Stalls</span><span>${m.stalls}</span></div>
      <div class="st-row"><span>Buffering total</span><span>${(m.bufferMs / 1000).toFixed(1)} s</span></div>
      <div class="st-row"><span>Velocidade</span><span>${(($('#pvVideo') && $('#pvVideo').playbackRate) || 1).toFixed(2)}x</span></div>
      <div class="st-row"><span>Protocolo</span><span>${esc(m.protocol)}</span></div>
      <div class="row mt-8"><button class="btn btn-sm" id="pvDiagFromPanel">🩺 Diagnóstico</button></div>`;
    const d = $('#pvDiagFromPanel'); if (d) d.onclick = openDiagnostics;
  }
  function resetMetrics() {
    S.metrics = { stalls: 0, bufferMs: 0, stallStart: 0, fps: 0, frames: 0, lastTs: 0, lastQ: null };
    S.lastQ = null;
    const mini = $('#pvMetricsMini'); if (mini) mini.innerHTML = '';
  }
  function startMetrics() {
    const v = $('#pvVideo'); if (!v) return;
    if (!S.metrics) resetMetrics();
    if (!S.metricsBound) {
      S.metricsBound = true;
      v.addEventListener('waiting', () => { if (S.metrics && !S.metrics.stallStart) S.metrics.stallStart = Date.now(); });
      const endStall = () => { if (S.metrics && S.metrics.stallStart) { S.metrics.stalls++; S.metrics.bufferMs += Date.now() - S.metrics.stallStart; S.metrics.stallStart = 0; } };
      v.addEventListener('playing', endStall);
      v.addEventListener('canplay', endStall);
      v.addEventListener('timeupdate', () => { if (S.metrics) { const now = performance.now(); if (S.metrics.lastTs && !S.rvfcId) { const dt = (now - S.metrics.lastTs) / 1000; if (dt > 0.05) { const f = (v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality().totalVideoFrames : 0); if (S.metrics.lastFrames !== undefined) { const df = f - S.metrics.lastFrames; if (df > 0 && dt < 2) S.metrics.fps = df / dt; } S.metrics.lastFrames = f; } } S.metrics.lastTs = now; } });
      v.addEventListener('loadedmetadata', () => { S.metrics = { stalls: 0, bufferMs: 0, stallStart: 0, fps: 0, frames: 0, lastTs: 0, lastQ: null }; });
    }
    const liteM = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
    if (!liteM && typeof v.requestVideoFrameCallback === 'function' && !S.rvfcId) {
      const cb = (now, meta) => {
        if (!S.metrics) S.metrics = { stalls: 0, bufferMs: 0, stallStart: 0, fps: 0, frames: 0 };
        const ts = meta && meta.mediaTime !== undefined ? meta.mediaTime : now / 1000;
        if (S.metrics.frames > 0 && S.metrics.lastFrameTs !== undefined) {
          const dt = ts - S.metrics.lastFrameTs;
          if (dt > 0.001) S.metrics.fps = S.metrics.fps ? S.metrics.fps * 0.8 + (1 / dt) * 0.2 : 1 / dt;
        }
        S.metrics.frames++; S.metrics.lastFrameTs = ts;
        if (S.mounted) S.rvfcId = v.requestVideoFrameCallback(cb); else S.rvfcId = null;
      };
      try { S.rvfcId = v.requestVideoFrameCallback(cb); } catch (_) {}
    }
    if (S.metricsTimer) clearInterval(S.metricsTimer);
    S.metricsTimer = setInterval(() => { if (S.mounted) updateStatsPanel(); }, liteM ? 2500 : 1000);
    updateStatsPanel();
  }
  function openDiagnostics() {
    const m = computeMetrics(); const ch = currentChannel();
    const cls = m.status === 'good' ? 'good' : m.status === 'bad' ? 'bad' : 'warn';
    const tips = [];
    if (m.bufferAhead < 2) tips.push('Buffer baixo: verifique a conexão ou reduza a qualidade manualmente no seletor de qualidade.');
    if (m.stalls > 0) tips.push(`${m.stalls} stall(s) detectado(s): tente uma qualidade menor ou outro stream alternativo.`);
    if (m.dropped > 10) tips.push('Muitos frames perdidos: feche outras abas/apps ou reduza a resolução.');
    if (!tips.length) tips.push('Stream saudável: buffer, bitrate e fps dentro do esperado.');
    A().openModal({
      title: '🩺 Diagnóstico do stream',
      wide: true,
      body: `<div class="stack" style="gap:10px">
        <div class="row"><span class="st-badge ${cls}" style="padding:4px 12px;border-radius:20px;font-weight:700">${statusWord(m.status)}</span><strong>${esc(ch ? ch.name : '—')}</strong></div>
        <div class="grid grid-2">
          <div class="ai-answer">Resolução: ${esc(m.res)}\nQualidade: ${esc(m.quality)} (${esc(m.level)})\nBitrate estimado: ${fmtBitrate(m.bitrateKbps)}\nFPS: ${m.fps || '—'}\nProtocolo: ${esc(m.protocol)}</div>
          <div class="ai-answer">Buffer à frente: ${m.bufferAhead.toFixed(1)} s\nLatência ao vivo: ${m.latency !== null ? m.latency.toFixed(1) + ' s' : '—'}\nStalls: ${m.stalls}\nBuffering total: ${(m.bufferMs / 1000).toFixed(1)} s\nFrames perdidos: ${m.dropped}/${m.totalFrames}</div>
        </div>
        <div class="notice blue small"><strong>Dicas:</strong><br>${tips.map((t) => '• ' + esc(t)).join('<br>')}<br>• O player usa buffer de 30s (máx. 60s) e reconexão automática com backoff em falhas de rede.</div>
        <div class="small muted">URL: <span class="mono" style="word-break:break-all">${esc(ch ? ch.url : '')}</span></div>
      </div>`,
      footer: `<button class="btn" data-close>Fechar</button>`,
    });
  }
  function populateQuality(hls) {
    const sel = $('#pvQuality'); if (!sel || !hls || !hls.levels) return;
    const heights = Array.from(new Set(hls.levels.map((l) => l.height).filter(Boolean))).sort((a, b) => b - a);
    if (!heights.length) { sel.classList.add('hidden'); return; }
    sel.classList.remove('hidden');
    sel.innerHTML = `<option value="-1">Auto</option>` + heights.map((h) => `<option value="${h}">${h >= 2160 ? '4K' : h >= 1080 ? 'FHD' : h >= 720 ? 'HD' : 'SD'} ${h}p</option>`).join('');
    sel.value = String(S.qualityManual >= 0 && heights.includes(S.qualityManual) ? S.qualityManual : -1);
    sel.onchange = () => {
      const h = Number(sel.value);
      S.qualityManual = h;
      if (!S.hls) return;
      if (h < 0) { S.hls.currentLevel = -1; S.hls.nextLevel = -1; A().toast('Qualidade: automática', 'info', 1500); }
      else { const idx = S.hls.levels.findIndex((l) => l.height === h); if (idx >= 0) { S.hls.currentLevel = idx; S.hls.loadLevel = idx; A().toast('Qualidade manual: ' + h + 'p', 'info', 1500); } }
      updateQualityLabel();
    };
  }
  function updateQualityLabel() {
    const sel = $('#pvQuality'); if (!sel) return;
    if (S.hls && S.hls.currentLevel >= 0 && S.hls.levels && S.hls.levels[S.hls.currentLevel] && S.qualityManual < 0) {
      const h = S.hls.levels[S.hls.currentLevel].height; if (h) sel.value = String(h);
    }
  }
  function epgSub(ch) {
    try {
      if (!window.IPTVEpg) return '';
      const r = window.IPTVEpg.progFor(ch);
      if (r && r.now) return ' · ' + r.now[2].slice(0, 28);
    } catch (_) {}
    return '';
  }
  function refreshEpgAndMeta(ch) {
    try {
      const mb = $('#pvMetaBadges');
      if (mb && window.IPTVEpg) mb.innerHTML = window.IPTVEpg.meta.metaBadgesHtml(ch);
      if (window.IPTVEpg) window.IPTVEpg.updateNowPlayingEpg();
    } catch (_) {}
  }

  // ---------- Janela flutuante (Document Picture-in-Picture) ----------
  async function toggleDocPip() {
    const v = $('#pvVideo'); const ch = currentChannel();
    if (!v || !ch) return;
    if (S.docPip) { try { S.docPip.close(); } catch (_) {} S.docPip = null; return; }
    const dp = window.documentPictureInPicture;
    if (!dp || typeof dp.requestWindow !== 'function') {
      A().toast('Document Picture-in-Picture não é suportado neste navegador. Use o botão PiP do vídeo ou "Abrir em janela estendida".', 'info', 5000);
      return;
    }
    try {
      const pip = await dp.requestWindow({ width: 480, height: 270 });
      S.docPip = pip;
      window.__docPipOpened = true;
      const hasDom = pip && pip.document && pip.document.body;
      if (hasDom) {
        try {
          pip.document.body.style.cssText = 'margin:0;background:#000;overflow:hidden;display:flex;align-items:center;justify-content:center;height:100vh';
          const parent = v.parentNode; const next = v.nextSibling;
          v.style.width = '100vw'; v.style.height = '100vh'; v.style.objectFit = 'contain';
          pip.document.body.appendChild(v);
          pip.addEventListener('pagehide', () => {
            try { v.style.width = ''; v.style.height = ''; if (parent) parent.insertBefore(v, next); } catch (_) {}
            S.docPip = null;
          });
        } catch (_) {}
      }
      A().toast('Janela flutuante aberta — ela fica sempre visível sobre outros apps.', 'ok', 2500);
    } catch (e) {
      A().toast('Não foi possível abrir a janela flutuante: ' + (e.message || e), 'err', 4500);
    }
  }

  // ---------- Janela estendida / segunda tela ----------
  async function moveWindowToOtherScreen(w) {
    if (typeof window.getScreenDetails !== 'function') return false;
    try {
      const details = await window.getScreenDetails();
      const screens = (details && details.screens) || [];
      if (screens.length < 2) return false;
      const cur = window.screen || {};
      const other = screens.find((s) => s !== details.currentScreen && (s.availLeft !== cur.availLeft || s.availTop !== cur.availTop)) || screens.find((s) => s !== details.currentScreen) || screens[1];
      if (!other) return false;
      const x = other.availLeft !== undefined ? other.availLeft : (other.left || 0);
      const y = other.availTop !== undefined ? other.availTop : (other.top || 0);
      const ww = other.availWidth || other.width || 1280;
      const hh = other.availHeight || other.height || 720;
      if (typeof w.moveTo === 'function') w.moveTo(x, y);
      if (typeof w.resizeTo === 'function') w.resizeTo(ww, hh);
      window.__extendedMovedTo = [x, y];
      A().toast('Janela movida para a segunda tela 🖥', 'ok', 3000);
      return true;
    } catch (_) { return false; }
  }
  function openExtendedWindow(ch) {
    if (!ch) { A().toast('Escolha um canal primeiro para abrir na janela estendida.', 'info'); return null; }
    let w = null;
    try { w = window.open('', 'iptv_extended', 'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no'); } catch (_) { w = null; }
    if (!w) { A().toast('O navegador bloqueou a janela. Permita pop-ups para este site e tente novamente.', 'err', 5000); return null; }
    try {
      const url = ch.url;
      const isHls = A().isHlsUrl(url);
      const doc = w.document;
      doc.open();
      doc.write('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + esc(ch.name) + ' — Lenny TV (janela estendida)</title><style>html,body{margin:0;height:100%;background:#000;color:#fff;font-family:system-ui,sans-serif;overflow:hidden}video{width:100vw;height:100vh;object-fit:contain;background:#000}#t{position:fixed;top:10px;left:12px;background:rgba(0,0,0,.55);padding:6px 10px;border-radius:8px;font-size:13px;pointer-events:none}</style></head><body><div id="t">' + esc(ch.name) + ' · Janela estendida — pressione F para tela cheia</div><video id="v" autoplay playsinline controls></video>' +
        '<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js"><\/script>' +
        '<script>(function(){var v=document.getElementById("v"),u=' + JSON.stringify(url) + ',hls=' + (isHls ? 'true' : 'false') + ';' +
        'function go(){if(hls&&window.Hls&&Hls.isSupported()){var h=new Hls();h.loadSource(u);h.attachMedia(v);h.on(Hls.Events.MANIFEST_PARSED,function(){v.play().catch(function(){})});}else{v.src=u;v.play().catch(function(){})}}' +
        'go();document.addEventListener("keydown",function(e){if(e.key==="f"||e.key==="F"){if(document.fullscreenElement){document.exitFullscreen()}else{document.documentElement.requestFullscreen().catch(function(){})}}});' +
        '})();<\/script></body></html>');
      doc.close();
    } catch (_) { /* ambiente de teste/mock */ }
    try { w.focus(); } catch (_) {}
    try { const p = w.document && w.document.documentElement && w.document.documentElement.requestFullscreen && w.document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
    moveWindowToOtherScreen(w);
    A().toast('Player aberto em janela separada — arraste para a outra tela ou use o guia de tela estendida.', 'ok', 4000);
    return w;
  }
  function openExtendGuide() {
    const hasWM = typeof window.getScreenDetails === 'function';
    A().openModal({
      title: 'Abrir em segunda tela / tela estendida',
      wide: true,
      body: `
        <div class="stack" style="gap:12px">
          <div class="notice blue small">Estender o vídeo para uma <strong>TV física</strong> depende do sistema operacional (HDMI, estender monitores, espelhar tela) ou de um aparelho de streaming. O painel abre o player em uma janela separada em tela cheia e, quando o navegador suporta a Window Management API, move essa janela para o outro monitor automaticamente. <strong>Suporte a múltiplas telas neste navegador: ${hasWM ? 'sim' : 'não (use o guia abaixo)'}</strong>.</div>
          <div class="row">
            <button class="btn btn-primary" id="extOpenBtn">🖥 Abrir em janela estendida agora</button>
            <button class="btn" id="extMoveBtn" ${hasWM ? '' : 'disabled title="Window Management API indisponível neste navegador"'}>Mover para outra tela</button>
          </div>
          <div class="ext-steps">
            <div class="ext-step"><strong>Windows 10/11</strong>Pressione <span class="kbd">Win</span> + <span class="kbd">P</span> → escolha <em>Estender</em> (segunda tela) ou <em>Duplicar</em>. Arraste a janela do player para o monitor/TV e pressione <span class="kbd">F</span> para tela cheia. Para TV por cabo use HDMI (ou adaptador USB-C/DisplayPort → HDMI).</div>
            <div class="ext-step"><strong>Android (celular/tablet)</strong>Configurações rápidas → <em>Smart View</em> / <em>Transmitir</em> / <em>SmartThings</em> → escolha a TV (espelhamento). Para estender, use Samsung DeX ou um TV Box com app de IPTV carregando o arquivo .m3u baixado em Playlists.</div>
            <div class="ext-step"><strong>iPhone / iPad / Mac</strong>Central de Controle → <em>Espelhamento de Tela</em> (ou AirPlay no player) → escolha a Apple TV/TV. No Mac, use <em>AirPlay para Mac</em> ou um monitor externo por USB-C/HDMI e arraste a janela para ele.</div>
            <div class="ext-step"><strong>TV antiga (sem smart)</strong>HDMI é a forma mais universal: conecte o PC/celular na TV (adaptador HDMI), selecione a entrada HDMI e use o player em tela cheia. Alternativa: Chromecast/Fire TV/TV Box na HDMI com app de IPTV usando o .m3u exportado.</div>
            <div class="ext-step"><strong>Janela sempre visível</strong>Use <em>Janela flutuante (Document PiP)</em> no player para manter o vídeo sobre outros apps, ou o <em>Picture-in-Picture</em> do vídeo. No Chrome/Edge, "Transmitir guia" espelha esta aba para o Chromecast.</div>
            <div class="ext-step"><strong>Dica de fluidez</strong>Mantenha PC/celular e TV na mesma rede Wi-Fi (5 GHz), use <span class="kbd">F</span> para tela cheia, e prefira HDMI para canais ao vivo em alta qualidade sem compressão de espelhamento.</div>
          </div>
        </div>`,
      footer: `<button class="btn" data-close>Fechar</button>`,
      onMount(root, close) {
        root.querySelector('#extOpenBtn').onclick = () => { const ch = currentChannel(); close(); openExtendedWindow(ch); };
        root.querySelector('#extMoveBtn').onclick = () => { moveWindowToOtherScreen(window).then((ok) => { if (!ok) A().toast('Não foi possível mover a janela — arraste-a para a outra tela.', 'info', 3500); }); };
      },
    });
  }

  // ---------- Mini-player ----------
  function ensureMiniEls() {
    let el = $('#miniPlayer');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'miniPlayer';
    el.className = 'hidden';
    el.innerHTML = `<div class="mini-head"><span class="mt" id="miniTitle">Mini player</span><button id="miniPlay" title="Play/Pause" aria-label="Play/Pause">⏸</button><button id="miniExpand" title="Voltar ao Player" aria-label="Voltar ao Player">⤢</button><button id="miniClose" title="Fechar mini player" aria-label="Fechar mini player">✕</button></div><div id="miniSlot"></div>`;
    document.body.appendChild(el);
    $('#miniClose', el).onclick = () => closeMini(true);
    $('#miniExpand', el).onclick = () => { const id = S.mini && S.mini.chId; closeMini(true); if (id) { S.pendingChannel = id; A().navigate('player'); } };
    $('#miniPlay', el).onclick = () => { const v = $('#miniVideo'); if (!v) return; if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); };
    return el;
  }
  function startMini(v, ch) {
    const el = ensureMiniEls();
    const slot = $('#miniSlot', el);
    const hls = S.hls; S.hls = null;
    try { v.removeAttribute('controls'); } catch (_) {}
    v.id = 'miniVideo';
    v.classList.remove('hidden');
    v.style.width = '100%'; v.style.height = '168px';
    slot.innerHTML = '';
    slot.appendChild(v);
    S.mini = { chId: ch.id, hls };
    $('#miniTitle', el).textContent = ch.name || 'Mini player';
    el.classList.remove('hidden');
    try { const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
    v.addEventListener('play', () => { const b = $('#miniPlay'); if (b) b.textContent = '⏸'; });
    v.addEventListener('pause', () => { const b = $('#miniPlay'); if (b) b.textContent = '▶'; });
  }
  function closeMini(stop) {
    if (!S.mini) { const el = $('#miniPlayer'); if (el) el.classList.add('hidden'); return; }
    const mini = S.mini; S.mini = null;
    const v = $('#miniVideo');
    if (mini.hls) { try { mini.hls.destroy(); } catch (_) {} }
    if (v) {
      try { v.pause(); v.removeAttribute('src'); v.load(); } catch (_) {}
      try { v.remove(); } catch (_) {}
    }
    const el = $('#miniPlayer'); if (el) el.classList.add('hidden');
    if (stop !== false) S.token++;
  }

  function leave(opts = {}) {
    if (!S.mounted) return;
    const v = $('#pvVideo'); const ch = currentChannel();
    const canMini = !opts.noMini && v && ch && !A().isEmbedUrl(ch.url) && !v.paused && !v.ended && v.currentTime > 0.2;
    S.mounted = false;
    savePosition(true);
    stopScreenShare();
    if (S.keyHandler) { document.removeEventListener('keydown', S.keyHandler); S.keyHandler = null; }
    if (S.fsHandler) {
      document.removeEventListener('fullscreenchange', S.fsHandler);
      document.removeEventListener('webkitfullscreenchange', S.fsHandler);
      S.fsHandler = null;
    }
    clearTimeout(S.hideTimer);
    if (document.fullscreenElement) { try { document.exitFullscreen(); } catch (_) {} }
    if (S.docPip) { try { S.docPip.close(); } catch (_) {} S.docPip = null; }
    if (canMini) {
      startMini(v, ch);
    } else {
      S.token++;
      stopPlayback();
      if (v) { try { v.removeAttribute('src'); v.load(); } catch (_) {} }
    }
    closeDrawer();
    S.currentId = null;
    S.pendingAutoPlay = false;
    S.rows = [];
    S.viewCache = null;
    S.sortedCache = null;
  }

  function openChannel(id) {
    const ch = getChannel(id);
    if (!ch) return;
    const sinfo = (window.IPTVSeries && window.IPTVSeries.infoFor && !(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite())) ? window.IPTVSeries.infoFor(ch.id) : null;
    if (A().state.route === 'player' && S.mounted) {
      if (sinfo) setView({ type: 'series', id: sinfo.key });
      else if (ch.sourceId && A().db.sources.some((s) => s.id === ch.sourceId)) setView({ type: 'source', id: ch.sourceId });
      else setView(null);
      loadChannel(ch, { autoplay: true });
    } else {
      S.pendingChannel = id;
      A().navigate('player');
    }
  }
  function openSeries(key) {
    S.pendingView = { type: 'series', id: key };
    S.pendingChannel = null;
    S.pendingAutoPlay = true;
    if (A().state.route === 'player' && S.mounted) {
      setView(S.pendingView); S.pendingView = null; S.pendingAutoPlay = false;
      const list = orderedList(); if (list.length) loadChannel(list[0], { autoplay: true });
    } else A().navigate('player');
  }
  function openSource(id) {
    S.pendingView = { type: 'source', id };
    S.pendingChannel = null;
    S.pendingAutoPlay = true;
    if (A().state.route === 'player' && S.mounted) {
      setView(S.pendingView); S.pendingView = null; S.pendingAutoPlay = false;
      const list = orderedList(); if (list.length) loadChannel(list[0], { autoplay: true });
    } else A().navigate('player');
  }
  function openPlaylist(id) {
    S.pendingView = { type: 'playlist', id };
    S.pendingChannel = null;
    S.pendingAutoPlay = true;
    if (A().state.route === 'player' && S.mounted) {
      setView(S.pendingView); S.pendingView = null; S.pendingAutoPlay = false;
      const list = orderedList(); if (list.length) loadChannel(list[0], { autoplay: true });
    } else A().navigate('player');
  }

  window.IPTVPlayer = { mount, leave, openChannel, openSource, openPlaylist, openSeries, importFile, loadChannel, nextChannel, prevChannel, goPrevChannel, toggleStats, toggleDocPip, openExtendedWindow, moveWindowToOtherScreen, openExtendGuide, closeMini, _state: S , computeMetrics, openDiagnostics, populateQuality, renderSide, getDisplayChannels};
})();
