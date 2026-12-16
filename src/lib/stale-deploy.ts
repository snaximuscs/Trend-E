'use client'
// After a deploy, a tab opened on the old release asks for server actions and chunks that no longer
// exist. Loading the page again picks up the new release; the guard stops a reload loop.
export function isStaleDeploy(e: unknown) {
  const m = String((e as Error)?.message ?? e)
  return /Server Action|ChunkLoadError|Loading chunk|dynamically imported module|Failed to fetch|NetworkError|Load failed/i.test(m) || (e as Error)?.name === 'ChunkLoadError'
}

export function reloadOnce() {
  const last = Number(sessionStorage.getItem('stale-reload') ?? 0)
  if (Date.now() - last < 15_000) return false
  sessionStorage.setItem('stale-reload', String(Date.now()))
  window.location.reload()
  return true
}
