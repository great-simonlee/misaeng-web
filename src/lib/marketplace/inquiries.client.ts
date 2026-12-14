/**
 * 중고거래 문의 on the web (same API and threads as the app: src/app/api/marketplace/inquiries).
 * Read only since owner 12-14 (chat is app only): the inbox list and the unread count. Sending lives in the app.
 */

export type MarketThread = {
  id: string
  postId: string
  role: 'seller' | 'buyer'
  status: 'open' | 'closed'
  otherNickname: string
  otherPhoto: string | null
  listing: { title: string; price: number | null; photo: string | null; marketStatus: 'selling' | 'reserved' | 'sold' } | null
  lastMessage: string | null
  lastMessageAt: number
  lastFromMe: boolean
  unread: number
}

/** Server error codes (InquiryError) → community.market.errors.* keys the app uses */
export class MarketInquiryError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code)
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  const data = (await res.json().catch(() => null)) as (T & { code?: string; error?: string }) | null
  if (!res.ok) throw new MarketInquiryError(data?.code || data?.error || 'generic', res.status)
  return data as T
}

export const listMarketThreads = (box: 'all' | 'buying' | 'selling', postId?: string) =>
  call<{ threads: MarketThread[] }>(`/api/marketplace/inquiries?box=${box}${postId ? `&postId=${encodeURIComponent(postId)}` : ''}`).then((d) => d.threads)

export const marketUnreadCount = () => call<{ unread: number }>('/api/marketplace/inquiries?unread=1').then((d) => d.unread)
