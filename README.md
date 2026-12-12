# Volume Up: TextRadar

**Cancel your [Volume](https://tryvolume.app) subscription. Text your competitive intel instead.**

TextRadar is an iMessage agent that does the core job of Volume: it shows what's working in short-form content and ads, both your competitors' and your market's. There's no dashboard, no login and no $30–70/month plan. You text it a link or a brand name, and it texts back a breakdown, ending with what that answer cost (usually a fraction of a cent).

Built with **[Keiki](https://onkeiki.com)** (the iMessage agent platform) and **[Monid](https://monid.ai)** (pay-per-call data endpoints).

---

## The hackathon

Built for the **[Keiki](https://x.com/onkeiki) × [Monid](https://x.com/MonidHQ) iMessage agent hackathon**:

> Take a product people pay a subscription for. Build its replacement as an iMessage agent using Keiki + Monid.

- **Prizes:** $6,750 in credits. 🥇 $4,000 ($3,000 Keiki + $1,000 Monid, plus a free phone line for a month) · 🥈 $1,500 ($1,000 Keiki + $500 Monid, plus a free phone line for a month) · 🥉 $1,250 ($1,000 Keiki + $250 Monid)
- **Submit:** post a demo and the GitHub repo on X, tag @onkeiki and @MonidHQ, and submit the form in the reply.
- **Deadline:** Saturday, midnight PT.

**The subscription we're killing: [Volume](https://tryvolume.app).** Volume sells "what's working" intelligence to marketers and founders growing on short-form video: competitor tracking, hook breakdowns, outlier spotting and an ad library. It costs **$29.99/mo** (Core, 3 competitors watched) or **$69.99/mo** (Pro, 15 competitors), with no free plan ([pricing](https://tryvolume.app/pricing)).

TextRadar replaces the intelligence part with a phone number.

## Try it

Text **`K-R697LJ`** to **+1 (779) 625-1378**. That code starts a chat with TextRadar on Keiki's shared iMessage line. Then try:

```
track duolingo, notion
what's working?
https://www.tiktok.com/@duolingo/video/7717721277259205901
what ads is Duolingo running?
write me 3 hooks for my language app in that style
send me this every morning
```

## What it does

| You text | TextRadar texts back |
| --- | --- |
| `track duolingo, notion, cursor` | Finds the brand (offering alternatives when a name is ambiguous), pulls its official TikTok / X / Instagram accounts, shows name, followers and verified status, and asks you to confirm before saving |
| *a TikTok, X, Instagram or YouTube link* | **HOOK** (the spoken or on-screen opener), **FORMAT**, **WHY IT WORKED** (compared to that account's median, plus what commenters said) and **STEAL THIS**, a fill-in-the-blank template |
| `what's working?` | Scans your watchlist for **outliers**: recent posts doing several times that account's median. Texts the top 3 with links and the pattern they share. |
| `what ads is Duolingo running?` | Active ads from the **Meta Ad Library**: the video/image mix, which ads have run 30+ days (likely profitable), and the angles they're scaling |
| `write me hooks for my product` | 3–5 hooks in the style of the posts it just analyzed |
| `send me this every morning` | A **daily 8am radar** texted to you automatically (`stop radar` turns it off) |

Real `scan_radar` results from testing (live data, Dec 12 2026, watchlist: Duolingo + Notion, 4 Monid calls, $0.0003):

| Brand | Platform | vs. account median | Post |
| --- | --- | --- | --- |
| Duolingo | X | **20.5x** | "we only taught him spanish, not football" |
| Notion | X | **7.7x** | "Now in beta: Custom Blocks!" |
| Duolingo | X | **5.7x** | "my name is now DuO.O" |

The agent turns these into a short text with links and the pattern they share.

## Volume features: what TextRadar replaces

Volume's plan features, from their pricing page, and where TextRadar stands on each:

| Volume feature | TextRadar | How |
| --- | --- | --- |
| **Intelligence**: watch competitor accounts | ✅ Replaced, with no 3- or 15-account cap | `track` saves brands per person (Keiki user state) |
| Their new posts **and Meta ads** | ✅ Replaced, daily instead of weekly | Monid: TikTok, X and Instagram posts, plus the Meta Ad Library |
| **Ranked by what beat their average** | ✅ Replaced | Outlier = engagement ÷ that account's median (views when reported, otherwise likes + shares + comments) |
| **Breakdowns and scripts** | ✅ Replaced | Hook from the transcript's first line, format, why it worked, and a reusable template |
| Social tools: ads, posts, accounts, **comments** | ✅ Replaced | Top comments pulled into every breakdown (what viewers ask or object to) |
| **Library search in your agent** (their MCP) | ✅ Replaced, and simpler | The agent *is* the interface: you just text it |
| What's Working Library (curated archive) | 🟡 Partial | Live lookups on any brand you name, instead of a pre-built archive |
| Slideshow editor and AI image credits | ❌ Not included | Out of scope: TextRadar is intelligence, not creation |
| Scheduling to TikTok and Analytics | ❌ Not included | Out of scope |

**In short:** TextRadar replaces Volume's research half, which is why people watch competitors in the first place. It doesn't try to be a video editor or a scheduler.

## Cost: subscription vs. per-call

| | Volume | TextRadar |
| --- | --- | --- |
| Price | $29.99–$69.99 / month | pay per call |
| TikTok / YouTube breakdown | included | **free** (Monid free tier) |
| X breakdown | included | ~$0.0001 |
| Radar: 2 brands on TikTok + X | included | ~$0.0003 |
| Competitor Meta ads | included | $0.0019 |
| Daily radar for 5 brands, every day for a month | 3–15 competitors max | **≈ $0.02** of data |

The Monid figures are data costs measured in testing. The model's turns run on Keiki's platform credits. Every data-backed reply ends with its own cost line, so you always see what you spent.

## How it works

```
iPhone ──iMessage──▶ Keiki (agent: prompt, memory, per-user watchlist, daily loop)
                        │ tool calls
                        ▼
                  TextRadar tools ──▶ Monid ──▶ TikTok · X · Instagram · YouTube · Meta Ad Library
```

- **Keiki** hosts the agent, the iMessage line, per-person state (each texter gets their own watchlist) and the scheduled 8am radar.
- **Monid** supplies the data. Free endpoints come first (Simple Free Tools for TikTok, YouTube and Instagram), then cheap paid ones where nothing free exists (Crawl4AI for X timelines, AnyAPI for single tweets, ScrapeCreators for the Meta Ad Library).

| Monid endpoint | Used for | Price |
| --- | --- | --- |
| `sft /free/tiktok/videos`, `/video`, `/transcript`, `/comments` | TikTok baseline, post, spoken hook, comments | free |
| `sft /free/instagram/posts` | Instagram baseline | free |
| `sft /free/youtube/video`, `/transcript`, `/comments` | YouTube breakdowns | free |
| `sft /free/x/replies` | X replies | free |
| `context.dev /brand/search` | Which brand did you mean? (ranked options) | free |
| `context.dev /brand/retrieve` | The brand's official social accounts | $0.02 |
| `sft /free/{tiktok,x,instagram}/profile` | Verifying each account before tracking | free |
| `crawl4ai /x/user-tweets` | X account baseline | $0.00013 |
| `anyapi /twitter.tweet` | Single X post | $0.00012 |
| `litescrape /instagram/post` | Single Instagram post | $0.00015 |
| `scrapecreators /facebook-ads/company-ads` | Meta Ad Library | $0.00188 |

### Code

| File | What it does |
| --- | --- |
| `src/index.ts` | Agent definition: iMessage-style prompt (plain text, short lines, a cost line), tools, `daily_radar` loop. `bun run sync` pushes it to Keiki. |
| `src/tools.ts` | Keiki tools: `search_brands`, `find_accounts`, `track_brands`, `untrack_brand`, `list_tracked`, `break_down_post`, `scan_radar`, `competitor_ads` |
| `src/sources.ts` | Per-platform Monid fetchers, normalized to one `Post` / `Ad` shape |
| `src/radar.ts` | Outlier math (pure, unit-tested) |
| `src/monid.ts` | Monid REST client: run, poll async runs, download large results, cost ledger |
| `scripts/try.ts` | Run any tool locally against live data without Keiki |

## Run your own

```sh
bun install
cp .env.example .env     # KEIKI_API_KEY (onkeiki.com → Settings → API Keys), MONID_API_KEY (app.monid.ai)
bun test

# try the tools locally against live data
bun run try breakdown https://www.tiktok.com/@duolingo/video/7717721277259205901
bun run try track duolingo "notion:x=NotionHQ,tiktok=notionhq"
bun run try radar
bun run try ads Duolingo

# deploy the agent to Keiki (also uploads MONID_API_KEY as an encrypted Keiki secret)
bun run sync
```

Then open the agent in the Keiki dashboard → **Channels → Shared iMessage number** to get your own join code, or add a dedicated line.

## Limitations

- Hooks come from the transcript and caption. There's no frame-by-frame video analysis, so a music-only video's hook is its caption or on-screen text.
- Account lookup tries the brand name and the agent's best handle guess. If the wrong account comes up, reply with the right handle and it looks that one up instead.
- Instagram account scans take 20–40 s on the free endpoint.
- Monid's free tier allows 50 calls an hour and 200 a day per workspace. That's plenty for personal use; paid equivalents cost fractions of a cent.

---

Built by [@bidah](https://github.com/bidah) for the Keiki × Monid hackathon.
