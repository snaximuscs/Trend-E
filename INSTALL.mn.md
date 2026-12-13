# Суулгах заавар (товч)

Дэлгэрэнгүйг [DEPLOYMENT.mn.md](DEPLOYMENT.mn.md)-ээс үзнэ.

**Шаардлага:** Ubuntu 24.04, ISPConfig + Nginx, MariaDB, Node.js 24 LTS, PM2, Redis (зөвлөмжтэй), одоо ажиллаж буй Cloudflare Tunnel.

1. ISPConfig дээр `trend-e.shop` сайт болон өгөгдлийн сан үүсгэнэ ([ISPCONFIG.mn.md](ISPCONFIG.mn.md)).
2. Эх кодын ZIP-ийг түр хавтаст задална.
3. `sudo bash scripts/install.sh`
4. Үүссэн `.env` файлд `DATABASE_URL` бөглөнө.
5. `sudo bash scripts/deploy.sh`
6. Дэлгэцэнд гарсан тушаалаар админ үүсгэнэ (`npm run admin:create`).
7. ISPConfig-д Nginx тохиргоо ([NGINX.mn.md](NGINX.mn.md)), дараа нь Tunnel ([CLOUDFLARE_TUNNEL.mn.md](CLOUDFLARE_TUNNEL.mn.md)).

Үндсэн нууц үг, демо бүртгэл байхгүй. Админыг зөвхөн сервер дээрх тушаалаар үүсгэнэ.
