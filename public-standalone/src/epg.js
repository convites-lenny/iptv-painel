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
  let _catCache = new WeakMap();
  function clearCatCache(c) { if (c) _catCache.delete(c); else _catCache = new WeakMap(); }
  function catOf(ch) {
    if (!ch) return canonicalFor('');
    let r = _catCache.get(ch);
    if (!r) { r = canonicalFor(ch.group); _catCache.set(ch, r); }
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
          if (window.IPTVApp && window.IPTVApp.clearChannelCaches) window.IPTVApp.clearChannelCaches(c); else c._q = undefined;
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
      if (c.groupOriginal !== undefined) { c.group = c.groupOriginal; c.groupOriginal = undefined; if (window.IPTVApp && window.IPTVApp.clearChannelCaches) window.IPTVApp.clearChannelCaches(c); else c._q = undefined; n++; }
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
  const _metaCache = new WeakMap();
  function metaFor(ch) {
    if (!ch) return {};
    const cached = _metaCache.get(ch); if (cached) return cached;
    const quality = inferQuality(ch);
    const country = inferCountry(ch);
    const year = inferYear(ch);
    const duration = inferDuration(ch);
    const cat = catOf(ch);
    const m = { quality, country, year, duration, cat: cat.cat, sub: cat.sub, label: cat.label, genre: cat.cat === 'Filmes' || cat.cat === 'Séries' ? cat.sub : (cat.cat === 'Esportes' ? 'Esportes' : cat.cat === 'Notícias' ? 'Notícias' : null) };
    _metaCache.set(ch, m);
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
  function isGzipBytes(u8) { return u8 && u8.length > 2 && u8[0] === 0x1f && u8[1] === 0x8b; }
  function decodeXmlBytes(buf) {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (u8.length >= 2 && u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8);
    if (u8.length >= 2 && u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder('utf-16be').decode(u8);
    let t = new TextDecoder('utf-8').decode(u8);
    const bad = (t.match(/\uFFFD/g) || []).length;
    if (bad > 3) {
      try { const t2 = new TextDecoder('windows-1252').decode(u8); if ((t2.match(/\uFFFD/g) || []).length < bad) t = t2; } catch (_) {}
    }
    const m = /encoding\s*=\s*["']([^"']+)["']/i.exec(t.slice(0, 300));
    if (m && /iso-8859-1|latin|windows-1252/i.test(m[1]) && bad > 0) {
      try { t = new TextDecoder('windows-1252').decode(u8); } catch (_) {}
    }
    return t.replace(/^\uFEFF/, '');
  }
  function cleanXmlText(v) {
    return unescapeXml(String(v || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
  }
  function getAttr(attrs, name) {
    let r = new RegExp('\\b' + name + '\\s*=\\s*"([^"]*)"', 'i').exec(attrs);
    if (r) return r[1];
    r = new RegExp("\\b" + name + "\\s*=\\s*'([^']*)'", 'i').exec(attrs);
    return r ? r[1] : '';
  }
  function getTag(body, tag) {
    let r = new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + tag + '>', 'i').exec(body);
    return r ? cleanXmlText(r[1]) : '';
  }
  function parseXmltv(text) {
    let str = String(text || '').replace(/^\uFEFF/, '');
    if (!str.trim()) return { channels: {}, programmes: new Map(), count: 0 };
    str = str.replace(/<!--[\s\S]*?-->/g, '');
    const channels = {};
    const chRe = /<channel\b([^>]*)>([\s\S]*?)<\/channel>/gi;
    let m;
    while ((m = chRe.exec(str))) {
      const cid = getAttr(m[1], 'id');
      if (!cid) continue;
      const names = [];
      const dnRe = /<display-name(?:\s[^>]*)?>([\s\S]*?)<\/display-name>/gi;
      let d;
      while ((d = dnRe.exec(m[2]))) { const v = cleanXmlText(d[1]); if (v) names.push(v); }
      if (!names.length) names.push(cid);
      channels[cid] = names;
    }
    const progs = new Map();
    const pRe = /<programme\b([\s\S]*?)>([\s\S]*?)<\/programme>/gi;
    let count = 0;
    while ((m = pRe.exec(str))) {
      const attrs = m[1], body = m[2];
      const channel = getAttr(attrs, 'channel'); const start = parseXmltvDate(getAttr(attrs, 'start')); const stop = parseXmltvDate(getAttr(attrs, 'stop'));
      if (!channel || !start || !stop || stop <= start) continue;
      const title = getTag(body, 'title') || 'Sem título';
      const desc = getTag(body, 'desc') || getTag(body, 'sub-title') || '';
      const cat = getTag(body, 'category') || '';
      let icon = ''; const ic = /<icon\b([^>]*?)\/?>/i.exec(body); if (ic) icon = getAttr(ic[1], 'src');
      const epm = /<episode-num\b([^>]*)>([\s\S]*?)<\/episode-num>/i.exec(body);
      let ep = '';
      if (epm) {
        const raw = cleanXmlText(epm[2]); const sys = getAttr(epm[1], 'system'); const p = raw.split(/[.\/]/).map((x) => parseInt(x, 10));
        if (sys === 'onscreen' || raw.includes('/')) ep = raw;
        else if (p.length >= 2) ep = 'T' + (isNaN(p[0]) ? 0 : p[0] + 1) + ' E' + (isNaN(p[1]) ? 0 : p[1] + 1);
        else ep = raw;
      }
      if (!progs.has(channel)) progs.set(channel, []);
      progs.get(channel).push([start, stop, title.slice(0, 160), desc.slice(0, 400), cat.slice(0, 60), icon.slice(0, 300), ep.slice(0, 20)]);
      count++;
    }
    for (const arr of progs.values()) { arr.sort((a, b) => a[0] - b[0]); if (arr.length > 600) arr.length = 600; }
    return { channels, programmes: progs, count };
  }
  function exampleXmltv() {
    const now = Date.now();
    const fmt = (ms) => { const d = new Date(ms); const p = (n) => String(n).padStart(2, '0'); return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())} +0000`; };
    return `<?xml version="1.0" encoding="UTF-8"?>\n<tv>\n  <channel id="Exemplo.br"><display-name>Canal Exemplo</display-name></channel>\n  <programme start="${fmt(now - 1800000)}" stop="${fmt(now + 1800000)}" channel="Exemplo.br"><title>Programa de Exemplo</title><desc>EPG de demonstração da Lenny TV</desc><category>Variedades</category></programme>\n  <programme start="${fmt(now + 1800000)}" stop="${fmt(now + 5400000)}" channel="Exemplo.br"><title>Próximo Programa</title><category>Variedades</category></programme>\n</tv>`;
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
  function compactKey(v) { return norm(v).replace(/\([^)]*\)/g, ' ').replace(/\b(hd|fhd|sd|uhd|4k|8k|1080p?|720p?|480p?|360p?|live|backup|br|pt|us)\b/g, ' ').replace(/[^a-z0-9]+/g, ''); }
  function resolveKey(ch) {
    const tid = String(ch.tvgId || '').trim();
    if (tid && E.map.has(tid)) return tid;
    const tn = norm(tid); if (tn && E.map.has(tn)) return tn;
    const nn = norm(ch.name); if (nn && E.names.has(nn)) return E.names.get(nn);
    const tnm = norm(ch.tvgName || ''); if (tnm && E.names.has(tnm)) return E.names.get(tnm);
    if (!E.alias) E.alias = new Map();
    for (const cand of [ch.tvgId, ch.tvgName, ch.name]) { const k = compactKey(cand); if (k && E.alias.has(k)) return E.alias.get(k); }
    const base = String(ch.name || '').split(/\s[-–|]\s/)[0];
    if (base) { const k = compactKey(base); if (k && E.alias.has(k)) return E.alias.get(k); }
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
  async function loadEpg(opts) {
    const A1 = A();
    const force = opts && opts.force;
    E.map = new Map(); E.names = new Map(); E.alias = new Map();
    let meta = null;
    try { meta = await A1.idbGet('epgmeta'); } catch (_) {}
    if (!meta) { try { meta = JSON.parse(localStorage.getItem('iptv-epg-meta-v1') || 'null'); } catch (_) {} }
    E.meta = meta || null; E.updatedAt = meta ? (meta.updatedAt || 0) : 0;
    const lite = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
    if (lite && !force) { E.loaded = false; return E.meta; }
    await loadEpgEntries(force);
    return E.meta;
  }
  async function loadEpgEntries(force) {
    if (E.loading) return E.loading;
    E.loading = (async () => {
      const A1 = A();
      const lite = !!(window.IPTVLite && window.IPTVLite.isLite && window.IPTVLite.isLite());
      const maxKeys = lite ? 1500 : 20000;
      E.map = new Map(); E.names = new Map(); E.alias = new Map();
      let keys = 0;
      try {
        await new Promise((res) => {
          A1.openIdb().then((d) => {
            if (!d) return res();
            let tx; try { tx = d.transaction('epg', 'readonly'); } catch (e) { return res(); }
            const st = tx.objectStore('epg');
            const rq = st.openCursor();
            let batch = 0;
            rq.onsuccess = () => {
              const c = rq.result;
              if (!c) return res();
              if (keys < maxKeys) {
                const v = c.value;
                if (v) {
                  const k = c.key;
                  E.map.set(k, v.p || []);
                  const nm = norm(v.n || k); if (nm) E.names.set(nm, k);
                  if (nm) E.alias.set(compactKey(v.n || k), k);
                  keys++;
                }
              }
              batch++;
              if (batch % 400 === 0) { setTimeout(() => { try { c.continue(); } catch (_) { res(); } }, 0); } else { try { c.continue(); } catch (_) { res(); } }
            };
            rq.onerror = () => res();
          }).catch(() => res());
        });
      } catch (_) {}
      E.truncated = false;
      refreshPlayerEpg();
      return keys;
    })();
    try { const n = await E.loading; E.loaded = true; return n; } finally { E.loading = null; }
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
    if (!parsed.programmes || !parsed.programmes.size) {
      throw new Error('Nenhum <programme> válido encontrado no XMLTV. Verifique se o arquivo é um guia XMLTV (não uma lista M3U) e se contém blocos <programme start="..." stop="..." channel="...">.');
    }
    const entries = storeFromXmltv(parsed);
    const keys = Object.keys(entries);
    if (!keys.length) throw new Error('O XMLTV não possui canais/programas associáveis (verifique as tags <channel> e <programme>).');
    try { await new Promise((res) => { A().openIdb().then((d) => { if (!d) return res(); const tx = d.transaction('epg', 'readwrite'); tx.objectStore('epg').clear(); tx.oncomplete = () => res(); tx.onerror = () => res(); }).catch(() => res()); }); } catch (_) {}
    E.map = new Map(); E.names = new Map(); E.alias = new Map();
    for (const [k, v] of Object.entries(entries)) {
      E.map.set(k, v.p);
      const aliases = new Set([norm(v.n), norm(k), compactKey(v.n), compactKey(k)]);
      for (const nm of (parsed.channels[k] || [])) { aliases.add(norm(nm)); aliases.add(compactKey(nm)); }
      for (const a of aliases) { if (!a) continue; if (!E.names.has(a)) E.names.set(a, k); if (!E.alias.has(a)) E.alias.set(a, k); }
    }
    await epgPutMany(entries, onProgress);
    let matched = 0, total = 0;
    for (const c of A().db.channels) { if (c.type === 'adult') continue; total++; if (resolveKey(c)) matched++; }
    const meta = { source: source || 'XMLTV', updatedAt: Date.now(), channels: keys.length, programmes: keys.reduce((n, k) => n + entries[k].p.length, 0), kind: 'xmltv', matched, listChannels: total };
    await saveEpgMeta(meta);
    refreshPlayerEpg();
    return meta;
  }
  async function fetchXmltv(url, onProgress) {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 90000);
    try {
      const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status + ' ao baixar o EPG (' + url + ').');
      let buf = new Uint8Array(await res.arrayBuffer());
      if (isGzipBytes(buf)) {
        if (typeof DecompressionStream !== 'function') throw new Error('O arquivo está em gzip (.gz) e este navegador não suporta DecompressionStream. Descompacte e envie o .xml.');
        const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
        buf = new Uint8Array(await new Response(stream).arrayBuffer());
      }
      let text = decodeXmlBytes(buf);
      if (!/<programme\b/i.test(text) && buf.length > 2 && buf[0] !== 0x3c) {
        try { const s2 = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')); const b2 = new Uint8Array(await new Response(s2).arrayBuffer()); const t2 = decodeXmlBytes(b2); if (/<programme\b/i.test(t2)) text = t2; } catch (_) {}
      }
      if (!/<tv[\s>]/i.test(text) && !/<programme\b/i.test(text)) throw new Error('O conteúdo baixado não parece ser um XMLTV válido (sem <tv>/<programme>). URL: ' + url);
      return await importXmltvText(text, url, onProgress);
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('Tempo esgotado ao baixar o EPG.');
      if (e instanceof TypeError) throw new Error('Não foi possível acessar a URL do EPG (bloqueio de CORS/rede). Baixe o arquivo XMLTV e envie pelo botão "Importar arquivo".');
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
    if (!E.loaded && E.meta) { loadEpgEntries().then(() => openGuide()); return; }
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
        <button class="btn btn-sm" data-epg-day="${esc(c.id)}" title="Grade do dia">📅</button><button class="btn btn-sm btn-primary" data-epg-play="${esc(c.id)}">▶</button>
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
        root.querySelectorAll('[data-epg-day]').forEach((b) => b.onclick = () => { const ch = A().getChannel(b.dataset.epgDay); if (ch) openDaySchedule(ch); });
      },
    });
  }
  function openDaySchedule(ch) {
    const key = resolveKey(ch);
    const arr = key ? (E.map.get(key) || []) : [];
    const at = Date.now();
    const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    const dayEnd = dayStart.getTime() + 86400000;
    const rows = arr.filter((p) => p[1] > dayStart.getTime() && p[0] < dayEnd).map((p) => {
      const live = p[0] <= at && p[1] > at;
      return `<div class="serie-ep ${live ? 'fav' : ''}" style="cursor:default"><div class="serie-ep-num" style="font-size:11px">${fmtHM(p[0])}</div><div class="serie-ep-info"><div class="serie-ep-title">${live ? '● ' : ''}${esc(p[2])}</div><div class="serie-ep-sub">${fmtHM(p[0])}–${fmtHM(p[1])}${p[4] ? ' · ' + esc(p[4]) : ''}${p[3] ? ' · ' + esc(p[3]).slice(0, 120) : ''}</div></div></div>`;
    }).join('');
    A().openModal({
      title: `Grade do dia — ${ch.name}`,
      wide: true,
      body: `<div class="small muted mb-12">${new Date().toLocaleDateString('pt-BR')} · ${fmtNum(arr.length)} programas no guia para este canal</div><div class="card" style="padding:8px 12px;max-height:60vh;overflow:auto">${rows || '<div class="empty small">Sem programação para hoje.</div>'}</div>`,
      footer: `<button class="btn btn-primary" id="dayPlay">▶ Assistir agora</button><button class="btn" data-close>Fechar</button>`,
      onMount(root, close) { root.querySelector('#dayPlay').onclick = () => { close(); if (window.IPTVPlayer) window.IPTVPlayer.openChannel(ch.id); }; },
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
        <div class="row"><button class="btn btn-sm" id="epgExampleBtn">Testar com XMLTV de exemplo</button><span class="small muted">O exemplo usa o canal "Canal Exemplo" — para ver no Player, importe uma lista com tvg-id="Exemplo.br".</span></div>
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
            let buf = new Uint8Array(await f.arrayBuffer());
            if (isGzipBytes(buf)) {
              if (typeof DecompressionStream !== 'function') throw new Error('O arquivo está em gzip (.gz) e este navegador não suporta DecompressionStream. Descompacte e envie o .xml.');
              const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
              buf = new Uint8Array(await new Response(stream).arrayBuffer());
            }
            const text = decodeXmlBytes(buf);
            if (!/<programme\b/i.test(text) && !/<tv[\s>]/i.test(text)) throw new Error('O arquivo enviado não parece ser um XMLTV (não contém <tv> ou <programme>). Se for uma lista M3U, importe em Fontes/Player.');
            const meta = await importXmltvText(text, 'arquivo ' + f.name, prog);
            const extra = meta.matched === 0 ? ` Nenhum canal da sua lista correspondeu (${fmtNum(meta.listChannels)} canais verificados) — confira tvg-id/nome.` : ` ${fmtNum(meta.matched)} canais da lista com EPG.`;
            A().toast(`EPG importado: ${fmtNum(meta.channels)} canais, ${fmtNum(meta.programmes)} programas.${extra}`, meta.matched === 0 ? 'info' : 'ok', 6500);
            close(); refreshEpgCard();
          } catch (e) { A().toast('Falha ao importar EPG: ' + (e.message || e), 'err', 7000); }
        };
        const exb = root.querySelector('#epgExampleBtn');
        if (exb) exb.onclick = async () => {
          phase('Carregando XMLTV de exemplo...');
          try { const meta = await importXmltvText(exampleXmltv(), 'XMLTV de exemplo', prog); A().toast(`EPG de exemplo carregado: ${fmtNum(meta.channels)} canal, ${fmtNum(meta.programmes)} programas.`, 'ok', 4500); close(); refreshEpgCard(); }
          catch (e) { A().toast('Falha no exemplo: ' + (e.message || e), 'err', 6000); }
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
        <button class="btn" id="taxReclassBtn">Reclassificar TV / Filmes / Séries</button>
        <button class="btn" id="taxRestoreBtn">Restaurar grupos originais</button>
      </div>
    </div>`;
  }
  function bindTaxCard() {
    const p = $('#taxPreviewBtn'); if (p) p.onclick = openTaxModal;
    const rc = $('#taxReclassBtn'); if (rc) rc.onclick = async () => {
      const n = A().reclassifyChannels();
      A().toast(`Classificação atualizada: ${fmtNum(n)} canais reclassificados (TV / Filmes / Séries / Adulto).`, 'ok', 4000);
      A().refreshBadges();
      if (A().state.route === 'canais') A().navigate('canais');
      else if (A().state.route === 'config') A().navigate('config');
    };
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
    setTimeout(() => { if (E.meta && !E.loaded) loadEpgEntries().catch(() => {}); }, 3500);
    startEpgTicker();
  }
  window.IPTVEpg = {
    parseXmltv, parseXmltvDate, parseXtreamDate, decodeXmlBytes, isGzipBytes, exampleXmltv, importXmltvText, fetchXmltv, importXtreamEpg, loadEpg, epgStatus, progFor, resolveKey,
    updateNowPlayingEpg, openGuide, openEpgImportModal, loadEpgEntries, ensureEpgLoaded: loadEpgEntries, appendToConfig, refreshEpgCard, xtreamStreamId,
    taxonomy: { canonicalFor, catOf, categoryCounts, mappingPreview, applyTaxonomy, restoreOriginalGroups, clearCache: clearCatCache },
    meta: { inferQuality, inferCountry, inferYear, inferDuration, metaFor, metaBadgesHtml, COUNTRY },
    _state: E,
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
