// Keiki tools. NOTE: kit.sync() bundles each tool by importing this whole file,
// so it must never import src/index.ts (which calls sync at load).

import { defineTool, type ToolContext } from '@onkeiki/agents'
import { Effect, Schema } from 'effect'
import { Ledger } from './monid'
import { brandSocials, metaAds, postByUrl, profile, searchBrands, recentPosts, topComments, transcript, cleanHandle, type Platform, type Profile } from './sources'
import { findOutliers, multipleVsBaseline, type Outlier } from './radar'

export type Brand = { name: string; tiktok?: string; instagram?: string; x?: string; metaAds?: string }
const WATCHLIST = 'watchlist'

/** Run an async body; never let the Effect fail, so the model always gets a readable result. */
const run = <T>(ctx: ToolContext, body: (key: string, ledger: Ledger) => Promise<T>) =>
  Effect.promise(async () => {
    const ledger = new Ledger()
    try {
      const key = (await Effect.runPromise(ctx.secrets.get('MONID_API_KEY'))) ?? process.env.MONID_API_KEY
      if (!key) return { error: 'MONID_API_KEY secret is not set' }
      const result = await body(key, ledger)
      return result
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) }
    } finally {
      // Kept out of the tool result so the agent never texts costs; visible in logs and `bun run try`.
      console.log(`[monid] ${ledger.calls} call(s), ${ledger.pretty}`)
    }
  })

const getWatchlist = (ctx: ToolContext) =>
  Effect.map(ctx.userState.get(WATCHLIST), (v) => (Array.isArray(v) ? (v as Brand[]) : []))

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9_.]/g, '')

// ---------------------------------------------------------------------------

const BrandInput = Schema.Struct({
  name: Schema.String,
  tiktok: Schema.optional(Schema.String),
  instagram: Schema.optional(Schema.String),
  x: Schema.optional(Schema.String),
  metaAds: Schema.optional(Schema.String),
})

export const searchBrandsTool = defineTool({
  name: 'search_brands',
  description:
    'First step of tracking a company/brand: search a name (free). Returns bestGuess (the most popular brand with ' +
    'that name) and up to 3 alternatives, each with domain and a one-line description. Continue with find_accounts ' +
    'using bestGuess.domain and offer the alternatives in the confirmation. bestGuess is null for most ' +
    'people/creators: then call find_accounts with handle guesses instead.',
  input: Schema.Struct({ query: Schema.String }),
  execute: (input, ctx) =>
    run(ctx, async (key, ledger) => {
      const matches = await searchBrands(key, input.query, ledger)
      // Ranked most popular first, so the top match is almost always the one people mean.
      return { query: input.query, bestGuess: matches[0] ?? null, alternatives: matches.slice(1, 4) }
    }),
})

export const findAccounts = defineTool({
  name: 'find_accounts',
  description:
    'Look up the real TikTok, X and Instagram accounts for a brand or creator BEFORE tracking it, so the user can ' +
    'confirm. Pass domain when the brand came from search_brands: its official socials are used first ($0.02). ' +
    'Otherwise pass your best handle guesses per platform; without guesses the name is tried. Returns each found ' +
    'profile (display name, followers, verified, bio, url) or null, and where each handle came from.',
  input: Schema.Struct({
    name: Schema.String,
    domain: Schema.optional(Schema.String),
    tiktok: Schema.optional(Schema.String),
    x: Schema.optional(Schema.String),
    instagram: Schema.optional(Schema.String),
  }),
  execute: (input, ctx) =>
    run(ctx, async (key, ledger) => {
      const official = input.domain ? await brandSocials(key, input.domain, ledger) : {}
      const guess = input.domain ? slug(input.domain.split('.')[0]!) : slug(input.name)
      const platforms = ['tiktok', 'x', 'instagram'] as const
      const handles = platforms.map((p) => input[p] ?? official[p] ?? guess)
      const found = await Promise.all(platforms.map((p, i) => profile(key, p, handles[i]!, ledger).catch(() => null)))
      const accounts = Object.fromEntries(platforms.map((p, i) => [p, found[i]])) as Record<string, Profile | null>
      const source = Object.fromEntries(
        platforms.map((p) => [p, input[p] ? 'you/agent' : official[p] ? 'official site' : 'guessed from name']),
      )
      return { name: input.name, domain: input.domain ?? null, accounts, handleSource: source, foundAny: found.some(Boolean) }
    }),
})

export const trackBrands = defineTool({
  name: 'track_brands',
  description:
    'Save brands/creators to the user\'s watchlist. ONLY call this after showing the accounts from find_accounts ' +
    'and the user confirmed them (yes / ok / correct / 👍). Use exactly the confirmed handles; leave out platforms ' +
    'that were not found or that the user rejected. metaAds is the advertiser name in the Meta Ad Library. ' +
    'Re-adding a brand updates its handles.',
  input: Schema.Struct({ brands: Schema.Array(BrandInput) }),
  execute: (input, ctx) =>
    Effect.gen(function* () {
      const list = yield* getWatchlist(ctx)
      for (const b of input.brands) {
        const clean: Brand = {
          name: b.name.trim(),
          tiktok: b.tiktok ? cleanHandle(b.tiktok) : undefined,
          instagram: b.instagram ? cleanHandle(b.instagram) : undefined,
          x: b.x ? cleanHandle(b.x) : undefined,
          metaAds: b.metaAds?.trim(),
        }
        if (!clean.tiktok && !clean.instagram && !clean.x) clean.tiktok = clean.x = slug(clean.name)
        const i = list.findIndex((e) => e.name.toLowerCase() === clean.name.toLowerCase())
        if (i >= 0) list[i] = { ...list[i], ...Object.fromEntries(Object.entries(clean).filter(([, v]) => v)) } as Brand
        else list.push(clean)
      }
      yield* ctx.userState.set(WATCHLIST, list)
      return { watchlist: list }
    }),
})

export const untrackBrand = defineTool({
  name: 'untrack_brand',
  description: 'Remove a brand from the watchlist by name.',
  input: Schema.Struct({ name: Schema.String }),
  execute: (input, ctx) =>
    Effect.gen(function* () {
      const list = (yield* getWatchlist(ctx)).filter((b) => b.name.toLowerCase() !== input.name.toLowerCase())
      yield* ctx.userState.set(WATCHLIST, list)
      return { watchlist: list }
    }),
})

export const listTracked = defineTool({
  name: 'list_tracked',
  description: 'Show the brands on the user\'s watchlist with their handles.',
  input: Schema.Struct({}),
  execute: (_input, ctx) => Effect.map(getWatchlist(ctx), (watchlist) => ({ watchlist })),
})

// ---------------------------------------------------------------------------

export const breakDownPost = defineTool({
  name: 'break_down_post',
  description:
    'Pull a TikTok / Instagram / X / YouTube post by URL with its stats, how it compares to the author\'s ' +
    'recent median, the spoken transcript (first line = spoken hook) and top comments. Use the result to ' +
    'write the breakdown: hook, format, why it worked, and a reusable fill-in-the-blank template.',
  input: Schema.Struct({ url: Schema.String }),
  execute: (input, ctx) =>
    run(ctx, async (key, ledger) => {
      const post = await postByUrl(key, input.url, ledger)
      const canBaseline = (post.platform === 'tiktok' || post.platform === 'x') && post.author
      const [words, comments, recent] = await Promise.all([
        transcript(key, post, ledger),
        topComments(key, post, ledger, 15),
        canBaseline ? recentPosts(key, post.platform, post.author, ledger).catch(() => []) : Promise.resolve([]),
      ])
      return {
        post,
        vsAuthorMedian: recent.length ? multipleVsBaseline(post, recent) : null,
        transcript: words ?? '(no speech: hook is on-screen text or the caption)',
        topComments: comments.slice(0, 10),
      }
    }),
})

export const scanRadar = defineTool({
  name: 'scan_radar',
  description:
    'Scan the watchlist (or the named brands) for outlier posts: recent posts whose engagement is a multiple of ' +
    'that account\'s own median. Returns outliers ranked by multiple. Use for "what\'s working", "radar", ' +
    'and the daily radar loop.',
  input: Schema.Struct({
    brands: Schema.optional(Schema.Array(Schema.String)),
    withinDays: Schema.optional(Schema.Number),
    minMultiple: Schema.optional(Schema.Number),
    includeInstagram: Schema.optional(Schema.Boolean),
  }),
  execute: (input, ctx) =>
    Effect.flatMap(getWatchlist(ctx), (watchlist) =>
      run(ctx, async (key, ledger) => {
        const wanted = input.brands?.map((b) => b.toLowerCase())
        const brands = wanted ? watchlist.filter((b) => wanted.includes(b.name.toLowerCase())) : watchlist
        if (!brands.length) return { outliers: [], note: 'Watchlist is empty. Ask what brands to track.' }
        const withinDays = input.withinDays ?? 7
        const minMultiple = input.minMultiple ?? 2
        const jobs: Array<{ brand: string; platform: Platform; handle: string }> = []
        for (const b of brands) {
          if (b.tiktok) jobs.push({ brand: b.name, platform: 'tiktok', handle: b.tiktok })
          if (b.x) jobs.push({ brand: b.name, platform: 'x', handle: b.x })
          if (b.instagram && input.includeInstagram !== false) jobs.push({ brand: b.name, platform: 'instagram', handle: b.instagram })
        }
        const errors: string[] = []
        const settled = await Promise.all(
          jobs.map((j) =>
            recentPosts(key, j.platform, j.handle, ledger)
              .then((posts) => findOutliers(j.brand, posts, { withinDays }))
              .catch((e) => (errors.push(String(e.message ?? e)), [] as Outlier[])),
          ),
        )
        const all = settled.flat().sort((a, b) => b.multiple - a.multiple)
        const outliers = all.filter((o) => o.multiple >= minMultiple).slice(0, 5)
        return {
          scanned: jobs.map((j) => `${j.brand} ${j.platform} @${j.handle}`),
          outliers,
          bestBelowThreshold: outliers.length ? undefined : all.slice(0, 3),
          errors: errors.length ? errors : undefined,
        }
      }),
    ),
})

export const competitorAds = defineTool({
  name: 'competitor_ads',
  description:
    'Active Meta (Facebook/Instagram) ads for a company from the Meta Ad Library, highest impressions first, ' +
    'with how many days each has been running. Ads running 30+ days are likely winners (they keep paying for them).',
  input: Schema.Struct({ company: Schema.String, country: Schema.optional(Schema.String) }),
  execute: (input, ctx) =>
    run(ctx, async (key, ledger) => {
      const ads = await metaAds(key, input.company, ledger, input.country ?? 'US')
      // Same creative often appears once per variant; catalog ads carry raw templates like {{product.brand}}.
      const seen = new Set<string>()
      const top = ads
        .map((a) => (/\{\{.*\}\}/.test(a.body) ? { ...a, body: a.title && !/\{\{/.test(a.title) ? a.title : '(product catalog ad)' } : a))
        .filter((a) => {
          const k = `${a.media}:${a.body.slice(0, 80)}`
          return seen.has(k) ? false : (seen.add(k), true)
        })
        .slice(0, 8)
      return {
        company: input.company,
        activeAdsSeen: ads.length >= 30 ? '30+' : ads.length,
        longRunners: ads.filter((a) => (a.daysRunning ?? 0) >= 30).length,
        mediaMix: {
          video: ads.filter((a) => a.media === 'video').length,
          image: ads.filter((a) => a.media === 'image').length,
          text: ads.filter((a) => a.media === 'text').length,
        },
        ads: top,
      }
    }),
})

export const allTools = [searchBrandsTool, findAccounts, trackBrands, untrackBrand, listTracked, breakDownPost, scanRadar, competitorAds]
