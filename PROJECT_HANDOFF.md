# PROJECT_HANDOFF.md

**Written:** 2026-12-17. Trust the commands in §9 over this file.

## 1. What this is

An OpenCode Desktop GUI plugin (Rune Psychoscript `gui/plugin.toml`). It adds a status bar at the bottom of the
window (model and effort, context window, cost, cache hit rate, last-step token counts, prompt cache time to live,
Copilot quota, working directory, and Git branch) and a **Status** tab in the side region.
**Profile:** `tool`

## 2. Where things stand (2026-12-17)

- Version 0.6.0. Migrated from legacy Electron `.cjs` to Rune Psychoscript (`gui/plugin.toml`, `gui/app.js`,
  `gui/init.js`, `gui/metrics.js`).
- Unit tests pass (8 pass, 0 fail). OpenCode Desktop 2.6.0+ loads the plugin (`state: active`, `features.gui: true`).
- Clicking `ctx` or `hit` opens the built-in **Context** tab (`context:main`). Clicking other segments toggles the
  **Status** tab.
- Not done: per-provider prompt cache time to live.

## 3. Next actions

1. Collect visual feedback on the Rune status bar and **Status** tab, and refine `gui/init.js` if needed.
2. Verify Copilot quota display after approving `process` and `network` capabilities in **Settings → Extensions → Plugins**.

## 4. Open decisions

- Which extra segments or lines the status bar needs. Waiting on the user.

## 5. Repo and data relationships

- Carry: this repository, `https://github.com/krzypra/opencode2-gui-status` (public), branch `main`.
- Address: OpenCode Desktop on Windows, config `%USERPROFILE%\.config\opencode\opencode.json`, installed copy
  `%USERPROFILE%\.local\share\opencode-status`. GitHub token from `gh auth token` in WSL.
- Never: `node_modules/`, `dist/` (see `.gitignore`).

## 6. Documentation map

| Document | Freshness | Trust |
|---|---|---|
| `README.md` | 2026-12-17 | Current for 0.6.0 |
| `AGENTS.md` | 2026-12-17 | Current |
| `CHANGELOG.md` | 2026-12-17 | Current |
| `scripts/README.md` | 2026-12-02 | Current |
| `use-cases.md` | 2026-12-02 | Current |
| GUI plugin docs, <https://opencode.ai/docs/build/plugins/gui/> | 2026-12-17 | Source of truth; the API is experimental |

## 7. What was fixed during this handoff pass

- Migrated the plugin to OpenCode Desktop 2.6.0+ Rune Psychoscript (`gui/plugin.toml`), removed the Electron build
  toolchain, and updated `scripts/install-desktop.sh` and docs.

## 8. Glossary

| Term | Meaning | Do not use |
|---|---|---|
| status bar | the strip in the `window.bottom` slot | footer |
| Status tab | the side-region panel tab that the plugin adds | sidebar |
| step | one assistant message with token counts | turn, call |
| cache hit rate | cache reads over cache reads, cache writes and uncached input | hit ratio |
| Copilot quota | the monthly GitHub Copilot premium requests | credits |

## 9. Sanity-check commands

```sh
node --check gui/*.js && bun test
sh scripts/install-desktop.sh --check
```

The second command must print `opencode-status: active:gui=True`.
