#!/usr/bin/env bash
set -euo pipefail

# ------------------------------------------------------------------------------
# Daily AES-256-PBKDF2 encrypted PostgreSQL backup script for Sunbun
# Required env:
#   DATABASE_URL or (PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE)
#   BACKUP_ENCRYPTION_PASSPHRASE (never commit; load from /etc/sunbun/backup.env)
# Optional env:
#   BACKUP_DIR=/var/backups/sunbun/postgres
#   BACKUP_RETENTION_DAYS=30
#   BACKUP_S3_BUCKET=s3://sunbun-backups-prod
#   DOCKER_POSTGRES_CONTAINER=sunbun-postgres-1
# ------------------------------------------------------------------------------

: "${BACKUP_ENCRYPTION_PASSPHRASE:?BACKUP_ENCRYPTION_PASSPHRASE must be set}"

BACKUP_DIR="${BACKUP_DIR:-/var/backups/sunbun/postgres}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="${BACKUP_DIR}/sunbun_${TIMESTAMP}.dump.gz.enc"
CHECKSUM_FILE="${BACKUP_FILE}.sha256"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

echo "[sunbun-backup] Starting encrypted PostgreSQL dump at ${TIMESTAMP}..."

dump_stream() {
  if [ -n "${DOCKER_POSTGRES_CONTAINER:-}" ]; then
    docker exec -e PGPASSWORD="${POSTGRES_PASSWORD:?}" "${DOCKER_POSTGRES_CONTAINER}" \
      pg_dump -Fc -U "${POSTGRES_USER:-sunbun_app}" "${POSTGRES_DB:-sunbun_prod}"
  else
    pg_dump -Fc "${DATABASE_URL:?DATABASE_URL must be set}"
  fi
}

dump_stream \
  | gzip -9 \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_ENCRYPTION_PASSPHRASE -out "${BACKUP_FILE}"

chmod 600 "${BACKUP_FILE}"
sha256sum "${BACKUP_FILE}" > "${CHECKSUM_FILE}"
chmod 600 "${CHECKSUM_FILE}"

echo "[sunbun-backup] Encrypted backup created: ${BACKUP_FILE}"

if [ -n "${BACKUP_S3_BUCKET:-}" ]; then
  aws s3 cp "${BACKUP_FILE}" "${BACKUP_S3_BUCKET}/postgres/" --sse AES256 --only-show-errors
  aws s3 cp "${CHECKSUM_FILE}" "${BACKUP_S3_BUCKET}/postgres/" --sse AES256 --only-show-errors
  echo "[sunbun-backup] Uploaded encrypted backup & checksum to ${BACKUP_S3_BUCKET}/postgres/"
fi

# Prune backups older than retention window
find "${BACKUP_DIR}" -type f \( -name '*.dump.gz.enc' -o -name '*.sha256' \) -mtime +"${RETENTION_DAYS}" -delete
echo "[sunbun-backup] Pruned local backups older than ${RETENTION_DAYS} days."
