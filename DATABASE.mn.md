# Өгөгдлийн сан (MariaDB)

- Үүсгэх: [ISPCONFIG.mn.md](ISPCONFIG.mn.md). Холболт: `DATABASE_URL=mysql://хэрэглэгч:нууц@127.0.0.1:3306/c1trend_shop`.
- Хүснэгт үүсгэх/шинэчлэх: зөвхөн `npm run db:deploy` (deploy.sh өөрөө ажиллуулна).
- Production дээр `prisma db push`, `prisma migrate reset`, `migrate dev` **хэзээ ч бүү ажиллуул**.
- Анхны өгөгдөл: `npm run db:init` (эрх, багц, Trend Shop дэлгүүр). Дахин ажиллуулахад аюулгүй.
- Миграци MariaDB дээр хараахан туршигдаагүй; эхлээд хоосон туршилтын санд ажиллуулж шалгахыг зөвлөж байна.
