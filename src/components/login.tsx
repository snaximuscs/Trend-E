import Link from 'next/link'
import { ShoppingBag } from 'lucide-react'
import { loginAction } from '@/app/auth-actions'
import { ActionForm, Submit } from './forms'

export function LoginCard({ title, next, notice }: { title: string; next: string; notice?: string }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section aria-hidden className="grain relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex" style={{ background: 'radial-gradient(70% 60% at 80% 20%,#7651e8 0%,transparent 60%),radial-gradient(50% 40% at 10% 100%,#ff5fa2 0%,transparent 70%),#14121f' }}>
        <span className="display relative z-10 flex items-center gap-2.5 text-lg font-extrabold"><span className="grid size-10 -rotate-6 place-items-center rounded-xl bg-primary shadow-[3px_3px_0_var(--lime)]"><ShoppingBag size={19} /></span>Trend E-Shop</span>
        <p className="display relative z-10 text-5xl leading-[1.05] font-extrabold xl:text-6xl">Захиалга,<br />бараа, төлбөр —<br /><span className="text-[var(--lime)]">нэг дор.</span></p>
        <span className="relative z-10 text-sm text-white/60">trend-e.shop</span>
      </section>
      <div className="grid place-items-center p-4">
      <ActionForm action={loginAction.bind(null, next)} className="card rise grid w-full max-w-sm gap-3 !rounded-[1.5rem] !border-transparent !p-7 shadow-[0_20px_50px_-24px_rgb(20_18_31/.35)]">
        <Link href="/" className="display flex items-center gap-2 font-extrabold lg:hidden"><span className="grid size-8 place-items-center rounded-lg bg-primary text-white"><ShoppingBag size={17} /></span>Trend E-Shop</Link>
        <h1 className="display !text-2xl">{title}</h1>
        {notice && <p className="rounded-lg bg-tint p-2 text-sm">{notice}</p>}
        <label className="label">И-мэйл<input className="input" type="email" name="email" required autoComplete="username" /></label>
        <label className="label">Нууц үг<input className="input" type="password" name="password" required autoComplete="current-password" /></label>
        <label className="label">2 шатлалт код (идэвхжүүлсэн бол)<input className="input" name="code" autoComplete="one-time-code" /></label>
        <label className="check"><input type="checkbox" name="remember" value="1" />Намайг сана</label>
        <Submit>Нэвтрэх</Submit>
        <div className="flex justify-between text-sm text-primary">
          <Link href="/forgot-password">Нууц үг мартсан?</Link>
          <Link href={`/register?next=${encodeURIComponent(next)}`}>Бүртгүүлэх</Link>
        </div>
      </ActionForm>
      </div>
    </main>
  )
}
