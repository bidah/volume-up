# TextRadar

**Volume's "what's working" intelligence, as an iMessage agent.** Built on [Keiki](https://onkeiki.com) + [Monid](https://monid.ai).

[Volume](https://tryvolume.app/pricing) costs $29.99/mo (3 competitors) or $69.99/mo (15). TextRadar does the core job over text for fractions of a cent per message, and every reply tells you what it cost.

## Try it

Text **`K-R697LJ`** to **+1 (779) 625-1378** (Keiki's shared iMessage number) to start chatting with TextRadar.

## What you can text it

| You text | It does |
| --- | --- |
| `track duolingo, notion, cursor` | Saves the brands with their TikTok / X / IG handles |
| *a TikTok, X, IG or YouTube link* | Breaks down the hook, format and why it worked (vs. the author's median), plus a fill-in-the-blank template |
| `what's working?` | Scans the watchlist for outliers (posts doing several times the account's median) and texts the top 3 with the pattern they share |
| `what ads is Duolingo running?` | Pulls active Meta Ad Library ads, the media mix, and which ads have run 30+ days |
| `write me 3 hooks for my app in that style` | Writes hooks from the last breakdown or radar |
| `send me this every morning` | Daily 8am radar (Keiki loop) |

## Cost per action (Monid)

| Action | Endpoints | Cost |
| --- | --- | --- |
| TikTok / YouTube breakdown | sft video + transcript + comments + baseline | **free** (free tier) |
| X breakdown | AnyAPI tweet + sft replies + Crawl4AI baseline | ~$0.00025 |
| Radar, 5 brands, TikTok + X | 5 × sft TikTok (free) + 5 × Crawl4AI X | ~$0.00065 |
| Competitor Meta ads | ScrapeCreators company-ads | $0.0019 |

A month of daily radars across 5 brands costs about **$0.02**, against $29.99 for Volume.

## Run it

```sh
bun install
cp .env.example .env   # KEIKI_API_KEY, MONID_API_KEY (KEIKI_LINE only for a dedicated line)
bun test
bun run try breakdown https://www.tiktok.com/@duolingo/video/7717721277259205901
bun run try track duolingo notion:x=NotionHQ,tiktok=notionhq
bun run try radar
bun run try ads Duolingo
bun run sync           # push agent + tools + daily loop to Keiki
```

## How it works

- `src/monid.ts`: Monid REST client (`POST /v1/run`, which polls async runs) with a cost ledger
- `src/sources.ts`: per-platform fetchers normalized to one `Post` shape; free endpoints first
- `src/radar.ts`: outlier math (engagement ÷ the account's median; views if reported, otherwise likes + 2×shares + comments)
- `src/tools.ts`: Keiki tools; the watchlist lives in per-user `userState`
- `src/index.ts`: agent prompt (iMessage-native: plain text, short lines, a cost line on every reply) and the `daily_radar` loop preset
