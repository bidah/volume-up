// Run the real tools locally against Monid, no Keiki needed.
//   bun scripts/try.ts breakdown <url>
//   bun scripts/try.ts track duolingo notion:x=NotionHQ
//   bun scripts/try.ts radar
//   bun scripts/try.ts ads "Duolingo"
// Watchlist is kept in .try-state.json.

import { Effect } from 'effect'
import type { ToolContext } from '@onkeiki/agents'
import { breakDownPost, competitorAds, listTracked, scanRadar, trackBrands } from '../src/tools'

const STATE = '.try-state.json'
const state: Record<string, unknown> = (await Bun.file(STATE).exists()) ? await Bun.file(STATE).json() : {}

const ctx = {
  phone: '+10000000000',
  userState: {
    get: (k: string) => Effect.succeed(state[k]),
    set: (k: string, v: unknown) => Effect.sync(() => void (state[k] = v)),
    delete: (k: string) => Effect.sync(() => delete state[k]),
    getAll: () => Effect.succeed(state),
    setMany: (e: Record<string, unknown>) => Effect.sync(() => void Object.assign(state, e)),
  },
  secrets: {
    get: (n: string) => Effect.succeed(process.env[n] ?? null),
    getAll: () => Effect.succeed({}),
  },
} as unknown as ToolContext

const [cmd, ...args] = process.argv.slice(2)
const t0 = Date.now()
let out: unknown

if (cmd === 'breakdown') out = await Effect.runPromise(breakDownPost.execute({ url: args[0]! }, ctx))
else if (cmd === 'radar') out = await Effect.runPromise(scanRadar.execute({ withinDays: Number(args[0] ?? 7) }, ctx))
else if (cmd === 'ads') out = await Effect.runPromise(competitorAds.execute({ company: args.join(' ') }, ctx))
else if (cmd === 'list') out = await Effect.runPromise(listTracked.execute({}, ctx))
else if (cmd === 'track') {
  // "name" or "name:tiktok=h,x=h,instagram=h,metaAds=Company"
  const brands = args.map((a) => {
    const [name, rest] = a.split(':')
    return { name: name!, ...Object.fromEntries((rest ?? '').split(',').filter(Boolean).map((kv) => kv.split('='))) }
  })
  out = await Effect.runPromise(trackBrands.execute({ brands }, ctx))
} else {
  console.log('usage: bun scripts/try.ts breakdown <url> | track <brand[:x=h,tiktok=h]>... | list | radar [days] | ads <company>')
  process.exit(1)
}

await Bun.write(STATE, JSON.stringify(state, null, 2))
console.log(JSON.stringify(out, null, 2))
console.error(`\n(${((Date.now() - t0) / 1000).toFixed(1)}s)`)
