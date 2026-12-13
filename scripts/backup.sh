#!/usr/bin/env bash
# Database, uploads and .env (it holds ENCRYPTION_KEY) into shared/backups/<time>. Keeps KEEP_DAYS days.
. "$(dirname "$(readlink -f "$0")")/common.sh"
umask 077
KEEP_DAYS="${KEEP_DAYS:-14}"
OUT="$BASE/shared/backups/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"

CNF="$(mktemp)"; trap 'rm -f "$CNF"' EXIT
DB="$(DATABASE_URL="$(env_value DATABASE_URL)" node "$(dirname "$(readlink -f "$0")")/mycnf.mjs" "$CNF")"
mysqldump --defaults-extra-file="$CNF" --single-transaction --quick --no-tablespaces "$DB" | gzip > "$OUT/database.sql.gz"
tar -C "$BASE/shared" -czf "$OUT/uploads.tar.gz" uploads
cp "$ENV_FILE" "$OUT/env.backup"
echo "$DB" > "$OUT/database.name"
( cd "$OUT" && sha256sum database.sql.gz uploads.tar.gz env.backup > SHA256SUMS )
chown -R "$APP_USER:$APP_GROUP" "$OUT"
find "$BASE/shared/backups" -mindepth 1 -maxdepth 1 -type d -mtime "+$KEEP_DAYS" -exec rm -rf -- {} +
echo "Нөөцлөлт: $OUT"
