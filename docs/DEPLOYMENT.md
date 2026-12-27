# Sunbun Deployment & Operations Guide

Owner: **Nisha** · Web Port: `3100` · API Port: `4100`

---

## 1. Environments & Secret Isolation

Maintain strictly isolated databases, Redis instances, S3 buckets, Stripe keys, and cryptographic secrets across environments:
- **Development:** `.env.example` (Stripe `sk_test_`, local/Mailpit SMTP, dev fallback caches allowed)
- **Staging:** [`infra/env/.env.staging.example`](../infra/env/.env.staging.example) (Stripe `sk_test_`, `COOKIE_SECURE=true`, live Postgres & Redis required)
- **Production:** [`infra/env/.env.production.example`](../infra/env/.env.production.example) (Stripe `sk_live_`, live Postgres & Redis required, `REQUIRE_MALWARE_SCAN=true` + ClamAV, strict CORS & HSTS)

Generate strong secrets before first deploy (never reuse across environments):
```bash
openssl rand -hex 32      # DATA_ENCRYPTION_KEY (64 hex chars / AES-256-GCM)
openssl rand -base64 48   # JWT_ACCESS_SECRET
openssl rand -base64 48   # JWT_REFRESH_SECRET
openssl rand -base64 32   # CSRF_SECRET
```

---

## 2. Deployment Option A — AWS EC2 / ECS + Docker + Nginx + Cloudflare

### Step 1: Provision & Harden the Origin Host
On Ubuntu/Debian EC2/VPS (SSH key access only):
```bash
sudo ./infra/scripts/server-bootstrap.sh sunbun.example nisha@sunbun.example
```
Then apply Cloudflare IP-only firewall rules for ports `80/tcp` and `443/tcp` following [`infra/cloudflare/waf-and-origin-security.md`](../infra/cloudflare/waf-and-origin-security.md) so direct origin access bypasses are blocked at UFW / AWS Security Group level.

### Step 2: Configure Environment & Secrets
Place populated production secrets in `/etc/sunbun/.env.production` (`chmod 600`) and backup encryption passphrase in `/etc/sunbun/backup.env` (`BACKUP_ENCRYPTION_PASSPHRASE=...`, `BACKUP_S3_BUCKET=s3://sunbun-backups-prod`).

### Step 3: Build/Pull & Launch Production Containers
```bash
export SUNBUN_ENV_FILE=/etc/sunbun/.env.production

# Run database schema migrations via the dedicated migrator target
docker compose \
  -f infra/docker/docker-compose.yml \
  -f infra/docker/docker-compose.prod.yml \
  --env-file /etc/sunbun/.env.production \
  run --rm migrate

# Start API (:4100 internal), Web (:3100 internal), Postgres, Redis, and Nginx (:80/:443)
docker compose \
  -f infra/docker/docker-compose.yml \
  -f infra/docker/docker-compose.prod.yml \
  --env-file /etc/sunbun/.env.production \
  up -d
```

### Step 4: Cloudflare & SSL/TLS
- Set Cloudflare SSL/TLS mode to **Full (Strict)**, Minimum TLS `1.2`, Always Use HTTPS `On`, Bot Fight Mode `On`, and create WAF rate-limiting rules matching [`waf-and-origin-security.md`](../infra/cloudflare/waf-and-origin-security.md).
- Nginx terminates TLS 1.2/1.3 using Let's Encrypt certs (`server-bootstrap.sh` installs a daily Certbot renewal cron reloading `sunbun-nginx-1`).
- Once `/etc/cloudflare/origin-pull-ca.pem` is installed, uncomment `ssl_client_certificate` and `ssl_verify_client on;` in [`infra/nginx/conf.d/sunbun.prod.conf.template`](../infra/nginx/conf.d/sunbun.prod.conf.template).

---

## 3. Deployment Option B — Single-Service Cloud (Easiest) or Split Web + API

Pre-configured blueprints keeping all secrets hidden in platform secret vaults (`sync: false`) are ready in [`infra/hosting/`](../infra/hosting/README.md):
- **Single-Service Docker (Recommended First Deploy):** Root [`Dockerfile`](../Dockerfile) + [`infra/hosting/render.single.yaml`](../infra/hosting/render.single.yaml) — runs Storefront + NestJS API + Admin Console (`/studio-nisha-ops`) on **one `$PORT`** (`ADMIN_PORT=0`, `NEXT_PUBLIC_API_BASE_URL=/api/v1`) paired with free external **Neon PostgreSQL** + **Upstash Redis**. Automatically runs `prisma migrate deploy` and seeds the 8 sunscreens if the database is empty.
- [`infra/hosting/vercel.json`](../infra/hosting/vercel.json) (Next.js frontend)
- [`infra/hosting/render.yaml`](../infra/hosting/render.yaml) (Split Render API + Web Blueprint)
- [`infra/hosting/railway.json`](../infra/hosting/railway.json) (Railway API Docker deploy)

1. **Backend (`apps/api`) on Railway / Render:**
   - Provision managed PostgreSQL & Redis.
   - Build Docker image from [`infra/docker/Dockerfile.api`](../infra/docker/Dockerfile.api) (`target: runner`) or set build command:
     `npm run build --workspace=@sunbun/shared && npm run prisma:generate --workspace=@sunbun/api && npm run build --workspace=@sunbun/api`
   - Release / pre-deploy command: `cd apps/api && npx prisma migrate deploy`
   - Start command: `node apps/api/dist/main.js` (listen port `4100` / `API_PORT`)
   - Set `CORS_ALLOWED_ORIGINS=https://sunbun.example`, `COOKIE_DOMAIN=.sunbun.example`, `COOKIE_SECURE=true`.
2. **Frontend (`apps/web`) on Vercel:**
   - Root Directory: `apps/web` (with monorepo root install / `npm run build --workspace=@sunbun/shared && npm run build --workspace=@sunbun/web`)
   - Configure public env vars: `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_BASE_URL=https://api.sunbun.example/api/v1`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_ADMIN_ROUTE_PREFIX`.
3. **DNS & Cookies:** Host frontend (`sunbun.example`) and API (`api.sunbun.example`) under the same apex domain so HTTP-only `SameSite=Strict` cookies and CSRF double-submit cookies work cleanly across browser calls.

---

## 4. Third-Party Services Setup

- **Stripe (PCI-DSS SAQ-A):** Create webhook pointing to `https://sunbun.example/api/v1/payments/webhook` subscribed to `checkout.session.completed`, `checkout.session.expired`, `payment_intent.payment_failed`, and `charge.refunded`; copy signing secret to `STRIPE_WEBHOOK_SECRET`.
- **Resend / SMTP:** Verify sending domain SPF + DKIM records in DNS and set `RESEND_API_KEY` + `EMAIL_FROM`.
- **AWS S3 Media Storage:** Create private bucket or CloudFront OAC CDN (`CDN_ASSET_BASE_URL`), block public ACLs/uploads from untrusted users, and run ClamAV (`clamd`) at `CLAMAV_HOST:3310` with `REQUIRE_MALWARE_SCAN=true`.
- **Google OAuth & Turnstile:** Register `https://sunbun.example/api/v1/auth/google/callback` in Google Cloud Console and configure Cloudflare Turnstile site/secret keys.

---

## 5. CI/CD, Backups & Rollback

- **CI Pipeline ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)):** Runs lint, typecheck, Prisma validate/generate, unit & integration tests (Postgres 16 + Redis 7 services), production build, Playwright E2E, `npm audit`, Semgrep SAST, and Docker + Trivy image scans.
- **CD & Rollback ([`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)):**
  - `staging` branch deploys to `staging`; `main` branch deploys to `production` (gated by GitHub Environment reviewer approval).
  - Takes a pre-deploy encrypted DB snapshot, runs `prisma migrate deploy`, verifies `https://<domain>/api/v1/health`, and automatically rolls back `api`/`web` container tags to `.last_good_tag_<env>` if health checks fail.
  - Manual rollback: trigger `workflow_dispatch` on `deploy.yml` with `target_environment` and `rollback_tag` (e.g. `sha-abc123def456`).
- **Backups & Restore Drills:** Schedule [`infra/scripts/backup-postgres.sh`](../infra/scripts/backup-postgres.sh) daily at `02:00 UTC` and run [`infra/scripts/test-restore.sh`](../infra/scripts/test-restore.sh) weekly to verify decryption + PostgreSQL 16 restore integrity.
- **Monitoring:** Configure `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, and uptime alerts per [`infra/monitoring/uptime-alerts.yml`](../infra/monitoring/uptime-alerts.yml).

---

## 6. Promoting Initial Admin Account

Seed scripts never create a hardcoded admin password in production. After creating an admin user account via normal registration (or database provisioning), promote their role and immediately enroll TOTP 2FA from `/account` before visiting `${NEXT_PUBLIC_ADMIN_ROUTE_PREFIX}`:
```sql
UPDATE "User" SET role = 'ADMIN', "emailVerifiedAt" = NOW() WHERE email = 'nisha@sunbun.example';
```
