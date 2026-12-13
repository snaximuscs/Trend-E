# Shared by the other scripts. Override any value from the environment, e.g. SITE=/var/www/clients/client3/web7
set -euo pipefail
DOMAIN="${DOMAIN:-trend-e.shop}"
PORT="${PORT:-3000}"

die() { echo "АЛДАА: $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "root эрхээр ажиллуулна (sudo). Апп нь сайтын эрхгүй хэрэглэгчээр ажиллана."

# ISPConfig keeps sites in /var/www/clients/clientN/webN with /var/www/<domain> as a symlink: detect, never assume.
SITE="${SITE:-$(readlink -f "/var/www/$DOMAIN" || true)}"
[ -d "$SITE/private" ] || die "Сайтын хавтас олдсонгүй (/var/www/$DOMAIN). ISPConfig дээр сайтаа үүсгээд SITE=... гэж зааж өгнө."
BASE="${BASE:-$SITE/private/trend-shop}"
APP_USER="${APP_USER:-$(stat -c %U "$SITE/private")}"
APP_GROUP="$(id -gn "$APP_USER")"
[ "$APP_USER" != root ] || die "Апп-ыг root хэрэглэгчээр ажиллуулахгүй. APP_USER=... зааж өгнө үү."
ENV_FILE="$BASE/shared/config/.env"

as_app() {
  runuser -u "$APP_USER" -- env HOME="$BASE/shared/home" PM2_HOME="$BASE/shared/home/.pm2" PORT="$PORT" APP_DIR="$BASE/current" "$@"
}
env_value() { sed -n "s/^$1=//p" "$ENV_FILE" | head -1 | sed 's/^"//; s/"$//'; }
