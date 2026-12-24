/* Premium: Home estilo streaming, perfis, busca global, modo TV, onboarding */
(function () {
  'use strict';
  const A = () => window.IPTVApp;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => A().esc(s);
  const fmtNum = (n) => A().fmtNum(n);

  const DEFAULT_PROFILES = [
    { id: 'adulto', name: 'Adulto', avatar: '🧑', desc: 'Acesso completo', kids: false, pin: '' },
    { id: 'infantil', name: 'Infantil', avatar: '🧒', desc: 'Só conteúdo infantil e ao vivo', kids: true, pin: '' },
    { id: 'convidado', name: 'Convidado', avatar: '👤', desc: 'Sem histórico nem favoritos', kids: false, guest: true, pin: '' },
  ];
  const ADULT_RE = /(?:^|[^a-z])(xxx|adulto|adult|porn|porno|porn[oô]|18\+|\+18|sexo|sexual|sex|nude|nudes|er[oó]tic|erotica|playboy|onlyfans|hentai|orgia|putaria|prostitut|acompanhante|swinger|fetish|brasileirinhas|hot ?\d|sexy|sensual|strip|camgirl|livecam)(?:[^a-z]|$)/i;
  function isAdultText(name, group, url) { return ADULT_RE.test(String(group || '') + ' ' + String(name || '') + ' ' + String(url || '')); }
  const _adCache2 = new WeakMap();
  function isAdult(ch) {
    if (!ch) return false;
    const c = _adCache2.get(ch); if (c !== undefined) return c;
    const v = ch.type === 'adult' || isAdultText(ch.name, ch.groupOriginal !== undefined ? ch.groupOriginal : ch.group, ch.url);
    _adCache2.set(ch, v);
    return v;
  }
  function adultUnlocked() { const st = A().db && A().db.settings; return !!(st && st.adultUnlocked) && activeProfile().id === 'adulto' && !activeProfile().kids; }
  function lockAdult() { if (A().db && A().db.settings && A().db.settings.adultUnlocked) { A().db.settings.adultUnlocked = false; (A().saveSettingsOnly ? A().saveSettingsOnly() : A().save()); } }
  async function ensureAdultUnlocked() {
    const A1 = A();
    const st = A1.db.settings;
    const prof = activeProfile();
    if (prof.kids) { A1.toast('Conteúdo adulto bloqueado no perfil Infantil.', 'err', 3500); return false; }
    if (prof.id !== 'adulto') { A1.toast('Troque para o perfil Adulto para liberar conteúdo +18.', 'err', 3500); return false; }
    if (st.adultUnlocked) return true;
    const profs = ensureProfiles();
    if (!profs.pinAdult) { A1.toast('Defina um PIN de adulto em Perfis (avatar no topo) para liberar conteúdo +18.', 'err', 5000); openProfilesModal(); return false; }
    const pin = await askPin('Digite o PIN de adulto para liberar conteúdo +18', 'PIN adulto');
    if (pin === null) return false;
    if (String(pin) !== String(profs.pinAdult)) { A1.toast('PIN incorreto.', 'err', 2500); return false; }
    st.adultUnlocked = true; (A1.saveSettingsOnly ? A1.saveSettingsOnly() : A1.save());
    A1.toast('Conteúdo adulto liberado nesta sessão — fica em seção separada +18.', 'ok', 3000);
    return true;
  }
  window.IPTVAdult = { isAdultText, isAdult, adultUnlocked, lockAdult, ensureAdultUnlocked, ADULT_RE };
  const KIDS_RE = /(infantil|kids|anima|desenho|cartoon|family|fam[ií]lia|turma|pou|peppa|galinha|masha|disney|nick|cartoonito|baby|beb[eê]|crian[cç])/i;
  const CATEGORY_ROWS = [
    { key: 'noticias', title: 'Notícias', re: /(not[ií]cia|news|jornal|informa)/i },
    { key: 'esportes', title: 'Esportes', re: /(esporte|sport|futebol|football|soccer|nba|ufc|luta|f1|motor)/i },
    { key: 'filmes', title: 'Filmes', re: /(filme|movie|cinema|lan[cç]amento|a[cç][aã]o|com[eé]dia|a[cç][aã]o|drama|terror|suspense)/i, type: 'movie' },
    { key: 'series', title: 'Séries', re: /(s[eé]rie|series|temporada|novela|anime|dorama)/i, type: 'series' },
    { key: 'infantil', title: 'Infantil', re: KIDS_RE },
    { key: 'documentarios', title: 'Documentários', re: /(document|docu|natureza|hist[oó]ria|ci[eê]ncia|discovery|history)/i },
    { key: 'musica', title: 'Música', re: /(m[uú]sica|music|show|concert|clipe|mtv|funk|sertanejo|gospel)/i },
    { key: 'religioso', title: 'Religioso', re: /(relig|gospel|igreja|deus|jesus|crist[aã]o|cat[oó]lic|evang)/i },
    { key: 'variedades', title: 'Variedades', re: /(variedade|entretenimento|geral|general|lifestyle|estilo)/i },
  ];
  let homeState = { obStep: 0, rowLimit: 18 };
  let searchTimer = null;
  let gsResults = [];
  let gsIndex = -1;

  function ensureProfiles() {
    const s = A().db.settings;
    if (!s.profiles || typeof s.profiles !== 'object') s.profiles = { active: 'adulto', list: DEFAULT_PROFILES.map((p) => Object.assign({}, p)), pinAdult: '' };
    if (!Array.isArray(s.profiles.list) || !s.profiles.list.length) s.profiles.list = DEFAULT_PROFILES.map((p) => Object.assign({}, p));
    for (const d of DEFAULT_PROFILES) { if (!s.profiles.list.some((p) => p.id === d.id)) s.profiles.list.push(Object.assign({}, d)); }
    if (!s.profiles.list.some((p) => p.id === s.profiles.active)) s.profiles.active = 'adulto';
    if (!Array.isArray(s.history)) s.history = [];
    if (s.tvMode === undefined) s.tvMode = false;
    return s.profiles;
  }
  function activeProfile() { const p = ensureProfiles(); return p.list.find((x) => x.id === p.active) || p.list[0]; }
  function allows(ch) {
    const prof = activeProfile();
    if (window.IPTVAdult && window.IPTVAdult.isAdult(ch)) return window.IPTVAdult.adultUnlocked();
    if (prof.kids) {
      if (ch.type !== 'live') return false;
      return KIDS_RE.test((ch.group || '') + ' ' + (ch.name || ''));
    }
    return true;
  }
  let visCache = { key: '', list: null };
  function visibleChannels() {
    const A1 = A();
    const key = A1.version + '|' + (adultUnlocked() ? 1 : 0) + '|' + activeProfile().id + '|' + A1.db.channels.length;
    if (visCache.key === key && visCache.list) return visCache.list;
    const prof = activeProfile();
    const unlocked = adultUnlocked();
    const chans = A1.db.channels;
    const list = [];
    if (prof.kids) {
      for (let i = 0; i < chans.length; i++) { const c = chans[i]; if (c.type === 'live' && !isAdult(c) && KIDS_RE.test((c.group || '') + ' ' + (c.name || ''))) list.push(c); }
    } else {
      for (let i = 0; i < chans.length; i++) { const c = chans[i]; if (isAdult(c)) { if (unlocked) list.push(c); } else list.push(c); }
    }
    visCache = { key, list };
    return list;
  }

  // ---------- Histórico ----------
  function recordHistory(id) {
    const s = A().db.settings;
    if (!Array.isArray(s.history)) s.history = [];
    const prof = activeProfile();
    if (prof.guest) return;
    s.history = s.history.filter((h) => h.id !== id);
    s.history.unshift({ id, at: new Date().toISOString() });
    if (s.history.length > 40) s.history.length = 40;
    (A().saveSettingsOnly ? A().saveSettingsOnly() : A().save());
  }
  function historyItems() {
    const s = A().db.settings;
    const pos = (s.player && s.player.positions) || {};
    const out = [];
    const seen = new Set();
    const list = Array.isArray(s.history) ? s.history : [];
    for (const h of list) {
      const ch = A().getChannel(h.id);
      if (!ch || seen.has(ch.id) || !allows(ch)) continue;
      seen.add(ch.id);
      out.push({ ch, at: h.at, pos: pos[ch.id] || 0 });
      if (out.length >= 14) break;
    }
    const last = s.player && s.player.lastChannelId ? A().getChannel(s.player.lastChannelId) : null;
    if (last && !seen.has(last.id) && allows(last)) out.unshift({ ch: last, at: new Date().toISOString(), pos: pos[last.id] || 0 });
    return out;
  }

  // ---------- Cards / fileiras ----------
  function logoSrc(ch) { return ch.logo ? `<img src="${esc(ch.logo)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><span class="fb" style="display:none">${esc((ch.name || '?').charAt(0).toUpperCase())}</span>` : `<span class="fb">${esc((ch.name || '?').charAt(0).toUpperCase())}</span>`; }
  function cardHtml(ch, opts = {}) {
    const pct = opts.pct || 0;
    return `<button class="home-card" data-play="${esc(ch.id)}" title="${esc(ch.name)}" aria-label="Assistir ${esc(ch.name)}">
      <div class="hc-art">${logoSrc(ch)}
        ${ch.type === 'live' ? '<span class="hc-live">AO VIVO</span>' : `<span class="hc-kind">${ch.type === 'movie' ? 'FILME' : ch.type === 'series' ? 'SÉRIE' : esc(ch.type || '')}</span>`}
      </div>
      <div class="hc-body"><div class="hc-name">${esc(ch.name)}</div><div class="hc-sub">${esc(ch.group || '')}${opts.sub ? ' · ' + esc(opts.sub) : ''}</div></div>
      ${pct > 0 ? `<div class="hc-progress"><i style="width:${Math.min(100, Math.round(pct))}%"></i></div>` : ''}
    </button>`;
  }
  function seriesRowHtml(list) {
    if (!list.length) return '';
    const max = homeState.rowLimit;
    const cards = list.slice(0, max).map((s) => {
      const initial = esc((s.name || '?').trim().charAt(0).toUpperCase());
      const art = s.logo ? `<img src="${esc(s.logo)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><span class="fb" style="display:none">${initial}</span>` : `<span class="fb">${initial}</span>`;
      return `<button class="home-card" data-serie-open="${esc(s.key)}" title="${esc(s.name)}" aria-label="Abrir série ${esc(s.name)}">
        <div class="hc-art">${art}<span class="hc-kind">SÉRIE</span></div>
        <div class="hc-body"><div class="hc-name">${esc(s.name)}</div><div class="hc-sub">${s.seasonNumbers.length} temporada${s.seasonNumbers.length > 1 ? 's' : ''} · ${s.episodeCount} episódios</div></div>
      </button>`;
    }).join('');
    return `<section class="home-row" data-row="series">
      <div class="home-row-head"><h3>Séries</h3><span class="count">${fmtNum(list.length)}</span><span class="spacer"></span>${list.length > max ? `<button class="home-more" data-more="series">Ver mais (${fmtNum(list.length - max)})</button>` : ''}<button class="home-more" data-go="series">Ver todas</button></div>
      <div class="home-row-scroll">${cards}</div>
    </section>`;
  }
  function rowHtml(title, items, opts = {}) {
    if (!items.length && !opts.always) return '';
    const max = (window.IPTVLite && window.IPTVLite.isLite()) ? Math.min(opts.limit || homeState.rowLimit, 12) : (opts.limit || homeState.rowLimit);
    const cards = items.slice(0, max).map((it) => cardHtml(it.ch || it, { pct: it.pos && it.ch && it.ch.type !== 'live' && opts.showProgress ? (it.pos / 600) * 100 : 0, sub: opts.subFn ? opts.subFn(it) : '' })).join('');
    return `<section class="home-row" data-row="${esc(opts.key || title)}">
      <div class="home-row-head"><h3>${esc(title)}</h3><span class="count">${fmtNum(items.length)}</span><span class="spacer"></span>${items.length > max ? `<button class="home-more" data-more="${esc(opts.key || title)}">Ver mais (${fmtNum(items.length - max)})</button>` : ''}${opts.viewAll ? `<button class="home-more" data-viewall="${esc(opts.viewAll.type || '')}|${esc(opts.viewAll.group || '')}|${esc(opts.viewAll.title || '')}">Ver todos</button>` : ''}</div>
      ${items.length ? `<div class="home-row-scroll">${cards}</div>` : '<div class="home-empty-row">Nada por aqui ainda.</div>'}
    </section>`;
  }

  // ---------- Home ----------
  function renderHome(view) {
    const A1 = A();
    const s = A1.stats();
    const prof = ensureProfiles();
    const profile = activeProfile();
    const db = A1.db;
    if (profile.guest) { /* convidado: sem histórico */ }
    const allowed = visibleChannels();
    const hist = historyItems();
    const adultList = (window.IPTVAdult && window.IPTVAdult.adultUnlocked()) ? allowed.filter((c) => window.IPTVAdult.isAdult(c)) : [];
    const favs = allowed.filter((c) => c.favorite).sort((a, b) => A1.nameKey(a) < A1.nameKey(b) ? -1 : 1);
    const live = allowed.filter((c) => c.type === 'live');
    const movies = allowed.filter((c) => c.type === 'movie');
    const series = allowed.filter((c) => c.type === 'series');
    const heroItem = hist[0] || null;
    let hero = heroItem ? heroItem.ch : (favs[0] || live.find((c) => c.logo) || allowed[0] || null);
    if (profile.kids) { const kid = allowed.find((c) => KIDS_RE.test((c.group || '') + ' ' + (c.name || ''))); if (kid) hero = kid; }
    const sAny = A1.stats();
    const maxGroup = Math.max(1, ...sAny.topGroups.slice(0, 10).map((g) => g.count));
    const onboardDone = !!db.settings.onboardingDone;
    let serieList = [];
    try {
      if (window.IPTVSeries && !(window.IPTVLite && window.IPTVLite.isLite())) {
        const allS = window.IPTVSeries.buildIndex().list;
        serieList = allS.filter((sr) => {
          for (const arr of sr.seasons.values()) for (const e of arr) if (allows(e.ch)) return true;
          return false;
        });
      }
    } catch (_) {}

    const taxOfRow = (window.IPTVEpg && window.IPTVEpg.taxonomy) ? window.IPTVEpg.taxonomy : null;
    const ROW_CAT = { noticias: 'Notícias', esportes: 'Esportes', filmes: 'Filmes', series: 'Séries', infantil: 'Infantil', documentarios: 'Documentários', musica: 'Música', religioso: 'Religião', variedades: 'Variedades' };
    const liteHome = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
    const pickForCat = (catName, lim) => {
      const out = [];
      for (let i = 0; i < allowed.length && out.length < lim; i++) {
        const c = allowed[i];
        if (taxOfRow.catOf(c).cat === catName) out.push(c);
      }
      return out;
    };
    const catRows = CATEGORY_ROWS.map((cat) => {
      if (liteHome && ['religioso', 'variedades', 'documentarios', 'musica'].includes(cat.key)) return '';
      let items;
      if (taxOfRow && ROW_CAT[cat.key]) items = pickForCat(ROW_CAT[cat.key], liteHome ? 12 : 60);
      else items = allowed.filter((c) => cat.re.test((c.group || '') + ' ' + (c.name || ''))).slice(0, liteHome ? 12 : 60);
      if (cat.key === 'filmes' && items.length < 4 && movies.length) return rowHtml(cat.title, movies, { key: cat.key, viewAll: { type: 'movie', title: cat.title } });
      if (cat.key === 'series') return '';
      if (profile.kids && cat.key !== 'infantil') return '';
      return rowHtml(cat.title, items, { key: cat.key });
    }).join('');

    view.innerHTML = `
      <div class="home" id="homeRoot">
        ${(!onboardDone || homeState.obStep === 1) ? `<div class="home-onboard" id="homeOnboard">
          <span class="ob-ico">${homeState.obStep === 0 ? '📺' : '🚀'}</span>
          <div style="flex:1;min-width:220px">
            <h3>${homeState.obStep === 0 ? 'Bem-vindo ao Lenny TV' : 'Tudo pronto para assistir'}</h3>
            <div class="small muted">${homeState.obStep === 0 ? 'Envie sua lista M3U/M3U8 ou use o catálogo público já incluído. Tudo fica salvo no seu navegador.' : 'Use a busca no topo, os perfis (Adulto, Infantil, Convidado), o Modo TV e o Player com tela estendida, Cast e PiP.'}</div>
            <div class="ob-steps"><span class="ob-dot on"></span><span class="ob-dot ${homeState.obStep === 1 ? 'on' : ''}"></span></div>
          </div>
          <div class="row">
            ${homeState.obStep === 0 ? `<button class="btn btn-primary btn-sm" id="obImport">Enviar minha lista M3U</button><button class="btn btn-sm" id="obCatalog">Usar catálogo embutido</button><button class="btn btn-sm btn-ghost" id="obSkip">Pular</button>` : `<button class="btn btn-primary btn-sm" id="obFinish">Começar a assistir</button><button class="btn btn-sm" id="obImport2">Enviar lista</button>`}
          </div>
        </div>` : ''}

        <div class="home-hero" id="homeHero">
          <div class="home-hero-content">
            ${hero ? `<div class="home-hero-logo">${hero.logo ? `<img src="${esc(hero.logo)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><span class="fb" style="display:none">${esc((hero.name || '?').charAt(0).toUpperCase())}</span>` : `<span class="fb">${esc((hero.name || '?').charAt(0).toUpperCase())}</span>`}</div>
            <div class="home-hero-text">
              <span class="home-kicker">${heroItem ? '▶ Continuar assistindo' : '★ Destaque de hoje'}</span>
              <h2>${esc(hero.name)}</h2>
              <div class="hero-meta">${esc(hero.group || 'Sem grupo')} · ${esc(A1.KIND_LABEL[hero.type] || hero.type)}${hero.source ? ' · ' + esc(hero.source) : ''}</div>
              <div class="hero-actions">
                <button class="btn btn-primary btn-hero" id="heroPlay">${A1.ICON.play} ${heroItem ? 'Continuar' : 'Assistir agora'}</button>
                <button class="btn btn-glass btn-hero" id="heroPlayer">${A1.ICON.tv} Abrir no Player</button>
                <button class="btn btn-glass btn-hero" id="heroFav">${A1.ICON.star} ${hero.favorite ? 'Favorito' : 'Favoritar'}</button>
              </div>
            </div>` : `<div class="home-hero-text"><span class="home-kicker">Lenny TV</span><h2>Nenhum canal ainda</h2><div class="hero-meta">Envie uma lista M3U/M3U8 para começar.</div><div class="hero-actions"><button class="btn btn-primary btn-hero" id="heroGoPlayer">${A1.ICON.upload} Abrir Player</button></div></div>`}
          </div>
        </div>

        <div class="home-quick">
          <button class="qcard" data-go="player"><span class="qico">▶</span><span><span class="qt">Abrir Player</span><br><span class="qs">Lista por grupos + TV</span></span></button>
          <button class="qcard" id="qFavs"><span class="qico">⭐</span><span><span class="qt">Favoritos</span><br><span class="qs">${fmtNum(favs.length)} canais</span></span></button>
          <button class="qcard" id="qHistory"><span class="qico">🕘</span><span><span class="qt">Histórico</span><br><span class="qs">${fmtNum(hist.length)} recentes</span></span></button>
          <button class="qcard" id="qTvMode"><span class="qico">📺</span><span><span class="qt">Modo TV</span><br><span class="qs">${db.settings.tvMode ? 'Ativado' : 'Interface 10 pés'}</span></span></button>
          <button class="qcard" data-go="config"><span class="qico">☁️</span><span><span class="qt">Nuvem / IA</span><br><span class="qs">Compartilhar e organizar</span></span></button>
        </div>

        <div id="homeRows">
          ${rowHtml('Continuar assistindo', hist, { key: 'continue', showProgress: true, always: false })}
          ${adultList.length ? `<div class="notice" style="border-color:rgba(255,77,109,.5);background:rgba(255,77,109,.12)"><strong>🔞 Adulto +18</strong> — seção separada, conteúdo restrito para maiores de 18 anos.</div>` + rowHtml('🔞 Adulto +18', adultList, { key: 'adult' }) : ''}
          ${rowHtml('Favoritos', favs, { key: 'favs', viewAll: { title: 'Favoritos' } })}
          ${profile.kids ? '' : rowHtml('Canais ao vivo', live, { key: 'live', viewAll: { type: 'live', title: 'Canais ao vivo' } })}
          ${profile.kids ? '' : rowHtml('Filmes', movies, { key: 'movies', viewAll: { type: 'movie', title: 'Filmes' } })}
          ${profile.kids ? '' : (serieList.length ? seriesRowHtml(serieList) : (window.IPTVLite && window.IPTVLite.isLite() ? '<section class="home-row" data-row="series"><div class="home-row-head"><h3>Séries</h3><span class="spacer"></span><button class="home-more" data-go="series">Abrir séries →</button></div></section>' : ''))}
          ${catRows}
          ${!allowed.length ? `<div class="card empty"><h4>Nenhum canal disponível</h4><div class="small">Vá em <strong>Player → Abrir M3U</strong> ou <strong>Fontes</strong> para importar sua lista.</div></div>` : ''}
        </div>

        <div class="home-stats" id="homeStats">
          <h3 class="home-section-title">📊 Visão geral do painel</h3>
          <div class="grid grid-4">
            <div class="card stat" style="--glow:rgba(255,111,97,.18);--icon-bg:rgba(255,111,97,.18);--icon-color:#e6d2ff"><div class="stat-head">Total de canais</div><div class="stat-value">${fmtNum(s.total)}</div><div class="stat-foot">${fmtNum(s.sources)} fontes · ${fmtNum(s.enabledSources)} ativas · ${fmtNum(s.playlists)} playlists</div></div>
            <div class="card stat" style="--glow:rgba(37,208,122,.16);--icon-bg:rgba(37,208,122,.16);--icon-color:#6ee7b7"><div class="stat-head">Canais online</div><div class="stat-value" style="color:#6ee7b7">${fmtNum(s.online)}</div><div class="stat-foot">Última checagem: ${A1.timeAgo(s.lastHealthCheck)}</div></div>
            <div class="card stat" style="--glow:rgba(255,93,115,.14);--icon-bg:rgba(255,93,115,.15);--icon-color:#ff8fa3"><div class="stat-head">Canais offline</div><div class="stat-value" style="color:#ff8fa3">${fmtNum(s.offline)}</div><div class="stat-foot">${fmtNum(s.unknown)} desconhecidos · ${fmtNum(s.blocked)} bloqueados</div></div>
            <div class="card stat" style="--glow:rgba(201,167,255,.14);--icon-bg:rgba(201,167,255,.14);--icon-color:#ddc8ff"><div class="stat-head">Playlists</div><div class="stat-value">${fmtNum(s.playlists)}</div><div class="stat-foot">${fmtNum(s.favorite)} favoritos</div></div>
          </div>
          <div class="grid grid-2">
            <div class="card"><h3 class="card-title">Canais por grupo <span class="spacer"></span><span class="small muted">top ${Math.min(10, s.topGroups.length)}</span></h3>
              ${s.topGroups.length ? `<div class="bars">${s.topGroups.slice(0, 10).map((g) => `<div class="bar-row" title="${esc(g.group)} — ${g.count} canais"><div class="bar-label">${esc(g.group)}</div><div class="bar-track"><div class="bar-fill" style="width:${Math.max(3, Math.round(g.count / maxGroup * 100))}%"></div></div><div class="bar-val">${fmtNum(g.count)}</div></div>`).join('')}</div>` : '<div class="empty small">Nenhum canal importado ainda.</div>'}
              <div class="row mt-16">${['live', 'movie', 'series', 'adult'].map((k) => `<span class="badge ${A1.KIND_BADGE[k]}">${A1.KIND_PLURAL[k]}: ${fmtNum(s.byType[k] || 0)}</span>`).join('')}</div>
            </div>
            <div class="card"><h3 class="card-title">Perfil ativo: ${esc(profile.avatar)} ${esc(profile.name)}</h3>
              <div class="small muted">${esc(profile.desc || '')}</div>
              <div class="row mt-12"><button class="btn btn-sm" id="homeSwitchProfile">Trocar perfil</button><button class="btn btn-sm" data-go="canais">Gerenciar canais</button><button class="btn btn-sm" data-go="dashboard">Dashboard completo</button></div>
            </div>
          </div>
        </div>
      </div>`;

    // Bindings
    view.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => A1.navigate(b.dataset.go));
    const playCh = (id) => { if (window.IPTVPlayer) window.IPTVPlayer.openChannel(id); };
    view.querySelectorAll('[data-play]').forEach((b) => b.onclick = () => playCh(b.dataset.play));
    const heroPlay = $('#heroPlay', view); if (heroPlay && hero) heroPlay.onclick = () => playCh(hero.id);
    const heroPlayer = $('#heroPlayer', view); if (heroPlayer && hero) heroPlayer.onclick = () => { if (window.IPTVPlayer) window.IPTVPlayer.openChannel(hero.id); };
    const heroFav = $('#heroFav', view); if (heroFav && hero) heroFav.onclick = () => { hero.favorite = !hero.favorite; (A1.saveSettingsOnly ? A1.saveSettingsOnly() : A1.save()); A1.toast(hero.favorite ? 'Adicionado aos favoritos' : 'Removido dos favoritos', 'ok', 1500); renderHome(view); };
    const hgp = $('#heroGoPlayer', view); if (hgp) hgp.onclick = () => A1.navigate('player');
    const qf = $('#qFavs', view); if (qf) qf.onclick = () => { Object.assign(A1.state.channels, { favoritesOnly: true, search: '', group: '', type: '', status: '', page: 1 }); A1.navigate('canais'); };
    const qh = $('#qHistory', view); if (qh) qh.onclick = () => { A1.navigate('player'); };
    const qt = $('#qTvMode', view); if (qt) qt.onclick = () => { A1.navigate('tv'); };
    const sp = $('#homeSwitchProfile', view); if (sp) sp.onclick = () => openProfilesModal();
    view.querySelectorAll('[data-more]').forEach((b) => b.onclick = () => { homeState.rowLimit += 18; renderHome(view); });
    view.querySelectorAll('[data-serie-open]').forEach((b) => b.onclick = () => { if (window.IPTVSeries) window.IPTVSeries.open(b.dataset.serieOpen); });
    view.querySelectorAll('[data-viewall]').forEach((b) => b.onclick = () => {
      const [type, group, title] = b.dataset.viewall.split('|');
      Object.assign(A1.state.channels, { search: group || (title === 'Favoritos' ? '' : ''), group: '', type: type || '', favoritesOnly: title === 'Favoritos', status: '', page: 1 });
      if (group) A1.state.channels.group = group;
      A1.navigate('canais');
    });
    // onboarding
    const obImport = $('#obImport', view) || $('#obImport2', view);
    if (obImport) obImport.onclick = () => { db.settings.onboardingDone = true; homeState.obStep = 0; (A1.saveSettingsOnly ? A1.saveSettingsOnly() : A1.save()); A1.navigate('player'); setTimeout(() => { const fi = $('#pvFile'); if (fi) fi.click(); }, 400); };
    const obCatalog = $('#obCatalog', view); if (obCatalog) obCatalog.onclick = () => { homeState.obStep = 1; renderHome(view); };
    const obSkip = $('#obSkip', view); if (obSkip) obSkip.onclick = () => { db.settings.onboardingDone = true; homeState.obStep = 0; (A1.saveSettingsOnly ? A1.saveSettingsOnly() : A1.save()); renderHome(view); };
    const obFinish = $('#obFinish', view); if (obFinish) obFinish.onclick = () => { db.settings.onboardingDone = true; homeState.obStep = 0; (A1.saveSettingsOnly ? A1.saveSettingsOnly() : A1.save()); renderHome(view); };
    refreshProfileChip();
    updateTvBadge();
  }

  // ---------- Perfis ----------
  function profileChipHtml() {
    const p = activeProfile();
    return `<span class="pav">${esc(p.avatar || '👤')}</span><span class="hide-mobile">${esc(p.name)}</span>`;
  }
  function refreshProfileChip() { const el = $('#profileChip'); if (el) el.innerHTML = profileChipHtml(); }
  async function switchProfile(id) {
    const profs = ensureProfiles();
    const target = profs.list.find((p) => p.id === id);
    if (!target) return false;
    if (target.pin) {
      const pin = await askPin(`Digite o PIN do perfil ${target.name}`, 'PIN do perfil');
      if (pin === null) return false;
      if (String(pin) !== String(target.pin)) { A().toast('PIN incorreto', 'err'); return false; }
    }
    profs.active = id;
    if (id !== 'adulto' && window.IPTVAdult) window.IPTVAdult.lockAdult();
    (A().saveSettingsOnly ? A().saveSettingsOnly() : A().save());
    refreshProfileChip();
    A().toast(`Perfil ativo: ${target.avatar} ${target.name}`, 'ok', 2000);
    if (A().state.route === 'home') renderHome($('#view'));
    return true;
  }
  function askPin(message, title) {
    return new Promise((resolve) => {
      A().openModal({
        title: title || 'PIN',
        body: `<div class="small muted mb-12">${esc(message)}</div><input class="input" id="pinInput" type="password" inputmode="numeric" maxlength="8" placeholder="PIN" autocomplete="off">`,
        footer: `<button class="btn" data-cancel>Cancelar</button><button class="btn btn-primary" data-ok>Confirmar</button>`,
        onMount(root, close) {
          const inp = root.querySelector('#pinInput'); setTimeout(() => inp.focus(), 50);
          const ok = () => { const v = inp.value; resolve(v); close(); };
          root.querySelector('[data-cancel]').onclick = () => { close(); resolve(null); };
          root.querySelector('[data-ok]').onclick = ok;
          inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
        },
        onClose() { resolve(null); },
      });
    });
  }
  function openProfilesModal() {
    const profs = ensureProfiles();
    A().openModal({
      title: 'Perfis de usuário',
      wide: true,
      body: `<div class="profile-grid" id="profileGrid">
        ${profs.list.map((p) => `<button class="profile-card ${p.id === profs.active ? 'active' : ''}" data-profile="${esc(p.id)}"><span class="pav">${esc(p.avatar)}</span><span class="pn">${esc(p.name)}${p.pin ? ' 🔒' : ''}</span><span class="pd">${esc(p.desc || '')}</span></button>`).join('')}
      </div>
      <div class="hr"></div>
      <div class="form-grid">
        <div class="field"><label>PIN do perfil selecionado (opcional)</label><input class="input" id="profPin" type="password" inputmode="numeric" maxlength="8" placeholder="Deixe vazio para não exigir PIN" value="${esc((profs.list.find((p) => p.id === profs.active) || {}).pin || '')}"></div>
        <div class="field"><label>PIN para conteúdo adulto (opcional)</label><input class="input" id="profAdultPin" type="password" inputmode="numeric" maxlength="8" placeholder="PIN para liberar canais adultos" value="${esc(profs.pinAdult || '')}"></div>
      </div>
      <div class="small muted mt-8">Perfis Infantil filtram apenas conteúdo infantil/ao vivo. Convidado não guarda histórico. PINs ficam salvos apenas neste navegador (proteção local, não é segurança forte).</div>`,
      footer: `<button class="btn" data-close>Fechar</button><button class="btn btn-primary" id="profSave">Salvar PINs</button>`,
      onMount(root, close) {
        root.querySelectorAll('[data-profile]').forEach((b) => b.onclick = async () => {
          const id = b.dataset.profile;
          const ok = await switchProfile(id);
          if (ok) { close(); if (A().state.route === 'home') renderHome($('#view')); }
        });
        root.querySelector('#profSave').onclick = () => {
          const cur = profs.list.find((p) => p.id === profs.active);
          if (cur) cur.pin = root.querySelector('#profPin').value.trim();
          profs.pinAdult = root.querySelector('#profAdultPin').value.trim();
          if (!profs.pinAdult && A().db.settings.adultUnlocked) A().db.settings.adultUnlocked = false;
          (A().saveSettingsOnly ? A().saveSettingsOnly() : A().save()); close(); A().toast('PINs salvos', 'ok');
        };
      },
    });
  }

  // ---------- Modo TV ----------
  function applyTvMode() {
    const liteTvM = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
    const on = !liteTvM && !!ensureProfiles() && !!A().db.settings.tvMode;
    document.body.classList.toggle('tv-mode', on);
    const b = $('#tvModeBtn'); if (b) { b.classList.toggle('on', on); b.title = on ? 'Sair do Modo TV' : 'Modo TV (interface para 10 pés)'; }
  }
  function toggleTvMode() {
    A().db.settings.tvMode = !A().db.settings.tvMode;
    (A().saveSettingsOnly ? A().saveSettingsOnly() : A().save()); applyTvMode();
    A().toast(A().db.settings.tvMode ? 'Modo TV ativado — use as setas e Enter' : 'Modo TV desativado', 'ok', 2000);
    updateTvBadge();
  }
  function updateTvBadge() {
    const on = !!A().db.settings.tvMode;
    const b = $('#tvModeBtn'); if (b) b.classList.toggle('on', on);
  }

  // ---------- Busca global ----------
  function globalSearch(q) {
    const A1 = A();
    const query = A1.normText(q.trim());
    if (!query) return [];
    const out = [];
    const serieKeys = new Set();
    // 1) séries (capa) que casam com o termo
    if (window.IPTVSeries) {
      try {
        const idx = window.IPTVSeries.buildIndex();
        for (const sr of idx.list) {
          if (!A1.normText(sr.name).includes(query) && !A1.normText(sr.group).includes(query)) continue;
          let ok = false;
          for (const arr of sr.seasons.values()) for (const e of arr) if (allows(e.ch)) { ok = true; break; }
          if (!ok) continue;
          serieKeys.add(sr.key);
          out.push({ kind: 'serie', serie: sr, score: A1.normText(sr.name).startsWith(query) ? 0 : 1 });
        }
      } catch (_) {}
    }
    for (const c of A1.db.channels) {
      if (!allows(c)) continue;
      if (!A1.searchKey(c).includes(query)) continue;
      const nk = A1.nameKey(c);
      const score = nk.startsWith(query) ? 0 : nk.includes(query) ? 1 : 2;
      out.push({ kind: 'ch', c, score });
    }
    out.sort((a, b) => a.score - b.score || ((a.c ? a.c.name : a.serie.name) < (b.c ? b.c.name : b.serie.name) ? -1 : 1));
    const series = out.filter((x) => x.kind === 'serie').slice(0, 5);
    const chans = out.filter((x) => x.kind === 'ch').slice(0, Math.max(0, 24 - series.length));
    return series.concat(chans);
  }
  function renderGlobalResults(q) {
    const box = $('#globalResults'); if (!box) return;
    const qq = q.trim();
    if (!qq) { box.classList.add('hidden'); box.innerHTML = ''; gsResults = []; return; }
    gsResults = globalSearch(qq);
    gsIndex = -1;
    if (!gsResults.length) {
      box.innerHTML = `<div class="gs-empty">Nenhum canal encontrado para “${esc(qq)}”.</div>`;
    } else {
      box.innerHTML = gsResults.map((it, i) => {
        if (it.kind === 'serie') {
          const sr = it.serie;
          return `<button class="gs-item" data-gs="${i}" tabindex="-1">${sr.logo ? `<img class="gs-logo" src="${esc(sr.logo)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><span class="gs-fb" style="display:none">${esc((sr.name || '?').charAt(0).toUpperCase())}</span>` : `<span class="gs-fb">${esc((sr.name || '?').charAt(0).toUpperCase())}</span>`}<span class="gs-meta"><span class="gs-name">${esc(sr.name)}</span><span class="gs-sub">Série · ${sr.seasonNumbers.length} temporada${sr.seasonNumbers.length > 1 ? 's' : ''} · ${sr.episodeCount} episódios</span></span><span class="badge badge-purple">Série</span></button>`;
        }
        const c = it.c;
        return `<button class="gs-item" data-gs="${i}" tabindex="-1">${c.logo ? `<img class="gs-logo" src="${esc(c.logo)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><span class="gs-fb" style="display:none">${esc((c.name || '?').charAt(0).toUpperCase())}</span>` : `<span class="gs-fb">${esc((c.name || '?').charAt(0).toUpperCase())}</span>`}<span class="gs-meta"><span class="gs-name">${esc(c.name)}</span><span class="gs-sub">${esc(c.group || '')} · ${esc(A().KIND_LABEL[c.type] || c.type)}</span></span></button>`;
      }).join('') +
        `<div class="gs-foot"><button class="btn btn-sm btn-ghost" id="gsSeeAll">Ver todos em Canais (${fmtNum(gsResults.length)}+)</button></div>`;
    }
    box.classList.remove('hidden');
    box.querySelectorAll('[data-gs]').forEach((b) => b.onclick = () => {
      const it = gsResults[Number(b.dataset.gs)];
      box.classList.add('hidden');
      if (!it) return;
      if (it.kind === 'serie') { if (window.IPTVSeries) window.IPTVSeries.open(it.serie.key); return; }
      if (it.c && window.IPTVPlayer) window.IPTVPlayer.openChannel(it.c.id);
    });
    const seeAll = $('#gsSeeAll', box); if (seeAll) seeAll.onclick = () => {
      box.classList.add('hidden');
      Object.assign(A().state.channels, { search: qq, group: '', type: '', sourceId: '', status: '', favoritesOnly: false, page: 1 });
      A().navigate('canais');
    };
  }
  function bindGlobalSearch() {
    const inp = $('#globalSearch'); const box = $('#globalResults');
    if (!inp) return;
    const mbtn = $('#mobileSearchBtn');
    if (mbtn) mbtn.onclick = () => {
      const wrap = inp.closest('.topbar-search');
      if (!wrap) return;
      const show = !wrap.classList.contains('mobile-show');
      wrap.classList.toggle('mobile-show', show);
      if (show) { inp.value = ''; box.classList.add('hidden'); setTimeout(() => inp.focus(), 50); }
    };
    inp.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => renderGlobalResults(inp.value), 140); });
    inp.addEventListener('focus', () => { if (inp.value.trim()) renderGlobalResults(inp.value); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { box.classList.add('hidden'); inp.blur(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!gsResults.length) return;
        gsIndex = (gsIndex + (e.key === 'ArrowDown' ? 1 : -1) + gsResults.length) % gsResults.length;
        box.querySelectorAll('[data-gs]').forEach((b, i) => b.classList.toggle('active', i === gsIndex));
        const el = box.querySelector(`[data-gs="${gsIndex}"]`); if (el) el.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (gsIndex >= 0 && gsResults[gsIndex]) {
          const it = gsResults[gsIndex]; box.classList.add('hidden');
          if (it.kind === 'serie') { if (window.IPTVSeries) window.IPTVSeries.open(it.serie.key); }
          else if (it.c && window.IPTVPlayer) window.IPTVPlayer.openChannel(it.c.id);
        }
        else if (inp.value.trim()) {
          box.classList.add('hidden');
          Object.assign(A().state.channels, { search: inp.value.trim(), group: '', type: '', sourceId: '', status: '', favoritesOnly: false, page: 1 });
          A().navigate('canais');
        }
      }
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.topbar-search')) box.classList.add('hidden'); });
  }

  // ---------- Navegação por teclado / controle remoto ----------
  function focusables() {
    return $$('#view .home-card, #view .qcard, #view .home-more, #view .btn, #view [data-go], #view .profile-card').filter((el) => el.offsetParent !== null && !el.disabled);
  }
  function spatialMove(e) {
    if (A().state.route !== 'home') return;
    const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (document.querySelector('#modalRoot .modal')) return;
    const dir = e.key;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(dir)) return;
    const els = focusables();
    if (!els.length) return;
    e.preventDefault();
    const cur = document.activeElement && els.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) { els[0].focus(); return; }
    const r = cur.getBoundingClientRect();
    let best = null, bestScore = Infinity;
    for (const el of els) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      const dx = (b.left + b.width / 2) - (r.left + r.width / 2);
      const dy = (b.top + b.height / 2) - (r.top + r.height / 2);
      let valid = false, primary = 0, secondary = 0;
      if (dir === 'ArrowRight') { valid = dx > 10; primary = dx; secondary = Math.abs(dy); }
      if (dir === 'ArrowLeft') { valid = dx < -10; primary = -dx; secondary = Math.abs(dy); }
      if (dir === 'ArrowDown') { valid = dy > 10; primary = dy; secondary = Math.abs(dx); }
      if (dir === 'ArrowUp') { valid = dy < -10; primary = -dy; secondary = Math.abs(dx); }
      if (!valid) continue;
      const score = primary + secondary * 2.2;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) { best.focus(); try { best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {} }
  }

  function init() {
    ensureProfiles();
    applyTvMode();
    bindGlobalSearch();
    const chip = $('#profileChip'); if (chip) chip.onclick = () => openProfilesModal();
    const tvb = $('#tvModeBtn'); if (tvb) tvb.onclick = () => toggleTvMode();
    document.addEventListener('keydown', spatialMove);
    document.addEventListener('iptv:playing', (e) => { if (e.detail && e.detail.id) recordHistory(e.detail.id); });
    refreshProfileChip();
  }

  window.IPTVHome = {
    render: renderHome, allows, visibleChannels, activeProfile, ensureProfiles, openProfilesModal, switchProfile,
    toggleTvMode, applyTvMode, refreshProfileChip, historyItems, recordHistory, globalSearch, askPin, profileChipHtml,
    _state: homeState,
  };
  function bootPremium() {
    const run = () => { try { init(); } catch (e) { console.error('premium init', e); } };
    let tries = 0;
    const wait = () => {
      if (window.__IPTV_READY__ && typeof window.__IPTV_READY__.then === 'function') { window.__IPTV_READY__.then(run, run); return; }
      if (tries++ > 200) { run(); return; }
      setTimeout(wait, 20);
    };
    wait();
  }
  bootPremium();
})();
