# Sunbun Infrastructure & DevOps

Owner: **Nisha** · Ports: Web `3100`, API `4100`

## Layout

- `docker/`
  - [`Dockerfile.api`](docker/Dockerfile.api) — Multi-stage Node 22 Alpine build (`deps`, `builder`, `migrator`, `runner` non-root `nestjs` user, healthcheck on `:4100/api/v1/health`).
  - [`Dockerfile.web`](docker/Dockerfile.web) — Multi-stage Node 22 Alpine Next.js `standalone` build (non-root `nextjs` user, healthcheck on `:3100/robots.txt`).
  - [`docker-compose.yml`](docker/docker-compose.yml) — Local containerized stack (`postgres`, `redis`, `mailpit`, `migrate`, `api`, `web`, optional `proxy` Nginx profile).
  - [`docker-compose.prod.yml`](docker/docker-compose.prod.yml) — Production hardening overlay (`read_only`, `cap_drop: ALL`, `no-new-privileges`, Redis auth, Nginx TLS 1.2/1.3).
  - [`api-entrypoint.sh`](docker/api-entrypoint.sh) — Container entrypoint supporting optional `RUN_MIGRATIONS=true`.
- `nginx/`
  - [`nginx.conf`](nginx/nginx.conf) — Worker tuning, `gzip`, `server_tokens off`, Cloudflare real-IP restoration, rate-limit zones, static cache.
  - [`snippets/security-headers.conf`](nginx/snippets/security-headers.conf) & [`snippets/proxy-common.conf`](nginx/snippets/proxy-common.conf).
  - [`conf.d/default.conf`](nginx/conf.d/default.conf) — Local HTTP proxy (`:80`).
  - [`conf.d/sunbun.prod.conf.template`](nginx/conf.d/sunbun.prod.conf.template) — Production TLS 1.2/1.3 reverse proxy (`80 -> 443` redirect, Let's Encrypt ACME + OCSP stapling, HSTS preload).
- `scripts/`
  - [`backup-postgres.sh`](scripts/backup-postgres.sh) — Daily AES-256-PBKDF2 encrypted `pg_dump`, SHA-256 verification, optional S3 upload, retention pruning.
  - [`test-restore.sh`](scripts/test-restore.sh) — Automated ephemeral PostgreSQL 16 restore verification & sanity row-count check.
  - [`server-bootstrap.sh`](scripts/server-bootstrap.sh) — Origin VPS SSH key-only hardening, UFW ports `80/443/OpenSSH`, Certbot auto-renew cron.
- `cloudflare/`
  - [`waf-and-origin-security.md`](cloudflare/waf-and-origin-security.md) — Cloudflare WAF, Turnstile, DDoS, `Full (Strict)` TLS, and Cloudflare-only origin firewall rules.
- `env/`
  - [`.env.staging.example`](env/.env.staging.example) & [`.env.production.example`](env/.env.production.example) — Separated staging and production environment variable templates.
- `monitoring/`
  - [`uptime-alerts.yml`](monitoring/uptime-alerts.yml) — Health, 5xx, p95 latency, TLS expiry, and backup freshness alert definitions.

## Quick Commands

```bash
# Local containerized stack (API + Web + PostgreSQL + Redis + Mailpit)
docker compose -f infra/docker/docker-compose.yml up --build -d

# Local stack fronted by Nginx reverse proxy on port 80
docker compose -f infra/docker/docker-compose.yml --profile proxy up --build -d

# Run production overlay
docker compose -f infra/docker/docker-compose.yml -f infra/docker/docker-compose.prod.yml --env-file /etc/sunbun/.env.production up -d
```
