# ISPConfig "nginx Directives"

`ispconfig-directives.conf`-ийн агуулгыг Sites → trend-e.shop → Options → nginx Directives талбарт буулгана. **Сервер дээр туршаагүй** тул хадгалсны дараа `sudo nginx -t`-ээр шалгана.

| Мөр | Зорилго |
|---|---|
| `set_real_ip_from 127.0.0.1` + `CF-Connecting-IP` | Зөвхөн локал cloudflared-ээс ирсэн үед зочны жинхэнэ IP-г авна |
| `location ^~ /` | Бүх хүсэлтийг апп руу дамжуулна; ACME, /stats ISPConfig-д үлдэнэ |
| `X-Real-IP`, `X-Forwarded-For` дарж бичих | Зочин IP хуурамчаар илгээх боломжгүй (rate limit үүнд тулгуурладаг) |
| `X-Forwarded-Proto https` | HTTPS давталтаас сэргийлнэ |
| `proxy_cache off` | Хувийн хуудас кэшлэгдэхгүй |

- "duplicate location" алдаа гарвал сайтын vhost дотор `location /` аль хэдийн байгаа эсэхийг шалгана (ISPConfig ижил location-ыг ихэвчлэн нэгтгэдэг).
- Порт 3000 биш бол бүх мөрөнд солино.
