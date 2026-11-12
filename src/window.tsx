import { createEffect, createMemo, createSignal, For, Show, type JSX } from "solid-js"
import { Panel, Slot, Style, type MountedSession, type PanelTab, type Plugin } from "@opencode/plugin/gui"
import { lastAssistantWithUsage } from "@opencode/client/solid"
import type { SessionInfo } from "@opencode/client/promise"
import { Copilot } from "./contract"
import {
  cacheClock,
  clock,
  compact,
  contextTokens,
  duration,
  effort,
  tildify,
  totalTokens,
  hitPercent,
  hitTone,
  thousands,
  usageTone,
  usd,
  type Tokens,
  type Tone,
} from "./metrics"
import css from "./status.css?inline"

const CACHE_TTL_MS = 5 * 60_000

type Assistant = Extract<ReturnType<MountedSession["server"]["data"]["session"]["message"]["list"]>[number], { type: "assistant" }>

/**
 * A status bar at the bottom of the window for the routed session, and a details tab in the side region that a click
 * on the bar opens. Everything except the Copilot quota comes from the server data the app already syncs, so the bar
 * follows each step as it lands.
 */
export const setup: Plugin.Setup = (ctx) => {
  const copilot = ctx.main(Copilot)
  const [now, setNow] = createSignal(Date.now())
  const timer = setInterval(() => setNow(Date.now()), 1000)
  const options = (ctx.options ?? {}) as Record<string, unknown>
  const ttl = typeof options.cacheTtlMinutes === "number" ? options.cacheTtlMinutes * 60_000 : CACHE_TTL_MS

  ctx.add(Style, css)

  /** Everything the bar and the panel show for one session. */
  const stats = (session: MountedSession) => {
    const data = session.server.data
    const messages = () => data.session.message.list(session.id)
    const info = () => data.session.get(session.id)
    const assistants = createMemo(() =>
      messages().filter((message): message is Assistant => message.type === "assistant" && !!message.tokens),
    )
    const step = createMemo(() => lastAssistantWithUsage(messages(), info()?.revert?.messageID))
    const previous = createMemo(() => {
      const list = assistants()
      const at = list.findIndex((message) => message.id === step()?.id)
      return at > 0 ? list[at - 1] : undefined
    })
    const model = createMemo(() => {
      const ref = step()?.model
      if (!ref) return undefined
      return data.location.model
        .list(session.location)
        ?.find((item) => item.providerID === ref.providerID && (item.id === ref.id || item.modelID === ref.id))
    })
    const selected = createMemo(() => {
      const ref = ctx.screen.current()?.composer.model() ?? step()?.model
      if (!ref) return undefined
      const id = "modelID" in ref ? ref.modelID : ref.id
      const item = data.location.model
        .list(session.location)
        ?.find((entry) => entry.providerID === ref.providerID && (entry.id === id || entry.modelID === id))
      return { name: item?.name ?? id, variant: effort(ref.variant) }
    })
    const lastCache = createMemo(() => {
      const list = assistants()
      for (let i = list.length - 1; i >= 0; i--) {
        const message = list[i]!
        const tokens = message.tokens!
        if (message.time.completed && tokens.cache.read + tokens.cache.write > 0) return message.time.completed
      }
      return undefined
    })

    return {
      step,
      model,
      selected,
      total: () => info()?.tokens as Tokens | undefined,
      cost: () => data.session.cost(session.id),
      hit: () => hitPercent(step()?.tokens),
      previousHit: () => hitPercent(previous()?.tokens),
      sessionHit: () => hitPercent(info()?.tokens as Tokens | undefined),
      context: () => {
        const tokens = step()?.tokens
        const limit = model()?.limit.context
        if (!tokens) return undefined
        const used = contextTokens(tokens)
        return { used, limit, percent: limit ? (used / limit) * 100 : undefined }
      },
      cache: () => cacheClock(lastCache(), now(), ttl),
    }
  }

  const tab: PanelTab = {
    id: "details",
    get title() {
      return "Status"
    },
    closable: "hover",
  }

  ctx.add(Panel, {
    id: "details",
    region: "side",
    list: (input) => (input.open.includes("details") ? [tab] : []),
    render: (props) => <Details session={props.session} />,
  })

  const toggle = () => {
    const session = ctx.sessions.current()
    if (session) ctx.layout.toggle(`${ctx.id}:details`, session)
  }

  ctx.add(Slot, { at: "window.bottom", render: () => <Bar /> })

  function CopilotSegment(props: { wide?: boolean }) {
    const state = () => copilot.state()

    return (
      <Show
        when={state()?.kind === "ok" ? state() : undefined}
        fallback={
          <span class="oc-status-seg" title={state()?.message || undefined}>
            <span class="oc-status-label">Copilot</span>
            <span data-tone="muted">
              {state()?.kind === "unlimited" ? "unlimited" : state()?.kind === "error" ? "unavailable" : "…"}
            </span>
          </span>
        }
      >
        {(quota) => (
          <span
            class="oc-status-seg"
            title={`Copilot premium requests: ${thousands(quota().used)} of ${thousands(quota().total)} used, ${thousands(quota().remaining)} left${quota().reset ? `, resets ${quota().reset}` : ""}`}
          >
            <span class="oc-status-label">Copilot</span>
            <Meter percent={quota().percent} tone={usageTone(quota().percent)} />
            <span data-tone={usageTone(quota().percent)}>{quota().percent.toFixed(0)}%</span>
            <Show when={props.wide}>
              <span data-tone="muted">
                {thousands(quota().used)}/{thousands(quota().total)}
              </span>
            </Show>
          </span>
        )}
      </Show>
    )
  }

  function Bar() {
    const session = () => ctx.sessions.current()

    return (
      <div class="oc-status-bar" role="button" tabindex="0" title="Click for details" onClick={toggle}>
        <Show when={session()} keyed>
          {(current) => <SessionSegments session={current} />}
        </Show>
        <CopilotSegment wide />
        <Show when={session()} keyed>
          {(current) => <Place session={current} />}
        </Show>
      </div>
    )
  }

  function SessionSegments(props: { session: MountedSession }) {
    const s = stats(props.session)
    const trend = () => {
      const now = s.hit()
      const before = s.previousHit()
      if (now === null || before === null) return ""
      return now > before + 0.5 ? "↑" : now < before - 0.5 ? "↓" : ""
    }

    return (
      <>
        <Show when={s.selected()}>
          {(selected) => (
            <span class="oc-status-seg" title="Model and effort of the next prompt">
              <span class="oc-status-model">{selected().name}</span>
              <Show when={selected().variant}>
                <span data-tone="muted">{selected().variant}</span>
              </Show>
            </span>
          )}
        </Show>
        <Show when={s.context()}>
          {(context) => (
            <>
              <Sep />
              <span class="oc-status-seg" title="Context window used by the last step">
                <span class="oc-status-label">ctx</span>
                <Show when={context().percent !== undefined}>
                  <Meter percent={context().percent!} tone={usageTone(context().percent!)} />
                </Show>
                <span data-tone={context().percent === undefined ? "muted" : usageTone(context().percent!)}>
                  {compact(context().used)}
                  {context().limit ? `/${compact(context().limit!)}` : ""}
                </span>
              </span>
            </>
          )}
        </Show>
        <Sep />
        <span class="oc-status-seg" title="Session cost, with sub-agents">
          <span data-tone="muted">{usd(s.cost())}</span>
        </span>
        <Sep />
        <span class="oc-status-seg" title="Cache hit rate of the last step: the part of the prompt read from the cache (reads over reads, writes and uncached input)">
          <span class="oc-status-label">hit</span>
          <span data-tone={hitTone(s.hit())}>
            {s.hit() === null ? "–" : `${s.hit()!.toFixed(0)}%`} {trend()}
          </span>
        </span>
        <Show when={s.step()?.tokens}>
          {(tokens) => (
            <>
              <Sep />
              <span class="oc-status-seg" title="Last step: cache read · cache write · uncached input · output">
                <span data-tone="success">R {compact(tokens().cache.read)}</span>
                <span data-tone="warning">W {compact(tokens().cache.write)}</span>
                <span data-tone="muted">in {compact(tokens().input)}</span>
                <span data-tone="muted">out {compact(tokens().output + tokens().reasoning)}</span>
              </span>
            </>
          )}
        </Show>
        <Show when={s.cache()}>
          {(cache) => (
            <>
              <Sep />
              <span class="oc-status-seg" title="Prompt cache: time left before it expires (assumed TTL)">
                <span class="oc-status-label">cache</span>
                <span data-tone={cache().tone}>
                  {cache().state === "warm" ? `hot ${clock(cache().leftMs)}` : "cold"}
                </span>
              </span>
            </>
          )}
        </Show>
        <Sep />
      </>
    )
  }

  /** The session's working directory and its branch, at the right end of the bar. */
  function Place(props: { session: MountedSession }) {
    const vcs = () => props.session.server.data.location.vcs
    const info = () => vcs().info(props.session.location)

    createEffect(() => {
      if (props.session.location && info() === undefined) void vcs().sync(props.session.location).catch(() => {})
    })

    return (
      <>
        <span class="oc-status-spacer" />
        <span class="oc-status-seg oc-status-dir" title={props.session.directory}>
          {tildify(props.session.directory)}
        </span>
        <Show when={info()?.branch.current}>
          {(branch) => (
            <>
              <Sep />
              <span class="oc-status-seg" title="Branch">
                <span class="oc-status-label">⎇</span>
                <span class="oc-status-branch">{branch()}</span>
              </span>
            </>
          )}
        </Show>
      </>
    )
  }

  /** The sub-agent sessions under a session, every level, oldest first. */
  const subagents = (session: MountedSession) => {
    const data = session.server.data
    return createMemo(() => {
      const ids = new Set([session.id])
      const found: SessionInfo[] = []
      const all = data.session.list().slice().sort((a, b) => a.time.created - b.time.created)
      let grew = true
      while (grew) {
        grew = false
        for (const info of all) {
          if (info.parentID && ids.has(info.parentID) && !ids.has(info.id)) {
            ids.add(info.id)
            found.push(info)
            grew = true
          }
        }
      }
      return found.sort((a, b) => a.time.created - b.time.created)
    })
  }

  function Details(props: { session: MountedSession }) {
    const s = stats(props.session)
    const quota = () => copilot.state()
    const children = subagents(props.session)
    const data = () => props.session.server.data
    const modelName = (ref: { id: string; providerID: string } | undefined) => {
      if (!ref) return "–"
      return (
        data()
          .location.model.list(props.session.location)
          ?.find((item) => item.providerID === ref.providerID && (item.id === ref.id || item.modelID === ref.id))?.name ??
        ref.id
      )
    }
    const own = () => data().session.get(props.session.id)

    return (
      <div class="oc-status-details">
        <section>
          <h3>Last step</h3>
          <Show when={s.step()?.tokens} fallback={<p data-tone="muted">No step yet</p>}>
            {(tokens) => (
              <Rows
                rows={[
                  ["Model", `${s.selected()?.name ?? "–"}${s.selected()?.variant ? ` · ${s.selected()!.variant}` : ""}`],
                  [
                    "Context",
                    s.context()?.limit
                      ? `${thousands(s.context()!.used)} / ${thousands(s.context()!.limit!)} (${s.context()!.percent!.toFixed(0)}%)`
                      : thousands(s.context()?.used ?? 0),
                    s.context()?.percent === undefined ? undefined : usageTone(s.context()!.percent!),
                  ],
                  ["Cache hit", s.hit() === null ? "–" : `${s.hit()!.toFixed(1)}%`, hitTone(s.hit())],
                  ["Cache read", thousands(tokens().cache.read), "success"],
                  ["Cache write", thousands(tokens().cache.write), "warning"],
                  ["Uncached input", thousands(tokens().input)],
                  ["Output", thousands(tokens().output)],
                  ["Reasoning", thousands(tokens().reasoning)],
                  [
                    "Prompt cache",
                    s.cache() ? (s.cache()!.state === "warm" ? `hot, ${clock(s.cache()!.leftMs)} left` : "cold") : "–",
                    s.cache()?.tone,
                  ],
                ]}
              />
            )}
          </Show>
        </section>

        <section>
          <h3>Session</h3>
          <Show when={own()} fallback={<p data-tone="muted">–</p>}>
            {(info) => (
              <Rows
                rows={[
                  ["Duration", duration((info().time.idle ?? info().time.updated) - info().time.created)],
                  ["Cache hit", s.sessionHit() === null ? "–" : `${s.sessionHit()!.toFixed(1)}%`, hitTone(s.sessionHit())],
                  ["Tokens", thousands(totalTokens(info().tokens))],
                  ["Cache read", thousands(info().tokens.cache.read), "success"],
                  ["Cache write", thousands(info().tokens.cache.write), "warning"],
                  ["Uncached input", thousands(info().tokens.input)],
                  ["Output", thousands(info().tokens.output + info().tokens.reasoning)],
                  ["Cost, this session", usd(info().cost)],
                  ["Cost, with sub-agents", usd(s.cost())],
                ]}
              />
            )}
          </Show>
        </section>

        <section>
          <h3>Sub-agents ({children().length})</h3>
          <Show when={children().length} fallback={<p data-tone="muted">None in this session</p>}>
            <table class="oc-status-table">
              <thead>
                <tr>
                  <th title="'provider default': OpenCode sent no effort setting, so the provider's own default applied">Agent · model · effort</th>
                  <th>Tokens</th>
                  <th>Hit</th>
                  <th>Time</th>
                  <th>Cost</th>
                </tr>
              </thead>
              <tbody>
                <For each={children()}>
                  {(child) => {
                    const info = () => data().session.get(child.id) ?? child
                    const hit = () => hitPercent(info().tokens)
                    const status = () => data().session.status(child.id)
                    return (
                      <tr title={`${info().title ?? ""}\n${info().id}`}>
                        <td>
                          <div class="oc-status-agent">
                            {info().agent ?? "agent"}
                            <Show when={info().parentID !== props.session.id}>
                              <span data-tone="muted"> (nested)</span>
                            </Show>
                          </div>
                          <div class="oc-status-sub" data-tone="muted">
                            {modelName(info().model)}
                            {info().model?.variant ? ` · ${effort(info().model!.variant)}` : ""}
                          </div>
                          <div class="oc-status-sub oc-status-id">{info().id}</div>
                        </td>
                        <td>{compact(totalTokens(info().tokens))}</td>
                        <td data-tone={hitTone(hit())}>{hit() === null ? "–" : `${hit()!.toFixed(0)}%`}</td>
                        <td>
                          {duration((info().time.idle ?? info().time.updated) - info().time.created)}
                          <Show when={status() === "running"}>
                            <span data-tone="warning"> ●</span>
                          </Show>
                        </td>
                        <td>{usd(info().cost)}</td>
                      </tr>
                    )
                  }}
                </For>
              </tbody>
            </table>
          </Show>
        </section>

        <section>
          <h3>Copilot</h3>
          <Show
            when={quota()?.kind === "ok" ? quota() : undefined}
            fallback={<p data-tone="muted">{quota()?.message || quota()?.kind || "…"}</p>}
          >
            {(q) => (
              <>
                <Meter percent={q().percent} tone={usageTone(q().percent)} wide />
                <Rows
                  rows={[
                    ["Used", `${thousands(q().used)} (${q().percent.toFixed(1)}%)`, usageTone(q().percent)],
                    ["Left", thousands(q().remaining)],
                    ["Quota", thousands(q().total)],
                    ["Resets", q().reset || "–"],
                    ["Read at", new Date(q().updated).toLocaleTimeString()],
                  ]}
                />
              </>
            )}
          </Show>
          <button class="oc-status-button" onClick={() => void copilot.refresh().catch(console.error)}>
            Refresh
          </button>
        </section>
      </div>
    )
  }

  return () => clearInterval(timer)
}

function Sep() {
  return <span class="oc-status-sep">│</span>
}

function Meter(props: { percent: number; tone: Tone; wide?: boolean }) {
  return (
    <span class="oc-status-meter" classList={{ "oc-status-meter-wide": !!props.wide }} data-tone={props.tone}>
      <span style={{ width: `${Math.max(0, Math.min(100, props.percent))}%` }} />
    </span>
  )
}

function Rows(props: { rows: [string, string, Tone?][] }): JSX.Element {
  return (
    <dl class="oc-status-rows">
      <For each={props.rows}>
        {([label, value, tone]) => (
          <>
            <dt>{label}</dt>
            <dd data-tone={tone}>{value}</dd>
          </>
        )}
      </For>
    </dl>
  )
}
