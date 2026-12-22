/* Lenny TV — EPG (XMLTV / Xtream), metadados e taxonomia */
(function () {
  'use strict';
  const A = () => window.IPTVApp;
  const esc = (s) => A().esc(s);
  const fmtNum = (n) => A().fmtNum(n);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const norm = (s) => A().normText(s || '');

  // ======================= TAXONOMIA =======================
  const CANON = [
    { cat: 'Notícias', re: /(not[ií]cia|news|jornal|informa|cnn|bbc|globo ?news|record ?news|band ?news)/i },
    { cat: 'Esportes', re: /(esporte|sport|futebol|football|soccer|nba|ufc|luta|f1|motor|espn|premiere|olimp)/i },
    { cat: 'Filmes', re: /(filme|movie|cinema|lan[cç]amento|telecine|a[cç][aã]o|com[eé]dia|drama|terror|suspense|romance|fic[cç][aã]o|aventura|anima[cç][aã]o|policial|guerra|faroeste|document)/i },
    { cat: 'Séries', re: /(s[eé]rie|series|temporada|novela|anime|dorama|sitcom|miniss[eé]rie)/i },
    { cat: 'Infantil', re: /(infantil|kids|anima|desenho|cartoon|family|fam[ií]lia|turma|peppa|masha|disney|nick|baby|beb[eê]|crian[cç]|cartoonito)/i },
    { cat: 'Documentários', re: /(document|docu|natureza|hist[oó]ria|ci[eê]ncia|discovery|history|animal|geographic|explora)/i },
    { cat: 'Música', re: /(m[uú]sica|music|show|clipe|mtv|funk|sertanejo|gospel|r[aá]dio|concert|rock|pop|hits)/i },
    { cat: 'Religião', re: /(relig|igreja|deus|jesus|crist[aã]o|cat[oó]lic|evang|gospel|budis|islam|judai)/i },
    { cat: 'Adulto', re: /(adulto|adult|xxx|er[oó]tic|18\+|playboy|sexy)/i },
    { cat: 'Variedades', re: /(variedade|entretenimento|geral|general|lifestyle|estilo|cultura|viagem|culin[aá]ria|automotivo|cl[aá]ssic|com[eé]dia|policial|aberto|fechado|local|regional)/i },
  ];
  const GENRES = ['Ação', 'Comédia', 'Drama', 'Terror', 'Suspense', 'Romance', 'Ficção', 'Aventura', 'Animação', 'Documentário', 'Policial', 'Guerra', 'Faroeste', 'Musical', 'Fantasia', 'Infantil', 'Notícias', 'Esportes', 'Variedades'];
  const GENRE_RE = [
    ['Ação', /(a[cç][aã]o|action)/i], ['Comédia', /(com[eé]dia|comedy|sitcom)/i], ['Drama', /(drama)/i], ['Terror', /(terror|horror)/i],
    ['Suspense', /(suspense|thriller)/i], ['Romance', /(romance|rom[aá]ntic)/i], ['Ficção', /(fic[cç][aã]o|sci[- ]?fi|fantasia|fantasy)/i],
    ['Aventura', /(aventura|adventure)/i], ['Animação', /(anima[cç][aã]o|anime|cartoon|infantil|kids)/i], ['Documentário', /(document|docu)/i],
    ['Policial', /(policial|crime|detetive)/i], ['Guerra', /(guerra|war)/i], ['Faroeste', /(faroeste|western)/i], ['Musical', /(musical|m[uú]sica|music)/i],
    ['Notícias', /(not[ií]cia|news|jornal)/i], ['Esportes', /(esporte|sport|futebol|football)/i], ['Variedades', /(variedade|entretenimento|geral)/i],
  ];
  function parseGroupTokens(group) {
    return String(group || '').split(/\s*[|/\\\-–—:>»]\s*/).map((x) => x.trim()).filter(Boolean);
  }
  function genreFrom(text) {
    for (const [g, re] of GENRE_RE) if (re.test(text)) return g;
    return null;
  }
  function canonicalFor(group) {
    const raw = String(group || '').trim() || 'Sem grupo';
    const overrides = (A().db && A().db.settings && A().db.settings.taxonomy && A().db.settings.taxonomy.overrides) || {};
    const nk = norm(raw);
    if (overrides[nk]) { const v = String(overrides[nk]); const parts = v.split(' · '); return { cat: parts[0], sub: parts[1] || '', label: v }; }
    const tokens = parseGroupTokens(raw);
    let cat = null, sub = '';
    for (const t of tokens) {
      const hit = CANON.find((c) => c.re.test(t));
      if (hit) { cat = hit.cat; break; }
    }
    if (!cat) {
      // tenta gênero puro (ex.: "Ação" → Filmes · Ação)
      const g = genreFrom(raw);
      if (g && ['Ação', 'Comédia', 'Drama', 'Terror', 'Suspense', 'Romance', 'Ficção', 'Aventura', 'Animação', 'Documentário', 'Policial', 'Guerra', 'Faroeste', 'Musical'].includes(g)) { cat = 'Filmes'; sub = g; }
      else if (g === 'Notícias' || g === 'Esportes' || g === 'Variedades') { cat = g; }
      else cat = 'Variedades';
    }
    // subcategoria: tokens restantes ou gênero
    const rest = tokens.filter((t) => { const hit = CANON.find((c) => c.re.test(t)); return !hit; }).join(' ');
    if (!sub) {
      const g = genreFrom(rest || raw);
      if (g && (cat === 'Filmes' || cat === 'Séries')) sub = g;
      else if (rest) sub = rest.slice(0, 40);
      else if (cat === 'Filmes' || cat === 'Séries') sub = g || 'Outros';
    }
    if (cat === 'Filmes' && !sub) sub = 'Outros';
    if (cat === 'Séries' && !sub) sub = 'Outros';
    const label = sub && (cat === 'Filmes' || cat === 'Séries') ? `${cat} · ${sub}` : (cat === 'Variedades' && sub && norm(sub) !== norm(cat) ? `Variedades · ${sub}` : cat);
    return { cat, sub, label };
  }
  function catOf(ch) {
    if (ch && ch._cat) return ch._cat;
    const r = canonicalFor(ch ? ch.group : '');
    try { Object.defineProperty(ch, '_cat', { value: r, writable: true, enumerable: false, configurable: true }); } catch (_) {}
    return r;
  }
  function categoryCounts(channels) {
    const map = new Map();
    for (const c of channels) {
      const k = catOf(c).cat;
      map.set(k, (map.get(k) || 0) + 1);
    }
    return Array.from(map.entries()).map(([cat, count]) => ({ cat, count })).sort((a, b) => b.count - a.count || a.cat.localeCompare(b.cat));
  }
  function mappingPreview(channels) {
    const map = new Map();
    for (const c of channels) {
      const from = c.group || 'Sem grupo';
      const to = catOf(c).label;
      const k = from + ' → ' + to;
      if (!map.has(k)) map.set(k, { from, to, count: 0 });
      map.get(k).count++;
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }
  async function applyTaxonomy(channels, onProgress) {
    let n = 0;
    const CH = 2000;
    for (let i = 0; i < channels.length; i += CH) {
      const end = Math.min(channels.length, i + CH);
      for (let j = i; j < end; j++) {
        const c = channels[j];
        const label = catOf(c).label;
        if (c.group !== label) {
          if (c.groupOriginal === undefined) c.groupOriginal = c.group;
          c.group = label;
          c._cat = undefined; c._q = undefined;
          n++;
        }
      }
      if (onProgress) onProgress({ done: end, total: channels.length });
      await new Promise((r) => setTimeout(r, 0));
    }
    A().save();
    return n;
  }
  async function restoreOriginalGroups(channels, onProgress) {
    let n = 0;
    for (let i = 0; i < channels.length; i++) {
      const c = channels[i];
      if (c.groupOriginal !== undefined) { c.group = c.groupOriginal; c.groupOriginal = undefined; c._cat = undefined; c._q = undefined; n++; }
      if (i % 5000 === 0 && onProgress) { onProgress({ done: i, total: channels.length }); await new Promise((r) => setTimeout(r, 0)); }
    }
    A().save();
    return n;
  }

  // ======================= METADADOS =======================
  const COUNTRY = { br: ['Brasil', 'pt-BR'], pt: ['Portugal', 'pt'], us: ['Estados Unidos', 'en'], gb: ['Reino Unido', 'en'], uk: ['Reino Unido', 'en'], es: ['Espanha', 'es'], mx: ['México', 'es'], ar: ['Argentina', 'es'], cl: ['Chile', 'es'], co: ['Colômbia', 'es'], pe: ['Peru', 'es'], fr: ['França', 'fr'], de: ['Alemanha', 'de'], it: ['Itália', 'it'], ca: ['Canadá', 'en'], au: ['Austrália', 'en'], jp: ['Japão', 'ja'], kr: ['Coreia do Sul', 'ko'], cn: ['China', 'zh'], in: ['Índia', 'hi'], ru: ['Rússia', 'ru'], py: ['Paraguai', 'es'], uy: ['Uruguai', 'es'], bo: ['Bolívia', 'es'], ve: ['Venezuela', 'es'], ec: ['Equador', 'es'], nl: ['Países Baixos', 'nl'], be: ['Bélgica', 'fr'], ch: ['Suíça', 'de'], at: ['Áustria', 'de'], se: ['Suécia', 'sv'], no: ['Noruega', 'no'], dk: ['Dinamarca', 'da'], fi: ['Finlândia', 'fi'], pl: ['Polônia', 'pl'], tr: ['Turquia', 'tr'], gr: ['Grécia', 'el'], za: ['África do Sul', 'en'], ng: ['Nigéria', 'en'], eg: ['Egito', 'ar'], ma: ['Marrocos', 'ar'], il: ['Israel', 'he'], sa: ['Arábia Saudita', 'ar'], ae: ['Emirados Árabes', 'ar'], id: ['Indonésia', 'id'], ph: ['Filipinas', 'en'], th: ['Tailândia', 'th'], vn: ['Vietnã', 'vi'], ie: ['Irlanda', 'en'], cz: ['Chéquia', 'cs'], hu: ['Hungria', 'hu'], ro: ['Romênia', 'ro'], ua: ['Ucrânia', 'uk'], nz: ['Nova Zelândia', 'en'] };
  function inferQuality(ch) {
    const t = (ch.name || '') + ' ' + (ch.group || '') + ' ' + (ch.url || '');
    if (/(\b4k\b|\buhd\b|2160p?|3840)/i.test(t)) return { q: '4K', cls: 'badge-amber' };
    if (/(\bfhd\b|1080[pi]?|full ?hd)/i.test(t)) return { q: 'FHD', cls: 'badge-purple' };
    if (/(\bhd\b|720p?|1280)/i.test(t)) return { q: 'HD', cls: 'badge-blue' };
    if (/(\bsd\b|480p?|360p?|576p?)/i.test(t)) return { q: 'SD', cls: 'badge-gray' };
    return null;
  }
  function inferCountry(ch) {
    const tid = String(ch.tvgId || '');
    const m = /\.([a-z]{2})(?:@|$)/i.exec(tid) || /\.([a-z]{2})$/i.exec(tid);
    if (m && COUNTRY[m[1].toLowerCase()]) return { code: m[1].toLowerCase(), name: COUNTRY[m[1].toLowerCase()][0], lang: COUNTRY[m[1].toLowerCase()][1] };
    const nm = /\(([A-Za-z]{2})\)\s*$/.exec(ch.name || '');
    if (nm && COUNTRY[nm[1].toLowerCase()]) return { code: nm[1].toLowerCase(), name: COUNTRY[nm[1].toLowerCase()][0], lang: COUNTRY[nm[1].toLowerCase()][1] };
    const g = String(ch.group || '');
    const gm = /\(([A-Za-z]{2})\)|\b(BR|PT|US|UK|ES|MX|AR)\b/.exec(g);
    if (gm) { const c = (gm[1] || gm[2]).toLowerCase(); if (COUNTRY[c]) return { code: c, name: COUNTRY[c][0], lang: COUNTRY[c][1] }; }
    return null;
  }
  function inferYear(ch) {
    const m = /\((\d{4})\)/.exec(ch.name || '');
    return m ? parseInt(m[1], 10) : null;
  }
  function inferDuration(ch) {
    const t = ch.name || '';
    let m = /(\d{1,2})\s*h\s*(\d{1,2})\s*(?:min)?/i.exec(t);
    if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    m = /(\d{2,3})\s*(?:min|m)\b/i.exec(t);
    if (m) return parseInt(m[1], 10);
    return null;
  }
  function metaFor(ch) {
    if (!ch) return {};
    if (ch._meta) return ch._meta;
    const quality = inferQuality(ch);
    const country = inferCountry(ch);
    const year = inferYear(ch);
    const duration = inferDuration(ch);
    const cat = catOf(ch);
    const m = { quality, country, year, duration, cat: cat.cat, sub: cat.sub, label: cat.label, genre: cat.cat === 'Filmes' || cat.cat === 'Séries' ? cat.sub : (cat.cat === 'Esportes' ? 'Esportes' : cat.cat === 'Notícias' ? 'Notícias' : null) };
    try { Object.defineProperty(ch, '_meta', { value: m, writable: true, enumerable: false, configurable: true }); } catch (_) {}
    return m;
  }
  function metaBadgesHtml(ch) {
    const m = metaFor(ch);
    const out = [];
    if (m.quality) out.push(`<span class="badge ${m.quality.cls}" title="Qualidade inferida">${m.quality.q}</span>`);
    if (m.country) out.push(`<span class="badge badge-gray" title="País/idioma">${esc(m.country.name)}${m.country.lang ? ' · ' + esc(m.country.lang) : ''}</span>`);
    if (m.year) out.push(`<span class="badge badge-gray">${m.year}</span>`);
    if (m.duration) out.push(`<span class="badge badge-gray">${m.duration} min</span>`);
    if (m.cat) out.push(`<span class="badge badge-purple">${esc(m.label)}</span>`);
    if (ch.tvgId) out.push(`<span class="badge badge-gray" title="tvg-id">${esc(ch.tvgId)}</span>`);
    return out.join(' ');
  }

  // ======================= EPG =======================
  const E = { meta: null, map: new Map(), names: new Map(), loading: false, updatedAt: 0, timer: null };

  function parseXmltvDate(s) {
    const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4})?/.exec(String(s || '').trim());
    if (!m) { const d = Date.parse(s); return isNaN(d) ? 0 : d; }
    const [_, y, mo, d, h, mi, se, tz] = m;
    let ms = Date.UTC(+y, +mo - 1, +d, +h, +mi, +(se || 0));
    if (tz) { const sign = tz[0] === '-' ? -1 : 1; const hh = +tz.slice(1, 3), mm = +tz.slice(3, 5); ms -= sign * (hh * 60 + mm) * 60000; }
    return ms;
  }
  function unescapeXml(s) { return String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&').trim(); }
  function parseXmltv(text) {
    const str = String(text || '');
    const channels = {};
    const chRe = /<channel\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/channel>/gi;
    let m;
    while ((m = chRe.exec(str))) {
      const names = [];
      const dnRe = /<display-name[^>]*>([\s\S]*?)<\/display-name>/gi;
      let d;
      while ((d = dnRe.exec(m[2]))) names.push(unescapeXml(d[1].replace(/<[^>]+>/g, '')));
      channels[m[1]] = names;
    }
    const progs = new Map();
    const pRe = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/gi;
    while ((m = pRe.exec(str))) {
      const attrs = m[1], body = m[2];
      const getA = (n) => { const r = new RegExp('\\b' + n + '="([^"]*)"', 'i').exec(attrs); return r ? r[1] : ''; };
      const channel = getA('channel'); const start = parseXmltvDate(getA('start')); const stop = parseXmltvDate(getA('stop'));
      if (!channel || !start || !stop || stop <= start) continue;
      const getT = (tag) => { const r = new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)<\\/' + tag + '>', 'i').exec(body); return r ? unescapeXml(r[1].replace(/<[^>]+>/g, ' ')) : ''; };
      const title = getT('title') || 'Sem título';
      const desc = getT('desc') || getT('sub-title') || '';
      const cat = getT('category') || '';
      let icon = ''; const ic = /<icon\b[^>]*\bsrc="([^"]+)"/i.exec(body); if (ic) icon = ic[1];
      const epm = /<episode-num[^>]*system="(?:xmltv_ns|onscreen)"[^>]*>([\s\S]*?)<\/episode-num>/i.exec(body);
      let ep = ''; if (epm) { const raw = epm[1].replace(/<[^>]+>/g, '').trim(); const p = raw.split(/[.\/]/).map((x) => parseInt(x, 10)); if (raw.includes('/')) ep = raw; else if (p.length >= 2) ep = `T${(isNaN(p[0]) ? 0 : p[0]) + 1} E${(isNaN(p[1]) ? 0 : p[1]) + 1}`; else ep = raw; }
      if (!progs.has(channel)) progs.set(channel, []);
      progs.get(channel).push([start, stop, title.slice(0, 160), desc.slice(0, 400), cat.slice(0, 60), icon.slice(0, 300), ep.slice(0, 20)]);
    }
    for (const arr of progs.values()) { arr.sort((a, b) => a[0] - b[0]); if (arr.length > 600) arr.length = 600; }
    return { channels, programmes: progs };
  }
  function parseXtreamDate(s) {
    if (!s) return 0;
    const d = new Date(String(s).replace(' ', 'T'));
    return isNaN(d.getTime()) ? 0 : d.getTime();
  }
  function xtreamStreamId(url) {
    const m = /\/live\/[^/]+\/[^/]+\/(\d+)(?:\.\w+)?(?:\?|$)/i.exec(String(url || ''));
    if (m) return m[1];
    const m2 = /\/live\/[^/]+\/[^/]+\/(\d+)\.(?:ts|m3u8)/i.exec(String(url || ''));
    return m2 ? m2[1] : null;
  }
  function resolveKey(ch) {
    const tid = String(ch.tvgId || '').trim();
    if (tid && E.map.has(tid)) return tid;
    const tn = norm(ch.tvgId || ''); if (tn && E.map.has(tn)) return tn;
    const nn = norm(ch.name); if (E.names.has(nn)) return E.names.get(nn);
    const tnm = norm(ch.tvgName || ''); if (tnm && E.names.has(tnm)) return E.names.get(tnm);
    return null;
  }
  function progFor(ch, at) {
    const key = resolveKey(ch);
    if (!key) return null;
    const arr = E.map.get(key);
    if (!arr || !arr.length) return null;
    at = at || Date.now();
    let now = null, next = null;
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      if (p[0] <= at && p[1] > at) { now = p; next = arr[i + 1] || null; break; }
      if (p[0] > at) { next = p; break; }
    }
    return { key, now, next, count: arr.length };
  }
  function fmtHM(ms) { try { return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); } catch (_) { return ''; } }

  async function epgPutMany(entries, onProgress) {
    const A1 = A();
    const keys = Object.keys(entries);
    for (let i = 0; i < keys.length; i += 200) {
      const batch = keys.slice(i, i + 200);
      await new Promise((res, rej) => {
        A1.openIdb().then((d) => {
          if (!d) return rej(new Error('IndexedDB indisponível'));
          let tx;
          try { tx = d.transaction('epg', 'readwrite'); } catch (e) { return rej(e); }
          const st = tx.objectStore('epg');
          for (const k of batch) st.put({ n: entries[k].n || k, p: entries[k].p || entries[k] }, k);
          tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('abort'));
        }).catch(rej);
      });
      if (onProgress) onProgress({ done: Math.min(keys.length, i + 200), total: keys.length });
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  async function saveEpgMeta(meta) {
    const A1 = A();
    try { await A1.idbSet('epgmeta', meta); } catch (_) {}
    try { localStorage.setItem('iptv-epg-meta-v1', JSON.stringify(meta)); } catch (_) {}
    E.meta = meta; E.updatedAt = meta.updatedAt || Date.now();
  }
  async function loadEpg() {
    const A1 = A();
    E.map = new Map(); E.names = new Map();
    let meta = null;
    try { meta = await A1.idbGet('epgmeta'); } catch (_) {}
    if (!meta) { try { meta = JSON.parse(localStorage.getItem('iptv-epg-meta-v1') || 'null'); } catch (_) {} }
    E.meta = meta || null; E.updatedAt = meta ? (meta.updatedAt || 0) : 0;
    try {
      const all = await new Promise((res, rej) => {
        A1.openIdb().then((d) => {
          if (!d) return res([]);
          let tx; try { tx = d.transaction('epg', 'readonly'); } catch (e) { return rej(e); }
          const st = tx.objectStore('epg'); const out = [];
          const rq = st.openCursor();
          rq.onsuccess = () => { const c = rq.result; if (c) { out.push([c.key, c.value]); c.continue(); } else res(out); };
          rq.onerror = () => rej(rq.error);
        }).catch(rej);
      });
      for (const [k, v] of all) {
        if (!v) continue;
        E.map.set(k, v.p || []);
        if (v.n) E.names.set(norm(v.n), k);
      }
    } catch (_) {}
    refreshPlayerEpg();
    return E.meta;
  }
  function storeFromXmltv(parsed) {
    const entries = {};
    const nameByKey = {};
    for (const [cid, names] of Object.entries(parsed.channels || {})) {
      nameByKey[cid] = names && names[0] ? names[0] : cid;
      for (const n of names || []) E.names.set(norm(n), cid);
      E.names.set(norm(cid), cid);
    }
    for (const [cid, progs] of parsed.programmes) {
      entries[cid] = { n: nameByKey[cid] || cid, p: progs };
    }
    return entries;
  }
  async function importXmltvText(text, source, onProgress) {
    const parsed = parseXmltv(text);
    const entries = storeFromXmltv(parsed);
    const keys = Object.keys(entries);
    if (!keys.length) throw new Error('Nenhum programa encontrado no XMLTV (verifique o arquivo).');
    // limpa EPG anterior (mapa em memória + store) para não misturar fontes
    try { await new Promise((res) => { A().openIdb().then((d) => { if (!d) return res(); const tx = d.transaction('epg', 'readwrite'); tx.objectStore('epg').clear(); tx.oncomplete = () => res(); tx.onerror = () => res(); }).catch(() => res()); }); } catch (_) {}
    E.map = new Map(); E.names = new Map();
    for (const [k, v] of Object.entries(entries)) { E.map.set(k, v.p); E.names.set(norm(v.n), k); E.names.set(norm(k), k); }
    await epgPutMany(entries, onProgress);
    const meta = { source: source || 'XMLTV', updatedAt: Date.now(), channels: keys.length, programmes: keys.reduce((n, k) => n + entries[k].p.length, 0), kind: 'xmltv' };
    await saveEpgMeta(meta);
    refreshPlayerEpg();
    return meta;
  }
  async function fetchXmltv(url, onProgress) {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 60000);
    try {
      const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status + ' ao baixar XMLTV');
      const isGz = /\.gz(\?|$)/i.test(url);
      let text;
      if (isGz) {
        if (typeof DecompressionStream !== 'function') throw new Error('Arquivo .gz requer navegador com DecompressionStream — descompacte e envie o .xml.');
        const buf = await res.arrayBuffer();
        const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
        text = await new Response(stream).text();
      } else text = await res.text();
      return await importXmltvText(text, url, onProgress);
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('Tempo esgotado ao baixar o EPG.');
      if (e instanceof TypeError) throw new Error('Não foi possível acessar a URL do EPG (CORS/rede). Baixe o arquivo XMLTV e envie pelo botão de upload.');
      throw e;
    } finally { clearTimeout(t); }
  }
  async function importXtreamEpg(xtreamUrl, opts = {}) {
    const P = window.IPTVParsers;
    const info = P.parseXtreamUrl(xtreamUrl);
    if (!info) throw new Error('URL Xtream inválida.');
    const A1 = A();
    // canais desta fonte (ou todos) com stream id
    const targets = [];
    for (const c of A1.db.channels) {
      const sid = xtreamStreamId(c.url);
      if (sid) targets.push({ c, sid });
    }
    if (!targets.length) throw new Error('Nenhum canal com stream id Xtream (/live/user/pass/ID) encontrado.');
    const bySid = new Map();
    for (const t of targets) { if (!bySid.has(t.sid)) bySid.set(t.sid, []); bySid.get(t.sid).push(t.c); }
    const sids = Array.from(bySid.keys());
    const api = `${info.origin}/player_api.php?username=${encodeURIComponent(info.username)}&password=${encodeURIComponent(info.password)}`;
    let done = 0, totalProgs = 0; const entries = {}; const conc = 6;
    const timeoutMs = opts.timeoutMs || 15000;
    const worker = async () => {
      while (true) {
        const i = idx++;
        if (i >= sids.length) return;
        const sid = sids[i];
        const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
          const res = await fetch(`${api}&action=get_simple_data_table&stream_id=${encodeURIComponent(sid)}`, { signal: ctrl.signal, cache: 'no-store' });
          if (res.ok) {
            const j = await res.json();
            const list = (j && j.epg_listings) || [];
            const progs = [];
            for (const p of list) {
              let title = p.title || ''; try { if (p.base64 === 1 || p.base64 === '1') title = decodeURIComponent(escape(atob(title))); } catch (_) {}
              let desc = p.description || ''; try { if (p.base64 === 1 || p.base64 === '1') desc = decodeURIComponent(escape(atob(desc))); } catch (_) {}
              const start = parseXtreamDate(p.start_timestamp ? new Date(p.start_timestamp * 1000) : p.start); const stop = parseXtreamDate(p.stop_timestamp ? new Date(p.stop_timestamp * 1000) : p.stop);
              if (!start || !stop || stop <= start) continue;
              progs.push([start, stop, String(title).slice(0, 160), String(desc).slice(0, 400), '', p.channel_icon || '', '']);
            }
            progs.sort((a, b) => a[0] - b[0]);
            if (progs.length) {
              for (const c of bySid.get(sid)) {
                const key = (c.tvgId && String(c.tvgId).trim()) || ('x' + sid);
                entries[key] = { n: c.name, p: progs };
                E.map.set(key, progs); E.names.set(norm(c.name), key);
                totalProgs += progs.length;
              }
            }
          }
        } catch (_) {} finally { clearTimeout(tm); }
        done++;
        if (opts.onProgress) opts.onProgress({ done, total: sids.length });
        await new Promise((r) => setTimeout(r, 0));
      }
    };
    let idx = 0;
    const workers = []; for (let k = 0; k < Math.min(conc, sids.length); k++) workers.push(worker());
    await Promise.all(workers);
    const keys = Object.keys(entries);
    if (!keys.length) throw new Error('O servidor Xtream não retornou programação (verifique se o EPG está habilitado no servidor).');
    try { await new Promise((res) => { A1.openIdb().then((d) => { if (!d) return res(); const tx = d.transaction('epg', 'readwrite'); tx.objectStore('epg').clear(); tx.oncomplete = () => res(); tx.onerror = () => res(); }).catch(() => res()); }); } catch (_) {}
    await epgPutMany(entries, opts.onProgress);
    const meta = { source: 'Xtream · ' + info.origin, updatedAt: Date.now(), channels: keys.length, programmes: totalProgs, kind: 'xtream' };
    await saveEpgMeta(meta);
    refreshPlayerEpg();
    return meta;
  }
  function epgStatus() {
    const meta = E.meta;
    let channelsWith = 0;
    if (E.map.size) {
      const seen = new Set();
      for (const c of A().db.channels) { const k = resolveKey(c); if (k) seen.add(k); }
      channelsWith = seen.size;
    }
    return { meta, updatedAt: meta ? meta.updatedAt : null, channelsWithEpg: channelsWith, channelsInGuide: E.map.size, programmes: meta ? meta.programmes : 0 };
  }

  // ======================= UI: Player EPG =======================
  function updateNowPlayingEpg() {
    const ch = window.IPTVPlayer && window.IPTVPlayer._state ? A().getChannel(window.IPTVPlayer._state.currentId) : null;
    const nowEl = $('#pvEpgNow'), nextEl = $('#pvEpgNext'), barEl = $('#pvEpgBar');
    if (!nowEl) return;
    if (!ch || !E.map.size) { nowEl.textContent = E.map.size ? 'EPG: sem programação para este canal' : 'EPG não carregado'; if (nextEl) nextEl.textContent = ''; if (barEl) barEl.style.width = '0%'; return; }
    const r = progFor(ch);
    if (!r || (!r.now && !r.next)) { nowEl.textContent = 'EPG: sem programação para este canal'; if (nextEl) nextEl.textContent = ''; if (barEl) barEl.style.width = '0%'; return; }
    const at = Date.now();
    if (r.now) {
      const pct = Math.max(0, Math.min(100, Math.round((at - r.now[0]) / (r.now[1] - r.now[0]) * 100)));
      nowEl.innerHTML = `<strong>Agora:</strong> ${esc(r.now[2])} <span class="muted">(${fmtHM(r.now[0])}–${fmtHM(r.now[1])})</span>`;
      if (barEl) barEl.style.width = pct + '%';
    } else { nowEl.textContent = 'Agora: —'; if (barEl) barEl.style.width = '0%'; }
    if (nextEl) nextEl.textContent = r.next ? `A seguir: ${r.next[2]} às ${fmtHM(r.next[0])}` : 'Sem próximo programa';
  }
  function refreshPlayerEpg() { try { updateNowPlayingEpg(); } catch (_) {} }
  function startEpgTicker() {
    if (E.timer) clearInterval(E.timer);
    E.timer = setInterval(() => { try { updateNowPlayingEpg(); const p = $('#pvGroups'); if (p && window.IPTVPlayer && window.IPTVPlayer._state.mounted) window.IPTVPlayer.renderSide && window.IPTVPlayer.renderSide(true); } catch (_) {} }, 30000);
  }
  function openGuide() {
    const channels = A().db.channels.filter((c) => c.type !== 'adult' && resolveKey(c));
    const at = Date.now();
    const rows = channels.slice(0, 400).map((c) => {
      const r = progFor(c, at);
      if (!r) return '';
      const pct = r.now ? Math.max(0, Math.min(100, Math.round((at - r.now[0]) / (r.now[1] - r.now[0]) * 100))) : 0;
      return `<div class="epg-row" data-epg-ch="${esc(c.id)}">
        <div class="epg-ch"><strong>${esc(c.name)}</strong><span class="small muted">${esc(c.group || '')}</span></div>
        <div class="epg-prog"><div class="epg-now">${r.now ? esc(r.now[2]) : '—'} <span class="muted small">${r.now ? fmtHM(r.now[0]) + '–' + fmtHM(r.now[1]) : ''}</span></div>
          <div class="epg-bar"><i style="width:${pct}%"></i></div>
          <div class="small muted">${r.next ? 'A seguir: ' + esc(r.next[2]) + ' às ' + fmtHM(r.next[0]) : ''}</div></div>
        <button class="btn btn-sm btn-primary" data-epg-play="${esc(c.id)}">▶</button>
      </div>`;
    }).filter(Boolean).join('');
    A().openModal({
      title: 'Guia EPG — agora e a seguir',
      wide: true,
      body: `<div class="stack" style="gap:10px">
        <div class="row-between"><div class="small muted">${E.meta ? `EPG de ${esc(E.meta.source || '')} · atualizado ${new Date(E.meta.updatedAt).toLocaleString('pt-BR')} · ${fmtNum(E.meta.channels || 0)} canais · ${fmtNum(E.meta.programmes || 0)} programas` : 'Nenhum EPG carregado.'}</div><button class="btn btn-sm" id="epgGuideRefresh">Atualizar EPG</button></div>
        <div class="search-wrap"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input class="input" id="epgGuideSearch" placeholder="Buscar canal no guia..." autocomplete="off"></div>
        <div class="epg-list" id="epgGuideList">${rows || '<div class="empty small">Nenhum canal com EPG. Importe XMLTV ou Xtream em Configurações → Guia EPG (XMLTV / Xtream).</div>'}</div>
      </div>`,
      footer: `<button class="btn" data-close>Fechar</button>`,
      onMount(root, close) {
        root.querySelector('#epgGuideRefresh').onclick = () => { close(); openEpgImportModal(); };
        const inp = root.querySelector('#epgGuideSearch');
        inp.oninput = () => { const q = norm(inp.value); root.querySelectorAll('.epg-row').forEach((r) => { r.style.display = !q || norm(r.textContent).includes(q) ? '' : 'none'; }); };
        root.querySelectorAll('[data-epg-play]').forEach((b) => b.onclick = () => { close(); if (window.IPTVPlayer) window.IPTVPlayer.openChannel(b.dataset.epgPlay); });
      },
    });
  }
  function openEpgImportModal() {
    const st = epgStatus();
    A().openModal({
      title: 'Guia EPG (XMLTV / Xtream)',
      wide: true,
      body: `<div class="stack" style="gap:12px">
        <div class="small muted">Importe um arquivo <strong>XMLTV</strong> (.xml ou .xml.gz) ou a URL do EPG (XMLTV ou Xtream <span class="mono">get.php</span>/<span class="mono">player_api.php</span>). O EPG é guardado no navegador (IndexedDB) e associado aos canais por <span class="mono">tvg-id</span>, nome ou <span class="mono">tvg-name</span>.</div>
        <div class="row"><input type="file" id="epgFile" accept=".xml,.xmltv,.gz,text/xml,application/xml" class="input" style="flex:1"><button class="btn btn-primary" id="epgUploadBtn">Importar arquivo</button></div>
        <div class="row"><input class="input" id="epgUrl" style="flex:1" placeholder="https://exemplo.com/epg.xml  ou  http://host/get.php?username=...&password=..." ><button class="btn" id="epgUrlBtn">Atualizar EPG pela URL</button></div>
        <div class="notice blue small" id="epgStatusBox">${st.meta ? `Última atualização: ${new Date(st.meta.updatedAt).toLocaleString('pt-BR')} · fonte: ${esc(st.meta.source || '')} · ${fmtNum(st.meta.channels || 0)} canais no guia · ${fmtNum(st.meta.programmes || 0)} programas · ${fmtNum(st.channelsWithEpg)} canais da sua lista com EPG.` : 'Nenhum EPG carregado ainda.'}</div>
        <div id="epgProgress" class="hidden"><div class="row-between mb-8"><strong id="epgPhase">Importando EPG...</strong><span class="small muted" id="epgCount"></span></div><div class="progress"><div class="progress-bar" id="epgBar"></div></div></div>
      </div>`,
      footer: `<button class="btn" data-close>Fechar</button>`,
      onMount(root, close) {
        const prog = (info) => { const p = root.querySelector('#epgProgress'); if (p) p.classList.remove('hidden'); const c = root.querySelector('#epgCount'); if (c && info) c.textContent = `${fmtNum(info.done || 0)} de ${fmtNum(info.total || 0)}`; const b = root.querySelector('#epgBar'); if (b && info && info.total) b.style.width = Math.round(info.done / info.total * 100) + '%'; };
        const phase = (t) => { const p = root.querySelector('#epgPhase'); if (p) p.textContent = t; };
        root.querySelector('#epgUploadBtn').onclick = async () => {
          const f = root.querySelector('#epgFile').files[0];
          if (!f) { A().toast('Escolha um arquivo XMLTV primeiro.', 'err'); return; }
          phase('Lendo XMLTV...');
          try {
            let text;
            if (/\.gz$/i.test(f.name) || f.type === 'application/gzip') {
              if (typeof DecompressionStream !== 'function') throw new Error('Descompacte o .gz e envie o .xml (navegador sem DecompressionStream).');
              const stream = f.stream().pipeThrough(new DecompressionStream('gzip'));
              text = await new Response(stream).text();
            } else text = await f.text();
            const meta = await importXmltvText(text, 'arquivo ' + f.name, prog);
            A().toast(`EPG importado: ${fmtNum(meta.channels)} canais, ${fmtNum(meta.programmes)} programas.`, 'ok', 4500);
            close(); refreshEpgCard();
          } catch (e) { A().toast('Falha ao importar EPG: ' + (e.message || e), 'err', 6000); }
        };
        root.querySelector('#epgUrlBtn').onclick = async () => {
          const url = root.querySelector('#epgUrl').value.trim();
          if (!url) { A().toast('Informe a URL do EPG.', 'err'); return; }
          phase('Baixando EPG...');
          try {
            const isXt = !!window.IPTVParsers.parseXtreamUrl(url);
            const meta = isXt ? await importXtreamEpg(url, { onProgress: prog }) : await fetchXmltv(url, prog);
            A().toast(`EPG atualizado: ${fmtNum(meta.channels)} canais, ${fmtNum(meta.programmes)} programas.`, 'ok', 4500);
            close(); refreshEpgCard();
          } catch (e) { A().toast('Falha ao atualizar EPG: ' + (e.message || e), 'err', 6500); }
        };
      },
    });
  }
  function epgCardHtml() {
    const st = epgStatus();
    return `<div class="card" id="epgCard">
      <h3 class="card-title">📺 Guia EPG (XMLTV / Xtream)</h3>
      <div class="small muted mb-12">Importe um arquivo XMLTV (.xml/.xml.gz) ou a URL do EPG (XMLTV ou Xtream). O guia mostra <strong>Agora / A seguir</strong> no Player, na lista de canais e no guia completo.</div>
      <div class="row">
        <button class="btn btn-primary" id="epgOpenImport">Importar / atualizar EPG</button>
        <button class="btn" id="epgOpenGuide">Abrir guia (agora e a seguir)</button>
      </div>
      <div class="small muted mt-12" id="epgCardStatus">${st.meta ? `Última atualização: ${new Date(st.meta.updatedAt).toLocaleString('pt-BR')} · fonte: ${esc(st.meta.source || '')} · ${fmtNum(st.meta.channels || 0)} canais · ${fmtNum(st.meta.programmes || 0)} programas · ${fmtNum(st.channelsWithEpg)} canais da lista com EPG.` : 'Nenhum EPG carregado ainda.'}</div>
    </div>`;
  }
  function refreshEpgCard() { const el = $('#epgCard'); if (!el) return; const tmp = document.createElement('div'); tmp.innerHTML = epgCardHtml(); el.replaceWith(tmp.firstElementChild); bindEpgCard(); }
  function bindEpgCard() {
    const a = $('#epgOpenImport'); if (a) a.onclick = openEpgImportModal;
    const b = $('#epgOpenGuide'); if (b) b.onclick = openGuide;
  }
  function appendToConfig(view) {
    const stack = view.querySelector('.stack'); if (!stack || $('#epgCard', view)) return;
    const tmp = document.createElement('div'); tmp.innerHTML = epgCardHtml();
    const card = tmp.firstElementChild;
    const cloud = $('#cloudCard', view);
    if (cloud) cloud.parentNode.insertBefore(card, cloud.nextSibling); else stack.appendChild(card);
    bindEpgCard();
    const taxTmp = document.createElement('div'); taxTmp.innerHTML = taxCardHtml();
    const taxCard = taxTmp.firstElementChild;
    card.parentNode.insertBefore(taxCard, card.nextSibling);
    bindTaxCard(view);
  }

  // ======================= UI: Taxonomia =======================
  function taxCardHtml() {
    const counts = categoryCounts(A().db.channels.filter((c) => c.type !== 'adult'));
    return `<div class="card" id="taxCard">
      <h3 class="card-title">🏷️ Taxonomia / categorias</h3>
      <div class="small muted mb-12">Normaliza grupos bagunçados (“Filmes | Ação”, “FILMES AÇÃO”, “Ação”…) em categorias canônicas com subcategorias. Os nomes originais ficam guardados (podem ser restaurados).</div>
      <div class="pill-row mb-12">${counts.map((c) => `<span class="badge badge-purple">${esc(c.cat)}: ${fmtNum(c.count)}</span>`).join('')}</div>
      <div class="row">
        <button class="btn btn-primary" id="taxPreviewBtn">Revisar e aplicar normalização</button>
        <button class="btn" id="taxRestoreBtn">Restaurar grupos originais</button>
      </div>
    </div>`;
  }
  function bindTaxCard() {
    const p = $('#taxPreviewBtn'); if (p) p.onclick = openTaxModal;
    const r = $('#taxRestoreBtn'); if (r) r.onclick = async () => {
      if (!await A().confirmDialog('Restaurar os nomes originais dos grupos em todos os canais?', { confirmText: 'Restaurar', danger: false })) return;
      const n = await restoreOriginalGroups(A().db.channels);
      A().toast(`${fmtNum(n)} canais restaurados.`, 'ok'); A().refreshBadges();
      if (A().state.route === 'canais') A().navigate('canais');
    };
  }
  function openTaxModal() {
    const chans = A().db.channels.filter((c) => c.type !== 'adult');
    const prev = mappingPreview(chans);
    const rows = prev.slice(0, 300).map((m) => `<tr><td>${esc(m.from)}</td><td><span class="badge badge-green">${esc(m.to)}</span></td><td>${fmtNum(m.count)}</td></tr>`).join('');
    A().openModal({
      title: 'Normalizar categorias (revisão)',
      wide: true,
      body: `<div class="stack" style="gap:10px">
        <div class="small muted">${fmtNum(prev.length)} grupos distintos serão mapeados para categorias canônicas. Revise antes de aplicar — nada é alterado até você confirmar.</div>
        <div class="ai-review" style="max-height:340px;overflow:auto"><table><thead><tr><th>Grupo atual</th><th>Categoria canônica</th><th>Canais</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="progress"><div class="progress-bar" id="taxBar" style="width:0%"></div></div>
      </div>`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="taxApply">Aplicar em ${fmtNum(chans.length)} canais</button>`,
      onMount(root, close) {
        root.querySelector('#taxApply').onclick = async () => {
          const btn = root.querySelector('#taxApply'); btn.disabled = true;
          const n = await applyTaxonomy(chans, (info) => { const b = root.querySelector('#taxBar'); if (b) b.style.width = Math.round(info.done / info.total * 100) + '%'; });
          A().toast(`${fmtNum(n)} canais normalizados.`, 'ok'); close(); A().refreshBadges();
          if (A().state.route === 'canais') A().navigate('canais'); else if (A().state.route === 'home' && window.IPTVHome) window.IPTVHome.render($('#view'));
        };
      },
    });
  }

  // ======================= Boot =======================
  async function boot() {
    try { await window.__IPTV_READY__; } catch (_) {}
    await loadEpg().catch(() => {});
    startEpgTicker();
  }
  window.IPTVEpg = {
    parseXmltv, parseXmltvDate, parseXtreamDate, importXmltvText, fetchXmltv, importXtreamEpg, loadEpg, epgStatus, progFor, resolveKey,
    updateNowPlayingEpg, openGuide, openEpgImportModal, appendToConfig, refreshEpgCard, xtreamStreamId,
    taxonomy: { canonicalFor, catOf, categoryCounts, mappingPreview, applyTaxonomy, restoreOriginalGroups },
    meta: { inferQuality, inferCountry, inferYear, inferDuration, metaFor, metaBadgesHtml, COUNTRY },
    _state: E,
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
