// Shared Mongolian labels for status codes. Add en.ts with the same shape for another language.
export const orderStatus: Record<string, string> = {
  PENDING: 'Шинэ захиалга', CONFIRMED: 'Баталгаажсан', PROCESSING: 'Бэлтгэж байна', READY: 'Бэлэн болсон',
  COMPLETED: 'Дууссан', CANCELLED: 'Цуцлагдсан', RETURNED: 'Буцаагдсан',
}
export const paymentStatus: Record<string, string> = {
  UNPAID: 'Төлөөгүй', PARTIALLY_PAID: 'Хэсэгчлэн төлсөн', PAID: 'Төлсөн', REFUNDED: 'Буцаан олгосон',
  PARTIALLY_REFUNDED: 'Хэсэгчлэн буцаасан', FAILED: 'Амжилтгүй',
}
export const fulfillmentStatus: Record<string, string> = {
  PENDING: 'Хүлээгдэж байна', READY_FOR_PICKUP: 'Ирж авахад бэлэн', PICKED_UP: 'Ирж авсан',
  OUT_FOR_DELIVERY: 'Хүргэлтэд гарсан', DELIVERED: 'Хүргэгдсэн', DELIVERY_FAILED: 'Хүргэлт амжилтгүй',
  RETURNED: 'Буцаагдсан',
}
export const fulfillmentMethod: Record<string, string> = {
  PICKUP: 'Өөрөө ирж авах', DELIVERY: 'Хүргэлтээр авах', INTERCITY: 'Орон нутаг руу явуулах',
}
export const paymentMethod: Record<string, string> = {
  CASH: 'Бэлнээр', BANK: 'Дансны шилжүүлэг', COD: 'Хүргэлтээр төлөх', PICKUP: 'Очиж авахдаа төлөх', QPAY: 'QPay',
}
export const orderSource: Record<string, string> = {
  WEBSITE: 'Вэбсайт', FACEBOOK: 'Facebook', INSTAGRAM: 'Instagram', PHONE: 'Утсаар', INSTORE: 'Дэлгүүрээс', MANUAL: 'Гараар',
}
export const paymentRowStatus: Record<string, string> = {
  PENDING: 'Шалгаж байна', CONFIRMED: 'Баталгаажсан', REJECTED: 'Татгалзсан',
}
export const storeStatus: Record<string, string> = {
  ACTIVE: 'Идэвхтэй', SUSPENDED: 'Түдгэлзүүлсэн', ARCHIVED: 'Архивласан',
}
