import './globals.css'
import type { Metadata, Viewport } from 'next'
import { Manrope, Montserrat, Unbounded } from 'next/font/google'
import { ServiceWorkerRegister } from '@/components/sw-register'

// Ү/Ө (cyrillic-ext) come from Montserrat below, so Unbounded needs only latin + cyrillic
const display = Unbounded({ subsets: ['latin', 'cyrillic'], variable: '--font-display', display: 'swap', weight: ['500', '700', '800'] })
// Unbounded draws Ү/ү as a thin, narrow gamma. Montserrat's cyrillic-ext subset (U+0460-052F) sits in
// front of it in the display stack, so only those extended letters (Ү, Ө, …) come from Montserrat.
const ext = Montserrat({ subsets: ['cyrillic-ext'], variable: '--font-ext', display: 'swap', weight: ['600', '700', '800'], preload: false })
const body = Manrope({ subsets: ['latin', 'cyrillic', 'cyrillic-ext'], variable: '--font-body', display: 'swap' })

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || 'http://localhost:3000'),
  title: { default: 'Trend Shop — Цахим дэлгүүр', template: '%s — Trend Shop' },
  description: 'Trend Shop онлайн дэлгүүр: захиалга, хүргэлт, орон нутагт илгээх үйлчилгээ.',
  icons: { icon: '/favicon.svg', apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Trend Shop', statusBarStyle: 'black-translucent' },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#110e1c' }
export const dynamic = 'force-dynamic'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn" className={`${display.variable} ${ext.variable} ${body.variable}`} suppressHydrationWarning>
      <body>{children}<ServiceWorkerRegister /></body>
    </html>
  )
}
