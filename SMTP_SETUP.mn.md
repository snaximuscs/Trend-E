# SMTP (и-мэйл)

`.env`: `SMTP_HOST`, `SMTP_PORT` (587 эсвэл 465), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`. Дараа нь апп, worker-ыг restart хийнэ.

- ISPConfig-ийн mailbox ашиглаж болно. Домэйнд SPF, DKIM, DMARC тохируулна.
- SMTP-гүй бол нууц үг сэргээх, баталгаажуулах и-мэйл очихгүй; админ `npm run admin:recover` ашиглана.
- Алдааг Супер админ → Системийн төлөвөөс харна.
- Бодит и-мэйл илгээлт хараахан туршигдаагүй.
