import { WifiOff } from 'lucide-react'

export const metadata = { title: 'Сүлжээгүй байна', robots: { index: false } }

// the service worker shows this page when there is no connection
export default function Offline() {
  return (
    <main className="shop dark grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <span className="mx-auto grid size-16 -rotate-6 place-items-center rounded-2xl bg-lime text-night"><WifiOff size={30} /></span>
        <h1 className="display mt-6 !text-2xl font-extrabold">Интернэт холболт алга</h1>
        <p className="mt-2 text-muted">Холболтоо шалгаад дахин оролдоно уу.</p>
        <a href="/" className="pill mt-6">Дахин ачаалах</a>
      </div>
    </main>
  )
}
