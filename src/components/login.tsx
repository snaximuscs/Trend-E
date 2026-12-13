import Link from 'next/link'
import type { ReactNode } from 'react'
import { ShoppingBag } from 'lucide-react'
import { loginAction } from '@/app/auth-actions'
import { ActionForm, Submit } from './forms'
import { PasswordField } from './password-field'
import { ThemeToggle } from './shop-client'
import { shopDark } from '@/lib/web'

/** Split screen used by every sign-in style page: brand panel left, form right. */
export async function AuthShell({ headline, children }: { headline: ReactNode; children: ReactNode }) {
  const dark = await shopDark()
  return (
    <main data-theme-root className={`shop grid min-h-dvh lg:grid-cols-[1.1fr_1fr] ${dark ? 'dark' : ''}`}>
      <section aria-hidden className="grain relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex" style={{ background: 'radial-gradient(70% 60% at 80% 20%,#7651e8 0%,transparent 60%),radial-gradient(50% 40% at 10% 100%,#ff5fa2 0%,transparent 70%),#14121f' }}>
        <span className="display relative z-10 flex items-center gap-2.5 text-lg font-extrabold"><span className="grid size-10 -rotate-6 place-items-center rounded-xl bg-primary shadow-[3px_3px_0_var(--lime)]"><ShoppingBag size={19} /></span>Trend E-Shop</span>
        <p className="display rise relative z-10 text-5xl leading-[1.05] font-extrabold xl:text-6xl">{headline}</p>
        <span className="relative z-10 text-sm text-white/60">trend-e.shop</span>
      </section>
      <div className="relative grid place-items-center p-4 py-10">
        <ThemeToggle dark={dark} className="absolute top-4 right-4" />
        <div className="rise grid w-full max-w-sm gap-4">
          <Link href="/" className="display flex items-center gap-2 font-extrabold lg:hidden"><span className="grid size-9 -rotate-6 place-items-center rounded-xl bg-primary text-white shadow-[3px_3px_0_var(--ink)]"><ShoppingBag size={17} /></span>Trend E-Shop</Link>
          {children}
        </div>
      </div>
    </main>
  )
}

/** White card with a title; put the form inside. */
export function AuthCard({ title, lead, children, footer }: { title: string; lead?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid gap-4 rounded-[1.5rem] bg-surface p-7 shadow-[0_20px_50px_-24px_rgb(20_18_31/.35)]">
      <div>
        <h1 className="display !text-2xl">{title}</h1>
        {lead && <p className="mt-1 text-sm text-muted">{lead}</p>}
      </div>
      {children}
      {footer && <div className="flex justify-between gap-3 border-t border-line pt-4 text-sm">{footer}</div>}
    </div>
  )
}

export const authSubmit = 'btn btn-primary !min-h-11 !rounded-full'

export function LoginCard({ title, next, notice, admin = false }: { title: string; next: string; notice?: string; admin?: boolean }) {
  return (
    <AuthShell headline={admin ? <>Захиалга,<br />бараа, төлбөр —<br /><span className="text-[var(--lime)]">нэг дор.</span></> : <>Тавтай<br />морил,<br /><span className="text-[var(--lime)]">дахин.</span></>}>
      <AuthCard
        title={title}
        lead={admin ? 'Ажилтны бүртгэлээр нэвтэрнэ.' : 'Захиалгын түүх, хадгалсан бараагаа харна.'}
        footer={<>
          <Link className="text-muted hover:text-primary" href="/forgot-password">Нууц үг мартсан?</Link>
          <Link className="font-semibold text-primary" href={`/register?next=${encodeURIComponent(next)}`}>Бүртгүүлэх</Link>
        </>}
      >
        <ActionForm action={loginAction.bind(null, next)} className="grid gap-3">
          {notice && <p className="rounded-xl bg-tint p-3 text-sm">{notice}</p>}
          <label className="label">И-мэйл<input className="input" type="email" name="email" required autoComplete="username" /></label>
          <PasswordField label="Нууц үг" />
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">Хоёр шатлалт баталгаажуулалттай юу?</summary>
            <label className="label mt-2">Баталгаажуулах код<input className="input" name="code" inputMode="numeric" autoComplete="one-time-code" /></label>
          </details>
          <label className="check"><input type="checkbox" name="remember" value="1" />Намайг сана</label>
          <Submit className={authSubmit}>Нэвтрэх</Submit>
        </ActionForm>
      </AuthCard>
    </AuthShell>
  )
}
