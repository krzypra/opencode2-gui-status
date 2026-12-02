# PROJECT_HANDOFF.md

**Written:** 2026-12-02. Trust the commands in §9 over this file.

## 1. What this is

An OpenCode Desktop GUI plugin. It adds a status bar at the bottom of the window (Copilot quota, cache hit
rate, context use, tokens, prompt cache time to live, cost) and a **Status** tab in the side region.
**Profile:** `tool`

## 2. Where things stand (2026-11-12)

- Version 0.5.0. The plugin builds, the tests pass, and the Windows server of OpenCode Desktop 2.2.7 loads it
  (`state: active`).
- Not done: the user did not yet confirm the look of the bar and the panel. Not tested: the Copilot quota
  read through `gh auth token` in WSL, from the Windows main process.
- Not done: more lines in the bar, per-provider cache time to live.

## 3. Next actions

1. Get the user's feedback on the bar and the panel, and change `src/window.tsx` and `src/status.css`.
2. If the Copilot segment shows "unavailable", read its tooltip, and fix the token path in `src/main.ts`.
3. Check the Sub-agents table against the server: `opencode api get /api/session/<id>`.

## 4. Open decisions

- Which more lines or segments the bar gets. Waiting on the user.

## 5. Repo and data relationships

- Carry: this repository, `https://github.com/krzypra/opencode2-gui-status` (public), branch `main`.
- Address: OpenCode Desktop on Windows, config `%USERPROFILE%\.config\opencode\opencode.json`, installed copy
  `%USERPROFILE%\.local\share\opencode-status`. GitHub token from `gh auth token` in WSL.
- Never: `node_modules/`, `dist/` (see `.gitignore`).

## 6. Documentation map

| Document | Freshness | Trust |
|---|---|---|
| `README.md` | 2026-12-02 | Current for 0.5.0 |
| `AGENTS.md` | 2026-12-02 | Current |
| `CHANGELOG.md` | 2026-12-02 | Current |
| `scripts/README.md` | 2026-12-02 | Current |
| `use-cases.md` | 2026-12-02 | Current |
| GUI plugin docs, <https://opencode.ai/docs/build/plugins/gui/> | 2026-12-02 | Source of truth; the API is experimental |

## 7. What was fixed during this handoff pass

Nothing. This is the first version.

## 8. Glossary

| Term | Meaning | Do not use |
|---|---|---|
| status bar | the strip in the `window.bottom` slot | footer |
| Status tab | the side-region panel tab that the plugin adds | sidebar |
| step | one assistant message with token counts | turn, call |
| cache hit rate | cache reads over cache reads, cache writes and uncached input | hit ratio |
| Copilot quota | the monthly GitHub Copilot premium requests | credits |

## 9. Sanity-check commands

```
bun install && bun run check && bun test && bun run build
sh scripts/install-desktop.sh
cd /mnt/c && "/mnt/c/Users/kpra/AppData/Roaming/ai.opencode.desktop/cli/2.2.7-x64/opencode-cli.exe" api get /api/plugin
```

The last command must list `opencode-status` with `"state": {"status": "active"}`. The CLI path changes with
the app version. Trust the live check over this file.
