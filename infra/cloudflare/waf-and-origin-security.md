# Cloudflare CDN, WAF, DDoS & Origin Firewall Guide — Sunbun

Owner: **Nisha** · Scope: Edge security in front of Nginx origin (`infra/nginx/`)

## 1. DNS & Proxy (Orange Cloud)
- Point `sunbun.example` (`A`/`AAAA`) and `www.sunbun.example` (`CNAME`) to your origin IP with **Proxy status = Proxied (Orange Cloud)**.
- Point `cdn.sunbun.example` to AWS S3 / R2 bucket for static product media.
- Never expose direct origin IP (`api-direct` DNS records should be avoided or origin-firewalled).

## 2. SSL/TLS Encryption
- **SSL/TLS Mode**: `Full (strict)` (never `Flexible` or `Full`).
- **Minimum TLS Version**: `TLS 1.2` (prefer `TLS 1.3`).
- **Always Use HTTPS**: `On`.
- **Automatic HTTPS Rewrites**: `On`.
- **HSTS**: Enabled (`max-age=63072000`, `includeSubDomains`, `preload`, `nosniff`).
- **Authenticated Origin Pulls**: Enable in Cloudflare and uncomment `ssl_verify_client on;` in `infra/nginx/conf.d/sunbun.prod.conf.template` after installing `/etc/cloudflare/origin-pull-ca.pem`.

## 3. Cloudflare WAF & Rate-Limiting Rules
1. **Managed Rulesets**:
   - Enable `Cloudflare Managed Ruleset` and `Cloudflare OWASP Core Ruleset` (paranoia level 1 or 2; exclude false positives only by specific URI if ever triggered on rich blog HTML sanitization admin inputs).
2. **Custom Rate-Limiting Rules** (in addition to origin Redis + Nginx `limit_req`):
   - `Auth Brute-Force Guard`: URI starts with `/api/v1/auth/` (`login`, `register`, `forgot-password`, `reset-password`, `2fa`) -> Block/Managed Challenge after **10 requests / 10s** per IP.
   - `Form Spam Guard`: URI matches `/api/v1/contact` or `/api/v1/newsletter` -> Managed Challenge after **5 requests / 60s** per IP.
   - `Checkout Abuse Guard`: URI matches `/api/v1/orders` or `/api/v1/payments/checkout` -> Challenge > **20 requests / 60s** per IP.
3. **Bot Management**:
   - Enable **Bot Fight Mode** (or Super Bot Fight Mode).
   - Enable **Cloudflare Turnstile** widget keys (`NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`) on Login, Register, Contact, and Product Reviews.
4. **Admin Path Protection**:
   - Restrict access to `${NEXT_PUBLIC_ADMIN_ROUTE_PREFIX}` (`NEXT_PUBLIC_ADMIN_ROUTE_PREFIX` in `.env`) using Cloudflare Zero Trust Access (optional IP/OTP gate at edge) on top of NestJS RBAC + mandatory TOTP 2FA.
5. **Cache Rules**:
   - Bypass cache on `/api/*`, `/cart`, `/checkout`, `/account`, `/auth/*`, and `${NEXT_PUBLIC_ADMIN_ROUTE_PREFIX}*`.
   - Cache `/_next/static/*` and `/images/*` aggressively at edge (`Edge Cache TTL: 1 month`).

## 4. Origin Host Firewall (Ports 80/443 Cloudflare-Only + SSH by Key)
Run on EC2/VPS security group AND UFW so attackers cannot bypass Cloudflare WAF by hitting the origin IP directly:
```bash
# Lock origin HTTP/HTTPS solely to official Cloudflare IPv4 & IPv6 CIDRs:
for ip in $(curl -fsSL https://www.cloudflare.com/ips-v4) $(curl -fsSL https://www.cloudflare.com/ips-v6); do
  sudo ufw allow proto tcp from "$ip" to any port 80,443 comment 'Cloudflare Edge Only'
done

# Restrict SSH (22) by key auth ONLY and allowlist only admin bastion/VPN IP when possible:
sudo ufw limit OpenSSH
```
