# Nginx

Тохиргоо: [deploy/nginx/ispconfig-directives.conf](deploy/nginx/ispconfig-directives.conf), тайлбар: [deploy/nginx/README.mn.md](deploy/nginx/README.mn.md).

Шалгах:
```
sudo nginx -t && echo OK
curl -sI -H 'Host: trend-e.shop' http://127.0.0.1/api/health
```
`nginx -t` амжилтгүй бол reload бүү хий; ISPConfig талбараас тохиргоогоо хасаж хадгална.
