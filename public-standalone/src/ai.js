/* Assistente IA (opcional): chave do usuário fica só no localStorage.
 * Suporta OpenAI compatível e Gemini. Fallback local por heurística quando não há chave.
 */
(function () {
  'use strict';
  const A = () => window.IPTVApp;
  const esc = (s) => A().esc(s);
  const fmtNum = (n) => A().fmtNum(n);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const KEY = 'iptv-panel-ai-v1';

  const DEFAULTS = { provider: 'openai', apiKey: '', model: '', baseUrl: 'https://api.openai.com/v1' };
  function getCfg() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (_) { c = {}; }
    return Object.assign({}, DEFAULTS, c);
  }
  function setCfg(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (_) {} }
  function hasKey() { const c = getCfg(); return !!c.apiKey; }
  function modelFor(c) { return c.model || (c.provider === 'gemini' ? 'gemini-1.5-flash' : 'gpt-4o-mini'); }

  async function callAI(prompt, system) {
    const c = getCfg();
    if (!c.apiKey) { const e = new Error('Nenhuma chave de IA configurada. Cole sua chave em Configurações → Assistente IA.'); e.code = 'NOKEY'; throw e; }
    const sys = system || 'Você é um assistente especializado em listas IPTV. Responda em português do Brasil, de forma objetiva.';
    let url, init;
    if (c.provider === 'gemini') {
      const model = modelFor(c);
      url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(c.apiKey)}`;
      init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: sys + '\n\n' + prompt }] }], generationConfig: { temperature: 0.2 } }) };
    } else {
      const base = String(c.baseUrl || DEFAULTS.baseUrl).replace(/\/+$/, '');
      url = `${base}/chat/completions`;
      init = { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + c.apiKey }, body: JSON.stringify({ model: modelFor(c), temperature: 0.2, messages: [{ role: 'system', content: sys }, { role: 'user', content: prompt }] }) };
    }
    let res;
    try { res = await fetch(url, init); } catch (e) { throw new Error('Não foi possível conectar ao serviço de IA (rede/CORS). ' + (e.message || '')); }
    if (!res.ok) {
      let detail = '';
      try { const j = await res.json(); detail = (j.error && (j.error.message || j.error.status)) || ''; } catch (_) {}
      throw new Error(`Falha na API de IA (HTTP ${res.status})${detail ? ': ' + detail : ''}. Verifique a chave, o modelo e a URL.`);
    }
    let j;
    try { j = await res.json(); } catch (_) { throw new Error('Resposta inválida da IA.'); }
    let text = '';
    if (c.provider === 'gemini') {
      const parts = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
      text = Array.isArray(parts) ? parts.map((p) => p.text || '').join('') : '';
    } else {
      text = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
    }
    if (!text) throw new Error('A IA não retornou texto.');
    return String(text).trim();
  }

  // ---------- Heurísticas locais ----------
  const GROUP_RULES = [
    ['Esportes', /(esporte|sport|futebol|football|soccer|nba|ufc|luta|f1|motor|espn|band ?sport|premiere)/i],
    ['Notícias', /(not[ií]cia|news|jornal|cnn|bbc|globo ?news|record ?news|band ?news|info)/i],
    ['Filmes', /(filme|movie|cinema|lan[cç]amento|a[cç][aã]o|com[eé]dia|drama|terror|suspense|telecine)/i],
    ['Séries', /(s[eé]rie|series|temporada|novela|anime|dorama)/i],
    ['Infantil', /(infantil|kids|anima|desenho|cartoon|family|turma|peppa|masha|disney|nick|baby|crian[cç])/i],
    ['Documentários', /(document|docu|natureza|hist[oó]ria|ci[eê]ncia|discovery|history|animal)/i],
    ['Música', /(m[uú]sica|music|show|clipe|mtv|funk|sertanejo|gospel|r[aá]dio)/i],
    ['Religioso', /(relig|igreja|deus|jesus|crist[aã]o|cat[oó]lic|evang|gospel)/i],
  ];
  function heuristicGroup(name, group) {
    const t = (group || '') + ' ' + (name || '');
    for (const [g, re] of GROUP_RULES) if (re.test(t)) return g;
    return group || 'Variedades';
  }
  function cleanChannelName(name) {
    return String(name || '').replace(/\s*\((?:\d{3,4}p|HD|SD|FHD|UHD|4K|LIVE|BACKUP)\)\s*/gi, ' ').replace(/\s+[-–|]\s*(HD|SD|FHD|4K|UHD)\s*$/i, '').replace(/\s{2,}/g, ' ').trim() || String(name || '');
  }
  function heuristicOrganize(channels) {
    return channels.map((c) => {
      const group = heuristicGroup(c.name, c.group);
      const name = cleanChannelName(c.name);
      const type = /filme|movie|cinema/i.test(group) ? 'movie' : /s[eé]rie|anime|novela/i.test(group) ? 'series' : (c.type === 'live' ? 'live' : c.type);
      return { id: c.id, name, group, type, changed: name !== c.name || group !== c.group || type !== c.type };
    }).filter((p) => p.changed);
  }

  // ---------- Organizar lista ----------
  let org = { running: false, cancel: false };
  function openOrganizeModal() {
    const total = A().db.channels.filter((c) => c.type !== 'adult').length;
    const c = getCfg();
    A().openModal({
      title: 'Organizar minha lista com IA',
      wide: true,
      body: `
        <div class="stack" style="gap:12px">
          <div class="notice blue small">A IA classifica os canais em grupos (Esportes, Notícias, Filmes, Séries, Infantil, Documentários, Música, Religioso, Variedades), corrige nomes e ajusta o tipo. Sem chave de IA, usa as regras locais (heurística). Nada é aplicado sem sua revisão.</div>
          <div class="row">
            <span class="badge badge-purple">${fmtNum(total)} canais</span>
            <span class="badge ${hasKey() ? 'badge-green' : 'badge-gray'}">${hasKey() ? 'IA conectada (' + esc(c.provider) + ')' : 'Sem chave — modo local (heurística)'}</span>
            <span style="flex:1"></span>
            <label class="row small" style="gap:5px;cursor:pointer">Processar no máximo <select class="select" id="aiOrgLimit" style="width:auto;min-width:86px;padding:4px 26px 4px 8px;font-size:12px"><option value="200">200</option><option value="1000" selected>1.000</option><option value="5000">5.000</option><option value="0">Todos</option></select></label>
          </div>
          <div class="row">
            <button class="btn btn-primary" id="aiOrgStart">✨ Analisar e sugerir mudanças</button>
            <button class="btn btn-danger" id="aiOrgCancel" disabled>Cancelar</button>
          </div>
          <div id="aiOrgProgress" class="hidden">
            <div class="row-between mb-8"><strong id="aiOrgPhase">Analisando...</strong><span class="small muted" id="aiOrgCount"></span></div>
            <div class="progress"><div class="progress-bar" id="aiOrgBar"></div></div>
          </div>
          <div id="aiOrgResult"></div>
        </div>`,
      footer: `<button class="btn" data-close>Fechar</button><button class="btn btn-primary" id="aiOrgApply" disabled>Aplicar mudanças</button>`,
      onMount(root, close) {
        let proposals = [];
        const bar = (pct) => { const el = root.querySelector('#aiOrgBar'); if (el) el.style.width = pct + '%'; };
        root.querySelector('#aiOrgStart').onclick = async () => {
          if (org.running) return;
          org.running = true; org.cancel = false;
          proposals = [];
          const startBtn = root.querySelector('#aiOrgStart'); startBtn.disabled = true;
          root.querySelector('#aiOrgCancel').disabled = false;
          root.querySelector('#aiOrgProgress').classList.remove('hidden');
          root.querySelector('#aiOrgResult').innerHTML = '';
          root.querySelector('#aiOrgApply').disabled = true;
          const limit = Number(root.querySelector('#aiOrgLimit').value) || 0;
          const all = A().db.channels.filter((c) => c.type !== 'adult');
          const list = limit ? all.slice(0, limit) : all;
          const useAI = hasKey();
          const batchSize = useAI ? 40 : 500;
          try {
            if (!useAI) {
              root.querySelector('#aiOrgPhase').textContent = 'Aplicando regras locais (heurística)...';
              proposals = heuristicOrganize(list);
              bar(100);
              root.querySelector('#aiOrgCount').textContent = `${fmtNum(list.length)} canais analisados`;
            } else {
              for (let i = 0; i < list.length; i += batchSize) {
                if (org.cancel) break;
                const batch = list.slice(i, i + batchSize);
                root.querySelector('#aiOrgPhase').textContent = `Analisando com IA... lote ${Math.floor(i / batchSize) + 1} de ${Math.ceil(list.length / batchSize)}`;
                root.querySelector('#aiOrgCount').textContent = `${fmtNum(Math.min(list.length, i + batchSize))} de ${fmtNum(list.length)}`;
                bar(Math.round(Math.min(list.length, i + batchSize) / list.length * 100));
                const compact = batch.map((ch, idx) => `${idx}|${ch.name}|${ch.group}|${ch.type}`).join('\n');
                const prompt = `Organize estes canais de IPTV. Responda SOMENTE com um array JSON (sem markdown), cada item {"i": índice, "name": "nome corrigido curto", "group": "categoria", "type": "live|movie|series"}. Use os grupos: Esportes, Notícias, Filmes, Séries, Infantil, Documentários, Música, Religioso, Variedades. Só inclua itens que precisam mudar.\n\n${compact}`;
                try {
                  const text = await callAI(prompt);
                  const json = parseJsonArray(text);
                  for (const it of json) {
                    const ch = batch[Number(it.i)];
                    if (!ch) continue;
                    const name = String(it.name || ch.name).trim().slice(0, 300) || ch.name;
                    const group = String(it.group || ch.group).trim().slice(0, 120) || ch.group;
                    const type = ['live', 'movie', 'series'].includes(it.type) ? it.type : ch.type;
                    if (name !== ch.name || group !== ch.group || type !== ch.type) proposals.push({ id: ch.id, name, group, type, changed: true });
                  }
                } catch (e) {
                  root.querySelector('#aiOrgPhase').textContent = 'Erro: ' + (e.message || e);
                  A().toast('Falha na IA: ' + (e.message || e), 'err', 6000);
                  org.running = false; startBtn.disabled = false; root.querySelector('#aiOrgCancel').disabled = true;
                  return;
                }
                await new Promise((r) => setTimeout(r, 0));
              }
            }
            org.running = false; startBtn.disabled = false; root.querySelector('#aiOrgCancel').disabled = true;
            const modeLabel = useAI ? 'IA' : 'regras locais';
            root.querySelector('#aiOrgPhase').textContent = org.cancel ? 'Cancelado' : `Análise concluída (${modeLabel})`;
            if (!proposals.length) {
              root.querySelector('#aiOrgResult').innerHTML = `<div class="notice blue small">Nenhuma mudança sugerida — sua lista já está organizada. 🎉</div>`;
              return;
            }
            const rows = proposals.slice(0, 200).map((p) => {
              const ch = A().getChannel(p.id);
              return `<tr><td>${esc(ch ? ch.name : p.id)}</td><td><span class="badge badge-green">${esc(p.name)}</span></td><td><span class="badge badge-purple">${esc(p.group)}</span></td><td>${esc(A().KIND_LABEL[p.type] || p.type)}</td></tr>`;
            }).join('');
            root.querySelector('#aiOrgResult').innerHTML = `<div class="row-between mb-8"><strong>${fmtNum(proposals.length)} sugestões de mudança</strong><span class="small muted">${proposals.length > 200 ? 'mostrando as 200 primeiras' : 'revise antes de aplicar'}</span></div>
              <div class="ai-review"><table><thead><tr><th>Nome atual</th><th>Novo nome</th><th>Novo grupo</th><th>Novo tipo</th></tr></thead><tbody>${rows}</tbody></table></div>`;
            const apply = root.querySelector('#aiOrgApply');
            apply.disabled = false;
            apply.onclick = () => {
              let n = 0;
              for (const p of proposals) {
                const ch = A().getChannel(p.id);
                if (!ch) continue;
                ch.name = p.name; ch.group = p.group; ch.type = p.type; ch._q = undefined; ch._n = undefined; n++;
              }
              A().save(); A().refreshBadges();
              A().toast(`${fmtNum(n)} canais atualizados`, 'ok', 3000);
              close();
              if (A().state.route === 'canais') A().navigate('canais');
              if (A().state.route === 'home' && window.IPTVHome) window.IPTVHome.render($('#view'));
            };
          } catch (e) {
            org.running = false; startBtn.disabled = false;
            A().toast('Erro ao organizar: ' + (e.message || e), 'err', 5000);
          }
        };
        root.querySelector('#aiOrgCancel').onclick = () => { org.cancel = true; };
        root.querySelector('[data-close]').onclick = () => { org.cancel = true; close(); };
      },
    });
  }
  function parseJsonArray(text) {
    let t = String(text || '').trim();
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    const start = t.indexOf('['), end = t.lastIndexOf(']');
    if (start >= 0 && end > start) t = t.slice(start, end + 1);
    try { const j = JSON.parse(t); return Array.isArray(j) ? j : []; } catch (_) { return []; }
  }

  // ---------- Perguntar à IA ----------
  function localCandidates(q) {
    const A1 = A();
    const tokens = A1.normText(q).split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
    const res = [];
    for (const c of A1.db.channels) {
      if (c.type === 'adult') continue;
      const key = A1.searchKey(c);
      let score = 0;
      for (const t of tokens) if (key.includes(t)) score++;
      if (score > 0) res.push({ c, score });
    }
    res.sort((a, b) => b.score - a.score || (a.c.name < b.c.name ? -1 : 1));
    return res.slice(0, 40).map((x) => x.c);
  }
  function openAskModal() {
    const c = getCfg();
    A().openModal({
      title: 'Perguntar à IA',
      wide: true,
      body: `
        <div class="stack" style="gap:10px">
          <div class="small muted">Pergunte em linguagem natural sobre a sua lista. Enviamos à IA apenas os canais relevantes encontrados localmente (não enviamos sua lista inteira). ${hasKey() ? '' : 'Sem chave de IA, respondemos com a busca local.'}</div>
          <div class="row">
            <div class="search-wrap" style="flex:1"><input class="input" id="aiAskInput" placeholder="Ex.: quais canais de esporte eu tenho? me sugira um filme de ação..." autocomplete="off"></div>
            <button class="btn btn-primary" id="aiAskBtn">Perguntar</button>
          </div>
          <div class="row" id="aiAskSuggest">
            <span class="ai-chip" data-q="Quais canais de esporte eu tenho?">Quais canais de esporte eu tenho?</span>
            <span class="ai-chip" data-q="Me sugira um filme de ação da lista">Me sugira um filme de ação</span>
            <span class="ai-chip" data-q="Quais canais de notícias estão na lista?">Canais de notícias</span>
            <span class="ai-chip" data-q="Quais canais infantis eu tenho?">Canais infantis</span>
          </div>
          <div id="aiAskResult"></div>
        </div>`,
      footer: `<button class="btn" data-close>Fechar</button>`,
      onMount(root) {
        const input = root.querySelector('#aiAskInput'); const out = root.querySelector('#aiAskResult');
        const ask = async (q) => {
          q = String(q || '').trim(); if (!q) return;
          input.value = q;
          out.innerHTML = `<div class="row"><div class="spinner" style="width:20px;height:20px"></div> Pensando...</div>`;
          const cands = localCandidates(q);
          if (!hasKey()) {
            if (!cands.length) { out.innerHTML = `<div class="notice">Nenhum canal encontrado para “${esc(q)}”.</div>`; return; }
            out.innerHTML = `<div class="small muted mb-8">Busca local (sem IA): ${fmtNum(cands.length)} canais relevantes</div><div class="ai-answer">${cands.slice(0, 12).map((ch) => `• <strong>${esc(ch.name)}</strong> — ${esc(ch.group || '')} (${esc(A().KIND_LABEL[ch.type] || ch.type)})`).join('\n')}</div>`;
            return;
          }
          const ctx = cands.map((ch) => `${ch.name} | ${ch.group} | ${ch.type}`).join('\n') || '(nenhum canal corresponde diretamente à busca)';
          try {
            const answer = await callAI(`Pergunta do usuário: ${q}\n\nCanais relevantes da lista local (nome | grupo | tipo):\n${ctx}\n\nResponda em português, curto e direto, citando apenas canais desta lista.`);
            out.innerHTML = `<div class="ai-answer">${esc(answer)}</div>${cands.length ? `<div class="small muted mt-8">Baseado em ${fmtNum(cands.length)} canais encontrados localmente.</div>` : ''}`;
          } catch (e) {
            out.innerHTML = `<div class="notice">Não foi possível consultar a IA: ${esc(e.message || e)}</div>`;
          }
        };
        root.querySelector('#aiAskBtn').onclick = () => ask(input.value);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask(input.value); } });
        root.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => ask(b.dataset.q));
      },
    });
  }

  // ---------- Playlist: nome/descrição ----------
  function openPlaylistAI() {
    const pls = A().db.playlists || [];
    if (!pls.length) { A().toast('Crie uma playlist primeiro na aba Playlists.', 'info', 3000); return; }
    A().openModal({
      title: 'Gerar nome/descrição de playlist com IA',
      wide: true,
      body: `<div class="stack" style="gap:10px">
        <div class="field"><label>Playlist</label><select class="select" id="aiPlSel">${pls.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
        <button class="btn btn-primary" id="aiPlGen">✨ Gerar sugestão</button>
        <div id="aiPlOut"></div>
      </div>`,
      footer: `<button class="btn" data-close>Fechar</button>`,
      onMount(root) {
        root.querySelector('#aiPlGen').onclick = async () => {
          const pl = pls.find((p) => p.id === root.querySelector('#aiPlSel').value);
          if (!pl) return;
          const chans = A().filterChannelsForPlaylist(pl);
          const groups = [...new Set(chans.map((c) => c.group))].slice(0, 15).join(', ');
          const out = root.querySelector('#aiPlOut');
          out.innerHTML = `<div class="row"><div class="spinner" style="width:20px;height:20px"></div> Gerando...</div>`;
          let name = pl.name, desc = '';
          if (hasKey()) {
            try {
              const text = await callAI(`Crie um nome curto (máx 40 caracteres) e uma descrição (máx 180 caracteres) para uma playlist de IPTV com ${chans.length} canais. Grupos principais: ${groups}. Responda no formato: NOME: ...\nDESCRIÇÃO: ...`);
              const mn = /NOME:\s*(.+)/i.exec(text); const md = /DESCRI[ÇC][ÃA]O:\s*([\s\S]+)/i.exec(text);
              if (mn) name = mn[1].trim().slice(0, 60);
              if (md) desc = md[1].trim().slice(0, 220);
            } catch (e) { out.innerHTML = `<div class="notice">Falha na IA: ${esc(e.message || e)}</div>`; return; }
          } else {
            name = `${pl.name} — ${chans.length} canais`;
            desc = `Playlist com ${chans.length} canais em ${new Set(chans.map((c) => c.group)).size} grupos (${groups || 'sem grupos'}). Gerada localmente (sem IA).`;
          }
          out.innerHTML = `<div class="field"><label>Nome sugerido</label><input class="input" id="aiPlName" value="${esc(name)}"></div>
            <div class="field mt-8"><label>Descrição sugerida</label><textarea class="textarea" id="aiPlDesc">${esc(desc)}</textarea></div>
            <div class="row mt-8"><button class="btn btn-primary btn-sm" id="aiPlApply">Aplicar nome à playlist</button></div>`;
          root.querySelector('#aiPlApply').onclick = () => {
            pl.name = root.querySelector('#aiPlName').value.trim() || pl.name;
            pl.description = root.querySelector('#aiPlDesc').value.trim();
            A().save(); A().toast('Playlist atualizada', 'ok'); A().navigate('playlists');
          };
        };
      },
    });
  }

  // ---------- Card de configurações ----------
  function cardHtml() {
    const c = getCfg();
    return `<div class="card" id="aiCard">
      <h3 class="card-title">✨ Assistente IA <span class="ai-badge">opcional</span></h3>
      <div class="small muted mb-12">A IA é opcional e usa <strong>sua própria chave</strong>, salva apenas neste navegador (localStorage). Nada é enviado sem você acionar. Sem chave, as funções usam regras locais.</div>
      <div class="form-grid">
        <div class="field"><label>Provedor</label><select class="select" id="aiProvider"><option value="openai" ${c.provider === 'openai' ? 'selected' : ''}>OpenAI compatível</option><option value="gemini" ${c.provider === 'gemini' ? 'selected' : ''}>Google Gemini</option></select></div>
        <div class="field"><label>Modelo</label><input class="input" id="aiModel" value="${esc(c.model || '')}" placeholder="${c.provider === 'gemini' ? 'gemini-1.5-flash' : 'gpt-4o-mini'}"></div>
        <div class="field full"><label>Chave de API</label><input class="input" type="password" id="aiKey" value="${esc(c.apiKey || '')}" placeholder="Cole sua chave de API aqui (fica só neste navegador)" autocomplete="off"></div>
        <div class="field full" id="aiBaseRow" style="${c.provider === 'gemini' ? 'display:none' : ''}"><label>URL base (OpenAI compatível)</label><input class="input" id="aiBase" value="${esc(c.baseUrl || DEFAULTS.baseUrl)}" placeholder="https://api.openai.com/v1"></div>
      </div>
      <div class="row mt-12">
        <button class="btn btn-primary" id="aiSave">Salvar configuração</button>
        <button class="btn" id="aiOrgBtn">✨ Organizar minha lista com IA</button>
        <button class="btn" id="aiAskOpen">💬 Perguntar à IA</button>
        <button class="btn" id="aiPlBtn">📝 Nome/descrição de playlist</button>
        <button class="btn btn-ghost" id="aiClear">Remover chave</button>
      </div>
      <div class="small muted mt-12">Como obter a chave: <strong>OpenAI</strong> → platform.openai.com → API keys; <strong>Gemini</strong> → aistudio.google.com → Get API key. Você também pode apontar a URL base para qualquer servidor compatível com OpenAI (ex.: Ollama/LM Studio local).</div>
      <div class="row mt-8"><span class="badge ${hasKey() ? 'badge-green' : 'badge-gray'}" id="aiStatus">${hasKey() ? 'Chave configurada (' + esc(c.provider) + ')' : 'Sem chave — modo local (heurística)'}</span></div>
    </div>`;
  }
  function bindCard(root) {
    const g = (id) => { const el = $('#' + id, root); return el ? el.value : ''; };
    const prov = $('#aiProvider', root);
    if (prov) prov.onchange = () => { const row = $('#aiBaseRow', root); if (row) row.style.display = prov.value === 'gemini' ? 'none' : ''; };
    const save = $('#aiSave', root);
    if (save) save.onclick = () => {
      const cfg = { provider: g('aiProvider'), apiKey: g('aiKey').trim(), model: g('aiModel').trim(), baseUrl: g('aiBase').trim() || DEFAULTS.baseUrl };
      setCfg(cfg);
      A().toast(cfg.apiKey ? 'Configuração de IA salva' : 'Salvo (sem chave — modo local)', 'ok');
      const st = $('#aiStatus', root); if (st) { st.className = 'badge ' + (cfg.apiKey ? 'badge-green' : 'badge-gray'); st.textContent = cfg.apiKey ? 'Chave configurada (' + cfg.provider + ')' : 'Sem chave — modo local (heurística)'; }
    };
    const clr = $('#aiClear', root);
    if (clr) clr.onclick = () => { setCfg({ provider: 'openai', apiKey: '', model: '', baseUrl: DEFAULTS.baseUrl }); const k = $('#aiKey', root); if (k) k.value = ''; A().toast('Chave removida', 'ok'); const st = $('#aiStatus', root); if (st) { st.className = 'badge badge-gray'; st.textContent = 'Sem chave — modo local (heurística)'; } };
    const ob = $('#aiOrgBtn', root); if (ob) ob.onclick = openOrganizeModal;
    const ab = $('#aiAskOpen', root); if (ab) ab.onclick = openAskModal;
    const pb = $('#aiPlBtn', root); if (pb) pb.onclick = openPlaylistAI;
  }
  function appendToConfig(view) {
    const stack = view.querySelector('.stack');
    if (!stack || $('#aiCard', view)) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = cardHtml();
    const card = tmp.firstElementChild;
    const cloud = $('#cloudCard', view);
    if (cloud) cloud.parentNode.insertBefore(card, cloud.nextSibling); else stack.appendChild(card);
    bindCard(view);
  }

  window.IPTVAI = { getCfg, setCfg, hasKey, callAI, openOrganizeModal, openAskModal, openPlaylistAI, appendToConfig, heuristicOrganize, heuristicGroup, cleanChannelName, _parseJsonArray: parseJsonArray, _localCandidates: localCandidates };
})();
