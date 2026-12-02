# Use cases

## UC-01 Install or update the plugin

| Field | Value |
|---|---|
| Provides | The status bar and the Status tab in OpenCode Desktop on Windows |
| Call | `sh scripts/install-desktop.sh` in WSL, from a clone of this repository |
| Returns | Exit code 0 and the line `OK: the plugin is active.`; exit code 1 and a `FAIL:` line otherwise |
| Requires | OpenCode Desktop 2.3+ running on Windows; WSL with `git`, `python3`, `bun`; optional `gh` for the Copilot quota |

## UC-02 Check an install

| Field | Value |
|---|---|
| Provides | Confirmation that OpenCode Desktop loads the plugin |
| Call | `sh scripts/install-desktop.sh --check` |
| Returns | `opencode-status: active` and exit code 0, or a `FAIL:` line and exit code 1 |
| Requires | OpenCode Desktop running on Windows |
