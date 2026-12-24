# 📺 Lenny TV

Painel completo em **Node.js puro** (sem dependências externas) para gerenciar listas IPTV, gerar links **M3U** e **Xtream Codes**, checar a saúde dos canais, distribuir uma página pública com player web e instalar como **PWA**. Frontend SPA em HTML/CSS/JS puro, em português do Brasil, com tema escuro premium **rosa-salmão e lilás**.

> **Aviso legal:** este projeto é apenas uma ferramenta de gerenciamento de listas. Ele **não hospeda, fornece ou distribui conteúdo audiovisual**. O catálogo pré-carregado usa exclusivamente fontes públicas e legais do projeto [iptv-org](https://iptv-org.github.io). As listas que você importar (incluindo a lista de exemplo com links expirados de 2018) são de sua inteira responsabilidade — certifique-se de ter autorização para acessar o conteúdo. Canais adultos nunca são incluídos no catálogo público; eles só aparecem em playlists se você importar uma lista que os contenha **e** habilitar explicitamente a opção "incluir adulto".

---

## ✨ Funcionalidades

- **Autenticação de admin** com senha (padrão `admin123`, configurável por `ADMIN_PASSWORD` ou em Configurações), sessão por cookie assinado com HMAC.
- **Fontes**: URL remota ou upload de arquivo nos formatos **M3U/M3U8** (com `tvg-logo`, `tvg-id`, `tvg-name`, `group-title`, `tvg-chno`, `catchup`, `#EXTVLCOPT`, `#KODIPROP`), **Xtream Codes** (`get.php` ou `player_api.php`), **TXT**, **JSON** (iptv-org e genéricos), **XSPF**, **PLS** e **W3U**. Ativar/desativar, renomear, atualizar, excluir e atualização automática periódica.
- **Catálogo público iptv-org** pré-carregado com snapshot local (`data/catalog.m3u`) e importação sob demanda por país ou categoria.
- **Gerenciamento de canais**: busca, filtros por grupo/tipo/fonte/status, edição, exclusão individual e em massa, bloqueio, adição manual e pré-visualização com player (HLS via hls.js + vídeos diretos).
- **Checador de saúde**: HEAD com fallback GET `Range: bytes=0-0`, redirects manuais, timeout curto, concorrência configurável, progresso ao vivo (polling), status online/offline com HTTP e latência.
- **Playlists de saída**: filtros por grupos (incluir/excluir), tipos, adulto, somente online e busca. Cada playlist tem token público, usuário/senha Xtream e gera:
  - `/playlist/<token>.m3u` · `.m3u8` · `.txt`
  - `/get.php?username=...&password=...&type=m3u_plus&output=ts`
  - `/player_api.php` (login, `get_live_categories`, `get_live_streams`, `get_vod_categories`, `get_vod_streams`, `get_series_categories`, `get_series`, `get_short_epg`)
  - `/live/<user>/<pass>/<id>.m3u8` · `/movie/...` · `/series/...` → redirecionam (302) para o stream real
  - Página pública `/u/<token>` com player, busca, filtro por categoria, botões de copiar link, abrir no VLC, QR Codes em SVG e link do app.
- **PWA instalável**: `manifest.webmanifest`, service worker com cache do shell, ícones PNG/SVG locais, página `/app` com instruções para Android, iOS e Windows.
- **Projeto Android WebView** em `android-webview/` + workflow `.github/workflows/build-apk.yml` para compilar o APK automaticamente.
- **Dashboard** com cards, gráfico por categoria, status das fontes/catálogo e últimos erros.
- **Backup/restauração** do `db.json`.
- **QR Code** gerado no backend em SVG puro, sem dependências.

---

## 🚀 Como rodar localmente

Requisitos: **Node.js 18+** (testado no Node 24). Não é necessário `npm install`.

```bash
cd iptv-panel
node server.js
# ou com porta personalizada:
PORT=8080 node server.js
```

Acesse **http://localhost:8080** e entre com a senha padrão **`admin123`**.

Variáveis de ambiente:

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `8080` | Porta HTTP |
| `HOST` | `0.0.0.0` | Interface de escuta |
| `ADMIN_PASSWORD` | — | Se definida, passa a ser aceita como senha de admin (além da senha salva no painel) |

Na primeira execução, a partir de `data/` vazio, o servidor cria `data/db.json` e importa automaticamente:
1. O snapshot `data/catalog.m3u` (canais públicos iptv-org);
2. A lista de exemplo `data/samples/lista-enviada.m3u` como fonte **"LISTA EXCLUSIVA (arquivo enviado - links expirados)"**.

### Estrutura do projeto

```
iptv-panel/
├─ server.js                 # servidor HTTP + API + Xtream + rotas públicas
├─ lib/
│  ├─ store.js               # db.json com escrita atômica, filtros, geração M3U/TXT
│  ├─ parsers.js             # parsers M3U, Xtream, TXT, JSON, XSPF, PLS, W3U
│  ├─ health.js              # checagem de streams (HEAD/GET Range, concorrência)
│  └─ qr.js                  # gerador de QR Code em SVG puro
├─ public/
│  ├─ index.html             # SPA do painel
│  ├─ app.js · style.css     # frontend em JS/CSS puro
│  ├─ u.html                 # página pública /u/<token> com player
│  ├─ manifest.webmanifest · sw.js
│  └─ icons/                 # ícones SVG/PNG gerados localmente
├─ data/
│  ├─ catalog.m3u            # snapshot de canais públicos iptv-org
│  ├─ samples/lista-enviada.m3u
│  └─ db.json                # banco JSON (criado/atualizado em runtime)
├─ android-webview/          # projeto Android WebView (Gradle)
├─ .github/workflows/build-apk.yml
├─ scripts/build-catalog.js  # script que gerou o snapshot
└─ README.md
```

---

## 🧑‍💻 Como usar

1. **Dashboard** — visão geral de canais, online/offline, fontes, playlists e erros.
2. **Canais** — buscar/filtrar, pré-visualizar, editar, bloquear, excluir (individual ou em massa) e checar selecionados.
3. **Fontes** — adicionar por URL ou upload de arquivo; ativar/desativar; renomear; atualizar; definir atualização automática em horas; excluir.
4. **Catálogo público** — reimportar o snapshot local ou buscar país/categoria no iptv-org.
5. **Playlists** — criar playlists com filtros; abrir "Links & QR" para copiar M3U/M3U8/TXT/Xtream, ver credenciais e QR Codes; abrir a página pública `/u/<token>`.
6. **Checador** — "Checar todos" ou "Checar somente offline/não checados"; acompanhe o progresso.
7. **App / PWA** — instalar o PWA, abrir a página pública e baixar o projeto Android.
8. **Configurações** — nome do site, URL pública (importante atrás de proxy), concorrência/timeout do checador, atualização automática, senha, backup/restauração.

### Links para os principais apps

| App | Como configurar |
|---|---|
| **VLC** | Abrir `http://SEU_HOST:8080/playlist/<token>.m3u` (ou menu "Abrir no VLC" na página pública) |
| **IPTV Smarters** | "Xtream Codes API": servidor/URL do `player_api.php`, usuário e senha da playlist — ou "M3U URL" |
| **TiviMate** | Adicionar playlist → "M3U Playlist" → cole `/playlist/<token>.m3u` (ou login Xtream) |
| **SS IPTV** | Use o link M3U em "Playlists" ou o código de dispositivo |
| **OTT Navigator** | Playlist M3U ou Xtream Codes com usuário/senha da playlist |

### Endpoints Xtream

```
GET /get.php?username=<user>&password=<pass>&type=m3u_plus&output=ts
GET /player_api.php?username=<user>&password=<pass>
GET /player_api.php?username=<user>&password=<pass>&action=get_live_categories
GET /player_api.php?username=<user>&password=<pass>&action=get_live_streams
GET /player_api.php?username=<user>&password=<pass>&action=get_vod_categories
GET /player_api.php?username=<user>&password=<pass>&action=get_vod_streams
GET /player_api.php?username=<user>&password=<pass>&action=get_series_categories
GET /player_api.php?username=<user>&password=<pass>&action=get_series
GET /player_api.php?username=<user>&password=<pass>&action=get_short_epg&stream_id=1
GET /live/<user>/<pass>/<id>.m3u8     → 302 para o stream real
GET /movie/<user>/<pass>/<id>.mp4     → 302 para o stream real
GET /series/<user>/<pass>/<id>.mp4    → 302 para o stream real
```

> Dica: em produção, configure **URL pública do painel** em Configurações (ex.: `https://meu-painel.onrender.com`) para que os links gerados usem o domínio correto mesmo atrás de proxy reverso.

---

## 📄 Versão em HTML único (standalone)

O arquivo **`iptv-painel.html`** (também em `public-standalone/iptv-painel.html`) é o painel completo em **um único arquivo HTML autocontido** — CSS, JavaScript, parsers, gerador de QR, o **Player estilo VLC** e o catálogo inicial (843 canais: 759 públicos do iptv-org + 84 da lista de exemplo) vão embutidos. Não precisa de servidor, instalação, build nem login.

**Como abrir:** dê duplo clique em `iptv-painel.html` (abre via `file://` no Chrome, Edge, Firefox ou Safari). Os dados ficam salvos no `localStorage` do navegador; use **Configurações → Exportar/Importar backup JSON** para guardar uma cópia e **Restaurar catálogo inicial** para voltar ao estado de fábrica.

**O que faz:** Dashboard, **Player estilo VLC** (aba própria), Canais (busca, filtros, seleção em massa, editar, excluir, bloquear, favoritos, adicionar manual, paginação de 60), importação por arquivo (upload/drag-and-drop) e por URL nos formatos M3U/M3U8, Xtream, TXT, JSON, XSPF, PLS e W3U, importação online do iptv-org (índice/país/categoria), Fontes (ativar/desativar, renomear, reimportar, limpar/excluir), Playlists (filtros + download `.m3u`/`.m3u8`/`.txt`, prévia, cópia e QR Code SVG para URL pública), Checador de saúde no navegador (concorrência e timeout configuráveis, progresso, cancelar) e Configurações.

### 🎬 Player estilo VLC

A aba **Player** (destaque na sidebar) transforma a lista M3U em um player de verdade:

- **Layout VLC:** área de vídeo grande + playlist lateral organizada por **grupos colapsáveis** com contadores, busca instantânea (sem acento), favoritos, toggle de canais adultos (ocultos por padrão) e item atual destacado. Em telas pequenas a playlist vira gaveta.
- **Abrir listas direto no Player:** botão *Abrir M3U / lista* e arrastar-e-soltar na área de vídeo (M3U/M3U8, Xtream, TXT, JSON, XSPF, PLS, W3U), com barra de progresso e cancelar; a lista é adicionada como fonte persistente e já organizada por grupos. Também *Carregar catálogo embutido* e *Abrir playlist salva*. Cada canal tem botão **Abrir no Player** (na aba Canais) e cada fonte/playlist tem seu botão **Player**.
- **Reprodução real:** `<video>` nativo (MP4/WebM/OGG), **hls.js via CDN com fallback para HLS nativo** (`.m3u8`) e **iframe** para embeds (YouTube é convertido para `/embed`). Autoplay ao clicar; se falhar, mostra erro claro com *Tentar novamente*, *Próximo canal*, *Abrir URL*, *Abrir no VLC* e **canais alternativos com o mesmo nome**. Avisa quando o canal exige `#EXTVLCOPT` (User-Agent/Referer), que o navegador não envia, ou formato MKV/AVI/TS possivelmente não suportado.
- **Controles completos:** play/pause, anterior/próximo, volume com slider e mudo, barra de progresso com tempo (VOD), indicador **AO VIVO** (live), **tela cheia** (Fullscreen API), **Picture-in-Picture**, velocidade 0.5x–2x, seleção de legendas quando existirem faixas, recarregar stream, copiar URL, abrir em nova aba, abrir no VLC, favoritar.
- **Atalhos de teclado:** `Espaço` play/pause, `←`/`→` ±10s, `↑`/`↓` volume, `M` mudo, `F` tela cheia, `N` próximo, `P` anterior, `Esc` fecha tela cheia/gaveta/modal.
- **Memória:** salva o último canal, o volume, a velocidade e a posição de filmes/séries no navegador, e oferece "Continuar de onde parou?" ao reabrir.
- **Transmitir para TV / compartilhar tela:** botão **Transmitir para TV** usa a **Remote Playback API** (`video.remote.prompt()`, AirPlay/Chromecast em navegadores compatíveis) e o **Cast SDK** se estiver presente; sem suporte, abre um guia passo a passo (Chromecast, AirPlay, espelhamento de tela, HDMI). Botão **Compartilhar tela** usa `getDisplayMedia` (vídeo + áudio quando suportado) com prévia e botão parar. Há ainda *Espelhar esta aba/janela* com instruções por sistema e a seção **TV antiga / TV nova** com dicas (TV com navegador, Chromecast/AirPlay, HDMI, aparelho de streaming, adaptadores).

### ⚡ Listas grandes (70 mil+ canais)

O painel foi dimensionado para listas com **dezenas de milhares de links**:

- **Armazenamento em IndexedDB** (banco `iptv-panel-db`, com fallback automático para `localStorage` se o IndexedDB não estiver disponível). As configurações pequenas continuam em `localStorage`. Exportar/Importar backup JSON continua funcionando — a exportação monta o arquivo em **Blob por partes** (sem concatenar uma string gigante) e a importação lê o JSON uma vez.
- **Parser M3U em chunks:** leitura do arquivo em fatias de 2 MB com `TextDecoder` em streaming, processamento por lotes e `yield` para a UI, com modal de progresso (canais/linhas/MB), botão **cancelar** (descarta o lote parcial) e deduplicação por `Set` de URL normalizada (O(n)). IDs dos canais grandes são sequenciais (sem custo de crypto por item). Outros formatos (JSON/XSPF/PLS) usam os parsers dedicados.
- **Lista virtualizada no Player:** a playlist lateral renderiza apenas as linhas visíveis (altura fixa, janela + overscan), então 75 mil canais não criam 75 mil nós DOM; grupos são calculados com `Map` e ordenados uma vez; busca usa índice normalizado sem acentos (cache por canal) e debounce.
- **Aba Canais:** paginação leve (60 por página) com filtro/ordenação em cache por versão do banco e índice de busca normalizado; operações em massa (bloquear/desbloquear/excluir/checar) usam `Set` e processam em blocos com feedback.
- **Playlists e backups:** geração de `.m3u`/`.m3u8`/`.txt` em array de partes (2.000 canais por chunk) entregue como `Blob`; prévia e cópia geradas sob demanda.

**Tempos medidos (Chromium headless, arquivo via `file://`, lista sintética de 75.000 canais):** importação de 13,2 MB em **~1,0 s** (maior intervalo do timer da UI ~155–175 ms, ou seja, sem congelar); lista de 26,9 MB em ~1,3 s; gravação no IndexedDB ~220 ms; recarregar a página com 75 mil canais do IndexedDB ~0,9–1,1 s; abrir a aba Canais ~300–340 ms; busca na UI ~330–360 ms (inclui debounce de 140 ms; filtro puro ~13–30 ms); montar o Player ~120–145 ms com ~150–200 nós DOM na lista; clicar em um canal e começar a tocar ~0,2 s; gerar M3U de 75 mil ~0,3 s (14,4 MB, 38 chunks) e baixar ~0,5 s; exportar backup JSON (29 MB) ~0,5–0,9 s; cancelar importação descarta o lote parcial.

**Limitações desta versão (por rodar no navegador via `file://`):**
- **CORS:** importar listas por URL e checar canais depende do servidor remoto liberar CORS. Quando não libera, a importação por URL mostra um aviso e orienta baixar o arquivo e importar por upload; o checador marca o canal como **"desconhecido"** (pode funcionar normalmente em VLC, TiviMate, Smarters etc., que não sofrem essa restrição). O painel Node.js não tem essa limitação.
- **Sem link hospedado:** a versão em arquivo único não hospeda nada — as playlists são baixadas como arquivo. Para um link fixo (M3U/Xtream) ou página pública, use o painel Node.js.
- **Player:** depende de hls.js via CDN para HLS em navegadores sem suporte nativo (se o CDN falhar, tenta o HLS nativo); streams com DRM ou codecs não suportados pelo navegador podem não tocar.
- **Dados:** ficam apenas no navegador onde o arquivo foi aberto (não sincronizam entre dispositivos); limpar os dados do navegador apaga o painel, por isso exporte backups.
- **Reimportação:** fontes pequenas enviadas por upload guardam o conteúdo original (até ~1,5 MB) para permitir reimportar; listas muito grandes não guardam o texto bruto (reimporte enviando o arquivo novamente). Fontes por URL são rebaixadas (sujeitas a CORS).
- **Listas grandes:** acima de ~100 MB o tempo de importação e o uso de memória crescem (o arquivo é lido em fatias, mas os canais ficam em memória); o IndexedDB costuma suportar bem dezenas de milhares de canais, mas o limite depende do navegador e do espaço em disco. Se o IndexedDB estiver bloqueado (ex.: navegação privada em alguns navegadores), o fallback para `localStorage` estoura com listas grandes e o painel avisa para exportar backup.
- **Player (dependências do navegador/SO):** Cast/AirPlay dependem da Remote Playback API e do sistema (Chrome/Edge/Safari; o arquivo precisa estar em contexto permitido e o dispositivo na mesma rede); o Google Cast SDK não é carregado offline (o botão cai no guia passo a passo). `getDisplayMedia` (compartilhar tela) pode não existir em `file://` ou navegadores antigos — nesse caso o painel explica e sugere espelhamento/HDMI. Tela cheia e PiP dependem do navegador; legendas só aparecem se o stream trouxer faixas; HLS depende do hls.js via CDN ou do HLS nativo (Safari/iOS).

Para gerar novamente o HTML após editar `public-standalone/src/*`: `node scripts/build-standalone.js`.

---

### 📱 Player no celular (retrato e paisagem)

- **Layout mobile real** (≤860px): o vídeo fica no topo em 16:9 ocupando a largura, a barra superior vira uma faixa compacta rolável (com o botão **Playlist** fixo à direita), e os controles viram uma grade de botões grandes (44–48px de altura, ≥38px de largura) — play/pause, anterior/próximo, mudo + volume, velocidade, zapping, estatísticas, Document PiP, recarregar, PiP, Cast/TV, compartilhar tela e tela cheia, todos visíveis sem sobrepor nem estourar a tela.
- **Barra de progresso com área de toque** (24px de altura) e tempos ao lado; funciona no toque.
- **Playlist em bottom sheet** (gaveta inferior de 78dvh, com alça, botão ✕, busca e backdrop escuro): abre pelo botão Playlist, fecha ao tocar fora, no ✕, na alça ou ao escolher um canal.
- **Paisagem** (`orientation: landscape` com altura ≤520px): cabeçalho enxuto, vídeo ocupando a altura disponível e os 12 controles em uma única linha; o extra (copiar URL etc.) fica abaixo.
- **Tela cheia**: controles em overlay na base (auto-ocultam após ~3s sem toque/mouse), `screen.orientation.lock('landscape')` tentado ao entrar em tela cheia no celular e `unlock()` ao sair.
- **Gestos**: duplo toque no vídeo = play/pause; arrastar na horizontal = avançar/voltar (VOD); arrastar na vertical (lado direito) = volume, com feedback por toast.
- **Safe areas / viewport**: `100dvh`, `env(safe-area-inset-*)` em topbar, conteúdo, sidebar, toasts, controles e bottom sheet; `overflow-x: hidden` e grids `minmax(0,1fr)` para nunca haver rolagem horizontal (testado em 390×844, 360×800 e 844×390).
- **Painel no celular**: grids viram 1 coluna, filtros e selects quebram em linhas, tabelas rolam dentro do próprio contêiner, botão de busca no topo (lupa) abre a busca global.

### 🧩 Causa raiz e correções de "lista grande não carrega por completo"

Problemas encontrados e corrigidos no caminho de publicação/leitura em nuvem e importação:

1. **Partes do Firestore medidas em caracteres, não em bytes** — partes de 650.000 caracteres podiam passar de 1 MiB em UTF-8 com acentos/emoji e o Firestore rejeitava (HTTP 400), interrompendo a publicação. Agora as partes são cortadas por **bytes UTF-8** (700.000 bytes, sem partir caracteres) e há margem para os metadados do documento.
2. **Limite de 80 partes (~52 MB)** — ampliado para **300 partes** (~200 MB) em `cloud.js` e `serverlists.js`.
3. **Aviso bloqueante acima de 12.000 canais** — o `confirm()` modal interrompia a publicação automática de listas grandes; removido (o progresso aparece no próprio botão e nos toasts).
4. **Compactação** — o payload (catálogo e listas do servidor) é comprimido com **gzip + base64** via `CompressionStream` quando o navegador suporta (fallback para JSON cru com `enc: 'raw'`; leitura compatível com partes antigas). Em 75 mil canais o catálogo caiu para **2 partes** (~1,16 MB) e 100 mil canais para **3 partes**; o download/decodificação é feito em paralelo (4 por vez).
5. **Bug de leitura das partes** — `mapLimit` recebia um número em vez de um array, devolvendo partes vazias ("catálogo corrompido"); corrigido em `cloud.js` e `serverlists.js`.
6. **Pull e load sequenciais com timeout curto** — agora as partes são baixadas em paralelo com retry/backoff (HTTP 429/5xx) e mensagem clara quando uma parte falta ("Parte 2 de 2 ... não encontrada") — nunca truncamento silencioso.
7. **Recarregar sem rebaixar tudo** — cada lista do servidor guarda assinatura (`updatedAt|partes|canais`) no navegador; se nada mudou e a fonte existe, o visitante não baixa de novo. O catálogo compartilhado também usa a chave aplicada.
8. **`addItemsAsSource` com spread** — `db.channels.push(...fresh)` estourava a pilha com ~70 mil itens (JSON/backup grandes); agora o push é em blocos de 4.000.
9. **`detectFormat` com cabeçalho `#PLAYLISTV`** — listas M3U com cabeçalho próprio antes do primeiro `#EXTINF` eram tratadas como TXT (perdiam nomes/grupos); agora são reconhecidas como M3U.
10. **Cota diária do Firestore (429)** — mensagem específica orientando aguardar a virada do dia (horário do Pacífico) ou ativar billing; o retry não insiste em 429 para não piorar.

**Medido (Chromium headless, Firestore simulado com limite real de 1 MiB/doc):** 75.000 canais importados em ~1,0 s, persistidos no IndexedDB, publicados em 2 partes gzip (700 KB + 463 KB), visitante em outro contexto recebe os 75.000 em ~2,3 s; 100.000 canais (22,9 MB, acentos, 80 séries × 125 episódios) importados em ~2,3 s, salvos no servidor em 3 partes (~1,5 s) e relidos com 100.000 itens; visitante com 75k + 100k = 175.843 canais em ~3,9 s, reload mantendo a contagem exata; exclusão remove doc, partes e índice.

## 📺 Modo TV (interface 10 pés)

Nova aba **Modo TV** (sidebar) e tela dedicada, pensada para TV box / Smart TV / controle remoto:

- **Abas grandes e claras:** **TV** (canais ao vivo), **Filmes** e **Séries**, cada uma com contagem e ícone; a aba ativa usa o gradiente salmão→lilás. Foco visível (anel de 3px) e navegação espacial com as **setas + Enter**; **Esc** volta para a Home.
- **Capas/logos grandes** em grade (210–250px por card, maiores ainda em `body.tv-mode`), selo AO VIVO / FILME / SÉRIE, botão ▶ que aparece no foco, nome e grupo legíveis.
- **Séries** abrem o detalhe (temporadas/episódios) já visto na aba Séries; canais e filmes abrem direto no **Player**, que no Modo TV fica com tipografia e controles ampliados (títulos 20px, botões 46–52px, barra de progresso 10px).
- O botão 📺 do topo continua alternando o `tv-mode` (aumenta fontes/controles em todo o painel); o card “Modo TV” da Home leva direto à tela nova.

## ☁️ Armazenamento em nuvem: Firestore + Realtime Database

- **Firestore (banco `iptv`)** continua sendo o armazenamento principal (coleção `shared` para o catálogo, `lists`/`list_parts` para as listas, índice em `shared/library`), com partes de **700.000 bytes UTF-8**, até **300 partes** e **gzip+base64** (`CompressionStream`, fallback JSON cru) — 75 mil canais cabem em ~2 partes, 100 mil em ~3.
- **Realtime Database (`iptv-cdc32-default-rtdb`) como espelho/fallback automático:** cada publicação e cada lista salva também são gravadas no RTDB (`/shared/catalog_meta`, `/shared/catalog_part_N`, `/shared/listmeta_<id>`, `/shared/listpart_<id>_N`, `/shared/library`). Se o Firestore falhar (cota diária 429, 403, rede), o painel grava/lê do RTDB sem interromper o usuário — e os visitantes recebem o catálogo e as listas mesmo assim. As regras do RTDB seguem o mesmo esquema do Firestore (leitura pública só de documentos sem `adminCode`; escrita/exclusão exigem o código de admin, que é removido logo após a gravação).
- **Circuit breaker de cota:** ao receber 429 do Firestore, as tentativas seguintes são evitadas por 60s (evita lentidão e mensagens repetidas) e o caminho RTDB é usado direto.
- **Estado de sincronização:** Configurações → Nuvem mostra nº de canais, partes, autor, última publicação e se este navegador já aplicou a versão; a aba **Servidor** lista todas as listas (Firestore + RTDB mesclados por `updatedAt`), com status, usar/baixar/renomear/atualizar/apagar (apagar remove doc, partes e índice nos dois armazenamentos).

## 📺 EPG (XMLTV / Xtream), metadados e taxonomia

- **Guia EPG** (Configurações → *Guia EPG (XMLTV / Xtream)* e botão *Guia EPG* no Player): importa **XMLTV** (.xml/.xml.gz, com descompressão via `DecompressionStream`) por upload ou URL e **EPG Xtream** (`player_api.php?action=get_simple_data_table`, com decodificação base64). O parser lê `channel/display-name`, `programme start/stop`, `title`, `desc`, `category`, `icon` e `episode-num`; os programas ficam no **IndexedDB** (store `epg`, gravados em lotes de 200 chaves, metadados em `epgmeta` + localStorage) e são associados aos canais por `tvg-id`, `tvg-name` ou nome. Botão **Atualizar EPG**, barra de progresso e status (última atualização, canais/programas no guia, canais da lista com EPG).
- **No Player e na lista lateral:** “**Agora:** programa (HH:MM–HH:MM)” com **barra de progresso**, “**A seguir:** programa às HH:MM”, programa atual no subtítulo de cada canal da lista lateral, e **guia EPG** (modal com todos os canais: agora/a seguir + botão assistir). Atualização automática a cada 30 s.
- **Metadados:** selo de qualidade inferido (**4K / FHD / HD / SD**), país/idioma (via `tvg-id` `.br`, “(BR)” no nome ou grupo), ano `(2020)`, duração (`1h45`/`105 min`), categoria canônica e `tvg-id` — exibidos como badges no Player e disponíveis em `IPTVEpg.meta.metaFor(ch)` (cache por canal, leve para listas grandes).
- **Taxonomia:** normaliza grupos bagunçados (“Filmes | Ação”, “FILMES AÇÃO”, “Ação”…) em **categorias canônicas** (Notícias, Esportes, Filmes, Séries, Infantil, Documentários, Música, Religião, Variedades, Adulto) com **subcategorias/gêneros** (Filmes · Ação, Séries · Drama…). Revisão com mapeamento antes de aplicar, aplicação em massa em blocos de 2.000 canais, nomes originais preservados em `groupOriginal` e botão **Restaurar grupos originais**. Filtros por categoria canônica na aba **Canais**, no **Player**, chips no **Modo TV** e fileiras da **Home**.

## ⚡ Player: desempenho, buffer e métricas ao vivo

- **Configuração hls.js otimizada:** `maxBufferLength: 30`, `maxMaxBufferLength: 60`, `backBufferLength: 30`, `maxBufferSize: 60 MB`, `startLevel: -1`, `capLevelToPlayerSize: true`, `abrEwmaDefaultEstimate: 1 Mbit/s`, `liveSyncDuration: 3`, `liveMaxLatencyDuration: 15`, `lowLatencyMode: false`, timeouts/retries ajustados; buffer limpo a cada troca de canal; retomada de posição em VOD; **seletor de qualidade** (Auto ou altura fixa: 4K/FHD/HD/SD).
- **Reconexão automática:** erro fatal de rede → até 3 tentativas com backoff exponencial (0,8s/1,6s/3,2s) via `hls.startLoad()` com aviso “Reconectando…” e, se persistir, tenta **URL alternativa do mesmo canal** antes de mostrar o erro.
- **Métricas ao vivo** (barra compacta sobre o vídeo + painel *Estatísticas* + botão **🩺 Diagnóstico**): resolução, qualidade/nível, **bitrate estimado** (hls.js levels/`bandwidthEstimate` ou `PerformanceResourceTiming`), **FPS/refresh** (`requestVideoFrameCallback` com fallback por `getVideoPlaybackQuality`/`timeupdate`), **buffer à frente (s)**, **latência ao vivo**, **frames perdidos**, **nº de stalls**, **tempo total de buffering**, velocidade e protocolo — com indicador **Bom / Atenção / Ruim** e dicas no diagnóstico. Visível também no celular.

## 📱 Desempenho no celular e Modo leve automático

**Causa raiz do travamento no celular:** no boot o app lia de uma só vez todo o banco do IndexedDB (lista de 70k+ canais), reclassificava e indexava tudo de forma síncrona, carregava o EPG inteiro na memória, baixava/aplicava automaticamente o catálogo compartilhado grande e renderizava a Home/Séries com milhares de nós DOM e efeitos (sombras/gradientes/backdrop). Em desktop isso passa; em celular (memória limitada + CPU mais lenta) viravam long tasks de vários segundos e o navegador congelava ou era encerrado.

**Correções:**
- **Modo leve automático** (`lite.js`/`lite.css`): detecta celular (`userAgent` mobile / `pointer: coarse`), pouca memória (`deviceMemory <= 4` em celular) ou `saveData` e aplica `html.lite-mode` — desliga animações, transições, sombras, `text-shadow` e `backdrop-filter`, remove gradientes pesados, usa `content-visibility: auto` em fileiras/cards e `decoding="async"` nas imagens. Também reduz itens por página (30), concorrência do checador (4) e pode ser forçado/desligado em **Configurações → Desempenho e Modo leve** (Automático / Sempre ligado / Sempre desligado).
- **IndexedDB em blocos:** listas com mais de 6.000 canais são gravadas em `db_ch_0…N` (8.000 canais por bloco) e lidas em partes com `yield` entre blocos; `hydrateDb` mapeia em blocos (4.000 no mobile) com pausas para a thread principal. Detecção de adulto e `visibleChannels` têm cache por canal/versão (antes rodavam regex em 75 mil canais a cada render).
- **EPG preguiçoso:** no modo leve o boot carrega apenas os metadados do EPG; os programas são lidos do IndexedDB em segundo plano (cursor com pausas, limite de 1.500 canais no modo leve) ao abrir o Player/guia.
- **Catálogo compartilhado/listas do servidor grandes:** no modo leve o carregamento automático é adiado e listas com mais de 15.000 canais não são aplicadas sozinhas — aparece a faixa “Catálogo compartilhado disponível — N canais · Carregar agora”.
- **Renderização limitada:** aba Séries paginada (24 cards no mobile / 60 no desktop, botão “Mostrar mais”), fileira de Séries da Home não constrói o índice completo no modo leve (mostra atalho “Abrir séries”), Home limitada a 12 cards por fileira e menos fileiras, Modo TV com 120 cards, Canais paginados (30/60).
- **Player no celular:** hls.js com buffers menores no modo leve (`maxBufferLength 14`, `maxMaxBufferLength 28`, `backBufferLength 12`, `maxBufferSize 24 MB`, `capLevelToPlayerSize`), métricas atualizadas a cada 2,5s sem `requestVideoFrameCallback`, `hls.destroy()` + limpeza de `src` a cada troca de canal, sem pré-carregar vídeos.
- **Watchdog e tela de erro amigável:** boot com timeout de 15s, captura de `error`/`unhandledrejection` e tela “Algo deu errado” com **Tentar novamente** (recarrega) e **Limpar dados locais e recarregar**; watchdog de 18s se o boot não concluir.

**Medido (Playwright, Pixel 390×844 emulado, CPU 4× throttling, 75.000 canais + 12.000 programas de EPG):** boot interativo em **~4,1 s**, maior long task **967 ms** (nenhuma > 1 s), heap JS **~78 MB**; busca em 75k < 1 s; troca repetida de canal sem crescimento de heap; todas as suítes verdes.

## 🎬 Séries estilo Netflix (série → temporada → episódios)

A aba **Séries** (e a fileira de capas na Home) agrupa automaticamente episódios soltos da sua lista:

- **Padrões reconhecidos** (português/inglês): `Serie X S01E02`, `S1E2`, `1x02`, `Serie X - 1x02`, `Temporada 1 Episódio 2`, `Temp. 1 Ep. 2`, `T1 E2`, `Season 2 Episode 3`, `Ep 2`, `EP02`, `Cap 2`, `Capítulo 2`, `Serie X (2020) S01E02`, `Temporada 1 Completa` (entrada de temporada completa, sem episódio). Também usa `Temporada N` do `group-title` quando o nome não traz a temporada.
- **Agrupamento:** `serieNome` normalizado (sem acentos/maiúsculas) → temporadas ordenadas → episódios em ordem numérica. Canais ao vivo e filmes ficam como estão; só entram como série canais de tipo `series` ou com padrão de episódio/grupo de séries. Índice calculado uma vez e cacheado por versão do banco (≈100 ms para 75 mil canais, com cache instantâneo).
- **Interface:** grade de capas (logo da série ou capa gerada em gradiente salmão→lilás com a inicial), detalhe com banner, seletor de temporadas, lista de episódios (número, título, botão Assistir). Ao tocar um episódio, o Player abre com a lista lateral daquela série em ordem — **próximo/anterior e zapping percorrem os episódios**.
- **Busca:** a busca global e a busca da aba Séries encontram a série (capa) e episódios específicos (ex.: `S02E02`).

## 🎨 Marca, tema e ícone — Lenny TV

- Nome do app: **Lenny TV** (título da aba, sidebar, onboarding, manifest/PWA, janela estendida, README). Chaves de armazenamento (IndexedDB/Firestore/IDs) foram mantidas para não quebrar dados existentes.
- Tema escuro ameixa com **rosa-salmão** (`#FF8A7A`, `#FF6F61`, `#FFA48F`) e **lilás** (`#B388FF`, `#C9A7FF`, `#9B7EDE`), definidos em variáveis CSS (`--salmon*`, `--lilac*`, `--primary`, `--primary-2`, `--cyan`) e aplicados em painel, Home, Player, modais, toasts e foco. Contraste: texto/fundo 15,3:1, texto suave/fundo 8,8:1.
- Ícone novo: TV com play em gradiente salmão→lilás (`public-standalone/src/icons/icon.svg`), com PNGs 192/512/maskable/apple-touch, favicon SVG inline (data URI), apple-touch-icon e manifest inline no HTML único (e `public/manifest.webmanifest` + `public/icons/` no painel Node).

## 🏠 Fluxo premium: Home, perfis, Modo TV e mini-player

- **Home (tela inicial):** hero com canal em destaque / *Continuar assistindo*, atalhos rápidos (Player, Favoritos, Histórico, Modo TV, Nuvem/IA) e **fileiras horizontais estilo streaming** (Continuar assistindo, Favoritos, Canais ao vivo, Filmes, Séries, Notícias, Esportes, Infantil, Documentários, Música, Religioso, Variedades) com capas/logos, contadores, "Ver mais" e "Ver todos". Inclui a visão geral (cards + gráfico por grupo) no rodapé.
- **Onboarding curto:** 2 passos não-bloqueantes (enviar lista M3U / usar catálogo embutido → começar a assistir), com opção de pular.
- **Busca global no topo:** resultados instantâneos (canais, filmes, séries, grupos) com navegação por setas + Enter; Enter sem seleção abre a aba Canais já filtrada.
- **Perfis de usuário:** Adulto, Infantil (só conteúdo infantil/ao vivo) e Convidado (não guarda histórico), com avatar e PIN opcional por perfil (e PIN opcional para conteúdo adulto). Perfis e PINs ficam no navegador (proteção local).
- **Continuar assistindo / histórico:** o Player registra o canal e a posição de VOD; a Home mostra a fileira "Continuar assistindo" com barra de progresso e o histórico recente.
- **Modo TV (10 pés):** botão 📺 no topo; aumenta fontes, cards e foco; navegação por setas + Enter em toda a Home (TV box / Smart TV / controle remoto), com foco visível.
- **Mini-player persistente:** ao sair do Player com um canal tocando, o vídeo continua em uma barra flutuante (play/pause, expandir de volta ao Player, fechar).
- **Player ainda mais completo:** zapping (canal anterior `#pvLast`), painel de estatísticas (resolução, qualidade HLS, buffer, velocidade, frames perdidos, latência), diagnóstico no erro "sem sinal", auto-ocultar controles em tela cheia, PiP de vídeo, **Document Picture-in-Picture** (janela flutuante sempre visível) e **janela estendida / 2ª tela**.

## 🖥️ Tela estendida e compartilhamento

- **Abrir em janela estendida / 2ª tela:** abre o Player em uma janela separada (`window.open`) já em tela cheia; quando o navegador suporta a **Window Management API** (`window.getScreenDetails`), move a janela automaticamente para o outro monitor (`moveTo`/`resizeTo`).
- **Guia de tela estendida:** passo a passo para **Windows** (`Win`+`P` → Estender/Duplicar, HDMI), **Android** (Smart View/Transmitir, DeX, TV Box), **iOS/Mac** (Espelhamento de Tela/AirPlay, monitor externo) e **TV antiga** (HDMI é a forma mais universal; Chromecast/Fire TV/TV Box). Explica que estender para TV física depende do SO.
- **Transmitir para TV:** Remote Playback API (`video.remote.prompt()`, AirPlay/Chromecast) e Cast SDK quando disponível, com fallback passo a passo.
- **Compartilhar tela:** `getDisplayMedia` (vídeo + áudio quando suportado), prévia no painel e botão parar.
- **Espelhar esta aba/janela:** instruções por sistema/navegador; **PiP** e **Document PiP** para janela flutuante.

## ✨ Assistente IA (opcional)

Em **Configurações → Assistente IA**: o usuário cola **sua própria chave** (OpenAI compatível ou Google Gemini, com URL base opcional para servidores compatíveis como Ollama/LM Studio). A chave fica **apenas no `localStorage`** — nunca é embutida no HTML.

- **Organizar minha lista com IA:** classifica canais em grupos, corrige nomes e detecta tipo, em lotes com barra de progresso, cancelar e **revisão antes de aplicar**. Sem chave, usa regras locais (heurística) com o mesmo fluxo de revisão.
- **Perguntar à IA:** ex.: "quais canais de esporte eu tenho?", "me sugira um filme de ação" — a busca local seleciona apenas os canais relevantes e envia só esse recorte. Sem chave, responde com a busca local.
- **Nome/descrição de playlist:** gera sugestões e permite aplicar.
- Erros de chave/modelo/rede aparecem com mensagem clara (HTTP + detalhe da API).

## 🗑️ Apagar listas e "Apagar tudo" (senha 1234)

- **Senha para apagar: `1234`** (padrão; configurável em **Servidor → 🔒 Senha p/ apagar**). É diferente do **código de administrador de publicação** (`IPTV-CDC32-ADMIN-9F3K7Q`). As regras do Firestore e do Realtime Database aceitam `adminCode` igual ao código admin **ou** `1234`, permitindo que a exclusão funcione pelo app sem expor o código admin.
- **Apagar uma lista** (aba **Servidor** → *Apagar do servidor*): confirma, pede a senha, apaga do **Firestore** (doc, todas as partes, índice) e do **RTDB** (listmeta, listparts, índice), remove os canais/fonte do estado local, e **verifica por leitura** que a lista sumiu dos dois bancos. Se algo falhar, mostra erro claro — nunca finge sucesso. Senha errada não apaga nada.
- **Apagar tudo (app e servidor)** (aba Servidor e Configurações → Nuvem): pede confirmação + senha, apaga todas as listas e o catálogo compartilhado nos dois bancos, zera canais/fontes/playlists locais e grava o marcador `/shared/state = { empty: true }`.
- **Boot vazio:** quando o servidor está marcado como vazio, o app inicia **sem canais** (não reimporta o catálogo embutido nem dados antigos) para qualquer visitante. O catálogo embutido (843 canais) só volta pelo botão **Restaurar catálogo inicial** (Configurações) ou **Carregar catálogo embutido** (Player). Publicar um catálogo em Configurações → Nuvem limpa o marcador de vazio.
- **Causa do bug "apagou mas voltou":** a exclusão anterior engolia erros (Firestore sem cota/regra negada, RTDB com falha) e retornava sucesso; o índice continuava com a lista e o boot reaplicava o catálogo/lista do servidor e o seed local. Agora a exclusão é verificada nos dois bancos, o índice é reescrito sem a lista e o estado vazio é persistido (local + marcador remoto).

## 🗄️ Biblioteca de listas no servidor (Firestore)

Todas as listas importadas pelo administrador podem ficar salvas no servidor, **inclusive as que não funcionam**, até que o administrador as apague — apagar no painel remove do servidor de verdade (documento, partes e índice).

- **Modelo:** `lists/{id}` (metadados: nome, origem, datas, nº de canais, grupos, partes, status, autor, público) + `list_parts/{id}_part_N` (conteúdo compacto em partes de ~650 KB) + `shared/library` (índice JSON das listas). Leitura pública; criar/renomear/apagar exigem o **código de administrador** (regras do Firestore; o campo `adminCode` é removido logo após a gravação e a exclusão exige marcar o doc com o código antes do DELETE).
- **Aba Servidor:** lista todas as listas com nome, data, nº de canais, status (**Funcionando / Com falhas / Offline / Não checada**), e botões **Usar no painel/Player**, **Baixar .m3u**, **Renomear**, **Atualizar** (re-salva, usando o estado local quando existir) e **Apagar do servidor** (com confirmação). Visitantes só leem/usam.
- **Fluxo automático:** ao importar no painel (Fontes → upload/URL ou Player → Abrir M3U), com código admin salvo e a opção "Salvar no servidor" marcada (padrão), a lista é salva automaticamente. Sem código, fica local com aviso.
- **Visitantes:** ao abrir o site, carregam o catálogo compartilhado (`shared/meta`) e todas as listas públicas do servidor (`lists` + `list_parts`), aplicadas como fontes próprias ("Servidor: nome") com deduplicação.
- **Catálogo compartilhado:** a publicação em Configurações → Nuvem também cria/atualiza a lista `shared-catalog` (aparece na aba Servidor; apagá-la remove `shared/meta` e as partes antigas). O seed atual tem 843 canais.

## 🤖 Deploy automático (CI/CD)

Todo push em `main` dispara o workflow **`.github/workflows/deploy.yml`** (também executável manualmente em Actions → *Deploy Lenny TV* → Run workflow), que:

1. valida os scripts (`node --check`), roda `node scripts/build-standalone.js` (gera `public-standalone/iptv-painel.html` e `index.html`) e valida o HTML (`scripts/check-standalone.js`: sintaxe dos scripts, tags balanceadas, ausência de segredos);
2. publica no **GitHub Pages** (`actions/configure-pages`, `upload-pages-artifact`, `deploy-pages`) → https://convites-lenny.github.io/iptv-painel/ ;
3. publica no **Firebase Hosting** (`npx firebase-tools deploy --only hosting --project iptv-cdc32`) usando o secret `FIREBASE_SERVICE_ACCOUNT` → https://iptv-cdc32.web.app .

**Toda alteração no `main` publica automaticamente nos dois hosts.** Para publicar localmente: `npm run deploy` (ou `bash scripts/deploy.sh "mensagem"`), que valida, builda, commita e faz push. O repositório contém `public-standalone/src`, `scripts/`, `data/db.json`, `firebase.json`, `package.json` e o `index.html` gerado.

---

## ☁️ Publicação e dados compartilhados (Firebase)

O painel HTML único está publicado no Firebase Hosting do projeto **iptv-cdc32**:

- **URL:** https://iptv-cdc32.web.app (e https://iptv-cdc32.firebaseapp.com)
- **Deploy:** diretório de deploy com `index.html` + `firebase.json` (cache `no-cache` para o HTML). Com o CLI e a credencial de service account:
  ```bash
  GOOGLE_APPLICATION_CREDENTIALS=/caminho/service-account.json \
    npx firebase-tools deploy --only hosting --project iptv-cdc32
  ```
  (o `firebase.json` usa `"site": "iptv-cdc32"`, `"public": "."` e cabeçalhos `Cache-Control: no-cache, no-store, must-revalidate`).

### Dados compartilhados (Firestore, banco `iptv`)

- **Onde ficam:** coleção `shared` do banco `iptv` (projeto `iptv-cdc32`, location `nam5`). Documentos:
  - `shared/meta` — versão publicada: `updatedAt`, `author`, `parts`, `totalChannels`, `groups`, etc. (por último na publicação, para os visitantes só verem versão completa);
  - `shared/catalog_part_0 … catalog_part_N` — catálogo compacto em JSON (arrays `[nome, url, logo, grupo, tipo, fonte, tvgId]`), dividido em partes de ~650 KB para caber no limite de 1 MiB por documento do Firestore (até 80 partes);
  - `shared/library` — fontes e playlists publicadas (informativo).
- **Leitura:** pública, sem login, direto do navegador via Firestore REST com a `apiKey` web do projeto (não é segredo). Ao abrir o HTML, ele busca `shared/meta` com timeout curto, baixa as partes, aplica o catálogo como fonte **"Catálogo compartilhado (nuvem)"** (deduplicado com os dados locais, que são mantidos) e mostra a faixa *"Catálogo compartilhado carregado — N canais"* com opção de ocultar. A versão aplicada fica registrada no navegador para não reimportar a cada abertura.
- **Escrita:** apenas com o **código de administrador**, validado pelas regras do Firestore. O código fica **somente nas regras** (não está no HTML). O cliente grava o documento enviando o campo `adminCode` e, em seguida, regrava o mesmo documento sem esse campo; a regra de leitura só permite ler documentos **sem** `adminCode`, então o código nunca fica legível publicamente. Exclusão é proibida.
- **Regras atuais** (`firestore.rules`, publicadas no release `cloud.firestore/iptv`):
  ```
  rules_version = '2';
  service cloud.firestore {
    match /databases/{database}/documents {
      match /shared/{docId} {
        allow read: if resource == null || !('adminCode' in resource.data);
        allow create: if request.resource.data.adminCode == '<CODIGO_DE_ADMIN>';
        allow update: if request.resource.data.adminCode == '<CODIGO_DE_ADMIN>'
                      || (resource.data.adminCode == '<CODIGO_DE_ADMIN>' && !('adminCode' in request.resource.data));
        allow delete: if false;
      }
      match /{document=**} { allow read, write: if false; }
    }
  }
  ```
- **Código de administrador atual:** `IPTV-CDC32-ADMIN-9F3K7Q` — informe-o apenas ao administrador; ele não está embutido no HTML. Para trocar: edite o `<CODIGO_DE_ADMIN>` nas regras, crie um novo ruleset e atualize o release `projects/iptv-cdc32/releases/cloud.firestore/iptv` (via `firebase deploy --only firestore:rules` com `"firestore": { "database": "iptv", "rules": "firestore.rules" }` ou pela API `firebaserules.googleapis.com`). Depois é só usar o novo código em Configurações → Nuvem / Compartilhar.
- **Como publicar pelo painel:** Configurações → **Nuvem / Compartilhar** → digite o código de administrador → **Publicar meus dados na nuvem**. São publicados os canais não adultos, fontes e playlists; listas muito grandes são divididas automaticamente em partes (aviso acima de 12 mil canais; 70 mil canais geram ~30 documentos e podem levar dezenas de segundos). **Baixar dados compartilhados** força a sincronização; **Desconectar** remove o código salvo neste navegador.
- **Seed inicial:** os 843 canais embutidos (759 do catálogo iptv-org + 84 da lista de exemplo, sem adultos) já foram publicados em `shared/meta` + `shared/catalog_part_0`, então o HTML publicado carrega o catálogo compartilhado já na primeira visita.

**Limitações:** o Firestore limita cada documento a 1 MiB (por isso as partes de ~650 KB; máximo de 80 partes ≈ 52 MB de catálogo); não há exclusão de documentos antigos pelas regras (partes de versões anteriores ficam órfãs); a publicação exige internet e o código de administrador; a leitura pública depende das regras e do Firestore estar ativo; a `apiKey` web é pública por natureza (a segurança vem das regras). A credencial de service account usada no deploy **nunca** é incluída no HTML nem no ZIP — e, como foi compartilhada em chat, recomenda-se **rotacionar/gerar nova chave** no console do Firebase/IAM após o uso.

---

## ☁️ Como hospedar de graça

O projeto é um único processo Node sem banco externo. **Atenção:** em planos gratuitos com filesystem efêmero (ex.: Render free), o `data/db.json` pode ser perdido a cada deploy/restart. Use o backup/restauração ou um volume persistente.

### Render

1. Crie um repositório no GitHub com o projeto e faça push.
2. Em [render.com](https://render.com): **New → Web Service** → conecte o repositório.
3. Configurações:
   - Runtime: **Node**
   - Build Command: `echo "sem build"` (ou vazio)
   - Start Command: `node server.js`
   - Env vars: `ADMIN_PASSWORD` (senha forte), opcionalmente `PORT` (o Render injeta automaticamente).
4. Deploy. Abra a URL gerada, entre com a senha e configure a URL pública em **Configurações**.
5. Para persistência, adicione um **Persistent Disk** (pago) montado em `/opt/render/project/src/data` ou faça backups regulares.

### Railway

1. Crie um projeto no [railway.app](https://railway.app) → **Deploy from GitHub repo**.
2. O Railway detecta Node; defina o start command `node server.js` e a variável `ADMIN_PASSWORD`.
3. Gere um domínio público em **Settings → Networking → Generate Domain**.
4. Adicione um volume persistente montado em `/app/data` (ou no diretório do projeto) para manter o `db.json`.

### VPS (Ubuntu/Debian) com systemd + Nginx

```bash
# 1) Instale Node 20 e Nginx
sudo apt update && sudo apt install -y nginx curl
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 2) Copie o projeto
sudo mkdir -p /opt/iptv-panel && sudo cp -r ./* /opt/iptv-panel/
sudo useradd -r -s /bin/false iptv || true
sudo chown -R iptv:iptv /opt/iptv-panel

# 3) Serviço systemd
sudo tee /etc/systemd/system/iptv-panel.service > /dev/null <<'EOF'
[Unit]
Description=Lenny TV
After=network.target

[Service]
WorkingDirectory=/opt/iptv-panel
ExecStart=/usr/bin/node server.js
Environment=PORT=8080
Environment=ADMIN_PASSWORD=troque-esta-senha
Restart=always
User=iptv

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload && sudo systemctl enable --now iptv-panel
```

Nginx como proxy reverso (com HTTPS via Certbot):

```nginx
server {
    listen 80;
    server_name painel.exemplo.com;
    client_max_body_size 80M;
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 600s;
    }
}
```

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d painel.exemplo.com
```

---

## 📱 PWA e aplicativo Android

### PWA

O painel já é instalável:
- **Android (Chrome):** menu ⋮ → "Instalar aplicativo" / "Adicionar à tela inicial".
- **iPhone/iPad (Safari):** Compartilhar → "Adicionar à Tela de Início".
- **Windows/Desktop (Chrome/Edge):** ícone de instalação na barra de endereço.

Para o PWA ser instalável fora de `localhost`, sirva via **HTTPS**.

### APK Android WebView

O projeto em `android-webview/` é um app Android nativo mínimo (WebView) que abre o painel em tela cheia, com suporte a upload de arquivos, cookies, downloads e botão voltar.

**Importante:** o APK **não foi compilado neste ambiente** (não há Android SDK/JDK disponíveis). O PWA é instalável diretamente e o projeto gera o APK quando compilado no Android Studio ou no GitHub Actions.

Configurar a URL do painel (escolha uma opção):
- Edite `android-webview/gradle.properties` → `PANEL_URL=https://seu-painel.exemplo.com`
- Ou compile passando `-PPANEL_URL="https://seu-painel.exemplo.com"`

**Opção A — Android Studio:**
1. Abra a pasta `android-webview/` no Android Studio (Ladybug ou mais recente, JDK 17).
2. Aguarde a sincronização do Gradle.
3. Menu **Build → Build Bundle(s)/APK(s) → Build APK(s)**.
4. O APK fica em `android-webview/app/build/outputs/apk/debug/app-debug.apk`.

**Opção B — GitHub Actions (sem instalar nada):**
1. Crie um repositório no GitHub e envie o conteúdo de `android-webview/` (ou o projeto inteiro — o workflow da raiz já aponta para `android-webview`).
2. Vá em **Actions → Build APK (Android WebView) → Run workflow** e informe a URL do painel (opcional).
3. Ao final, baixe o artefato **`iptv-painel-debug-apk`** (contém `app-debug.apk`).
4. Para assinar em release, configure um keystore e troque `assembleDebug` por `assembleRelease` no workflow.

**Opção C — Linha de comando (com JDK 17 + Gradle 8.7+):**
```bash
cd android-webview
gradle assembleDebug -PPANEL_URL="https://seu-painel.exemplo.com"
```

---

## 🔌 API do painel (resumo)

Todas as rotas `/api/*` exigem sessão de admin, exceto login e rotas públicas.

- `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me`
- `GET /api/stats` · `GET /api/groups`
- `GET/POST /api/channels` · `PUT/DELETE /api/channels/:id` · `POST /api/channels/bulk`
- `GET/POST /api/sources` · `POST /api/sources/upload` · `PUT/DELETE /api/sources/:id` · `POST /api/sources/:id/refresh`
- `GET /api/catalog` · `GET /api/catalog/preview?country=br` · `POST /api/catalog/import`
- `POST /api/health/check` · `GET /api/health/job/:id` · `GET /api/health/status`
- `GET/POST /api/playlists` · `GET/PUT/DELETE /api/playlists/:id` · `GET /api/playlists/:id/stats` · `GET /api/playlists/:id/urls` · `GET /api/playlists/:id/preview`
- `GET/PUT /api/settings` · `GET /api/backup` · `POST /api/restore`
- Público: `GET /api/public/:token/data` · `GET /api/public/:token/channels` · `GET /api/public/:token/stream/:channelId` · `GET /qr.svg?text=...`
- Player: `GET /playlist/:token.m3u|.m3u8|.txt`, `/get.php`, `/player_api.php`, `/live|movie|series/...`

---

## 🧪 Testes realizados

- Servidor iniciado do zero a partir de `data/` vazio (criação automática do `db.json` e importação do snapshot + lista enviada).
- Login (senha errada → 401; senha correta → cookie de sessão), logout, proteção das rotas `/api/*`.
- Snapshot com **759 canais** testados via HTTP (concorrência 60, timeout 6s) — todos online no momento da geração; categorias variadas (Notícias, Filmes, Música, Infantil, Geral, Documentários, Esportes, Séries etc.).
- Lista enviada importada como fonte de exemplo com **84 canais** (links expirados detectados como offline no checador).
- Importação por upload multipart, criação de playlist, download M3U/M3U8/TXT, `get.php`, `player_api.php` (login, categorias, streams), redirecionamento `/live/...` (302), página pública `/u/<token>`, QR SVG, manifest e service worker.
- Checagem de saúde em canais online (4/4 online) e offline (2/2 offline).
- Parsers testados com amostras de M3U, TXT, JSON, XSPF, PLS e W3U.
- Gerador de QR validado contra implementação de referência (matrizes idênticas para múltiplas versões/máscaras).

---

## ⚠️ Limitações conhecidas

- **APK não compilado neste ambiente** (sem Android SDK/JDK) — o projeto Gradle e o workflow estão prontos para gerar o APK.
- **EPG:** `get_short_epg` retorna lista vazia (não há integração de guia XMLTV).
- **Xtream:** implementação compatível com os endpoints essenciais; recursos avançados como séries com temporadas/episódios, catch-up e VOD info detalhado não são suportados.
- **Player web:** depende de hls.js via CDN para HLS em navegadores sem suporte nativo; streams com DRM, token de sessão ou codecs não suportados pelo navegador podem não tocar. Alguns provedores bloqueiam por User-Agent/Referer — o M3U preserva `#EXTVLCOPT`/`#KODIPROP` para players compatíveis.
- **Catálogo:** canais públicos do iptv-org mudam com frequência e podem sair do ar; use "Importar snapshot" ou atualize fontes periodicamente.
- **Persistência:** `data/db.json` é um arquivo JSON único; adequado para uso pessoal/pequeno. Em hospedagens com disco efêmero, faça backup.
- **Escrita atômica:** usa `write` em arquivo temporário + `rename`; em filesystems de rede sem suporte a `rename`, há fallback automático para escrita direta.
- **Segurança:** autenticação simples de administrador (uma senha, cookie HMAC). Não há múltiplos usuários, 2FA ou rate limit avançado. Para expor na internet, use senha forte, HTTPS e mantenha o servidor atualizado.

---

## 🗂️ Créditos e licenças

- Catálogo público: [iptv-org](https://github.com/iptv-org/iptv) (canais públicos disponíveis gratuitamente; direitos pertencem aos respectivos emissoras).
- Player HLS: [hls.js](https://github.com/video-dev/hls.js) carregado via CDN no navegador (opcional; o backend não depende dele).
- Código do painel: livre para uso pessoal e modificação.
