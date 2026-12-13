import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowUpRight, Clock, FileText, HelpCircle, Info as InfoIcon, Mail, MapPin, Phone, RotateCcw, ShieldCheck, Undo2 } from 'lucide-react'
import { base, getStore } from '@/lib/web'

const PAGES = {
  about: ['Бидний тухай', 'aboutText', InfoIcon], faq: ['Түгээмэл асуулт', 'faqText', HelpCircle], returns: ['Буцаалтын нөхцөл', 'returnsText', Undo2],
  privacy: ['Нууцлалын бодлого', 'privacyText', ShieldCheck], terms: ['Үйлчилгээний нөхцөл', 'termsText', FileText], contact: ['Холбоо барих', null, Phone],
} as const

type P = { params: Promise<{ store: string; info: string }> }

export async function generateMetadata({ params }: P) {
  return { title: PAGES[(await params).info as keyof typeof PAGES]?.[0] }
}

export default async function Info({ params }: P) {
  const { store: slug, info } = await params
  const page = PAGES[info as keyof typeof PAGES]
  if (!page) notFound()
  const store = await getStore(slug)
  const b = base(slug)
  const [title, field] = page
  const text = field ? store[field]?.trim() : null
  const contacts = ([
    [Phone, 'Утас', store.phone, store.phone && `tel:${store.phone}`],
    [Mail, 'И-мэйл', store.email, store.email && `mailto:${store.email}`],
    [MapPin, 'Хаяг', store.address, null],
    [Clock, 'Ажиллах цаг', store.workingHours, null],
    [ArrowUpRight, 'Facebook', store.facebookUrl && 'Facebook хуудас', store.facebookUrl?.startsWith('https://') ? store.facebookUrl : null],
  ] as const).filter(([, , v]) => v)

  return (
    <div className="wrap grid gap-6 py-8 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-8">
      <nav aria-label="Мэдээлэл" className="panel h-fit overflow-hidden pb-2 lg:sticky lg:top-20">
        <p className="border-b border-line px-4 py-3 text-[11px] font-bold tracking-[0.16em] text-muted uppercase">Мэдээлэл</p>
        {Object.entries(PAGES).map(([k, [l, , Icon]]) => (
          <Link key={k} href={`${b}/${k}`} aria-current={k === info ? 'page' : undefined} className="side-link"><Icon size={18} strokeWidth={1.7} className="shrink-0" /><span className="flex-1">{l}</span></Link>
        ))}
        <Link href={`${b}/track`} className="side-link mt-1 border-t border-line !font-bold text-primary"><RotateCcw size={18} strokeWidth={1.7} className="shrink-0" /><span className="flex-1">Захиалга шалгах</span></Link>
      </nav>

      <article className="min-w-0">
        <header className="grain relative overflow-hidden rounded-[1.6rem] px-6 py-10 text-white md:px-10 md:py-14" style={{ background: 'radial-gradient(70% 120% at 100% 0%,#7651e8 0%,transparent 60%),radial-gradient(40% 60% at 0% 100%,#ff5fa2 0%,transparent 70%),#14121f' }}>
          <p className="relative z-10 text-[11px] font-bold tracking-[0.25em] text-[var(--lime)] uppercase">{store.name}</p>
          <h1 className="rise relative z-10 mt-2 !text-3xl leading-tight font-extrabold md:!text-5xl">{title}</h1>
        </header>

        {field ? (
          text
            ? <div className="panel mt-5 p-6 leading-relaxed md:p-10"><p className="max-w-[68ch] whitespace-pre-line">{text}</p></div>
            : (
              <div className="panel mt-5 grid place-items-center gap-3 px-6 py-14 text-center">
                <span className="grid size-12 place-items-center rounded-2xl bg-tint text-primary"><FileText size={22} /></span>
                <p className="font-semibold">Энэ хэсгийн мэдээллийг удахгүй нэмнэ.</p>
                <p className="max-w-md text-sm text-muted">Яаралтай асуулт байвал бидэнтэй шууд холбогдоорой.</p>
                <Link href={`${b}/contact`} className="pill mt-2">Холбоо барих</Link>
              </div>
            )
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {contacts.map(([Icon, label, value, href]) => {
              const body = <>
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-tint text-primary transition-colors group-hover:bg-primary group-hover:text-white"><Icon size={20} /></span>
                <span className="min-w-0"><span className="block text-xs font-bold tracking-wider text-muted uppercase">{label}</span><span className="block font-semibold break-words">{value}</span></span>
              </>
              return href
                ? <a key={label} href={href} {...(href.startsWith('https://') ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="panel lift group flex items-center gap-4 p-5">{body}</a>
                : <div key={label} className="panel flex items-center gap-4 p-5">{body}</div>
            })}
            {!contacts.length && <p className="panel p-6 text-muted sm:col-span-2">Холбоо барих мэдээлэл удахгүй нэмэгдэнэ.</p>}
          </div>
        )}
      </article>
    </div>
  )
}
