'use client'
import { useEffect } from 'react'

/** Registers the service worker in production builds (dev reloads would fight its cache). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(() => { /* unsupported or blocked: the site works without it */ })
  }, [])
  return null
}
