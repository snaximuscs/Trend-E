import Link from 'next/link'
export default function NotFound() {
  return (
    <main className="empty">
      <h1>404 — Хуудас олдсонгүй</h1>
      <p className="my-3">Хайсан хуудас байхгүй эсвэл зөөгдсөн байна.</p>
      <Link className="btn btn-primary" href="/">Нүүр хуудас</Link>
    </main>
  )
}
