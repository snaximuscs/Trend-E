import Link from 'next/link'

export const metadata = { title: 'Trend E-Shop — онлайн дэлгүүрийн платформ' }

export default function Saas({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-line bg-surface">
        <nav className="wrap flex flex-wrap items-center gap-3 py-3">
          <Link href="/saas" className="mr-auto text-lg font-extrabold text-primary">Trend E-Shop</Link>
          <Link className="btn btn-sm" href="/saas/pricing">Үнэ</Link>
          <Link className="btn btn-sm" href="/saas/login">Нэвтрэх</Link>
          <Link className="btn btn-sm btn-primary" href="/saas/register">Дэлгүүр нээх</Link>
        </nav>
      </header>
      <main className="wrap enter py-8">{children}</main>
    </>
  )
}
