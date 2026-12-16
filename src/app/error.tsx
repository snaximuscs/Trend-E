'use client'
import { useEffect } from 'react'
import { isStaleDeploy, reloadOnce } from '@/lib/stale-deploy'

export default function Error({ error }: { error: Error; reset: () => void }) {
  // a tab left open across a deploy: load the new release instead of showing an error
  useEffect(() => { if (isStaleDeploy(error)) reloadOnce() }, [error])
  return (
    <main className="empty">
      <h1>Алдаа гарлаа</h1>
      <p className="my-3">{error.message.includes('эрх') ? error.message : 'Хуудсыг ачаалж чадсангүй.'}</p>
      <button className="btn btn-primary" onClick={() => window.location.reload()}>Дахин оролдох</button>
    </main>
  )
}
