# Sunbun — Sunscreen Product & E-Commerce Platform

Production-ready sunscreen e-commerce application built in TypeScript.  
**Owner:** Nisha · **Theme:** Light Pink & Light Blue (`#FFD1DC` / `#FFB6C8` / `#BAE6FD` / `#93D5FF` / `#FFF9FB`, with optional dark mode) · **Footer Credit:** `Developed by Nisha`

---

## Monorepo Layout

- `apps/web` — Next.js 16 (App Router, `http://localhost:3100`), React 19, Tailwind CSS v4, Framer Motion, React Hook Form + Zod, TanStack Query, DOMPurify
- `apps/api` — NestJS 12 REST API (`http://localhost:4100/api/v1`, dev Swagger `/api/docs`), Prisma 6, PostgreSQL, Redis, Argon2id, Stripe Hosted Checkout, AWS S3 + ClamAV upload scanning
- `packages/shared` — Shared TypeScript API contracts, brand/palette constants, and Zod validation schemas
- `infra` — Multi-stage Dockerfiles, `docker-compose` (`dev` & `prod`), Nginx TLS reverse proxy, hosting blueprints (`infra/hosting/`: Vercel, Render, Railway with hidden secret env vars), Cloudflare WAF/origin rules, AES-256 encrypted PostgreSQL backup/restore scripts, environment templates, monitoring alerts
- `e2e` — Playwright end-to-end tests (`signup-auth`, `browse-shop-product`, `cart-checkout`, `admin-flow`, `site-audit`)
- `.github` — CI (`ci.yml`), staging/prod CD with rollback (`deploy.yml`), OWASP ZAP DAST (`dast-zap.yml`), Dependabot (`dependabot.yml`)
- `docs` — [Deployment Guide](docs/DEPLOYMENT.md), [Pre-Launch Security Checklist](docs/PRE_LAUNCH_SECURITY_CHECKLIST.md), [Security Assumptions](docs/SECURITY_ASSUMPTIONS.md)
- `start-sunbun.bat` — Windows single-click launcher inside this workspace folder

---

## Local Setup

### Prerequisites

- Node.js `>= 22.0.0` & npm `>= 10.0.0`
- PostgreSQL 16 (local instance or via Docker Compose)
- Redis 7 (optional in `NODE_ENV=development`, which falls back to an in-memory store; **required** in `staging` and `production`)

### Database modes

- **Local, staging, and production:** PostgreSQL is the canonical database. The committed Prisma migration in `apps/api/prisma/migrations` is applied with `npm run prisma:migrate` locally and `prisma migrate deploy` by hosting platforms.
- **Isolated local UI work only:** Set `ALLOW_LOCAL_SQLITE_FALLBACK=true` to use the development persistence adapter when PostgreSQL is unavailable. It is disabled by default and rejected in staging/production. Demo credentials are never created unless `ALLOW_DEMO_SEED_CREDENTIALS=true` and all four `SEED_*` values are supplied.

### Option A — CLI Setup (macOS / Linux / Windows PowerShell)

```bash
# 1. Create local env file from template and populate secrets
cp .env.example .env

# 2. Install monorepo dependencies
npm install

# 3. Generate Prisma Client, apply migrations, and seed 8 Sunbun sunscreens
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed

# 4. Run dev servers concurrently (Web: 3100, API: 4100)
npm run dev
```

On Windows PowerShell where `npm.ps1` execution is restricted, use `npm.cmd` and `npx.cmd`, or double-click `start-sunbun.bat` in this folder to auto-initialize CSPRNG local dev secrets in `.env`, build `@sunbun/shared`, generate Prisma Client, and start both servers.

### Option B — Full Docker Stack (`Postgres + Redis + Mailpit + API + Web`)

```bash
cp .env.example .env
# Replace CHANGE_ME values in .env with real random strings first
docker compose -f infra/docker/docker-compose.yml up --build -d

# Include local Nginx reverse proxy on port 80
docker compose -f infra/docker/docker-compose.yml --profile proxy up --build -d
```

- Storefront: `http://localhost:3100`
- API Health: `http://localhost:4100/api/v1/health`
- Dev Swagger Docs: `http://localhost:4100/api/docs` (disabled in `staging` and `production`)
- Mailpit Inbox (Docker): `http://localhost:8025`
- Hidden Admin Console URL (non-publicly linked): configured via `NEXT_PUBLIC_ADMIN_ROUTE_PREFIX` (default `/studio-nisha-ops`, requires `ADMIN` role + enabled TOTP 2FA)

---

## Scripts & Testing

| Command                    | Scope                                                                                                                        |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`        | Build `@sunbun/shared` + typecheck `@sunbun/api` and `@sunbun/web`                                                           |
| `npm run lint`             | ESLint across `src`, `prisma`, and `test` in all workspaces                                                                  |
| `npm run test`             | Vitest (`@sunbun/shared`, `@sunbun/web`) + Jest unit & HTTP integration tests (`@sunbun/api`)                                |
| `npm run test:unit`        | Shared, API unit (`guards-pipes`, `security-crypto`), and Web unit suites                                                    |
| `npm run test:integration` | NestJS `AppModule` Supertest HTTP security/order/webhook integration suite                                                   |
| `npm run test:e2e`         | Playwright headless browser flows (`E2E_USE_LIVE_API=1` targets live API on `:4100`; default uses `e2e/mock-api-server.mjs`) |
| `npm run build`            | Production builds for `@sunbun/shared`, `@sunbun/api`, and `@sunbun/web` (`standalone`)                                      |
