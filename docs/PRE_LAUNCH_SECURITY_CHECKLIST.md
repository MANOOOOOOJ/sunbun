# Sunbun Pre-Launch Security Checklist

Complete and verify every item below against the **staging** and **production** environments prior to public launch.

## 1. Secrets & Environment Hygiene
- [ ] `.env` files are excluded from Git and Docker images (`.gitignore`, `.dockerignore`); zero `CHANGE_ME` values exist in staging/production.
- [ ] Separate `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CSRF_SECRET`, `DATA_ENCRYPTION_KEY`, DB credentials, and Stripe test vs live keys are provisioned per environment.
- [ ] `NODE_ENV=production` is set on production API & Web containers; `API_PORT=4100`, `PORT=3100`, Swagger (`/api/docs`) is disabled outside `development`.

## 2. Transport, Edge WAF & Origin Firewall
- [ ] Cloudflare SSL/TLS is set to **Full (Strict)** with Minimum TLS `1.2`, Always Use HTTPS `On`, and `HSTS` preload enabled.
- [ ] Nginx redirects all HTTP (`:80`) traffic except `/.well-known/acme-challenge/` to HTTPS `301` ([`sunbun.prod.conf.template`](../infra/nginx/conf.d/sunbun.prod.conf.template)).
- [ ] Origin host UFW / Cloud Security Group permits inbound TCP `80`/`443` exclusively from Cloudflare IP CIDRs, and SSH (`22`) via SSH key only (`PasswordAuthentication no`).
- [ ] Cloudflare Authenticated Origin Pulls verified (`ssl_verify_client on;`).
- [ ] Cloudflare Managed + OWASP Core Rulesets, Bot Fight Mode, and Turnstile (`TURNSTILE_SECRET_KEY`) active on login, register, contact, and reviews.

## 3. HTTP Security Headers, CSRF & CORS
- [ ] Verified live `Content-Security-Policy` (including `frame-ancestors 'none'`, `object-src 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, and `X-Powered-By` stripped on both API (`main.ts`) and Web (`next.config.ts`).
- [ ] `CORS_ALLOWED_ORIGINS` strictly lists only Sunbun's exact frontend origin(s) (`credentials: true`).
- [ ] Cookies (`sunbun_access`, `sunbun_refresh`, `sunbun_cart`) use `HttpOnly`, `Secure=true`, `SameSite=Strict`, and double-submit HMAC-bound CSRF (`x-csrf-token` + `sunbun_csrf`) passes on all mutating cookie requests.

## 4. Authentication, RBAC & IDOR
- [ ] Passwords hashed with Argon2id; 5 consecutive failed logins trigger account lockout + audit entry.
- [ ] Refresh token rotation revokes the entire token family immediately if a rotated token is replayed.
- [ ] All Admin routes (`/api/v1/admin/*`, `/api/v1/uploads/*`) enforce `ADMIN` role + active `totpEnabled: true`, and `NEXT_PUBLIC_ADMIN_ROUTE_PREFIX` is omitted from navigation and `robots.txt`.
- [ ] Order, address, and account routes scope queries strictly to `userId` (`JwtAuthGuard` principal) and reject foreign IDs.

## 5. Commerce, PCI-DSS & Input Validation
- [ ] No credit card PAN/CVV fields are accepted or stored (`PCI-DSS SAQ-A` via Stripe Hosted Checkout redirect).
- [ ] All prices, coupon discounts (`perUserLimit`, `usageLimit`, min subtotal), shipping (`$50` free-shipping threshold), tax, and stock decrements execute atomically on the API server inside Prisma transactions.
- [ ] Stripe webhook endpoint verifies raw-body HMAC signature (`stripe-signature`) and deduplicates replayed events via `webhookEventId`.
- [ ] All endpoints validate payloads via shared `@sunbun/shared` Zod schemas (`ZodValidationPipe`); XSS inputs are sanitized via DOMPurify (`sanitizePlainText` / `sanitizeRichHtml`).

## 6. Uploads, Privacy (GDPR / India DPDP) & Telemetry
- [ ] Production uploads enforce `5 MB` cap, MIME allowlist (`png/jpg/webp`), magic-byte inspection, polyglot/executable rejection, ClamAV `clamd` scanning (`REQUIRE_MALWARE_SCAN=true`), and UUID S3 keys.
- [ ] Customer account UI supports JSON data export (`/api/v1/users/me/export`) and account deletion/anonymization (`/api/v1/users/me`).
- [ ] Automated retention cleanup (`POST /api/v1/admin/maintenance/retention-cleanup`) is scheduled to purge expired sessions, stale guest carts, and old resolved contact messages.
- [ ] Logs and Sentry `beforeSend` scrub tokens, cookies, passwords, card keys, and user PII; production 5xx responses return generic error envelopes with zero stack traces.

## 7. Backups & Continuous Scanning
- [ ] Daily encrypted PostgreSQL backup ([`backup-postgres.sh`](../infra/scripts/backup-postgres.sh)) succeeds and uploads encrypted dumps + SHA-256 checksums off-host.
- [ ] Automated restore test ([`test-restore.sh`](../infra/scripts/test-restore.sh)) passed cleanly against an ephemeral PostgreSQL 16 instance.
- [ ] CI workflows pass: lint, typecheck, unit/integration/Playwright E2E tests, Gitleaks secret scan, Semgrep SAST, Trivy image scan, Dependabot alerts reviewed, and OWASP ZAP baseline/API scan run against staging (`dast-zap.yml`).

## 8. 29-Gate Release Ownership & Version Control
- **Named Security & Release Owner (Gate 5 #29):** Nisha (`manojkotwal37@gmail.com`) — owns credentials rotation, Cloudflare/Nginx TLS/WAF, PostgreSQL backup restore drills, Dependabot updates, and incident rollback (`CD rollback_tag`).
- **Git Version Control Initialization (Gate 1 #6 & #11):** Before pushing to GitHub/hosting, install Git and run:
  ```bash
  git init
  git status   # confirm .env, apps/api/data/, apps/api/exports/ are ignored!
  git add .
  git commit -m "chore: initial hardened Sunbun release"
  ```
- **NPM Advisory Watch Note (Gate 3 #14):** `npm audit --omit=dev` shows 4 high advisories scoped exclusively inside build-time `prisma` CLI transitive packages (`deepmerge-ts`, `effect`), with zero runtime high/critical CVEs in Express, NestJS, Next.js, Argon2, JWT, Stripe, Zod, or DOMPurify. Track Prisma updates via Dependabot (`dependabot.yml`).
