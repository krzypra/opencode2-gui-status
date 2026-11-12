import { spawn } from "node:child_process"
import type { Plugin } from "@opencode/plugin/gui"
import { Copilot, type CopilotState } from "./contract"

const REFRESH_MS = 5 * 60_000
const QUOTA_URL = "https://api.github.com/copilot_internal/user"

const empty: CopilotState = {
  kind: "loading",
  used: 0,
  total: 0,
  remaining: 0,
  percent: 0,
  reset: "",
  message: "",
  updated: 0,
}

/**
 * Reads the Copilot premium-request quota every 5 minutes. The token comes from the `token` option, else from
 * `GH_TOKEN` or `GITHUB_TOKEN` on Windows, else from `gh auth token` in WSL (the `distro` option, or the default).
 */
export const main: Plugin.MainSetup = (ctx) => {
  const options = (ctx.options ?? {}) as Record<string, unknown>
  const opt = (key: string) => (typeof options[key] === "string" ? (options[key] as string).trim() : "")

  let state = empty
  let running: Promise<void> | undefined

  const token = async () => {
    const given = opt("token") || process.env.GH_TOKEN || process.env.GITHUB_TOKEN

    if (given) return given

    const distro = opt("distro")

    return new Promise<string>((resolve, reject) => {
      const child = spawn("wsl.exe", [...(distro ? ["-d", distro] : []), "--exec", "gh", "auth", "token"], {
        windowsHide: true,
      })
      let out = ""
      let err = ""

      child.stdout.setEncoding("utf8").on("data", (chunk: string) => (out += chunk))
      child.stderr.setEncoding("utf8").on("data", (chunk: string) => (err += chunk))
      child.on("error", reject)
      child.on("close", (code) => {
        const value = out.trim()

        if (code === 0 && value) resolve(value)
        else reject(new Error(err.trim() || "gh auth token gave no token"))
      })
    })
  }

  const read = async (): Promise<CopilotState> => {
    const response = await fetch(QUOTA_URL, {
      headers: {
        Authorization: `token ${await token()}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: AbortSignal.timeout(15_000),
    })

    if (!response.ok) return { ...state, kind: "error", message: `GitHub answered ${response.status}`, updated: Date.now() }

    const data = (await response.json()) as {
      quota_reset_date?: string
      quota_snapshots?: {
        premium_interactions?: {
          unlimited?: boolean
          entitlement: number
          remaining?: number
          quota_remaining?: number
          percent_remaining: number
        }
      }
    }
    const quota = data.quota_snapshots?.premium_interactions

    if (!quota) return { ...state, kind: "error", message: "no premium quota in the answer", updated: Date.now() }
    if (quota.unlimited) return { ...empty, kind: "unlimited", updated: Date.now() }

    const remaining = quota.remaining ?? quota.quota_remaining ?? 0

    return {
      kind: "ok",
      used: quota.entitlement - remaining,
      total: quota.entitlement,
      remaining,
      percent: 100 - quota.percent_remaining,
      reset: data.quota_reset_date ?? "",
      message: "",
      updated: Date.now(),
    }
  }

  const refresh = () =>
    (running ??= read()
      .catch((error: unknown): CopilotState => ({
        ...state,
        kind: "error",
        message: error instanceof Error ? error.message : String(error),
        updated: Date.now(),
      }))
      .then((next) => {
        if (ctx.signal.aborted) return
        state = next
        provider.changed()
      })
      .finally(() => (running = undefined)))

  const provider = ctx.provide(Copilot, {
    state: () => state,
    refresh: () => refresh(),
  })

  void refresh()
  const timer = setInterval(() => void refresh(), REFRESH_MS)

  ctx.onCleanup(() => clearInterval(timer))
}
