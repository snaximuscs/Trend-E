import { notFound } from 'next/navigation'
import { getStore } from '@/lib/web'

const PAGES = {
  about: ['Бидний тухай', 'aboutText'], faq: ['Түгээмэл асуулт', 'faqText'], terms: ['Үйлчилгээний нөхцөл', 'termsText'],
  privacy: ['Нууцлалын бодлого', 'privacyText'], returns: ['Буцаалтын нөхцөл', 'returnsText'], contact: ['Холбоо барих', null],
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
  const [title, field] = page
  return (
    <div className="wrap max-w-3xl py-8">
      <div className="card">
        <h1 className="mb-3">{title}</h1>
        {field ? <p className="whitespace-pre-line">{store[field] || 'Мэдээлэл удахгүй нэмэгдэнэ.'}</p> : (
          <div className="grid gap-2">
            {store.phone && <p>Утас: <a className="text-primary" href={`tel:${store.phone}`}>{store.phone}</a></p>}
            {store.email && <p>И-мэйл: <a className="text-primary" href={`mailto:${store.email}`}>{store.email}</a></p>}
            {store.address && <p>Хаяг: {store.address}</p>}
            {store.workingHours && <p>Ажиллах цаг: {store.workingHours}</p>}
            {store.facebookUrl && <p><a className="text-primary" href={store.facebookUrl} rel="noopener noreferrer" target="_blank">Facebook хуудас</a></p>}
          </div>
        )}
      </div>
    </div>
  )
}
