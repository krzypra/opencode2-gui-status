# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [0.6.0] - 2026-12-17

### Changed

- Migrated the GUI plugin from the legacy Electron `.cjs` bundle to OpenCode Desktop 2.6.0+ Rune Psychoscript
  (`gui/plugin.toml`, `gui/app.js`, `gui/init.js`, `gui/metrics.js`). No build step is required.
- Clicking `ctx` or `hit` on the status bar opens the built-in **Context** panel (`context:main`). The **Status**
  panel also adds **Open Context** and **Refresh Copilot** buttons.
- Removed the legacy Electron `src/` files, `vite.config.ts`, and `tsconfig.json`.

### Added

- One install command for colleagues and a prompt for an agent install, in the README.
- `scripts/install-desktop.sh` checks the requirements and verifies that OpenCode Desktop reports the plugin
  `active` with `gui: true`. `--check` runs only that check.
- `use-cases.md`.

### Changed

- The repository is public on GitHub as `krzypra/opencode2-gui-status`. The plugin ID stays `opencode-status`.

## [0.5.0] - 2026-11-12

### Changed

- Cache hit rate counts cache writes in the prompt: reads over reads, writes and uncached input. Before, a
  step that wrote most of its prompt to the cache showed 100 %.
- The `default` variant shows as `provider default`: OpenCode sends no effort setting for it, and the
  message does not record the value that the provider used.

## [0.4.0] - 2026-11-12

### Added

- The session's working directory in the bar, right-aligned before the branch, with `~` for the home folder.
- **Sub-agents** in the Status tab: one row per sub-agent session at every level, with agent, model and effort,
  session ID, tokens, cache hit rate, duration, a running mark, and cost.
- Session duration, total tokens, and the cost of the session alone and with sub-agents.

### Changed

- The Status tab shows its numbers in a narrower block, labels on the left and values next to them.
  The order is: last step, session, sub-agents, Copilot.

## [0.3.0] - 2026-11-12

### Added

- The branch of the session's directory, right-aligned at the end of the bar.

### Fixed

- `scripts/install-desktop.sh` wakes the Windows server before it copies the bundle. An idle server stops
  watching plugin files, and then the app did not reload the plugin.

## [0.2.0] - 2026-11-12

### Changed

- Bar order: model and effort, context, cost, cache hit rate, tokens, prompt cache, Copilot quota. All
  segments are left-aligned.
- The cost always shows, also when it is 0.
- The Status tab keeps the width of the side region. It no longer sets its own width.

## [0.1.0] - 2026-11-12

### Added

- Status bar in the `window.bottom` slot of OpenCode Desktop: Copilot quota, cache hit rate with trend,
  context use, last-step tokens, prompt cache time to live, and session cost.
- **Status** tab in the side region with the full numbers. A click on the bar opens and closes it.
- Copilot quota read in the main process every 5 minutes, with the token of `gh` in WSL.
- `scripts/install-desktop.sh`: build and install into the Windows config.
