#!/usr/bin/env node
'use strict';
/** Valida o HTML standalone: scripts compilam (vm.Script) e tags principais balanceadas. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', 'public-standalone', 'iptv-painel.html');
const html = fs.readFileSync(file, 'utf8');
let ok = true;
const scripts = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
if (!scripts.length) { console.error('Nenhum <script> encontrado'); process.exit(1); }
scripts.forEach((s, i) => {
  const code = s.replace(/^<script>/, '').replace(/<\/script>$/, '');
  try { new vm.Script(code, { filename: 'inline-' + i + '.js' }); }
  catch (e) { ok = false; console.error(`script ${i}: ERRO de sintaxe: ${e.message}`); }
});
const pairs = ['html', 'head', 'body', 'style', 'script', 'aside', 'main', 'header', 'nav'];
for (const tag of pairs) {
  const reO = tag === 'script' ? /^\s*<script[\s>]/gm : new RegExp('<' + tag + '[\\s>]', 'g');
  const reC = tag === 'script' ? /^\s*<\/script>/gm : new RegExp('</' + tag + '>', 'g');
  const o = (html.match(reO) || []).length;
  const c = (html.match(reC) || []).length;
  if (o !== c) { ok = false; console.error(`<${tag}> desbalanceado: ${o} vs ${c}`); }
}
const forbidden = ['BEGIN PRIVATE KEY', 'private_key_id', 'IPTV-CDC32-ADMIN'];
for (const f of forbidden) if (html.includes(f)) { ok = false; console.error('Conteúdo proibido no HTML: ' + f); }
console.log(`${path.basename(file)}: ${scripts.length} scripts, ${(html.length / 1024).toFixed(1)} KB -> ${ok ? 'OK' : 'FALHOU'}`);
process.exit(ok ? 0 : 1);
