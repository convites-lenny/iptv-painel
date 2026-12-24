/* Biblioteca de listas no servidor (Firestore, banco 'iptv'):
 * coleção 'lists' (metadados por lista) + 'list_parts' (conteúdo em partes de ~650 KB).
 * Leitura pública; criar/renomear/apagar exigem código de administrador.
 */
(function () {
  'use strict';
  const A = () => window.IPTVApp;
  const C = () => window.IPTVCloud;
  const esc = (s) => A().esc(s);
  const fmtNum = (n) => A().fmtNum(n);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const CHUNK = 700000; // bytes UTF-8 por documento (limite Firestore: 1 MiB)
  const LISTS = 'lists';
  const PARTS = 'list_parts';
  const MAX_PARTS = 300;
  const SRV_APPLIED_KEY = 'iptv-panel-srv-applied-v1';
  const DELETE_PASS_DEFAULT = '1234';
  function deletePassword() { try { const v = A().db.settings.deletePassword; return (v === undefined || v === null || v === '') ? DELETE_PASS_DEFAULT : String(v); } catch (_) { return DELETE_PASS_DEFAULT; } }
  function setDeletePassword(v) { try { A().db.settings.deletePassword = String(v || '').trim() || DELETE_PASS_DEFAULT; if (A().saveSettingsOnly) A().saveSettingsOnly(); else A().save(); } catch (_) {} }
  function askDeletePassword(title) {
    return new Promise((resolve) => {
      let done = false;
      const fin = (v) => { if (!done) { done = true; resolve(v); } };
      A().openModal({
        title: title || 'Senha para apagar',
        body: `<div class="small muted mb-12">Digite a senha de exclusão para apagar (padrão <strong>1234</strong>). A senha errada não apaga nada.</div><input class="input" type="password" inputmode="numeric" id="delPassInput" placeholder="Senha para apagar" autocomplete="off">`,
        footer: `<button class="btn" data-cancel>Cancelar</button><button class="btn btn-danger" data-ok>Apagar</button>`,
        onMount(root, close) {
          const inp = root.querySelector('#delPassInput'); setTimeout(() => inp.focus(), 40);
          const ok = () => { const v = inp.value.trim(); fin(v); close(); };
          root.querySelector('[data-cancel]').onclick = () => { fin(null); close(); };
          root.querySelector('[data-ok]').onclick = ok;
          inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
        },
        onClose() { fin(null); },
      });
    });
  }
  function appliedMap() { try { return JSON.parse(localStorage.getItem(SRV_APPLIED_KEY) || '{}') || {}; } catch (_) { return {}; } }
  function setApplied(id, sig) { try { const m = appliedMap(); if (sig) m[id] = sig; else delete m[id]; localStorage.setItem(SRV_APPLIED_KEY, JSON.stringify(m)); } catch (_) {} }
  function listSig(meta) { return `${meta.updatedAt || ''}|${meta.parts || 1}|${meta.channelCount || 0}`; }

  const S = { lists: [], busy: false, loaded: false, error: '', status: {} };

  function baseUrl() { return `https://firestore.googleapis.com/v1/projects/${C().CFG.projectId}/databases/${C().CFG.databaseId}/documents`; }
  function keyQ() { return `?key=${encodeURIComponent(C().CFG.apiKey)}`; }
  function docUrl(coll, id) { return `${baseUrl()}/${coll}/${encodeURIComponent(id)}${keyQ()}`; }

  async function req(method, url, body, timeoutMs = 15000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', signal: ctrl.signal });
      return res;
    } finally { clearTimeout(timer); }
  }
  function dec(j) { return C()._decodeDoc(j); }
  function enc(obj) { return C()._encodeDoc(obj); }
  function writeDoc(coll, id, data, code) { return C()._fsWrite(id, data, code, coll); }

  async function getDoc(coll, id, timeoutMs = 8000) {
    return C()._fsGet(id, Math.max(timeoutMs, 8000), coll);
  }
  async function deleteDoc(coll, id, code) {
    // 1) marca com adminCode (update permitido pela regra)
    let r = await req('PATCH', docUrl(coll, id), enc({ adminCode: code }));
    if (r.status === 403) { const e = new Error('Código de administrador inválido.'); e.code = 'DENIED'; throw e; }
    if (r.status === 404) return false;
    if (!r.ok) throw new Error('Falha ao preparar exclusão (HTTP ' + r.status + ')');
    // 2) delete permitido porque resource.data.adminCode == code
    r = await req('DELETE', docUrl(coll, id));
    if (r.status === 403) { const e = new Error('Sem permissão para apagar (código inválido).'); e.code = 'DENIED'; throw e; }
    if (!r.ok && r.status !== 404) throw new Error('Falha ao apagar (HTTP ' + r.status + ')');
    return true;
  }

  // Índice das listas no doc shared/library (leitura por documento, sem consulta de coleção).
  async function readIndex() {
    const d = await getDoc('shared', 'library').catch(() => null);
    if (!d || typeof d.lists !== 'string') return [];
    try { const a = JSON.parse(d.lists); return Array.isArray(a) ? a : []; } catch (_) { return []; }
  }
  async function writeIndex(lists, code) {
    await C()._fsWrite('library', { lists: JSON.stringify(lists), updatedAt: new Date().toISOString() }, code, 'shared');
  }
  async function readIndexRtdb() {
    try {
      const raw = await C()._rtdbGetStr('library');
      if (!raw) return [];
      const a = JSON.parse(raw);
      return Array.isArray(a) ? a : [];
    } catch (_) { return []; }
  }
  async function writeIndexRtdb(lists, code) {
    await C()._rtdbWrite('library', JSON.stringify(lists), code);
  }
  async function listServerLists() {
    let fsIdx = [], rtdbIdx = [];
    if (!C()._fsBlocked()) { try { fsIdx = await readIndex(); } catch (e) { fsIdx = []; } }
    try { rtdbIdx = await readIndexRtdb(); } catch (e) { rtdbIdx = []; }
    // mescla os dois índices, mantendo a versão mais recente de cada lista
    const map = new Map();
    for (const l of fsIdx.concat(rtdbIdx)) {
      if (!l || !l.id || l.adminCode) continue;
      const cur = map.get(l.id);
      if (!cur || String(l.updatedAt || '') >= String(cur.updatedAt || '')) map.set(l.id, l);
    }
    S.error = '';
    return Array.from(map.values()).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  }

  async function fetchListData(id, opts = {}) {
    const decode = async (meta, chunks) => {
      const joined = chunks.join('');
      let obj;
      try { obj = await C()._decodePayload(meta.enc || 'raw', joined); } catch (_) {
        try { obj = JSON.parse(joined); } catch (e2) { throw new Error('Conteúdo da lista corrompido'); }
      }
      return { meta, data: C()._unpackPayload(obj) };
    };
    // 1) Firestore
    let fsErr = null;
    try {
      const meta = await getDoc(LISTS, id);
      if (meta) {
        const parts = Math.max(1, Number(meta.parts) || 1);
        if (parts > MAX_PARTS) throw new Error('Lista inválida (partes demais)');
        const chunks = await C()._mapLimit(Array.from({ length: parts }, (_, i) => i), 4, async (i) => {
          const p = await getDoc(PARTS, `${id}_part_${i}`, 15000);
          if (!p || typeof p.payload !== 'string') throw new Error(`Parte ${i + 1} de ${parts} da lista não encontrada.`);
          if (opts.onProgress) { try { opts.onProgress({ done: i + 1, total: parts }); } catch (_) {} }
          return p.payload;
        });
        return await decode(meta, chunks);
      }
    } catch (e) { fsErr = e; }
    // 2) RTDB (fallback / espelho)
    const metaR = await C()._rtdbGet(`listmeta_${id}`);
    if (metaR) {
      const parts = Math.max(1, Number(metaR.parts) || 1);
      if (parts > MAX_PARTS) throw new Error('Lista inválida (partes demais)');
      const chunks = await C()._mapLimit(Array.from({ length: parts }, (_, i) => i), 4, async (i) => {
        const p = await C()._rtdbGetStr(`listpart_${id}_${i}`);
        if (typeof p !== 'string') throw new Error(`Parte ${i + 1} de ${parts} da lista (RTDB) não encontrada.`);
        if (opts.onProgress) { try { opts.onProgress({ done: i + 1, total: parts }); } catch (_) {} }
        return p;
      });
      return await decode(Object.assign({}, metaR, { storage: 'rtdb' }), chunks);
    }
    if (fsErr) throw fsErr;
    throw new Error('Lista não encontrada no servidor');
  }

  function statusFromChannels(channels) {
    let on = 0, off = 0, unk = 0;
    for (const c of channels) { if (c.status === 'online') on++; else if (c.status === 'offline') off++; else unk++; }
    if (on > 0 && off === 0) return 'ok';
    if (on > 0 && off > 0) return 'parcial';
    if (on === 0 && off > 0) return 'offline';
    return 'unknown';
  }

  async function saveListToServer(opts) {
    const { id, name, origin, channels, sourceType, author, localSourceId } = opts;
    const code = opts.code || C().adminCode();
    if (!code) { const e = new Error('Informe o código de administrador para salvar no servidor.'); e.code = 'NOCODE'; throw e; }
    const listId = id || ('list_' + Math.random().toString(36).slice(2, 10));
    const payload = {
      v: 1, id: listId, name: name || 'Lista', origin: origin || 'upload', updatedAt: new Date().toISOString(),
      channels: channels.filter((c) => !(A().isAdultChannel && A().isAdultChannel(c)) && c.type !== 'adult').map((c) => [c.name || '', c.url || '', c.logo || '', c.group || 'Sem grupo', c.type || 'live', c.source || '', c.tvgId || '']),
    };
    const updatedAt = payload.updatedAt;
    const encoded = await C()._encodePayload(payload);
    const parts = C()._chunkBytes(encoded.data, CHUNK);
    if (parts.length > MAX_PARTS) throw new Error(`Lista muito grande para o servidor (${parts.length} partes; máximo ${MAX_PARTS}).`);
    const meta = {
      id: listId, name: name || 'Lista', origin: origin || 'upload', sourceType: sourceType || 'upload',
      author: author || 'Administrador', createdAt: updatedAt, updatedAt,
      channelCount: payload.channels.length, groups: new Set(payload.channels.map((c) => c[3] || 'Sem grupo')).size,
      parts: parts.length, enc: encoded.enc, payloadBytes: encoded.data.length, status: statusFromChannels(channels),
      isPublic: true, localSourceId: localSourceId || '',
    };
    let fsOk = false, fsErr = null;
    if (!C()._fsBlocked()) try {
      const old = await getDoc(LISTS, listId).catch(() => null);
      const oldParts = old ? (Number(old.parts) || 0) : 0;
      if (old && old.createdAt) meta.createdAt = old.createdAt;
      let done = 0;
      await C()._mapLimit(parts.map((_, i) => i), 4, async (i) => {
        await writeDoc(PARTS, `${listId}_part_${i}`, { listId, idx: i, total: parts.length, enc: encoded.enc, payload: parts[i], updatedAt }, code);
        done++;
        if (opts.onProgress) { try { opts.onProgress({ done, total: parts.length }); } catch (_) {} }
      });
      for (let i = parts.length; i < oldParts; i++) { try { await deleteDoc(PARTS, `${listId}_part_${i}`, code); } catch (_) {} }
      await writeDoc(LISTS, listId, meta, code);
      const idx = await listServerLists();
      const next = idx.filter((l) => l && l.id !== listId && !l.adminCode); next.push(meta);
      await writeIndex(next, code);
      fsOk = true;
    } catch (e) { fsErr = e; }
    let rtdbOk = false, rtdbErr = null;
    try {
      const oldR = await C()._rtdbGet(`listmeta_${listId}`).catch(() => null);
      const oldParts = oldR ? (Number(oldR.parts) || 0) : 0;
      if (oldR && oldR.createdAt) meta.createdAt = oldR.createdAt;
      for (let i = 0; i < parts.length; i++) {
        await C()._rtdbWrite(`listpart_${listId}_${i}`, parts[i], code);
        if (opts.onProgress) { try { opts.onProgress({ done: i + 1, total: parts.length }); } catch (_) {} }
      }
      for (let i = parts.length; i < oldParts; i++) { try { await C()._rtdbDelete(`listpart_${listId}_${i}`); } catch (_) {} }
      await C()._rtdbWrite(`listmeta_${listId}`, meta, code);
      const idx = await listServerLists();
      const next = idx.filter((l) => l && l.id !== listId && !l.adminCode); next.push(meta);
      await writeIndexRtdb(next, code);
      rtdbOk = true;
    } catch (e) { rtdbErr = e; }
    if (!fsOk && !rtdbOk) throw new Error((fsErr && fsErr.message) || (rtdbErr && rtdbErr.message) || 'Falha ao salvar lista no servidor');
    meta.storage = fsOk && rtdbOk ? 'firestore+rtdb' : (rtdbOk ? 'rtdb' : 'firestore');
    S.loaded = false;
    return meta;
  }

  async function deleteListFromServer(id, deletePass) {
    const pass = String(deletePass === undefined ? '' : deletePass).trim();
    if (pass !== deletePassword()) { const e = new Error('Senha de exclusão incorreta. Nada foi apagado.'); e.code = 'BADPASS'; throw e; }
    const code = pass; // regras aceitam 1234 (ou o código admin) como adminCode
    const errors = [];
    // --- Firestore ---
    try {
      const meta = await getDoc(LISTS, id).catch(() => null);
      const parts = meta ? Math.max(0, Number(meta.parts) || 0) : 0;
      for (let i = 0; i < parts; i++) {
        try { await C()._deleteDoc(`${id}_part_${i}`, code, PARTS); } catch (e) { if (e.code === 'DENIED') errors.push('Firestore parte ' + i + ': ' + e.message); }
      }
      try { await C()._deleteDoc(id, code, LISTS); } catch (e) { if (e.code === 'DENIED') errors.push('Firestore lista: ' + e.message); }
      const idx = await listServerLists();
      if (idx.some((l) => l && l.id === id)) {
        try { await writeIndex(idx.filter((l) => l && l.id !== id && !l.adminCode), code); } catch (e) { errors.push('Firestore índice: ' + (e.message || e)); }
      }
    } catch (e) { errors.push('Firestore: ' + (e.message || e)); }
    // --- RTDB ---
    try {
      const metaR = await C()._rtdbGet(`listmeta_${id}`).catch(() => null);
      const partsR = metaR ? Math.max(0, Number(metaR.parts) || 0) : 0;
      for (let i = 0; i < partsR; i++) { try { await C()._rtdbDelete(`listpart_${id}_${i}`); } catch (_) {} }
      if (metaR) { try { await C()._rtdbDelete(`listmeta_${id}`); } catch (_) {} }
      const idxR = await listServerLists();
      if (idxR.some((l) => l && l.id === id)) { try { await writeIndexRtdb(idxR.filter((l) => l && l.id !== id && !l.adminCode), code); } catch (_) {} }
    } catch (e) { errors.push('RTDB: ' + (e.message || e)); }
    // --- catálogo compartilhado: remove shared/meta, shared/library e partes ---
    if (id === 'shared-catalog') {
      try {
        const sm = await getDoc('shared', 'meta').catch(() => null);
        const sp = sm ? (Number(sm.parts) || 0) : 0;
        for (let i = 0; i < sp; i++) { try { await C()._deleteDoc(`catalog_part_${i}`, code, 'shared'); } catch (_) {} }
        try { await C()._deleteDoc('meta', code, 'shared'); } catch (_) {}
        try { await C()._deleteDoc('library', code, 'shared'); } catch (_) {}
      } catch (_) {}
      try {
        const rm = await C()._rtdbGet('catalog_meta').catch(() => null);
        const rp = rm ? (Number(rm.parts) || 0) : 0;
        for (let i = 0; i < rp; i++) { try { await C()._rtdbDelete(`catalog_part_${i}`); } catch (_) {} }
        if (rm) { try { await C()._rtdbDelete('catalog_meta'); } catch (_) {} }
      } catch (_) {}
    }
    // --- VERIFICAÇÃO REAL (leitura após apagar) ---
    const stillLists = await listServerLists();
    if (stillLists.some((l) => l && l.id === id)) {
      // segunda tentativa: reescreve os índices sem a lista e verifica de novo
      try { const cur = await listServerLists(); await writeIndex(cur.filter((l) => l && l.id !== id && !l.adminCode), code); } catch (e) { errors.push('retry fs: ' + (e.message || e)); }
      try { const cur = await listServerLists(); await writeIndexRtdb(cur.filter((l) => l && l.id !== id && !l.adminCode), code); } catch (e) { errors.push('retry rtdb: ' + (e.message || e)); }
      const again = await listServerLists();
      if (again.some((l) => l && l.id === id)) throw new Error('A lista ainda aparece no índice do servidor após a exclusão. ' + (errors[0] || ''));
    }
    let stillDoc = null;
    try { stillDoc = await getDoc(LISTS, id); } catch (_) { stillDoc = null; }
    if (stillDoc) throw new Error('O documento da lista ainda existe no Firestore após a exclusão. ' + (errors[0] || ''));
    const stillR = await C()._rtdbGet(`listmeta_${id}`).catch(() => null);
    if (stillR) throw new Error('A lista ainda existe no Realtime Database após a exclusão. ' + (errors[0] || ''));
    setApplied(id, '');
    S.loaded = false;
    return true;
  }

  // Apaga TUDO: listas/catálogo no Firestore e no RTDB + estado local, e marca o servidor como vazio
  async function deleteAllData(deletePass) {
    const pass = String(deletePass === undefined ? '' : deletePass).trim();
    if (pass !== deletePassword()) { const e = new Error('Senha de exclusão incorreta. Nada foi apagado.'); e.code = 'BADPASS'; throw e; }
    const code = pass;
    const errors = [];
    const lists = await listServerLists().catch(() => []);
    for (const l of lists) { try { await deleteListFromServer(l.id, pass); } catch (e) { errors.push((l.name || l.id) + ': ' + (e.message || e)); } }
    // Firestore shared/*
    try {
      const sm = await getDoc('shared', 'meta').catch(() => null);
      const sp = sm ? (Number(sm.parts) || 0) : 0;
      for (let i = 0; i < sp; i++) { try { await C()._deleteDoc(`catalog_part_${i}`, code, 'shared'); } catch (_) {} }
      try { await C()._deleteDoc('meta', code, 'shared'); } catch (_) {}
      try { await C()._deleteDoc('library', code, 'shared'); } catch (_) {}
    } catch (e) { errors.push('Firestore shared: ' + (e.message || e)); }
    // RTDB shared/*
    try {
      const rm = await C()._rtdbGet('catalog_meta').catch(() => null);
      const rp = rm ? (Number(rm.parts) || 0) : 0;
      for (let i = 0; i < rp; i++) { try { await C()._rtdbDelete(`catalog_part_${i}`); } catch (_) {} }
      if (rm) { try { await C()._rtdbDelete('catalog_meta'); } catch (_) {} }
      for (const key of ['library', 'listmeta_shared-catalog']) { try { await C()._rtdbGet(key).then((v) => { if (v) return C()._rtdbDelete(key); }); } catch (_) {} }
      const meta = await C()._rtdbGet('listmeta_shared-catalog').catch(() => null);
      const np = meta ? Math.max(0, Number(meta.parts) || 0) : 0;
      for (let i = 0; i < np; i++) { try { await C()._rtdbDelete(`listpart_shared-catalog_${i}`); } catch (_) {} }
      try { await C()._rtdbWrite('state', { empty: true, updatedAt: new Date().toISOString() }, code); } catch (e) { errors.push('RTDB state: ' + (e.message || e)); }
    } catch (e) { errors.push('RTDB shared: ' + (e.message || e)); }
    // Estado local: remove canais, fontes e playlists
    try {
      const A1 = A();
      A1.db.channels = [];
      A1.db.sources = [];
      A1.db.playlists = [];
      A1.db.settings.catalogCleared = true;
      A1.db.settings.keepLocalCatalog = false;
      A1.db.settings.lastHealthCheck = null;
      A1.saveNow();
      A1.refreshBadges();
    } catch (e) { errors.push('local: ' + (e.message || e)); }
    // Verificação final
    const remaining = await listServerLists().catch(() => []);
    let metaLeft = null;
    try { metaLeft = await getDoc('shared', 'meta'); } catch (_) {}
    const rtdbMeta = await C()._rtdbGet('catalog_meta').catch(() => null);
    if (remaining.length || metaLeft || rtdbMeta) {
      throw new Error('Ainda restam dados no servidor após apagar: ' + (remaining.map((l) => l.name || l.id).join(', ') || (metaLeft ? 'shared/meta ' : '') + (rtdbMeta ? 'catalog_meta' : '')).trim() + (errors.length ? ' · ' + errors[0] : ''));
    }
    S.loaded = true; S.lists = [];
    return { ok: true, deleted: lists.length, errors };
  }

  async function renameListOnServer(id, newName, codeArg) {
    const code = codeArg || C().adminCode();
    if (!code) { const e = new Error('Informe o código de administrador para renomear.'); e.code = 'NOCODE'; throw e; }
    const meta = await getDoc(LISTS, id);
    if (!meta) throw new Error('Lista não encontrada');
    const clean = Object.assign({}, meta); delete clean.adminCode;
    clean.name = newName; clean.updatedAt = new Date().toISOString();
    let ok = false;
    if (!C()._fsBlocked()) try {
      await writeDoc(LISTS, id, clean, code);
      const idx = await readIndex();
      const next = idx.filter((l) => l && l.id !== id && !l.adminCode);
      next.push(clean);
      await writeIndex(next, code);
      ok = true;
    } catch (e) {
      const rm = await C()._rtdbGet(`listmeta_${id}`).catch(() => null);
      if (!rm) throw e;
      await C()._rtdbWrite(`listmeta_${id}`, clean, code);
      const idxR = await readIndexRtdb();
      await writeIndexRtdb(idxR.filter((l) => l && l.id !== id && !l.adminCode).concat([clean]), code);
      ok = true;
    }
    if (ok) {
      try {
        const rm = await C()._rtdbGet(`listmeta_${id}`).catch(() => null);
        if (rm) { await C()._rtdbWrite(`listmeta_${id}`, clean, code); const idxR = await readIndexRtdb(); await writeIndexRtdb(idxR.filter((l) => l && l.id !== id && !l.adminCode).concat([clean]), code); }
      } catch (_) {}
    }
    S.loaded = false;
    return clean;
  }

  // ---------- Aplicar no painel ----------
  function applyServerList(meta, data) {
    const A1 = A();
    const db = A1.db;
    const sourceId = meta.id === 'shared-catalog' ? 'cloud-shared' : ('srv_' + meta.id);
    const sourceName = meta.id === 'shared-catalog' ? 'Catálogo compartilhado (nuvem)' : ('Servidor: ' + meta.name);
    if (meta.id === 'shared-catalog' && A1.db.sources.some((s) => s.id === 'cloud-shared')) {
      // já aplicado pelo fluxo antigo do catálogo compartilhado
      return { added: 0, total: data.items.length, skipped: true };
    }
    db.channels = db.channels.filter((c) => c.sourceId !== sourceId);
    const existing = new Set();
    for (const c of db.channels) existing.add(String(c.url || '').trim().toLowerCase().replace(/\/+$/, ''));
    let source = db.sources.find((s) => s.id === sourceId);
    if (!source) {
      source = { id: sourceId, name: sourceName, type: 'server', url: '', enabled: true, note: 'Lista no servidor', count: 0, status: 'ok', lastRefreshAt: meta.updatedAt || new Date().toISOString(), addedAt: new Date().toISOString() };
      db.sources.push(source);
    }
    source.name = sourceName;
    source.lastRefreshAt = meta.updatedAt || new Date().toISOString();
    source.note = `Lista do servidor · ${fmtNum(data.items.length)} canais · ${meta.origin || 'upload'}`;
    const fresh = [];
    const seen = new Set();
    const nowIso = new Date().toISOString();
    for (const it of data.items) {
      const k = it.url.trim().toLowerCase().replace(/\/+$/, '');
      if (!k || existing.has(k) || seen.has(k)) continue;
      seen.add(k);
      fresh.push(A1.fromSeedChannel({ id: 'sv_' + fresh.length.toString(36) + '_' + Math.random().toString(36).slice(2, 7), name: it.name, url: it.url, logo: it.logo, group: it.group, type: it.kind, source: sourceName, sourceId, tvgId: it.tvgId, addedAt: nowIso }));
    }
    for (let i = 0; i < fresh.length; i += 4000) Array.prototype.push.apply(db.channels, fresh.slice(i, i + 4000));
    A1.recalcSourceCounts(); A1.save();
    setApplied(meta.id, listSig(meta));
    return { added: fresh.length, total: data.items.length };
  }

  async function loadPublicLists(opts = {}) {
    try {
      const lists = await listServerLists();
      S.lists = lists; S.loaded = true;
      const pub = lists.filter((l) => l.isPublic !== false);
      const appliedMapNow = appliedMap();
      let applied = 0, skipped = 0, failed = 0;
      for (const meta of pub) {
        const sourceId = meta.id === 'shared-catalog' ? 'cloud-shared' : ('srv_' + meta.id);
        const sig = listSig(meta);
        const existingSrc = A().db.sources.find((s) => s.id === sourceId);
        if (!opts.force && existingSrc && appliedMapNow[meta.id] === sig) { skipped++; continue; }
        const liteS = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
        if (liteS && !opts.force && Number(meta.channelCount || 0) > 15000) { skipped++; S.status[meta.id] = 'grande (adiada no modo leve)'; continue; }
        try {
          if (opts.onProgress) { try { opts.onProgress({ phase: `Baixando lista "${meta.name}" (${fmtNum(meta.channelCount || 0)} canais)...`, list: meta.name }); } catch (_) {} }
          const { data } = await fetchListData(meta.id);
          const r = applyServerList(meta, data);
          if (!r.skipped) applied++;
        } catch (e) { failed++; S.status[meta.id] = 'erro: ' + (e.message || e); }
      }
      if (applied) { A().refreshBadges(); if (A().state.route === 'servidor') renderServerView($('#view')); }
      if (opts.manual) A().toast(applied ? `${applied} lista(s) do servidor carregada(s) no painel.` : (failed ? 'Falha ao baixar listas do servidor.' : 'Listas do servidor já estão atualizadas.'), failed && !applied ? 'err' : 'ok', 4000);
      if (failed && opts.manual) A().toast('Algumas listas do servidor não puderam ser baixadas (veja a aba Servidor).', 'err', 5000);
      return lists;
    } catch (e) { S.error = e.message || String(e); if (opts.manual) A().toast('Não foi possível ler as listas do servidor: ' + S.error, 'err', 5000); return []; }
  }

  // ---------- UI: aba Servidor ----------
  function statusBadge(st) {
    const map = { ok: ['Funcionando', 'badge-green'], parcial: ['Com falhas', 'badge-amber'], offline: ['Offline', 'badge-red'], unknown: ['Não checada', 'badge-gray'] };
    const [label, cls] = map[st] || map.unknown;
    return `<span class="badge ${cls}">${label}</span>`;
  }
  function renderServerView(view) {
    const hasCode = !!C().adminCode();
    view.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="row-between">
            <div>
              <h3 class="card-title" style="margin-bottom:4px">🗄 Listas no servidor</h3>
              <div class="small muted">Todas as listas enviadas ficam salvas no Firestore (inclusive as que não funcionam) até que o administrador as apague. Apagar aqui remove a lista e todas as partes do servidor. Visitantes só leem e usam.</div>
            </div>
            <div class="row">
              <button class="btn btn-sm" id="srvRefreshBtn">↻ Atualizar lista</button>
              <button class="btn btn-sm" id="srvPassBtn" title="Senha usada para apagar listas (padrão 1234)">🔒 Senha p/ apagar: ${esc(deletePassword())}</button>
              <button class="btn btn-sm btn-danger" id="srvWipeAllBtn" title="Apaga todas as listas/canais do app e dos servidores">🗑 Apagar tudo (app e servidor)</button>
            </div>
          </div>
          <div class="row mt-12">
            <button class="btn btn-primary btn-sm" id="srvSaveCurrent">⬆ Salvar meus canais atuais no servidor</button>
            <button class="btn btn-sm" id="srvCheckAll">✓ Checar status das listas</button>
            <span class="small muted">Status: funcionando / com falhas / offline (baseado no checador ou nas últimas checagens).</span>
          </div>
          <div class="row mt-8">
            <label class="row small" style="gap:6px;cursor:pointer"><input type="checkbox" class="checkbox" id="srvAutoSave" checked> Salvar automaticamente no servidor ao importar listas (quando houver código admin salvo)</label>
          </div>
        </div>
        <div id="srvList" class="grid grid-2"><div class="card"><div class="skel" style="height:110px"></div></div><div class="card"><div class="skel" style="height:110px"></div></div></div>
      </div>`;
    $('#srvRefreshBtn').onclick = async () => { S.loaded = false; await refreshServerLists(); };
    { const pb = $('#srvPassBtn'); if (pb) pb.onclick = () => openDeletePassModal(); }
    { const wb = $('#srvWipeAllBtn'); if (wb) wb.onclick = () => wipeAllUI(); }
    $('#srvCheckAll').onclick = async () => {
      const lists = S.lists;
      if (!lists.length) return;
      A().toast('Baixando listas para checar status...', 'info', 1800);
      for (const meta of lists) {
        try {
          const { data } = await fetchListData(meta.id);
          let on = 0, off = 0;
          for (const it of data.items) {
            const st = await quickCheck(it.url);
            if (st === 'online') on++; else if (st === 'offline') off++;
          }
          let st = 'unknown';
          if (on > 0 && off === 0) st = 'ok'; else if (on > 0) st = 'parcial'; else if (off > 0) st = 'offline';
          if (st !== meta.status && C().adminCode()) { await writeDoc(LISTS, meta.id, Object.assign({}, meta, { status: st, updatedAt: meta.updatedAt }), C().adminCode()); }
          S.status[meta.id] = st;
        } catch (e) { S.status[meta.id] = 'erro'; }
      }
      await refreshServerLists();
    };
    $('#srvSaveCurrent').onclick = async () => {
      const code = C().adminCode() || await askCode();
      if (!code) return;
      try {
        const name = `Meus canais (${new Date().toLocaleString('pt-BR')})`;
        await saveListToServer({ id: 'list_' + Date.now().toString(36), name, origin: 'painel', channels: A().db.channels, sourceType: 'upload', code });
        A().toast('Canais salvos no servidor', 'ok');
        await refreshServerLists();
      } catch (e) { A().toast('Falha ao salvar: ' + (e.message || e), 'err', 5000); }
    };
    refreshServerLists();
  }

  async function quickCheck(url) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch(url, { method: 'GET', mode: 'no-cors', cache: 'no-store', signal: ctrl.signal });
      clearTimeout(t);
      return 'unknown';
    } catch (_) { return 'offline'; }
  }

  function openDeletePassModal() {
    A().openModal({
      title: 'Senha para apagar',
      body: `<div class="field"><label>Senha de exclusão (padrão 1234)</label><input class="input" type="text" inputmode="numeric" id="delPassSet" value="${esc(deletePassword())}" autocomplete="off"></div><div class="small muted mt-8">Usada para apagar listas e "Apagar tudo". É diferente do código de administrador de publicação.</div>`,
      footer: `<button class="btn" data-cancel>Cancelar</button><button class="btn btn-primary" data-ok>Salvar senha</button>`,
      onMount(root, close) {
        root.querySelector('[data-cancel]').onclick = close;
        root.querySelector('[data-ok]').onclick = () => { const v = root.querySelector('#delPassSet').value.trim(); if (!v) { A().toast('Informe uma senha', 'err'); return; } setDeletePassword(v); close(); A().toast('Senha para apagar atualizada', 'ok'); if (A().state.route === 'servidor') renderServerView($('#view')); };
      },
    });
  }
  async function wipeAllUI() {
    if (!await A().confirmDialog('Apagar TUDO: todas as listas e canais do app e dos servidores (Firestore + Realtime Database)? Não é possível desfazer.', { confirmText: 'Apagar tudo' })) return;
    const pw = await askDeletePassword('Apagar tudo (app e servidor)');
    if (pw === null) return;
    try {
      const r = await deleteAllData(pw);
      A().toast(`Tudo apagado: ${r.deleted} lista(s) removida(s) do app e dos servidores.`, 'ok', 6000);
      try { if (window.IPTVHome && window.IPTVHome.visibleChannels) window.IPTVHome.visibleChannels(); } catch (_) {}
      A().refreshBadges();
      if (A().state.route === 'servidor') renderServerView($('#view')); else if (A().state.route === 'canais') A().navigate('canais'); else if (A().state.route === 'home' && window.IPTVHome) window.IPTVHome.render($('#view'));
    } catch (e) { A().toast('Falha ao apagar: ' + (e.message || e), 'err', 9000); }
  }

  async function refreshServerLists() {
    const box = $('#srvList');
    if (!box) return;
    try {
      const lists = await listServerLists();
      S.lists = lists;
      if (!lists.length) {
        box.innerHTML = `<div class="card empty" style="grid-column:1/-1"><h4>Nenhuma lista no servidor</h4><div class="small">Importe uma lista em Fontes/Player e marque "Salvar no servidor", ou clique em "Salvar meus canais atuais no servidor".</div></div>`;
        return;
      }
      box.innerHTML = lists.map((l) => {
        const st = S.status[l.id] || l.status || 'unknown';
        const when = l.updatedAt ? new Date(l.updatedAt).toLocaleString('pt-BR') : '—';
        return `<div class="card source-card" data-srv="${esc(l.id)}">
          <div class="head"><div style="flex:1;min-width:0">
            <div class="row" style="gap:6px"><span class="name">${esc(l.name)}</span>${statusBadge(st)}${l.id === 'shared-catalog' ? '<span class="badge badge-blue">Catálogo compartilhado</span>' : ''}</div>
            <div class="meta">${fmtNum(l.channelCount || 0)} canais · ${fmtNum(l.groups || 0)} grupos · ${fmtNum(l.parts || 1)} parte(s) · ${esc(l.origin || 'upload')}</div>
            <div class="meta">Atualizada: ${esc(when)} · autor: ${esc(l.author || 'Administrador')}</div>
          </div></div>
          <div class="foot">
            <button class="btn btn-sm btn-primary" data-srv-use="${esc(l.id)}">▶ Usar no painel/Player</button>
            <button class="btn btn-sm" data-srv-dl="${esc(l.id)}">⬇ Baixar .m3u</button>
            <button class="btn btn-sm" data-srv-rename="${esc(l.id)}">Renomear</button>
            <button class="btn btn-sm" data-srv-refresh="${esc(l.id)}">Atualizar</button>
            <button class="btn btn-sm btn-danger" data-srv-del="${esc(l.id)}">Apagar do servidor</button>
          </div>
        </div>`;
      }).join('');
      box.querySelectorAll('[data-srv-use]').forEach((b) => b.onclick = async () => {
        try {
          const { meta, data } = await fetchListData(b.dataset.srvUse);
          const r = applyServerList(meta, data);
          A().refreshBadges();
          A().toast(`Lista "${meta.name}" aplicada: ${fmtNum(r.added)} canais adicionados.`, 'ok', 3500);
          if (window.IPTVPlayer) window.IPTVPlayer.openSource(meta.id === 'shared-catalog' ? 'cloud-shared' : 'srv_' + meta.id);
        } catch (e) { A().toast('Falha ao usar lista: ' + (e.message || e), 'err', 5000); }
      });
      box.querySelectorAll('[data-srv-dl]').forEach((b) => b.onclick = async () => {
        try {
          const { meta, data } = await fetchListData(b.dataset.srvDl);
          const items = data.items.map((it) => ({ name: it.name, url: it.url, logo: it.logo, group: it.group, type: it.kind, tvgId: it.tvgId }));
          const parts = A().buildM3UParts(items);
          A().downloadBlobObj(new Blob(parts, { type: 'audio/x-mpegurl;charset=utf-8' }), `${A().slug(meta.name)}.m3u`);
          A().toast(`Download de ${meta.name} iniciado`, 'ok');
        } catch (e) { A().toast('Falha ao baixar: ' + (e.message || e), 'err', 5000); }
      });
      box.querySelectorAll('[data-srv-rename]').forEach((b) => b.onclick = () => {
        const l = S.lists.find((x) => x.id === b.dataset.srvRename);
        openModalRename(l);
      });
      box.querySelectorAll('[data-srv-refresh]').forEach((b) => b.onclick = async () => {
        const l = S.lists.find((x) => x.id === b.dataset.srvRefresh);
        const code = C().adminCode() || await askCode();
        if (!code) return;
        try {
          const { data } = await fetchListData(l.id);
          let channels = data.items.map((it) => ({ name: it.name, url: it.url, logo: it.logo, group: it.group, type: it.kind, tvgId: it.tvgId, status: 'unknown' }));
          // se existirem canais locais desta lista, usa o estado local (com status do checador)
          const local = A().db.channels.filter((c) => c.sourceId === l.id || c.sourceId === 'srv_' + l.id || (l.id === 'shared-catalog' && c.sourceId === 'cloud-shared'));
          if (local.length) channels = local;
          await saveListToServer({ id: l.id, name: l.name, origin: l.origin, channels, sourceType: l.sourceType, author: l.author, localSourceId: l.localSourceId, code });
          A().toast(`Lista "${l.name}" atualizada no servidor`, 'ok');
          await refreshServerLists();
        } catch (e) { A().toast('Falha ao atualizar: ' + (e.message || e), 'err', 5000); }
      });
      box.querySelectorAll('[data-srv-del]').forEach((b) => b.onclick = async () => {
        const l = S.lists.find((x) => x.id === b.dataset.srvDel);
        if (!l) return;
        if (!await A().confirmDialog(`Apagar a lista "${l.name}" do servidor (Firestore e Realtime Database)? Isso remove a lista e todas as ${l.parts || 1} parte(s) para todos os visitantes. Não é possível desfazer.`, { confirmText: 'Continuar' })) return;
        const pw = await askDeletePassword('Apagar lista "' + l.name + '"');
        if (pw === null) return;
        try {
          await deleteListFromServer(l.id, pw);
          const sid = l.id === 'shared-catalog' ? 'cloud-shared' : 'srv_' + l.id;
          A().db.channels = A().db.channels.filter((c) => c.sourceId !== sid);
          A().db.sources = A().db.sources.filter((s) => s.id !== sid);
          A().recalcSourceCounts(); A().saveNow(); A().refreshBadges();
          A().toast(`Lista "${l.name}" apagada de verdade (app + servidores)`, 'ok', 4500);
          await refreshServerLists();
        } catch (e) { A().toast('Não foi possível apagar: ' + (e.message || e), 'err', 8000); }
      });
    } catch (e) {
      box.innerHTML = `<div class="card" style="grid-column:1/-1"><div class="notice">Não foi possível ler as listas do servidor: ${esc(e.message || e)}</div></div>`;
    }
  }

  function askCode() {
    return new Promise((resolve) => {
      A().openModal({
        title: 'Código de administrador',
        body: `<div class="small muted mb-12">Informe o código de administrador para salvar, renomear ou apagar listas no servidor.</div><input class="input" type="password" id="srvCodeInput" placeholder="Código de administrador" autocomplete="off">`,
        footer: `<button class="btn" data-cancel>Cancelar</button><button class="btn btn-primary" data-ok>Confirmar</button>`,
        onMount(root, close) {
          const inp = root.querySelector('#srvCodeInput'); setTimeout(() => inp.focus(), 40);
          const ok = () => { const v = inp.value.trim(); if (!v) return; C().setAdminCode(v); resolve(v); close(); };
          root.querySelector('[data-cancel]').onclick = () => { close(); resolve(null); };
          root.querySelector('[data-ok]').onclick = ok;
          inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
        },
        onClose() { resolve(null); },
      });
    });
  }
  function openAdminCodeModal() {
    A().openModal({
      title: 'Código de administrador',
      body: `<div class="field"><label>Código salvo neste navegador</label><input class="input" type="password" id="srvCodeInput2" value="${esc(C().adminCode())}" placeholder="Digite o código de administrador" autocomplete="off"></div><div class="small muted mt-8">Sem código você pode usar e baixar as listas, mas não salvar, renomear nem apagar.</div>`,
      footer: `<button class="btn" data-cancel>Cancelar</button><button class="btn btn-primary" data-ok>Salvar código</button>`,
      onMount(root, close) {
        root.querySelector('[data-cancel]').onclick = close;
        root.querySelector('[data-ok]').onclick = () => { C().setAdminCode(root.querySelector('#srvCodeInput2').value.trim()); close(); A().toast('Código salvo', 'ok'); refreshServerLists(); const b = $('#srvCodeBtn'); if (b) b.textContent = '🔑 Código admin salvo'; };
      },
    });
  }
  function openModalRename(l) {
    A().openModal({
      title: 'Renomear lista no servidor',
      body: `<div class="field"><label>Novo nome</label><input class="input" id="srvRenameInput" value="${esc(l.name)}"></div>`,
      footer: `<button class="btn" data-cancel>Cancelar</button><button class="btn btn-primary" data-ok>Salvar</button>`,
      onMount(root, close) {
        root.querySelector('[data-cancel]').onclick = close;
        root.querySelector('[data-ok]').onclick = async () => {
          const name = root.querySelector('#srvRenameInput').value.trim();
          if (!name) { A().toast('Informe um nome', 'err'); return; }
          const code = C().adminCode() || await askCode();
          if (!code) return;
          try { await renameListOnServer(l.id, name, code); A().toast('Lista renomeada', 'ok'); close(); await refreshServerLists(); }
          catch (e) { A().toast('Falha ao renomear: ' + (e.message || e), 'err', 5000); }
        };
      },
    });
  }

  // ---------- Auto-save ao importar ----------
  async function autoSaveSource(source, origin) {
    if (!source || !C()) return null;
    const code = C().adminCode();
    if (!code) return null;
    const chk = $('#srcSaveServer');
    if (chk && !chk.checked) return null;
    const channels = A().db.channels.filter((c) => c.sourceId === source.id);
    if (!channels.length) return null;
    try {
      const meta = await saveListToServer({ id: 'list_' + source.id.replace(/^src_/, ''), name: source.name, origin: origin || source.type || 'upload', channels, sourceType: source.type, localSourceId: source.id, code });
      A().toast(`Lista "${meta.name}" salva no servidor (${fmtNum(meta.channelCount)} canais).`, 'ok', 3500);
      return meta;
    } catch (e) {
      A().toast('Não foi possível salvar a lista no servidor: ' + (e.message || e), 'err', 5000);
      return null;
    }
  }

  // ---------- Boot ----------
  async function boot() {
    try { await window.__IPTV_READY__; } catch (_) {}
    if (!C()) return;
    // 1) catálogo compartilhado antigo (shared/meta) — mantido para compatibilidade
    try { await C().pull({}); } catch (_) {}
    // 2) listas no servidor
    setTimeout(() => { loadPublicLists({}).catch(() => {}); }, (window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite()) ? 2500 : 200);
  }

  window.IPTVServer = {
    listServerLists, fetchListData, saveListToServer, deleteListFromServer, deleteAllData, deletePassword, setDeletePassword, askDeletePassword, wipeAllUI, openDeletePassModal, renameListOnServer, applyServerList, loadPublicLists,
    renderServerView, refreshServerLists, autoSaveSource, statusFromChannels, askCode, _state: S, _appliedMap: appliedMap, _listSig: listSig,
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
