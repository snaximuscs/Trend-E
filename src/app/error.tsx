'use client'
export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main className="empty">
      <h1>Алдаа гарлаа</h1>
      <p className="my-3">{error.message.includes('эрх') ? error.message : 'Хуудсыг ачаалж чадсангүй.'}</p>
      <button className="btn btn-primary" onClick={reset}>Дахин оролдох</button>
    </main>
  )
}
