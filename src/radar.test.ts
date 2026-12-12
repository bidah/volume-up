import { test, expect } from 'bun:test'
import { findOutliers, median, multipleVsBaseline } from './radar'
import type { Post } from './sources'

const now = new Date('2026-12-12T12:00:00Z')
const p = (id: string, views: number, daysAgo: number): Post => ({
  platform: 'tiktok', id, url: `https://tiktok.com/@a/video/${id}`, author: 'a', text: `post ${id}`,
  views, likes: 0, comments: 0, shares: 0, postedAt: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(),
})

test('median', () => {
  expect(median([3, 1, 2])).toBe(2)
  expect(median([4, 1, 2, 3])).toBe(2.5)
  expect(median([])).toBe(0)
})

test('flags a recent post far above the account median', () => {
  const posts = [p('1', 1000, 1), p('2', 1200, 3), p('3', 900, 5), p('4', 10_000, 1), p('5', 1100, 20)]
  const out = findOutliers('acme', posts, { now, withinDays: 7 }).sort((a, b) => b.multiple - a.multiple)
  expect(out[0]!.url).toContain('/4')
  expect(out[0]!.multiple).toBeCloseTo(9.1, 1)
  expect(out.find((o) => o.url.endsWith('/5'))).toBeUndefined() // older than window
})

test('needs at least 3 posts for a baseline', () => {
  expect(findOutliers('acme', [p('1', 10, 0), p('2', 1000, 0)], { now, withinDays: 7 })).toEqual([])
})

test('falls back to likes + shares + comments without views', () => {
  const x = (id: string, likes: number): Post => ({ ...p(id, 0, 1), platform: 'x', views: null, likes })
  const out = findOutliers('acme', [x('1', 10), x('2', 12), x('3', 11), x('4', 110)], { now, withinDays: 7 })
  expect(Math.max(...out.map((o) => o.multiple))).toBeGreaterThan(9)
})

test('multipleVsBaseline excludes the post itself', () => {
  const recent = [p('1', 100, 1), p('2', 100, 2), p('3', 100, 3), p('4', 500, 1)]
  expect(multipleVsBaseline(recent[3]!, recent)).toBe(5)
})

test('does not compare views against likes', () => {
  const x = (id: string, likes: number, views: number | null): Post => ({ ...p(id, 0, 1), platform: 'x', views, likes })
  const recent = [x('1', 100, null), x('2', 100, null), x('3', 100, null)]
  expect(multipleVsBaseline(x('4', 300, 1_000_000), recent)).toBe(3)
})
