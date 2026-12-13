# PM2

Процессууд: `trend-e-shop` (вэб), `trend-e-shop-worker` (ажлын). PM2 нь сайтын хэрэглэгчийн өөрийн `PM2_HOME`-той тул бусад аппаас тусдаа.

```
B=/var/www/trend-e.shop/private/trend-shop
P="sudo runuser -u <webN> -- env PM2_HOME=$B/shared/home/.pm2 pm2"
$P status
$P logs trend-e-shop --lines 100
$P restart trend-e-shop trend-e-shop-worker
```
`pm2 kill`, `pm2 delete all` бүү ашигла.
