# Асуудал шийдэх

| Шинж тэмдэг | Шалгах зүйл |
|---|---|
| 502 Bad Gateway | `pm2 status`; `curl http://127.0.0.1:3000/api/health`; порт Nginx тохиргоотой таарч буй эсэх |
| `/api/health` 503 | `database: error` → DATABASE_URL, MariaDB; `redis: error` → REDIS_URL |
| Дахин чиглүүлэлтийн давталт | ISPConfig "Rewrite HTTP to HTTPS" унтраах; `X-Forwarded-Proto https` |
| Форм илгээхэд алдаа (origin) | `.env` `APP_DOMAIN=trend-e.shop`, дараа нь дахин build (deploy) |
| Нэвтрэхэд буцаад нэвтрэх хуудас | `APP_URL=https://...` байгаа ч http-ээр орж байна (Secure cookie) |
| Нүүр хуудас 404 | `DEFAULT_STORE_SLUG` build үеийнхтэй таарах; `npm run db:init` |
| Зураг харагдахгүй | `UPLOAD_DIRECTORY` зам, эзэмшигч |
| Хүргэлт сонгох боломжгүй | Админ → Хүргэлтийн тариф нэмэх |
| И-мэйл очихгүй | SMTP тохиргоо; Супер админ → Системийн төлөв |
| "Олон оролдлого" | 10–60 минут хүлээнэ |
| Админ нууц үг мартсан | `npm run admin:recover` |

Лог: `pm2 logs trend-e-shop` ба `trend-e-shop-worker`; Nginx: сайтын `log/error.log`.
