import Link from 'next/link'
import { registerAction } from '@/app/auth-actions'
import { ActionForm, Submit } from '@/components/forms'

export const metadata = { title: 'Бүртгүүлэх', robots: { index: false } }

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = (await searchParams).next ?? '/account'
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <ActionForm action={registerAction.bind(null, next)} className="card enter grid w-full max-w-sm gap-3">
        <h1>Бүртгүүлэх</h1>
        <label className="label">Нэр<input className="input" name="name" required minLength={2} autoComplete="name" /></label>
        <label className="label">И-мэйл<input className="input" type="email" name="email" required autoComplete="username" /></label>
        <label className="label">Нууц үг (10+ тэмдэгт)<input className="input" type="password" name="password" required minLength={10} autoComplete="new-password" /></label>
        <Submit>Бүртгүүлэх</Submit>
        <Link className="text-sm text-primary" href={`/login?next=${encodeURIComponent(next)}`}>Бүртгэлтэй юу? Нэвтрэх</Link>
      </ActionForm>
    </main>
  )
}
