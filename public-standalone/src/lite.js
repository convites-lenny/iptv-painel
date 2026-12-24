/* Lenny TV — Modo leve automático (mobile), watchdog de boot e tela de erro amigável */
(function () {
  'use strict';
  const A = () => window.IPTVApp;
  const $ = (s, r = document) => r.querySelector(s);
  let fatalShown = false;

  function detect() {
    const ua = navigator.userAgent || '';
    const mobileUA = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua);
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const small = Math.min(window.innerWidth || 9999, window.innerHeight || 9999) <= 820;
    const mem = Number(navigator.deviceMemory || 0);
    const cores = Number(navigator.hardwareConcurrency || 0);
    const lowMem = (mem > 0 && mem <= 1) || ((mobileUA || coarse) && ((mem > 0 && mem <= 4) || (cores > 0 && cores <= 4)));
    const saveData = !!(navigator.connection && navigator.connection.saveData);
    return { mobile: mobileUA || (coarse && small), lowMem, saveData, mem, cores };
  }
  function isLite() {
    try {
      const s = A().db.settings;
      if (s && s.liteMode === true) return true;
      if (s && s.liteMode === false) return false;
    } catch (_) {}
    const d = detect();
    return !!(d.mobile || d.lowMem || d.saveData);
  }
  function apply() {
    const lite = isLite();
    document.documentElement.classList.toggle('lite-mode', lite);
    if (document.body) document.body.classList.toggle('lite-mode', lite);
    try {
      const s = A().db.settings;
      if (lite) {
        if (!s.liteAutoApplied) {
          s.pageSize = Math.min(Number(s.pageSize) || 60, 30);
          s.concurrency = Math.min(Number(s.concurrency) || 6, 4);
          s.liteAutoApplied = true;
        }
      }
    } catch (_) {}
    return lite;
  }
  function setLite(v) {
    try { A().db.settings.liteMode = v; (A().saveSettingsOnly ? A().saveSettingsOnly() : A().save()); } catch (_) {}
    apply();
    return isLite();
  }

  // ---------- Tela de erro amigável ----------
  function showFatal(title, err) {
    if (fatalShown) return;
    fatalShown = true;
    try {
      const old = $('#fatalScreen'); if (old) old.remove();
      const msg = err ? String((err && err.message) || err).slice(0, 240) : '';
      const el = document.createElement('div');
      el.id = 'fatalScreen';
      el.setAttribute('role', 'alertdialog');
      el.innerHTML = `<div class="fatal-card">
        <div class="fatal-ico">📺</div>
        <h2>${(window.IPTVApp && window.IPTVApp.esc) ? window.IPTVApp.esc(title || 'Algo deu errado') : (title || 'Algo deu errado')}</h2>
        <div class="fatal-msg">O Lenny TV encontrou um problema ao carregar. Seus dados locais não foram perdidos. Você pode tentar novamente ou limpar os dados locais para começar do zero.</div>
        ${msg ? `<div class="fatal-detail">${(window.IPTVApp && window.IPTVApp.esc) ? window.IPTVApp.esc(msg) : msg}</div>` : ''}
        <div class="fatal-actions">
          <button class="btn btn-primary" id="fatalRetry">Tentar novamente</button>
          <button class="btn" id="fatalClear">Limpar dados locais e recarregar</button>
        </div>
      </div>`;
      document.body.appendChild(el);
      $('#fatalRetry', el).onclick = () => { try { location.reload(); } catch (_) {} };
      $('#fatalClear', el).onclick = async () => {
        try {
          localStorage.clear();
          await new Promise((res) => { try { const r = indexedDB.deleteDatabase('iptv-panel-db'); r.onsuccess = r.onerror = r.onblocked = () => res(); setTimeout(res, 1500); } catch (_) { res(); } });
        } catch (_) {}
        try { location.reload(); } catch (_) {}
      };
    } catch (_) {}
  }
  function hideFatal() { fatalShown = false; const el = $('#fatalScreen'); if (el) el.remove(); }

  // ---------- Watchdog de boot ----------
  function bootGuard() {
    window.__bootOk = false;
    window.addEventListener('error', (e) => {
      if (window.__bootOk) return;
      try { showFatal('Erro ao iniciar o Lenny TV', e && (e.error || e.message)); } catch (_) {}
    });
    window.addEventListener('unhandledrejection', (e) => {
      if (window.__bootOk) return;
      try { showFatal('Erro ao iniciar o Lenny TV', e && e.reason); } catch (_) {}
    });
    setTimeout(() => {
      if (window.__bootOk) return;
      try { showFatal('O carregamento demorou mais que o esperado', 'O aplicativo ainda pode estar processando uma lista grande. Toque em "Tentar novamente" ou ative o Modo leve.'); } catch (_) {}
    }, 18000);
  }
  function markBootOk() { window.__bootOk = true; try { hideFatal(); } catch (_) {} }

  // ---------- Card em Configurações ----------
  function cardHtml() {
    const d = detect();
    const auto = (() => { try { const v = A().db.settings.liteMode; return v === undefined ? null : v; } catch (_) { return null; } })();
    const lite = isLite();
    return `<div class="card" id="liteCard">
      <h3 class="card-title">⚡ Desempenho e Modo leve</h3>
      <div class="small muted mb-12">O Modo leve reduz animações/sombras, limita itens por página, usa buffers menores no player e adia o carregamento de listas/EPG muito grandes — ideal para celulares e aparelhos com pouca memória.</div>
      <div class="row mb-12">
        <span class="badge ${lite ? 'badge-green' : 'badge-gray'}" id="liteStatus">${lite ? 'Modo leve ATIVO' : 'Modo leve desativado'}</span>
        <span class="badge badge-gray">Dispositivo: ${d.mobile ? 'celular' : 'desktop'} · ${d.cores || '?'} núcleos · ${d.mem ? d.mem + ' GB RAM' : 'RAM ?'}</span>
      </div>
      <div class="row">
        <select class="select" id="liteModeSelect" style="width:auto">
          <option value="auto" ${auto === null ? 'selected' : ''}>Automático (detectar celular/memória baixa)</option>
          <option value="on" ${auto === true ? 'selected' : ''}>Sempre ligado</option>
          <option value="off" ${auto === false ? 'selected' : ''}>Sempre desligado</option>
        </select>
        <button class="btn btn-primary" id="liteApply">Aplicar</button>
        <button class="btn" id="liteRetry">Tentar novamente</button>
        <button class="btn btn-danger" id="liteClear">Limpar dados locais</button>
      </div>
      <div class="small muted mt-8">Itens por página: ${(A().db && A().db.settings && A().db.settings.pageSize) || 60} · Concorrência do checador: ${(A().db && A().db.settings && A().db.settings.concurrency) || 6}</div>
    </div>`;
  }
  function refreshCard() { const el = $('#liteCard'); if (!el) return; const tmp = document.createElement('div'); tmp.innerHTML = cardHtml(); el.replaceWith(tmp.firstElementChild); bindCard(); }
  function bindCard() {
    const sel = $('#liteModeSelect'); const btn = $('#liteApply');
    if (btn) btn.onclick = () => {
      const v = sel ? sel.value : 'auto';
      setLite(v === 'auto' ? null : v === 'on');
      try { A().toast(isLite() ? 'Modo leve ativado' : 'Modo leve desativado', 'ok'); } catch (_) {}
      refreshCard();
    };
    const rt = $('#liteRetry'); if (rt) rt.onclick = () => { try { location.reload(); } catch (_) {} };
    const cl = $('#liteClear'); if (cl) cl.onclick = async () => {
      let ok = true;
      try { if (A().confirmDialog) ok = await A().confirmDialog('Apagar todos os dados locais (canais, fontes, playlists, EPG e configurações) e recarregar?', { confirmText: 'Limpar dados' }); } catch (_) {}
      if (!ok) return;
      try { localStorage.clear(); } catch (_) {}
      await new Promise((res) => { try { const r = indexedDB.deleteDatabase('iptv-panel-db'); r.onsuccess = r.onerror = r.onblocked = () => res(); setTimeout(res, 1500); } catch (_) { res(); } });
      try { location.reload(); } catch (_) {}
    };
  }
  function appendToConfig(view) {
    const stack = view.querySelector('.stack'); if (!stack || $('#liteCard', view)) return;
    const tmp = document.createElement('div'); tmp.innerHTML = cardHtml();
    const card = tmp.firstElementChild;
    const epg = $('#epgCard', view);
    if (epg) epg.parentNode.insertBefore(card, epg); else stack.appendChild(card);
    bindCard();
  }

  function boot() {
    try { bootGuard(); } catch (_) {}
    let tries = 0;
    const wait = () => {
      if (window.__IPTV_READY__ && typeof window.__IPTV_READY__.then === 'function') {
        window.__IPTV_READY__.then(() => { try { apply(); markBootOk(); } catch (_) {} }, () => {});
        return;
      }
      if (tries++ > 300) return;
      setTimeout(wait, 20);
    };
    wait();
  }

  window.IPTVLite = { detect, isLite, apply, setLite, showFatal, hideFatal, markBootOk, bootGuard, appendToConfig, refreshCard };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
