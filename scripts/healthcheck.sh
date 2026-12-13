#!/usr/bin/env bash
# Exit code 0 when the app and its database answer. Safe to run from cron or monitoring, no root needed.
PORT="${PORT:-3000}"
for _ in $(seq 1 30); do
  if body="$(curl -fsS -m 5 "http://127.0.0.1:$PORT/api/health" 2>/dev/null)"; then echo "$body"; exit 0; fi
  sleep 2
done
echo "Апп 127.0.0.1:$PORT дээр эрүүл хариу өгсөнгүй." >&2
exit 1
