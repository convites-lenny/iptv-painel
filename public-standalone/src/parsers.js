/* Parsers de listas IPTV (M3U/M3U8, Xtream, TXT, JSON, XSPF, PLS, W3U) — adaptado para navegador */
/**
 * Parsers e normalização de listas IPTV.
 * Formatos suportados: M3U/M3U8, Xtream Codes (get.php / player_api.php),
 * TXT, JSON (iptv-org e genéricos), XSPF, PLS e W3U.
 * Sem dependências externas.
 */

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function decodeEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

function cleanName(s) {
  return decodeEntities(String(s || '')).replace(/\s+/g, ' ').trim();
}

function cleanUrl(s) {
  return String(s || '').trim().replace(/^["']|["']$/g, '');
}

function isHttpUrl(s) {
  return /^(https?|rtmp|rtsp|rtmps|udp|rtp|mms|mmsh|plugin):\/\//i.test(s || '');
}

/** Detecta o tipo do conteúdo. */
function detectFormat(content, hint) {
  const c = String(content || '').replace(/^\uFEFF/, '').trimStart();
  const h = String(hint || '').toLowerCase();
  if (h === 'w3u') return 'w3u';
  if (/^#EXTM3U/i.test(c) || /^#EXTINF/i.test(c)) return 'm3u';
  if (/^<\?xml/i.test(c) && /<playlist/i.test(c)) return 'xspf';
  if (/<playlist[\s>]/i.test(c)) return 'xspf';
  if (/^\[playlist\]/i.test(c)) return 'pls';
  if (/^[\[{]/.test(c)) {
    try { JSON.parse(c); return 'json'; } catch (_) { /* continua */ }
  }
  // Listas M3U com cabeçalho próprio antes do primeiro #EXTINF (ex.: #PLAYLISTV, títulos)
  if (/^#EXTM3U/mi.test(c) || /^#EXTINF/mi.test(c)) return 'm3u';
  // W3U costuma vir sem #EXTM3U, com linhas "#EXTINF:0,..."
  if (/^#EXTINF/i.test(c)) return 'w3u';
  return 'txt';
}

/** Lê atributos key="value" de uma linha EXTINF. */
function parseAttrs(str) {
  const attrs = {};
  const re = /([A-Za-z0-9_-]+)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = re.exec(str))) attrs[m[1].toLowerCase()] = m[2];
  return attrs;
}

/** Encontra a vírgula que separa atributos do nome (fora de aspas). */
function splitExtinf(line) {
  const body = line.replace(/^#EXTINF\s*:\s*/i, '');
  let inQuote = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '"') inQuote = !inQuote;
    else if (ch === ',' && !inQuote) {
      return { meta: body.slice(0, i), name: body.slice(i + 1) };
    }
  }
  return { meta: body, name: '' };
}

/** Detecta o tipo (live/movie/series/adult) a partir de grupo, nome e URL. */
function detectKind(name, group, url) {
  const text = `${group || ''} ${name || ''}`.toLowerCase();
  const u = String(url || '').toLowerCase();
  const adultRe = /(^|[^a-z])(adult|adulto|adultos|xxx|18\+|18\s*\+|porn|porno|pornografia|erotic|erotico|erótico|sexy|sex|putaria|hentai|onlyfans|conteudo adulto|conteúdo adulto|hot\s*18|playboy)([^a-z]|$)/i;
  if (adultRe.test(text) || /(^|[\/_.-])(xxx|adult|porn|hentai)([\/_.-]|$)/i.test(u)) return 'adult';
  if (/(s[eé]ries?|temporada|season|epis[oó]dio|ep\.?\s*\d|novela|animes?)\b/i.test(text) || /\/series?\//i.test(u)) return 'series';
  if (/(filmes?|movies?|lan[cç]amentos?|cinema|vod|anime filme|desenho filme|legendado|dublado)/i.test(text) || /\/movies?\//i.test(u)) return 'movie';
  if (/\.(mp4|mkv|avi|mov|m4v|flv|wmv)(\?|$)/i.test(u) && !/\.m3u8?(\?|$)/i.test(u)) return 'movie';
  return 'live';
}

/** Parser M3U / M3U8 / W3U. */
function parseM3U(content) {
  const lines = String(content || '').replace(/^\uFEFF/, '').split(/\r?\n/);
  const out = [];
  let pending = null;
  let pendingOpts = {};
  let lastGroup = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^#EXTINF/i.test(line)) {
      const { meta, name } = splitExtinf(line);
      const a = parseAttrs(meta);
      const group = cleanName(a['group-title'] || a.group || lastGroup || '');
      pending = {
        name: cleanName(name) || cleanName(a['tvg-name']) || 'Sem nome',
        tvgId: a['tvg-id'] || '',
        tvgName: a['tvg-name'] || '',
        logo: a['tvg-logo'] || a.logo || '',
        group,
        chno: a['tvg-chno'] || a.channel_number || '',
        catchup: a.catchup || '',
        catchupSource: a['catchup-source'] || '',
        radio: a.radio || '',
      };
      pendingOpts = {};
      if (a['http-referrer']) pendingOpts.referrer = a['http-referrer'];
      if (a['http-user-agent']) pendingOpts.userAgent = a['http-user-agent'];
      continue;
    }
    if (/^#EXTGRP\s*:/i.test(line)) {
      lastGroup = cleanName(line.replace(/^#EXTGRP\s*:/i, ''));
      if (pending) pending.group = pending.group || lastGroup;
      continue;
    }
    if (/^#EXTVLCOPT\s*:/i.test(line)) {
      const v = line.replace(/^#EXTVLCOPT\s*:/i, '');
      const i = v.indexOf('=');
      if (i > 0) {
        const k = v.slice(0, i).trim().toLowerCase();
        const val = v.slice(i + 1).trim();
        if (k === 'http-user-agent') pendingOpts.userAgent = val;
        else if (k === 'http-referrer' || k === 'http-referer') pendingOpts.referrer = val;
        else pendingOpts[k] = val;
      }
      continue;
    }
    if (/^#KODIPROP\s*:/i.test(line)) {
      const v = line.replace(/^#KODIPROP\s*:/i, '');
      const i = v.indexOf('=');
      if (i > 0) {
        pendingOpts.kodi = pendingOpts.kodi || {};
        pendingOpts.kodi[v.slice(0, i).trim()] = v.slice(i + 1).trim();
      }
      continue;
    }
    if (line.startsWith('#')) continue;
    const url = cleanUrl(line);
    if (!isHttpUrl(url)) { pending = null; pendingOpts = {}; continue; }
    if (!pending) {
      pending = { name: url.split('/').pop().split('?')[0] || 'Sem nome', group: lastGroup || '', tvgId: '', tvgName: '', logo: '', chno: '', catchup: '' };
    }
    out.push({
      name: pending.name,
      url,
      logo: cleanUrl(pending.logo),
      group: pending.group || 'Sem grupo',
      tvgId: pending.tvgId,
      tvgName: pending.tvgName,
      chno: pending.chno,
      catchup: pending.catchup,
      catchupSource: pending.catchupSource,
      opts: Object.keys(pendingOpts).length ? pendingOpts : undefined,
    });
    pending = null;
    pendingOpts = {};
  }
  return out;
}

/** Parser TXT: "Name,URL", "Name,URL,Group", "Group | Name,URL", "Name;URL;Group". */
function parseTXT(content) {
  const out = [];
  const lines = String(content || '').replace(/^\uFEFF/, '').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const urlMatch = line.match(/((?:https?|rtmp|rtsp|udp|rtp|mms|plugin):\/\/[^\s,;]+)/i);
    if (!urlMatch) continue;
    const url = cleanUrl(urlMatch[1].replace(/[,;]\s*$/, ''));
    let prefix = line.slice(0, urlMatch.index).replace(/[\s,;|]+$/, '').trim();
    const suffix = line.slice(urlMatch.index + urlMatch[1].length).replace(/^[\s,;|]+/, '').trim();
    let name = prefix || url.split('/').pop() || 'Sem nome';
    let group = '';
    // "Grupo | Nome"
    const pipe = name.indexOf('|');
    if (pipe > 0) { group = cleanName(name.slice(0, pipe)); name = cleanName(name.slice(pipe + 1)); }
    // "Nome, Grupo" ou ", Grupo" depois da URL
    if (suffix) {
      const g = suffix.replace(/^group\s*[=:]\s*/i, '').trim();
      if (g && !isHttpUrl(g)) group = group || cleanName(g);
    }
    // "Nome;Grupo" antes da URL
    if (!group && /[;]/.test(name)) {
      const p = name.split(';');
      name = cleanName(p[0]);
      group = cleanName(p.slice(1).join(' '));
    }
    // "Nome, Grupo" antes da URL (sem URL no meio)
    if (!group && /,/.test(name)) {
      const p = name.split(',');
      name = cleanName(p[0]);
      group = cleanName(p.slice(1).join(' '));
    }
    out.push({ name: cleanName(name) || 'Sem nome', url, logo: '', group: group || 'Sem grupo', tvgId: '', tvgName: '', chno: '', catchup: '' });
  }
  return out;
}

function pick(obj, keys) {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  return '';
}

/** Parser JSON genérico + iptv-org. */
function parseJSON(content) {
  let data;
  try { data = typeof content === 'string' ? JSON.parse(content) : content; } catch (_) { return []; }
  let arr = [];
  if (Array.isArray(data)) arr = data;
  else if (data && Array.isArray(data.channels)) arr = data.channels;
  else if (data && Array.isArray(data.streams)) arr = data.streams;
  else if (data && Array.isArray(data.items)) arr = data.items;
  else if (data && Array.isArray(data.playlist)) arr = data.playlist;
  else if (data && data.data && Array.isArray(data.data)) arr = data.data;
  else if (data && typeof data === 'object') {
    // objeto mapa {nome: url}
    arr = Object.entries(data).filter(([, v]) => typeof v === 'string').map(([k, v]) => ({ name: k, url: v }));
  }
  const out = [];
  for (const it of arr) {
    if (!it || typeof it !== 'object') continue;
    let url = pick(it, ['url', 'stream', 'link', 'source', 'stream_url', 'streamUrl', 'file', 'src']);
    if (url && typeof url === 'object') url = url.url || url.href || '';
    if (!url || typeof url !== 'string') continue;
    url = cleanUrl(url);
    if (!isHttpUrl(url)) continue;
    let group = pick(it, ['group', 'group-title', 'groupTitle', 'category', 'group_name']);
    if (Array.isArray(it.categories) && it.categories.length) {
      const c = it.categories[0];
      group = typeof c === 'string' ? c : (c && (c.name || c.title)) || group;
    }
    if (Array.isArray(it.group) && it.group.length) group = it.group[0];
    if (group && typeof group === 'object') group = group.name || group.title || '';
    const name = cleanName(pick(it, ['name', 'title', 'channel', 'stream_name', 'display_name']) || url.split('/').pop());
    let logo = pick(it, ['logo', 'tvg-logo', 'tvgLogo', 'icon', 'image', 'stream_icon', 'poster']);
    if (logo && typeof logo === 'object') logo = logo.url || '';
    out.push({
      name: name || 'Sem nome',
      url,
      logo: cleanUrl(logo),
      group: cleanName(group) || 'Sem grupo',
      tvgId: String(pick(it, ['tvgId', 'tvg-id', 'tvg_id', 'epg_channel_id', 'epgId']) || ''),
      tvgName: String(pick(it, ['tvgName', 'tvg-name', 'tvg_name']) || ''),
      chno: String(pick(it, ['chno', 'tvg-chno', 'channel_number', 'num']) || ''),
      catchup: String(pick(it, ['catchup', 'tv_archive']) || ''),
    });
  }
  return out;
}

/** Parser XSPF. */
function parseXSPF(content) {
  const out = [];
  const tracks = String(content || '').match(/<track[\s>][\s\S]*?<\/track>/gi) || [];
  for (const t of tracks) {
    const loc = (t.match(/<location[^>]*>([\s\S]*?)<\/location>/i) || [])[1];
    if (!loc) continue;
    const url = cleanUrl(decodeEntities(loc));
    if (!isHttpUrl(url)) continue;
    const title = decodeEntities((t.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
    const image = decodeEntities((t.match(/<image[^>]*>([\s\S]*?)<\/image>/i) || [])[1] || '');
    const album = decodeEntities((t.match(/<album[^>]*>([\s\S]*?)<\/album>/i) || [])[1] || '');
    const creator = decodeEntities((t.match(/<creator[^>]*>([\s\S]*?)<\/creator>/i) || [])[1] || '');
    let group = '';
    const ext = (t.match(/<extension[^>]*>([\s\S]*?)<\/extension>/i) || [])[1] || '';
    const g = ext.match(/group-title="([^"]*)"/i);
    if (g) group = g[1];
    out.push({ name: cleanName(title) || 'Sem nome', url, logo: image, group: cleanName(group || album || creator) || 'Sem grupo', tvgId: '', tvgName: '', chno: '', catchup: '' });
  }
  return out;
}

/** Parser PLS. */
function parsePLS(content) {
  const map = {};
  const lines = String(content || '').split(/\r?\n/);
  for (const l of lines) {
    const m = l.match(/^\s*(File|Title|Length)(\d+)\s*=\s*(.*)$/i);
    if (m) {
      const idx = m[2];
      map[idx] = map[idx] || {};
      map[idx][m[1].toLowerCase()] = m[3].trim();
    }
  }
  const out = [];
  for (const k of Object.keys(map).sort((a, b) => a - b)) {
    const it = map[k];
    const url = cleanUrl(it.file);
    if (!url || !isHttpUrl(url)) continue;
    out.push({ name: cleanName(it.title) || url.split('/').pop() || 'Sem nome', url, logo: '', group: 'Sem grupo', tvgId: '', tvgName: '', chno: '', catchup: '' });
  }
  return out;
}

/** Parseia conteúdo de qualquer formato suportado. */
function parseContent(content, formatHint) {
  const fmt = detectFormat(content, formatHint);
  let items = [];
  if (fmt === 'm3u' || fmt === 'w3u') items = parseM3U(content);
  else if (fmt === 'json') items = parseJSON(content);
  else if (fmt === 'xspf') items = parseXSPF(content);
  else if (fmt === 'pls') items = parsePLS(content);
  else items = parseTXT(content);
  if (!items.length && fmt !== 'txt' && fmt !== 'm3u') items = parseM3U(content);
  if (!items.length && fmt !== 'txt') items = parseTXT(content);
  return items.map(normalizeItem).filter((x) => x.url && x.name);
}

function normalizeItem(it) {
  const kind = detectKind(it.name, it.group, it.url);
  return {
    name: cleanName(it.name).slice(0, 300) || 'Sem nome',
    url: cleanUrl(it.url),
    logo: cleanUrl(it.logo || ''),
    group: cleanName(it.group || '').slice(0, 160) || 'Sem grupo',
    tvgId: String(it.tvgId || '').slice(0, 160),
    tvgName: String(it.tvgName || '').slice(0, 200),
    chno: String(it.chno || '').slice(0, 20),
    catchup: String(it.catchup || '').slice(0, 120),
    catchupSource: String(it.catchupSource || '').slice(0, 300),
    opts: it.opts || undefined,
    kind,
  };
}

/** Extrai credenciais de uma URL Xtream. */
function parseXtreamUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const username = u.searchParams.get('username');
    const password = u.searchParams.get('password');
    if (!username || !password) return null;
    const path = u.pathname.toLowerCase();
    if (path.includes('get.php') || path.includes('player_api.php')) {
      const origin = `${u.protocol}//${u.host}${u.pathname.replace(/\/(get|player_api)\.php$/i, '')}`.replace(/\/$/, '');
      return { origin: `${u.protocol}//${u.host}`, username, password, isXtream: true };
    }
    return null;
  } catch (_) { return null; }
}

async function fetchText(url, opts = {}) {
  const timeoutMs = opts.timeoutMs || 15000;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store', headers: opts.headers || {} });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.statusCode = res.status;
      throw err;
    }
    return { body: await res.text(), statusCode: res.status, url: res.url || url };
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error('Tempo esgotado ao buscar a lista');
    if (e instanceof TypeError) {
      const err = new Error('Não foi possível acessar a URL (bloqueio de CORS do navegador ou rede indisponível). Baixe o arquivo e importe-o pelo botão "Enviar arquivo".');
      err.cors = true;
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchXtream(rawUrl, opts = {}) {
  const info = parseXtreamUrl(rawUrl);
  if (!info) throw new Error('URL Xtream inválida');
  const api = `${info.origin}/player_api.php?username=${encodeURIComponent(info.username)}&password=${encodeURIComponent(info.password)}`;
  const getJson = async (action) => {
    const r = await fetchText(api + (action ? `&action=${action}` : ''), { timeoutMs: opts.timeoutMs || 15000 });
    try { return JSON.parse(r.body); } catch (_) { return null; }
  };
  const [liveCats, liveStreams, vodCats, vodStreams, seriesCats, series] = await Promise.all([
    getJson('get_live_categories').catch(() => null),
    getJson('get_live_streams').catch(() => null),
    getJson('get_vod_categories').catch(() => null),
    getJson('get_vod_streams').catch(() => null),
    getJson('get_series_categories').catch(() => null),
    getJson('get_series').catch(() => null),
  ]);
  const catName = (cats) => {
    const m = {};
    if (Array.isArray(cats)) for (const c of cats) m[String(c.category_id)] = c.category_name || '';
    return m;
  };
  const lc = catName(liveCats), vc = catName(vodCats), sc = catName(seriesCats);
  const out = [];
  if (Array.isArray(liveStreams)) {
    for (const s of liveStreams) {
      if (!s || s.stream_id === undefined) continue;
      out.push({
        name: cleanName(s.name) || `Canal ${s.stream_id}`,
        url: `${info.origin}/live/${encodeURIComponent(info.username)}/${encodeURIComponent(info.password)}/${s.stream_id}.ts`,
        logo: s.stream_icon || '',
        group: cleanName(lc[String(s.category_id)] || s.category_name || '') || 'Canais ao vivo',
        tvgId: s.epg_channel_id || '',
        tvgName: s.name || '',
        chno: s.num ? String(s.num) : '',
        catchup: s.tv_archive ? '1' : '',
      });
    }
  }
  if (Array.isArray(vodStreams)) {
    for (const s of vodStreams) {
      if (!s || s.stream_id === undefined) continue;
      const ext = (s.container_extension || 'mp4').replace(/^\./, '');
      out.push({
        name: cleanName(s.name) || `Filme ${s.stream_id}`,
        url: `${info.origin}/movie/${encodeURIComponent(info.username)}/${encodeURIComponent(info.password)}/${s.stream_id}.${ext}`,
        logo: s.stream_icon || '',
        group: cleanName(vc[String(s.category_id)] || s.category_name || '') || 'Filmes',
        tvgId: '', tvgName: s.name || '', chno: '', catchup: '',
      });
    }
  }
  if (Array.isArray(series)) {
    for (const s of series) {
      if (!s || s.series_id === undefined) continue;
      out.push({
        name: cleanName(s.name) || `Série ${s.series_id}`,
        url: `${info.origin}/series/${encodeURIComponent(info.username)}/${encodeURIComponent(info.password)}/${s.series_id}.mp4`,
        logo: s.cover || '',
        group: cleanName(sc[String(s.category_id)] || s.category_name || '') || 'Séries',
        tvgId: '', tvgName: s.name || '', chno: '', catchup: '',
      });
    }
  }
  return out.map(normalizeItem);
}

/** Busca e parseia uma fonte (URL ou conteúdo). */
async function loadSource({ url, content, format }) {
  if (content !== undefined && content !== null) {
    return parseContent(content, format);
  }
  if (!url) throw new Error('URL ou conteúdo obrigatório');
  const xt = parseXtreamUrl(url);
  if (xt) {
    try {
      const items = await fetchXtream(url);
      if (items.length) return items;
    } catch (e) {
      if (!/get\.php/i.test(url)) throw e;
    }
  }
  let fetchUrl = url;
  if (xt && /player_api\.php/i.test(url)) {
    fetchUrl = `${xt.origin}/get.php?username=${encodeURIComponent(xt.username)}&password=${encodeURIComponent(xt.password)}&type=m3u_plus&output=ts`;
  }
  const r = await fetchText(fetchUrl, { timeoutMs: 20000 });
  return parseContent(r.body, format);
}

window.IPTVParsers = {
  detectFormat, detectKind, parseM3U, parseTXT, parseJSON, parseXSPF, parsePLS,
  parseContent, normalizeItem, parseXtreamUrl, fetchXtream, fetchText, loadSource, cleanName,
  parseAttrs, splitExtinf, cleanUrl, isHttpUrl, decodeEntities,
};
