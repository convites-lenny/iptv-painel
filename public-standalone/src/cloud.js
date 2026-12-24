/* Nuvem / dados compartilhados — Firestore REST (banco 'iptv') para o painel standalone */
(function () {
  'use strict';

  const CFG = {
    projectId: 'iptv-cdc32',
    databaseId: 'iptv',
    apiKey: 'AIzaSyAY4UmfbvxqbWwf4tcCsrn8Tnb3Gr0UxAk',
  };
  const DOCS_BASE = `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/${CFG.databaseId}/documents`;
  const SHARED_PATH = 'shared';
  const CODE_KEY = 'iptv-panel-admin-code-v1';
  const APPLIED_KEY = 'iptv-panel-cloud-applied-v1';
  const BANNER_DISMISSED_KEY = 'iptv-panel-cloud-banner-dismissed-v1';
  const CLOUD_SOURCE_ID = 'cloud-shared';
  const CLOUD_SOURCE_NAME = 'Catálogo compartilhado (nuvem)';
  // Firestore limita cada documento a 1 MiB. Compactamos (gzip+base64 quando suportado) e
  // dividimos por BYTES (não por caracteres, para não estourar com acentos/emoji).
  const CHUNK_BYTES = 700000; // ~684 KB de payload por documento (margem para metadados)
  const MAX_PARTS = 300;      // ~200 MB compactados — cobre listas de 100k+ canais com folga
  const MAX_CHARS_LEGACY = 650000;

  // ---------- Compactação / partes (compartilhado com serverlists.js) ----------
  const hasCompression = (() => { try { return typeof CompressionStream === 'function' && typeof DecompressionStream === 'function'; } catch (_) { return false; } })();
  function bytesToB64(bytes) {
    let s = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(s);
  }
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function gzipBytes(bytes) {
    const cs = new CompressionStream('gzip');
    const stream = new Blob([bytes]).stream().pipeThrough(cs);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function gunzipBytes(bytes) {
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  /** Codifica um objeto em string (gzip+base64 quando suportado) e devolve { enc, data }. */
  async function encodePayload(obj) {
    const json = JSON.stringify(obj);
    if (hasCompression) {
      try {
        const gz = await gzipBytes(new TextEncoder().encode(json));
        const b64 = bytesToB64(gz);
        if (b64.length < json.length * 0.95) return { enc: 'gz', data: 'gz:' + b64 };
      } catch (_) { /* fallback raw */ }
    }
    return { enc: 'raw', data: json };
  }
  async function decodePayload(enc, data) {
    const str = String(data || '');
    if (enc === 'gz' || str.startsWith('gz:')) {
      const bytes = b64ToBytes(str.startsWith('gz:') ? str.slice(3) : str);
      const raw = await gunzipBytes(bytes);
      return JSON.parse(new TextDecoder('utf-8').decode(raw));
    }
    return JSON.parse(str);
  }
  /** Divide uma string em partes de no máximo maxBytes bytes UTF-8 (sem cortar caracteres). */
  function chunkStringBytes(str, maxBytes = CHUNK_BYTES) {
    if (str.length <= maxBytes) return [str];
    const enc = new TextEncoder();
    const bytes = enc.encode(str);
    if (bytes.length <= maxBytes) return [str];
    const dec = new TextDecoder('utf-8');
    const parts = [];
    let start = 0;
    while (start < bytes.length) {
      let end = Math.min(bytes.length, start + maxBytes);
      // recua até um limite de caractere UTF-8 (byte de continuação 10xxxxxx)
      while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
      if (end <= start) end = Math.min(bytes.length, start + maxBytes);
      parts.push(dec.decode(bytes.subarray(start, end)));
      start = end;
    }
    return parts;
  }
  async function mapLimit(items, limit, fn) {
    const out = new Array(items.length);
    let idx = 0;
    const worker = async () => {
      while (true) {
        const i = idx++;
        if (i >= items.length) return;
        out[i] = await fn(items[i], i);
      }
    };
    const workers = [];
    for (let k = 0; k < Math.min(limit, items.length); k++) workers.push(worker());
    await Promise.all(workers);
    return out;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- Realtime Database (espelho/fallback quando o Firestore está sem cota) ----------
  const RTDB_BASE = 'https://iptv-cdc32-default-rtdb.firebaseio.com';
  function rtdbUrl(key) { return `${RTDB_BASE}/shared/${encodeURIComponent(key)}.json?auth=${encodeURIComponent(CFG.apiKey)}`; }
  async function rtdbGet(key, timeoutMs = 10000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(rtdbUrl(key), { method: 'GET', cache: 'no-store', signal: ctrl.signal });
      if (!res.ok) return null;
      const txt = await res.text();
      if (!txt || txt === 'null') return null;
      try { return JSON.parse(txt); } catch (_) { return null; }
    } catch (_) { return null; } finally { clearTimeout(timer); }
  }
  async function rtdbPut(key, value, timeoutMs = 20000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(rtdbUrl(key), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value), signal: ctrl.signal });
      if (!res.ok) { let d = ''; try { d = await res.text(); } catch (_) {} throw new Error('RTDB HTTP ' + res.status + (d ? ' — ' + d.slice(0, 120) : '')); }
      return true;
    } finally { clearTimeout(timer); }
  }
  /** Grava no RTDB com o esquema de código (grava com adminCode e remove em seguida). */
  async function rtdbWrite(key, value, code) {
    if (!code) { const e = new Error('Informe o código de administrador.'); e.code = 'NOCODE'; throw e; }
    if (typeof value === 'string') {
      await rtdbPut(key, { v: value, adminCode: code });
      await rtdbPut(key, { v: value });
      return;
    }
    await rtdbPut(key, Object.assign({}, value, { adminCode: code }));
    await rtdbPut(key, value);
  }
  async function rtdbGetStr(key) { const r = await rtdbGet(key); if (r == null) return null; if (typeof r === 'string') return r; if (typeof r === 'object' && typeof r.v === 'string') return r.v; return null; }
  async function rtdbDelete(key) {
    // marca com adminCode e apaga (regra: data.adminCode == código)
    const cur = await rtdbGet(key).catch(() => null);
    if (cur == null) return false;
    try { await rtdbPut(key, Object.assign({}, typeof cur === 'object' ? cur : { v: cur }, { adminCode: adminCode() })); } catch (_) {}
    const res = await fetch(rtdbUrl(key), { method: 'DELETE' });
    return res.ok;
  }

  const A = () => window.IPTVApp;
  const esc = (s) => A().esc(s);
  const fmtNum = (n) => A().fmtNum(n);
  const $ = (sel, root = document) => root.querySelector(sel);

  const state = { meta: null, busy: false, status: '', lastCheck: null, error: '', fsBlockedUntil: 0 };
  function fsBlocked() { return state.fsBlockedUntil && Date.now() < state.fsBlockedUntil; }

  function adminCode() { try { return localStorage.getItem(CODE_KEY) || ''; } catch (_) { return ''; } }
  function setAdminCode(v) { try { if (v) localStorage.setItem(CODE_KEY, v); else localStorage.removeItem(CODE_KEY); } catch (_) {} }
  function appliedKey() { try { return localStorage.getItem(APPLIED_KEY) || ''; } catch (_) { return ''; } }
  function setAppliedKey(v) { try { localStorage.setItem(APPLIED_KEY, v); } catch (_) {} }

  function docUrl(id, coll) { return `${DOCS_BASE}/${coll || SHARED_PATH}/${encodeURIComponent(id)}?key=${encodeURIComponent(CFG.apiKey)}`; }

  function httpErrMsg(status, bodyText) {
    if (status === 429) return 'Firestore HTTP 429 — cota diária gratuita do Firestore atingida. Tente novamente após a virada do dia (horário do Pacífico) ou ative o billing no projeto.';
    let detail = '';
    try { const j = JSON.parse(bodyText); if (j.error && j.error.message) detail = j.error.message; } catch (_) {}
    return 'Firestore HTTP ' + status + (detail ? ' — ' + detail : '');
  }
  async function fsGet(id, timeoutMs = 8000, coll = SHARED_PATH, retries = 2) {
    if (fsBlocked()) throw new Error('Firestore temporariamente indisponível (cota diária atingida).');
    let lastErr = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(docUrl(id, coll), { method: 'GET', cache: 'no-store', signal: ctrl.signal });
        if (res.status === 404) return null;
        if (res.status === 403) throw new Error('Acesso negado pelas regras do Firestore (403).');
        if (res.status === 429 || res.status === 500 || res.status === 503) {
          const txt = await res.text().catch(() => '');
          lastErr = new Error(httpErrMsg(res.status, txt));
          if (res.status === 429) { state.fsBlockedUntil = Date.now() + 60000; throw lastErr; }
          if (attempt < retries) { await sleep(600 * (attempt + 1)); continue; }
          throw lastErr;
        }
        if (!res.ok) throw new Error(httpErrMsg(res.status, await res.text().catch(() => '')));
        return decodeDoc(await res.json());
      } catch (e) {
        if (e && e.name === 'AbortError') { lastErr = new Error('Tempo esgotado ao ler do Firestore (' + id + ').'); if (attempt < retries) continue; throw lastErr; }
        if (e && e.code === 'DENIED') throw e;
        lastErr = e;
        if (attempt < retries && (!e.message || /HTTP 5|rede|fetch|network/i.test(e.message))) { await sleep(600 * (attempt + 1)); continue; }
        throw e;
      } finally { clearTimeout(timer); }
    }
    throw lastErr || new Error('Falha ao ler do Firestore.');
  }
  function decodeDoc(j) {
    if (!j || !j.fields) return null;
    const out = {};
    for (const [k, v] of Object.entries(j.fields)) {
      if (v.stringValue !== undefined) out[k] = v.stringValue;
      else if (v.integerValue !== undefined) out[k] = Number(v.integerValue);
      else if (v.doubleValue !== undefined) out[k] = Number(v.doubleValue);
      else if (v.booleanValue !== undefined) out[k] = v.booleanValue;
      else if (v.timestampValue !== undefined) out[k] = v.timestampValue;
      else if (v.nullValue !== undefined) out[k] = null;
      else out[k] = v;
    }
    return out;
  }
  function encodeDoc(obj) {
    const fields = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined || v === null) continue;
      if (typeof v === 'string') fields[k] = { stringValue: v };
      else if (typeof v === 'number') fields[k] = Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
      else if (typeof v === 'boolean') fields[k] = { booleanValue: v };
      else fields[k] = { stringValue: String(v) };
    }
    return { fields };
  }
  async function fsPatch(id, obj, coll = SHARED_PATH, retries = 2) {
    if (fsBlocked()) throw new Error('Firestore temporariamente indisponível (cota diária atingida).');
    let lastErr = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      try {
        const res = await fetch(docUrl(id, coll), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(encodeDoc(obj)), signal: ctrl.signal });
        if (res.status === 403) { const e = new Error('Código de administrador inválido ou sem permissão de publicação.'); e.code = 'DENIED'; throw e; }
        if (res.status === 429 || res.status === 500 || res.status === 503) {
          const txt = await res.text().catch(() => '');
          lastErr = new Error(httpErrMsg(res.status, txt));
          if (res.status === 429) { state.fsBlockedUntil = Date.now() + 60000; throw lastErr; }
          if (attempt < retries) { await sleep(700 * (attempt + 1)); continue; }
          throw lastErr;
        }
        if (!res.ok) throw new Error(httpErrMsg(res.status, await res.text().catch(() => '')));
        return res.json();
      } catch (e) {
        if (e && e.name === 'AbortError') { lastErr = new Error('Tempo esgotado ao gravar no Firestore (' + id + ').'); if (attempt < retries) continue; throw lastErr; }
        if (e && e.code === 'DENIED') throw e;
        lastErr = e;
        if (attempt < retries && (!e.message || /HTTP 5|rede|fetch|network/i.test(e.message))) { await sleep(700 * (attempt + 1)); continue; }
        throw e;
      } finally { clearTimeout(timer); }
    }
    throw lastErr || new Error('Falha ao gravar no Firestore.');
  }
  /** Apaga um doc: marca com adminCode (update permitido) e em seguida faz DELETE (permitido pela regra). */
  async function deleteDoc(id, code, coll = SHARED_PATH) {
    if (!code) { const e = new Error('Informe o código de administrador.'); e.code = 'NOCODE'; throw e; }
    const res = await fetch(docUrl(id, coll), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(encodeDoc({ adminCode: code })) });
    if (res.status === 404) return false;
    if (res.status === 403) { const e = new Error('Código de administrador inválido.'); e.code = 'DENIED'; throw e; }
    if (!res.ok) throw new Error(httpErrMsg(res.status, await res.text().catch(() => '')));
    const del = await fetch(docUrl(id, coll), { method: 'DELETE' });
    if (del.status === 404) return true;
    if (del.status === 403) { const e = new Error('Sem permissão para apagar.'); e.code = 'DENIED'; throw e; }
    if (!del.ok) throw new Error(httpErrMsg(del.status, await del.text().catch(() => '')));
    return true;
  }
  /** Grava com o código de admin e imediatamente remove o campo adminCode (nunca fica legível). */
  async function fsWrite(id, data, code, coll) {
    if (!code) { const e = new Error('Informe o código de administrador.'); e.code = 'NOCODE'; throw e; }
    await fsPatch(id, Object.assign({}, data, { adminCode: code }), coll);
    await fsPatch(id, data, coll);
  }

  // ---------- Formato compacto ----------
  function packData() {
    const db = A().db;
    const channels = db.channels.filter((c) => !(A().isAdultChannel && A().isAdultChannel(c)) && c.type !== 'adult').map((c) => [
      c.name || '', c.url || '', c.logo || '', c.group || 'Sem grupo', c.type || 'live', c.source || '', c.tvgId || '',
    ]);
    return {
      v: 1,
      publishedAt: new Date().toISOString(),
      author: 'Administrador',
      channels,
      sources: db.sources.map((s) => ({ id: s.id, name: s.name, type: s.type, url: s.url || '', enabled: s.enabled !== false, note: s.note || '' })),
      playlists: db.playlists.map((p) => ({ id: p.id, name: p.name, filters: p.filters || {}, createdAt: p.createdAt || null })),
    };
  }
  function unpackPayload(obj) {
    const items = [];
    const arr = Array.isArray(obj.channels) ? obj.channels : [];
    for (const a of arr) {
      if (!a) continue;
      const name = String(a[0] || '').trim();
      const url = String(a[1] || '').trim();
      if (!name || !/^(https?|rtmp|rtsp|rtmps|udp|rtp|mms|mmsh|plugin):\/\//i.test(url)) continue;
      items.push({
        name: name.slice(0, 300), url, logo: String(a[2] || ''), group: String(a[3] || 'Sem grupo').slice(0, 160),
        kind: ['live', 'movie', 'series', 'adult'].includes(a[4]) && a[4] !== 'adult' ? a[4] : 'live',
        source: String(a[5] || CLOUD_SOURCE_NAME), tvgId: String(a[6] || ''),
      });
    }
    return { items, publishedAt: obj.publishedAt || '', author: obj.author || 'Administrador', sources: obj.sources || [], playlists: obj.playlists || [] };
  }

  // ---------- Publicar ----------
  async function publish(code, opts = {}) {
    let waited = 0;
    while (state.busy && waited < 20000) { await new Promise((r) => setTimeout(r, 150)); waited += 150; }
    if (state.busy) { A().toast('Já existe uma operação na nuvem em andamento. Aguarde alguns segundos e tente novamente.', 'info'); return null; }
    state.busy = true;
    try {
      code = String(code || '').trim();
      if (!code) { A().toast('Informe o código de administrador para publicar.', 'err'); return null; }
      const payload = packData();
      const chSnapshot = A().db.channels.slice();
      if (!payload.channels.length) { A().toast('Não há canais para publicar.', 'info'); return null; }
      const onProgress = opts.onProgress || (() => {});
      try {
        onProgress(`Compactando ${fmtNum(payload.channels.length)} canais...`);
        const encoded = await encodePayload(payload);
        const parts = chunkStringBytes(encoded.data, CHUNK_BYTES);
        if (parts.length > MAX_PARTS) throw new Error(`Lista muito grande para publicação (${parts.length} partes; máximo ${MAX_PARTS}). Remova canais ou publique uma lista menor.`);
        const updatedAt = payload.publishedAt;
        const meta = {
          kind: 'meta', app: 'iptv-painel-standalone', version: 2, updatedAt, author: payload.author,
          parts: parts.length, enc: encoded.enc, totalChannels: payload.channels.length,
          totalSources: payload.sources.length, totalPlaylists: payload.playlists.length,
          groups: new Set(payload.channels.map((c) => c[3] || 'Sem grupo')).size,
          payloadBytes: encoded.data.length,
        };
        let fsOk = false, fsErr = null;
        // 1) Firestore (melhor esforço — pode falhar por cota/regra)
        if (!fsBlocked()) try {
          let done = 0;
          await mapLimit(parts.map((_, i) => i), 4, async (i) => {
            onProgress(`Publicando catálogo... parte ${i + 1} de ${parts.length}`);
            await fsWrite(`catalog_part_${i}`, { kind: 'catalog_part', idx: i, total: parts.length, enc: encoded.enc, payload: parts[i], updatedAt, author: payload.author }, code);
            done++;
            onProgress(`Publicando catálogo... ${done} de ${parts.length} partes`);
          });
          try {
            const prev = await fsGet('meta', 5000).catch(() => null);
            const prevParts = prev ? (Number(prev.parts) || 0) : 0;
            for (let i = parts.length; i < prevParts; i++) { try { await deleteDoc('catalog_part_' + i, code); } catch (_) {} }
          } catch (_) {}
          if (window.IPTVServer && window.IPTVServer.saveListToServer) {
            onProgress('Salvando lista no servidor...');
            await window.IPTVServer.saveListToServer({ id: 'shared-catalog', name: 'Catálogo compartilhado', origin: 'catálogo', channels: chSnapshot.filter((c) => !(A().isAdultChannel && A().isAdultChannel(c)) && c.type !== 'adult'), sourceType: 'catalog', code });
          }
          onProgress('Publicando metadados...');
          await fsWrite('meta', meta, code);
          fsOk = true;
        } catch (e) { fsErr = e; }
        if (fsBlocked() && !fsErr) fsErr = new Error('Firestore temporariamente indisponível (cota diária atingida).');
        // 2) RTDB (espelho/fallback — funciona mesmo com o Firestore sem cota)
        let rtdbOk = false, rtdbErr = null;
        try {
          onProgress('Publicando no Realtime Database...');
          const prevMeta = await rtdbGet('catalog_meta').catch(() => null);
          const prevParts = prevMeta ? (Number(prevMeta.parts) || 0) : 0;
          for (let i = 0; i < parts.length; i++) {
            onProgress(`Publicando catálogo (RTDB)... parte ${i + 1} de ${parts.length}`);
            await rtdbWrite(`catalog_part_${i}`, parts[i], code);
          }
          for (let i = parts.length; i < prevParts; i++) { try { await rtdbDelete(`catalog_part_${i}`); } catch (_) {} }
          if (window.IPTVServer && window.IPTVServer.saveListToServer) {
            await window.IPTVServer.saveListToServer({ id: 'shared-catalog', name: 'Catálogo compartilhado', origin: 'catálogo', channels: chSnapshot.filter((c) => c.type !== 'adult'), sourceType: 'catalog', code });
          }
          await rtdbWrite('catalog_meta', meta, code);
          rtdbOk = true;
        } catch (e) { rtdbErr = e; }
        if (!fsOk && !rtdbOk) throw new Error((fsErr && fsErr.message) || (rtdbErr && rtdbErr.message) || 'Falha ao publicar');
        try { await rtdbWrite('state', { empty: false, updatedAt }, code); } catch (_) {}
        meta.storage = fsOk && rtdbOk ? 'firestore+rtdb' : (rtdbOk ? 'rtdb' : 'firestore');
        if (rtdbOk && !fsOk) meta.fallbackReason = fsErr ? fsErr.message : '';
        state.meta = meta;
        setAdminCode(code);
        setAppliedKey(`${meta.updatedAt}|${meta.parts}|${meta.totalChannels}`);
        state.lastCheck = new Date().toISOString();
        A().toast(`Publicado na nuvem: ${fmtNum(meta.totalChannels)} canais em ${parts.length} parte(s)${fsOk ? '' : ' (via RTDB — Firestore indisponível)'}.`, fsOk ? 'ok' : 'info', 5000);
        hideBanner();
        return meta;
      } catch (e) {
        A().toast('Falha ao publicar: ' + (e.message || e), 'err', 8000);
        throw e;
      } finally {
        state.busy = false;
        refreshCloudUI();
      }
    } catch (e) { state.busy = false; refreshCloudUI(); throw e; }
  }

  // ---------- Baixar / aplicar ----------
  async function fetchShared(opts = {}) {
    const loadFromFs = async () => {
      const meta = await fsGet('meta', 8000);
      if (!meta || meta.kind !== 'meta') return null;
      const parts = Math.max(1, Number(meta.parts) || 1);
      if (parts > MAX_PARTS) throw new Error('Metadados inválidos (partes demais).');
      const enc = meta.enc || 'raw';
      const chunks = await mapLimit(Array.from({ length: parts }, (_, i) => i), 4, async (i) => {
        const p = await fsGet(`catalog_part_${i}`, 15000);
        if (!p || typeof p.payload !== 'string') throw new Error(`Parte ${i + 1} de ${parts} do catálogo compartilhado não encontrada.`);
        if (opts.onProgress) { try { opts.onProgress({ done: i + 1, total: parts }); } catch (_) {} }
        return p.payload;
      });
      const joined = chunks.join('');
      let obj;
      try { obj = await decodePayload(enc, joined); } catch (_) {
        try { obj = JSON.parse(joined); } catch (e2) { throw new Error('Catálogo compartilhado corrompido.'); }
      }
      return { meta, data: unpackPayload(obj) };
    };
    const loadFromRtdb = async () => {
      const meta = await rtdbGet('catalog_meta');
      if (!meta || meta.kind !== 'meta') return null;
      const parts = Math.max(1, Number(meta.parts) || 1);
      if (parts > MAX_PARTS) throw new Error('Metadados inválidos (partes demais).');
      const enc = meta.enc || 'raw';
      const chunks = await mapLimit(Array.from({ length: parts }, (_, i) => i), 4, async (i) => {
        const p = await rtdbGetStr(`catalog_part_${i}`);
        if (typeof p !== 'string') throw new Error(`Parte ${i + 1} de ${parts} do catálogo compartilhado (RTDB) não encontrada.`);
        if (opts.onProgress) { try { opts.onProgress({ done: i + 1, total: parts }); } catch (_) {} }
        return p;
      });
      const joined = chunks.join('');
      let obj;
      try { obj = await decodePayload(enc, joined); } catch (_) {
        try { obj = JSON.parse(joined); } catch (e2) { throw new Error('Catálogo compartilhado corrompido (RTDB).'); }
      }
      return { meta, data: unpackPayload(obj) };
    };
    let fsErr = null;
    if (!fsBlocked()) try {
      const r = await loadFromFs();
      if (r) return r;
    } catch (e) { fsErr = e; }
    try {
      const r = await loadFromRtdb();
      if (r) { r.meta = Object.assign({}, r.meta, { storage: 'rtdb' }); return r; }
    } catch (e) { if (fsErr) throw fsErr; throw e; }
    if (fsErr) throw fsErr;
    return null;
  }
  function applyShared(meta, data, opts = {}) {
    const A1 = A();
    const db = A1.db;
    // remove a versão anterior da fonte nuvem (mantém dados locais de outras fontes)
    if (!opts.keepExistingCloud) db.channels = db.channels.filter((c) => c.sourceId !== CLOUD_SOURCE_ID);
    const existing = new Set();
    for (const c of db.channels) existing.add(String(c.url || '').trim().toLowerCase().replace(/\/+$/, ''));
    let source = db.sources.find((s) => s.id === CLOUD_SOURCE_ID);
    if (!source) {
      source = { id: CLOUD_SOURCE_ID, name: CLOUD_SOURCE_NAME, type: 'cloud', url: '', enabled: true, note: 'Dados compartilhados pelo administrador via Firestore', count: 0, status: 'ok', lastRefreshAt: meta.updatedAt || new Date().toISOString(), addedAt: new Date().toISOString() };
      db.sources.push(source);
    }
    source.name = CLOUD_SOURCE_NAME;
    source.lastRefreshAt = meta.updatedAt || new Date().toISOString();
    source.note = `Compartilhado por ${data.author || 'Administrador'} · ${fmtNum(data.items.length)} canais`;
    const fresh = [];
    const nowIso = new Date().toISOString();
    const seen = new Set();
    for (const it of data.items) {
      const k = it.url.trim().toLowerCase().replace(/\/+$/, '');
      if (!k || existing.has(k) || seen.has(k)) continue;
      seen.add(k);
      fresh.push(A1.fromSeedChannel({
        id: 'cl_' + fresh.length.toString(36) + '_' + Math.random().toString(36).slice(2, 7),
        name: it.name, url: it.url, logo: it.logo, group: it.group, type: it.kind, source: CLOUD_SOURCE_NAME, sourceId: CLOUD_SOURCE_ID, tvgId: it.tvgId, addedAt: nowIso,
      }));
    }
    for (let i = 0; i < fresh.length; i += 4000) Array.prototype.push.apply(db.channels, fresh.slice(i, i + 4000));
    A1.recalcSourceCounts();
    A1.save();
    setAppliedKey(`${meta.updatedAt}|${meta.parts}|${meta.totalChannels}`);
    return { added: fresh.length, total: data.items.length };
  }

  async function pull(opts = {}) {
    let waited = 0;
    while (state.busy && waited < 15000) { await new Promise((r) => setTimeout(r, 150)); waited += 150; }
    if (state.busy) { if (opts.manual) A().toast('Já existe uma operação na nuvem em andamento.', 'info'); return null; }
    state.busy = true;
    state.error = '';
    try {
      const res = await fetchShared({ onProgress: opts.onProgress });
      state.lastCheck = new Date().toISOString();
      if (!res) { state.meta = null; if (opts.manual) A().toast('Nenhum dado compartilhado publicado ainda.', 'info'); return null; }
      state.meta = res.meta;
      try {
        const liteC = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
        if (liteC && !opts.force && !opts.manual && (Number(res.meta.totalChannels) || 0) > 15000) {
          showDeferredBanner(res.meta);
          return res.meta;
        }
      } catch (_) {}
      const key = `${res.meta.updatedAt}|${res.meta.parts}|${res.meta.totalChannels}`;
      const already = appliedKey() === key;
      if (already && !opts.force) {
        showBanner(res.meta, 0, true);
        return res.meta;
      }
      const r = applyShared(res.meta, res.data, { keepExistingCloud: opts.keepExistingCloud });
      showBanner(res.meta, r.added, false);
      A().refreshBadges();
      if (A().state.route === 'canais') A().navigate('canais');
      if (A().state.route === 'player' && window.IPTVPlayer) { /* player recarrega sob demanda */ }
      if (opts.manual) A().toast(`Dados compartilhados carregados: ${fmtNum(r.total)} canais (${fmtNum(r.added)} novos).`, 'ok', 4500);
      return res.meta;
    } catch (e) {
      state.error = e.message || String(e);
      if (opts.manual) A().toast('Não foi possível baixar os dados compartilhados: ' + state.error, 'err', 6000);
      return null;
    } finally {
      state.busy = false;
      refreshCloudUI();
    }
  }

  // ---------- Faixa (banner) ----------
  function showBanner(meta, added, already) {
    const el = $('#cloudBanner');
    if (!el) return;
    if (already && bannerDismissed()) { el.classList.add('hidden'); return; }
    const when = meta.updatedAt ? new Date(meta.updatedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
    el.innerHTML = `<div class="cloud-banner-inner">
      <span class="cloud-ico">☁️</span>
      <div class="cloud-txt"><strong>Catálogo compartilhado carregado — ${fmtNum(meta.totalChannels)} canais</strong>
      <span class="small muted">Publicado por ${esc(meta.author || 'Administrador')} em ${esc(when)} · ${fmtNum(meta.groups || 0)} grupos${added ? ` · ${fmtNum(added)} novos adicionados` : ' · já disponíveis localmente'}</span></div>
      <span style="flex:1"></span>
      <button class="btn btn-sm" id="cloudBannerView">Ver canais</button>
      <button class="btn btn-sm btn-ghost" id="cloudBannerHide" title="Ocultar aviso">Ocultar</button>
    </div>`;
    el.classList.remove('hidden');
    const vb = $('#cloudBannerView'); if (vb) vb.onclick = () => { A().navigate('canais'); };
    const hb = $('#cloudBannerHide'); if (hb) hb.onclick = () => { hideBanner(); try { localStorage.setItem(BANNER_DISMISSED_KEY, '1'); } catch (_) {} };
  }
  function showDeferredBanner(meta) {
    const el = $('#cloudBanner'); if (!el) return;
    const when = meta.updatedAt ? new Date(meta.updatedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
    el.innerHTML = `<div class="cloud-banner-inner"><span class="cloud-ico">☁️</span><div class="cloud-txt"><strong>Catálogo compartilhado disponível — ${fmtNum(meta.totalChannels)} canais</strong><span class="small muted">Modo leve: carregamento automático adiado para não travar o celular · publicado em ${esc(when)}</span></div><span style="flex:1"></span><button class="btn btn-sm btn-primary" id="cloudBannerLoad">Carregar agora</button><button class="btn btn-sm btn-ghost" id="cloudBannerHide" title="Ocultar aviso">Ocultar</button></div>`;
    el.classList.remove('hidden');
    const lb = $('#cloudBannerLoad'); if (lb) lb.onclick = () => { if (lb) { lb.disabled = true; lb.textContent = 'Carregando...'; } pull({ force: true, manual: true }); };
    const hb = $('#cloudBannerHide'); if (hb) hb.onclick = () => { hideBanner(); try { localStorage.setItem(BANNER_DISMISSED_KEY, '1'); } catch (_) {} };
  }
  function bannerDismissed() { try { return localStorage.getItem(BANNER_DISMISSED_KEY) === '1'; } catch (_) { return false; } }
  function hideBanner() { const el = $('#cloudBanner'); if (el) el.classList.add('hidden'); }

  // ---------- UI Configurações ----------
  function cloudCardHtml() {
    const code = adminCode();
    const meta = state.meta;
    const when = meta && meta.updatedAt ? new Date(meta.updatedAt).toLocaleString('pt-BR') : null;
    const applied = appliedKey();
    return `<div class="card" id="cloudCard">
      <h3 class="card-title">☁️ Nuvem / Compartilhar</h3>
      <div class="small muted mb-12">Publique seu catálogo no Firestore do projeto <strong>iptv-cdc32</strong> para que qualquer visitante veja e use os dados. A leitura é pública; a publicação exige o <strong>código de administrador</strong> (não fica embutido neste arquivo).</div>
      <div class="field"><label>Código de administrador</label>
        <input class="input" type="password" id="cloudCode" placeholder="Digite o código de administrador" value="${esc(code)}" autocomplete="off">
        <span class="hint">Fica salvo apenas neste navegador (localStorage). Sem o código é possível ler os dados compartilhados, mas não publicar.</span>
      </div>
      <div class="row mt-12">
        <button class="btn btn-primary" id="cloudPublishBtn">${A().ICON.upload} Publicar meus dados na nuvem</button>
        <button class="btn" id="cloudPullBtn">${A().ICON.download} Baixar dados compartilhados</button>
        <button class="btn btn-ghost" id="cloudDisconnectBtn" title="Remover o código salvo e parar de aplicar dados da nuvem">Desconectar</button>
        <button class="btn btn-danger" id="cloudWipeAllBtn" title="Apaga todas as listas/canais do app e dos servidores">🗑 Apagar tudo (app e servidor)</button>
      </div>
      <div class="hr"></div>
      <div id="cloudStatus" class="cloud-status small">
        ${meta ? `<div class="row" style="gap:8px"><span class="badge badge-green">Publicado</span><span>${fmtNum(meta.totalChannels)} canais · ${fmtNum(meta.parts || 1)} parte(s) · autor: ${esc(meta.author || 'Administrador')}</span></div>
          <div class="muted mt-8">Última publicação: ${esc(when || '—')} · ${meta.payloadBytes ? fmtNum(Math.round(meta.payloadBytes / 1024)) + ' KB' : ''}</div>
          <div class="muted mt-8">${applied ? 'Este navegador já aplicou esta versão.' : 'Versão ainda não aplicada neste navegador.'}</div>`
        : `<div class="row" style="gap:8px"><span class="badge badge-gray">${state.error ? 'Indisponível' : 'Sem dados'}</span><span>${state.error ? esc(state.error) : 'Nenhum catálogo compartilhado carregado ainda.'}</span></div>`}
      </div>
      <div class="notice blue small mt-12">Listas com milhares de canais são divididas em várias partes de ~650 KB (limite de 1 MiB por documento no Firestore). Publicar 70 mil canais pode levar dezenas de segundos e gerar ~30 documentos — use com moderação. O código de administrador pode ser trocado nas regras do Firestore (veja o README).</div>
    </div>`;
  }
  function bindCloudUI(root) {
    const pub = $('#cloudPublishBtn', root);
    if (!pub) return;
    const codeInput = $('#cloudCode', root);
    if (codeInput) codeInput.onchange = () => setAdminCode(codeInput.value.trim());
    pub.onclick = async () => {
      const code = (codeInput ? codeInput.value.trim() : adminCode());
      if (!code) { A().toast('Digite o código de administrador para publicar.', 'err'); return; }
      setAdminCode(code);
      pub.disabled = true;
      const label = pub.innerHTML;
      try {
        await publish(code, { onProgress: (msg) => { pub.textContent = msg; } });
        A().navigate('config');
      } catch (_) {
        pub.disabled = false; pub.innerHTML = label;
      }
    };
    const pullBtn = $('#cloudPullBtn', root);
    if (pullBtn) pullBtn.onclick = async () => {
      pullBtn.disabled = true;
      await pull({ force: true, manual: true });
      pullBtn.disabled = false;
      refreshCloudUI();
    };
    const wb = $('#cloudWipeAllBtn', root); if (wb) wb.onclick = () => { if (window.IPTVServer && window.IPTVServer.wipeAllUI) window.IPTVServer.wipeAllUI(); };
    const disc = $('#cloudDisconnectBtn', root);
    if (disc) disc.onclick = async () => {
      if (!await A().confirmDialog('Desconectar da nuvem? O código salvo será removido e os dados compartilhados deixarão de ser aplicados automaticamente (os canais já importados permanecem).', { confirmText: 'Desconectar', danger: false })) return;
      setAdminCode('');
      try { localStorage.removeItem(APPLIED_KEY); localStorage.removeItem(BANNER_DISMISSED_KEY); } catch (_) {}
      hideBanner();
      A().toast('Desconectado da nuvem', 'ok');
      A().navigate('config');
    };
  }
  function refreshCloudUI() {
    const card = $('#cloudCard');
    if (!card) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = cloudCardHtml();
    card.replaceWith(tmp.firstElementChild);
    bindCloudUI(document);
  }

  // Chamado pelo renderConfig do app (hook) para inserir o card da nuvem
  function appendToConfig(view) {
    const stack = view.querySelector('.stack');
    if (!stack || $('#cloudCard', view)) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = cloudCardHtml();
    const card = tmp.firstElementChild;
    const legal = Array.from(stack.children).find((el) => /Aviso legal/.test(el.textContent || ''));
    if (legal) stack.insertBefore(card, legal); else stack.appendChild(card);
    bindCloudUI(view);
  }

  async function boot() {
    try { await window.__IPTV_READY__; } catch (_) {}
    // busca inicial sem bloquear a UI
    setTimeout(() => { pull({}).catch(() => {}); }, (window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite()) ? 2500 : 300);
  }
  window.IPTVCloud = { publish, pull, fetchShared, state, adminCode, setAdminCode, cloudCardHtml, bindCloudUI, refreshCloudUI, appendToConfig, CFG, _applyShared: applyShared, _packData: packData, _unpackPayload: unpackPayload, _decodeDoc: decodeDoc, _encodeDoc: encodeDoc, _fsWrite: fsWrite, _fsPatch: fsPatch, _fsGet: fsGet, _deleteDoc: deleteDoc, _encodePayload: encodePayload, _decodePayload: decodePayload, _chunkBytes: chunkStringBytes, _mapLimit: mapLimit, _hasCompression: () => hasCompression, _fsBlocked: fsBlocked, _rtdbGet: rtdbGet, _rtdbGetStr: rtdbGetStr, _rtdbWrite: rtdbWrite, _rtdbPut: rtdbPut, _rtdbDelete: rtdbDelete, CHUNK_BYTES, MAX_PARTS };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
