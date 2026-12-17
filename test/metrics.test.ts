import { describe, expect, test } from "bun:test"
import {
  cacheClock,
  clock,
  compact,
  contextTokens,
  duration,
  effort,
  hitPercent,
  hitTone,
  normalizeTokens,
  thousands,
  tildify,
  usageTone,
  usd,
} from "../gui/metrics"

const tokens = (input: number, read: number, write = 0, output = 0, reasoning = 0) => ({
  input,
  output,
  reasoning,
  cache: { read, write },
})

describe("hit rate", () => {
  test("is cache reads over the whole prompt, cache writes included", () => {
    expect(hitPercent(tokens(100, 900))).toBe(90)
    expect(hitPercent(tokens(4, 3948, 7863))).toBeCloseTo(33.4, 1)
    expect(hitPercent(tokens(0, 0, 500))).toBe(0)
    expect(hitPercent(tokens(0, 0))).toBeNull()
    expect(hitPercent(undefined)).toBeNull()
  })

  test("accepts flat Rune SessionUsage shape", () => {
    const flat = { input: 100, output: 20, reasoning: 10, cacheRead: 900, cacheWrite: 0 }
    expect(hitPercent(flat)).toBe(90)
    expect(contextTokens(flat)).toBe(1030)
    expect(normalizeTokens(flat)?.cache).toEqual({ read: 900, write: 0 })
  })

  test("tones", () => {
    expect(hitTone(90)).toBe("success")
    expect(hitTone(75)).toBe("warning")
    expect(hitTone(10)).toBe("danger")
    expect(hitTone(null)).toBe("muted")
    expect(usageTone(20)).toBe("success")
    expect(usageTone(60)).toBe("warning")
    expect(usageTone(90)).toBe("danger")
  })
})

test("context counts the whole prompt and the answer", () => {
  expect(contextTokens(tokens(10, 20, 30, 40, 50))).toBe(150)
})

describe("cache clock", () => {
  const ttl = 300_000

  test("warm, then late, then cold", () => {
    expect(cacheClock(0, 60_000, ttl)).toEqual({ state: "warm", leftMs: 240_000, tone: "success" })
    expect(cacheClock(0, 200_000, ttl)?.tone).toBe("warning")
    expect(cacheClock(0, 400_000, ttl)).toEqual({ state: "cold", leftMs: 0, tone: "danger" })
    expect(cacheClock(undefined, 0, ttl)).toBeUndefined()
  })
})

test("formats", () => {
  expect(compact(950)).toBe("950")
  expect(compact(1234)).toBe("1.2k")
  expect(compact(42_000)).toBe("42k")
  expect(compact(1_500_000)).toBe("1.5M")
  expect(clock(192_000)).toBe("3:12")
  expect(clock(1)).toBe("0:01")
  expect(thousands(144131)).toBe("144,131")
  expect(usd(4.277)).toBe("$4.28")
  expect(usd(0.0523)).toBe("$0.052")
})

test("paths and durations", () => {
  expect(tildify("/home/kpra/projects/x")).toBe("~/projects/x")
  expect(tildify("/home/kpra")).toBe("~")
  expect(tildify("/srv/x")).toBe("/srv/x")
  expect(tildify("C:\\Users\\kpra\\x")).toBe("~\\x")
  expect(duration(5_000)).toBe("5s")
  expect(duration(75_000)).toBe("1m 15s")
  expect(duration(3_700_000)).toBe("1h 1m")
})

test("effort labels", () => {
  expect(effort("default")).toBe("provider default")
  expect(effort("high")).toBe("high")
  expect(effort(undefined)).toBeUndefined()
})
