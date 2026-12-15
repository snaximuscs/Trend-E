/**
 * Public image address. The .webp ending lets Cloudflare cache it at the edge
 * (it caches by file extension); private files such as receipts keep the bare /media/{id}.
 */
export const mediaUrl = (id: string, thumb = false) => `/media/${id}.webp${thumb ? '?thumb=1' : ''}`
