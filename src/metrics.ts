// Pure metrics over the token counts an assistant step reports. No host APIs here, so the tests run under bun.

export type Tokens = {
  input: number
  output: number
  reasoning: number
  cache: { read: number; write: number }
}

export type Tone = "success" | "warning" | "danger" | "muted"

/**
 * Cache hit rate in percent: the part of the whole prompt that came from the cache. The prompt is cache reads,
 * cache writes, and uncached input. Null without a prompt.
 */
export function hitPercent(tokens: Tokens | undefined): number | null {
  if (!tokens) return null
  const denom = tokens.cache.read + tokens.cache.write + tokens.input
  return denom > 0 ? (tokens.cache.read / denom) * 100 : null
}

/**
 * The effort label of a model variant. `default` means OpenCode sends no effort setting, so the provider's own
 * default applies, and no client knows its value.
 */
export function effort(variant: string | undefined): string | undefined {
  if (!variant) return undefined
  return variant === "default" ? "provider default" : variant
}

/** The tokens that fill the context window after a step: its whole prompt plus what it wrote. */
export function contextTokens(tokens: Tokens): number {
  return tokens.input + tokens.cache.read + tokens.cache.write + tokens.output + tokens.reasoning
}

export function hitTone(percent: number | null): Tone {
  if (percent === null) return "muted"
  if (percent >= 85) return "success"
  if (percent >= 70) return "warning"
  return "danger"
}

/** The more of a budget is used, the hotter the color. */
export function usageTone(percent: number): Tone {
  if (percent >= 80) return "danger"
  if (percent >= 50) return "warning"
  return "success"
}

export type CacheClock = { state: "warm" | "cold"; leftMs: number; tone: Tone }

/** How long the prompt cache of the last step that read or wrote it still lives. */
export function cacheClock(lastActivity: number | undefined, now: number, ttlMs: number): CacheClock | undefined {
  if (lastActivity === undefined) return undefined
  const leftMs = lastActivity + ttlMs - now
  if (leftMs <= 0) return { state: "cold", leftMs: 0, tone: "danger" }
  return { state: "warm", leftMs, tone: leftMs > ttlMs / 2 ? "success" : "warning" }
}

/** 950 → "950", 1234 → "1.2k", 42000 → "42k", 1500000 → "1.5M". */
export function compact(n: number): string {
  const abs = Math.abs(n)
  if (abs < 1000) return String(Math.round(n))
  if (abs < 1_000_000) return `${trim(n / 1000)}k`
  return `${trim(n / 1_000_000)}M`
}

function trim(n: number): string {
  return Math.abs(n) >= 10 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, "")
}

/** 192000 ms → "3:12". */
export function clock(ms: number): string {
  const total = Math.ceil(ms / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, "0")}`
}

export function thousands(n: number): string {
  return Math.round(n).toLocaleString("en-US")
}

export function usd(n: number): string {
  return n >= 1 ? `$${n.toFixed(2)}` : `$${n.toFixed(3)}`
}

/** "/home/kpra/projects/x" → "~/projects/x"; "C:\Users\kpra\x" → "~\x". Other paths stay as they are. */
export function tildify(path: string): string {
  return path
    .replace(/^\/home\/[^/]+(?=\/|$)/, "~")
    .replace(/^\/root(?=\/|$)/, "~")
    .replace(/^[A-Za-z]:\\Users\\[^\\]+(?=\\|$)/, "~")
}

/** 75000 ms → "1m 15s", 3_700_000 → "1h 1m". */
export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${s % 60}s`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

/** Every token a step or a session used: input, cache, output and reasoning. */
export function totalTokens(tokens: Tokens): number {
  return contextTokens(tokens)
}
