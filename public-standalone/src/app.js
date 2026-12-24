/* Lenny TV — versão standalone (arquivo único, funciona via file://) */
(function () {
  'use strict';

  const P = window.IPTVParsers;
  const QR = window.IPTVQR;
  const DB_KEY = 'iptv-panel-standalone-v1';

  // ---------- Helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const fmtNum = (n) => Number(n || 0).toLocaleString('pt-BR');
  const fmtDate = (iso) => {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch (_) { return '—'; }
  };
  const timeAgo = (iso) => {
    if (!iso) return 'nunca';
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'agora';
    if (s < 3600) return `há ${Math.floor(s / 60)} min`;
    if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
    return `há ${Math.floor(s / 86400)} d`;
  };
  const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const uid = (prefix = 'id') => prefix + '_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const slug = (s) => String(s || 'playlist').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'playlist';

  function downloadBlob(filename, content, mime) {
    downloadBlobObj(new Blob([content], { type: mime || 'application/octet-stream' }), filename);
  }
  function downloadBlobObj(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 800);
  }
  function normText(v) {
    return String(v === undefined || v === null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  let _qCache = new WeakMap();
  function searchKey(c) {
    let v = _qCache.get(c);
    if (v === undefined) { v = normText((c.name || '') + ' ' + (c.group || '') + ' ' + (c.source || '') + ' ' + (c.url || '')); _qCache.set(c, v); }
    return v;
  }
  let _nCache = new WeakMap();
  function nameKey(c) {
    let v = _nCache.get(c);
    if (v === undefined) { v = normText(c.name || ''); _nCache.set(c, v); }
    return v;
  }

  // ---------- Toasts ----------
  function toast(message, type = 'info', ms = 3500) {
    const root = $('#toasts');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const icons = {
      ok: '<svg class="t-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 13l4 4L19 7"/></svg>',
      err: '<svg class="t-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M6 6l12 12M18 6L6 18"/></svg>',
      info: '<svg class="t-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/></svg>',
    };
    el.innerHTML = `${icons[type] || icons.info}<div>${esc(message)}</div>`;
    root.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; el.style.transition = 'all .2s'; setTimeout(() => el.remove(), 220); }, ms);
  }

  // ---------- Modal ----------
  function openModal({ title, body, footer = '', wide = false, onMount, onClose }) {
    const root = $('#modalRoot');
    root.innerHTML = `
      <div class="modal-backdrop" data-backdrop>
        <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
          <div class="modal-head"><h3>${esc(title)}</h3><button class="close-x" data-close aria-label="Fechar">×</button></div>
          <div class="modal-body">${body}</div>
          ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
        </div>
      </div>`;
    let closed = false;
    const close = () => {
      if (closed) return; closed = true;
      if (window._playerCleanup) { try { window._playerCleanup(); } catch (_) {} window._playerCleanup = null; }
      root.innerHTML = '';
      if (onClose) { try { onClose(); } catch (_) {} }
    };
    root.querySelector('[data-close]').onclick = close;
    root.querySelector('[data-backdrop]').onclick = (e) => { if (e.target === e.currentTarget) close(); };
    window._closeModal = close;
    if (onMount) onMount(root, close);
    return close;
  }
  function confirmDialog(message, { title = 'Confirmar ação', confirmText = 'Confirmar', danger = true } = {}) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (val) => { if (done) return; done = true; resolve(val); };
      openModal({
        title,
        body: `<p style="margin:0;color:var(--muted)">${esc(message)}</p>`,
        footer: `<button class="btn" data-cancel>Cancelar</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(confirmText)}</button>`,
        onMount(root, closeFn) {
          root.querySelector('[data-cancel]').onclick = () => { closeFn(); finish(false); };
          root.querySelector('[data-ok]').onclick = () => { closeFn(); finish(true); };
          const prevClose = window._closeModal;
          window._closeModal = () => { prevClose && prevClose(); finish(false); };
        },
      });
    });
  }
  async function copyText(text, label = 'Copiado!') {
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (!ok) throw new Error('copy failed');
      }
      toast(label, 'ok', 1800);
    } catch (_) { toast('Não foi possível copiar automaticamente. Selecione o texto manualmente.', 'err'); }
  }

  // ---------- Icons ----------
  const ICON = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5.5v13l11-6.5-11-6.5z"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4l10-10-4-4L4 16v4zM14 6l4 4"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 13l4 4L19 7"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M12 5v14M5 12h14"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8L12 3.6z"/></svg>',
    ban: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/></svg>',
    unlock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 017.5-2"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 4v11M7 11l5 5 5-5M4 20h16"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20V9M7 13l5-5 5 5M4 4h16"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
    qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM19 19h2v2h-2zM14 19h2v2h-2zM19 14h2v2h-2z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.2 1.2M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.2-1.2"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    tv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="12" rx="2.5"/><path d="M8 21h8M12 17v4M9.5 9.5l4 2.3-4 2.3V9.5z" fill="currentColor" stroke="none"/></svg>',
  };

  // ---------- Database (IndexedDB com fallback para localStorage) ----------
  let db = null;
  let saveTimer = null;
  let savePromise = Promise.resolve();
  let dbVer = 0;
  let idbPromise = null;
  let idbOk = false;
  let storageWarned = false;
  const IDB_NAME = 'iptv-panel-db';
  const IDB_STORE = 'kv';
  const SETTINGS_KEY = 'iptv-panel-settings-v1';

  function openIdb() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve) => {
      if (!('indexedDB' in window)) return resolve(null);
      let settled = false;
      const finish = (v) => { if (settled) return; settled = true; resolve(v); };
      const timer = setTimeout(() => finish(null), 5000);
      try {
        const req = indexedDB.open(IDB_NAME, 2);
        req.onupgradeneeded = () => { try { for (const st of [IDB_STORE, 'epg']) { if (!req.result.objectStoreNames.contains(st)) req.result.createObjectStore(st); } } catch (_) {} };
        req.onsuccess = () => { clearTimeout(timer); finish(req.result); };
        req.onerror = () => { clearTimeout(timer); finish(null); };
        req.onblocked = () => { clearTimeout(timer); finish(null); };
      } catch (_) { clearTimeout(timer); finish(null); }
    });
    return idbPromise;
  }
  function idbGet(key, store) {
    return openIdb().then((d) => {
      if (!d) throw new Error('IndexedDB indisponível');
      return new Promise((res, rej) => {
        try {
          const st = store || IDB_STORE;
          const tx = d.transaction(st, 'readonly');
          const rq = tx.objectStore(st).get(key);
          rq.onsuccess = () => res(rq.result);
          rq.onerror = () => rej(rq.error);
        } catch (e) { rej(e); }
      });
    });
  }
  function idbDel(key, store) {
    return openIdb().then((d) => {
      if (!d) throw new Error('IndexedDB indisponível');
      return new Promise((res, rej) => {
        try { const st = store || IDB_STORE; const tx = d.transaction(st, 'readwrite'); tx.objectStore(st).delete(key); tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); } catch (e) { rej(e); }
      });
    });
  }
  function idbSet(key, val, store) {
    return openIdb().then((d) => {
      if (!d) throw new Error('IndexedDB indisponível');
      return new Promise((res, rej) => {
        try {
          const st = store || IDB_STORE;
          const tx = d.transaction(st, 'readwrite');
          tx.objectStore(st).put(val, key);
          tx.oncomplete = () => res(true);
          tx.onerror = () => rej(tx.error);
          tx.onabort = () => rej(tx.error || new Error('Transação abortada'));
        } catch (e) { rej(e); }
      });
    });
  }
  function warnStorageOnce() {
    if (storageWarned) return;
    storageWarned = true;
    toast('Não foi possível salvar no armazenamento local (limite atingido). Exporte um backup e remova canais.', 'err', 7000);
  }

  function defaultSettings() {
    return { liteMode: null, catalogCleared: false, deletePassword: '1234', concurrency: 6, timeoutMs: 6000, pageSize: 60, lastHealthCheck: null, player: { lastChannelId: '', volume: 1, muted: false, rate: 1, showAdult: false, activeView: null, positions: {}, openGroups: [], closedGroups: [] } };
  }

  const ADULT_TXT_RE = /(?:^|[^a-z])(xxx|adulto|adult|porn|porno|porn[oô]|18\+|\+18|sexo|sexual|sex|nude|nudes|er[oó]tic|erotica|playboy|onlyfans|hentai|orgia|putaria|prostitut|acompanhante|swinger|fetish|brasileirinhas|hot ?\d|sexy|sensual|strip|camgirl|livecam)(?:[^a-z]|$)/i;
  function classifyChannelType(ch) {
    const name = String(ch.name || ''), group = String(ch.group || ''), url = String(ch.url || '');
    const all = group + ' ' + name + ' ' + url;
    if (ch.type === 'adult' || ADULT_TXT_RE.test(all)) return 'adult';
    if (/(\bS\d{1,2}[\s._-]*E(?:P)?\d{1,3}\b|\b\d{1,2}x\d{1,3}\b|\btemporada\s*\d|\bseason\s*\d|\bepis[oó]dio\s*\d|\bep\.?\s*\d|\bcap[ií]tulo\s*\d|\bcap\s*\d)/i.test(name) || /(s[eé]ries?|series|temporada|season|anime|novela|dorama)/i.test(group)) return 'series';
    if (/(filme|filmes|movie|movies|cinema|lan[cç]amento|vod|telecine)/i.test(group)) return 'movie';
    if (/(canais?|ao vivo|tv\b|televis|aberta|aberto|live|not[ií]cias|esport|news|sport)/i.test(group) && !/\.(mp4|mkv|avi|mov|webm|m4v|wmv|flv)(\?|$)/i.test(url)) return 'live';
    if (/\.(mp4|mkv|avi|mov|webm|m4v|wmv|flv)(\?|$)/i.test(url)) return 'movie';
    if (/\.(m3u8|ts)(\?|$)/i.test(url) || /\/live\//i.test(url)) return 'live';
    if (/\(\d{4}\)/.test(name)) return 'movie';
    return ch.type || 'live';
  }
  let _adCache = new WeakMap();
  function clearChannelCaches(c) {
    if (c) { _adCache.delete(c); _qCache.delete(c); _nCache.delete(c); return; }
    _adCache = new WeakMap(); _qCache = new WeakMap(); _nCache = new WeakMap();
    try { if (window.IPTVEpg && window.IPTVEpg.taxonomy && window.IPTVEpg.taxonomy.clearCache) window.IPTVEpg.taxonomy.clearCache(); } catch (_) {}
  }
  function isAdultChannel(ch) {
    if (!ch) return false;
    const c = _adCache.get(ch); if (c !== undefined) return c;
    const v = ch.type === 'adult' || ADULT_TXT_RE.test(String(ch.groupOriginal !== undefined ? ch.groupOriginal : ch.group || '') + ' ' + String(ch.name || '') + ' ' + String(ch.url || ''));
    _adCache.set(ch, v);
    return v;
  }
  function adultUnlockedNow() { return !!(db && db.settings && db.settings.adultUnlocked); }
  function normalizeChannelTypes(channels, reclassify) {
    let n = 0;
    for (let i = 0; i < channels.length; i++) {
      const c = channels[i];
      if (isAdultChannel(c)) { if (c.type !== 'adult') { c.type = 'adult'; n++; } continue; }
      if (reclassify) { const t = classifyChannelType(c); if (t !== 'adult' && t !== c.type) { c.type = t; n++; } }
    }
    return n;
  }
  function reclassifyChannels() {
    clearChannelCaches();
    const n = normalizeChannelTypes(db.channels, true);
    save(); return n;
  }
  function fromSeedChannel(c) {
    return {
      id: c.id || uid('ch'),
      name: c.name || 'Sem nome',
      url: c.url || '',
      logo: c.logo || '',
      group: c.group || 'Sem grupo',
      type: c.type || 'live',
      source: c.source || '',
      sourceId: c.sourceId || '',
      tvgId: c.tvgId || '',
      status: c.status || 'unknown',
      latencyMs: c.latencyMs || 0,
      httpStatus: c.httpStatus || 0,
      checkedAt: c.checkedAt || null,
      blocked: !!c.blocked,
      favorite: !!c.favorite,
      opts: c.opts || null,
      addedAt: c.addedAt || new Date().toISOString(),
    };
  }

  function seedDb() {
    const seed = window.__IPTV_SEED__ || { sources: [], channels: [] };
    const now = new Date().toISOString();
    const sources = (seed.sources || []).map((s) => ({
      id: s.id, name: s.name, type: s.type || 'catalog', url: s.url || '', enabled: s.enabled !== false,
      note: s.note || '', count: 0, status: 'ok', lastRefreshAt: s.lastRefreshAt || now, addedAt: s.addedAt || now,
    }));
    const channels = (seed.channels || []).map(fromSeedChannel);
    for (const s of sources) s.count = channels.filter((c) => c.sourceId === s.id).length;
    return { version: 1, settings: defaultSettings(), sources, channels, playlists: [] };
  }

  async function hydrateDb(data) {
    db = data;
    db.settings = Object.assign(defaultSettings(), db.settings || {});
    if (!db.settings.player || typeof db.settings.player !== 'object') db.settings.player = defaultSettings().player;
    db.playlists = Array.isArray(db.playlists) ? db.playlists : [];
    db.channels = Array.isArray(db.channels) ? db.channels : [];
    db.sources = Array.isArray(db.sources) ? db.sources : [];
    db.sources = db.sources.map((s) => Object.assign({ enabled: true, count: 0, status: 'ok', note: '', url: '', type: 'url' }, s));
    const lite = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
    const raw = db.channels;
    const mapped = new Array(raw.length);
    const CH = lite ? 2000 : 8000;
    for (let i = 0; i < raw.length; i += CH) {
      const end = Math.min(raw.length, i + CH);
      for (let j = i; j < end; j++) {
        const c = fromSeedChannel(raw[j]);
        try { if (isAdultChannel(c)) c.type = 'adult'; } catch (_) {}
        mapped[j] = c;
      }
      if (end < raw.length) await new Promise((r) => setTimeout(r, 0));
    }
    db.channels = mapped;
    const counts = new Map();
    for (let i = 0; i < db.channels.length; i++) counts.set(db.channels[i].sourceId, (counts.get(db.channels[i].sourceId) || 0) + 1);
    for (const s2 of db.sources) s2.count = counts.get(s2.id) || 0;
    dbVer++;
  }

  async function loadDbAsync() {
    let loaded = null;
    try {
      loaded = await idbGet('db');
      if (loaded) idbOk = true;
    } catch (_) { loaded = null; }
    if (!loaded) {
      try {
        const raw = localStorage.getItem(DB_KEY);
        if (raw) loaded = JSON.parse(raw);
      } catch (_) { loaded = null; }
    }
    if (loaded && Array.isArray(loaded.channels) && Array.isArray(loaded.sources)) {
      await hydrateDb(loaded);
      try { const st = await idbGet('settings'); if (st && typeof st === 'object') db.settings = Object.assign(db.settings, st); } catch (_) {}
    } else {
      db = seedDb();
      db._freshSeed = true;
      try {
        const sraw = localStorage.getItem(SETTINGS_KEY);
        if (sraw) db.settings = Object.assign(db.settings, JSON.parse(sraw));
      } catch (_) {}
      await saveNow();
    }
    // migração: se havia dados só no localStorage e o IndexedDB está disponível, persiste lá
    if (!idbOk) {
      const existing = await idbGet('db').catch(() => null);
      if (!existing) await saveNow();
    }
  }
  async function loadDbAsync() {
    let loaded = null;
    try {
      loaded = await idbGet('db');
      if (loaded) idbOk = true;
    } catch (_) { loaded = null; }
    if (loaded && loaded._chunked) {
      // canais gravados em blocos (db_ch_0..N) — leitura em partes para não bloquear a thread
      const total = Math.max(0, Number(loaded._chunks) || 0);
      const chans = [];
      for (let i = 0; i < total; i++) {
        try {
          const part = await idbGet('db_ch_' + i);
          if (Array.isArray(part)) for (let j = 0; j < part.length; j += 5000) {
            Array.prototype.push.apply(chans, part.slice(j, j + 5000));
            await new Promise((r) => setTimeout(r, 0));
          }
        } catch (_) {}
        await new Promise((r) => setTimeout(r, 0));
      }
      loaded.channels = chans;
      delete loaded._chunked;
    }
    if (!loaded) {
      try {
        const raw = localStorage.getItem(DB_KEY);
        if (raw) loaded = JSON.parse(raw);
      } catch (_) { loaded = null; }
    }
    if (loaded && Array.isArray(loaded.channels) && Array.isArray(loaded.sources)) {
      await hydrateDb(loaded);
    } else {
      db = seedDb();
      try {
        const sraw = localStorage.getItem(SETTINGS_KEY);
        if (sraw) db.settings = Object.assign(db.settings, JSON.parse(sraw));
      } catch (_) {}
      await saveNow();
    }
    // migração: se havia dados só no localStorage e o IndexedDB está disponível, persiste lá
    if (!idbOk) {
      const existing = await idbGet('db').catch(() => null);
      if (!existing) await saveNow();
    }
  }
  function saveNow() {
    clearTimeout(saveTimer); saveTimer = null;
    const snapshot = db;
    if (!snapshot) return Promise.resolve();
    dbVer++;
    savePromise = (async () => {
      let ok = false;
      try {
        if (snapshot.channels.length > 6000) {
          // grava em blocos de 8000 canais (leitura/escrita sem long task no celular)
          const CH = 3000;
          const total = Math.ceil(snapshot.channels.length / CH);
          for (let i = 0; i < total; i++) {
            await idbSet('db_ch_' + i, snapshot.channels.slice(i * CH, (i + 1) * CH));
            if (i % 2 === 1) await new Promise((r) => setTimeout(r, 0));
          }
          const prevChunks = Number(snapshot._chunks) || 0;
          for (let i = total; i < prevChunks; i++) { try { await idbDel('db_ch_' + i); } catch (_) {} }
          const meta = Object.assign({}, snapshot, { channels: [], _chunked: true, _chunks: total, channelCount: snapshot.channels.length });
          await idbSet('db', meta);
          try { snapshot._chunks = total; } catch (_) {}
        } else {
          if (snapshot._chunks) { for (let i = 0; i < snapshot._chunks; i++) { try { await idbDel('db_ch_' + i); } catch (_) {} } snapshot._chunks = 0; }
          await idbSet('db', snapshot);
        }
        ok = true; idbOk = true;
      } catch (_) { ok = false; }
      if (!ok) {
        try { if (snapshot.channels.length <= 5000) localStorage.setItem(DB_KEY, JSON.stringify(snapshot)); else warnStorageOnce(); } catch (_) { warnStorageOnce(); }
      }
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(snapshot.settings || {})); } catch (_) {}
    })();
    return savePromise;
  }
  function saveNow() {
    clearTimeout(saveTimer); saveTimer = null;
    const snapshot = db;
    if (!snapshot) return Promise.resolve();
    dbVer++;
    savePromise = (async () => {
      let ok = false;
      try { await idbSet('db', snapshot); ok = true; idbOk = true; } catch (_) { ok = false; }
      if (!ok) {
        try { localStorage.setItem(DB_KEY, JSON.stringify(snapshot)); } catch (_) { warnStorageOnce(); }
      }
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(snapshot.settings || {})); } catch (_) {}
    })();
    return savePromise;
  }
  function saveSettingsOnly() {
    if (!db) return;
    clearTimeout(saveTimer); saveTimer = null;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(db.settings || {})); } catch (_) {}
    try { idbSet('settings', db.settings || {}).catch(() => {}); } catch (_) {}
  }
  function save() {
    dbVer++;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveNow(); }, 220);
  }
  function flushSave() {
    clearTimeout(saveTimer); saveTimer = null;
    return saveNow();
  }
  const yieldToUI = () => new Promise((resolve) => setTimeout(resolve, 0));

  // ---------- Domain helpers ----------
  const KIND_LABEL = { live: 'Ao vivo', movie: 'Filme', series: 'Série', adult: 'Adulto' };
  const KIND_PLURAL = { live: 'Ao vivo', movie: 'Filmes', series: 'Séries', adult: 'Adulto' };
  const KIND_BADGE = { live: 'badge-green', movie: 'badge-purple', series: 'badge-blue', adult: 'badge-amber' };

  let statsCache = null, statsCacheVer = -1;
  function stats() {
    if (statsCache && statsCacheVer === dbVer) return statsCache;
    const s = {
      total: db.channels.length, online: 0, offline: 0, unknown: 0, blocked: 0, favorite: 0,
      byType: { live: 0, movie: 0, series: 0, adult: 0 },
      sources: db.sources.length, enabledSources: db.sources.filter((x) => x.enabled !== false).length,
      playlists: db.playlists.length,
      groupCounts: {}, lastHealthCheck: db.settings.lastHealthCheck,
    };
    const gc = s.groupCounts;
    for (const c of db.channels) {
      if (c.status === 'online') s.online++;
      else if (c.status === 'offline') s.offline++;
      else s.unknown++;
      if (c.blocked) s.blocked++;
      if (c.favorite) s.favorite++;
      s.byType[c.type] = (s.byType[c.type] || 0) + 1;
      gc[c.group] = (gc[c.group] || 0) + 1;
    }
    s.topGroups = Object.entries(gc).map(([group, count]) => ({ group, count })).sort((a, b) => b.count - a.count || a.group.localeCompare(b.group));
    statsCache = s; statsCacheVer = dbVer;
    return s;
  }
  let groupsCache = null, groupsCacheVer = -1;
  function groupsList() {
    if (groupsCache && groupsCacheVer === dbVer) return groupsCache;
    const map = new Map();
    for (const c of db.channels) map.set(c.group, (map.get(c.group) || 0) + 1);
    groupsCache = Array.from(map.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    groupsCacheVer = dbVer;
    return groupsCache;
  }
  function getChannel(id) { return db.channels.find((c) => c.id === id); }
  function normalizeUrlKey(u) { return String(u || '').trim().toLowerCase().replace(/\/+$/, ''); }

  // ---------- Import ----------
  function addItemsAsSource(items, sourceName, sourceType, sourceUrl, rawContent) {
    const existingUrls = new Set(db.channels.map((c) => normalizeUrlKey(c.url)));
    const existingNameUrl = new Set(db.channels.map((c) => (c.name + '|' + normalizeUrlKey(c.url)).toLowerCase()));
    const source = {
      id: uid('src'), name: sourceName || 'Lista importada', type: sourceType || 'upload', url: sourceUrl || '',
      enabled: true, note: '', count: 0, status: 'ok', lastRefreshAt: new Date().toISOString(), addedAt: new Date().toISOString(),
    };
    let added = 0, skipped = 0, adultSkipped = 0;
    const fresh = [];
    for (const it of items) {
      const urlKey = normalizeUrlKey(it.url);
      if (!urlKey) { skipped++; continue; }
      if (it.kind === 'adult') adultSkipped++; // canais adultos são guardados, mas ficam ocultos por padrão
      if (existingUrls.has(urlKey) || existingNameUrl.has((it.name + '|' + urlKey).toLowerCase())) { skipped++; continue; }
      existingUrls.add(urlKey);
      existingNameUrl.add((it.name + '|' + urlKey).toLowerCase());
      fresh.push(fromSeedChannel({
        id: uid('ch'), name: it.name, url: it.url, logo: it.logo || '', group: it.group || 'Sem grupo',
        type: classifyChannelType({ name: it.name, url: it.url, group: it.group, type: it.kind || 'live' }), source: source.name, sourceId: source.id, tvgId: it.tvgId || '',
        opts: it.opts || null,
        addedAt: new Date().toISOString(),
      }));
      added++;
    }
    if (!fresh.length) return { added: 0, skipped, source: null, adultSkipped };
    if (sourceType === 'upload' && rawContent && rawContent.length < 1500000) source.raw = rawContent;
    source.count = added;
    db.sources.push(source);
    // push em blocos (evita estourar o limite de argumentos com listas gigantes)
    for (let i = 0; i < fresh.length; i += 4000) Array.prototype.push.apply(db.channels, fresh.slice(i, i + 4000));
    save();
    return { added, skipped, source, adultSkipped };
  }

  // ---------- Importação rápida (listas grandes, em chunks) ----------
  function makeM3ULineParser() {
    let pending = null, pendingOpts = {}, lastGroup = '';
    function feed(raw) {
      const line = raw.trim();
      if (!line) return null;
      if (line.charCodeAt(0) === 35) { // '#'
        if (/^#EXTINF/i.test(line)) {
          const sp = P.splitExtinf(line);
          const a = P.parseAttrs(sp.meta);
          const group = P.cleanName(a['group-title'] || a.group || lastGroup || '');
          pending = {
            name: P.cleanName(sp.name) || P.cleanName(a['tvg-name']) || 'Sem nome',
            tvgId: a['tvg-id'] || '', tvgName: a['tvg-name'] || '', logo: a['tvg-logo'] || a.logo || '',
            group, chno: a['tvg-chno'] || a.channel_number || '', catchup: a.catchup || '', catchupSource: a['catchup-source'] || '',
          };
          pendingOpts = {};
          if (a['http-referrer']) pendingOpts.referrer = a['http-referrer'];
          if (a['http-user-agent']) pendingOpts.userAgent = a['http-user-agent'];
        } else if (/^#EXTGRP\s*:/i.test(line)) {
          lastGroup = P.cleanName(line.replace(/^#EXTGRP\s*:/i, ''));
          if (pending) pending.group = pending.group || lastGroup;
        } else if (/^#EXTVLCOPT\s*:/i.test(line)) {
          const v = line.replace(/^#EXTVLCOPT\s*:/i, '');
          const i = v.indexOf('=');
          if (i > 0) {
            const k = v.slice(0, i).trim().toLowerCase(), val = v.slice(i + 1).trim();
            if (k === 'http-user-agent') pendingOpts.userAgent = val;
            else if (k === 'http-referrer' || k === 'http-referer') pendingOpts.referrer = val;
            else pendingOpts[k] = val;
          }
        } else if (/^#KODIPROP\s*:/i.test(line)) {
          const v = line.replace(/^#KODIPROP\s*:/i, '');
          const i = v.indexOf('=');
          if (i > 0) { pendingOpts.kodi = pendingOpts.kodi || {}; pendingOpts.kodi[v.slice(0, i).trim()] = v.slice(i + 1).trim(); }
        }
        return null;
      }
      const url = P.cleanUrl(line);
      if (!P.isHttpUrl(url)) { pending = null; pendingOpts = {}; return null; }
      if (!pending) pending = { name: url.split('/').pop().split('?')[0] || 'Sem nome', group: lastGroup || '', tvgId: '', tvgName: '', logo: '', chno: '', catchup: '' };
      const item = {
        name: pending.name, url, logo: P.cleanUrl(pending.logo), group: pending.group || 'Sem grupo',
        tvgId: pending.tvgId, tvgName: pending.tvgName, chno: pending.chno, catchup: pending.catchup,
        catchupSource: pending.catchupSource, opts: Object.keys(pendingOpts).length ? pendingOpts : undefined,
      };
      pending = null; pendingOpts = {};
      return P.normalizeItem(item);
    }
    return { feed };
  }

  async function* readBlobLines(blob, chunkBytes = 2 * 1024 * 1024) {
    const dec = new TextDecoder('utf-8');
    let carry = '';
    let offset = 0;
    while (offset < blob.size) {
      const end = Math.min(blob.size, offset + chunkBytes);
      const buf = await blob.slice(offset, end).arrayBuffer();
      offset = end;
      const text = carry + dec.decode(buf, { stream: offset < blob.size });
      const lines = text.split(/\r?\n/);
      carry = lines.pop() || '';
      yield { lines, offset };
    }
    if (carry) yield { lines: [carry], offset: blob.size };
  }

  /** Importa um Blob/File (M3U, TXT, JSON, XSPF, PLS, W3U...) com progresso e cancelamento. */
  async function importBlobSmart(blob, opts = {}) {
    const { name = 'Lista importada', sourceType = 'upload', sourceUrl = '', format = '', onProgress, isCancelled } = opts;
    const total = blob.size || 0;
    let head = '';
    try { head = new TextDecoder('utf-8').decode(await blob.slice(0, 8192).arrayBuffer()).replace(/^\uFEFF/, ''); } catch (_) {}
    let fmt = format || P.detectFormat(head);
    if (fmt === 'w3u') fmt = 'm3u';
    const report = (info) => { if (onProgress) { try { onProgress(info); } catch (_) {} } };
    report({ phase: 'Lendo arquivo...', channels: 0, lines: 0, bytes: 0, totalBytes: total });

    if (total <= 350 * 1024) {
      const text = await blob.text();
      if (isCancelled && isCancelled()) return { cancelled: true };
      const items = P.parseContent(text, format);
      report({ phase: 'Processando...', channels: items.length, lines: 0, bytes: total, totalBytes: total });
      const r = addItemsAsSource(items, name, sourceType, sourceUrl, sourceType === 'upload' ? text : null);
      return Object.assign({ cancelled: false }, r);
    }

    if (fmt === 'm3u' || fmt === 'txt') {
      const existingUrls = new Set();
      for (const c of db.channels) existingUrls.add(normalizeUrlKey(c.url));
      const source = {
        id: uid('src'), name, type: sourceType, url: sourceUrl || '', enabled: true, note: '',
        count: 0, status: 'ok', lastRefreshAt: new Date().toISOString(), addedAt: new Date().toISOString(),
      };
      const fresh = [];
      const nowIso = new Date().toISOString();
      const parser = fmt === 'm3u' ? makeM3ULineParser() : null;
      let skipped = 0, adultCount = 0, lines = 0, cancelled = false;
      const addItems = (its) => {
        for (let i = 0; i < its.length; i++) {
          const it = its[i];
          if (!it || !it.url) { skipped++; continue; }
          const k = normalizeUrlKey(it.url);
          if (!k || existingUrls.has(k)) { skipped++; continue; }
          existingUrls.add(k);
          if (it.kind === 'adult') adultCount++;
          fresh.push(fromSeedChannel({
            id: 'ch_' + source.id.slice(-8) + '_' + fresh.length.toString(36),
            name: it.name, url: it.url, logo: it.logo || '', group: it.group || 'Sem grupo',
            type: classifyChannelType({ name: it.name, url: it.url, group: it.group, type: it.kind || 'live' }), source: name, sourceId: source.id, tvgId: it.tvgId || '',
            opts: it.opts || null, addedAt: nowIso,
          }));
        }
      };
      let txtBuf = [];
      for await (const chunk of readBlobLines(blob)) {
        lines += chunk.lines.length;
        if (fmt === 'm3u') {
          for (let i = 0; i < chunk.lines.length; i++) {
            const it = parser.feed(chunk.lines[i]);
            if (it) addItems([it]);
          }
        } else {
          for (let i = 0; i < chunk.lines.length; i++) txtBuf.push(chunk.lines[i]);
          if (txtBuf.length >= 4000) { addItems(P.parseTXT(txtBuf.join('\n'))); txtBuf = []; }
        }
        report({ phase: 'Processando lista...', channels: fresh.length, lines, bytes: chunk.offset, totalBytes: total });
        if (isCancelled && isCancelled()) { cancelled = true; break; }
        await yieldToUI();
      }
      if (!cancelled && txtBuf.length) { addItems(P.parseTXT(txtBuf.join('\n'))); txtBuf = []; }
      if (cancelled) return { cancelled: true };
      if (!fresh.length) return { cancelled: false, added: 0, skipped, source: null, adultSkipped: adultCount };
      source.count = fresh.length;
      db.sources.push(source);
      for (let i = 0; i < fresh.length; i += 4000) Array.prototype.push.apply(db.channels, fresh.slice(i, i + 4000));
      save();
      report({ phase: 'Concluído', channels: fresh.length, lines, bytes: total, totalBytes: total });
      return { cancelled: false, added: fresh.length, skipped, source, adultSkipped: adultCount };
    }

    // Outros formatos grandes: leitura única + parser dedicado
    const text = await blob.text();
    if (isCancelled && isCancelled()) return { cancelled: true };
    const items = P.parseContent(text, format);
    const r = addItemsAsSource(items, name, sourceType, sourceUrl, null);
    report({ phase: 'Concluído', channels: items.length, lines: 0, bytes: total, totalBytes: total });
    return Object.assign({ cancelled: false }, r);
  }

  /** Modal de progresso para importação (barra + contagem + cancelar). */
  function openImportProgress(title, onCancelled) {
    let cancelled = false;
    let closed = false;
    const close = openModal({
      title: title || 'Importando lista...',
      body: `
        <div class="stack" style="gap:10px">
          <div class="row" style="gap:10px"><div class="spinner" style="width:22px;height:22px;flex-shrink:0"></div><strong id="impPhase">Preparando...</strong><span style="flex:1"></span><span class="small muted" id="impCount"></span></div>
          <div class="progress"><div class="progress-bar" id="impBar"></div></div>
          <div class="small muted" id="impDetail"></div>
          <div class="row"><button class="btn btn-sm btn-danger" id="impCancelBtn">Cancelar importação</button></div>
        </div>`,
      footer: '',
      onMount(root) {
        root.querySelector('#impCancelBtn').onclick = () => { cancelled = true; if (onCancelled) { try { onCancelled(); } catch (_) {} } };
      },
      onClose() { cancelled = true; if (onCancelled) { try { onCancelled(); } catch (_) {} } },
    });
    const origClose = close;
    return {
      isCancelled: () => cancelled,
      update(info) {
        if (closed || cancelled) return;
        const root = $('#modalRoot');
        if (!root || !root.querySelector('#impPhase')) return;
        const phase = root.querySelector('#impPhase');
        const count = root.querySelector('#impCount');
        const bar = root.querySelector('#impBar');
        const detail = root.querySelector('#impDetail');
        const pct = info.totalBytes ? Math.min(100, Math.round((info.bytes || 0) / info.totalBytes * 100)) : 100;
        if (phase) phase.textContent = info.phase || 'Processando...';
        if (bar) bar.style.width = pct + '%';
        if (count) count.textContent = `${fmtNum(info.channels || 0)} canais${info.lines ? ' · ' + fmtNum(info.lines) + ' linhas' : ''}`;
        if (detail) detail.textContent = info.totalBytes ? `${pct}% · ${(info.bytes / 1048576).toFixed(1)} MB de ${(info.totalBytes / 1048576).toFixed(1)} MB` : '';
      },
      close() { closed = true; if (!cancelled) origClose(); else { const r = $('#modalRoot'); if (r) r.innerHTML = ''; } },
    };
  }

  // ---------- Router ----------
  const state = {
    route: 'dashboard',
    channels: { search: '', group: '', type: '', sourceId: '', status: '', favoritesOnly: false, page: 1, selected: new Set(), sort: 'name', cat: '' },
    checker: { running: false, cancel: false, total: 0, done: 0, online: 0, offline: 0, unknown: 0, current: '', controllers: new Set() },
    importRaw: null,
  };

  const ROUTES = {
    home: { title: 'Início', sub: 'Seu catálogo, favoritos e continuar assistindo', render: renderHomeView },
    dashboard: { title: 'Dashboard', sub: 'Visão geral do seu painel', render: renderDashboard },
    player: { title: 'Player', sub: 'Assista sua lista M3U como no VLC — com TV, tela cheia e PiP', render: renderPlayerView },
    series: { title: 'Séries', sub: 'Sua lista de séries organizada por temporada e episódio', render: renderSeriesView },
    tv: { title: 'Modo TV', sub: 'Interface para TV: TV ao vivo, Filmes e Séries com controle remoto', render: renderTvView },
    canais: { title: 'Canais', sub: 'Gerencie todos os canais importados', render: renderChannels },
    fontes: { title: 'Fontes', sub: 'Listas M3U, Xtream, TXT, JSON, XSPF, PLS e W3U', render: renderSources },
    playlists: { title: 'Playlists', sub: 'Gere arquivos M3U/TXT prontos para os apps de IPTV', render: renderPlaylists },
    checador: { title: 'Checador de saúde', sub: 'Teste se os streams estão online (no navegador)', render: renderChecker },
    servidor: { title: 'Servidor', sub: 'Listas salvas no servidor (Firestore) — todos os visitantes podem usar', render: renderServerView },
    config: { title: 'Configurações', sub: 'Preferências, backup, nuvem, IA e aviso legal', render: renderConfig },
  };
  function renderHomeView(view) {
    if (window.IPTVHome) { window.IPTVHome.render(view); return; }
    renderDashboard(view);
  }
  function renderTvView(view) {
    if (window.IPTVTV) { window.IPTVTV.render(view); return; }
    view.innerHTML = `<div class="card"><div class="notice">Módulo Modo TV não carregado.</div></div>`;
  }
  function renderSeriesView(view) {
    if (window.IPTVSeries) { window.IPTVSeries.render(view); return; }
    view.innerHTML = `<div class="card"><div class="notice">Módulo de séries não carregado.</div></div>`;
  }
  function renderServerView(view) {
    if (window.IPTVServer) { window.IPTVServer.renderServerView(view); return; }
    view.innerHTML = `<div class="card"><div class="notice">Módulo do servidor não carregado.</div></div>`;
  }

  function renderPlayerView(view) {
    if (window.IPTVPlayer) { window.IPTVPlayer.mount(view); return; }
    view.innerHTML = `<div class="card"><div class="notice">Player não carregado.</div></div>`;
  }

  function navigate(route) {
    if (!ROUTES[route]) route = 'home';
    if (state.route === 'player' && route !== 'player' && window.IPTVPlayer) { try { window.IPTVPlayer.leave(); } catch (_) {} }
    state.route = route;
    try { history.replaceState({}, '', '#' + route); } catch (_) {}
    $$('#nav .nav-item').forEach((b) => b.classList.toggle('active', b.dataset.route === route));
    const r = ROUTES[route];
    $('#pageTitle').textContent = r.title;
    $('#pageSub').textContent = r.sub;
    closeSidebar();
    try { window.scrollTo(0, 0); } catch (_) {}
    const view = $('#view');
    view.innerHTML = `<div class="empty"><div class="spinner" style="margin:0 auto 12px"></div><div>Carregando...</div></div>`;
    try {
      r.render(view);
    } catch (e) {
      view.innerHTML = `<div class="card"><div class="notice">Erro ao carregar: ${esc(e.message)}</div></div>`;
    }
  }
  function closeSidebar() { const sb = $('#sidebar'); const ov = $('#sidebarOverlay'); if (sb) sb.classList.remove('open'); if (ov) ov.classList.remove('show'); }

  function refreshBadges() {
    const s = stats();
    $('#navChannels').textContent = fmtNum(s.total);
    $('#navSources').textContent = fmtNum(s.sources);
    $('#navPlaylists').textContent = fmtNum(s.playlists);
    if (window.IPTVSeries && window.IPTVSeries.navCount) { try { window.IPTVSeries.navCount(); } catch (_) {} }
    try { document.dispatchEvent(new CustomEvent('iptv:data')); } catch (_) {}
  }

  // ---------- DASHBOARD ----------
  function renderDashboard(view) {
    const s = stats();
    const maxGroup = Math.max(1, ...s.topGroups.slice(0, 10).map((g) => g.count));
    view.innerHTML = `
      <div class="stack">
        <div class="hero row-between">
          <div>
            <h2>Olá! 👋 Seu painel está pronto</h2>
            <div class="muted">Gerencie ${fmtNum(s.total)} canais, crie playlists e baixe arquivos M3U/TXT para qualquer app de IPTV.</div>
          </div>
          <div class="row">
            <button class="btn btn-primary" data-go="player">${ICON.tv} Abrir Player</button>
            <button class="btn" data-go="canais">${ICON.play} Ver canais</button>
            <button class="btn" data-go="fontes">${ICON.plus} Importar lista</button>
            <button class="btn" data-go="playlists">${ICON.plus} Nova playlist</button>
          </div>
        </div>

        <div class="grid grid-4">
          <div class="card stat" style="--glow:rgba(255,111,97,.18);--icon-bg:rgba(255,111,97,.18);--icon-color:#e6d2ff">
            <div class="stat-head"><span class="stat-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="13" rx="2.5"/><path d="M8 21h8M12 18v3"/></svg></span> Total de canais</div>
            <div class="stat-value">${fmtNum(s.total)}</div>
            <div class="stat-foot">${fmtNum(s.sources)} fontes · ${fmtNum(s.enabledSources)} ativas · ${fmtNum(s.playlists)} playlists</div>
          </div>
          <div class="card stat" style="--glow:rgba(37,208,122,.16);--icon-bg:rgba(37,208,122,.16);--icon-color:#6ee7b7">
            <div class="stat-head"><span class="stat-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 13l4 4L19 7"/></svg></span> Canais online</div>
            <div class="stat-value" style="color:#6ee7b7">${fmtNum(s.online)}</div>
            <div class="stat-foot">Última checagem: ${timeAgo(s.lastHealthCheck)}</div>
          </div>
          <div class="card stat" style="--glow:rgba(255,93,115,.14);--icon-bg:rgba(255,93,115,.15);--icon-color:#ff8fa3">
            <div class="stat-head"><span class="stat-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 6l12 12M18 6L6 18"/></svg></span> Canais offline</div>
            <div class="stat-value" style="color:#ff8fa3">${fmtNum(s.offline)}</div>
            <div class="stat-foot">${fmtNum(s.unknown)} desconhecidos · ${fmtNum(s.blocked)} bloqueados</div>
          </div>
          <div class="card stat" style="--glow:rgba(201,167,255,.14);--icon-bg:rgba(201,167,255,.14);--icon-color:#ddc8ff">
            <div class="stat-head"><span class="stat-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="17" r="3"/></svg></span> Playlists</div>
            <div class="stat-value">${fmtNum(s.playlists)}</div>
            <div class="stat-foot">${fmtNum(s.favorite)} canais favoritos</div>
          </div>
        </div>

        <div class="grid grid-2">
          <div class="card">
            <h3 class="card-title">Canais por grupo <span class="spacer"></span><span class="small muted">top ${Math.min(10, s.topGroups.length)} de ${s.topGroups.length} grupos</span></h3>
            ${s.topGroups.length ? `<div class="bars">${s.topGroups.slice(0, 10).map((g) => `
              <div class="bar-row" title="${esc(g.group)} — ${g.count} canais">
                <div class="bar-label">${esc(g.group)}</div>
                <div class="bar-track"><div class="bar-fill" style="width:${Math.max(3, Math.round(g.count / maxGroup * 100))}%"></div></div>
                <div class="bar-val">${fmtNum(g.count)}</div>
              </div>`).join('')}</div>` : '<div class="empty small">Nenhum canal importado ainda.</div>'}
            <div class="row mt-16">
              ${['live', 'movie', 'series', 'adult'].map((k) => `<span class="badge ${KIND_BADGE[k]}">${KIND_PLURAL[k]}: ${fmtNum(s.byType[k] || 0)}</span>`).join('')}
            </div>
          </div>

          <div class="stack">
            <div class="card">
              <h3 class="card-title">Atalhos</h3>
              <div class="row">
                <button class="btn btn-sm btn-primary" data-go="player">${ICON.tv} Abrir Player</button>
                <button class="btn btn-sm" data-go="fontes">${ICON.upload} Importar lista</button>
                <button class="btn btn-sm" data-go="playlists">${ICON.plus} Criar playlist</button>
                <button class="btn btn-sm" data-go="checador">${ICON.refresh} Checar canais</button>
                <button class="btn btn-sm" data-go="config">${ICON.download} Backup</button>
              </div>
              <div class="hr"></div>
              <div class="small muted">Tudo é salvo automaticamente no seu navegador (localStorage). Use <strong>Configurações → Exportar backup</strong> para guardar uma cópia em JSON.</div>
            </div>
            <div class="card">
              <h3 class="card-title">Fontes</h3>
              <div class="stack" style="gap:8px">
                ${db.sources.slice(0, 6).map((src) => `
                  <div class="row-between" style="gap:8px">
                    <div style="min-width:0">
                      <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:280px">${esc(src.name)}</div>
                      <div class="small muted">${fmtNum(src.count)} canais · ${src.enabled !== false ? 'ativa' : 'desativada'} · ${timeAgo(src.lastRefreshAt)}</div>
                    </div>
                    <span class="badge ${src.type === 'catalog' ? 'badge-blue' : src.type === 'upload' ? 'badge-purple' : src.type === 'manual' ? 'badge-gray' : 'badge-green'}">${src.type === 'catalog' ? 'Catálogo' : src.type === 'upload' ? 'Upload' : src.type === 'manual' ? 'Manual' : 'URL'}</span>
                  </div>`).join('') || '<div class="small muted">Nenhuma fonte.</div>'}
              </div>
              <button class="btn btn-sm mt-12" data-go="fontes">Gerenciar fontes</button>
            </div>
          </div>
        </div>

        <div class="grid grid-2">
          <div class="card">
            <h3 class="card-title">Canais por status</h3>
            <div class="pill-row">
              <span class="badge badge-green">Online: ${fmtNum(s.online)}</span>
              <span class="badge badge-red">Offline: ${fmtNum(s.offline)}</span>
              <span class="badge badge-gray">Desconhecido: ${fmtNum(s.unknown)}</span>
              <span class="badge badge-amber">Bloqueado: ${fmtNum(s.blocked)}</span>
            </div>
            <div class="small muted mt-12">Abra o <strong>Checador</strong> para testar os streams direto do navegador. Restrições de CORS podem marcar como "desconhecido" canais que funcionam em apps de IPTV.</div>
            <button class="btn btn-sm mt-12" data-go="checador">${ICON.refresh} Ir para o checador</button>
          </div>
          <div class="card">
            <h3 class="card-title">Playlists prontas</h3>
            ${s.playlists ? `<div class="small muted">Você tem ${fmtNum(s.playlists)} playlist(s). Gere arquivos .m3u, .m3u8 e .txt com os filtros que quiser.</div>` : '<div class="small muted">Nenhuma playlist criada. Crie uma para gerar arquivos M3U/TXT e QR Codes.</div>'}
            <button class="btn btn-sm mt-12" data-go="playlists">Gerenciar playlists</button>
          </div>
        </div>
      </div>`;
    view.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => navigate(b.dataset.go));
  }

  // ---------- CHANNELS ----------
  function healthLabel(c) {
    if (c.status === 'online') return `Online${c.latencyMs ? ' · ' + c.latencyMs + ' ms' : ''}${c.httpStatus ? ' · HTTP ' + c.httpStatus : ''}`;
    if (c.status === 'offline') return `Offline${c.httpStatus ? ' · HTTP ' + c.httpStatus : ''}`;
    return 'Desconhecido';
  }
  function statusBadge(c) {
    if (c.blocked) return '<span class="badge badge-amber">Bloqueado</span>';
    const cls = c.status === 'online' ? 'badge-green' : c.status === 'offline' ? 'badge-red' : 'badge-gray';
    const dot = c.status === 'online' ? 'dot-online' : c.status === 'offline' ? 'dot-offline' : 'dot-unknown';
    const txt = c.status === 'online' ? 'Online' : c.status === 'offline' ? 'Offline' : 'Desconhecido';
    return `<span class="status-inline" title="${esc(healthLabel(c))}"><span class="dot-status ${dot}"></span><span class="badge ${cls}">${txt}${c.status === 'online' && c.latencyMs ? ' · ' + c.latencyMs + 'ms' : ''}</span></span>`;
  }
  function logoHtml(c, cls = 'ch-logo') {
    const letter = (c.name || '?').charAt(0).toUpperCase();
    if (!c.logo) return `<div class="ch-logo-fallback">${esc(letter)}</div>`;
    return `<img class="${cls}" src="${esc(c.logo)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><div class="ch-logo-fallback" style="display:none">${esc(letter)}</div>`;
  }

  let chFilterCache = { key: '', list: null };
  function getFilteredChannels() {
    const f = state.channels;
    const key = [dbVer, f.search, f.group, f.type, f.sourceId, f.status, f.favoritesOnly ? 1 : 0, f.sort, f.cat || ''].join('|');
    if (chFilterCache.key === key && chFilterCache.list) return chFilterCache.list;
    const q = normText(f.search.trim());
    const qlow = String(f.search || '').trim().toLowerCase();
    const liteQ = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
    const hasQ = q.length > 0;
    const hasGroup = !!f.group, hasType = !!f.type, hasSource = !!f.sourceId, hasStatus = !!f.status, favOnly = !!f.favoritesOnly;
    const hasCat = !!f.cat; const tax = window.IPTVEpg && window.IPTVEpg.taxonomy;
    const status = f.status;
    const list = [];
    for (const c of db.channels) {
      const isAd = isAdultChannel(c);
      if (isAd) { if (!adultUnlockedNow()) continue; if (hasType && f.type !== 'adult') continue; } else if (hasType && c.type !== f.type) continue;
      if (!hasType && isAd && !adultUnlockedNow()) continue;
      if (hasGroup && c.group !== f.group) continue;
      if (hasCat && tax && tax.catOf(c).cat !== f.cat) continue;
      if (hasSource && c.sourceId !== f.sourceId) continue;
      if (favOnly && !c.favorite) continue;
      if (hasStatus) {
        if (status === 'blocked') { if (!c.blocked) continue; }
        else if (c.blocked || c.status !== status) continue;
      }
      if (hasQ) {
        if (liteQ) {
          const nm = String(c.name || '').toLowerCase();
          if (!nm.includes(qlow) && !String(c.group || '').toLowerCase().includes(qlow)) continue;
        } else if (!searchKey(c).includes(q)) continue;
      }
      list.push(c);
    }
    if (f.sort === 'group') {
      const gk = new Map();
      for (const c of list) gk.set(c, normText(c.group || ''));
      list.sort((a, b) => { const ag = gk.get(a), bg = gk.get(b); if (ag !== bg) return ag < bg ? -1 : 1; const an = nameKey(a), bn = nameKey(b); return an < bn ? -1 : an > bn ? 1 : 0; });
    }
    else if (f.sort === 'status') list.sort((a, b) => { const as = String(a.status), bs = String(b.status); if (as !== bs) return as < bs ? -1 : 1; return nameKey(a) < nameKey(b) ? -1 : nameKey(a) > nameKey(b) ? 1 : 0; });
    else if (f.sort === 'recent') list.sort((a, b) => String(b.addedAt || '').localeCompare(String(a.addedAt || '')));
    else if (window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite()) {
      // No modo leve, listas grandes ficam na ordem de importação (evita ordenar 75k no celular)
      if (list.length <= 5000) list.sort((a, b) => { const an = String(a.name || '').toLowerCase(), bn = String(b.name || '').toLowerCase(); return an < bn ? -1 : an > bn ? 1 : 0; });
    } else list.sort((a, b) => { const an = nameKey(a), bn = nameKey(b); return an < bn ? -1 : an > bn ? 1 : 0; });
    chFilterCache = { key, list };
    return list;
  }

  function renderChannels(view) {
    const f = state.channels;
    const groups = groupsList();
    view.innerHTML = `
      <div class="card">
        <div class="filters-row">
          <div class="search-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
            <input class="input" id="chSearch" placeholder="Buscar por nome, grupo ou URL..." value="${esc(f.search)}" autocomplete="off">
          </div>
          <select class="select" id="chGroup"><option value="">Todos os grupos</option>${(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite() ? groups.slice(0, 150) : groups).map((g) => `<option value="${esc(g.name)}" ${f.group === g.name ? 'selected' : ''}>${esc(g.name)} (${g.count})</option>`).join('')}</select>
          <select class="select" id="chType">
            <option value="">Todos os tipos</option>
            ${['live', 'movie', 'series', 'adult'].map((k) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${KIND_LABEL[k]}</option>`).join('')}
          </select>
          ${(() => { try { const tax = window.IPTVEpg && window.IPTVEpg.taxonomy; const cs = tax ? tax.categoryCounts(db.channels.filter((c) => c.type !== 'adult')) : []; return `<select class="select" id="chCat"><option value="">Todas as categorias</option>${cs.map((x) => `<option value="${esc(x.cat)}" ${f.cat === x.cat ? 'selected' : ''}>${esc(x.cat)} (${x.count})</option>`).join('')}</select>`; } catch (_) { return ''; } })()}
          <select class="select" id="chSource"><option value="">Todas as fontes</option>${db.sources.map((s) => `<option value="${esc(s.id)}" ${f.sourceId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
          <select class="select" id="chStatus">
            <option value="">Todos os status</option>
            <option value="online" ${f.status === 'online' ? 'selected' : ''}>Online</option>
            <option value="offline" ${f.status === 'offline' ? 'selected' : ''}>Offline</option>
            <option value="unknown" ${f.status === 'unknown' ? 'selected' : ''}>Desconhecido</option>
            <option value="blocked" ${f.status === 'blocked' ? 'selected' : ''}>Bloqueados</option>
          </select>
          <button class="btn btn-sm ${f.favoritesOnly ? 'btn-primary' : ''}" id="chFavBtn" title="Mostrar somente favoritos">${ICON.star} Favoritos</button>
          <button class="btn btn-sm" id="chClearFilters" title="Limpar filtros">Limpar filtros</button>
          <span style="flex:1"></span>
          <button class="btn btn-primary" id="addChannelBtn">${ICON.plus} Adicionar canal</button>
        </div>
        <div class="counter-row" id="chCounters"></div>
        <div id="bulkBar"></div>
        <div class="table-wrap">
          <table>
            <thead><tr>
              <th style="width:34px"><input type="checkbox" class="checkbox" id="chSelectAll" title="Selecionar todos da página"></th>
              <th>Canal</th><th>Grupo</th><th>Tipo</th><th>Status</th><th>Fonte</th><th style="width:196px">Ações</th>
            </tr></thead>
            <tbody id="chTbody"></tbody>
          </table>
        </div>
        <div class="pagination" id="chPagination"></div>
      </div>`;

    $('#chSearch').addEventListener('input', debounce((e) => { f.search = e.target.value; f.page = 1; renderChannelsTable(); }, 140));
    $('#chGroup').onchange = (e) => { f.group = e.target.value; f.page = 1; renderChannelsTable(); };
    $('#chType').onchange = (e) => { f.type = e.target.value; f.page = 1; renderChannelsTable(); };
    { const c = $('#chCat'); if (c) c.onchange = (e) => { f.cat = e.target.value; f.page = 1; renderChannelsTable(); }; }
    $('#chSource').onchange = (e) => { f.sourceId = e.target.value; f.page = 1; renderChannelsTable(); };
    $('#chStatus').onchange = (e) => { f.status = e.target.value; f.page = 1; renderChannelsTable(); };
    $('#chFavBtn').onclick = () => { f.favoritesOnly = !f.favoritesOnly; renderChannels(state.view); };
    $('#chClearFilters').onclick = () => {
      Object.assign(f, { search: '', group: '', type: '', sourceId: '', status: '', favoritesOnly: false, page: 1 });
      renderChannels(state.view);
    };
    $('#addChannelBtn').onclick = () => openChannelModal(null);
    $('#chSelectAll').onchange = (e) => {
      const items = state.pageItems || [];
      if (e.target.checked) items.forEach((it) => f.selected.add(it.id));
      else items.forEach((it) => f.selected.delete(it.id));
      renderChannelsTable();
    };
    if (window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite()) {
      const tb0 = $('#chTbody'); if (tb0) tb0.innerHTML = '<tr><td colspan="7"><div class="empty small">Carregando canais...</div></td></tr>';
      setTimeout(() => { try { renderChannelsTable(); } catch (_) {} }, 0);
    } else renderChannelsTable();
  }

  function renderChannelsTable() {
    const f = state.channels;
    const tbody = $('#chTbody');
    if (!tbody) return;
    const all = getFilteredChannels();
    const pageSize = Math.max(10, Number(db.settings.pageSize) || 60);
    const pages = Math.max(1, Math.ceil(all.length / pageSize));
    if (f.page > pages) f.page = pages;
    if (f.page < 1) f.page = 1;
    const items = all.slice((f.page - 1) * pageSize, f.page * pageSize);
    state.pageItems = items;
    state.pageIdSet = new Set(items.map((it) => it.id));

    const counters = $('#chCounters');
    if (counters) {
      let cOnline = 0, cOffline = 0, cUnknown = 0, cBlocked = 0, cFav = 0;
      for (let i = 0; i < all.length; i++) {
        const c = all[i];
        if (c.blocked) cBlocked++;
        else if (c.status === 'online') cOnline++;
        else if (c.status === 'offline') cOffline++;
        else cUnknown++;
        if (c.favorite) cFav++;
      }
      counters.innerHTML = `
        <span class="badge badge-purple">${fmtNum(all.length)} canais no filtro</span>
        <span class="badge badge-green">${fmtNum(cOnline)} online</span>
        <span class="badge badge-red">${fmtNum(cOffline)} offline</span>
        <span class="badge badge-gray">${fmtNum(cUnknown)} desconhecidos</span>
        <span class="badge badge-amber">${fmtNum(cBlocked)} bloqueados</span>
        <span class="badge badge-blue">${fmtNum(cFav)} favoritos</span>
        <span class="badge badge-gray">${fmtNum(db.channels.length)} no total</span>`;
    }

    if (!items.length) {
      tbody.innerHTML = `<tr><td colspan="7"><div class="empty"><h4>Nenhum canal encontrado</h4><div class="small">Ajuste os filtros ou importe uma lista na aba <strong>Fontes</strong>.</div></div></td></tr>`;
    } else {
      tbody.innerHTML = items.map((ch) => {
        const sel = f.selected.has(ch.id);
        return `<tr class="${sel ? 'selected' : ''}" data-id="${esc(ch.id)}">
          <td><input type="checkbox" class="checkbox ch-check" data-id="${esc(ch.id)}" ${sel ? 'checked' : ''}></td>
          <td><div class="ch-cell">${logoHtml(ch)}<div style="min-width:0"><div class="ch-name" title="${esc(ch.name)}">${esc(ch.name)}</div><div class="ch-sub" title="${esc(ch.url)}">${esc(ch.url)}</div></div></div></td>
          <td><span class="badge badge-gray" title="${esc(ch.group)}">${esc(ch.group.length > 22 ? ch.group.slice(0, 22) + '…' : ch.group)}</span></td>
          <td><span class="badge ${KIND_BADGE[ch.type] || 'badge-gray'}">${KIND_LABEL[ch.type] || ch.type}</span></td>
          <td class="status-cell">${statusBadge(ch)}</td>
          <td><span class="small muted" title="${esc(ch.source || '')}">${esc((ch.source || '—').slice(0, 22))}</span></td>
          <td><div class="ch-actions">
            <button class="btn btn-sm btn-ghost" data-act="openplayer" title="Abrir no Player (estilo VLC)">${ICON.tv}</button>
            <button class="btn btn-sm btn-ghost" data-act="play" title="Pré-visualizar">${ICON.play}</button>
            <button class="btn btn-sm btn-ghost fav-btn ${ch.favorite ? 'on' : ''}" data-act="fav" title="${ch.favorite ? 'Remover dos favoritos' : 'Favoritar'}">${ICON.star}</button>
            <button class="btn btn-sm btn-ghost" data-act="edit" title="Editar">${ICON.edit}</button>
            <button class="btn btn-sm btn-ghost" data-act="block" title="${ch.blocked ? 'Desbloquear' : 'Bloquear'}">${ch.blocked ? ICON.unlock : ICON.ban}</button>
            <button class="btn btn-sm btn-ghost" data-act="delete" title="Excluir" style="color:var(--red)">${ICON.trash}</button>
          </div></td>
        </tr>`;
      }).join('');
    }

    const pag = $('#chPagination');
    if (pag) {
      pag.innerHTML = `
        <button class="btn btn-sm" id="pgFirst" ${f.page <= 1 ? 'disabled' : ''}>«</button>
        <button class="btn btn-sm" id="pgPrev" ${f.page <= 1 ? 'disabled' : ''}>← Anterior</button>
        <span class="info">Página ${f.page} de ${pages} · ${fmtNum(all.length)} canais (${pageSize} por página)</span>
        <button class="btn btn-sm" id="pgNext" ${f.page >= pages ? 'disabled' : ''}>Próxima →</button>
        <button class="btn btn-sm" id="pgLast" ${f.page >= pages ? 'disabled' : ''}>»</button>`;
      $('#pgFirst').onclick = () => { f.page = 1; renderChannelsTable(); };
      $('#pgPrev').onclick = () => { f.page--; renderChannelsTable(); };
      $('#pgNext').onclick = () => { f.page++; renderChannelsTable(); };
      $('#pgLast').onclick = () => { f.page = pages; renderChannelsTable(); };
    }

    const bb = $('#bulkBar');
    if (bb) {
      const n = f.selected.size;
      bb.innerHTML = n ? `<div class="bulk-bar">
        <strong>${n} selecionado${n > 1 ? 's' : ''}</strong>
        <button class="btn btn-sm" id="bulkCheck">${ICON.check} Checar selecionados</button>
        <button class="btn btn-sm" id="bulkBlock">Bloquear</button>
        <button class="btn btn-sm" id="bulkUnblock">Desbloquear</button>
        <button class="btn btn-sm btn-danger" id="bulkDelete">Excluir</button>
        <button class="btn btn-sm btn-ghost" id="bulkClear">Limpar seleção</button>
      </div>` : '';
      if (n) {
        $('#bulkCheck').onclick = () => {
          const idSet = new Set(f.selected);
          const list = db.channels.filter((c) => idSet.has(c.id));
          startCheck(list);
          toast(`Checando ${fmtNum(list.length)} canal(is)...`, 'info');
        };
        $('#bulkBlock').onclick = () => bulkAction('block');
        $('#bulkUnblock').onclick = () => bulkAction('unblock');
        $('#bulkDelete').onclick = async () => {
          if (await confirmDialog(`Excluir ${n} canal(is) selecionado(s)? Esta ação não pode ser desfeita.`, { confirmText: 'Excluir' })) bulkAction('delete');
        };
        $('#bulkClear').onclick = () => { f.selected.clear(); renderChannelsTable(); };
      }
    }
    const allCb = $('#chSelectAll');
    if (allCb) allCb.checked = items.length > 0 && items.every((it) => f.selected.has(it.id));

    tbody.querySelectorAll('.ch-check').forEach((cb) => {
      cb.onchange = () => {
        if (cb.checked) f.selected.add(cb.dataset.id); else f.selected.delete(cb.dataset.id);
        renderChannelsTable();
      };
    });
    tbody.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.onclick = async () => {
        const tr = btn.closest('tr');
        const ch = getChannel(tr.dataset.id);
        if (!ch) return;
        const act = btn.dataset.act;
        if (act === 'play') openPlayer(ch);
        else if (act === 'openplayer') { if (window.IPTVPlayer) window.IPTVPlayer.openChannel(ch.id); }
        else if (act === 'edit') openChannelModal(ch);
        else if (act === 'fav') {
          ch.favorite = !ch.favorite; save(); renderChannelsTable(); refreshBadges();
          toast(ch.favorite ? 'Adicionado aos favoritos' : 'Removido dos favoritos', 'ok', 1500);
        } else if (act === 'block') {
          ch.blocked = !ch.blocked; save(); renderChannelsTable(); refreshBadges();
          toast(ch.blocked ? 'Canal bloqueado' : 'Canal desbloqueado', 'ok', 1800);
        } else if (act === 'delete') {
          if (await confirmDialog(`Excluir o canal "${ch.name}"?`, { confirmText: 'Excluir' })) {
            db.channels = db.channels.filter((x) => x.id !== ch.id);
            f.selected.delete(ch.id);
            recalcSourceCounts(); save();
            toast('Canal excluído', 'ok'); renderChannelsTable(); refreshBadges();
          }
        }
      };
    });
  }

  async function bulkAction(action) {
    const ids = Array.from(state.channels.selected);
    if (!ids.length) return;
    const idSet = new Set(ids);
    const label = action === 'delete' ? 'Excluindo' : action === 'block' ? 'Bloqueando' : 'Desbloqueando';
    toast(`${label} ${fmtNum(ids.length)} canal(is)...`, 'info', 1800);
    await yieldToUI();
    if (action === 'delete') {
      const out = [];
      for (let i = 0; i < db.channels.length; i++) {
        const c = db.channels[i];
        if (!idSet.has(c.id)) out.push(c);
        if ((i & 16383) === 16383) await yieldToUI();
      }
      db.channels = out;
      state.channels.selected.clear();
    } else {
      const val = action === 'block';
      for (let i = 0; i < db.channels.length; i++) {
        const c = db.channels[i];
        if (idSet.has(c.id)) c.blocked = val;
        if ((i & 16383) === 16383) await yieldToUI();
      }
    }
    recalcSourceCounts(); save(); renderChannelsTable(); refreshBadges();
    toast(action === 'delete' ? 'Canais excluídos' : action === 'block' ? 'Canais bloqueados' : 'Canais desbloqueados', 'ok');
  }

  function recalcSourceCounts() {
    const counts = new Map();
    for (const c of db.channels) counts.set(c.sourceId, (counts.get(c.sourceId) || 0) + 1);
    for (const s of db.sources) s.count = counts.get(s.id) || 0;
  }

  function openChannelModal(ch) {
    const editing = !!ch;
    openModal({
      title: editing ? 'Editar canal' : 'Adicionar canal manualmente',
      body: `<form id="chForm" class="form-grid">
        <div class="field full"><label>Nome *</label><input class="input" name="name" required value="${esc(ch ? ch.name : '')}" placeholder="Ex.: Meu Canal HD"></div>
        <div class="field full"><label>URL do stream *</label><input class="input" name="url" required value="${esc(ch ? ch.url : '')}" placeholder="https://exemplo.com/canal/index.m3u8"></div>
        <div class="field"><label>Grupo</label><input class="input" name="group" value="${esc(ch ? ch.group : '')}" placeholder="Ex.: Notícias"></div>
        <div class="field"><label>Tipo</label><select class="select" name="type">${['live', 'movie', 'series', 'adult'].map((k) => `<option value="${k}" ${(ch ? ch.type : 'live') === k ? 'selected' : ''}>${KIND_LABEL[k]}</option>`).join('')}</select></div>
        <div class="field"><label>Logo (URL)</label><input class="input" name="logo" value="${esc(ch ? ch.logo : '')}" placeholder="https://.../logo.png"></div>
        <div class="field"><label>EPG / tvg-id</label><input class="input" name="tvgId" value="${esc(ch ? ch.tvgId : '')}" placeholder="opcional"></div>
      </form>`,
      footer: `<button class="btn" data-cancel>Cancelar</button><button class="btn btn-primary" id="chSave">${editing ? 'Salvar alterações' : 'Adicionar canal'}</button>`,
      onMount(root, close) {
        root.querySelector('[data-cancel]').onclick = close;
        root.querySelector('#chSave').onclick = () => {
          const form = root.querySelector('#chForm');
          if (!form.reportValidity()) return;
          const fd = Object.fromEntries(new FormData(form).entries());
          const name = String(fd.name || '').trim();
          const url = String(fd.url || '').trim();
          if (!name || !url) { toast('Nome e URL são obrigatórios', 'err'); return; }
          if (editing) {
            Object.assign(ch, { name, url, group: String(fd.group || '').trim() || 'Sem grupo', type: fd.type, logo: String(fd.logo || '').trim(), tvgId: String(fd.tvgId || '').trim() });
            ch._q = undefined; ch._n = undefined;
            toast('Canal atualizado', 'ok');
          } else {
            let manual = db.sources.find((s) => s.id === 'manual');
            if (!manual) {
              manual = { id: 'manual', name: 'Canais manuais', type: 'manual', url: '', enabled: true, note: 'Canais adicionados manualmente', count: 0, status: 'ok', lastRefreshAt: new Date().toISOString(), addedAt: new Date().toISOString() };
              db.sources.push(manual);
            }
            db.channels.push(fromSeedChannel({
              id: uid('ch'), name, url, group: String(fd.group || '').trim() || 'Sem grupo', type: fd.type,
              logo: String(fd.logo || '').trim(), tvgId: String(fd.tvgId || '').trim(), source: manual.name, sourceId: manual.id,
              addedAt: new Date().toISOString(),
            }));
            toast('Canal adicionado', 'ok');
          }
          recalcSourceCounts(); save(); close();
          if (state.route === 'canais') renderChannelsTable(); else navigate('canais');
          refreshBadges();
        };
      },
    });
  }

  // ---------- PLAYER ----------
  let hlsLoading = null;
  function ensureHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (hlsLoading) return hlsLoading;
    hlsLoading = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js';
      let finished = false;
      const done = (val) => { if (finished) return; finished = true; resolve(val); };
      s.onload = () => done(window.Hls || null);
      s.onerror = () => done(null);
      setTimeout(() => done(window.Hls || null), 7000);
      document.head.appendChild(s);
    });
    return hlsLoading;
  }
  function isDirectMedia(url) { return /\.(mp4|webm|ogg|mov|m4v|mkv|ts)(\?|$)/i.test(url); }
  function isHlsUrl(url) { return /\.m3u8?(\?|$)/i.test(url) || /m3u8/i.test(url) || /\/live\//i.test(url); }
  function isEmbedUrl(url) {
    if (isDirectMedia(url) || isHlsUrl(url)) return false;
    return /(youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com|twitch\.tv|facebook\.com\/plugins|\.html?(\?|$))/i.test(url);
  }
  function toEmbedUrl(url) {
    try {
      const u = new URL(url);
      if (/(^|\.)youtube\.com$/i.test(u.hostname) && u.pathname === '/watch' && u.searchParams.get('v')) return `https://www.youtube.com/embed/${u.searchParams.get('v')}`;
      if (/youtu\.be$/i.test(u.hostname)) return `https://www.youtube.com/embed${u.pathname}`;
    } catch (_) {}
    return url;
  }
  function findAlternatives(ch) {
    const base = (ch.name || '').toLowerCase().replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    return db.channels.filter((c) => c.id !== ch.id && c.url !== ch.url && !c.blocked && (c.name || '').toLowerCase().replace(/\s*\([^)]*\)\s*/g, ' ').trim() === base).slice(0, 5);
  }

  function openPlayer(ch) {
    const offline = ch.status === 'offline';
    const statusHtml = statusBadge(ch);
    openModal({
      title: `Assistir: ${ch.name}`,
      wide: true,
      body: `
        <div class="player-shell" id="playerShell">
          <video id="playerVideo" controls playsinline autoplay muted></video>
          <div class="player-overlay" id="playerOverlay"><div class="spinner"></div><div>Carregando stream...</div></div>
        </div>
        <div class="player-info">
          <div class="row-between">
            <div class="row">${statusHtml}<span class="badge badge-gray">${esc(ch.group || '')}</span><span class="badge ${KIND_BADGE[ch.type] || 'badge-gray'}">${KIND_LABEL[ch.type] || ch.type}</span></div>
            <div class="row">
              <button class="btn btn-sm btn-primary" id="plOpenPlayer">${ICON.tv} Abrir no Player</button>
              <button class="btn btn-sm" id="plCopyUrl">${ICON.copy} Copiar URL</button>
              <a class="btn btn-sm" href="${esc(ch.url)}" target="_blank" rel="noopener">Abrir stream ↗</a>
              <a class="btn btn-sm" href="vlc://${esc(ch.url)}">Abrir no VLC</a>
            </div>
          </div>
          ${offline ? `<div class="notice mt-12">⚠️ Este canal consta como <strong>offline</strong> na última checagem (${fmtDate(ch.checkedAt)}). Ele pode não carregar.</div>` : ''}
          <div class="code mt-12" style="white-space:normal;word-break:break-all">${esc(ch.url)}</div>
          <div id="playerAlt" class="mt-12"></div>
        </div>`,
      onMount(root) {
        const video = root.querySelector('#playerVideo');
        const overlay = root.querySelector('#playerOverlay');
        const shell = root.querySelector('#playerShell');
        const altBox = root.querySelector('#playerAlt');
        let hls = null;
        let nativeTry = false;
        let timeoutId = null;
        let destroyed = false;

        root.querySelector('#plCopyUrl').onclick = () => copyText(ch.url, 'URL copiada!');
        root.querySelector('#plOpenPlayer').onclick = () => { if (window._closeModal) window._closeModal(); if (window.IPTVPlayer) window.IPTVPlayer.openChannel(ch.id); };

        const cleanup = () => {
          destroyed = true;
          clearTimeout(timeoutId);
          try { if (hls) hls.destroy(); } catch (_) {}
          try { video.pause(); video.removeAttribute('src'); video.load(); } catch (_) {}
        };
        window._playerCleanup = cleanup;

        const showAlt = () => {
          const alts = findAlternatives(ch);
          if (!alts.length) { altBox.innerHTML = ''; return; }
          altBox.innerHTML = `<div class="small muted mb-8">Streams alternativos com o mesmo nome:</div><div class="row">${alts.map((a) => `<button class="btn btn-sm" data-alt="${esc(a.id)}">${ICON.play} ${esc(a.name)}${a.group ? ' · ' + esc(a.group) : ''}</button>`).join('')}</div>`;
          altBox.querySelectorAll('[data-alt]').forEach((b) => b.onclick = () => {
            const alt = getChannel(b.dataset.alt);
            if (alt) { window._closeModal(); openPlayer(alt); }
          });
        };
        const fail = (msg) => {
          if (destroyed) return;
          if (overlay.style.display === 'none' && nativeTry) return;
          overlay.style.display = 'flex';
          overlay.innerHTML = `<div style="font-size:28px">📺</div><div>${esc(msg)}</div><div class="small">Você pode tentar abrir o stream diretamente em outro player (VLC, por exemplo).</div><div class="row" style="pointer-events:auto"><a class="btn btn-sm" href="${esc(ch.url)}" target="_blank" rel="noopener">Abrir stream</a><button class="btn btn-sm" id="retryBtn">${ICON.refresh} Tentar novamente</button></div>`;
          overlay.style.pointerEvents = 'auto';
          const rb = overlay.querySelector('#retryBtn');
          if (rb) rb.onclick = () => { overlay.style.pointerEvents = 'none'; overlay.innerHTML = '<div class="spinner"></div><div>Carregando stream...</div>'; start(true); };
          showAlt();
        };
        const ok = () => { if (destroyed) return; overlay.style.display = 'none'; clearTimeout(timeoutId); };

        const startNative = (onFailMsg) => {
          nativeTry = true;
          video.src = ch.url;
          video.addEventListener('loadedmetadata', ok, { once: true });
          video.addEventListener('error', () => fail(onFailMsg || 'Não foi possível reproduzir este stream no navegador.'), { once: true });
          video.play().catch(() => {});
        };

        const start = (retry) => {
          if (destroyed) return;
          clearTimeout(timeoutId);
          if (hls) { try { hls.destroy(); } catch (_) {} hls = null; }
          try { video.pause(); video.removeAttribute('src'); video.load(); } catch (_) {}
          nativeTry = false;
          const url = ch.url;
          timeoutId = setTimeout(() => { if (!destroyed && overlay.style.display !== 'none') fail('Tempo esgotado ao carregar o stream.'); }, 15000);

          if (isEmbedUrl(url)) {
            // iframe para embeds
            video.style.display = 'none';
            let frame = shell.querySelector('iframe');
            if (frame) frame.remove();
            frame = document.createElement('iframe');
            frame.src = toEmbedUrl(url);
            frame.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
            frame.allowFullscreen = true;
            frame.referrerPolicy = 'no-referrer';
            shell.appendChild(frame);
            ok();
            return;
          }
          if (isDirectMedia(url) && !isHlsUrl(url)) {
            startNative('Não foi possível reproduzir este vídeo.');
            return;
          }
          if (isHlsUrl(url)) {
            // 1) tenta hls.js (CDN). Se falhar, tenta HLS nativo.
            ensureHls().then((Hls) => {
              if (destroyed) return;
              if (Hls && Hls.isSupported()) {
                hls = new Hls({
                  enableWorker: true, lowLatencyMode: false,
                  manifestLoadingTimeOut: 9000, fragLoadingTimeOut: 14000,
                  manifestLoadingMaxRetry: 1, levelLoadingMaxRetry: 1, fragLoadingMaxRetry: 1,
                });
                hls.loadSource(url);
                hls.attachMedia(video);
                hls.on(Hls.Events.MANIFEST_PARSED, () => { ok(); video.play().catch(() => {}); });
                hls.on(Hls.Events.ERROR, (_, data) => {
                  if (!data || !data.fatal || destroyed) return;
                  try { hls.destroy(); } catch (_) {}
                  hls = null;
                  if (video.canPlayType('application/vnd.apple.mpegurl')) {
                    startNative('Stream indisponível ou formato não suportado (HLS).');
                  } else {
                    fail('Stream indisponível ou formato não suportado (HLS).');
                  }
                });
              } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
                startNative('Não foi possível reproduzir este stream.');
              } else {
                fail('Seu navegador não suporta HLS e o hls.js não pôde ser carregado (sem internet ou CDN bloqueado).');
              }
            });
            return;
          }
          // URL desconhecida: tenta vídeo nativo
          startNative('Não foi possível reproduzir este stream. O formato pode não ser suportado pelo navegador.');
        };
        start(false);
      },
    });
  }

  // ---------- SOURCES ----------
  const IPTVORG_COUNTRIES = [
    ['', 'Todos os países (index.m3u)'], ['br', 'Brasil'], ['pt', 'Portugal'], ['us', 'Estados Unidos'], ['ar', 'Argentina'],
    ['cl', 'Chile'], ['co', 'Colômbia'], ['mx', 'México'], ['pe', 'Peru'], ['uy', 'Uruguai'], ['py', 'Paraguai'], ['bo', 'Bolívia'],
    ['ve', 'Venezuela'], ['ec', 'Equador'], ['es', 'Espanha'], ['gb', 'Reino Unido'], ['fr', 'França'], ['de', 'Alemanha'],
    ['it', 'Itália'], ['ca', 'Canadá'], ['au', 'Austrália'], ['jp', 'Japão'], ['cn', 'China'], ['in', 'Índia'], ['ru', 'Rússia'],
    ['pl', 'Polônia'], ['nl', 'Países Baixos'], ['be', 'Bélgica'], ['ch', 'Suíça'], ['at', 'Áustria'], ['se', 'Suécia'],
    ['no', 'Noruega'], ['dk', 'Dinamarca'], ['fi', 'Finlândia'], ['ie', 'Irlanda'], ['gr', 'Grécia'], ['tr', 'Turquia'],
    ['ro', 'Romênia'], ['hu', 'Hungria'], ['cz', 'Chéquia'], ['ua', 'Ucrânia'], ['za', 'África do Sul'], ['ng', 'Nigéria'],
    ['eg', 'Egito'], ['ma', 'Marrocos'], ['il', 'Israel'], ['sa', 'Arábia Saudita'], ['ae', 'Emirados Árabes'], ['id', 'Indonésia'],
    ['ph', 'Filipinas'], ['th', 'Tailândia'], ['vn', 'Vietnã'], ['kr', 'Coreia do Sul'], ['nz', 'Nova Zelândia'],
  ];
  const IPTVORG_CATEGORIES = [
    ['animation', 'Animação'], ['auto', 'Automotivo'], ['business', 'Negócios'], ['classic', 'Clássicos'], ['comedy', 'Comédia'],
    ['cooking', 'Culinária'], ['culture', 'Cultura'], ['documentary', 'Documentários'], ['education', 'Educação'],
    ['entertainment', 'Entretenimento'], ['family', 'Família'], ['general', 'Geral'], ['kids', 'Infantil'], ['legislative', 'Legislativo'],
    ['lifestyle', 'Estilo de vida'], ['movies', 'Filmes'], ['music', 'Música'], ['news', 'Notícias'], ['outdoor', 'Aventura'],
    ['relax', 'Relaxamento'], ['religious', 'Religioso'], ['science', 'Ciência'], ['series', 'Séries'], ['shop', 'Compras'],
    ['sports', 'Esportes'], ['travel', 'Viagens'], ['weather', 'Clima'],
  ];

  function sourceTypeBadge(t) {
    const map = { catalog: ['Catálogo', 'badge-blue'], upload: ['Upload', 'badge-purple'], url: ['URL', 'badge-green'], manual: ['Manual', 'badge-gray'] };
    const [label, cls] = map[t] || ['Outro', 'badge-gray'];
    return `<span class="badge ${cls}">${label}</span>`;
  }

  function renderSources(view) {
    view.innerHTML = `
      <div class="stack">
        <div class="grid grid-2">
          <div class="card">
            <h3 class="card-title">${ICON.upload} Enviar arquivo de lista</h3>
            <div class="dropzone" id="srcDrop">
              <div><strong>Arraste um arquivo aqui</strong> ou clique para escolher</div>
              <div class="small muted mt-8">Formatos: .m3u, .m3u8, .txt, .json, .xspf, .pls, .w3u</div>
            </div>
            <input type="file" id="srcFile" class="hidden" accept=".m3u,.m3u8,.txt,.json,.xspf,.pls,.w3u,text/*,application/json">
            <div id="srcFileName" class="small muted mt-8">Nenhum arquivo selecionado.</div>
            <div class="form-grid mt-12">
              <div class="field"><label>Nome da fonte (opcional)</label><input class="input" id="srcUploadName" placeholder="Ex.: Lista do provedor"></div>
              <div class="field"><label>Formato</label><select class="select" id="srcUploadFormat"><option value="">Detectar automaticamente</option><option value="m3u">M3U/M3U8</option><option value="w3u">W3U</option><option value="txt">TXT</option><option value="json">JSON</option><option value="xspf">XSPF</option><option value="pls">PLS</option></select></div>
            </div>
            <label class="row small mt-12" style="gap:6px;cursor:pointer"><input type="checkbox" class="checkbox" id="srcSaveServer" checked> Salvar no servidor (Firestore) para todos os visitantes — requer código admin salvo</label>
            <button class="btn btn-primary mt-12" id="srcUploadBtn" disabled>Importar arquivo</button>
          </div>

          <div class="card">
            <h3 class="card-title">${ICON.link} Importar lista por URL</h3>
            <div class="field"><label>URL da lista (M3U/M3U8, Xtream get.php/player_api.php, TXT, JSON, XSPF, PLS, W3U)</label>
              <input class="input" id="srcUrlInput" placeholder="https://exemplo.com/lista.m3u"></div>
            <div class="field mt-12"><label>Nome da fonte (opcional)</label><input class="input" id="srcUrlName" placeholder="Ex.: Lista do provedor"></div>
            <button class="btn btn-primary mt-12" id="srcUrlBtn">Importar da URL</button>
            <div id="srcUrlResult" class="mt-12"></div>
            <div class="small muted mt-12">Dica: se o servidor não liberar CORS, o navegador bloqueia a leitura da lista. Nesse caso, baixe o arquivo no seu computador e use "Enviar arquivo".</div>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">Catálogo iptv-org online</h3>
          <div class="filters-row" style="margin-bottom:8px">
            <select class="select" id="orgCountry"><option value="">— Todos (index.m3u) —</option>${IPTVORG_COUNTRIES.slice(1).map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join('')}</select>
            <select class="select" id="orgCategory"><option value="">— Categoria —</option>${IPTVORG_CATEGORIES.map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join('')}</select>
            <button class="btn btn-primary" id="orgImportBtn">Importar do iptv-org</button>
            <span class="small muted">Fonte pública: iptv-org.github.io · escolha um país <em>ou</em> uma categoria (ou nenhum para o índice completo).</span>
          </div>
          <div class="notice blue small">O catálogo inicial já inclui um snapshot de 759 canais públicos do iptv-org. A importação online baixa a lista atualizada direto do site (pode falhar se a internet ou CORS bloquear).</div>
        </div>

        <div class="row-between">
          <h3 class="card-title" style="margin:0">Fontes cadastradas <span class="badge badge-gray">${db.sources.length}</span></h3>
          <span class="small muted">Canais desativados/bloqueados não entram nas playlists</span>
        </div>
        <div class="grid grid-2" id="sourcesList">
          ${db.sources.map(renderSourceCard).join('') || '<div class="card empty">Nenhuma fonte cadastrada.</div>'}
        </div>
      </div>`;

    // File upload
    const fileInput = $('#srcFile');
    const drop = $('#srcDrop');
    const nameLabel = $('#srcFileName');
    let selectedFile = null;
    const setFile = (file) => {
      if (!file) return;
      selectedFile = file;
      nameLabel.textContent = `Arquivo selecionado: ${file.name} (${fmtNum(Math.ceil(file.size / 1024))} KB)`;
      $('#srcUploadBtn').disabled = false;
      if (!$('#srcUploadName').value.trim()) $('#srcUploadName').value = file.name.replace(/\.[^.]+$/, '');
    };
    drop.onclick = () => fileInput.click();
    fileInput.onchange = () => setFile(fileInput.files[0]);
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drag'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault(); drop.classList.remove('drag');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
    });
    $('#srcUploadBtn').onclick = async () => {
      if (!selectedFile) { toast('Escolha um arquivo primeiro', 'err'); return; }
      const btn = $('#srcUploadBtn');
      btn.disabled = true; btn.textContent = 'Importando...';
      const name = $('#srcUploadName').value.trim() || selectedFile.name;
      const fmt = $('#srcUploadFormat').value || '';
      const prog = openImportProgress(`Importando ${selectedFile.name}...`);
      try {
        const r = await importBlobSmart(selectedFile, { name, sourceType: 'upload', format: fmt, onProgress: (i) => prog.update(i), isCancelled: () => prog.isCancelled() });
        prog.close();
        if (r.cancelled) { toast('Importação cancelada', 'info'); btn.disabled = false; btn.textContent = 'Importar arquivo'; return; }
        if (r.source && window.IPTVServer && window.IPTVServer.autoSaveSource) { try { await window.IPTVServer.autoSaveSource(r.source, 'upload'); } catch (_) {} }
        if (!r.added) {
          toast(`Nenhum canal novo: ${fmtNum(r.skipped)} já existiam ou eram inválidos.`, 'info', 5000);
        } else {
          toast(`Fonte importada: ${fmtNum(r.added)} canais adicionados, ${fmtNum(r.skipped)} ignorados${r.adultSkipped ? ` (${fmtNum(r.adultSkipped)} adulto(s) ocultos por padrão)` : ''}.`, 'ok', 4500);
        }
        refreshBadges(); navigate('fontes');
      } catch (err) {
        prog.close();
        toast(err.message || 'Erro ao importar arquivo', 'err', 6000);
        btn.disabled = false; btn.textContent = 'Importar arquivo';
      }
    };

    // URL import
    $('#srcUrlBtn').onclick = async () => {
      const url = $('#srcUrlInput').value.trim();
      const resBox = $('#srcUrlResult');
      if (!url) { toast('Informe a URL da lista', 'err'); return; }
      const btn = $('#srcUrlBtn');
      btn.disabled = true; btn.textContent = 'Buscando...';
      resBox.innerHTML = `<div class="row"><div class="spinner" style="width:22px;height:22px"></div> Buscando lista...</div>`;
      try {
        const name = $('#srcUrlName').value.trim() || (new URL(url).hostname + ' — lista');
        let r;
        const xt = P.parseXtreamUrl(url);
        if (xt) {
          const items = await P.loadSource({ url });
          if (!items.length) throw new Error('A lista foi baixada, mas nenhum canal foi reconhecido.');
          r = Object.assign({ cancelled: false }, addItemsAsSource(items, name, 'url', url));
        } else {
          const res = await P.fetchText(url, { timeoutMs: 30000 });
          const prog = openImportProgress(`Importando lista de ${new URL(url).hostname}...`);
          try {
            r = await importBlobSmart(new Blob([res.body], { type: 'text/plain' }), { name, sourceType: 'url', sourceUrl: url, onProgress: (i) => prog.update(i), isCancelled: () => prog.isCancelled() });
          } finally { prog.close(); }
        }
        if (r.cancelled) { resBox.innerHTML = `<div class="notice">Importação cancelada.</div>`; btn.disabled = false; btn.textContent = 'Importar da URL'; return; }
        if (r.source && window.IPTVServer && window.IPTVServer.autoSaveSource) { try { await window.IPTVServer.autoSaveSource(r.source, 'url'); } catch (_) {} }
        if (!r.added) {
          resBox.innerHTML = `<div class="notice">Nenhum canal novo: ${fmtNum(r.skipped)} já existiam ou eram inválidos.</div>`;
        } else {
          resBox.innerHTML = `<div class="notice blue">Importado: ${fmtNum(r.added)} canais adicionados, ${fmtNum(r.skipped)} ignorados.</div>`;
          toast(`Fonte importada: ${fmtNum(r.added)} canais`, 'ok');
        }
        refreshBadges();
        setTimeout(() => { if (state.route === 'fontes') navigate('fontes'); }, 900);
      } catch (err) {
        const isCors = err && err.cors;
        resBox.innerHTML = `<div class="notice"><strong>${isCors ? 'O navegador bloqueou a leitura (CORS).' : 'Não foi possível importar:'}</strong> ${esc(err.message || String(err))}
          ${isCors ? '<br><br>Como resolver: baixe o arquivo da lista no seu computador (ou copie o link no VLC/navegador) e use a opção <strong>Enviar arquivo</strong> ao lado. O painel Node.js consegue buscar a URL direto do servidor, sem essa restrição.' : ''}</div>`;
        btn.disabled = false; btn.textContent = 'Importar da URL';
      }
    };

    // iptv-org online
    $('#orgCountry').onchange = () => { if ($('#orgCountry').value) $('#orgCategory').value = ''; };
    $('#orgCategory').onchange = () => { if ($('#orgCategory').value) $('#orgCountry').value = ''; };
    $('#orgImportBtn').onclick = async () => {
      const country = $('#orgCountry').value;
      const category = $('#orgCategory').value;
      const url = country ? `https://iptv-org.github.io/iptv/countries/${country}.m3u` : category ? `https://iptv-org.github.io/iptv/categories/${category}.m3u` : 'https://iptv-org.github.io/iptv/index.m3u';
      const label = country ? `iptv-org — ${(IPTVORG_COUNTRIES.find((x) => x[0] === country) || [])[1] || country}` : category ? `iptv-org — ${(IPTVORG_CATEGORIES.find((x) => x[0] === category) || [])[1] || category}` : 'iptv-org — índice completo';
      const btn = $('#orgImportBtn');
      btn.disabled = true; btn.textContent = 'Baixando...';
      try {
        const res = await P.fetchText(url, { timeoutMs: 30000 });
        const prog = openImportProgress('Importando lista do iptv-org...');
        let r;
        try {
          r = await importBlobSmart(new Blob([res.body], { type: 'text/plain' }), { name: label, sourceType: 'url', sourceUrl: url, onProgress: (i) => prog.update(i), isCancelled: () => prog.isCancelled() });
        } finally { prog.close(); }
        if (r.cancelled) { toast('Importação cancelada', 'info'); btn.disabled = false; btn.textContent = 'Importar do iptv-org'; return; }
        toast(r.added ? `Importado do iptv-org: ${fmtNum(r.added)} canais adicionados, ${fmtNum(r.skipped)} ignorados.` : `Nenhum canal novo (${fmtNum(r.skipped)} já existiam).`, r.added ? 'ok' : 'info', 4500);
        refreshBadges(); navigate('fontes');
      } catch (err) {
        toast((err && err.cors) ? 'O navegador bloqueou o acesso ao iptv-org (CORS/rede). Baixe a lista manualmente e use "Enviar arquivo".' : ('Falha ao importar do iptv-org: ' + (err.message || err)), 'err', 6500);
        btn.disabled = false; btn.textContent = 'Importar do iptv-org';
      }
    };

    bindSourceEvents();
  }

  function renderSourceCard(s) {
    const statusCls = s.status === 'error' ? 'badge-red' : 'badge-green';
    const statusTxt = s.status === 'error' ? 'Erro' : 'OK';
    return `<div class="card source-card" data-src="${esc(s.id)}">
      <div class="head">
        <div style="flex:1;min-width:0">
          <div class="row" style="gap:6px"><span class="name">${esc(s.name)}</span>${sourceTypeBadge(s.type)}</div>
          <div class="meta">${fmtNum(s.count)} canais · atualizada ${timeAgo(s.lastRefreshAt)}</div>
          ${s.url ? `<div class="meta mono" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.url)}</div>` : ''}
          ${s.note ? `<div class="meta">${esc(s.note)}</div>` : ''}
        </div>
        <label class="toggle" title="${s.enabled !== false ? 'Ativa' : 'Desativada'}"><input type="checkbox" data-src-toggle ${s.enabled !== false ? 'checked' : ''}><span></span></label>
      </div>
      <div class="foot">
        <span class="badge ${statusCls}">${statusTxt}</span>
        <span class="badge badge-gray">${fmtNum(s.count)} canais</span>
        <span style="flex:1"></span>
        <button class="btn btn-sm" data-src-play title="Abrir esta fonte no Player">${ICON.tv} Player</button>
        <button class="btn btn-sm" data-src-refresh title="Reimportar os canais desta fonte">${ICON.refresh} Reimportar</button>
        <button class="btn btn-sm" data-src-rename>Renomear</button>
        <button class="btn btn-sm" data-src-clear title="Excluir os canais desta fonte, mantendo a fonte">Limpar canais</button>
        <button class="btn btn-sm btn-danger" data-src-delete>Excluir</button>
      </div>
    </div>`;
  }

  function bindSourceEvents() {
    $$('#sourcesList [data-src]').forEach((card) => {
      const id = card.dataset.src;
      const s = db.sources.find((x) => x.id === id);
      if (!s) return;
      const toggle = card.querySelector('[data-src-toggle]');
      if (toggle) toggle.onchange = () => {
        s.enabled = toggle.checked; save();
        toast(toggle.checked ? 'Fonte ativada' : 'Fonte desativada', 'ok', 1800);
        refreshBadges();
      };
      const playBtn = card.querySelector('[data-src-play]');
      if (playBtn) playBtn.onclick = () => { if (window.IPTVPlayer) window.IPTVPlayer.openSource(s.id); };
      card.querySelector('[data-src-rename]').onclick = () => {
        openModal({
          title: 'Renomear fonte',
          body: `<div class="field"><label>Nome da fonte</label><input class="input" id="srcRenameInput" value="${esc(s.name)}"></div>`,
          footer: `<button class="btn" data-cancel>Cancelar</button><button class="btn btn-primary" id="srcRenameSave">Salvar</button>`,
          onMount(root, close) {
            root.querySelector('[data-cancel]').onclick = close;
            root.querySelector('#srcRenameSave').onclick = () => {
              const val = root.querySelector('#srcRenameInput').value.trim();
              if (!val) { toast('Informe um nome', 'err'); return; }
              s.name = val;
              for (const c of db.channels) if (c.sourceId === s.id) c.source = val;
              save(); close(); toast('Fonte renomeada', 'ok'); navigate('fontes');
            };
          },
        });
      };
      card.querySelector('[data-src-clear]').onclick = async () => {
        if (!s.count) { toast('Esta fonte não tem canais', 'info'); return; }
        if (await confirmDialog(`Excluir os ${s.count} canais da fonte "${s.name}"? A fonte continuará cadastrada e poderá ser reimportada.`, { confirmText: 'Limpar canais' })) {
          db.channels = db.channels.filter((c) => c.sourceId !== s.id);
          state.channels.selected.clear();
          recalcSourceCounts(); save(); toast('Canais da fonte excluídos', 'ok'); refreshBadges(); navigate('fontes');
        }
      };
      card.querySelector('[data-src-delete]').onclick = async () => {
        if (await confirmDialog(`Excluir a fonte "${s.name}" e todos os seus ${s.count} canais?`, { confirmText: 'Excluir fonte' })) {
          db.channels = db.channels.filter((c) => c.sourceId !== s.id);
          db.sources = db.sources.filter((x) => x.id !== s.id);
          state.channels.selected.clear();
          save(); toast('Fonte excluída', 'ok'); refreshBadges(); navigate('fontes');
        }
      };
      card.querySelector('[data-src-refresh]').onclick = async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true; btn.innerHTML = 'Reimportando...';
        try {
          const added = await reimportSource(s);
          recalcSourceCounts(); save(); refreshBadges();
          toast(added ? `Fonte reimportada: ${fmtNum(added)} canais adicionados` : 'Nenhum canal novo encontrado na reimportação', added ? 'ok' : 'info');
          navigate('fontes');
        } catch (err) {
          s.status = 'error'; save();
          toast((err && err.cors) ? 'CORS bloqueou a leitura da URL. Baixe o arquivo e importe manualmente.' : ('Falha ao reimportar: ' + (err.message || err)), 'err', 6000);
          btn.disabled = false; btn.innerHTML = `${ICON.refresh} Reimportar`;
        }
      };
    });
  }

  async function reimportSource(s) {
    let items;
    if (s.type === 'catalog' || s.type === 'upload' || s.id === 'catalog' || s.id === 'sample-upload') {
      // Dados embutidos no HTML (snapshot do catálogo / lista de exemplo)
      const seed = window.__IPTV_SEED__ || { channels: [] };
      const seedChannels = seed.channels.filter((c) => c.sourceId === s.id);
      items = seedChannels.map((c) => P.normalizeItem({ name: c.name, url: c.url, logo: c.logo, group: c.group, tvgId: c.tvgId }));
      if (s.raw) items = P.parseContent(s.raw);
    } else if (s.type === 'url' && s.url) {
      items = await P.loadSource({ url: s.url });
    } else if (s.raw) {
      items = P.parseContent(s.raw);
    } else {
      throw new Error('Esta fonte não tem conteúdo reimportável (canais manuais).');
    }
    if (!items || !items.length) throw new Error('Nenhum canal reconhecido.');
    const existing = new Set(db.channels.map((c) => normalizeUrlKey(c.url)));
    const existingName = new Set(db.channels.map((c) => (c.name + '|' + normalizeUrlKey(c.url)).toLowerCase()));
    let added = 0;
    for (const it of items) {
      const k = normalizeUrlKey(it.url);
      if (!k || existing.has(k) || existingName.has((it.name + '|' + k).toLowerCase())) continue;
      existing.add(k); existingName.add((it.name + '|' + k).toLowerCase());
      db.channels.push(fromSeedChannel({
        id: uid('ch'), name: it.name, url: it.url, logo: it.logo, group: it.group, type: it.kind,
        source: s.name, sourceId: s.id, tvgId: it.tvgId, addedAt: new Date().toISOString(),
      }));
      added++;
    }
    s.lastRefreshAt = new Date().toISOString(); s.status = 'ok';
    return added;
  }

  // ---------- PLAYLISTS ----------
  function filterChannelsForPlaylist(pl) {
    const f = pl.filters || {};
    const types = Array.isArray(f.types) && f.types.length ? f.types : null;
    const inc = (f.includeGroups || []).map((g) => String(g).toLowerCase());
    const exc = (f.excludeGroups || []).map((g) => String(g).toLowerCase());
    const search = String(f.search || '').toLowerCase().trim();
    const enabledSources = new Set(db.sources.filter((s) => s.enabled !== false).map((s) => s.id));
    return db.channels.filter((c) => {
      if (c.blocked) return false;
      if (c.sourceId && !enabledSources.has(c.sourceId)) return false;
      if (isAdultChannel(c) && !(f.includeAdult && adultUnlockedNow())) return false;
      if (types && !types.includes(c.type)) return false;
      const g = (c.group || '').toLowerCase();
      if (inc.length && !inc.includes(g)) return false;
      if (exc.length && exc.includes(g)) return false;
      if (f.onlineOnly && c.status !== 'online') return false;
      if (search && !(`${c.name} ${c.group} ${c.source || ''}`.toLowerCase().includes(search))) return false;
      return true;
    });
  }
  function escAttr(s) { return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function buildM3UParts(channels, chunkSize = 2000) {
    const parts = [];
    let lines = ['#EXTM3U'];
    for (let i = 0; i < channels.length; i++) {
      const c = channels[i];
      let ext = '#EXTINF:-1';
      if (c.tvgId) ext += ` tvg-id="${escAttr(c.tvgId)}"`;
      ext += ` tvg-name="${escAttr(c.name)}"`;
      if (c.logo) ext += ` tvg-logo="${escAttr(c.logo)}"`;
      if (c.group) ext += ` group-title="${escAttr(c.group)}"`;
      ext += ',' + String(c.name || '').replace(/[\r\n]/g, ' ');
      lines.push(ext, c.url);
      if (lines.length >= chunkSize * 2) { parts.push(lines.join('\n') + '\n'); lines = []; }
    }
    if (lines.length) parts.push(lines.join('\n') + '\n');
    return parts;
  }
  function buildM3U(channels) {
    return buildM3UParts(channels).join('');
  }
  function buildTXTParts(channels, chunkSize = 4000) {
    const parts = [];
    let lines = [];
    for (let i = 0; i < channels.length; i++) {
      const c = channels[i];
      lines.push(`${String(c.name || '').replace(/[\r\n]/g, ' ')},${c.url}`);
      if (lines.length >= chunkSize) { parts.push(lines.join('\n') + '\n'); lines = []; }
    }
    if (lines.length) parts.push(lines.join('\n') + '\n');
    return parts;
  }
  function buildTXT(channels) {
    return buildTXTParts(channels).join('');
  }
  function playlistFilterSummary(pl) {
    const f = pl.filters || {};
    const parts = [];
    if (f.types && f.types.length) parts.push('Tipos: ' + f.types.map((t) => KIND_LABEL[t] || t).join(', ')); else parts.push('Todos os tipos');
    if (f.includeGroups && f.includeGroups.length) parts.push('Incluir grupos: ' + f.includeGroups.join(', '));
    if (f.excludeGroups && f.excludeGroups.length) parts.push('Excluir grupos: ' + f.excludeGroups.join(', '));
    if (f.includeAdult) parts.push('Inclui adulto');
    if (f.onlineOnly) parts.push('Somente online');
    if (f.search) parts.push('Busca: "' + f.search + '"');
    return parts;
  }

  function renderPlaylists(view) {
    view.innerHTML = `
      <div class="row-between mb-16">
        <div class="muted">Crie playlists com filtros e baixe os arquivos .m3u, .m3u8 ou .txt para usar em TiviMate, IPTV Smarters, VLC, SS IPTV e outros apps.</div>
        <button class="btn btn-primary" id="newPlaylistBtn">${ICON.plus} Nova playlist</button>
      </div>
      <div class="grid grid-2">
        ${db.playlists.map((p) => {
          const chans = filterChannelsForPlaylist(p);
          const online = chans.filter((c) => c.status === 'online').length;
          return `<div class="card source-card pl-card">
            <div class="head">
              <div style="flex:1;min-width:0">
                <div class="name">${esc(p.name)}</div>
                <div class="meta">${fmtNum(chans.length)} canais · ${new Set(chans.map((c) => c.group)).size} grupos · criada ${fmtDate(p.createdAt)}</div>
                <div class="row mt-8" style="gap:5px">
                  ${(p.filters.types || []).length ? p.filters.types.map((t) => `<span class="badge ${KIND_BADGE[t] || 'badge-gray'}">${KIND_LABEL[t] || t}</span>`).join('') : '<span class="badge badge-gray">Todos os tipos</span>'}
                  ${p.filters.includeAdult ? '<span class="badge badge-amber">Adulto incluído</span>' : ''}
                  ${p.filters.onlineOnly ? '<span class="badge badge-green">Somente online</span>' : ''}
                </div>
              </div>
            </div>
            <div class="foot">
              <span class="badge badge-green">${fmtNum(online)} online</span>
              <span class="badge badge-gray">${fmtNum(chans.length)} canais</span>
              <span style="flex:1"></span>
              <button class="btn btn-sm btn-primary" data-pl-open="${esc(p.id)}">Abrir & baixar</button>
              <button class="btn btn-sm" data-pl-player="${esc(p.id)}" title="Abrir esta playlist no Player">${ICON.tv} Player</button>
              <button class="btn btn-sm" data-pl-edit="${esc(p.id)}">Editar</button>
              <button class="btn btn-sm btn-danger" data-pl-del="${esc(p.id)}">Excluir</button>
            </div>
          </div>`;
        }).join('') || `<div class="card empty" style="grid-column:1/-1"><h4>Nenhuma playlist ainda</h4><div class="small">Crie sua primeira playlist para gerar arquivos M3U/M3U8/TXT, visualizar o conteúdo e gerar QR Codes.</div><button class="btn btn-primary mt-12" id="emptyNewPlaylist">Criar playlist</button></div>`}
      </div>
      <div class="card mt-16">
        <h3 class="card-title">Como usar o arquivo .m3u nos apps de IPTV</h3>
        <div class="small muted" style="line-height:1.8">
          <strong>TiviMate:</strong> Playlists → Adicionar playlist → "M3U" → escolha o arquivo baixado no dispositivo (ou cole uma URL, se você hospedar o arquivo).<br>
          <strong>IPTV Smarters:</strong> Adicionar usuário → "M3U URL" ou "Carregar arquivo M3U" → selecione o arquivo.<br>
          <strong>VLC:</strong> Mídia → Abrir arquivo (ou arraste o .m3u para a janela).<br>
          <strong>SS IPTV:</strong> Configurações → Playlists → adicionar a partir de arquivo/URL hospedada.<br>
          <span class="notice blue" style="display:block;margin-top:10px">Para um <strong>link fixo</strong> (em vez de arquivo) é preciso hospedar o .m3u em algum servidor ou serviço de arquivos com URL pública. Esta versão em arquivo único não hospeda nada — o projeto Node.js do mesmo painel faz isso e gera links M3U e Xtream Codes prontos.</span>
        </div>
      </div>`;
    $('#newPlaylistBtn').onclick = () => openPlaylistModal(null);
    const emptyBtn = $('#emptyNewPlaylist');
    if (emptyBtn) emptyBtn.onclick = () => openPlaylistModal(null);
    view.querySelectorAll('[data-pl-open]').forEach((b) => b.onclick = () => openPlaylistDetail(db.playlists.find((p) => p.id === b.dataset.plOpen)));
    view.querySelectorAll('[data-pl-player]').forEach((b) => b.onclick = () => { if (window.IPTVPlayer) window.IPTVPlayer.openPlaylist(b.dataset.plPlayer); });
    view.querySelectorAll('[data-pl-edit]').forEach((b) => b.onclick = () => openPlaylistModal(db.playlists.find((p) => p.id === b.dataset.plEdit)));
    view.querySelectorAll('[data-pl-del]').forEach((b) => b.onclick = async () => {
      const p = db.playlists.find((x) => x.id === b.dataset.plDel);
      if (await confirmDialog(`Excluir a playlist "${p.name}"?`, { confirmText: 'Excluir' })) {
        db.playlists = db.playlists.filter((x) => x.id !== p.id);
        save(); refreshBadges(); toast('Playlist excluída', 'ok'); navigate('playlists');
      }
    });
  }

  function openPlaylistModal(pl) {
    const editing = !!pl;
    const groups = groupsList();
    const f = pl ? pl.filters : { includeGroups: [], excludeGroups: [], types: [], includeAdult: false, onlineOnly: false, search: '' };
    openModal({
      title: editing ? 'Editar playlist' : 'Nova playlist',
      wide: true,
      body: `
        <form id="plForm" class="stack" style="gap:14px">
          <div class="field"><label>Nome da playlist *</label><input class="input" name="name" required value="${esc(pl ? pl.name : '')}" placeholder="Ex.: Lista para TiviMate"></div>
          <div class="grid grid-2">
            <div class="field">
              <label>Tipos de conteúdo (vazio = todos)</label>
              <div class="row" style="gap:12px">
                ${['live', 'movie', 'series', 'adult'].map((t) => `<label class="row" style="gap:5px;cursor:pointer"><input type="checkbox" class="checkbox pl-type" value="${t}" ${(f.types || []).includes(t) ? 'checked' : ''}> ${KIND_LABEL[t]}</label>`).join('')}
              </div>
            </div>
            <div class="field">
              <label>Opções</label>
              <div class="row" style="gap:14px">
                <label class="row" style="gap:5px;cursor:pointer"><input type="checkbox" class="checkbox" id="plAdult" ${f.includeAdult ? 'checked' : ''}> Incluir canais adultos (18+)</label>
                <label class="row" style="gap:5px;cursor:pointer"><input type="checkbox" class="checkbox" id="plOnline" ${f.onlineOnly ? 'checked' : ''}> Somente canais online</label>
              </div>
            </div>
          </div>
          <div class="grid grid-2">
            <div class="field">
              <label>Incluir apenas estes grupos <span class="muted">(vazio = todos)</span></label>
              <div class="chip-list" id="plIncGroups">${groups.map((g) => `<span class="chip ${(f.includeGroups || []).includes(g.name) ? 'on' : ''}" data-group="${esc(g.name)}">${esc(g.name)} <span class="muted">${g.count}</span></span>`).join('') || '<span class="small muted">Sem grupos</span>'}</div>
            </div>
            <div class="field">
              <label>Excluir estes grupos</label>
              <div class="chip-list" id="plExcGroups">${groups.map((g) => `<span class="chip excl ${(f.excludeGroups || []).includes(g.name) ? 'on' : ''}" data-group="${esc(g.name)}">${esc(g.name)} <span class="muted">${g.count}</span></span>`).join('') || '<span class="small muted">Sem grupos</span>'}</div>
            </div>
          </div>
          <div class="field"><label>Filtro por texto (opcional)</label><input class="input" id="plSearch" value="${esc(f.search || '')}" placeholder="Ex.: esporte, notícia, nome do canal..."></div>
          <div class="notice blue">Canais bloqueados, de fontes desativadas e adultos (sem a opção marcada) nunca entram na playlist.</div>
        </form>`,
      footer: `<button class="btn" data-cancel>Cancelar</button><button class="btn btn-primary" id="plSave">${editing ? 'Salvar alterações' : 'Criar playlist'}</button>`,
      onMount(root, close) {
        root.querySelector('[data-cancel]').onclick = close;
        ['#plIncGroups', '#plExcGroups'].forEach((sel) => {
          root.querySelectorAll(sel + ' .chip').forEach((chip) => { chip.onclick = () => chip.classList.toggle('on'); });
        });
        root.querySelector('#plSave').onclick = () => {
          const name = root.querySelector('[name=name]').value.trim();
          if (!name) { toast('Informe um nome', 'err'); return; }
          const filters = {
            types: $$('.pl-type', root).filter((c) => c.checked).map((c) => c.value),
            includeGroups: $$('#plIncGroups .chip.on', root).map((c) => c.dataset.group),
            excludeGroups: $$('#plExcGroups .chip.on', root).map((c) => c.dataset.group),
            includeAdult: root.querySelector('#plAdult').checked,
            onlineOnly: root.querySelector('#plOnline').checked,
            search: root.querySelector('#plSearch').value,
          };
          if (editing) { pl.name = name; pl.filters = filters; toast('Playlist atualizada', 'ok'); }
          else { db.playlists.push({ id: uid('pl'), name, filters, createdAt: new Date().toISOString() }); toast('Playlist criada', 'ok'); }
          save(); refreshBadges(); close(); navigate('playlists');
        };
      },
    });
  }

  function openPlaylistDetail(pl) {
    if (!pl) return;
    const chans = filterChannelsForPlaylist(pl);
    let m3uPartsCache = null, txtPartsCache = null;
    const getM3uParts = () => m3uPartsCache || (m3uPartsCache = buildM3UParts(chans));
    const getTxtParts = () => txtPartsCache || (txtPartsCache = buildTXTParts(chans));
    const online = chans.filter((c) => c.status === 'online').length;
    const offline = chans.filter((c) => c.status === 'offline').length;
    const baseName = slug(pl.name);
    openModal({
      title: `Playlist — ${pl.name}`,
      wide: true,
      body: `
        <div class="row-between mb-12">
          <div class="row">
            <span class="badge badge-purple">${fmtNum(chans.length)} canais</span>
            <span class="badge badge-green">${fmtNum(online)} online</span>
            <span class="badge badge-red">${fmtNum(offline)} offline</span>
          </div>
          <span class="small muted">Filtros: ${esc(playlistFilterSummary(pl).join(' · '))}</span>
        </div>
        <div class="row mb-12">
          <button class="btn btn-primary" id="plDlM3u">${ICON.download} Baixar .m3u</button>
          <button class="btn" id="plDlM3u8">${ICON.download} Baixar .m3u8</button>
          <button class="btn" id="plDlTxt">${ICON.download} Baixar .txt</button>
          <button class="btn" id="plCopy">${ICON.copy} Copiar conteúdo M3U</button>
          <button class="btn" id="plViewBtn">${ICON.eye} Ver conteúdo</button>
        </div>
        <div id="plContentBox" class="hidden">
          <div class="row-between mb-8"><span class="small muted" id="plContentLabel">Prévia do arquivo .m3u (primeiros 12.000 caracteres)</span><button class="btn btn-sm" id="plCloseContent">Fechar prévia</button></div>
          <div class="code playlist-view" id="plContent"></div>
        </div>
        <div class="card mt-16" style="padding:14px">
          <h3 class="card-title" style="margin-bottom:8px">${ICON.qr} QR Code (para URL pública hospedada por você)</h3>
          <div class="small muted mb-8">O QR Code só funciona se o arquivo estiver acessível em uma URL pública. Informe abaixo o endereço onde você hospedou o arquivo gerado (ex.: <span class="mono">https://meusite.com/lista.m3u</span>). Sem hospedagem, use o arquivo baixado nos apps.</div>
          <div class="row">
            <div class="search-wrap" style="flex:1"><input class="input" id="plQrUrl" placeholder="https://.../lista.m3u (URL pública do arquivo)"></div>
            <button class="btn btn-primary" id="plQrBtn">Gerar QR Code</button>
          </div>
          <div class="qr-result" id="plQrResult"></div>
        </div>
        <div class="notice blue mt-16 small">Dica: baixe o .m3u e abra no TiviMate, IPTV Smarters, VLC ou SS IPTV. Para um link fixo (em vez de arquivo), hospede o .m3u em um servidor — o projeto Node.js deste painel gera links M3U e Xtream automaticamente.</div>`,
      onMount(root) {
        const dl = (ext, getParts, mime) => {
          if (!chans.length) { toast('A playlist está vazia com os filtros atuais', 'err'); return; }
          const parts = getParts();
          downloadBlobObj(new Blob(parts, { type: mime }), `${baseName}.${ext}`);
          toast(`Arquivo ${baseName}.${ext} gerado (${fmtNum(chans.length)} canais)`, 'ok');
        };
        root.querySelector('#plDlM3u').onclick = () => dl('m3u', getM3uParts, 'audio/x-mpegurl;charset=utf-8');
        root.querySelector('#plDlM3u8').onclick = () => dl('m3u8', getM3uParts, 'application/vnd.apple.mpegurl;charset=utf-8');
        root.querySelector('#plDlTxt').onclick = () => dl('txt', getTxtParts, 'text/plain;charset=utf-8');
        root.querySelector('#plCopy').onclick = () => copyText(getM3uParts().join(''), 'Conteúdo M3U copiado!');
        root.querySelector('#plViewBtn').onclick = () => {
          const box = root.querySelector('#plContentBox');
          box.classList.remove('hidden');
          const parts = getM3uParts();
          let preview = parts.slice(0, 3).join('');
          if (preview.length > 12000) preview = preview.slice(0, 12000) + '\n… (conteúdo truncado na prévia; o download traz tudo)';
          else if (parts.length > 3) preview += '\n… (conteúdo truncado na prévia; o download traz tudo)';
          root.querySelector('#plContent').textContent = preview;
          box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        };
        root.querySelector('#plCloseContent').onclick = () => root.querySelector('#plContentBox').classList.add('hidden');
        root.querySelector('#plQrBtn').onclick = () => {
          const url = root.querySelector('#plQrUrl').value.trim();
          const out = root.querySelector('#plQrResult');
          if (!/^https?:\/\/.+/i.test(url)) { toast('Informe uma URL pública válida começando com http:// ou https://', 'err'); return; }
          try {
            const svg = QR.toSVG(url, { size: 220, margin: 3 });
            out.innerHTML = `<div class="qr-wrap">${svg}</div><div><div class="small muted mb-8">Aponte a câmera do celular para adicionar a lista no app de IPTV.</div><div class="code" style="white-space:normal;word-break:break-all;max-width:340px">${esc(url)}</div></div>`;
          } catch (e) { toast('Não foi possível gerar o QR Code: ' + e.message, 'err'); }
        };
      },
    });
  }

  // ---------- CHECKER ----------
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  async function checkOne(ch) {
    if (state.checker.cancel) throw new Error('cancelled');
    const timeoutMs = Math.max(1500, Number(db.settings.timeoutMs) || 6000);
    const t0 = performance.now();
    const started = Date.now();
    const mkSignal = () => {
      const ctrl = new AbortController();
      state.checker.controllers.add(ctrl);
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      return { ctrl, done: () => { clearTimeout(t); state.checker.controllers.delete(ctrl); } };
    };
    let result = { status: 'unknown', httpStatus: 0, latencyMs: 0 };
    // 1) HEAD (CORS) — consegue ler status HTTP quando o servidor permite
    try {
      const s = mkSignal();
      try {
        const res = await fetch(ch.url, { method: 'HEAD', mode: 'cors', cache: 'no-store', redirect: 'follow', signal: s.ctrl.signal });
        if (res.ok || res.status < 400) {
          result = { status: 'online', httpStatus: res.status, latencyMs: Math.max(0, Math.round(performance.now() - t0)) };
          return result;
        }
        // status de erro: tenta GET com Range antes de desistir
        result = { status: 'offline', httpStatus: res.status, latencyMs: Math.max(0, Math.round(performance.now() - t0)) };
      } finally { s.done(); }
    } catch (_) {
      // Falha de rede/CORS — tenta GET no-cors (não é possível ler o status, mas detecta se o servidor respondeu)
      try {
        const s = mkSignal();
        try {
          const res = await fetch(ch.url, { method: 'GET', mode: 'no-cors', cache: 'no-store', redirect: 'follow', headers: { Range: 'bytes=0-0' }, signal: s.ctrl.signal });
          // Resposta opaca (type 'opaque') ou básica: o servidor respondeu, mas o navegador não expõe o status
          result = { status: 'unknown', httpStatus: 0, latencyMs: Math.max(0, Math.round(performance.now() - t0)), corsBlocked: true };
          if (res.type !== 'opaque' && res.type !== 'opaqueredirect' && res.status) {
            result.status = res.ok || res.status < 400 ? 'online' : 'offline';
            result.httpStatus = res.status;
          }
          return result;
        } finally { s.done(); }
      } catch (_e2) {
        // Nada respondeu: offline (ou bloqueado por rede)
        result = { status: 'offline', httpStatus: 0, latencyMs: Math.max(0, Math.round(performance.now() - t0)) };
        return result;
      }
    }
    // Se o HEAD retornou erro HTTP, tenta GET cors com Range para confirmar
    try {
      const s = mkSignal();
      try {
        const res = await fetch(ch.url, { method: 'GET', mode: 'cors', cache: 'no-store', redirect: 'follow', headers: { Range: 'bytes=0-0' }, signal: s.ctrl.signal });
        if (res.ok || res.status < 400) return { status: 'online', httpStatus: res.status, latencyMs: Math.max(0, Math.round(performance.now() - t0)) };
        return { status: 'offline', httpStatus: res.status, latencyMs: Math.max(0, Math.round(performance.now() - t0)) };
      } finally { s.done(); }
    } catch (_) {
      return result.status === 'offline' ? result : { status: 'unknown', httpStatus: 0, latencyMs: Math.max(0, Math.round(performance.now() - t0)) };
    }
  }

  async function startCheck(channels) {
    if (state.checker.running) { toast('Já existe uma checagem em andamento. Aguarde ou cancele.', 'info'); return; }
    const list = channels && channels.length ? channels : db.channels.slice();
    if (!list.length) { toast('Nenhum canal para checar', 'info'); return; }
    const c = state.checker;
    c.running = true; c.cancel = false; c.total = list.length; c.done = 0; c.online = 0; c.offline = 0; c.unknown = 0; c.current = '';
    c.controllers = new Set();
    const conc = Math.min(16, Math.max(1, Number(db.settings.concurrency) || 6));
    let idx = 0;
    const updateProgress = debounce(() => { updateCheckerUI(); }, 120);
    const worker = async () => {
      while (!c.cancel) {
        const i = idx++;
        if (i >= list.length) return;
        const ch = list[i];
        c.current = ch.name;
        if (c.cancel) return;
        let res;
        try { res = await checkOne(ch); } catch (_) { return; }
        if (c.cancel) return;
        ch.status = res.status; ch.httpStatus = res.httpStatus || 0; ch.latencyMs = res.latencyMs || 0; ch.checkedAt = new Date().toISOString();
        if (res.status === 'online') c.online++;
        else if (res.status === 'offline') c.offline++;
        else c.unknown++;
        updateRowStatus(ch);
        c.done++;
        updateProgress();
        await sleep(10);
      }
    };
    const workers = [];
    for (let k = 0; k < Math.min(conc, list.length); k++) workers.push(worker());
    await Promise.all(workers);
    c.running = false; c.current = '';
    db.settings.lastHealthCheck = new Date().toISOString();
    saveNow();
    updateCheckerUI();
    refreshBadges();
    if (state.route === 'canais') renderChannelsTable();
    if (state.route === 'checador') renderChecker(state.view);
    if (state.route === 'dashboard') renderDashboard(state.view);
    toast(c.cancel ? `Checagem cancelada: ${fmtNum(c.done)} de ${fmtNum(c.total)} testados` : `Checagem concluída: ${fmtNum(c.online)} online, ${fmtNum(c.offline)} offline, ${fmtNum(c.unknown)} desconhecidos`, c.cancel ? 'info' : 'ok', 5500);
  }

  function cancelCheck() {
    const c = state.checker;
    if (!c.running) return;
    c.cancel = true;
    for (const ctrl of c.controllers) { try { ctrl.abort(); } catch (_) {} }
    toast('Cancelando checagem...', 'info', 1800);
  }

  function updateRowStatus(ch) {
    if (state.route !== 'canais') return;
    if (!state.pageIdSet || !state.pageIdSet.has(ch.id)) return;
    const tr = document.querySelector(`#chTbody tr[data-id="${ch.id}"]`);
    if (tr) {
      const cell = tr.querySelector('.status-cell');
      if (cell) cell.innerHTML = statusBadge(ch);
    }
  }

  function updateCheckerUI() {
    const c = state.checker;
    const box = $('#checkProgress');
    if (box) {
      box.classList.toggle('hidden', !c.running && !c.done);
      const pct = c.total ? Math.round(c.done / c.total * 100) : 0;
      const bar = $('#checkBar'); if (bar) bar.style.width = pct + '%';
      const lab = $('#checkLabel'); if (lab) lab.textContent = c.running ? `Checando canais... ${pct}%` : (c.cancel ? 'Checagem cancelada' : 'Checagem concluída!');
      const cnt = $('#checkCount'); if (cnt) cnt.textContent = `${fmtNum(c.done)} de ${fmtNum(c.total)}`;
      const on = $('#checkOnline'); if (on) on.textContent = `${fmtNum(c.online)} online`;
      const off = $('#checkOffline'); if (off) off.textContent = `${fmtNum(c.offline)} offline`;
      const unk = $('#checkUnknown'); if (unk) unk.textContent = `${fmtNum(c.unknown)} desconhecidos`;
      const cur = $('#checkCurrent'); if (cur) cur.textContent = c.running && c.current ? `Testando: ${c.current}` : '';
    }
    const cancelBtn = $('#cancelCheckBtn');
    if (cancelBtn) cancelBtn.disabled = !c.running;
    const runBtns = ['#checkAllBtn', '#checkOfflineBtn', '#checkSelectedBtn'];
    runBtns.forEach((sel) => { const b = $(sel); if (b) b.disabled = c.running; });
  }

  function renderChecker(view) {
    const s = stats();
    const selCount = state.channels.selected.size;
    const recent = db.channels.filter((c) => c.checkedAt).sort((a, b) => String(b.checkedAt).localeCompare(String(a.checkedAt))).slice(0, 30);
    view.innerHTML = `
      <div class="stack">
        <div class="grid grid-4">
          <div class="card stat" style="--glow:rgba(37,208,122,.15)"><div class="stat-head">Online</div><div class="stat-value" style="color:#6ee7b7">${fmtNum(s.online)}</div></div>
          <div class="card stat" style="--glow:rgba(255,93,115,.14)"><div class="stat-head">Offline</div><div class="stat-value" style="color:#ff8fa3">${fmtNum(s.offline)}</div></div>
          <div class="card stat"><div class="stat-head">Desconhecidos</div><div class="stat-value">${fmtNum(s.unknown)}</div></div>
          <div class="card stat"><div class="stat-head">Última checagem</div><div class="stat-value" style="font-size:18px;margin-top:16px">${timeAgo(s.lastHealthCheck)}</div></div>
        </div>

        <div class="card">
          <h3 class="card-title">Checar streams no navegador</h3>
          <div class="row mb-12">
            <button class="btn btn-primary" id="checkAllBtn">${ICON.refresh} Checar todos (${fmtNum(s.total)})</button>
            <button class="btn" id="checkOfflineBtn">Checar offline/desconhecidos</button>
            <button class="btn" id="checkSelectedBtn" ${selCount ? '' : 'disabled'}>Checar selecionados (${fmtNum(selCount)})</button>
            <button class="btn btn-danger" id="cancelCheckBtn" disabled>Cancelar</button>
            <span class="small muted">Concorrência: ${db.settings.concurrency} · timeout: ${(db.settings.timeoutMs / 1000).toFixed(1)}s (configurável em Configurações)</span>
          </div>
          <div id="checkProgress" class="hidden">
            <div class="row-between mb-8">
              <strong id="checkLabel">Checando...</strong>
              <span class="small muted" id="checkCount"></span>
            </div>
            <div class="progress"><div class="progress-bar" id="checkBar"></div></div>
            <div class="row mt-8">
              <span class="badge badge-green" id="checkOnline">0 online</span>
              <span class="badge badge-red" id="checkOffline">0 offline</span>
              <span class="badge badge-gray" id="checkUnknown">0 desconhecidos</span>
              <span class="small muted" id="checkCurrent"></span>
            </div>
          </div>
          <div class="notice blue mt-12 small">
            <strong>Por que alguns canais ficam "desconhecido"?</strong> O navegador aplica a política de <strong>CORS</strong>: só é possível ler a resposta HTTP de servidores que liberam o acesso. Quando o servidor não libera, o checador tenta uma requisição <em>no-cors</em> — se o servidor responder, o canal é marcado como <strong>desconhecido</strong> (provavelmente funciona em apps de IPTV como VLC, TiviMate e Smarters, que não sofrem essa restrição). Um canal só é marcado <strong>offline</strong> quando nem essa requisição obtém resposta. Por isso o resultado no navegador é uma estimativa.
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">Últimos canais checados</h3>
          <div id="recentChecks">
            ${recent.length ? `<div class="table-wrap"><table><thead><tr><th>Canal</th><th>Grupo</th><th>Status</th><th>HTTP</th><th>Latência</th><th>Quando</th><th></th></tr></thead><tbody>
              ${recent.map((ch) => `<tr>
                <td><div class="ch-cell">${logoHtml(ch)}<div><div class="ch-name">${esc(ch.name)}</div><div class="ch-sub">${esc(ch.url)}</div></div></div></td>
                <td><span class="badge badge-gray">${esc(ch.group)}</span></td>
                <td>${statusBadge(ch)}</td>
                <td class="small muted">${ch.httpStatus ? 'HTTP ' + ch.httpStatus : '—'}</td>
                <td class="small muted">${ch.latencyMs ? ch.latencyMs + ' ms' : '—'}</td>
                <td class="small muted">${timeAgo(ch.checkedAt)}</td>
                <td><button class="btn btn-sm" data-play="${esc(ch.id)}">Testar</button></td>
              </tr>`).join('')}
            </tbody></table></div>` : '<div class="empty small">Nenhum canal checado ainda. Clique em "Checar todos" para começar.</div>'}
          </div>
        </div>
      </div>`;
    $('#checkAllBtn').onclick = () => startCheck(db.channels.slice());
    $('#checkOfflineBtn').onclick = () => startCheck(db.channels.filter((c) => c.status !== 'online'));
    $('#checkSelectedBtn').onclick = () => {
      const list = Array.from(state.channels.selected).map(getChannel).filter(Boolean);
      if (!list.length) { toast('Nenhum canal selecionado na página Canais', 'info'); return; }
      startCheck(list);
    };
    $('#cancelCheckBtn').onclick = cancelCheck;
    view.querySelectorAll('[data-play]').forEach((b) => b.onclick = () => { const ch = getChannel(b.dataset.play); if (ch) openPlayer(ch); });
    updateCheckerUI();
  }

  // ---------- SETTINGS ----------
  function renderConfig(view) {
    const st = db.settings;
    const s = stats();
    view.innerHTML = `
      <div class="stack">
        <div class="grid grid-2">
          <div class="card">
            <h3 class="card-title">⚙️ Preferências do painel</h3>
            <form id="setForm" class="stack" style="gap:12px">
              <div class="form-grid">
                <div class="field"><label>Concorrência do checador</label><input class="input" name="concurrency" type="number" min="1" max="16" value="${st.concurrency}"><span class="hint">Testes simultâneos (1–16, padrão 6)</span></div>
                <div class="field"><label>Timeout do checador (ms)</label><input class="input" name="timeoutMs" type="number" min="1500" max="30000" step="500" value="${st.timeoutMs}"><span class="hint">1500–30000 ms (padrão 6000)</span></div>
                <div class="field"><label>Canais por página</label><input class="input" name="pageSize" type="number" min="10" max="200" value="${st.pageSize}"><span class="hint">10–200 (padrão 60)</span></div>
              </div>
              <button class="btn btn-primary" type="submit">Salvar preferências</button>
            </form>
          </div>

          <div class="stack">
            <div class="card">
              <h3 class="card-title">💾 Backup e restauração</h3>
              <div class="small muted mb-12">Exporta todos os dados (${fmtNum(s.total)} canais, ${fmtNum(s.sources)} fontes, ${fmtNum(s.playlists)} playlists e configurações) em um arquivo JSON.</div>
              <div class="row">
                <button class="btn btn-primary" id="exportBtn">${ICON.download} Exportar backup JSON</button>
                <button class="btn" id="importBtn">${ICON.upload} Importar backup</button>
                <input type="file" id="importFile" accept=".json,application/json" class="hidden">
              </div>
              <div class="hr"></div>
              <div class="small muted mb-12">Restaurar o catálogo inicial apaga os canais e fontes atuais e volta aos dados embutidos no arquivo (catálogo iptv-org + lista de exemplo).</div>
              <div class="row">
                <button class="btn" id="restoreCatalogBtn">${ICON.refresh} Restaurar catálogo inicial</button>
                <button class="btn btn-danger" id="wipeBtn">Limpar todos os dados</button>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">📦 Sobre esta versão</h3>
          <div class="kv">
            <dt>Versão</dt><dd>Arquivo único HTML (standalone) — funciona via <span class="mono">file://</span>, sem servidor</dd>
            <dt>Armazenamento</dt><dd>${idbOk ? 'IndexedDB do navegador (recomendado para listas grandes)' : 'localStorage do navegador (fallback — limite ~5 MB)'} · ${fmtNum(db.channels.length)} canais salvos</dd>
            <dt>Player</dt><dd>hls.js via CDN (com fallback para HLS nativo), vídeo nativo e iframe para embeds</dd>
            <dt>Catálogo inicial</dt><dd>Snapshot de canais públicos do iptv-org (embutido) + lista de exemplo com links expirados de 2018</dd>
            <dt>Versão completa</dt><dd>O projeto Node.js do mesmo painel oferece login, hospedagem de links M3U/Xtream, página pública e PWA</dd>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">⚖️ Aviso legal</h3>
          <div class="small muted" style="line-height:1.8">
            Este painel é uma ferramenta de gerenciamento de listas IPTV e <strong>não hospeda, fornece ou distribui conteúdo audiovisual</strong>.
            O catálogo inicial é composto por canais públicos do projeto <strong>iptv-org</strong> (snapshot embutido no arquivo).
            A lista de exemplo ("LISTA EXCLUSIVA") contém links de 2018 já expirados, mantida apenas como demonstração.
            Qualquer conteúdo importado por você é de sua inteira responsabilidade — certifique-se de possuir as licenças ou autorizações necessárias.
            Canais adultos nunca são incluídos no catálogo inicial nem na importação automática, e só aparecem em playlists quando a opção "incluir adulto" é marcada explicitamente.
          </div>
        </div>

        <div class="foot-legal">Lenny TV — ferramenta de gestão de listas. Não hospeda conteúdo; catálogo inicial: iptv-org; conteúdo importado: responsabilidade do usuário.</div>
      </div>`;

    if (window.IPTVCloud && window.IPTVCloud.appendToConfig) { try { window.IPTVCloud.appendToConfig(view); } catch (_) {} }
    if (window.IPTVAI && window.IPTVAI.appendToConfig) { try { window.IPTVAI.appendToConfig(view); } catch (_) {} }
    if (window.IPTVEpg && window.IPTVEpg.appendToConfig) { try { window.IPTVEpg.appendToConfig(view); } catch (_) {} }
    if (window.IPTVLite && window.IPTVLite.appendToConfig) { try { window.IPTVLite.appendToConfig(view); } catch (_) {} }
    $('#setForm').onsubmit = (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      db.settings.concurrency = Math.min(16, Math.max(1, parseInt(fd.concurrency, 10) || 6));
      db.settings.timeoutMs = Math.min(30000, Math.max(1500, parseInt(fd.timeoutMs, 10) || 6000));
      db.settings.pageSize = Math.min(200, Math.max(10, parseInt(fd.pageSize, 10) || 60));
      saveNow();
      toast('Configurações salvas', 'ok');
      navigate('config');
    };
    $('#exportBtn').onclick = () => {
      const meta = { app: 'iptv-painel-standalone', exportedAt: new Date().toISOString(), version: db.version || 1, settings: db.settings, sources: db.sources, playlists: db.playlists };
      const safeChannels = db.channels.filter((c) => !isAdultChannel(c));
      const parts = [JSON.stringify(meta).slice(0, -1) + ',"channels":['];
      const CH = 2000;
      for (let i = 0; i < safeChannels.length; i += CH) {
        const chunk = safeChannels.slice(i, i + CH).map((c) => JSON.stringify(c)).join(',');
        parts.push((i ? ',' : '') + chunk);
      }
      parts.push(']}');
      downloadBlobObj(new Blob(parts, { type: 'application/json' }), `iptv-painel-backup-${new Date().toISOString().slice(0, 10)}.json`);
      toast(`Backup exportado (${fmtNum(db.channels.length)} canais)`, 'ok');
    };
    $('#importBtn').onclick = () => $('#importFile').click();
    $('#importFile').onchange = async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      if (!await confirmDialog('Importar o backup substituirá TODOS os dados atuais (canais, fontes, playlists e configurações). Deseja continuar?', { confirmText: 'Importar backup' })) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!data || !Array.isArray(data.channels) || !Array.isArray(data.sources)) throw new Error('Arquivo de backup inválido');
        db = {
          version: 1,
          settings: Object.assign(defaultSettings(), data.settings || {}),
          sources: data.sources.map((s) => Object.assign({ enabled: true, count: 0, status: 'ok', note: '', url: '', type: 'url' }, s)),
          channels: data.channels.map(fromSeedChannel),
          playlists: Array.isArray(data.playlists) ? data.playlists : [],
        };
        recalcSourceCounts(); dbVer++; saveNow();
        state.channels.selected.clear();
        refreshBadges();
        toast(`Backup restaurado: ${fmtNum(db.channels.length)} canais, ${fmtNum(db.sources.length)} fontes, ${fmtNum(db.playlists.length)} playlists`, 'ok', 5000);
        navigate('dashboard');
      } catch (err) { toast('Erro ao importar backup: ' + (err.message || err), 'err', 6000); }
    };
    $('#restoreCatalogBtn').onclick = async () => {
      if (!await confirmDialog('Restaurar o catálogo inicial? Os canais, fontes e playlists atuais serão substituídos pelos dados embutidos no arquivo.', { confirmText: 'Restaurar catálogo' })) return;
      db = seedDb(); dbVer++; db.settings.catalogCleared = false; db.settings.keepLocalCatalog = true;
      saveNow(); state.channels.selected.clear();
      refreshBadges();
      toast('Catálogo inicial restaurado', 'ok');
      navigate('dashboard');
    };
    $('#wipeBtn').onclick = async () => {
      if (!await confirmDialog('Apagar TODOS os dados do painel (canais, fontes, playlists e configurações)? Não é possível desfazer.', { confirmText: 'Apagar tudo' })) return;
      db = { version: 1, settings: defaultSettings(), sources: [], channels: [], playlists: [] };
      dbVer++;
      saveNow(); state.channels.selected.clear();
      refreshBadges();
      toast('Dados apagados. Use "Restaurar catálogo inicial" para voltar ao catálogo embutido.', 'ok', 5000);
      navigate('dashboard');
    };
  }

  // ---------- Boot ----------
  async function init() {
    try { window.__bootStart = Date.now(); } catch (_) {}
    try {
      await Promise.race([loadDbAsync(), new Promise((_, rej) => setTimeout(() => rej(new Error('Tempo esgotado ao carregar os dados locais (15s).')), 15000))]);
    } catch (e) {
      if (!db) { try { db = seedDb(); } catch (_) { db = { version: 1, settings: defaultSettings(), sources: [], channels: [], playlists: [] }; } }
      try { if (window.IPTVLite && window.IPTVLite.showFatal) window.IPTVLite.showFatal('Não foi possível carregar seus dados locais', e); } catch (_) {}
    }
    try { if (window.IPTVLite && window.IPTVLite.apply) window.IPTVLite.apply(); } catch (_) {}
    try {
      const wasFresh = !!db._freshSeed;
      if (!db.settings.catalogCleared && !db.settings.keepLocalCatalog && window.IPTVCloud && window.IPTVCloud._rtdbGet) {
        const st = await window.IPTVCloud._rtdbGet('state', 1800).catch(() => null);
        if (st && st.empty === true) {
          db.channels = []; db.sources = []; db.playlists = [];
          db.settings.catalogCleared = true;
          delete db._freshSeed;
          await saveNow();
        }
      }
      try { delete db._freshSeed; } catch (_) {}
    } catch (_) {}
    const view = $('#view');
    state.view = view;
    refreshBadges();
    $$('#nav .nav-item').forEach((b) => b.addEventListener('click', () => navigate(b.dataset.route)));
    $('#menuBtn').onclick = () => { $('#sidebar').classList.add('open'); $('#sidebarOverlay').classList.add('show'); };
    $('#sidebarOverlay').onclick = closeSidebar;
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && window._closeModal) window._closeModal(); });
    window.addEventListener('hashchange', () => {
      const r = (location.hash || '').replace(/^#\/?/, '');
      if (ROUTES[r] && r !== state.route) navigate(r);
    });
    const initial = (location.hash || '').replace(/^#\/?/, '');
    navigate(ROUTES[initial] ? initial : 'home');
    window.addEventListener('pagehide', () => { try { saveNow(); } catch (_) {} });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { try { saveNow(); } catch (_) {} } });
  }

  // Expor utilitários para testes/harness
  window.IPTVApp = {
    get db() { return db; },
    get version() { return dbVer; },
    get usingIdb() { return idbOk; },
    state,
    init, navigate, stats, getFilteredChannels, filterChannelsForPlaylist, buildM3U, buildTXT,
    buildM3UParts, buildTXTParts, addItemsAsSource, parseContent: P.parseContent, detectKind: P.detectKind, toSVG: QR.toSVG,
    startCheck, openPlayer, openPlaylistDetail, openChannelModal, seedDb, fromSeedChannel,
    importBlobSmart, openImportProgress, flushSave, loadDbAsync,
    openIdb, idbGet, idbSet, idbDel, defaultSettings, hydrateDb, saveSettingsOnly,
    // helpers usados pelo módulo Player
    esc, fmtNum, fmtDate, timeAgo, toast, save, saveNow, addItemsAsSource, recalcSourceCounts,
    classifyChannelType, isAdultChannel, normalizeChannelTypes, reclassifyChannels, adultUnlockedNow, clearChannelCaches,
    refreshBadges, navigate, ensureHls, isHlsUrl, isDirectMedia, isEmbedUrl, toEmbedUrl, copyText,
    confirmDialog, openModal, findAlternatives, getChannel, downloadBlob, downloadBlobObj, logoHtml, statusBadge,
    groupsList, uid, escAttr, sourceTypeBadge, slug, normText, searchKey, nameKey,
    KIND_LABEL, KIND_PLURAL, KIND_BADGE, ICON,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { window.__IPTV_READY__ = init(); });
  else window.__IPTV_READY__ = init();
})();
