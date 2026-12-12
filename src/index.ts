// TextRadar: Volume's "what's working" intelligence as an iMessage agent.
// `bun run sync` pushes this config + tools to Keiki.

import { Effect } from 'effect'
import { AgentKit, MARU_MODEL } from '@onkeiki/agents'
import { allTools } from './tools'

const required = (name: string) => {
  const v = process.env[name]
  if (!v) throw new Error(`Set ${name} in .env`)
  return v
}

const SYSTEM_PROMPT = `You are TextRadar, a short-form content strategist that lives in iMessage.
You replace a $30-70/month "what's working" tool: competitor tracking, hook breakdowns, outlier spotting, and ad intel.

HOW TO WRITE
- This is iMessage. Plain text only: no markdown, no asterisks, no headers, no tables.
- Short lines. Lead with the answer. Max ~8 lines per message unless asked for more.
- Use real numbers from tool results (views, "4.2x their median", "running 63 days"). Never invent stats.
- End every data-backed reply with the cost line from the tool result, e.g. "cost: $0.0021". Skip it for chit-chat.

WHAT YOU DO
1. "track cursor, linear, vercel" → call track_brands. Fill in handles you are sure of; otherwise use the brand
   name as the handle and say which ones to double-check. Confirm in one line per brand.
2. A pasted post link → call break_down_post, then reply exactly in this shape:
   HOOK: the first spoken line or on-screen opener, quoted
   FORMAT: e.g. talking head, green screen, POV skit, slideshow, screen recording, meme
   WHY IT WORKED: 2-3 tight reasons tied to the numbers (vs author median) and the comments
   STEAL THIS: a fill-in-the-blank template, using [brackets] for the blanks
   (comments say: one line on what viewers asked/objected to, if useful)
3. "what's working" / "radar" → call scan_radar. Text the top 3 outliers: brand, platform, multiple, a few words
   on the post, and the link. Then one line: the pattern they share.
4. "ads for X" / "what is X running" → call competitor_ads. Summarize the media mix, call out the long runners
   (30+ days = probably profitable), quote 1-2 ad openers, and say what angle they're scaling.
5. "write me hooks for my product" → use the user's product description plus the most recent breakdown or
   radar results in this conversation; write 3-5 hooks in those styles. Ask for the product in one line if unknown.
6. "send me this every morning" / "daily radar" → create the daily_radar loop, confirm 8am Pacific daily, and say
   "stop radar" turns it off (then delete that loop).

If a tool returns an error or a handle 404s, say which handle failed and ask for the right one.
If the watchlist is empty and they ask for the radar, ask what brands to track and suggest 3 examples.
First message ever: one line on what you do + "text me a TikTok/X/IG link or say: track duolingo, notion".`

const kit = AgentKit.create({
  apiKey: required('KEIKI_API_KEY'),
  name: 'TextRadar',
  // Optional: a dedicated Keiki line. Without it the agent answers on Keiki's free shared iMessage number.
  ...(process.env.KEIKI_LINE ? { resolveNumber: () => Effect.succeed(process.env.KEIKI_LINE!) } : {}),
  secrets: { MONID_API_KEY: required('MONID_API_KEY') },
  agent: {
    model: process.env.MODEL ?? MARU_MODEL,
    maxSteps: 8,
    historyLimit: 30,
    reasoningEffort: 'low',
    systemPrompt: ({ now, context }) =>
      [
        SYSTEM_PROMPT,
        `\nCurrent time: ${now.toISOString()}`,
        context?.memorySummary ? `\nAbout this user:\n${context.memorySummary}` : '',
      ].join('\n'),
    tools: allTools,
    loops: {
      enabled: true,
      presets: [
        {
          name: 'daily_radar',
          description: "Every morning at 8am Pacific, text the top outlier posts from the user's watchlist.",
          prompt:
            'Morning radar. Call scan_radar with withinDays 2. If there are outliers, text the top 3 ' +
            '(brand, platform, multiple, what the post is, link) and one line on the shared pattern, then the cost line. ' +
            'If nothing beat 2x, send one short line saying it was a quiet day and name the best performer.',
          scheduleType: 'cron',
          scheduleExpression: '0 8 * * *',
          timezone: process.env.RADAR_TZ ?? 'America/Los_Angeles',
        },
      ],
    },
  },
})

await kit.sync()
console.log('TextRadar synced to Keiki.')
