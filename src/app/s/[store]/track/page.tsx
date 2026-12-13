import { ActionForm, Submit } from '@/components/forms'
import { findOrder } from '../actions'

export const metadata = { title: 'Захиалга шалгах', robots: { index: false } }

export default async function Track({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params
  return (
    <div className="wrap max-w-md py-10">
      <ActionForm action={findOrder.bind(null, store)} className="card grid gap-3">
        <h1>Захиалга шалгах</h1>
        <label className="label">Захиалгын дугаар<input className="input" name="number" required placeholder="TRD-2026-000001" /></label>
        <label className="label">Захиалгад өгсөн утас<input className="input" name="phone" required inputMode="tel" /></label>
        <Submit>Шалгах</Submit>
      </ActionForm>
    </div>
  )
}
