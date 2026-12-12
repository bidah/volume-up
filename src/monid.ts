// Thin client for Monid's REST API (https://api.monid.ai).
// POST /v1/run → 200 with the finished run, or 202 → poll GET /v1/runs/:id.

const BASE = 'https://api.monid.ai'
const TERMINAL = new Set(['COMPLETED', 'FAILED', 'BLOCKED', 'STOPPED', 'TIMED_OUT'])

export type MonidInput = {
  body?: Record<string, unknown>
  queryParams?: Record<string, unknown>
  pathParams?: Record<string, unknown>
}

export type MonidResult<T = any> =
  | { ok: true; output: T; costUsd: number }
  | { ok: false; error: string; status?: number; costUsd: number }

/** Running cost ledger so every tool can report what it spent. */
export class Ledger {
  usd = 0
  calls = 0
  add(r: MonidResult) {
    this.usd += r.costUsd
    this.calls += 1
  }
  get pretty() {
    return this.usd === 0 ? '$0 (free tier)' : `$${this.usd.toFixed(4)}`
  }
}

function costOf(run: any): number {
  const c = run?.billing?.reportedCost
  if (!c || typeof c.value !== 'number') return 0
  if (c.unit === 'MICRO_DOLLAR') return c.value / 1_000_000
  if (c.unit === 'CENT') return c.value / 100
  return c.value
}

function interpret(run: any): MonidResult {
  const costUsd = costOf(run)
  if (run?.status === 'BLOCKED') return { ok: false, error: `Monid blocked the run: ${run.reason}`, costUsd }
  if (run?.status !== 'COMPLETED') return { ok: false, error: `run ended ${run?.status}`, costUsd }
  const http = run.providerResponse?.httpStatus ?? 200
  if (http === 404) return { ok: false, error: 'not found', status: 404, costUsd }
  if (http >= 300) {
    const e = run.providerResponse?.error
    return { ok: false, error: `provider ${http}: ${JSON.stringify(e)?.slice(0, 200)}`, status: http, costUsd }
  }
  return { ok: true, output: run.output, costUsd }
}

/** Large responses come back as a file: { <key>: { download_link, content_type } }. Fetch JSON ones inline. */
async function inlineArtifact(output: any): Promise<any> {
  if (!output || typeof output !== 'object') return output
  const entries = Object.values(output)
  const art: any = entries.length === 1 ? entries[0] : null
  if (!art?.download_link || !String(art.content_type ?? '').includes('json')) return output
  const res = await fetch(art.download_link)
  if (!res.ok) throw new Error(`downloading Monid result failed: HTTP ${res.status}`)
  return res.json()
}

export async function monid<T = any>(
  apiKey: string,
  provider: string,
  endpoint: string,
  input: MonidInput,
  opts: { maxCost?: number; timeoutMs?: number; ledger?: Ledger } = {},
): Promise<MonidResult<T>> {
  const headers = { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }
  const deadline = Date.now() + (opts.timeoutMs ?? 60_000)
  let result: MonidResult
  try {
    const res = await fetch(`${BASE}/v1/run`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ provider, endpoint, input, maxCost: opts.maxCost ?? 0.01, tag: 'textradar' }),
    })
    let run: any = await res.json().catch(() => null)
    if (!run?.runId) {
      result = { ok: false, error: run?.message ?? `HTTP ${res.status}`, status: res.status, costUsd: 0 }
    } else {
      while (!TERMINAL.has(run.status) && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 1500))
        run = await (await fetch(`${BASE}/v1/runs/${run.runId}`, { headers })).json()
      }
      result = TERMINAL.has(run.status) ? interpret(run) : { ok: false, error: 'timed out waiting', costUsd: 0 }
      if (result.ok) result.output = await inlineArtifact(result.output)
    }
  } catch (e) {
    result = { ok: false, error: String(e), costUsd: 0 }
  }
  opts.ledger?.add(result)
  return result as MonidResult<T>
}
