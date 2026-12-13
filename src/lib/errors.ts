/** Error whose message is safe to show to the user (Mongolian). */
export class AppError extends Error {
  constructor(message: string, public status = 400) {
    super(message)
    this.name = 'AppError'
  }
}
export const forbidden = () => new AppError('Танд энэ үйлдэл хийх эрх байхгүй байна.', 403)
export const notFound = (what = 'Мэдээлэл') => new AppError(`${what} олдсонгүй.`, 404)
