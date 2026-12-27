# Sunbun Security Assumptions & Threat Boundaries

Owner: **Nisha**

This document captures the explicit security assumptions, trust boundaries, and known environment gaps verified during development.

## 1. Environment & Managed Infrastructure Assumptions

- **Cloudflare + Origin Firewall:** Sunbun assumes Cloudflare sits in front of Nginx (`Full (Strict)` TLS) and origin ports `80`/`443` are firewalled exclusively to Cloudflare edge IPs on AWS Security Groups / UFW. Without that firewall, attackers could bypass Cloudflare WAF/rate limits by connecting directly to the origin IP.
- **PostgreSQL & Redis in Staging/Production:** `PrismaService` and `RedisService` intentionally permit degraded/in-memory startup *only* when `NODE_ENV=development` (or `test`) so local contributors can verify builds without local daemons. In `staging` and `production`, missing/unreachable `REDIS_URL`, weak secrets (`CHANGE_ME`), or missing `DATABASE_URL` fail startup immediately.
- **Secrets Management:** `.env` files are strictly for local development or host-restricted root permissions (`/etc/sunbun/.env.production`, mode `600`). Production deployments assume secrets are injected via AWS Secrets Manager, Railway/Render encrypted env stores, or GitHub Environment Secrets.

## 2. Third-Party Service Dependencies

- **PCI-DSS SAQ-A via Stripe Hosted Checkout:** Cardholder data never enters Sunbun's browser bundle, Next.js server, or NestJS API. PCI compliance relies on keeping `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` private and preserving CSP (`frame-src`/`form-action` restricted to `*.stripe.com`).
- **Bot Mitigation (Turnstile):** `TurnstileService` validates tokens against Cloudflare only when `TURNSTILE_SECRET_KEY` is configured (empty in local dev). Staging and production **must** populate both `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` so brute-force and spam protections run at the verification layer too.
- **ClamAV Malware Scanning (`REQUIRE_MALWARE_SCAN`):** Application code performs magic-byte, EICAR signature, PE/ELF executable header, and HTML/PHP polyglot checks inline, then streams uploads to ClamAV `clamd` (`zINSTREAM`) when `CLAMAV_HOST` is set. Production `.env.production.example` assumes a ClamAV daemon is reachable and sets `REQUIRE_MALWARE_SCAN=true` so uploads fail closed if scanning is unavailable.
- **CSP Inline Directives (`next.config.ts`):** `'unsafe-inline'` is currently permitted in `style-src` (Tailwind CSS v4 / inline Framer Motion styles) and `script-src` (Next.js App Router hydration scripts) with `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, and DOMPurify sanitization protecting dynamic HTML/user text. Adopting per-request cryptographic nonces via Next.js middleware is a future hardening enhancement if stricter script CSP is required.

## 3. Operational & Verification Scope Observed Locally

- **Verified Locally on Windows Host:**
  - Full TypeScript typecheck, ESLint, `@sunbun/shared` Vitest unit suite (`3/3`), `@sunbun/web` Vitest unit suite (`3/3`), `@sunbun/api` Jest unit + NestJS HTTP Supertest integration tests (`14/14` using stateful in-memory Prisma/Email/Turnstile mocks), Playwright Chrome E2E flows (`5/5` using `e2e/mock-api-server.mjs`), production `nest build` and `next build` (`standalone`), security headers on live local Node HTTP servers (`127.0.0.1:4100` & `127.0.0.1:3100`), and shell `bash -n` / YAML formatting checks.
- **Deferred to Target Hosting / CI Runners (Not Installed Locally):**
  - Live `prisma migrate deploy` & `prisma:seed` against an actual PostgreSQL 16 engine (schema validated & client generated via Prisma 6).
  - Live Redis rate-limiting synchronization across multi-instance replicas (`ioredis` runtime verified with memory fallback locally).
  - Container image builds (`docker compose up`), `nginx -t` reverse proxy runtime reload, ClamAV `clamd` socket scan, Semgrep SAST, Trivy image scan, live Stripe Checkout redirect/webhook delivery, and OWASP ZAP DAST scans (configured in `.github/workflows/` and `infra/` to execute in GitHub Actions / staging).

## 4. Known Lockfile / Tooling Audit Notes

- `npm audit` reported transitive advisories in `prisma@6.19.3` (`@prisma/config` -> `deepmerge-ts`, `effect`, fixed only by major upgrade to `prisma@8.0.1`) and `@nestjs/cli` (`minimatch` dev CLI tooling), plus `glob` deprecation notices from test toolchains. These reside in build/CLI/test tooling rather than runtime customer request handling; monitor Dependabot weekly security PRs and evaluate Prisma major upgrades in staging before bumping.
