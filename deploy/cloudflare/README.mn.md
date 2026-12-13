# Tunnel-д trend-e.shop нэмэх

Эхлээд одоогийн tunnel ямар удирдлагатайг тодорхойлно: `systemctl cat cloudflared`. `--token` байвал dashboard-аас (remote), `config.yml` байвал файлаар (local) удирддаг.

## A. Dashboard (remote-managed)
Zero Trust → Networks → Tunnels → одоогийн tunnel → **Public Hostname → Add**:
- Hostname: `trend-e.shop`
- Service: `HTTP` → `127.0.0.1:80`
- Additional settings → HTTP Settings → **HTTP Host Header**: `trend-e.shop`

## B. config.yml (locally-managed)
Эхлээд хуулбар авна: `sudo cp /etc/cloudflared/config.yml /etc/cloudflared/config.yml.bak`.
`ingress` жагсаалтад, хамгийн сүүлийн `http_status:404` дүрмийн **өмнө** нэмнэ:
```yaml
  - hostname: trend-e.shop
    service: http://127.0.0.1:80
    originRequest:
      httpHostHeader: trend-e.shop
```
```
sudo cloudflared tunnel ingress validate
cloudflared tunnel route dns <tunnel-нэр> trend-e.shop
sudo systemctl restart cloudflared      # бусад сайт хэдэн секунд тасарна
```
`trend-e.shop`-ийн DNS бичлэг аль хэдийн өөр зүйл рүү заасан байвал солихоосоо өмнө шалгана.

## Cloudflare тохиргоо
- SSL/TLS → Edge Certificates → **Always Use HTTPS**: асаах.
- Cache Rules: `/admin*`, `/superadmin*`, `/account*`, `/api/*`-д кэш бүү тохируул ("Cache Everything" хэрэглэхгүй).
- Rocket Loader унтраах (скриптийн дарааллыг эвдэж болно).

Tunnel token, credentials файлыг хэнд ч илгээхгүй, репо-д хийхгүй.
