#!/usr/bin/env bash
set -euo pipefail

# Idempotent local PostgreSQL setup for Blockchain CP in WSL Ubuntu.
# Creates dedicated `ewaste_app` role, `ewaste_dev`, and `ewaste_test`,
# writes DATABASE_URL to backend/.env without printing secrets.

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$REPO_ROOT/backend/.env"

if ! command -v psql >/dev/null 2>&1; then
  echo "[1/5] Installing PostgreSQL from Ubuntu apt repository..."
  sudo apt-get update
  sudo apt-get install -y postgresql postgresql-contrib
else
  echo "[1/5] PostgreSQL already installed."
fi

echo "[2/5] Starting PostgreSQL service..."
sudo service postgresql start

# Generate a random password securely (never printed)
DB_PASS="$(openssl rand -hex 20)"

echo "[3/5] Creating dedicated role ewaste_app and isolated databases ewaste_dev / ewaste_test..."
sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'ewaste_app') THEN
    CREATE ROLE ewaste_app WITH LOGIN PASSWORD '${DB_PASS}';
  ELSE
    ALTER ROLE ewaste_app WITH LOGIN PASSWORD '${DB_PASS}';
  END IF;
END
\$\$;
SQL

sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname = 'ewaste_dev'" | grep -q 1 \
  || sudo -u postgres createdb -O ewaste_app ewaste_dev
sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname = 'ewaste_test'" | grep -q 1 \
  || sudo -u postgres createdb -O ewaste_app ewaste_test

echo "[4/5] Verifying loopback connectivity..."
PGPASSWORD="${DB_PASS}" psql -h 127.0.0.1 -p 5432 -U ewaste_app -d ewaste_dev -c "SELECT current_database(), current_user;" >/dev/null
PGPASSWORD="${DB_PASS}" psql -h 127.0.0.1 -p 5432 -U ewaste_app -d ewaste_test -c "SELECT current_database(), current_user;" >/dev/null

echo "[5/5] Writing DATABASE_URL to backend/.env (redacted)..."
NEW_URL="postgresql://ewaste_app:${DB_PASS}@127.0.0.1:5432/ewaste_dev"
if [ -f "$ENV_FILE" ]; then
  if grep -q '^DATABASE_URL=' "$ENV_FILE"; then
    sed -i "s|^DATABASE_URL=.*|DATABASE_URL=${NEW_URL}|" "$ENV_FILE"
  else
    printf '\nDATABASE_URL=%s\n' "$NEW_URL" >> "$ENV_FILE"
  fi
else
  printf 'DATABASE_URL=%s\n' "$NEW_URL" > "$ENV_FILE"
fi

echo "[READY] PostgreSQL configured for Blockchain CP (ewaste_dev & ewaste_test ready on 127.0.0.1:5432)."
echo "[INFO] Credentials were written directly to backend/.env and not printed."
