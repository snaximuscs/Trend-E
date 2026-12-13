import Link from 'next/link'
import { redirect } from 'next/navigation'
import { currentUser } from '@/lib/web'
import { registerAction } from '@/app/auth-actions'
import { ActionForm, Submit } from '@/components/forms'

export default async function Register() {
  if (await currentUser()) redirect('/saas/onboarding')
  return (
    <ActionForm action={registerAction.bind(null, '/saas/onboarding')} className="card mx-auto grid max-w-sm gap-3">
      <h1>Бүртгүүлэх</h1>
      <label className="label">Нэр<input className="input" name="name" required autoComplete="name" /></label>
      <label className="label">И-мэйл<input className="input" type="email" name="email" required autoComplete="email" /></label>
      <label className="label">Нууц үг (10+ тэмдэгт)<input className="input" type="password" name="password" required minLength={10} autoComplete="new-password" /></label>
      <Submit>Үргэлжлүүлэх</Submit>
      <Link className="text-sm text-primary" href="/saas/login">Бүртгэлтэй юу? Нэвтрэх</Link>
    </ActionForm>
  )
}
