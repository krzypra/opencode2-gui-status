// App half of OpenCode Status (Rune GUI plugin): runs once per Desktop process.
// Reads the GitHub Copilot monthly premium-request quota every 5 minutes (and on demand)
// using the `token` option or `gh auth token` (via `wsl.exe` on Windows), and shares it
// with every window half through the `opencode-status` contract.

const plugin = require("@opencode/plugin");

const REFRESH_SECONDS = 5 * 60;
const QUOTA_URL = "https://api.github.com/copilot_internal/user";

function emptyState() {
    return {
        kind: "loading",
        used: 0,
        total: 0,
        remaining: 0,
        percent: 0,
        reset: "",
        message: "",
        updated: 0,
    };
}

module.exports = plugin.defineApp((ctx) => {
    const Process = ctx.GetService("Process");
    const Http = ctx.GetService("Http");
    const Contracts = ctx.GetService("Contracts");
    const App = ctx.GetService("App");
    const System = ctx.GetService("System");

    const options = (typeof App.PluginOptions === "function" ? App.PluginOptions() : null) || ctx.options || {};
    function opt(key) {
        const v = options[key];
        return typeof v === "string" ? v.trim() : "";
    }

    let state = emptyState();
    let inFlight = false;
    let disposed = false;
    let timer = null;
    let provided = null;

    function publish() {
        provided = Contracts.Provide("opencode-status", {
            state: { ...state },
            refresh,
        });
    }

    async function readToken() {
        const given = opt("token");
        if (given) {
            return given;
        }
        const distro = opt("distro");
        const isWindows = App.Platform === "windows";
        const spec = isWindows
            ? {
                  program: "wsl.exe",
                  args: distro ? ["-d", distro, "--exec", "gh", "auth", "token"] : ["--exec", "gh", "auth", "token"],
                  timeout: 15,
                  env: { WSL_UTF8: "1" },
              }
            : {
                  program: "gh",
                  args: ["auth", "token"],
                  timeout: 15,
              };
        const out = await Process.RunAsync(spec);
        if (out && out.ok) {
            const value = String(out.stdout || "").trim();
            if (value) {
                return value;
            }
        }
        const detail =
            (out && out.error) ||
            (out && out.timedOut ? "gh auth token timed out" : "") ||
            (out && String(out.stderr || "").trim()) ||
            "gh auth token gave no token";
        throw new Error(detail);
    }

    async function readQuota() {
        const tok = await readToken();
        const response = await Http.FetchAsync({
            url: QUOTA_URL,
            method: "GET",
            headers: {
                Authorization: `token ${tok}`,
                Accept: "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
            },
            timeout: 15,
        });
        if (!response.ok) {
            const detail = response.error || `GitHub answered ${response.status}`;
            return { ...state, kind: "error", message: detail, updated: System.Now() };
        }
        const data = response.json || (response.text ? JSON.parse(response.text) : null);
        const quota =
            data && data.quota_snapshots && data.quota_snapshots.premium_interactions
                ? data.quota_snapshots.premium_interactions
                : null;
        if (!quota) {
            return { ...state, kind: "error", message: "no premium quota in the answer", updated: System.Now() };
        }
        if (quota.unlimited) {
            return { ...emptyState(), kind: "unlimited", updated: System.Now() };
        }
        const remaining =
            typeof quota.remaining === "number"
                ? quota.remaining
                : typeof quota.quota_remaining === "number"
                  ? quota.quota_remaining
                  : 0;
        const total = typeof quota.entitlement === "number" ? quota.entitlement : 0;
        const percentRemaining = typeof quota.percent_remaining === "number" ? quota.percent_remaining : 0;
        return {
            kind: "ok",
            used: Math.max(0, total - remaining),
            total,
            remaining,
            percent: Math.max(0, Math.min(100, 100 - percentRemaining)),
            reset: typeof data.quota_reset_date === "string" ? data.quota_reset_date : "",
            message: "",
            updated: System.Now(),
        };
    }

    function refresh() {
        if (inFlight || disposed) {
            return;
        }
        inFlight = true;
        task.spawn(async () => {
            try {
                const next = await readQuota();
                if (!disposed) {
                    state = next;
                    publish();
                }
            } catch (error) {
                if (!disposed) {
                    const msg = error && error.message ? error.message : String(error);
                    state = { ...state, kind: "error", message: msg, updated: System.Now() };
                    publish();
                }
            } finally {
                inFlight = false;
            }
        });
    }

    function scheduleNext() {
        if (disposed) {
            return;
        }
        timer = task.delay(REFRESH_SECONDS, () => {
            timer = null;
            refresh();
            scheduleNext();
        });
    }

    publish();
    refresh();
    scheduleNext();

    ctx.Disposing.Connect(() => {
        disposed = true;
        if (timer != null) {
            task.cancel(timer);
            timer = null;
        }
        if (provided) {
            provided.Withdraw();
            provided = null;
        }
    });
});
