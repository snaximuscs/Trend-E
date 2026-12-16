'use client'
import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, CheckCircle2, Copy, Loader2, MessageSquareText, RefreshCw, RotateCcw, Smartphone, Timer } from 'lucide-react'
import { checkVerify, startVerify } from '@/app/phone-actions'
import type { VerifyStart } from '@/modules/auth/phone'
import { isStaleDeploy, reloadOnce } from '@/lib/stale-deploy'

/** A thrown action call (old release, network down) becomes a message instead of the error page. */
async function safely<T>(call: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>) {
  try {
    return await call()
  } catch (e) {
    if (isStaleDeploy(e) && reloadOnce()) return { ok: false as const, error: 'Сайт шинэчлэгдлээ. Хуудсыг дахин ачаалж байна…' }
    return { ok: false as const, error: 'Холболт тасарлаа. Дахин оролдоно уу.' }
  }
}

/** A precise pointer that can hover: a computer, where a QR replaces the "open messages" button. */
function useDesktop() {
  const [desktop, setDesktop] = useState<boolean | null>(null)
  useEffect(() => {
    const mq = matchMedia('(hover: hover) and (pointer: fine)')
    const on = () => setDesktop(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return desktop
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <button type="button" aria-label={done ? `${label} хуулсан` : `${label} хуулах`} className="btn grid size-11 shrink-0 place-items-center !rounded-full !p-0"
      onClick={async () => { await navigator.clipboard?.writeText(value).catch(() => null); setDone(true); setTimeout(() => setDone(false), 1500) }}>
      {done ? <Check size={18} className="text-ok" /> : <Copy size={18} />}
    </button>
  )
}

/**
 * Step 1: the number. Step 2: the shopper texts the shown text from that phone to the shortcode;
 * the page asks the server every 3 s and moves on by itself once verified. Nothing is typed back.
 */
export function PhoneVerify({ next, phone: initial = '' }: { next: string; phone?: string }) {
  const router = useRouter()
  const desktop = useDesktop()
  const [phone, setPhone] = useState(initial)
  const [s, setS] = useState<VerifyStart | null>(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [expired, setExpired] = useState(false)
  const [left, setLeft] = useState(0)
  const [checking, setChecking] = useState(false)
  const [pending, start] = useTransition()
  const busy = useRef(false)

  // one status question to the server; it alone decides, the browser only passes the sessionId
  const check = useCallback(async (manual = false) => {
    if (!s || busy.current) return
    busy.current = true
    if (manual) setChecking(true)
    const r = await safely(() => checkVerify(s.sessionId)).finally(() => { busy.current = false; setChecking(false) })
    // a dropped connection is retried by the next poll; only a server answer ends the session
    if (!r.ok) { setError(r.error); if (!r.error.startsWith('Холболт')) setS(null); return }
    setError('')
    if (r.data.status === 'VERIFIED') { setDone(true); setTimeout(() => { router.replace(next); router.refresh() }, 900) }
    else if (r.data.status === 'EXPIRED') setExpired(true)
  }, [s, next, router])

  // m:ss until expiresAt; at zero one last check, then polling stops
  useEffect(() => {
    if (!s || done || expired) return
    const tick = () => {
      const ms = Date.parse(s.expiresAt) - Date.now()
      setLeft(Math.max(0, Math.ceil(ms / 1000)))
      if (ms <= 0) void check().finally(() => setExpired(true))
    }
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [s, done, expired, check])

  useEffect(() => {
    if (!s || done || expired) return
    const t = setInterval(() => void check(), 3000)
    return () => clearInterval(t)
  }, [s, done, expired, check])

  const begin = (e?: React.FormEvent) => {
    e?.preventDefault()
    setError(''); setExpired(false); setDone(false)
    start(async () => {
      const r = await safely(() => startVerify(phone))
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
      <p className="text-xs text-muted">Танд код ирэхгүй. Та энэ дугаартай утаснаасаа богино мессеж илгээж баталгаажуулна.</p>
    </form>
  )

  const mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  const rows: [string, string, boolean][] = [['Илгээх дугаар', s.phone, false], ['Хүлээн авагч', s.shortcode, true], ['Мессеж', s.text, true]]

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">Доорх мессежийг илгээнэ үү</p>
        {!expired && <span role="timer" aria-label={`${mmss} үлдлээ`} className={`display inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold tabular-nums ${left <= 60 ? 'bg-bad/15 text-bad' : 'bg-tint text-primary'}`}><Timer size={14} />{mmss}</span>}
      </div>

      <table className="w-full overflow-hidden rounded-2xl text-left">
        <tbody>
          {rows.map(([label, value, copy]) => (
            <tr key={label} className="border-b border-line last:border-0">
              <th scope="row" className="w-24 bg-tint px-3 py-3 align-middle text-xs font-semibold text-muted sm:w-32 sm:px-4">{label}</th>
              <td className="bg-surface px-3 py-2 sm:px-4">
                <span className="flex items-center justify-between gap-2">
                  <span className="display text-2xl font-extrabold tracking-wider whitespace-nowrap select-all sm:text-3xl">{value}</span>
                  {copy && desktop === false && <CopyButton value={value} label={label} />}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {s.instruction && <p className="text-sm">{s.instruction}</p>}
      <ul className="grid gap-1 text-xs text-muted">
        <li>• 2 SIM-тэй бол <b className="text-ink">{s.phone}</b> дугаартай SIM-ээсээ илгээнэ үү.</li>
      </ul>

      {expired ? (
        <div className="grid gap-2">
          <p role="alert" className="text-sm font-semibold text-bad">Хугацаа дууслаа.</p>
          <button type="button" onClick={() => begin()} disabled={pending} className="btn btn-primary !rounded-full"><RotateCcw size={16} />Шинээр эхлүүлэх</button>
        </div>
      ) : <>
        {desktop === false && <a href={s.smsUri} className="btn btn-primary !min-h-12 !rounded-full"><MessageSquareText size={18} />Мессеж бичих апп нээх</a>}
        {desktop && s.qr && (
          <figure className="flex items-center gap-4 rounded-2xl border border-line p-3">
            <span className="block size-36 shrink-0 overflow-hidden rounded-xl bg-white p-1 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: s.qr }} />
            <figcaption className="text-sm text-muted">Утасныхаа камераар уншуулахад мессеж бэлэн болно. <b className="text-ink">Илгээх</b> товчоо л дарна.</figcaption>
          </figure>
        )}
        <div className="flex items-center justify-between gap-3">
          <p role="status" className="flex items-center gap-2 text-sm text-muted"><Loader2 size={16} className="animate-spin text-primary" />Мессежийг хүлээж байна…</p>
          <button type="button" onClick={() => void check(true)} disabled={checking} className="btn btn-sm !rounded-full"><RefreshCw size={14} className={checking ? 'animate-spin' : ''} />Шалгах</button>
        </div>
      </>}

      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <button type="button" onClick={() => { setS(null); setError('') }} className="justify-self-start text-sm text-muted underline-offset-4 hover:underline">Өөр дугаар оруулах</button>
    </div>
  )
}
