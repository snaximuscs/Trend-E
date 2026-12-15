import Link from 'next/link'
import { Check } from 'lucide-react'
import { registerAction } from '@/app/auth-actions'
import { ActionForm, Submit } from '@/components/forms'
import { AuthCard, AuthShell, authSubmit, SocialSignIn } from '@/components/login'
import { PasswordField } from '@/components/password-field'

export const metadata = { title: 'Бүртгүүлэх', robots: { index: false } }

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = (await searchParams).next ?? '/account'
  return (
    <AuthShell headline={<>Тренд бараа,<br /><span className="text-lime">таатай үнэ.</span></>}>
      <AuthCard title="Бүртгүүлэх" lead="Нэг минут л болно." footer={<><span className="text-muted">Бүртгэлтэй юу?</span><Link className="font-semibold text-primary" href={`/login?next=${encodeURIComponent(next)}`}>Нэвтрэх</Link></>}>
        <ul className="grid gap-1.5 text-sm">
          {['Захиалгын түүх, явцаа нэг дороос', 'Хаягаа хадгалж дараа нь хурдан захиалах', 'Таалагдсан бараагаа хадгалах'].map((t) => (
            <li key={t} className="flex items-center gap-2"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-lime text-night"><Check size={12} strokeWidth={3} /></span>{t}</li>
          ))}
        </ul>
        <SocialSignIn next={next} />
        <ActionForm action={registerAction.bind(null, next)} className="grid gap-3">
          <label className="label">Нэр<input className="input" name="name" required minLength={2} autoComplete="name" /></label>
          <label className="label">И-мэйл<input className="input" type="email" name="email" required autoComplete="username" /></label>
          <PasswordField label="Нууц үг (10+ тэмдэгт)" autoComplete="new-password" meter />
          <Submit className={authSubmit}>Бүртгүүлэх</Submit>
        </ActionForm>
      </AuthCard>
    </AuthShell>
  )
}
