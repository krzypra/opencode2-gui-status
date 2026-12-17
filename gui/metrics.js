// Pure metrics over token counts. No host APIs here, so unit tests run directly under bun/node.

function normalizeTokens(raw) {
    if (!raw || typeof raw !== "object") {
        return undefined;
    }
    const read =
        raw.cache && typeof raw.cache.read === "number"
            ? raw.cache.read
            : typeof raw.cacheRead === "number"
              ? raw.cacheRead
              : 0;
    const write =
        raw.cache && typeof raw.cache.write === "number"
            ? raw.cache.write
            : typeof raw.cacheWrite === "number"
              ? raw.cacheWrite
              : 0;
    return {
        input: typeof raw.input === "number" ? raw.input : 0,
        output: typeof raw.output === "number" ? raw.output : 0,
        reasoning: typeof raw.reasoning === "number" ? raw.reasoning : 0,
        cache: { read, write },
    };
}

// Cache hit rate in percent: cache reads over cache reads, cache writes, and uncached input.
function hitPercent(raw) {
    const tokens = normalizeTokens(raw);
    if (!tokens) {
        return null;
    }
    const denom = tokens.cache.read + tokens.cache.write + tokens.input;
    return denom > 0 ? (tokens.cache.read / denom) * 100 : null;
}

// Effort label of a model variant.
function effort(variant) {
    if (!variant) {
        return undefined;
    }
    return variant === "default" ? "provider default" : variant;
}

// Tokens that fill the context window after a step: whole prompt plus what it wrote.
function contextTokens(raw) {
    const tokens = normalizeTokens(raw);
    if (!tokens) {
        return 0;
    }
    return tokens.input + tokens.cache.read + tokens.cache.write + tokens.output + tokens.reasoning;
}

function hitTone(percent) {
    if (percent === null || percent === undefined) {
        return "muted";
    }
    if (percent >= 85) {
        return "success";
    }
    if (percent >= 70) {
        return "warning";
    }
    return "danger";
}

// Higher usage percent maps to a hotter color.
function usageTone(percent) {
    if (percent >= 80) {
        return "danger";
    }
    if (percent >= 50) {
        return "warning";
    }
    return "success";
}

// Remaining lifetime of the prompt cache after the last step that read or wrote it.
function cacheClock(lastActivity, now, ttlMs) {
    if (lastActivity === undefined || lastActivity === null) {
        return undefined;
    }
    const leftMs = lastActivity + ttlMs - now;
    if (leftMs <= 0) {
        return { state: "cold", leftMs: 0, tone: "danger" };
    }
    return { state: "warm", leftMs, tone: leftMs > ttlMs / 2 ? "success" : "warning" };
}

function trim(n) {
    return Math.abs(n) >= 10 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, "");
}

// 950 -> "950", 1234 -> "1.2k", 42000 -> "42k", 1500000 -> "1.5M".
function compact(n) {
    const abs = Math.abs(n);
    if (abs < 1000) {
        return String(Math.round(n));
    }
    if (abs < 1000000) {
        return `${trim(n / 1000)}k`;
    }
    return `${trim(n / 1000000)}M`;
}

// 192000 ms -> "3:12".
function clock(ms) {
    const total = Math.ceil(ms / 1000);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function thousands(n) {
    const rounded = Math.round(n);
    const sign = rounded < 0 ? "-" : "";
    const digits = String(Math.abs(rounded));
    return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function usd(n) {
    const val = typeof n === "number" && Number.isFinite(n) ? n : 0;
    return val >= 1 ? `$${val.toFixed(2)}` : `$${val.toFixed(3)}`;
}

// "/home/kpra/projects/x" -> "~/projects/x"; "C:\Users\kpra\x" -> "~\x".
function tildify(path) {
    return String(path || "")
        .replace(/^\/home\/[^/]+(?=\/|$)/, "~")
        .replace(/^\/root(?=\/|$)/, "~")
        .replace(/^[A-Za-z]:\\Users\\[^\\]+(?=\\|$)/, "~");
}

// 75000 ms -> "1m 15s", 3700000 -> "1h 1m".
function duration(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) {
        return `${s}s`;
    }
    const m = Math.floor(s / 60);
    if (m < 60) {
        return `${m}m ${s % 60}s`;
    }
    return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function totalTokens(raw) {
    return contextTokens(raw);
}

function formatTimeOfDay(ms) {
    if (!ms) {
        return "–";
    }
    const d = new Date(ms);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
}

module.exports = {
    normalizeTokens,
    hitPercent,
    effort,
    contextTokens,
    hitTone,
    usageTone,
    cacheClock,
    compact,
    clock,
    thousands,
    usd,
    tildify,
    duration,
    totalTokens,
    formatTimeOfDay,
};
