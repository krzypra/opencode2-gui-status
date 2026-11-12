# AGENTS.md

Domain rules for `opencode-status`. The global codex applies; this file does not restate it.

- This is an OpenCode Desktop GUI plugin (`./gui-experimental`). Use only the documented API:
  <https://opencode.ai/docs/build/plugins/gui/>. Read the types in `node_modules/@opencode/plugin/dist/gui/`
  before you use a host API.
- OpenCode Desktop loads GUI plugins from its Windows server. That server reads only
  `%USERPROFILE%\.config\opencode\opencode.json`, not the WSL config. Install with `scripts/install-desktop.sh`.
- Keep arithmetic in `src/metrics.ts`, without host APIs, and test it in `test/`.
- Read session numbers from the server data (`session.server.data`), not from the OpenCode database.
- Scope every CSS selector under `.oc-status-bar` or `.oc-status-details`. Use the app's `--v2-*` theme
  variables for colors, so the bar follows the theme.
- Keep `package.json` `version`, `VERSION`, and `CHANGELOG.md` in step.
- Before you commit: `bun run check && bun test && bun run build`.
