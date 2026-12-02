# scripts

| Script | Provides | Call | Requires |
|---|---|---|---|
| `install-desktop.sh` | Builds the plugin, installs it into OpenCode Desktop on Windows, and checks that the app reports it active | `sh scripts/install-desktop.sh` (`--check` only checks) | WSL, `bun`, `python3`, WSL interop (`cmd.exe`, `wslpath`), OpenCode Desktop running |
