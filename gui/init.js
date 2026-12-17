// Window half of OpenCode Status (Rune GUI plugin): runs once per Desktop window.
// Renders the compact bottom status bar (`window.bottom` slot) and the side-region Status panel.
// Bridges directly to the built-in Context tab (`context:main`) on context/cache-hit clicks.

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");
const {
    normalizeTokens,
    cacheClock,
    clock,
    compact,
    contextTokens,
    duration,
    effort,
    formatTimeOfDay,
    hitPercent,
    hitTone,
    thousands,
    tildify,
    totalTokens,
    usageTone,
    usd,
} = require("./metrics");

const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;

const TONE_COLOR = Object.freeze({
    success: "status-success",
    warning: "status-warning",
    danger: "status-danger",
    muted: "text-weak",
});

function toneColor(tone) {
    return TONE_COLOR[tone] || "text-base";
}

// Frozen styles for hot-path bar and panel rendering.
const BAR_WRAP = Object.freeze({ w: "full", fill: "bg-strong" });
const BAR_ROW = Object.freeze({
    w: "full",
    h: 26,
    px: 10,
    gap: 8,
    align: "center",
});
const SEG_BTN = Object.freeze({
    gap: 5,
    px: 4,
    py: 2,
    radius: 4,
    align: "center",
    hover: "surface-hover",
    press: "surface-press",
    cursor: "pointer",
});
const SEG_STATIC = Object.freeze({ gap: 5, align: "center" });
const LABEL_XS = Object.freeze({ size: 11, color: "text-faint", noWrap: true });
const VAL_XS = Object.freeze({ size: 11, mono: true, tabular: true, noWrap: true });
const MODEL_XS = Object.freeze({ size: 11, weight: "medium", color: "text-chrome", noWrap: true });
const SEP_TXT = Object.freeze({ size: 11, color: "border-strong", noWrap: true });
const DIR_TXT = Object.freeze({ size: 11, color: "text-weak", mono: true, noWrap: true, truncate: true, maxW: 240 });
const BRANCH_TXT = Object.freeze({ size: 11, color: "text-chrome", mono: true, noWrap: true, truncate: true, maxW: 160 });

const PANEL_SCROLL = Object.freeze({ w: "full", h: "full", scrollY: true, pad: 14, gap: 14 });
const CARD = Object.freeze({
    w: "full",
    pad: 12,
    gap: 8,
    radius: 8,
    fill: "surface-1",
    border: "border-weak",
});
const SEC_HDR = Object.freeze({ size: 12, weight: "semibold", color: "text-strong", noWrap: true });
const ROW_LINE = Object.freeze({ w: "full", align: "center", justify: "between", gap: 8 });
const ROW_KEY = Object.freeze({ size: 12, color: "text-weak", noWrap: true });
const ROW_VAL = Object.freeze({ size: 12, mono: true, tabular: true, noWrap: true, color: "text-base" });
const SUB_CARD = Object.freeze({
    w: "full",
    pad: 8,
    gap: 4,
    radius: 6,
    fill: "surface-2",
    border: "border-weak",
});

function sep() {
    return ui.text("│", SEP_TXT);
}

function meter(percent, tone, width) {
    const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
    const fillW = Math.round((width * clamped) / 100);
    return ui.box(
        { w: width, h: 5, radius: 3, fill: "surface-3", clip: true },
        fillW > 0 ? [ui.box({ w: fillW, h: 5, radius: 3, fill: toneColor(tone) })] : []
    );
}

function kvRow(label, value, tone) {
    return ui.row(ROW_LINE, [
        ui.text(label, ROW_KEY),
        tone ? ui.text(value, ROW_VAL, { color: toneColor(tone) }) : ui.text(value, ROW_VAL),
    ]);
}

module.exports = plugin.defineWindow((ctx) => {
    const App = ctx.GetService("App");
    const Sessions = ctx.GetService("Sessions");
    const Models = ctx.GetService("Models");
    const Server = ctx.GetService("Server");
    const Servers = ctx.GetService("Servers");
    const Composer = ctx.GetService("Composer");
    const Layout = ctx.GetService("Layout");
    const Contracts = ctx.GetService("Contracts");
    const System = ctx.GetService("System");

    const options = (typeof App.PluginOptions === "function" ? App.PluginOptions() : null) || ctx.options || {};
    const ttlMs =
        typeof options.cacheTtlMinutes === "number" && options.cacheTtlMinutes > 0
            ? options.cacheTtlMinutes * 60 * 1000
            : DEFAULT_CACHE_TTL_MS;

    const copilotLive = Contracts.Use("opencode-status");
    const changed = ctx.CreateSignal();

    // Track per-session previous hit % to show ↑ / ↓ trend arrow on the bottom bar.
    const hitHistory = new Map();
    let clockTimer = null;
    let disposed = false;

    function bump() {
        if (!disposed) {
            changed.Fire();
        }
    }

    function recordHit(session) {
        if (!session || !session.usage || !session.usageMessageId) {
            return { current: null, prev: null };
        }
        const cur = hitPercent(session.usage);
        const rec = hitHistory.get(session.id) || { msgId: null, cur: null, prev: null };
        if (session.usageMessageId !== rec.msgId) {
            rec.prev = rec.cur;
            rec.cur = cur;
            rec.msgId = session.usageMessageId;
            hitHistory.set(session.id, rec);
        } else if (cur !== null) {
            rec.cur = cur;
            hitHistory.set(session.id, rec);
        }
        return { current: rec.cur, prev: rec.prev };
    }

    // 1-second tick only while the routed session has a warm prompt cache countdown.
    function scheduleTick() {
        if (disposed) {
            return;
        }
        clockTimer = task.delay(1, () => {
            clockTimer = null;
            const s = Sessions.Routed();
            if (s && s.usageCreated) {
                const c = cacheClock(s.usageCreated, System.Now(), ttlMs);
                if (c && c.state === "warm") {
                    bump();
                } else if (c && c.state === "cold") {
                    // Fire once when transitioning to cold.
                    const leftMs = s.usageCreated + ttlMs - System.Now();
                    if (leftMs > -2500) {
                        bump();
                    }
                }
            }
            scheduleTick();
        });
    }

    Sessions.Changed.Connect(() => bump());
    Sessions.RoutedChanged.Connect(() => bump());
    Models.Changed.Connect(() => bump());
    Servers.Changed.Connect(() => bump());
    copilotLive.Changed.Connect(() => bump());
    scheduleTick();

    function getCopilot() {
        const api = copilotLive.Get();
        return api && api.state ? api.state : null;
    }

    function refreshCopilot() {
        const api = copilotLive.Get();
        if (api && typeof api.refresh === "function") {
            api.refresh();
        }
    }

    function openContext() {
        Layout.OpenPanel("context:main");
    }

    function toggleStatus() {
        Layout.TogglePanel("details");
    }

    function resolveModelInfo(providerId, modelId) {
        if (!providerId || !modelId) {
            return null;
        }
        return Models.Get(providerId, modelId);
    }

    function resolveSelectedModel(session) {
        const cm = Composer.Model();
        if (cm && cm.modelId) {
            return {
                name: cm.name || cm.modelId,
                variant: effort(cm.variant),
            };
        }
        if (session && session.modelId) {
            const info = resolveModelInfo(session.providerId, session.modelId);
            return {
                name: (info && info.modelName) || session.modelId,
                variant: effort(session.variant),
            };
        }
        return null;
    }

    function readBranch(directory, serverKey, now) {
        if (!directory) {
            return "";
        }
        const bucket = Math.floor(now / 15000);
        const path = `/api/vcs/branch?location%5Bdirectory%5D=${Server.EncodeUri(directory)}&limit=1`;
        const res = Server.Resource(path, `${serverKey || ""}:${directory}:${bucket}`, false, serverKey ? { server: serverKey } : undefined);
        const list = res && res.json && Array.isArray(res.json.data) ? res.json.data : null;
        return list && list.length > 0 && typeof list[0] === "string" ? list[0] : "";
    }

    function readSessionFull(session) {
        if (!session || !session.id) {
            return null;
        }
        const res = Server.Resource(
            `/api/session/${Server.EncodeUri(session.id)}`,
            `${session.id}:${session.version}:${session.messagesVersion}`,
            false,
            session.serverId ? { server: session.serverId } : undefined
        );
        return res && res.json && res.json.data ? res.json.data : null;
    }

    function findSubagents(session) {
        if (!session || !session.id) {
            return [];
        }
        const all = Sessions.List({ server: session.serverId || undefined });
        const ids = new Set([session.id]);
        const found = [];
        let grew = true;
        while (grew) {
            grew = false;
            for (let i = 0; i < all.length; i++) {
                const item = all[i];
                if (item && item.parentId && ids.has(item.parentId) && !ids.has(item.id)) {
                    ids.add(item.id);
                    found.push(item);
                    grew = true;
                }
            }
        }
        found.sort((a, b) => (a.created || 0) - (b.created || 0));
        return found;
    }

    function renderCopilotBarSeg(view, wide) {
        const q = getCopilot();
        if (!q || q.kind !== "ok") {
            const label = !q ? "…" : q.kind === "unlimited" ? "unlimited" : q.kind === "error" ? "unavailable" : "…";
            const tip = q && q.message ? `Copilot: ${q.message} (click for Status)` : "Copilot quota (click for Status)";
            return ui.row(
                SEG_BTN,
                { help: tip, helpSide: "top", onPress: view.Handler(toggleStatus) },
                [ui.text("Copilot", LABEL_XS), ui.text(label, VAL_XS, { color: "text-weak" })]
            );
        }
        const tone = usageTone(q.percent);
        const tip = `Copilot premium: ${thousands(q.used)} / ${thousands(q.total)} used, ${thousands(q.remaining)} left${
            q.reset ? `, resets ${q.reset}` : ""
        } (click for Status)`;
        const children = [
            ui.text("Copilot", LABEL_XS),
            meter(q.percent, tone, 42),
            ui.text(`${q.percent.toFixed(0)}%`, VAL_XS, { color: toneColor(tone) }),
        ];
        if (wide) {
            children.push(ui.text(`${thousands(q.used)}/${thousands(q.total)}`, VAL_XS, { color: "text-weak" }));
        }
        return ui.row(SEG_BTN, { help: tip, helpSide: "top", onPress: view.Handler(toggleStatus) }, children);
    }

    // ---- Bottom status bar (`window.bottom`) -------------------------------------------------
    ctx.AddSlot({
        id: "bar",
        at: "window.bottom",
        render: (view, props) => {
            changed.Version();
            copilotLive.Generation();
            const now = System.Now();
            const session = Sessions.Routed();
            const width = (props && props.width) || 1200;
            const compactBar = width < 960;
            const items = [];

            if (session) {
                const selected = resolveSelectedModel(session);
                if (selected) {
                    const modelKids = [ui.text(selected.name, MODEL_XS)];
                    if (selected.variant) {
                        modelKids.push(ui.text(selected.variant, LABEL_XS));
                    }
                    items.push(
                        ui.row(
                            SEG_BTN,
                            { help: "Model and effort (click for Status)", helpSide: "top", onPress: view.Handler(toggleStatus) },
                            modelKids
                        )
                    );
                }

                const usage = normalizeTokens(session.usage);
                if (usage) {
                    const used = contextTokens(usage);
                    const modelInfo = resolveModelInfo(
                        session.usageProviderId || session.providerId,
                        session.usageModelId || session.modelId
                    );
                    const limit = modelInfo && modelInfo.contextLimit ? modelInfo.contextLimit : 0;
                    const pct = limit > 0 ? (used / limit) * 100 : null;
                    const cTone = pct === null ? "muted" : usageTone(pct);
                    if (items.length > 0) items.push(sep());
                    const ctxKids = [ui.text("ctx", LABEL_XS)];
                    if (pct !== null && !compactBar) {
                        ctxKids.push(meter(pct, cTone, 42));
                    }
                    ctxKids.push(
                        ui.text(limit > 0 ? `${compact(used)}/${compact(limit)}` : compact(used), VAL_XS, {
                            color: toneColor(cTone),
                        })
                    );
                    items.push(
                        ui.row(
                            SEG_BTN,
                            {
                                help: "Context window used — click to open Context breakdown",
                                helpSide: "top",
                                onPress: view.Handler(openContext),
                            },
                            ctxKids
                        )
                    );
                }

                if (items.length > 0) items.push(sep());
                items.push(
                    ui.row(
                        SEG_BTN,
                        { help: "Session cost with sub-agents — click for Status", helpSide: "top", onPress: view.Handler(toggleStatus) },
                        [ui.text(usd(session.cost || 0), VAL_XS, { color: "text-weak" })]
                    )
                );

                const { current: hit, prev: prevHit } = recordHit(session);
                const trend =
                    hit !== null && prevHit !== null ? (hit > prevHit + 0.5 ? " ↑" : hit < prevHit - 0.5 ? " ↓" : "") : "";
                const hTone = hitTone(hit);
                items.push(sep());
                items.push(
                    ui.row(
                        SEG_BTN,
                        {
                            help: "Last-step cache hit rate — click to open Context breakdown",
                            helpSide: "top",
                            onPress: view.Handler(openContext),
                        },
                        [
                            ui.text("hit", LABEL_XS),
                            ui.text(hit === null ? "–" : `${hit.toFixed(0)}%${trend}`, VAL_XS, { color: toneColor(hTone) }),
                        ]
                    )
                );

                if (usage && !compactBar) {
                    items.push(sep());
                    items.push(
                        ui.row(
                            SEG_BTN,
                            {
                                help: "Last step: cache read · cache write · uncached input · output (click for Status)",
                                helpSide: "top",
                                onPress: view.Handler(toggleStatus),
                            },
                            [
                                ui.text(`R ${compact(usage.cache.read)}`, VAL_XS, { color: "status-success" }),
                                ui.text(`W ${compact(usage.cache.write)}`, VAL_XS, { color: "status-warning" }),
                                ui.text(`in ${compact(usage.input)}`, VAL_XS, { color: "text-weak" }),
                                ui.text(`out ${compact(usage.output + usage.reasoning)}`, VAL_XS, { color: "text-weak" }),
                            ]
                        )
                    );
                }

                const lastCacheMs =
                    usage && usage.cache.read + usage.cache.write > 0 && session.usageCreated ? session.usageCreated : undefined;
                const cc = cacheClock(lastCacheMs, now, ttlMs);
                if (cc) {
                    items.push(sep());
                    items.push(
                        ui.row(
                            SEG_BTN,
                            {
                                help: "Prompt cache: estimated time left before TTL expires (click for Status)",
                                helpSide: "top",
                                onPress: view.Handler(toggleStatus),
                            },
                            [
                                ui.text("cache", LABEL_XS),
                                ui.text(cc.state === "warm" ? `hot ${clock(cc.leftMs)}` : "cold", VAL_XS, {
                                    color: toneColor(cc.tone),
                                }),
                            ]
                        )
                    );
                }

                items.push(sep());
            }

            items.push(renderCopilotBarSeg(view, !compactBar));

            const dir = (session && session.directory) || (props && props.directory) || "";
            const srvKey = (session && session.serverId) || (props && props.server) || Servers.Current() || "";
            if (dir) {
                const branch = readBranch(dir, srvKey, now);
                items.push(ui.spacer());
                items.push(ui.row(SEG_STATIC, { help: dir, helpSide: "top" }, [ui.text(tildify(dir), DIR_TXT)]));
                if (branch) {
                    items.push(sep());
                    items.push(
                        ui.row(SEG_STATIC, { help: `Git branch: ${branch}`, helpSide: "top" }, [
                            ui.text("⎇", LABEL_XS),
                            ui.text(branch, BRANCH_TXT),
                        ])
                    );
                }
            }

            return ui.col(BAR_WRAP, [ui.divider({ color: "border-weak" }), ui.row(BAR_ROW, items)]);
        },
    });

    // ---- Side-region Status panel ------------------------------------------------------------
    ctx.AddPanel({
        id: "details",
        title: "Status",
        description: "Copilot quota, prompt cache TTL, cost, and sub-agents",
        icon: "status",
        render: (view, props) => {
            changed.Version();
            copilotLive.Generation();
            const now = System.Now();
            const session = (props && props.sessionId ? Sessions.Get(props.sessionId, props.server) : null) || Sessions.Routed();
            const full = readSessionFull(session);
            const children = findSubagents(session);
            const q = getCopilot();

            const sections = [];

            // Header actions linking directly to Context + Copilot refresh.
            sections.push(
                ui.row({ w: "full", gap: 8, align: "center", justify: "between" }, [
                    ui.button({
                        text: "Open Context",
                        size: "small",
                        variant: "outline",
                        onPress: view.Handler(openContext),
                    }),
                    ui.button({
                        text: "Refresh Copilot",
                        size: "small",
                        variant: "ghost",
                        onPress: view.Handler(refreshCopilot),
                    }),
                ])
            );

            // 1. Last step
            const usage = session ? normalizeTokens(session.usage) : undefined;
            const selected = resolveSelectedModel(session);
            const lastStepRows = [ui.text("Last step", SEC_HDR)];
            if (usage) {
                const used = contextTokens(usage);
                const modelInfo = resolveModelInfo(
                    (session && (session.usageProviderId || session.providerId)) || "",
                    (session && (session.usageModelId || session.modelId)) || ""
                );
                const limit = modelInfo && modelInfo.contextLimit ? modelInfo.contextLimit : 0;
                const pct = limit > 0 ? (used / limit) * 100 : null;
                const hit = hitPercent(usage);
                const lastCacheMs =
                    usage.cache.read + usage.cache.write > 0 && session && session.usageCreated
                        ? session.usageCreated
                        : undefined;
                const cc = cacheClock(lastCacheMs, now, ttlMs);

                lastStepRows.push(
                    kvRow(
                        "Model",
                        selected ? `${selected.name}${selected.variant ? ` · ${selected.variant}` : ""}` : "–"
                    ),
                    kvRow(
                        "Context",
                        limit > 0
                            ? `${thousands(used)} / ${thousands(limit)} (${pct.toFixed(0)}%)`
                            : thousands(used),
                        pct === null ? undefined : usageTone(pct)
                    ),
                    kvRow("Cache hit", hit === null ? "–" : `${hit.toFixed(1)}%`, hitTone(hit)),
                    kvRow("Cache read", thousands(usage.cache.read), "success"),
                    kvRow("Cache write", thousands(usage.cache.write), "warning"),
                    kvRow("Uncached input", thousands(usage.input)),
                    kvRow("Output", thousands(usage.output)),
                    kvRow("Reasoning", thousands(usage.reasoning)),
                    kvRow(
                        "Prompt cache",
                        cc ? (cc.state === "warm" ? `hot, ${clock(cc.leftMs)} left` : "cold") : "–",
                        cc ? cc.tone : undefined
                    )
                );
            } else {
                lastStepRows.push(ui.text("No step yet", ROW_KEY));
            }
            sections.push(ui.col(CARD, lastStepRows));

            // 2. Session totals
            const sessRows = [ui.text("Session", SEC_HDR)];
            if (full && full.tokens) {
                const tok = normalizeTokens(full.tokens);
                const sHit = hitPercent(tok);
                const created = full.time && full.time.created ? full.time.created : session ? session.created || 0 : 0;
                const endMs =
                    (full.time && (full.time.idle || full.time.updated)) || (session && session.updated) || now;
                const ownCost = typeof full.cost === "number" ? full.cost : 0;
                const totalCost = session && typeof session.cost === "number" ? session.cost : ownCost;
                sessRows.push(
                    kvRow("Duration", created ? duration(endMs - created) : "–"),
                    kvRow("Cache hit", sHit === null ? "–" : `${sHit.toFixed(1)}%`, hitTone(sHit)),
                    kvRow("Tokens", thousands(totalTokens(tok))),
                    kvRow("Cache read", thousands(tok.cache.read), "success"),
                    kvRow("Cache write", thousands(tok.cache.write), "warning"),
                    kvRow("Uncached input", thousands(tok.input)),
                    kvRow("Output", thousands(tok.output + tok.reasoning)),
                    kvRow("Cost, this session", usd(ownCost)),
                    kvRow("Cost, with sub-agents", usd(totalCost))
                );
            } else if (session) {
                const dur = session.created ? duration((session.updated || now) - session.created) : "–";
                sessRows.push(
                    kvRow("Duration", dur),
                    kvRow("Cost, with sub-agents", usd(session.cost || 0))
                );
            } else {
                sessRows.push(ui.text("–", ROW_KEY));
            }
            sections.push(ui.col(CARD, sessRows));

            // 3. Sub-agents
            const subRows = [ui.text(`Sub-agents (${children.length})`, SEC_HDR)];
            if (children.length === 0) {
                subRows.push(ui.text("None in this session", ROW_KEY));
            } else {
                for (let i = 0; i < children.length; i++) {
                    const child = children[i];
                    const cFull = readSessionFull(child);
                    const cTok = normalizeTokens((cFull && cFull.tokens) || child.usage);
                    const cHit = hitPercent(cTok);
                    const cModel = resolveModelInfo(child.providerId, child.modelId);
                    const cModelName = (cModel && cModel.modelName) || child.modelId || "–";
                    const cVar = effort(child.variant);
                    const nested = session && child.parentId !== session.id ? " (nested)" : "";
                    const cStart = (cFull && cFull.time && cFull.time.created) || child.created || 0;
                    const cEnd = (cFull && cFull.time && (cFull.time.idle || cFull.time.updated)) || child.updated || now;
                    const cCost = cFull && typeof cFull.cost === "number" ? cFull.cost : child.cost || 0;
                    subRows.push(
                        ui.col(SUB_CARD, { key: child.id }, [
                            ui.row(ROW_LINE, [
                                ui.text(`${child.agent || "agent"}${nested}`, {
                                    size: 12,
                                    weight: "medium",
                                    color: "text-strong",
                                    noWrap: true,
                                }),
                                ui.text(`${usd(cCost)}${child.busy ? " ●" : ""}`, {
                                    size: 11,
                                    mono: true,
                                    color: child.busy ? "status-warning" : "text-base",
                                    noWrap: true,
                                }),
                            ]),
                            ui.text(`${cModelName}${cVar ? ` · ${cVar}` : ""}`, {
                                size: 11,
                                color: "text-weak",
                                truncate: true,
                            }),
                            ui.row(ROW_LINE, [
                                ui.text(cTok ? `${compact(totalTokens(cTok))} tok` : "–", VAL_XS, { color: "text-weak" }),
                                ui.text(cHit === null ? "hit –" : `hit ${cHit.toFixed(0)}%`, VAL_XS, {
                                    color: toneColor(hitTone(cHit)),
                                }),
                                ui.text(cStart ? duration(cEnd - cStart) : "–", VAL_XS, { color: "text-weak" }),
                            ]),
                        ])
                    );
                }
            }
            sections.push(ui.col(CARD, subRows));

            // 4. Copilot quota
            const copRows = [ui.text("Copilot", SEC_HDR)];
            if (q && q.kind === "ok") {
                const qTone = usageTone(q.percent);
                copRows.push(
                    meter(q.percent, qTone, Math.max(120, Math.min(280, (props.width || 300) - 56))),
                    kvRow("Used", `${thousands(q.used)} (${q.percent.toFixed(1)}%)`, qTone),
                    kvRow("Left", thousands(q.remaining)),
                    kvRow("Quota", thousands(q.total)),
                    kvRow("Resets", q.reset || "–"),
                    kvRow("Read at", formatTimeOfDay(q.updated))
                );
            } else {
                copRows.push(
                    ui.text((q && (q.message || q.kind)) || "Loading…", ROW_KEY)
                );
            }
            sections.push(ui.col(CARD, copRows));

            return ui.col(PANEL_SCROLL, sections);
        },
    });

    ctx.AddCommand({
        id: "toggle",
        title: "Status: Toggle details panel",
        description: "Show or hide the OpenCode Status side panel.",
        group: "Status",
        run: () => toggleStatus(),
    });

    ctx.AddCommand({
        id: "refresh-copilot",
        title: "Status: Refresh Copilot quota",
        description: "Fetch the latest GitHub Copilot premium-request quota.",
        group: "Status",
        run: () => refreshCopilot(),
    });

    ctx.Disposing.Connect(() => {
        disposed = true;
        if (clockTimer != null) {
            task.cancel(clockTimer);
            clockTimer = null;
        }
    });
});
