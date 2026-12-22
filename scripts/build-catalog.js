'use strict';
/**
 * Gera o snapshot data/catalog.m3u a partir de fontes públicas do iptv-org,
 * mantendo apenas canais que respondem (200/206/3xx) no teste HTTP.
 * Uso: node scripts/build-catalog.js
 */
const fs = require('fs');
const path = require('path');
const parsers = require('../lib/parsers');
const health = require('../lib/health');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'catalog.m3u');
const CACHE_DIR = '/tmp/iptv-catalog-cache';

const GROUPS = [
  { url: 'https://iptv-org.github.io/iptv/countries/br.m3u', quota: 500, label: 'Brasil' },
  { url: 'https://iptv-org.github.io/iptv/categories/news.m3u', quota: 160, label: 'Notícias', group: 'Notícias' },
  { url: 'https://iptv-org.github.io/iptv/categories/sports.m3u', quota: 130, label: 'Esportes', group: 'Esportes' },
  { url: 'https://iptv-org.github.io/iptv/categories/movies.m3u', quota: 110, label: 'Filmes', group: 'Filmes' },
  { url: 'https://iptv-org.github.io/iptv/categories/documentary.m3u', quota: 100, label: 'Documentários', group: 'Documentários' },
  { url: 'https://iptv-org.github.io/iptv/categories/kids.m3u', quota: 90, label: 'Infantil', group: 'Infantil' },
  { url: 'https://iptv-org.github.io/iptv/categories/music.m3u', quota: 100, label: 'Música', group: 'Música' },
];

const GROUP_MAP = {
  'undefined': 'Geral', 'general': 'Geral', 'news': 'Notícias', 'sports': 'Esportes', 'movies': 'Filmes',
  'documentary': 'Documentários', 'kids': 'Infantil', 'music': 'Música', 'entertainment': 'Entretenimento',
  'culture': 'Cultura', 'science': 'Ciência', 'travel': 'Viagens', 'food': 'Culinária', 'lifestyle': 'Estilo de Vida',
  'business': 'Negócios', 'education': 'Educação', 'religious': 'Religioso', 'shop': 'Compras', 'comedy': 'Comédia',
  'series': 'Séries', 'outdoor': 'Aventura', 'relax': 'Relax', 'weather': 'Clima', 'auto': 'Automotivo',
  'animation': 'Animação', 'classic': 'Clássicos', 'family': 'Família', 'legislative': 'Legislativo',
  'local': 'Local', 'public': 'Público', 'shop': 'Compras', 'travel': 'Viagens',
};

function mapGroup(g, fallback) {
  if (fallback) return fallback;
  const k = String(g || '').toLowerCase().trim();
  return GROUP_MAP[k] || (g || 'Geral');
}

async function fetchCached(url) {
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
  const file = path.join(CACHE_DIR, url.split('/').slice(-2).join('_'));
  if (fs.existsSync(file) && process.argv.includes('--use-cache')) return fs.readFileSync(file, 'utf8');
  const r = await parsers.httpGet(url, { timeoutMs: 40000 });
  fs.writeFileSync(file, r.body);
  return r.body;
}

function attr(v) { return String(v || '').replace(/"/g, "'").replace(/[\r\n]/g, ' ').trim(); }

function writeM3U(items) {
  const lines = ['#EXTM3U'];
  for (const it of items) {
    const attrs = [];
    if (it.tvgId) attrs.push(`tvg-id="${attr(it.tvgId)}"`);
    attrs.push(`tvg-name="${attr(it.tvgName || it.name)}"`);
    if (it.logo) attrs.push(`tvg-logo="${attr(it.logo)}"`);
    attrs.push(`group-title="${attr(it.group)}"`);
    lines.push(`#EXTINF:-1 ${attrs.join(' ')},${it.name.replace(/[\r\n]/g, ' ')}`);
    lines.push(it.url);
  }
  return lines.join('\n') + '\n';
}

(async () => {
  console.log('Baixando listas públicas do iptv-org...');
  const candidates = [];
  const seenUrl = new Set();
  const seenName = new Set();
  for (const g of GROUPS) {
    let body;
    try { body = await fetchCached(g.url); } catch (e) { console.error('Falha ao baixar', g.url, e.message); continue; }
    let items = parsers.parseContent(body, 'm3u');
    // aleatoriza levemente para diversidade, mantendo os primeiros do Brasil
    if (g.label !== 'Brasil') {
      items = items.map((it, i) => ({ it, k: (i * 2654435761) % 100000 })).sort((a, b) => a.k - b.k).map((x) => x.it);
    }
    let count = 0;
    for (const it of items) {
      if (count >= g.quota) break;
      const group = mapGroup(it.group, g.group);
      const keyName = `${it.name.toLowerCase()}|${group.toLowerCase()}`;
      if (seenUrl.has(it.url) || seenName.has(keyName)) continue;
      // evita canais adultos e conteúdo não-live
      if (it.kind === 'adult') continue;
      seenUrl.add(it.url); seenName.add(keyName);
      candidates.push({ ...it, group, kind: it.kind === 'movie' && g.group === 'Filmes' ? 'movie' : parsers.detectKind(it.name, group, it.url) });
      count++;
    }
    console.log(`${g.label}: ${count} candidatos`);
  }
  console.log(`Total de candidatos: ${candidates.length}. Testando streams (concorrência 60, timeout 6s)...`);
  const started = Date.now();
  let lastLog = 0;
  const results = await health.checkMany(candidates, { concurrency: 60, timeoutMs: 6000 }, (done, total, it, res) => {
    if (done - lastLog >= 100 || done === total) {
      lastLog = done;
      console.log(`  ${done}/${total} testados (${Math.round((Date.now() - started) / 1000)}s)`);
    }
  });
  const online = [];
  for (let i = 0; i < candidates.length; i++) {
    if (results[i] && results[i].online) online.push({ ...candidates[i], health: results[i] });
  }
  console.log(`Online: ${online.length} de ${candidates.length}`);
  // Prioriza Brasil e depois intercala categorias, limitando a 800
  const br = online.filter((x) => x.label === 'Brasil');
  const others = online.filter((x) => x.label !== 'Brasil');
  let selected = [...br];
  // round robin por grupo para diversidade
  const byGroup = new Map();
  for (const it of others) {
    const k = it.group;
    if (!byGroup.has(k)) byGroup.set(k, []);
    byGroup.get(k).push(it);
  }
  const groupKeys = [...byGroup.keys()];
  let added = true;
  while (selected.length < 800 && added) {
    added = false;
    for (const k of groupKeys) {
      const arr = byGroup.get(k);
      if (arr && arr.length) {
        selected.push(arr.shift());
        added = true;
        if (selected.length >= 800) break;
      }
    }
  }
  const finalItems = selected.map((x) => ({
    name: x.name, url: x.url, logo: x.logo, group: x.group, tvgId: x.tvgId, tvgName: x.tvgName,
  }));
  fs.writeFileSync(OUT, writeM3U(finalItems));
  console.log(`Snapshot gravado em ${OUT}: ${finalItems.length} canais`);
  const kinds = {};
  const groups = {};
  for (const it of finalItems) {
    const k = parsers.detectKind(it.name, it.group, it.url);
    kinds[k] = (kinds[k] || 0) + 1;
    groups[it.group] = (groups[it.group] || 0) + 1;
  }
  console.log('Tipos:', kinds);
  console.log('Grupos:', Object.entries(groups).sort((a, b) => b[1] - a[1]).slice(0, 15));
})().catch((e) => { console.error(e); process.exit(1); });
