import { resetAction } from '@/app/auth-actions'
import { ActionForm, Submit } from '@/components/forms'
import { AuthCard, AuthShell, authSubmit } from '@/components/login'
import { PasswordField } from '@/components/password-field'

export const metadata = { title: 'Шинэ нууц үг', robots: { index: false }, referrer: 'no-referrer' }

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return (
    <AuthShell headline={<>Шинэ эхлэл,<br /><span className="text-[var(--lime)]">шинэ нууц үг.</span></>}>
      <AuthCard title="Шинэ нууц үг" lead="Өмнөх бүх төхөөрөмжөөс гаргана.">
        <ActionForm action={resetAction.bind(null, (await searchParams).token ?? '')} className="grid gap-3">
          <PasswordField label="Нууц үг (10+ тэмдэгт)" autoComplete="new-password" meter />
          <Submit className={authSubmit}>Хадгалах</Submit>
        </ActionForm>
      </AuthCard>
    </AuthShell>
  )
}
