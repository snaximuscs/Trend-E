'use client'
import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

const LEVELS = [['Сул', 'bg-bad'], ['Дунд', 'bg-warn'], ['Сайн', 'bg-primary'], ['Хүчтэй', 'bg-ok']] as const

/** Password input with show/hide and, for new passwords, a length/variety meter. */
export function PasswordField({ label, name = 'password', autoComplete = 'current-password', meter = false }: {
  label: string; name?: string; autoComplete?: string; meter?: boolean
}) {
  const [show, setShow] = useState(false)
  const [value, setValue] = useState('')
  const [caps, setCaps] = useState(false)
  const variety = [/[a-zа-яөү]/, /[A-ZА-ЯӨҮ]/, /\d/, /[^\w\s]/].filter((re) => re.test(value)).length
  const score = value.length < 10 ? 0 : Math.min(3, Math.floor(value.length / 14) + variety - 1)
  return (
    <div className="grid gap-1.5">
      <label className="label">{label}
        <span className="relative">
          <input className="input !pr-11" type={show ? 'text' : 'password'} name={name} required minLength={meter ? 10 : undefined}
            autoComplete={autoComplete} value={value} onChange={(e) => setValue(e.target.value)}
            onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))} onBlur={() => setCaps(false)} />
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Нууц үг нуух' : 'Нууц үг харах'} aria-pressed={show}
            className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center text-muted transition-colors hover:text-primary">
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </span>
      </label>
      {caps && <p className="text-xs font-semibold text-warn">Caps Lock асаалттай байна</p>}
      {meter && value && (
        <div aria-live="polite" className="flex items-center gap-2 text-xs text-muted">
          <span className="flex flex-1 gap-1">{LEVELS.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= score && value.length >= 10 ? LEVELS[score][1] : 'bg-line'}`} />)}</span>
          {value.length < 10 ? `${10 - value.length} тэмдэгт дутуу` : LEVELS[score][0]}
        </div>
      )}
    </div>
  )
}
