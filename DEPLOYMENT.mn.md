# Байршуулалт

> Эдгээр скриптийг Ubuntu + ISPConfig сервер дээр **хараахан туршаагүй**. Эхний удаа алхам алхмаар гүйцэтгэж, гаралтыг шалгаарай.

## 1. Урьдчилсан шалгалт
```
node -v            # v24.x
nginx -v; mysql --version
sudo ss -ltnp | grep ':3000'   # хоосон байх ёстой
```
Node, PM2, Redis байхгүй бол өөрийн серверийн бодлогоор суулгана (`sudo npm i -g pm2`). Скриптүүд систем дээр багц суулгахгүй, бусад сайт, firewall, SSH, DNS-д хүрэхгүй.

## 2. Хавтасны бүтэц
```
/var/www/trend-e.shop/            (ISPConfig: /var/www/clients/clientN/webN)
├── web/                          нийтийн хавтас — апп энд байрлахгүй
└── private/trend-shop/
    ├── current -> releases/<огноо>
    ├── releases/
    └── shared/{config/.env, uploads/, backups/, home/}
```
Сайтын бодит зам, эзэмшигчийг скрипт өөрөө олно. Буруу олвол: `sudo SITE=/var/www/clients/client1/web5 APP_USER=web5 bash scripts/install.sh`.

## 3. Суулгах
```
sudo bash scripts/install.sh
sudo nano /var/www/trend-e.shop/private/trend-shop/shared/config/.env
sudo bash scripts/deploy.sh
```
`deploy.sh`: шинэ release үүсгэх → `npm ci`, build → (хуучин хувилбар байвал) нөөцлөлт → `prisma migrate deploy` → `db:init` → `current` шилжүүлэх → PM2 reload → эрүүл мэндийн шалгалт. Амжилтгүй бол өмнөх release руу буцна.

## 4. Админ үүсгэх
```
sudo runuser -u <webN> -- bash -c "cd /var/www/trend-e.shop/private/trend-shop/current && npm run admin:create"
```

## 5. Сервер асахад автоматаар ажиллуулах
```
B=/var/www/trend-e.shop/private/trend-shop
sudo env PATH=$PATH PM2_HOME=$B/shared/home/.pm2 pm2 startup systemd -u <webN> --hp $B/shared/home
```
PM2-ын оронд systemd ашиглах бол `deploy/systemd/` доторх unit файлуудыг үзнэ (хоёуланг зэрэг бүү ашигла).

## 6. Шинэчлэх ба буцаах
- Шинэ ZIP-ийг задлаад тэр хавтаснаас `sudo bash scripts/update.sh`.
- Буцаах: `sudo bash scripts/rollback.sh`. Өгөгдлийн сангийн миграци буцаагдахгүй.

## 7. Хуучин (D1) өгөгдөл шилжүүлэх
```
npx wrangler d1 execute <db> --remote --json --command "select * from records" > d1.json
npm run migrate:d1 -- d1.json <хуучин-shop>          # туршилт, юу ч бичихгүй
npm run migrate:d1 -- d1.json <хуучин-shop> --apply
```
Эхлээд нөөц авна. Админуудыг гараар дахин урина.
