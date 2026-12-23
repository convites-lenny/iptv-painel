#!/usr/bin/env node
'use strict';
/**
 * Monta a versão em arquivo único (public-standalone/iptv-painel.html)
 * a partir de public-standalone/src/* e do snapshot data/db.json.
 * Uso: node scripts/build-standalone.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'public-standalone', 'src');
const OUT = path.join(ROOT, 'public-standalone', 'iptv-painel.html');

function read(p) { return fs.readFileSync(p, 'utf8'); }

const db = JSON.parse(read(path.join(ROOT, 'data', 'db.json')));
const sources = db.sources.map((s) => ({
  id: s.id, name: s.name, type: s.type, url: s.url || '', enabled: s.enabled !== false,
  note: s.note || '', lastRefreshAt: s.lastRefreshAt || null, addedAt: s.addedAt || null,
}));
const channels = db.channels
  .filter((c) => c.kind !== 'adult')
  .map((c) => ({
    id: c.id, name: c.name, url: c.url, logo: c.logo || '', group: c.group || 'Sem grupo',
    type: c.kind || 'live', source: c.source || '', sourceId: c.sourceId || '',
    tvgId: c.tvgId || '', blocked: !!c.blocked,
  }));
const seed = JSON.stringify({ sources, channels }).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

const css = read(path.join(SRC, 'style.css')) + '\n' + read(path.join(SRC, 'extra.css')) + '\n' + read(path.join(SRC, 'player.css')) + '\n' + read(path.join(SRC, 'cloud.css')) + '\n' + read(path.join(SRC, 'premium.css')) + '\n' + read(path.join(SRC, 'series.css')) + '\n' + read(path.join(SRC, 'mobile.css')) + '\n' + read(path.join(SRC, 'tv.css')) + '\n' + read(path.join(SRC, 'epg.css')) + '\n' + read(path.join(SRC, 'lite.css'));
const qr = read(path.join(SRC, 'qr.js'));
const parsers = read(path.join(SRC, 'parsers.js'));
const app = read(path.join(SRC, 'app.js'));
const series = read(path.join(SRC, 'series.js'));
const tv = read(path.join(SRC, 'tv.js'));
const epg = read(path.join(SRC, 'epg.js'));
const lite = read(path.join(SRC, 'lite.js'));
const iconSvg = read(path.join(SRC, 'icons', 'icon.svg')).trim();
const png192 = fs.readFileSync(path.join(SRC, 'icons', 'icon-192.png')).toString('base64');
const png180 = fs.readFileSync(path.join(SRC, 'icons', 'apple-touch-icon.png')).toString('base64');
const favicon = 'data:image/svg+xml,' + encodeURIComponent(iconSvg);
const appleicon = 'data:image/png;base64,' + png180;
const manifestObj = {
  name: 'Lenny TV', short_name: 'Lenny TV', description: 'Player e painel de listas IPTV — Lenny TV',
  start_url: './', scope: './', display: 'standalone', orientation: 'any',
  background_color: '#120a13', theme_color: '#1a0e1c', lang: 'pt-BR',
  icons: [
    { src: 'data:image/png;base64,' + png192, sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'data:image/svg+xml,' + encodeURIComponent(iconSvg), sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    { src: 'data:image/svg+xml,' + encodeURIComponent(iconSvg), sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
  ],
};
const manifest = 'data:application/manifest+json;base64,' + Buffer.from(JSON.stringify(manifestObj)).toString('base64');
const player = read(path.join(SRC, 'player.js'));
const cloud = read(path.join(SRC, 'cloud.js'));
const server = read(path.join(SRC, 'serverlists.js'));
const premium = read(path.join(SRC, 'premium.js'));
const ai = read(path.join(SRC, 'ai.js'));
let html = read(path.join(SRC, 'template.html'));
const parts = { '{{CSS}}': css, '{{SEED}}': seed, '{{QR}}': qr, '{{PARSERS}}': parsers, '{{APP}}': app, '{{PLAYER}}': player, '{{CLOUD}}': cloud, '{{SERVER}}': server, '{{PREMIUM}}': premium, '{{AI}}': ai, '{{SERIES}}': series, '{{TV}}': tv, '{{EPG}}': epg, '{{LITE}}': lite, '{{FAVICON}}': favicon, '{{APPLEICON}}': appleicon, '{{MANIFEST}}': manifest };
for (const [k, v] of Object.entries(parts)) {
  if (!html.includes(k)) throw new Error('Placeholder ausente no template: ' + k);
  html = html.split(k).join(v);
}
// sanity: nenhum placeholder restante
if (/\{\{(CSS|SEED|QR|PARSERS|APP|PLAYER|CLOUD|SERVER|PREMIUM|AI|SERIES|TV|EPG|LITE|FAVICON|APPLEICON|MANIFEST)\}\}/.test(html)) throw new Error('Placeholder não substituído');
fs.writeFileSync(OUT, html, 'utf8');
console.log(`Gerado ${OUT} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB) — ${channels.length} canais, ${sources.length} fontes`);
// No repositório de deploy (tem scripts/deploy.sh), atualiza também o index.html da raiz
const siteIndex = path.join(ROOT, 'index.html');
if (fs.existsSync(path.join(ROOT, 'scripts', 'deploy.sh'))) {
  fs.writeFileSync(siteIndex, html, 'utf8');
  console.log(`Atualizado ${siteIndex}`);
}
