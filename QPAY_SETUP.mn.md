# QPay тохиргоо

> QPay-г бодит эсвэл sandbox орчинд **туршаагүй**. Хүсэлтийн талбарууд албан ёсны баримтаас, харин хариуны талбарын нэрс (`access_token`, `invoice_id`, `qr_image`, `urls`, `rows/payment_status/payment_amount`) баталгаажаагүй. Ашиглахын өмнө sandbox-д заавал шалгана. Танихгүй хариу ирвэл захиалга төлөгдсөн болохгүй.

1. QPay-тэй мерчант гэрээ байгуулж нэвтрэх нэр, нууц үг, invoice code авна.
2. Trend Shop: `.env`-д `QPAY_ENABLED=true`, `QPAY_USERNAME`, `QPAY_PASSWORD`, `QPAY_INVOICE_CODE`; туршилтад `QPAY_BASE_URL=https://merchant-sandbox.qpay.mn/v2`.
3. Админ → Тохиргоо → Төлбөр: QPay идэвхжүүлнэ. Бусад дэлгүүр мэдээллээ энд оруулна (шифрлэгдэнэ).
4. Callback: `https://trend-e.shop/api/v1/payments/qpay/callback/<token>` автоматаар илгээгдэнэ. Callback ирэхгүй бол харилцагчийн "Шалгах" товч ба worker (минут тутам) шалгана.
5. Туршилт: бага дүнтэй захиалга → QR төлөх → захиалга "Төлсөн" болсон, давхар бүртгэгдээгүйг шалгана.
