# IPTV Painel

Painel + Player de IPTV em **arquivo HTML único** (funciona via `file://`), com Home estilo streaming, perfis, Player estilo VLC, listas de 70 mil+ canais (IndexedDB), biblioteca de listas no servidor (Firestore) e assistente de IA opcional.

- **Online (GitHub Pages):** https://convites-lenny.github.io/iptv-painel/
- **Online (Firebase Hosting):** https://iptv-cdc32.web.app
- **Deploy automático:** todo push em `main` roda `.github/workflows/deploy.yml` e publica nos dois hosts (valida fontes, gera `index.html`, publica Pages e Firebase Hosting com o secret `FIREBASE_SERVICE_ACCOUNT`).
- **Local:** `npm run build` gera `index.html`; `npm run deploy` (ou `bash scripts/deploy.sh "mensagem"`) builda, commita e faz push.

Fontes em `public-standalone/src/` (app.js, player.js, cloud.js, serverlists.js, premium.js, ai.js, parsers.js, qr.js e CSS) e seed em `data/db.json`. Documentação completa do projeto (Node.js + standalone + nuvem + IA + servidor) está em `README-full.md`.

**Código de administrador** (para publicar/apagar listas no servidor): consulte o administrador — não fica embutido no HTML.
