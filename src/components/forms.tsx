'use client'
import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { CheckCircle2, CircleAlert, Loader2 } from 'lucide-react'
import type { ActionState } from '@/lib/web'

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>

/** Every mutating form: pending state, error message and success toast. */
export function ActionForm({ action, children, className, reset, confirm, event, quiet }: {
  action: Action; children: ReactNode; className?: string; reset?: boolean; confirm?: string; event?: string; quiet?: boolean
}) {
  const [state, run] = useActionState(action, {})
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (!state.ok) return
    if (reset) ref.current?.reset()
    if (event) window.dispatchEvent(new Event(event))
  }, [state, reset, event])
  return (
    <form
      ref={ref}
      action={run}
      className={className}
      onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault() }}
    >
      {children}
      {state.error && (
        <p role="alert" className="col-span-full flex items-start gap-2 text-sm text-bad"><CircleAlert size={16} className="mt-0.5 shrink-0" />{state.error}</p>
      )}
      {state.ok && !quiet && <Toast at={state} text={state.ok} />}
    </form>
  )
}

// `at` is the action result object: a new result shows the toast again, the timer hides it.
function Toast({ text, at }: { text: string; at: object }) {
  const [dismissed, setDismissed] = useState<object | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setDismissed(at), 3500)
    return () => clearTimeout(t)
  }, [at])
  if (dismissed === at) return null
  return (
    <div role="status" className="enter fixed right-4 bottom-20 z-50 flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm font-medium shadow-lg md:bottom-4">
      <CheckCircle2 size={18} className="text-ok" />{text}
    </div>
  )
}

export function Submit({ children, className = 'btn btn-primary', name, value, label }: {
  children: ReactNode; className?: string; name?: string; value?: string; label?: string
}) {
  const { pending } = useFormStatus()
  return (
    <button className={className} disabled={pending} name={name} value={value} aria-label={label} title={label}>
      {pending && <Loader2 size={15} className="animate-spin" />}{children}
    </button>
  )
}
