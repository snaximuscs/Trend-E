import Link from 'next/link'
import type { ReactNode } from 'react'
import { ShoppingBag } from 'lucide-react'
import { loginAction } from '@/app/auth-actions'
import { ActionForm, Submit } from './forms'
import { PasswordField } from './password-field'
import { Flash, ThemeToggle } from './shop-client'
import { FLASH_COOKIE, getCookie, shopDark } from '@/lib/web'
import { oauthEnabled } from '@/modules/auth/oauth'

/** Split screen used by every sign-in style page: brand panel left, form right. */
export async function AuthShell({ headline, children }: { headline: ReactNode; children: ReactNode }) {
  const dark = await shopDark()
  return (
    <main data-theme-root className={`shop grid min-h-dvh lg:grid-cols-[1.1fr_1fr] ${dark ? 'dark' : ''}`}>
      <section aria-hidden className="glow grain relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex">
        <span className="display relative z-10 flex items-center gap-2.5 text-lg font-extrabold"><span className="grid size-10 -rotate-6 place-items-center rounded-xl bg-primary shadow-[3px_3px_0_var(--color-lime)]"><ShoppingBag size={19} /></span>Trend E-Shop</span>
        <p className="display rise relative z-10 text-5xl leading-[1.05] font-extrabold xl:text-6xl">{headline}</p>
        <span className="relative z-10 text-sm text-white/60">trend-e.shop</span>
      </section>
      <div className="relative grid place-items-center p-4 py-10">
        <ThemeToggle dark={dark} className="absolute top-4 right-4" />
        <Flash text={await getCookie(FLASH_COOKIE)} />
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

const GoogleMark = () => (
  <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
)
const FacebookMark = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path fill="#1877F2" d="M24 12a12 12 0 1 0-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3 1.8-4.67 4.54-4.67 1.31 0 2.68.24 2.68.24v2.95h-1.5c-1.5 0-1.96.93-1.96 1.88V12h3.33l-.53 3.47h-2.8v8.38A12 12 0 0 0 24 12z"/></svg>
)

/** Google / Facebook buttons; each shows only when its keys are configured. Plain links: a form would be stopped by form-action CSP. */
export async function SocialSignIn({ next }: { next: string }) {
  const all = [['google', 'Google', GoogleMark], ['facebook', 'Facebook', FacebookMark]] as const
  const on = await Promise.all(all.map(([p]) => oauthEnabled(p)))
  const list = all.filter((_, i) => on[i])
  if (!list.length) return null
  return (
    <div className="grid gap-2">
      {list.map(([p, label, Mark]) => (
        <a key={p} href={`/api/auth/${p}?next=${encodeURIComponent(next)}`} className="btn !min-h-11 !justify-center !rounded-full border border-line bg-surface font-semibold">
          <Mark />{label}-ээр үргэлжлүүлэх
        </a>
      ))}
      <p className="my-1 flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">эсвэл и-мэйлээр</p>
    </div>
  )
}

export function LoginCard({ title, next, notice, admin = false }: { title: string; next: string; notice?: string; admin?: boolean }) {
  return (
    <AuthShell headline={admin ? <>Захиалга,<br />бараа, төлбөр —<br /><span className="text-lime">нэг дор.</span></> : <>Тавтай<br />морил,<br /><span className="text-lime">дахин.</span></>}>
      <AuthCard
        title={title}
        lead={admin ? 'Ажилтны бүртгэлээр нэвтэрнэ.' : 'Захиалгын түүх, хадгалсан бараагаа харна.'}
        footer={<>
          <Link className="text-muted hover:text-primary" href="/forgot-password">Нууц үг мартсан?</Link>
          <Link className="font-semibold text-primary" href={`/register?next=${encodeURIComponent(next)}`}>Бүртгүүлэх</Link>
        </>}
      >
        {!admin && <SocialSignIn next={next} />}
        <ActionForm action={loginAction.bind(null, next)} className="grid gap-3">
          {notice && <p className="rounded-xl bg-tint p-3 text-sm">{notice}</p>}
          <label className="label">И-мэйл<input className="input" type="email" name="email" required autoComplete="username" autoFocus /></label>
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
