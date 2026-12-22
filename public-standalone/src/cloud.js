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
  const CHUNK_CHARS = 650000; // ~650 KB por documento (limite Firestore: 1 MiB)
  const MAX_PARTS = 80;

  const A = () => window.IPTVApp;
  const esc = (s) => A().esc(s);
  const fmtNum = (n) => A().fmtNum(n);
  const $ = (sel, root = document) => root.querySelector(sel);

  const state = { meta: null, busy: false, status: '', lastCheck: null, error: '' };

  function adminCode() { try { return localStorage.getItem(CODE_KEY) || ''; } catch (_) { return ''; } }
  function setAdminCode(v) { try { if (v) localStorage.setItem(CODE_KEY, v); else localStorage.removeItem(CODE_KEY); } catch (_) {} }
  function appliedKey() { try { return localStorage.getItem(APPLIED_KEY) || ''; } catch (_) { return ''; } }
  function setAppliedKey(v) { try { localStorage.setItem(APPLIED_KEY, v); } catch (_) {} }

  function docUrl(id, coll) { return `${DOCS_BASE}/${coll || SHARED_PATH}/${encodeURIComponent(id)}?key=${encodeURIComponent(CFG.apiKey)}`; }

  async function fsGet(id, timeoutMs = 5000, coll = SHARED_PATH) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(docUrl(id, coll), { method: 'GET', cache: 'no-store', signal: ctrl.signal });
      if (res.status === 404) return null;
      if (res.status === 403) throw new Error('Acesso negado pelas regras do Firestore (403).');
      if (!res.ok) throw new Error('Firestore HTTP ' + res.status);
      const j = await res.json();
      return decodeDoc(j);
    } finally { clearTimeout(timer); }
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
  async function fsPatch(id, obj, coll = SHARED_PATH) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(docUrl(id, coll), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(encodeDoc(obj)), signal: ctrl.signal });
      if (res.status === 403) { const e = new Error('Código de administrador inválido ou sem permissão de publicação.'); e.code = 'DENIED'; throw e; }
      if (!res.ok) {
        let msg = 'Firestore HTTP ' + res.status;
        try { const j = await res.json(); if (j.error && j.error.message) msg += ' — ' + j.error.message; } catch (_) {}
        throw new Error(msg);
      }
      return res.json();
    } finally { clearTimeout(timer); }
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
    const channels = db.channels.filter((c) => c.type !== 'adult').map((c) => [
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
    while (state.busy && waited < 8000) { await new Promise((r) => setTimeout(r, 150)); waited += 150; }
    if (state.busy) { A().toast('Já existe uma operação na nuvem em andamento. Aguarde alguns segundos e tente novamente.', 'info'); return null; }
    state.busy = true;
    try {
    code = String(code || '').trim();
    if (!code) { A().toast('Informe o código de administrador para publicar.', 'err'); return null; }
    const payload = packData();
    const chSnapshot = A().db.channels.slice();
    if (!payload.channels.length) { A().toast('Não há canais para publicar.', 'info'); return; }
    if (payload.channels.length > 12000 && !opts.confirmed) {
      const okc = await A().confirmDialog(`Você tem ${fmtNum(payload.channels.length)} canais. Publicar listas muito grandes pode demorar e gerar dezenas de documentos no Firestore. Deseja continuar?`, { confirmText: 'Publicar mesmo assim', danger: false });
      if (!okc) return;
    }
    const onProgress = opts.onProgress || (() => {});
    try {
      onProgress('Preparando dados...');
      const json = JSON.stringify(payload);
      const parts = [];
      for (let i = 0; i < json.length; i += CHUNK_CHARS) parts.push(json.slice(i, i + CHUNK_CHARS));
      if (parts.length > MAX_PARTS) throw new Error(`Lista muito grande para publicação (${parts.length} partes; máximo ${MAX_PARTS}). Remova canais ou publique uma lista menor.`);
      const updatedAt = payload.publishedAt;
      // 1) partes do catálogo
      for (let i = 0; i < parts.length; i++) {
        onProgress(`Publicando catálogo... parte ${i + 1} de ${parts.length}`);
        await fsWrite(`catalog_part_${i}`, { kind: 'catalog_part', idx: i, total: parts.length, payload: parts[i], updatedAt, author: payload.author }, code);
      }
      // 2) metadados (por último, para os visitantes só verem versão completa)
      onProgress('Publicando metadados...');
      const meta = {
        kind: 'meta', app: 'iptv-painel-standalone', version: 1, updatedAt, author: payload.author,
        parts: parts.length, totalChannels: payload.channels.length,
        totalSources: payload.sources.length, totalPlaylists: payload.playlists.length,
        groups: new Set(payload.channels.map((c) => c[3] || 'Sem grupo')).size,
        payloadBytes: json.length,
      };
      // 2b) biblioteca de listas no servidor: shared-catalog (mesmo snapshot de canais)
      //     gravada ANTES de shared/meta, que é o marcador de "versão publicada".
      if (window.IPTVServer && window.IPTVServer.saveListToServer) {
        await window.IPTVServer.saveListToServer({ id: 'shared-catalog', name: 'Catálogo compartilhado', origin: 'catálogo', channels: chSnapshot.filter((c) => c.type !== 'adult'), sourceType: 'catalog', code });
      }
      // 3) metadados por último: visitantes só passam a ver a nova versão quando tudo está consistente
      await fsWrite('meta', meta, code);
      // 4) (o doc shared/library é o índice da biblioteca de listas, mantido por serverlists.js)
      state.meta = meta;
      setAdminCode(code);
      setAppliedKey(`${meta.updatedAt}|${meta.parts}|${meta.totalChannels}`);
      state.lastCheck = new Date().toISOString();
      A().toast(`Publicado na nuvem: ${fmtNum(meta.totalChannels)} canais em ${parts.length} parte(s).`, 'ok', 5000);
      hideBanner();
      return meta;
    } catch (e) {
      A().toast('Falha ao publicar: ' + (e.message || e), 'err', 6500);
      throw e;
    } finally {
      state.busy = false;
      refreshCloudUI();
    }
    } catch (e) { state.busy = false; refreshCloudUI(); throw e; }
  }

  // ---------- Baixar / aplicar ----------
  async function fetchShared() {
    const meta = await fsGet('meta', 5000);
    if (!meta || meta.kind !== 'meta') return null;
    const parts = Math.max(1, Number(meta.parts) || 1);
    if (parts > MAX_PARTS) throw new Error('Metadados inválidos (partes demais).');
    let json = '';
    for (let i = 0; i < parts; i++) {
      const p = await fsGet(`catalog_part_${i}`, 8000);
      if (!p || typeof p.payload !== 'string') throw new Error(`Parte ${i + 1} do catálogo compartilhado não encontrada.`);
      json += p.payload;
    }
    let obj;
    try { obj = JSON.parse(json); } catch (_) { throw new Error('Catálogo compartilhado corrompido.'); }
    return { meta, data: unpackPayload(obj) };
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
    if (state.busy) { A().toast('Já existe uma operação na nuvem em andamento.', 'info'); return null; }
    state.busy = true;
    state.error = '';
    try {
      const res = await fetchShared();
      state.lastCheck = new Date().toISOString();
      if (!res) { state.meta = null; if (opts.manual) A().toast('Nenhum dado compartilhado publicado ainda.', 'info'); return null; }
      state.meta = res.meta;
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
    setTimeout(() => { pull({}).catch(() => {}); }, 300);
  }
  window.IPTVCloud = { publish, pull, fetchShared, state, adminCode, setAdminCode, cloudCardHtml, bindCloudUI, refreshCloudUI, appendToConfig, CFG, _applyShared: applyShared, _packData: packData, _unpackPayload: unpackPayload, _decodeDoc: decodeDoc, _encodeDoc: encodeDoc, _fsWrite: fsWrite, _fsPatch: fsPatch, _fsGet: fsGet };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
