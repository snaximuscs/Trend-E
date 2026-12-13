import Link from 'next/link'
import { forgotAction } from '@/app/auth-actions'
import { ActionForm, Submit } from '@/components/forms'
import { AuthCard, AuthShell, authSubmit } from '@/components/login'

export const metadata = { title: 'Нууц үг сэргээх', robots: { index: false } }

export default function Page() {
  return (
    <AuthShell headline={<>Санахгүй<br />байна уу?<br /><span className="text-[var(--lime)]">Зүгээр.</span></>}>
      <AuthCard title="Нууц үг сэргээх" lead="Бүртгэлтэй и-мэйл рүү тань шинэ нууц үг тохируулах холбоос илгээнэ." footer={<Link className="font-semibold text-primary" href="/login">← Нэвтрэх</Link>}>
        <ActionForm action={forgotAction} className="grid gap-3">
          <label className="label">И-мэйл<input className="input" type="email" name="email" required autoComplete="username" /></label>
          <Submit className={authSubmit}>Холбоос илгээх</Submit>
        </ActionForm>
      </AuthCard>
    </AuthShell>
  )
}
