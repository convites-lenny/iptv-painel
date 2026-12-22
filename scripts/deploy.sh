#!/usr/bin/env bash
# Builda o HTML único, commita e faz push para o main.
# Todo push no main dispara o workflow .github/workflows/deploy.yml,
# que publica automaticamente no GitHub Pages e no Firebase Hosting.
set -euo pipefail
cd "$(dirname "$0")/.."
MSG="${1:-chore: atualizar painel IPTV (deploy automático)}"

echo "▶ Validando fontes..."
for f in public-standalone/src/*.js scripts/*.js; do node --check "$f"; done

echo "▶ Gerando HTML único..."
node scripts/build-standalone.js
node scripts/check-standalone.js index.html

if [ -d .git ]; then
  git add -A
  if git diff --cached --quiet; then
    echo "Nada para commitar."
  else
    git commit -m "$MSG"
  fi
  BRANCH="$(git rev-parse --abbrev-ref HEAD)"
  echo "▶ Enviando para origin/$BRANCH (dispara o deploy automático)..."
  git push origin "$BRANCH"
  echo "✔ Push concluído. Acompanhe o workflow em: Actions → Deploy IPTV Painel (Pages + Firebase)"
else
  echo "Aviso: pasta sem .git — rode dentro do clone do repositório para commitar/push."
fi
