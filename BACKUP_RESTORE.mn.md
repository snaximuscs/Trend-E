# Нөөцлөлт ба сэргээлт

> Скриптүүдийг сервер дээр туршаагүй. Ашиглалтад оруулахын өмнө туршилтын санд сэргээж үзнэ.

## Нөөцлөх
`sudo bash scripts/backup.sh` → `shared/backups/<огноо>/`: `database.sql.gz`, `uploads.tar.gz`, `env.backup`, `SHA256SUMS`. 14 хоногоос хуучныг устгана (`KEEP_DAYS=30`).

Өдөр бүр (root crontab):
```
30 3 * * * bash /var/www/trend-e.shop/private/trend-shop/current/scripts/backup.sh >/var/log/trend-shop-backup.log 2>&1
```
Нөөцийг **өөр машин руу** хуулна. `env.backup` дотор нууц түлхүүрүүд байгаа тул шифрлэж хадгална.

## Сэргээх
`sudo bash scripts/restore.sh <нөөцийн хавтас>` — одоогийн өгөгдлийг эхлээд нөөцөлж, өгөгдлийн сангийн нэрийг бичиж баталгаажуулсны дараа солино. `ENCRYPTION_KEY` өөр бол QPay, 2FA тохиргоо уншигдахгүй.
