import { requireSuper } from '@/lib/web'
import { getSetting } from '@/modules/platform/service'
import { ActionForm, Submit } from '@/components/forms'
import { IntegrationsForm } from '@/components/integrations-form'
import { PageHead } from '@/components/ui'
import { platformSettings } from '../actions'

export default async function Settings() {
  await requireSuper()
  const [signup, support] = await Promise.all([getSetting('signup.enabled'), getSetting('support.contact')])

  return (
    <>
      <PageHead title="Платформын тохиргоо" />
      <div className="grid max-w-3xl gap-5">
        <ActionForm action={platformSettings} className="card grid gap-3">
          <h2>Ерөнхий</h2>
          <label className="check"><input type="checkbox" name="signup" defaultChecked={signup === 'true'} />Шинэ дэлгүүр өөрөө бүртгүүлэхийг зөвшөөрөх</label>
          <label className="label">Дэмжлэгийн холбоо барих<input className="input" name="support" defaultValue={support} /></label>
          <div><Submit>Хадгалах</Submit></div>
        </ActionForm>
        <IntegrationsForm />
      </div>
    </>
  )
}
