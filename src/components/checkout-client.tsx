'use client'
import { useState } from 'react'
import { ActionForm, Submit } from './forms'
import { money } from '@/lib/format'
import { fulfillmentMethod, paymentMethod } from '@/locales/mn'
import type { ActionState } from '@/lib/web'

type Props = {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>
  subtotal: number; freeFrom: number | null; pickupTime: boolean
  methods: string[]
  zones: { method: string; city: string; district: string; fee: number; eta: string | null }[]
  pickups: { id: string; name: string; address: string; hours: string | null; instructions: string | null }[]
  defaults: Record<string, string>
  phone: string; changePhone: string
}

export function CheckoutForm({ action, subtotal, freeFrom, pickupTime, methods, zones, pickups, defaults, phone, changePhone }: Props) {
  // a saved address means the customer had it delivered last time: start there with it filled in
  const [method, setMethod] = useState(defaults.city && zones.some((z) => z.method === 'DELIVERY' && z.city === defaults.city) ? 'DELIVERY' : 'PICKUP')
  const [city, setCity] = useState(defaults.city ?? '')
  const [district, setDistrict] = useState(defaults.district ?? '')
  const [pay, setPay] = useState(methods[0] ?? '')
  const [pickup, setPickup] = useState(pickups[0]?.id ?? '')

  const mine = zones.filter((z) => z.method === method)
  const cities = [...new Set(mine.map((z) => z.city))]
  const districts = [...new Set(mine.filter((z) => z.city === city && z.district).map((z) => z.district))]
  const zone = mine.find((z) => z.city === city && z.district === district) ?? mine.find((z) => z.city === city && !z.district)
  const fee = method === 'PICKUP' ? 0 : !zone ? null : method === 'DELIVERY' && freeFrom !== null && subtotal >= freeFrom ? 0 : zone.fee
  const allowed = methods.filter((m) => !(m === 'COD' && method === 'PICKUP') && !(m === 'PICKUP' && method !== 'PICKUP'))
  const chosenPay = allowed.includes(pay) ? pay : allowed[0]
  const spot = pickups.find((p) => p.id === pickup)

  // A plain function, not a component: fields must keep their typed value when the form re-renders.
  const text = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label key={name} className="label">{label}<input className="input" name={name} defaultValue={defaults[name]} maxLength={200} {...props} /></label>
  )

  return (
    <ActionForm action={action} className="grid gap-5">
      <fieldset className="card grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Холбоо барих мэдээлэл</legend>
        <h2 className="sm:col-span-2">Таны мэдээлэл</h2>
        {text('lastName', 'Овог', { autoComplete: 'family-name' })}
        {text('firstName', 'Нэр', { required: true, autoComplete: 'given-name' })}
        <div className="label">Утасны дугаар
          <p className="flex min-h-10 items-center gap-2 rounded-[.7rem] bg-bg px-3 text-sm font-normal text-ink">
            <b className="tracking-wider">{phone}</b><span className="text-xs font-semibold text-ok">✓ Баталгаажсан</span>
            <a href={changePhone} className="ml-auto text-xs text-primary hover:underline">Солих</a>
          </p>
        </div>
        {text('phone2', 'Нэмэлт утасны дугаар', { inputMode: 'tel' })}
        {text('email', 'И-мэйл хаяг', { type: 'email', autoComplete: 'email' })}
      </fieldset>

      <div className="card grid gap-3 sm:grid-cols-2">
        <h2 className="sm:col-span-2">Бараа хүлээн авах хэлбэр</h2>
        <div className="flex flex-wrap gap-2 sm:col-span-2" role="radiogroup">
          {Object.entries(fulfillmentMethod).map(([k, label]) => (
            <label key={k} className={`chip cursor-pointer ${method === k ? 'chip-on' : ''}`}>
              <input type="radio" name="fulfillmentMethod" value={k} checked={method === k} onChange={() => {
                setMethod(k)
                // keep the saved city/district when the new method delivers there
                const keep = zones.some((z) => z.method === k && z.city === defaults.city)
                setCity(keep ? defaults.city : ''); setDistrict(keep ? defaults.district ?? '' : '')
              }} className="sr-only" />{label}
            </label>
          ))}
        </div>

        {method === 'PICKUP' ? <>
          {pickups.length > 0 && (
            <label className="label sm:col-span-2">Ирж авах цэг
              <select className="input" name="pickupLocationId" value={pickup} onChange={(e) => setPickup(e.target.value)}>{pickups.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </label>
          )}
          {spot && <div className="rounded-xl bg-tint p-3 text-sm sm:col-span-2"><b>{spot.address}</b>{spot.hours && <p>Ажиллах цаг: {spot.hours}</p>}{spot.instructions && <p>{spot.instructions}</p>}</div>}
          {pickupTime && <label className="label">Очиж авах өдөр, цаг (сонголтоор)<input className="input" type="datetime-local" name="scheduledFor" /></label>}
        </> : <>
          <label className="label">{method === 'DELIVERY' ? 'Хот / Аймаг' : 'Аймаг'}
            {cities.length
              ? <select className="input" name="city" required value={city} onChange={(e) => { setCity(e.target.value); setDistrict('') }}><option value="">Сонгоно уу</option>{cities.map((c) => <option key={c}>{c}</option>)}</select>
              : <input className="input" name="city" required placeholder="Тариф тохируулаагүй" disabled />}
          </label>
          <label className="label">{method === 'DELIVERY' ? 'Дүүрэг / Сум' : 'Сум'}
            {districts.length
              ? <select className="input" name="district" required value={district} onChange={(e) => setDistrict(e.target.value)}><option value="">Сонгоно уу</option>{districts.map((c) => <option key={c}>{c}</option>)}{mine.some((z) => z.city === city && !z.district) && <option>Бусад</option>}</select>
              : <input className="input" name="district" required maxLength={60} value={district} onChange={(e) => setDistrict(e.target.value)} />}
          </label>
          {method === 'DELIVERY' && <>
            {text('khoroo', 'Хороо / Баг', { required: true })}
            {text('street', 'Байр / Гудамж', { required: true })}
            {text('door', 'Тоот')}
            <label className="label">Хүргүүлэх өдөр (сонголтоор)<input className="input" type="date" name="scheduledFor" /></label>
          </>}
          {method === 'INTERCITY' && text('transportInfo', 'Унаа / илгээх мэдээлэл')}
          <label className="label sm:col-span-2">Дэлгэрэнгүй хаяг<textarea className="input" name="address" maxLength={500} defaultValue={defaults.address} /></label>
          {zone?.eta && <p className="text-sm text-muted sm:col-span-2">Хүргэх хугацаа: {zone.eta}</p>}
          <label className="check sm:col-span-2"><input type="checkbox" name="saveAddress" value="1" defaultChecked />Энэ хаягийг дараагийн захиалгад хадгалах</label>
        </>}
        <label className="label sm:col-span-2">Нэмэлт тайлбар<textarea className="input" name="customerNote" maxLength={500} /></label>
      </div>

      <div className="card grid gap-3">
        <h2>Төлбөрийн хэлбэр</h2>
        {allowed.map((m) => <label key={m} className="check"><input type="radio" name="paymentMethod" value={m} checked={chosenPay === m} onChange={() => setPay(m)} />{paymentMethod[m]}</label>)}
        {!allowed.length && <p className="text-bad">Төлбөрийн идэвхтэй хэлбэр алга.</p>}
      </div>

      <div className="card grid gap-2">
        <div className="flex justify-between"><span>Барааны дүн</span><b>{money(subtotal)}</b></div>
        <div className="flex justify-between"><span>Хүргэлт</span><b>{fee === null ? 'Чиглэлээ сонгоно уу' : money(fee)}</b></div>
        <div className="flex justify-between text-lg"><b>Нийт</b><b>{money(subtotal + (fee ?? 0))}</b></div>
        <p className="text-sm text-muted">Купоны хөнгөлөлт болон эцсийн дүнг захиалга үүсэх үед сервер тооцно.</p>
        <Submit>Захиалга баталгаажуулах</Submit>
      </div>
    </ActionForm>
  )
}
