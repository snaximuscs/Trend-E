import Link from 'next/link'
import { ShoppingBag } from 'lucide-react'
import { loginAction } from '@/app/auth-actions'
import { ActionForm, Submit } from './forms'

export function LoginCard({ title, next, notice }: { title: string; next: string; notice?: string }) {
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <ActionForm action={loginAction.bind(null, next)} className="card enter grid w-full max-w-sm gap-3">
        <Link href="/" className="flex items-center gap-2 font-extrabold"><span className="grid size-8 place-items-center rounded-lg bg-primary text-white"><ShoppingBag size={17} /></span>Trend E-Shop</Link>
        <h1>{title}</h1>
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
    </main>
  )
}
