'use client'
import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Loader2, MessageSquareText, RotateCcw, Smartphone } from 'lucide-react'
import { checkVerify, startVerify } from '@/app/phone-actions'
import type { VerifyStart } from '@/modules/auth/phone'

/** Step 1: the number. Step 2: the customer texts the code from that phone; the page polls every 3 s. */
export function PhoneVerify({ next, phone: initial = '' }: { next: string; phone?: string }) {
  const router = useRouter()
  const [phone, setPhone] = useState(initial)
  const [s, setS] = useState<VerifyStart | null>(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [expired, setExpired] = useState(false)
  const [pending, start] = useTransition()
  const busy = useRef(false)

  useEffect(() => {
    if (!s || done || expired) return
    const t = setInterval(async () => {
      if (busy.current) return
      busy.current = true
      const r = await checkVerify(s.sessionId).finally(() => { busy.current = false })
      if (!r.ok) { setError(r.error); setS(null); return }
      if (r.data.status === 'VERIFIED') { setDone(true); setTimeout(() => { router.replace(next); router.refresh() }, 900) }
      if (r.data.status === 'EXPIRED' || Date.now() > Date.parse(s.expiresAt)) setExpired(true)
    }, 3000)
    return () => clearInterval(t)
  }, [s, done, expired, next, router])

  const begin = (e?: React.FormEvent) => {
    e?.preventDefault()
    setError(''); setExpired(false); setDone(false)
    start(async () => {
      const r = await startVerify(phone)
      if (r.ok) setS(r.data)
      else setError(r.error)
    })
  }

  if (done) return (
    <div role="status" className="grid place-items-center gap-3 py-6 text-center">
      <CheckCircle2 size={48} className="text-ok" />
      <p className="display text-xl font-bold">Дугаар баталгаажлаа</p>
      <p className="text-sm text-muted">Үргэлжлүүлж байна…</p>
    </div>
  )

  if (!s) return (
    <form onSubmit={begin} className="grid gap-4">
      <label className="label">Утасны дугаар
        <span className="relative">
          <Smartphone size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input className="input !pl-10 text-lg tracking-wider" value={phone} onChange={(e) => setPhone(e.target.value)} required inputMode="tel" autoComplete="tel" placeholder="9911 2233" autoFocus maxLength={16} />
        </span>
      </label>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <button className="btn btn-primary !rounded-full" disabled={pending}>{pending ? <><Loader2 size={16} className="animate-spin" />Түр хүлээнэ үү…</> : 'Үргэлжлүүлэх'}</button>
      <p className="text-xs text-muted">Танд SMS ирэхгүй. Харин та өөрийн утаснаасаа богино код илгээж дугаараа баталгаажуулна. Үйлчилгээний SMS-ийн төлбөрийг оператор тооцно.</p>
    </form>
  )

  return (
    <div className="grid gap-4">
      <ol className="grid gap-3 text-sm">
        <li className="flex gap-3"><b className="num !text-xs grid size-6 shrink-0 place-items-center rounded-full bg-tint">1</b><span><b>{s.phone}</b> дугаартай утаснаасаа</span></li>
        <li className="flex gap-3"><b className="num !text-xs grid size-6 shrink-0 place-items-center rounded-full bg-tint">2</b><span><b className="display">{s.shortcode}</b> дугаар руу доорх кодыг SMS-ээр илгээнэ үү</span></li>
      </ol>
      <div className="glow-soft grain relative overflow-hidden rounded-[1.2rem] p-5 text-center">
        <p className="relative z-10 text-xs tracking-widest text-white/60 uppercase">SMS-ийн текст</p>
        <p className="display relative z-10 mt-1 text-5xl font-extrabold tracking-[.25em] text-lime select-all">{s.text}</p>
      </div>
      <a href={s.smsUri} className="btn btn-primary !rounded-full md:hidden"><MessageSquareText size={18} />SMS бичих</a>
      <p className="text-sm text-muted">{s.instruction}</p>
      {expired
        ? <button type="button" onClick={() => begin()} className="btn !rounded-full"><RotateCcw size={16} />Хугацаа дууслаа. Дахин эхлүүлэх</button>
        : <p role="status" className="flex items-center gap-2 text-sm text-muted"><Loader2 size={16} className="animate-spin text-primary" />Таны SMS-ийг хүлээж байна…</p>}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <button type="button" onClick={() => { setS(null); setError('') }} className="justify-self-start text-sm text-muted underline-offset-4 hover:underline">Өөр дугаар оруулах</button>
    </div>
  )
}
