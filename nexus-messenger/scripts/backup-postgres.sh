#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "$BACKUP_DIR"

: "${DATABASE_URL:?DATABASE_URL must be set}"

OUT_FILE="${BACKUP_DIR}/nexus_pg_${TIMESTAMP}.sql.gz"
pg_dump "$DATABASE_URL" --no-owner --no-acl | gzip -9 > "$OUT_FILE"
sha256sum "$OUT_FILE" > "${OUT_FILE}.sha256"

find "$BACKUP_DIR" -type f -name "nexus_pg_*.sql.gz*" -mtime +"$RETENTION_DAYS" -delete
echo "Backup created: $OUT_FILE"
