# Trend Shop
Node.js 24 болон npm ашиглана. Төслийн хавтсанд дараах командуудыг ажиллуулна.
```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_mature_zarda.sql
npm start
```
SQL командыг шинэ локал санд нэг удаа ажиллуулна. release.tar.gz нь байршуулсан хувилбарын build.
Админ нэвтрэлт ChatGPT Sites-ийн баталгаажуулсан хэрэглэгчийн мэдээлэлд тулгуурладаг. Локал сервер дээр нэвтрэлт автоматаар ажиллахгүй. VPS дээр өөрийн баталгаажуулалт хэрэгжүүлж, клиентээс ирэх oai-authenticated-* толгойг шууд бүү итгэмжил. Эхний эзэмшигчээ хаалттай орчинд бүртгэсний дараа нийтэд нээнэ.
