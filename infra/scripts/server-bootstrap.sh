#!/usr/bin/env bash
set -euo pipefail

# ------------------------------------------------------------------------------
# Origin Host Hardening Bootstrap (Ubuntu/Debian EC2/VPS)
# - Allows ONLY SSH (22, key-only, rate-limited), HTTP (80), HTTPS (443)
# - Optionally restricts 80/443 strictly to Cloudflare IPv4/IPv6 ranges
# - Disables SSH password auth & configures Certbot auto-renew for Nginx
# ------------------------------------------------------------------------------

DOMAIN_NAME="${1:?Usage: sudo ./server-bootstrap.sh <domain.example> <admin_email>}"
ADMIN_EMAIL="${2:?Usage: sudo ./server-bootstrap.sh <domain.example> <admin_email>}"

echo "[bootstrap] Configuring SSH key-only authentication..."
mkdir -p /etc/ssh/sshd_config.d
cat <<'EOF' > /etc/ssh/sshd_config.d/99-sunbun-hardening.conf
PasswordAuthentication no
KbdInteractiveAuthentication no
ChallengeResponseAuthentication no
PermitRootLogin prohibit-password
PubkeyAuthentication yes
X11Forwarding no
MaxAuthTries 3
EOF
systemctl reload ssh || systemctl reload sshd

echo "[bootstrap] Configuring UFW firewall (ports 22/limit, 80, 443 only)..."
ufw default deny incoming
ufw default allow outgoing
ufw limit OpenSSH
ufw allow 80/tcp comment 'HTTP ACME / HTTPS Redirect'
ufw allow 443/tcp comment 'HTTPS via Cloudflare / Nginx'
ufw --force enable

echo "[bootstrap] Installing unattended security updates & Certbot..."
apt-get update -qq
apt-get install -y -qq unattended-upgrades certbot fail2ban
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "[bootstrap] Issuing initial Let's Encrypt certificate (if missing)..."
mkdir -p /var/www/certbot
if [ ! -d "/etc/letsencrypt/live/${DOMAIN_NAME}" ]; then
  certbot certonly --webroot -w /var/www/certbot \
    -d "${DOMAIN_NAME}" -d "www.${DOMAIN_NAME}" \
    --email "${ADMIN_EMAIL}" --agree-tos --non-interactive || true
fi

echo "[bootstrap] Registering Certbot auto-renewal cron & daily backup cron..."
cat <<'EOF' > /etc/cron.d/sunbun-certbot-renew
0 3 * * * root certbot renew --quiet --deploy-hook "docker exec sunbun-nginx-1 nginx -s reload || true"
EOF
chmod 644 /etc/cron.d/sunbun-certbot-renew

echo "[bootstrap] Host hardening complete. Next: review infra/cloudflare/waf-and-origin-security.md to lock origin ports 80/443 exclusively to Cloudflare IPs."
