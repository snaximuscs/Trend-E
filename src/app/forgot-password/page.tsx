import Link from 'next/link'
import { forgotAction } from '@/app/auth-actions'
import { ActionForm, Submit } from '@/components/forms'

export const metadata = { title: 'Нууц үг сэргээх', robots: { index: false } }

export default function Page() {
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <ActionForm action={forgotAction} className="card grid w-full max-w-sm gap-3">
        <h1>Нууц үг сэргээх</h1>
        <label className="label">И-мэйл<input className="input" type="email" name="email" required /></label>
        <Submit>Холбоос илгээх</Submit>
        <Link className="text-sm text-primary" href="/login">Нэвтрэх</Link>
      </ActionForm>
    </main>
  )
}
