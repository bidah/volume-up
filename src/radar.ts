// Outlier detection: a post is an outlier when its engagement is several times
// the median of that same account's recent posts on that platform.

import { allHaveViews, score, type Post } from './sources'

export type Outlier = {
  brand: string
  platform: Post['platform']
  url: string
  text: string
  multiple: number // score / account median
  views: number | null
  likes: number
  postedAt: string | null
  ageDays: number | null
}

export function median(xs: number[]): number {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

export function findOutliers(
  brand: string,
  posts: Post[],
  opts: { now?: Date; withinDays: number },
): Outlier[] {
  if (posts.length < 3) return [] // need a baseline
  const now = (opts.now ?? new Date()).getTime()
  const v = allHaveViews(posts)
  const base = median(posts.map((p) => score(p, v)))
  if (base <= 0) return []
  return posts
    .map((p) => {
      const ageDays = p.postedAt ? (now - Date.parse(p.postedAt)) / 86_400_000 : null
      return {
        brand,
        platform: p.platform,
        url: p.url,
        text: p.text.slice(0, 220),
        multiple: Math.round((score(p, v) / base) * 10) / 10,
        views: p.views,
        likes: p.likes,
        postedAt: p.postedAt,
        ageDays: ageDays === null ? null : Math.round(ageDays * 10) / 10,
      }
    })
    .filter((o) => o.ageDays === null || o.ageDays <= opts.withinDays)
}

/** How a single post compares to its author's recent baseline. */
export function multipleVsBaseline(post: Post, recent: Post[]): number | null {
  const others = recent.filter((p) => p.id !== post.id)
  if (others.length < 3) return null
  const v = allHaveViews([post, ...others])
  const base = median(others.map((p) => score(p, v)))
  return base > 0 ? Math.round((score(post, v) / base) * 10) / 10 : null
}
