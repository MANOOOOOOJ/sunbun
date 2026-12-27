# syntax=docker/dockerfile:1.7

# ==============================================================================
# SUNBUN — SINGLE-CONTAINER PRODUCTION IMAGE (Storefront + API + Admin Console)
# Auto-detected by Render, Railway, Koyeb, Fly.io, DigitalOcean, and Coolify.
# Listens on $PORT (default 3100) and serves:
#   - Storefront UI:   /
#   - Commerce API:    /api/v1/*
#   - Admin Operations: $NEXT_PUBLIC_ADMIN_ROUTE_PREFIX (protected by RBAC + 2FA)
# ==============================================================================

FROM node:22-alpine AS base
RUN apk add --no-cache openssl libc6-compat tini
WORKDIR /app

FROM base AS deps
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
RUN npm ci --include-workspace-root

FROM deps AS builder
ARG NEXT_PUBLIC_APP_URL=http://localhost:3100
ARG NEXT_PUBLIC_API_BASE_URL=/api/v1
ARG NEXT_PUBLIC_SITE_NAME=Sunbun
ARG NEXT_PUBLIC_ADMIN_ROUTE_PREFIX=/studio-nisha-ops
ARG NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=
ARG NEXT_PUBLIC_SENTRY_DSN=

ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL}
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL}
ENV NEXT_PUBLIC_SITE_NAME=${NEXT_PUBLIC_SITE_NAME}
ENV NEXT_PUBLIC_ADMIN_ROUTE_PREFIX=${NEXT_PUBLIC_ADMIN_ROUTE_PREFIX}
ENV NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=${NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY}
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=${NEXT_PUBLIC_TURNSTILE_SITE_KEY}
ENV NEXT_PUBLIC_SENTRY_DSN=${NEXT_PUBLIC_SENTRY_DSN}

COPY tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api
COPY apps/web ./apps/web

RUN npm run build --workspace=@sunbun/shared \
  && npm run prisma:generate --workspace=@sunbun/api \
  && npm run build --workspace=@sunbun/api \
  && npm run build --workspace=@sunbun/web \
  && rm -rf /app/apps/web/.next/cache

FROM builder AS prod-deps
RUN npm prune --omit=dev \
  && npm cache clean --force

FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3100
ENV ADMIN_PORT=0
ENV COOKIE_SECURE=true
ENV ADMIN_REQUIRE_2FA=true
ENV RUN_MIGRATIONS=true
ENV AUTO_SEED_ON_EMPTY=true
ENV START_UNIFIED=true

RUN addgroup -S nodejs -g 1001 \
  && adduser -S nestjs -u 1001 -G nodejs

COPY --from=prod-deps /app/package.json ./package.json
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=prod-deps /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=prod-deps /app/packages/shared/dist ./packages/shared/dist
COPY --from=prod-deps /app/apps/api/package.json ./apps/api/package.json
COPY --from=prod-deps /app/apps/api/dist ./apps/api/dist
COPY --from=prod-deps /app/apps/api/prisma ./apps/api/prisma
COPY --from=prod-deps /app/apps/api/prisma.config.ts ./apps/api/prisma.config.ts
COPY --from=prod-deps /app/apps/web/package.json ./apps/web/package.json
COPY --from=prod-deps /app/apps/web/next.config.ts ./apps/web/next.config.ts
COPY --from=prod-deps /app/apps/web/public ./apps/web/public
COPY --from=prod-deps /app/apps/web/.next ./apps/web/.next
COPY infra/docker/api-entrypoint.sh /usr/local/bin/api-entrypoint.sh

RUN chmod +x /usr/local/bin/api-entrypoint.sh \
  && mkdir -p /app/apps/api/uploads /app/apps/api/exports /app/apps/api/data \
  && chown -R nestjs:nodejs /app

USER nestjs
EXPOSE 3100

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD sh -c 'wget -qO- "http://127.0.0.1:${PORT:-3100}/api/v1/health" | grep -q "\"success\":true"' || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["/usr/local/bin/api-entrypoint.sh"]
