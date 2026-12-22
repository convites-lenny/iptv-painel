# Lenny TV

Painel + Player de IPTV em **arquivo HTML único** (funciona via `file://`): Home estilo streaming, **Séries agrupadas por temporada e episódios (estilo Netflix)**, Player estilo VLC, listas de 70 mil+ canais (IndexedDB), biblioteca de listas no servidor (Firestore) e assistente de IA opcional. Tema escuro premium **rosa-salmão e lilás**.

- **Online (GitHub Pages):** https://convites-lenny.github.io/iptv-painel/
- **Online (Firebase Hosting):** https://iptv-cdc32.web.app
- **Deploy automático:** todo push em `main` roda `.github/workflows/deploy.yml` e publica nos dois hosts (valida fontes, gera `index.html`, publica Pages e Firebase Hosting com o secret `FIREBASE_SERVICE_ACCOUNT`).
- **Local:** `npm run build` gera `index.html`; `npm run deploy` (ou `bash scripts/deploy.sh "mensagem"`) builda, commita e faz push.

Fontes em `public-standalone/src/` (app.js, player.js, series.js, cloud.js, serverlists.js, premium.js, ai.js, parsers.js, qr.js, CSS e `icons/`) e seed em `data/db.json`. Documentação completa em `README-full.md`.

**Código de administrador** (para publicar/apagar listas no servidor): consulte o administrador — não fica embutido no HTML.
