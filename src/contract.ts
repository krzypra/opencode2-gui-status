import { Schema } from "effect"
import { Ipc } from "@opencode/plugin/gui"

/** GitHub Copilot premium-request quota, as the main process last read it. */
export const CopilotState = Schema.Struct({
  kind: Schema.Literals(["loading", "ok", "unlimited", "error"]),
  used: Schema.Number,
  total: Schema.Number,
  remaining: Schema.Number,
  /** Percent of the quota used. */
  percent: Schema.Number,
  /** The day the quota resets, as GitHub reports it. */
  reset: Schema.String,
  message: Schema.String,
  /** When the value was read, in ms since the epoch; 0 before the first read. */
  updated: Schema.Number,
})

export type CopilotState = typeof CopilotState.Type

/** The bridge to the main process, which reads the quota from GitHub with the token of `gh` in WSL. */
export const Copilot = Ipc.define({
  id: "opencode-status.copilot",
  state: CopilotState,
  methods: {
    refresh: {},
  },
})
