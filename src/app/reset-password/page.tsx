import { resetAction } from '@/app/auth-actions'
import { ActionForm, Submit } from '@/components/forms'

export const metadata = { title: 'Шинэ нууц үг', robots: { index: false }, referrer: 'no-referrer' }

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <ActionForm action={resetAction.bind(null, (await searchParams).token ?? '')} className="card grid w-full max-w-sm gap-3">
        <h1>Шинэ нууц үг</h1>
        <label className="label">Нууц үг (10+ тэмдэгт)<input className="input" type="password" name="password" required minLength={10} autoComplete="new-password" /></label>
        <Submit>Хадгалах</Submit>
      </ActionForm>
    </main>
  )
}
