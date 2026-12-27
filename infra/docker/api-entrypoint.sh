#!/bin/sh
set -eu

# Run Prisma migrations cleanly inside PaaS runner containers when enabled
if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
  PRISMA_BIN=""
  if [ -x "/app/node_modules/.bin/prisma" ]; then
    PRISMA_BIN="/app/node_modules/.bin/prisma"
  elif [ -x "/app/apps/api/node_modules/.bin/prisma" ]; then
    PRISMA_BIN="/app/apps/api/node_modules/.bin/prisma"
  fi

  if [ -n "$PRISMA_BIN" ]; then
    echo "[sunbun-api] Running Prisma migrations..."
    (cd /app/apps/api && "$PRISMA_BIN" migrate deploy)
  else
    echo "[sunbun-api] WARNING: Prisma CLI not found; skipping migrate deploy."
  fi
fi

# Seed initial Sunbun catalog idempotently only if the product table is empty
if [ "${AUTO_SEED_ON_EMPTY:-false}" = "true" ] && [ -f "/app/apps/api/dist/prisma/bootstrap-seed.js" ]; then
  echo "[sunbun-api] Checking initial catalog seed..."
  node /app/apps/api/dist/prisma/bootstrap-seed.js
fi

if [ "${START_UNIFIED:-false}" = "true" ]; then
  exec node /app/apps/api/dist/unified-server.js
fi

exec node /app/apps/api/dist/main.js
