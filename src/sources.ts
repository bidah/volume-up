// Per-platform fetchers over Monid, normalized to one Post shape.
// Free endpoints (Simple Free Tools, "sft") first; cheap paid ones where no free one exists.

import { monid, type Ledger } from './monid'

export type Platform = 'tiktok' | 'instagram' | 'x' | 'youtube'

export type Post = {
  platform: Platform
  id: string
  url: string
  author: string
  text: string
  views: number | null
  likes: number
  comments: number
  shares: number
  postedAt: string | null
  durationSeconds?: number | null
}

const num = (...vals: unknown[]): number => {
  for (const v of vals) if (typeof v === 'number' && Number.isFinite(v)) return v
  for (const v of vals) if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v))) return Number(v)
  return 0
}
const numOrNull = (...vals: unknown[]): number | null => {
  const n = num(...vals)
  return n === 0 && !vals.some((v) => v === 0) ? null : n
}
const iso = (v: unknown): string | null => {
  if (typeof v === 'number') return new Date(v < 1e12 ? v * 1000 : v).toISOString()
  if (typeof v === 'string' && v) {
    const d = new Date(v)
    return isNaN(d.getTime()) ? null : d.toISOString()
  }
  return null
}

export function detectPlatform(url: string): Platform | null {
  const u = url.toLowerCase()
  if (u.includes('tiktok.com')) return 'tiktok'
  if (u.includes('instagram.com')) return 'instagram'
  if (/(^|\/\/|\.)(x|twitter)\.com\//.test(u)) return 'x'
  if (u.includes('youtube.com') || u.includes('youtu.be')) return 'youtube'
  return null
}

export const cleanHandle = (h: string) => h.trim().replace(/^@/, '').replace(/^https?:\/\/[^/]+\//, '').split(/[/?]/)[0]!

/** Engagement score used for outlier math. Views when the platform reports them. */
export function score(p: Post, useViews = true): number {
  if (useViews && p.views && p.views > 0) return p.views
  return p.likes + 2 * p.shares + p.comments
}

/** Compare like with like: use views only when every post in the comparison reports them. */
export const allHaveViews = (posts: Post[]) => posts.length > 0 && posts.every((p) => (p.views ?? 0) > 0)

// ---------- recent posts per account ----------

export async function recentPosts(key: string, platform: Platform, handle: string, ledger: Ledger): Promise<Post[]> {
  const h = cleanHandle(handle)
  if (platform === 'tiktok') {
    const r = await monid(key, 'sft', '/free/tiktok/videos', { body: { handle: h, limit: 10 } }, { maxCost: 0, ledger })
    if (!r.ok) throw new Error(`tiktok @${h}: ${r.error}`)
    return (r.output?.videos ?? []).map((v: any) => tiktokPost(v))
  }
  if (platform === 'instagram') {
    const r = await monid(key, 'sft', '/free/instagram/posts', { body: { handle: h, limit: 12 } }, { maxCost: 0, ledger, timeoutMs: 75_000 })
    if (!r.ok) throw new Error(`instagram @${h}: ${r.error}`)
    const items = r.output?.posts ?? r.output?.items ?? []
    return items.map((p: any): Post => ({
      platform: 'instagram', id: String(p.id), url: p.url, author: p.author?.handle ?? h, text: p.text ?? '',
      views: numOrNull(p.views), likes: num(p.likes), comments: num(p.comments), shares: 0, postedAt: iso(p.postedAt),
    }))
  }
  if (platform === 'x') {
    // $0.00013/call. No free per-account X timeline on Monid.
    const r = await monid(key, 'crawl4ai', '/x/user-tweets', { body: { username: h, limit: 20, timeout: 30 } }, { maxCost: 0.001, ledger })
    if (!r.ok) throw new Error(`x @${h}: ${r.error}`)
    const rows = Array.isArray(r.output) ? r.output : (r.output?.rows ?? r.output?.tweets ?? r.output?.data ?? [])
    return rows
      .filter((t: any) => !t.is_retweet && !String(t.text ?? '').startsWith('RT @'))
      .map((t: any): Post => ({
        platform: 'x', id: String(t.id), url: t.url ?? `https://x.com/${h}/status/${t.id}`, author: h, text: t.text ?? '',
        views: numOrNull(t.views), likes: num(t.likes), comments: num(t.replies), shares: num(t.retweets) + num(t.quotes),
        postedAt: iso(t.created),
      }))
  }
  throw new Error(`recent posts not supported for ${platform}`)
}

function tiktokPost(v: any): Post {
  return {
    platform: 'tiktok', id: String(v.id), url: v.url, author: v.author?.handle ?? '', text: v.text ?? '',
    views: numOrNull(v.views), likes: num(v.likes), comments: num(v.comments), shares: num(v.shares),
    postedAt: iso(v.postedAt), durationSeconds: v.durationSeconds ?? null,
  }
}

// ---------- one post by URL ----------

export async function postByUrl(key: string, url: string, ledger: Ledger): Promise<Post> {
  const platform = detectPlatform(url)
  if (platform === 'tiktok') {
    const r = await monid(key, 'sft', '/free/tiktok/video', { body: { video: url } }, { maxCost: 0, ledger })
    if (!r.ok) throw new Error(`couldn't open that TikTok (${r.error})`)
    return tiktokPost(r.output)
  }
  if (platform === 'x') {
    const r = await monid(key, 'anyapi', '/twitter.tweet', { body: { url, max_cost_usd: 0.0005 } }, { maxCost: 0.0005, ledger })
    if (!r.ok) throw new Error(`couldn't open that X post (${r.error})`)
    const d = r.output?.data ?? r.output
    return {
      platform: 'x', id: String(d.id), url, author: d.authorHandle ?? '', text: d.text ?? '',
      views: numOrNull(d.views), likes: num(d.likes), comments: num(d.replies), shares: num(d.retweets) + num(d.quotes),
      postedAt: iso(d.createdUtc),
    }
  }
  if (platform === 'instagram') {
    const r = await monid(key, 'litescrape', '/instagram/post', { queryParams: { url, trim: true } }, { maxCost: 0.001, ledger })
    if (!r.ok) throw new Error(`couldn't open that Instagram post (${r.error})`)
    const d = r.output?.data ?? r.output
    const caption = typeof d?.caption === 'string' ? d.caption : (d?.caption?.text ?? d?.text ?? '')
    return {
      platform: 'instagram', id: String(d?.pk ?? d?.id ?? d?.code ?? ''), url, author: d?.user?.username ?? d?.owner?.username ?? '',
      text: caption, views: numOrNull(d?.play_count, d?.view_count, d?.video_view_count, d?.ig_play_count),
      likes: num(d?.like_count, d?.likes), comments: num(d?.comment_count, d?.comments), shares: 0,
      postedAt: iso(d?.taken_at ?? d?.taken_at_timestamp),
    }
  }
  if (platform === 'youtube') {
    const r = await monid(key, 'sft', '/free/youtube/video', { body: { video: url } }, { maxCost: 0, ledger })
    if (!r.ok) throw new Error(`couldn't open that YouTube video (${r.error})`)
    const d = r.output
    return {
      platform: 'youtube', id: String(d.id ?? ''), url, author: String(d.author?.handle ?? d.channel?.handle ?? d.channel?.name ?? (typeof d.channel === 'string' ? d.channel : '') ?? ''),
      text: [d.title, d.text ?? d.description].filter(Boolean).join('\n'), views: numOrNull(d.views),
      likes: num(d.likes), comments: num(d.comments), shares: 0, postedAt: iso(d.postedAt), durationSeconds: d.durationSeconds ?? null,
    }
  }
  throw new Error('I can break down TikTok, Instagram, X and YouTube links.')
}

/** Spoken words. The opening line is usually the hook. Free for TikTok and YouTube. */
export async function transcript(key: string, post: Post, ledger: Ledger): Promise<string | null> {
  const ep = post.platform === 'tiktok' ? '/free/tiktok/transcript' : post.platform === 'youtube' ? '/free/youtube/transcript' : null
  if (!ep) return null
  const r = await monid(key, 'sft', ep, { body: { video: post.url } }, { maxCost: 0, ledger })
  if (!r.ok) return null // 404 = no speech (music/text-only video)
  const text: string = r.output?.text ?? (r.output?.segments ?? []).map((s: any) => s.text).join(' ')
  return text ? text.slice(0, 1200) : null
}

export async function topComments(key: string, post: Post, ledger: Ledger, limit = 20): Promise<{ text: string; likes: number }[]> {
  const ep =
    post.platform === 'tiktok' ? '/free/tiktok/comments'
    : post.platform === 'youtube' ? '/free/youtube/comments'
    : post.platform === 'x' ? '/free/x/replies'
    : null
  if (!ep) return []
  const body = post.platform === 'x' ? { post: post.url, limit } : { video: post.url, limit }
  const r = await monid(key, 'sft', ep, { body }, { maxCost: 0, ledger })
  if (!r.ok) return []
  const items = r.output?.comments ?? r.output?.replies ?? r.output?.items ?? []
  return items
    .map((c: any) => ({ text: String(c.text ?? '').slice(0, 200), likes: num(c.likes) }))
    .filter((c: { text: string }) => c.text)
    .sort((a: any, b: any) => b.likes - a.likes)
}

// ---------- Meta Ad Library ----------

export type Ad = {
  id: string
  page: string
  body: string
  title: string | null
  link: string | null
  startDate: string | null
  daysRunning: number | null
  variants: number // ad versions in the same collation: more = they're scaling it
  active: boolean
  platforms: string[]
  media: 'video' | 'image' | 'text'
}

export async function metaAds(key: string, company: string, ledger: Ledger, country = 'US'): Promise<Ad[]> {
  // $0.00188/call (ScrapeCreators). Sorted by impressions, active only.
  const r = await monid(
    key, 'scrapecreators', '/facebook-ads/company-ads',
    { queryParams: { companyName: company, status: 'ACTIVE', country, sort_by: 'total_impressions', trim: true } },
    { maxCost: 0.005, ledger },
  )
  if (!r.ok) throw new Error(`Meta ads for ${company}: ${r.error}`)
  const now = Date.now()
  return (r.output?.results ?? []).map((a: any): Ad => {
    const s = a.snapshot ?? {}
    const start = iso(a.start_date ?? a.start_date_string)
    const cards: any[] = s.cards ?? []
    const videos = [...(s.videos ?? []), ...cards.filter((c) => c.video_hd_url || c.video_sd_url)]
    const images = [...(s.images ?? []), ...cards.filter((c) => c.original_image_url || c.resized_image_url)]
    return {
      id: String(a.ad_archive_id ?? ''),
      page: a.page_name ?? s.page_name ?? company,
      body: String(s.body?.text ?? s.body ?? s.cards?.[0]?.body ?? '').slice(0, 300),
      title: s.title ?? s.cards?.[0]?.title ?? null,
      link: s.link_url ?? s.cards?.[0]?.link_url ?? null,
      startDate: start,
      daysRunning: start ? Math.max(0, Math.round((now - Date.parse(start)) / 86_400_000)) : null,
      active: a.is_active !== false,
      variants: Number(a.collation_count ?? 1),
      platforms: a.publisher_platform ?? [],
      media: videos.length ? 'video' : images.length ? 'image' : 'text',
    }
  })
}

// ---------- account lookup (for confirming before tracking) ----------

export type Profile = {
  platform: 'tiktok' | 'x' | 'instagram'
  handle: string
  displayName: string
  followers: number
  verified: boolean
  bio: string
  url: string
}

/** Look up one public profile. Free. Returns null when the account doesn't exist or is private. */
export async function profile(key: string, platform: Profile['platform'], handle: string, ledger: Ledger): Promise<Profile | null> {
  const r = await monid(key, 'sft', `/free/${platform}/profile`, { body: { handle: cleanHandle(handle) } }, { maxCost: 0, ledger })
  if (!r.ok || !r.output || r.output.private === true) return null
  const d = r.output
  return {
    platform,
    handle: d.handle ?? cleanHandle(handle),
    displayName: d.displayName ?? '',
    followers: num(d.followers),
    verified: !!d.verified,
    bio: String(d.bio ?? '').slice(0, 100),
    url: d.url ?? '',
  }
}

// ---------- brand search (name → which company?) and official socials ----------

export type BrandMatch = { name: string; domain: string; about: string; country: string | null }

/** Free. Up to 10 brands matching a name, most popular first. */
export async function searchBrands(key: string, query: string, ledger: Ledger): Promise<BrandMatch[]> {
  const r = await monid(key, 'context.dev', '/brand/search', { queryParams: { query, typoTolerance: 1 } }, { maxCost: 0, ledger })
  if (!r.ok) return []
  return (r.output?.results ?? []).slice(0, 6).map((b: any) => ({
    name: b.name,
    domain: b.domain,
    about: String(b.description ?? '').split(/(?<=\.)\s/)[0]!.slice(0, 110),
    country: b.country ?? null,
  }))
}

const handleFromUrl = (url: string): string | null => {
  const m = url.match(/^https?:\/\/(?:www\.)?[^/]+\/@?([A-Za-z0-9_.]+)/)
  return m ? m[1]! : null
}

/** $0.02. Official social accounts listed for a domain (only the platforms we track). */
export async function brandSocials(key: string, domain: string, ledger: Ledger) {
  const r = await monid(key, 'context.dev', '/brand/retrieve', { queryParams: { domain, maxSpeed: true } }, { maxCost: 0.03, ledger })
  const out: { tiktok?: string; x?: string; instagram?: string } = {}
  if (!r.ok) return out
  for (const s of r.output?.brand?.socials ?? []) {
    const h = handleFromUrl(String(s.url ?? ''))
    if (!h) continue
    if (s.type === 'x' || s.type === 'twitter') out.x ??= h
    else if (s.type === 'tiktok') out.tiktok ??= h
    else if (s.type === 'instagram') out.instagram ??= h
  }
  return out
}
