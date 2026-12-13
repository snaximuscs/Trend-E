#!/usr/bin/env bash
# Builds this source tree as a new release and switches to it. The previous release stays for rollback.
. "$(dirname "$(readlink -f "$0")")/common.sh"
SOURCE="$(dirname "$(dirname "$(readlink -f "$0")")")"

[ -f "$ENV_FILE" ] || die "Эхлээд scripts/install.sh ажиллуулна."
case "$(env_value DATABASE_URL)" in *DB_PASSWORD*|'') die "DATABASE_URL бөглөөгүй байна: $ENV_FILE";; esac

REL="$BASE/releases/$(date +%Y%m%d-%H%M%S)"
PREV="$(readlink -f "$BASE/current" 2>/dev/null || true)"
install -d -o "$APP_USER" -g "$APP_GROUP" -m 750 "$REL"
tar -C "$SOURCE" --exclude=./node_modules --exclude=./.next --exclude=./.git --exclude=./.tmp --exclude=./storage --exclude='./.env' --exclude='*.zip' --exclude=./release.tar.gz -cf - . | tar -C "$REL" -xf -
chown -R "$APP_USER:$APP_GROUP" "$REL"
as_app ln -s "$ENV_FILE" "$REL/.env"

as_app bash -c "cd '$REL' && npm ci && npm run build"
[ -z "$PREV" ] || bash "$REL/scripts/backup.sh"
# only additive "migrate deploy": never "db push" or "migrate reset" on a live database
as_app bash -c "cd '$REL' && npx prisma migrate deploy && npm run db:init"

switch() { as_app ln -sfn "$1" "$BASE/current.new" && as_app mv -T "$BASE/current.new" "$BASE/current"; }
reload() { as_app pm2 startOrReload "$BASE/current/deploy/pm2/ecosystem.config.cjs" --update-env && as_app pm2 save; }

switch "$REL"; reload
if ! bash "$REL/scripts/healthcheck.sh"; then
  echo "Шинэ хувилбар эрүүл биш байна." >&2
  if [ -n "$PREV" ]; then switch "$PREV"; reload; echo "Өмнөх хувилбар руу буцаалаа (өгөгдлийн сангийн миграци буцаагдахгүй)." >&2; fi
  exit 1
fi

# keep the five newest releases plus the previous one
ls -1dt "$BASE"/releases/* | tail -n +6 | while read -r old; do [ "$old" = "$PREV" ] || rm -rf -- "$old"; done
echo "Амжилттай: $REL"
[ -n "$PREV" ] || echo "Админ үүсгэх: sudo runuser -u $APP_USER -- bash -c \"cd '$BASE/current' && npm run admin:create\""
