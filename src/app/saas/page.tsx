import Link from 'next/link'

const FEATURES = [
  ['Онлайн дэлгүүр', 'Бараа, ангилал, хайлт, сагс, захиалга — гар утсанд зохицсон.'],
  ['Захиалгын удирдлага', 'Вэб, Facebook, Instagram, утсаар ирсэн захиалгыг нэг дор.'],
  ['Агуулах', 'Олон агуулах, хөдөлгөөний түүх, дуусаж буй барааны сануулга.'],
  ['Төлбөр', 'Дансны шилжүүлэг, бэлэн, хэсэгчилсэн төлбөр, QPay (мерчант эрхтэй бол).'],
  ['Ажилтны эрх', 'Ажилтан бүрт өөр эрх, үйлдэл бүрийн түүх.'],
  ['Тайлан', 'Бодит захиалгын өгөгдөлд үндэслэсэн борлуулалтын тайлан.'],
]

export default function SaasHome() {
  return (
    <>
      <section className="card grid gap-4 bg-tint !py-12 text-center">
        <h1>Өөрийн онлайн дэлгүүрээ нээ</h1>
        <p className="text-muted">Бараагаа оруулаад захиалга хүлээн авч эхэл.</p>
        <div className="flex justify-center gap-2"><Link className="btn btn-primary" href="/saas/register">Эхлэх</Link><Link className="btn" href="/saas/pricing">Багц харах</Link></div>
      </section>
      <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{FEATURES.map(([t, d]) => <div key={t} className="card"><h2>{t}</h2><p className="mt-1 text-sm text-muted">{d}</p></div>)}</section>
    </>
  )
}
