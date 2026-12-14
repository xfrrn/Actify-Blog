#!/usr/bin/env bash
set -euo pipefail
: "${SEO_DEVELOPER_ENV_FILE:?runtime environment required}"
: "${COMPOSE_PROJECT_NAME:?compose project name required}"
: "${COMPOSE_FILE:?compose manifest required}"
cd "$(dirname "$0")/.."
revision="$(git rev-parse HEAD)"
docker build -f deploy/Dockerfile --label "org.opencontainers.image.revision=$revision" \
  -t "local/actify-blog:$revision" -t local/actify-blog:current .
docker compose --env-file "$SEO_DEVELOPER_ENV_FILE" -p "$COMPOSE_PROJECT_NAME" \
  -f "$COMPOSE_FILE" up -d --no-build --pull never --wait --wait-timeout 120 web
