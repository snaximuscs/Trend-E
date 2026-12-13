// Target of the /store/:slug/admin rewrite: remembers the chosen store and continues to the shared admin panel.
export async function GET(_: Request, { params }: { params: Promise<{ slug: string; path?: string[] }> }) {
  const { slug, path = [] } = await params
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) return new Response(null, { status: 404 })
  // a relative Location keeps the public host, whatever sits in front of the app
  return new Response(null, {
    status: 307,
    headers: {
      location: ['/admin', ...path.map(encodeURIComponent)].join('/'),
      // only a preference: every admin page re-checks membership
      'set-cookie': `ts_admin_store=${slug}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000`,
    },
  })
}
