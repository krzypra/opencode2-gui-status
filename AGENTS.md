# AGENTS.md

Domain rules for `opencode-status`. The global codex applies; this file does not restate it.

- This is an OpenCode Desktop GUI plugin (`./gui-experimental`, Rune Psychoscript `gui/plugin.toml`). Use only
  the documented API: <https://opencode.ai/docs/build/plugins/gui/>.
- OpenCode Desktop loads GUI plugins from its Windows server. That server reads only
  `%USERPROFILE%\.config\opencode\opencode.json`, not the WSL config. Install with `scripts/install-desktop.sh`.
- Keep arithmetic in `gui/metrics.js`, without host APIs, and test it in `test/`.
- Read session numbers from the Rune host services (`Sessions`, `Models`, `Server.Resource`), not from the
  OpenCode database.
- Use Rune semantic color tokens (`status-success`, `status-warning`, `status-danger`, `bg-strong`, `surface-1`,
  `text-weak`) so the bar follows the theme.
- Keep `package.json` `version`, `VERSION`, and `CHANGELOG.md` in step.
- Before you commit: `node --check gui/*.js && bun test`.
