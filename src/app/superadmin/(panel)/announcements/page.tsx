import { requireSuper } from '@/lib/web'
import { getSetting } from '@/modules/platform/service'
import { ActionForm, Submit } from '@/components/forms'
import { PageHead } from '@/components/ui'
import { platformSettings } from '../actions'

export default async function Announcements() {
  await requireSuper()
  return (
    <>
      <PageHead title="Зарлал" />
      <ActionForm action={platformSettings} className="card grid max-w-2xl gap-2">
        <input type="hidden" name="op" value="announcement" />
        <label className="label">Бүх дэлгүүрийн админд харагдах зарлал (хоосон бол нуугдана)<textarea className="input" name="announcement" rows={4} maxLength={500} defaultValue={await getSetting('announcement')} /></label>
        <div><Submit>Нийтлэх</Submit></div>
      </ActionForm>
    </>
  )
}
