#!/usr/bin/env bash
# Déploiement automatisé local vers Fly.io pour le site statique
# Usage:
#   chmod +x deploy.sh
#   ./deploy.sh [APP_NAME]
# Si APP_NAME omis, valeur par défaut: liege-city-site

set -euo pipefail
APP_NAME="${1:-liege-city-site}"
REGION="cdg"

echo "[1/6] Vérification flyctl" >&2
if ! command -v flyctl >/dev/null 2>&1; then
  echo "flyctl introuvable. Installation..." >&2
  curl -L https://fly.io/install.sh | sh
  exec $SHELL -l
fi

echo "[2/6] Authentification (ouvre navigateur si nécessaire)" >&2
flyctl auth login

echo "[3/6] Vérification existence app: $APP_NAME" >&2
if flyctl apps list --json | grep -q "\"$APP_NAME\""; then
  echo "App déjà existante." >&2
else
  flyctl apps create "$APP_NAME" --region "$REGION" || true
fi

echo "[4/6] Ajustement fly.toml si besoin" >&2
if grep -q '^app = ' fly.toml; then
  sed -i.bak "s/^app = \".*\"/app = \"$APP_NAME\"/" fly.toml
else
  echo "app = \"$APP_NAME\"" >> fly.toml
fi

echo "[5/6] Déploiement" >&2
flyctl deploy --remote-only --auto-confirm

echo "[6/6] URL" >&2
flyctl open

echo "Terminé." >&2
