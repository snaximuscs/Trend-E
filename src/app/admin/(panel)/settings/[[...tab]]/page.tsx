import Link from 'next/link'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { base, requireAdmin } from '@/lib/web'
import { paymentMethod } from '@/locales/mn'
import { qpayCreds, savedQPay } from '@/modules/payments/qpay'
import { canManageIntegrations } from '@/modules/platform/integrations'
import { HOME_SECTIONS, sectionsOf } from '@/modules/stores/sections'
import { ActionForm, Submit } from '@/components/forms'
import { IntegrationsForm, SmtpForm } from '@/components/integrations-form'
import { SecurityPanel } from '@/components/security-panel'
import { PageHead } from '@/components/ui'
import { qpaySettings } from '../../actions'
import { saveProviders, saveSettings } from '../actions'
import { mediaUrl } from '@/lib/media-url'

const TABS = { general: 'Ерөнхий', branding: 'Загвар', payment: 'Төлбөр', delivery: 'Хүргэлт', seo: 'SEO', integrations: 'Нэвтрэлт & SMS', email: 'И-мэйл (SMTP)', security: 'Аюулгүй байдал' }

export default async function Settings({ params }: { params: Promise<{ tab?: string[] }> }) {
  const tab = ((await params).tab?.[0] ?? 'general') as keyof typeof TABS
  if (!(tab in TABS)) notFound()
  // every signed-in member may manage their own password and sessions
  const ctx = await requireAdmin(tab === 'security' ? undefined : 'settings.manage')
  // platform-wide keys: a super admin or the owner of the main store
  const keysAllowed = await canManageIntegrations(ctx.user)
  if ((tab === 'integrations' || tab === 'email') && !keysAllowed) notFound()
  const s = ctx.store
  const input = (name: keyof typeof s, label: string, type = 'text') => <label key={name} className="label">{label}<input className="input" type={type} name={name} defaultValue={String(s[name] ?? '')} /></label>
  const area = (name: keyof typeof s, label: string) => <label key={name} className="label sm:col-span-2">{label}<textarea className="input" name={name} defaultValue={String(s[name] ?? '')} rows={4} /></label>
  const save = (t: 'general' | 'branding' | 'seo' | 'delivery') => saveSettings.bind(null, ctx.storeId, t)
  const providers = tab === 'payment' ? await db.paymentProvider.findMany({ where: { storeId: ctx.storeId } }) : []
  const qpayReady = tab === 'payment' && !!(await qpayCreds(ctx.storeId))
  const qpaySaved = tab === 'payment' ? await savedQPay(ctx.storeId).catch(() => null) : null
  const sections = sectionsOf(s.homeSections)

  return (
    <>
      <PageHead title="Тохиргоо"><Link className="btn" target="_blank" href={base(s.slug) || '/'}>Дэлгүүрээ харах</Link></PageHead>
      <nav className="mb-4 flex flex-wrap gap-2">{Object.entries(TABS).filter(([k]) => !['integrations', 'email'].includes(k) || keysAllowed).map(([k, l]) => <Link key={k} className={`chip ${k === tab ? 'chip-on' : ''}`} href={`/admin/settings/${k}`}>{l}</Link>)}</nav>
      <div className="max-w-4xl">
        {tab === 'general' && (
          <ActionForm action={save('general')} className="card grid gap-3 sm:grid-cols-2">
            {input('name', 'Дэлгүүрийн нэр')}{input('phone', 'Утас')}{input('email', 'И-мэйл', 'email')}{input('workingHours', 'Ажиллах цаг')}
            {area('description', 'Дэлгүүрийн тайлбар')}{area('address', 'Хаяг')}
            {input('facebookUrl', 'Facebook холбоос', 'url')}{input('instagramUrl', 'Instagram холбоос', 'url')}{input('tiktokUrl', 'TikTok холбоос', 'url')}
            {area('aboutText', 'Бидний тухай')}{area('faqText', 'Түгээмэл асуулт')}{area('returnsText', 'Буцаалтын нөхцөл')}{area('privacyText', 'Нууцлалын бодлого')}{area('termsText', 'Үйлчилгээний нөхцөл')}
            <div><Submit>Хадгалах</Submit></div>
          </ActionForm>
        )}
        {tab === 'branding' && (
          <ActionForm action={save('branding')} className="card grid gap-4 sm:grid-cols-2">
            {input('primaryColor', 'Үндсэн өнгө', 'color')}{input('secondaryColor', 'Туслах (зөөлөн) өнгө', 'color')}
            {([['logo', 'Лого', s.logoId], ['favicon', 'Favicon', s.faviconId]] as const).map(([name, label, id]) => (
              <div key={name} className="grid gap-1">
                <label className="label">{label}<input className="input" type="file" name={name} accept="image/*" /></label>
                {id && <span className="flex items-center gap-2 text-sm"><img src={mediaUrl(id, true)} alt="" className="h-10" /><label className="check"><input type="checkbox" name={`remove_${name}`} />Устгах</label></span>}
              </div>
            ))}
            <fieldset className="grid gap-2 sm:col-span-2">
              <legend className="font-semibold">Нүүр хуудасны хэсгүүд ба дараалал</legend>
              {Object.entries(HOME_SECTIONS).map(([k, l], i) => (
                <div key={k} className="flex items-center gap-3">
                  <input className="input !w-20" type="number" name={`order_${k}`} defaultValue={sections.includes(k) ? sections.indexOf(k) + 1 : i + 5} aria-label={`${l} дараалал`} />
                  <label className="check"><input type="checkbox" name={`show_${k}`} defaultChecked={sections.includes(k)} />{l}</label>
                </div>
              ))}
            </fieldset>
            <p className="text-sm text-muted sm:col-span-2">Баннерыг <Link className="text-primary" href="/admin/banners">Баннер</Link>, ангиллын дарааллыг <Link className="text-primary" href="/admin/categories">Ангилал</Link> цэснээс тохируулна.</p>
            <div><Submit>Хадгалах</Submit></div>
          </ActionForm>
        )}
        {tab === 'payment' && (
          <div className="grid gap-4">
            <ActionForm action={saveProviders.bind(null, ctx.storeId)} className="card grid gap-2">
              <h2>Төлбөрийн хэлбэрүүд</h2>
              {['BANK', 'COD', 'PICKUP', 'CASH'].map((k) => <label key={k} className="check"><input type="checkbox" name={k} defaultChecked={providers.find((p) => p.key === k)?.enabled} />{paymentMethod[k]}</label>)}
              <p className="text-sm text-muted">Бэлнээр төлөх нь зөвхөн гараар үүсгэсэн захиалгад. Дансны мэдээллийг <Link className="text-primary" href="/admin/bank-accounts">Данс</Link> цэснээс.</p>
              <div><Submit>Хадгалах</Submit></div>
            </ActionForm>
            <ActionForm key={qpaySaved?.sandbox ? "sandbox" : "production"} action={qpaySettings.bind(null, ctx.storeId)} reset className="card grid gap-3 sm:grid-cols-3">
              <h2 className="flex flex-wrap items-center gap-2 sm:col-span-3">QPay
                {qpayReady ? <span className="badge badge-ok">Идэвхтэй</span> : <span className="badge badge-warn">Идэвхгүй</span>}
                {qpaySaved?.sandbox && <span className="badge badge-warn">SANDBOX</span>}
              </h2>
              <p className="text-sm text-muted sm:col-span-3">{qpaySaved ? <>Мерчантын мэдээлэл хадгалагдсан (<b>{qpaySaved.username}</b>). Солих бол гурвууланг шинээр бөглөнө.</> : 'QPay-ээс авсан мерчантын мэдээллээ оруулна.'}</p>
              <label className="label">Мерчант нэвтрэх нэр<input className="input" name="username" autoComplete="off" /></label>
              <label className="label">Нууц үг<input className="input" type="password" name="password" autoComplete="new-password" /></label>
              <label className="label">Invoice code<input className="input" name="invoiceCode" autoComplete="off" /></label>
              <label className="label sm:col-span-3">Орчин
                <select className="input" name="mode" defaultValue={qpaySaved?.sandbox ? 'sandbox' : 'production'}>
                  <option value="production">Production: бодит төлбөр (merchant.qpay.mn)</option>
                  <option value="sandbox">Sandbox: туршилт, мөнгө шилжихгүй (merchant-sandbox.qpay.mn)</option>
                </select>
              </label>
              <label className="check sm:col-span-3"><input type="checkbox" name="enabled" defaultChecked={providers.find((p) => p.key === 'QPAY')?.enabled} />QPay идэвхжүүлэх</label>
              <p className="text-sm text-muted sm:col-span-3">Мэдээлэл шифрлэгдэж хадгалагдана, нууц үг дахин харагдахгүй. &quot;Холболт шалгах&quot; нь 10₮-ийн туршилтын нэхэмжлэх үүсгээд шууд цуцална, мөнгө шилжихгүй.</p>
              <div className="flex flex-wrap gap-2 sm:col-span-3"><Submit>Хадгалах</Submit><Submit className="btn" name="op" value="test">Холболт шалгах</Submit></div>
            </ActionForm>
          </div>
        )}
        {tab === 'delivery' && (
          <ActionForm action={save('delivery')} className="card grid gap-3">
            <label className="label max-w-xs">Үнэгүй хүргэлтийн босго ₮ (хоосон = үгүй)<input className="input" type="number" min={0} name="freeShippingFrom" defaultValue={s.freeShippingFrom ?? ''} /></label>
            <label className="check"><input type="checkbox" name="pickupTimeEnabled" defaultChecked={s.pickupTimeEnabled} />Очиж авах цаг сонгуулах</label>
            <label className="check"><input type="checkbox" name="allowNegativeStock" defaultChecked={s.allowNegativeStock} />Үлдэгдэлгүй захиалга зөвшөөрөх</label>
            <p className="text-sm text-muted"><Link className="text-primary" href="/admin/zones">Хүргэлтийн тариф</Link> · <Link className="text-primary" href="/admin/pickup">Ирж авах цэг</Link></p>
            <div><Submit>Хадгалах</Submit></div>
          </ActionForm>
        )}
        {tab === 'seo' && (
          <ActionForm action={save('seo')} className="card grid gap-3">
            {input('seoTitle', 'Хайлтын гарчиг')}{area('seoDescription', 'Хайлтын тайлбар')}
            <div><Submit>Хадгалах</Submit></div>
          </ActionForm>
        )}
        {tab === 'integrations' && <IntegrationsForm />}
        {tab === 'email' && <SmtpForm email={ctx.user.email} />}
        {tab === 'security' && <SecurityPanel user={ctx.user} />}
      </div>
    </>
  )
}
