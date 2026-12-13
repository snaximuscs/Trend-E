# ISPConfig тохиргоо

1. **Sites → Add new website**: Domain `trend-e.shop`, PHP `Disabled`, "Rewrite HTTP to HTTPS" **унтраах** (TLS нь Cloudflare дээр дуусна, асаавал давталт үүснэ).
2. **Sites → Database user**, дараа нь **Database**: нэр `trend_shop` (ISPConfig урдаа `cN` угтвар нэмнэ, жишээ `c1trend_shop`), charset `utf8mb4`. Зөвхөн localhost хандалт.
3. `.env` доторх `DATABASE_URL`-д угтвартай бодит нэрийг бичнэ. Нууц үгэнд тусгай тэмдэгт байвал URL кодчилно (`@` → `%40`).
4. **Options → nginx Directives** талбарт `deploy/nginx/ispconfig-directives.conf`-ийг буулгана.
5. Хадгалсны дараа 1–2 минут хүлээгээд `sudo nginx -t` ажиллуулна. ISPConfig-ийн үүсгэсэн vhost файлыг гараар засахгүй.

Сайтын shell хандалт идэвхгүй байж болно: скриптүүд root-оос `runuser` ашиглан сайтын хэрэглэгчээр ажиллана.
