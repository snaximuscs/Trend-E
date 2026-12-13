#!/usr/bin/env bash
# Replaces the database and uploads with a backup. DESTRUCTIVE: asks for the database name first.
. "$(dirname "$(readlink -f "$0")")/common.sh"
SRC="$(readlink -f "${1:?Хэрэглээ: restore.sh <нөөцийн хавтас>}")"
[ -f "$SRC/database.sql.gz" ] || die "Нөөц олдсонгүй: $SRC"
( cd "$SRC" && sha256sum -c SHA256SUMS ) || die "Нөөцийн файл гэмтсэн байна."

CNF="$(mktemp)"; trap 'rm -f "$CNF"' EXIT
DB="$(DATABASE_URL="$(env_value DATABASE_URL)" node "$(dirname "$(readlink -f "$0")")/mycnf.mjs" "$CNF")"
echo "Өгөгдлийн сан \"$DB\" болон оруулсан файлууд $SRC нөөцөөр СОЛИГДОНО."
read -r -p "Үргэлжлүүлэх бол өгөгдлийн сангийн нэрийг бичнэ үү: " answer
[ "$answer" = "$DB" ] || die "Цуцаллаа."

bash "$(dirname "$(readlink -f "$0")")/backup.sh"   # safety copy of the current state
as_app pm2 stop trend-e-shop trend-e-shop-worker || true
gunzip -c "$SRC/database.sql.gz" | mysql --defaults-extra-file="$CNF" "$DB"
tar -C "$BASE/shared" -xzf "$SRC/uploads.tar.gz"
chown -R "$APP_USER:$APP_GROUP" "$BASE/shared/uploads"
as_app pm2 restart trend-e-shop trend-e-shop-worker
bash "$(dirname "$(readlink -f "$0")")/healthcheck.sh"
echo "Сэргээлт дууслаа. ENCRYPTION_KEY таарахгүй бол $SRC/env.backup-аас түлхүүрээ сэргээнэ."
