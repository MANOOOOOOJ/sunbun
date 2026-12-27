#!/usr/bin/env bash
set -euo pipefail

# ------------------------------------------------------------------------------
# Automated PostgreSQL encrypted backup restore verification test
# Spins up an ephemeral PostgreSQL 16 Docker container, verifies SHA-256,
# decrypts the newest encrypted backup, restores it, asserts key tables,
# and removes the temporary container and scratch files.
# ------------------------------------------------------------------------------

: "${BACKUP_ENCRYPTION_PASSPHRASE:?BACKUP_ENCRYPTION_PASSPHRASE must be set}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/sunbun/postgres}"

LATEST_BACKUP="$(ls -1t "${BACKUP_DIR}"/*.dump.gz.enc 2>/dev/null | head -n 1 || true)"
if [ -z "${LATEST_BACKUP}" ]; then
  echo "[sunbun-restore-test] ERROR: No encrypted backups found in ${BACKUP_DIR}" >&2
  exit 1
fi

CHECKSUM_FILE="${LATEST_BACKUP}.sha256"
if [ -f "${CHECKSUM_FILE}" ]; then
  sha256sum -c "${CHECKSUM_FILE}"
fi

TMP_DUMP="$(mktemp /tmp/sunbun_restore_XXXXXX.dump)"
TEST_CONTAINER="sunbun-restore-verify-$$"
TEST_PASS="$(openssl rand -hex 24)"

cleanup() {
  rm -f "${TMP_DUMP}"
  docker rm -f "${TEST_CONTAINER}" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "[sunbun-restore-test] Decrypting ${LATEST_BACKUP}..."
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
  -pass env:BACKUP_ENCRYPTION_PASSPHRASE \
  -in "${LATEST_BACKUP}" \
  | gzip -dc > "${TMP_DUMP}"

echo "[sunbun-restore-test] Launching temporary Postgres 16 container..."
docker run -d --name "${TEST_CONTAINER}" \
  -e POSTGRES_USER=restore_verifier \
  -e POSTGRES_PASSWORD="${TEST_PASS}" \
  -e POSTGRES_DB=sunbun_restore_test \
  postgres:16-alpine >/dev/null

for _ in $(seq 1 30); do
  if docker exec "${TEST_CONTAINER}" pg_isready -U restore_verifier -d sunbun_restore_test >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

cat "${TMP_DUMP}" | docker exec -i "${TEST_CONTAINER}" \
  pg_restore -U restore_verifier -d sunbun_restore_test --no-owner --no-acl --exit-on-error

echo "[sunbun-restore-test] Running sanity verification queries..."
docker exec -e PGPASSWORD="${TEST_PASS}" "${TEST_CONTAINER}" \
  psql -U restore_verifier -d sunbun_restore_test -v ON_ERROR_STOP=1 -c \
  "SELECT COUNT(*) AS products FROM \"Product\"; SELECT COUNT(*) AS users FROM \"User\"; SELECT COUNT(*) AS orders FROM \"Order\";"

echo "[sunbun-restore-test] Restore verification PASSED for ${LATEST_BACKUP}."
