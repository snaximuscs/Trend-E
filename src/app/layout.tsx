import './globals.css'
import type { Metadata, Viewport } from 'next'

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
    <html lang="mn" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  )
}
