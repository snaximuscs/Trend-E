import { mkdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import { AppError } from '@/lib/errors'
import { randomToken } from '@/lib/crypto'
import { assertLimit } from '@/modules/subscriptions/service'

const ALLOWED = ['jpeg', 'png', 'webp', 'gif', 'avif']

/**
 * Every upload is decoded and re-encoded to WebP, so the stored bytes are always an image
 * whatever the client claimed, and metadata (EXIF location etc.) is dropped.
 */
export async function saveImage(storeId: string, file: File | Buffer, opts: { private?: boolean } = {}) {
  const size = Buffer.isBuffer(file) ? file.length : file.size
  if (!size) throw new AppError('Файл сонгоно уу.')
  if (size > env.maxUploadBytes) throw new AppError(`Файлын хэмжээ ${env.maxUploadBytes / 1048576}MB-аас бага байна.`)
  const input = Buffer.isBuffer(file) ? file : Buffer.from(await file.arrayBuffer())
  let main: Buffer, thumb: Buffer
  try {
    const meta = await sharp(input, { limitInputPixels: 40_000_000 }).metadata()
    if (!meta.format || !ALLOWED.includes(meta.format === 'heif' ? 'avif' : meta.format)) throw new Error('format')
    main = await sharp(input).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toBuffer()
    thumb = await sharp(input).rotate().resize(440, 440, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
  } catch {
    throw new AppError('Зөвхөн JPG, PNG, WebP, GIF, AVIF зураг оруулна.')
  }
  await assertLimit(storeId, 'storageMb', Math.ceil((main.length + thumb.length) / 1048576))
  const root = opts.private ? env.privateDir : env.uploadDir
  const base = randomToken(18)
  await mkdir(path.join(root, storeId), { recursive: true })
  const rel = `${storeId}/${base}.webp`
  const relThumb = `${storeId}/${base}.thumb.webp`
  await writeFile(path.join(root, rel), main)
  await writeFile(path.join(root, relThumb), thumb)
  return db.mediaFile.create({
    data: { storeId, path: rel, thumbPath: relThumb, mime: 'image/webp', size: main.length + thumb.length, isPrivate: !!opts.private },
  })
}

export function mediaPath(m: { path: string; thumbPath: string | null; isPrivate: boolean }, thumb = false) {
  return path.resolve(m.isPrivate ? env.privateDir : env.uploadDir, (thumb && m.thumbPath) || m.path)
}

export async function deleteMedia(storeId: string, id: string) {
  const m = await db.mediaFile.findFirst({ where: { id, storeId } })
  if (!m) return
  await db.mediaFile.delete({ where: { id } })
  for (const t of [false, true]) await unlink(mediaPath(m, t)).catch(() => {})
}
