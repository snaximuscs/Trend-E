#!/usr/bin/env bash
# Points `current` at an earlier release (default: the one before the current). Database is not rolled back.
. "$(dirname "$(readlink -f "$0")")/common.sh"
NOW="$(readlink -f "$BASE/current")"
TARGET="${1:-$(ls -1d "$BASE"/releases/* | sort | awk -v now="$NOW" '$0 < now' | tail -1)}"
[ -n "$TARGET" ] && [ -d "$TARGET/.next" ] || die "Буцах хувилбар олдсонгүй."
as_app ln -sfn "$TARGET" "$BASE/current.new" && as_app mv -T "$BASE/current.new" "$BASE/current"
as_app pm2 startOrReload "$BASE/current/deploy/pm2/ecosystem.config.cjs" --update-env
as_app pm2 save
echo "Буцаалаа: $TARGET"
bash "$TARGET/scripts/healthcheck.sh"
