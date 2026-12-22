/* Lenny TV — Modo TV (interface 10 pés): abas grandes TV (ao vivo) / Filmes / Séries */
(function () {
  'use strict';
  const A = () => window.IPTVApp;
  const esc = (s) => A().esc(s);
  const fmtNum = (n) => A().fmtNum(n);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const S = { tab: 'live', limit: 120, cat: '' };

  function allowed() {
    const db = A().db;
    if (window.IPTVHome && window.IPTVHome.allows) return db.channels.filter((c) => window.IPTVHome.allows(c));
    return db.channels.filter((c) => c.type !== 'adult');
  }
  function seriesList() {
    if (!window.IPTVSeries) return [];
    return window.IPTVSeries.buildIndex().list.filter((sr) => {
      for (const arr of sr.seasons.values()) for (const e of arr) if (!window.IPTVHome || window.IPTVHome.allows(e.ch)) return true;
      return false;
    });
  }
  function cardHtml(ch, big) {
    const initial = esc((ch.name || '?').trim().charAt(0).toUpperCase());
    const art = ch.logo
      ? `<img class="tv-logo" src="${esc(ch.logo)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><div class="tv-fb" style="display:none">${initial}</div>`
      : `<div class="tv-fb">${initial}</div>`;
    return `<button class="tv-card" data-tv-play="${esc(ch.id)}" title="${esc(ch.name)}" aria-label="Assistir ${esc(ch.name)}">
      <div class="tv-art">${art}${ch.type === 'live' ? '<span class="tv-live">AO VIVO</span>' : `<span class="tv-kind">${ch.type === 'movie' ? 'FILME' : ch.type === 'series' ? 'SÉRIE' : ''}</span>`}<span class="tv-play">▶</span></div>
      <div class="tv-body"><div class="tv-name">${esc(ch.name)}</div><div class="tv-sub">${esc(ch.group || '')}</div></div>
    </button>`;
  }
  function seriesCardHtml(s) {
    const initial = esc((s.name || '?').trim().charAt(0).toUpperCase());
    const art = s.logo
      ? `<img class="tv-logo" src="${esc(s.logo)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><div class="tv-fb" style="display:none">${initial}</div>`
      : `<div class="tv-fb">${initial}</div>`;
    return `<button class="tv-card tv-serie" data-tv-serie="${esc(s.key)}" title="${esc(s.name)}" aria-label="Abrir série ${esc(s.name)}">
      <div class="tv-art">${art}<span class="tv-kind">SÉRIE</span><span class="tv-play">▶</span></div>
      <div class="tv-body"><div class="tv-name">${esc(s.name)}</div><div class="tv-sub">${s.seasonNumbers.length} temp. · ${s.episodeCount} eps.</div></div>
    </button>`;
  }

  function render(view) {
    const A1 = A();
    if (!A1.db.settings.tvMode) { A1.db.settings.tvMode = true; A1.save(); }
    document.body.classList.add('tv-mode');
    const prof = window.IPTVHome ? window.IPTVHome.activeProfile() : { name: 'Adulto' };
    const all = allowed();
    const tax = window.IPTVEpg && window.IPTVEpg.taxonomy;
    const inCat = (c) => !S.cat || !tax || tax.catOf(c).cat === S.cat;
    const live = all.filter((c) => c.type === 'live' && inCat(c));
    const movies = all.filter((c) => c.type === 'movie' && inCat(c));
    let series = seriesList();
    if (S.cat && S.cat !== 'Séries' && S.cat !== 'Filmes') series = [];
    const counts = { live: live.length, movie: movies.length, series: series.length };
    const tab = S.tab;
    let itemsHtml = '';
    if (tab === 'live') itemsHtml = live.slice(0, S.limit).map((c) => cardHtml(c)).join('');
    else if (tab === 'movie') itemsHtml = movies.slice(0, S.limit).map((c) => cardHtml(c)).join('');
    else itemsHtml = series.slice(0, S.limit).map((s) => seriesCardHtml(s)).join('');
    const totalForTab = tab === 'live' ? live.length : tab === 'movie' ? movies.length : series.length;

    view.innerHTML = `
      <div class="tv-page" id="tvPage">
        <div class="tv-hero">
          <div class="tv-hero-top">
            <div class="tv-brand"><span class="tv-dot"></span> Lenny TV <span class="tv-tvbadge">MODO TV</span></div>
            <div class="tv-tabs" role="tablist" aria-label="Categorias">
              <button class="tv-tab ${tab === 'live' ? 'on' : ''}" data-tv-tab="live" role="tab" aria-selected="${tab === 'live'}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="13" rx="2.5"/><path d="M8 21h8M12 18v3"/></svg>
                TV <span class="tv-tab-count">${fmtNum(counts.live)}</span>
              </button>
              <button class="tv-tab ${tab === 'movie' ? 'on' : ''}" data-tv-tab="movie" role="tab" aria-selected="${tab === 'movie'}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M8 4v16M16 4v16M3 9h5M3 15h5M16 9h5M16 15h5"/></svg>
                Filmes <span class="tv-tab-count">${fmtNum(counts.movie)}</span>
              </button>
              <button class="tv-tab ${tab === 'series' ? 'on' : ''}" data-tv-tab="series" role="tab" aria-selected="${tab === 'series'}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="14" rx="2.5"/><path d="M8 21h8M12 18v3"/><path d="M9.5 8.5l4 2.5-4 2.5v-5z" fill="currentColor" stroke="none"/></svg>
                Séries <span class="tv-tab-count">${fmtNum(counts.series)}</span>
              </button>
            </div>
            <div class="tv-profile">${esc(prof.avatar || '🧑')} ${esc(prof.name)}</div>
          </div>
          <div class="tv-cats" id="tvCats"></div>
        <div class="tv-hint">Use as <span class="kbd">setas</span> do controle remoto para navegar, <span class="kbd">Enter</span> para assistir e <span class="kbd">Esc</span> para voltar. Aba atual: <strong>${tab === 'live' ? 'TV ao vivo' : tab === 'movie' ? 'Filmes' : 'Séries'}</strong> · ${fmtNum(totalForTab)} itens.</div>
        </div>
        <div class="tv-grid" id="tvGrid" role="tabpanel">
          ${itemsHtml || `<div class="tv-empty"><div style="font-size:40px">📺</div><div>Nenhum item nesta categoria com o perfil atual.</div><div class="small">Importe uma lista M3U ou troque o perfil.</div></div>`}
        </div>
        ${totalForTab > S.limit ? `<div class="tv-more-wrap"><button class="btn tv-more" id="tvMore">Mostrar mais (${fmtNum(totalForTab - S.limit)} restantes)</button></div>` : ''}
      </div>`;

    { const cbox = $('#tvCats', view); if (cbox && tax) { const base = S.tab === 'live' ? all.filter((c) => c.type === 'live') : S.tab === 'movie' ? all.filter((c) => c.type === 'movie') : all; const cs = tax.categoryCounts(base); cbox.innerHTML = `<button class="tv-cat ${!S.cat ? 'on' : ''}" data-tv-cat="">Todas</button>` + cs.map((x) => `<button class="tv-cat ${S.cat === x.cat ? 'on' : ''}" data-tv-cat="${esc(x.cat)}">${esc(x.cat)} <span>${fmtNum(x.count)}</span></button>`).join(''); cbox.querySelectorAll('[data-tv-cat]').forEach((b) => b.onclick = () => { S.cat = b.dataset.tvCat; S.limit = 120; render(view); }); } }
    view.querySelectorAll('[data-tv-tab]').forEach((b) => b.onclick = () => { S.tab = b.dataset.tvTab; S.cat = ''; S.limit = 120; render(view); setTimeout(() => { const first = $('#tvGrid .tv-card'); if (first) first.focus(); }, 60); });
    view.querySelectorAll('[data-tv-play]').forEach((b) => b.onclick = () => { if (window.IPTVPlayer) window.IPTVPlayer.openChannel(b.dataset.tvPlay); });
    view.querySelectorAll('[data-tv-serie]').forEach((b) => b.onclick = () => { if (window.IPTVSeries) window.IPTVSeries.open(b.dataset.tvSerie); });
    const more = $('#tvMore', view); if (more) more.onclick = () => { S.limit += 120; render(view); };
    // foco inicial no primeiro card
    setTimeout(() => { const first = $('#tvGrid .tv-card'); if (first && !document.activeElement.closest('.modal')) { try { first.focus({ preventScroll: true }); } catch (_) { first.focus(); } } }, 80);
    if (A1.state && A1.state.route === 'tv') { /* nada */ }
  }

  // Navegação espacial (setas + Enter) dentro do Modo TV
  function spatial(e) {
    if (!A().state || A().state.route !== 'tv') return;
    const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (document.querySelector('#modalRoot .modal')) return;
    if (e.key === 'Escape') { A().navigate('home'); return; }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const els = $$('#tvPage .tv-tab, #tvPage .tv-card, #tvPage .tv-more').filter((el) => el.offsetParent !== null);
    if (!els.length) return;
    e.preventDefault();
    const cur = els.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) { els[0].focus(); return; }
    const r = cur.getBoundingClientRect();
    let best = null, bestScore = Infinity;
    for (const el of els) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      const dx = (b.left + b.width / 2) - (r.left + r.width / 2);
      const dy = (b.top + b.height / 2) - (r.top + r.height / 2);
      let valid = false, primary = 0, secondary = 0;
      if (e.key === 'ArrowRight') { valid = dx > 8; primary = dx; secondary = Math.abs(dy); }
      if (e.key === 'ArrowLeft') { valid = dx < -8; primary = -dx; secondary = Math.abs(dy); }
      if (e.key === 'ArrowDown') { valid = dy > 8; primary = dy; secondary = Math.abs(dx); }
      if (e.key === 'ArrowUp') { valid = dy < -8; primary = -dy; secondary = Math.abs(dx); }
      if (!valid) continue;
      const score = primary + secondary * 2.4;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) { best.focus(); try { best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {} }
  }

  function boot() {
    let tries = 0;
    const wait = () => {
      if (window.__IPTV_READY__ && typeof window.__IPTV_READY__.then === 'function') {
        window.__IPTV_READY__.then(() => { document.addEventListener('keydown', spatial); }, () => {});
        return;
      }
      if (tries++ > 200) return;
      setTimeout(wait, 20);
    };
    wait();
  }
  window.IPTVTV = { render, state: S, spatial };
  boot();
})();
