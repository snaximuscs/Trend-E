'use client'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

type Row = { name: string; value: number }
const fmt = (v: unknown) => new Intl.NumberFormat('en-US').format(Number(v))
const axis = { fontSize: 11, fill: 'var(--muted)' }
const tip = { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 10, fontSize: 12 }

export function ChartCard({ title, data, type = 'bar' }: { title: string; data: Row[]; type?: 'bar' | 'area' | 'rows' }) {
  return (
    <section className="card min-w-0">
      <h3 className="mb-3">{title}</h3>
      {!data.length ? <p className="py-10 text-center text-sm text-muted">Энэ хугацаанд мэдээлэл алга.</p>
        : type === 'rows' ? (
          <ResponsiveContainer width="100%" height={Math.max(140, data.length * 34)}>
            <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
              <XAxis type="number" hide /><YAxis type="category" dataKey="name" width={130} tick={axis} />
              <Tooltip formatter={fmt} contentStyle={tip} cursor={{ fill: 'var(--tint)' }} />
              <Bar dataKey="value" name="Дүн" fill="var(--primary)" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            {type === 'area' ? (
              <AreaChart data={data}>
                <CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" tick={axis} /><YAxis tick={axis} width={70} tickFormatter={fmt} />
                <Tooltip formatter={fmt} contentStyle={tip} />
                <Area dataKey="value" name="Дүн" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.15} strokeWidth={2} />
              </AreaChart>
            ) : (
              <BarChart data={data}>
                <CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" tick={axis} /><YAxis tick={axis} width={50} tickFormatter={fmt} allowDecimals={false} />
                <Tooltip formatter={fmt} contentStyle={tip} cursor={{ fill: 'var(--tint)' }} />
                <Bar dataKey="value" name="Тоо" fill="var(--primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            )}
          </ResponsiveContainer>
        )}
    </section>
  )
}
