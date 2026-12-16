import type { MetadataRoute } from 'next'

// lets shoppers add the shop to their phone's home screen and open it like an app
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Trend Shop',
    short_name: 'Trend Shop',
    description: 'Trend Shop онлайн дэлгүүр',
    lang: 'mn',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0c0a14',
    theme_color: '#110e1c',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
