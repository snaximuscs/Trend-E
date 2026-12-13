import './globals.css'
import type { Metadata, Viewport } from 'next'
import { Manrope, Unbounded } from 'next/font/google'

const display = Unbounded({ subsets: ['latin', 'cyrillic', 'cyrillic-ext'], variable: '--font-display', display: 'swap', weight: ['500', '700', '800'] })
const body = Manrope({ subsets: ['latin', 'cyrillic', 'cyrillic-ext'], variable: '--font-body', display: 'swap' })

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || 'http://localhost:3000'),
  title: { default: 'Trend Shop — Цахим дэлгүүр', template: '%s — Trend Shop' },
  description: 'Trend Shop онлайн дэлгүүр: захиалга, хүргэлт, орон нутагт илгээх үйлчилгээ.',
  icons: '/favicon.svg',
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1 }
export const dynamic = 'force-dynamic'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  )
}
