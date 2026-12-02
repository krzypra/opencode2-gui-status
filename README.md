# opencode2-gui-status

An OpenCode 2 GUI plugin (OpenCode Desktop). The plugin ID is `opencode-status`.


A status bar for OpenCode Desktop. It shows, at the bottom of the window:

```
Claude Opus 5.5 high │ ctx ▮▯▯ 42k/200k │ $0.310 │ hit 87% ↑ │ R 38k W 2k in 1.2k out 1.1k │ cache hot 3:12 │ Copilot ▮▮▯▯ 36% 4,662/13,000
```

- **Model and effort** of the next prompt, as the model picker shows them. `provider default` means that
  OpenCode sends no effort setting, so the provider's own default applies. No client knows that value.
- **ctx**: the context window that the last step used, against the model limit.
- **$**: the session cost, with sub-agents.
- **hit**: cache hit rate of the last step, the part of the whole prompt read from the cache (reads over reads,
  writes and uncached input), with the trend against the step before.
  Green from 85 %, yellow from 70 %, then red.
- **R / W / in / out**: the last step's cache reads, cache writes, uncached input, and output.
- **cache**: `hot` and the time that the prompt cache still lives, counted from the last step that read or
  wrote it, or `cold`. The time to live is assumed (5 minutes, option `cacheTtlMinutes`).
- **Copilot**: GitHub Copilot premium requests used this month. Green under 50 %, yellow under 80 %, then red.

The segments are left-aligned, in this order. The working directory of the session and its branch are right-aligned. The bar shows the session that is open. A click on the bar
opens the **Status** tab in the side region, with the full numbers for the last step, the session, each sub-agent, and the Copilot quota. The tab keeps the width of the side region.

## Install

OpenCode Desktop on Windows, with this clone in WSL:

```
sh scripts/install-desktop.sh
```

The script builds the plugin, copies it to `%USERPROFILE%\.local\share\opencode-status`, and adds that folder
to `%USERPROFILE%\.config\opencode\opencode.json`. OpenCode Desktop loads GUI plugins only from that Windows
config. Run the script again after a change: the app reloads the plugin.

## Options

Put options in the plugin entry in the Windows config, as `{"package": "…", "options": {…}}`:

| Option | Default | Meaning |
|---|---|---|
| `token` | — | GitHub token for the Copilot quota |
| `distro` | default WSL distribution | where `gh auth token` runs when no token is given |
| `cacheTtlMinutes` | `5` | the time to live of the prompt cache |

The token comes from `token`, else `GH_TOKEN` or `GITHUB_TOKEN` on Windows, else `gh auth token` in WSL.

## Develop

```
bun install
bun run check     # types
bun test          # metrics
bun run build     # dist/gui-experimental.cjs
```

`src/metrics.ts` holds the arithmetic and has tests. `src/window.tsx` is the bar and the panel. `src/main.ts`
runs in the Electron main process and reads the Copilot quota. The GUI plugin API is experimental:
<https://opencode.ai/docs/build/plugins/gui/>.
