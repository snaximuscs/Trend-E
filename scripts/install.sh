#!/usr/bin/env bash
# First-time preparation. Creates folders and .env only: it does not install packages or touch Nginx,
# cloudflared, the firewall or other sites.
. "$(dirname "$(readlink -f "$0")")/common.sh"
SOURCE="$(dirname "$(dirname "$(readlink -f "$0")")")"

for bin in node npm pm2 mysql mysqldump curl tar runuser ss; do command -v "$bin" >/dev/null || die "$bin суугаагүй байна (DEPLOYMENT.mn.md үзнэ үү)."; done
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 24 ] || die "Node.js 24 LTS хэрэгтэй."
if ss -ltnH "sport = :$PORT" | grep -q .; then die "$PORT порт ашиглагдаж байна. Өөр порт сонгоно: PORT=3010 (Nginx тохиргоонд мөн адил)."; fi

echo "Сайт: $SITE"; echo "Хэрэглэгч: $APP_USER:$APP_GROUP"; echo "Апп: $BASE"
install -d -o "$APP_USER" -g "$APP_GROUP" -m 750 "$BASE" "$BASE"/releases "$BASE"/shared "$BASE"/shared/{config,logs,backups,home,uploads,uploads/public,uploads/private}

if [ -f "$ENV_FILE" ]; then
  echo ".env аль хэдийн байна, өөрчлөхгүй: $ENV_FILE"
else
  sed "s#/var/www/trend-e.shop/private/trend-shop#$BASE#g; s#^PORT=.*#PORT=$PORT#" "$SOURCE/.env.example" > "$ENV_FILE"
  node "$SOURCE/scripts/secrets.mjs" "$ENV_FILE"
  chown "$APP_USER:$APP_GROUP" "$ENV_FILE"; chmod 600 "$ENV_FILE"
fi
echo
echo "Дараагийн алхам:"
echo "  1. $ENV_FILE доторх DATABASE_URL-ийг (шаардлагатай бол SMTP) бөглөнө"
echo "  2. sudo $SOURCE/scripts/deploy.sh"
