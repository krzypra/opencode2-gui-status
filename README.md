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

The segments are left-aligned, in this order. The working directory of the session and its branch are right-aligned. The bar shows the session that is open. Clicking **ctx** or **hit** opens the built-in **Context** tab. Clicking any other segment opens the **Status** tab in the side region, with the full numbers for the last step, the session, each sub-agent, and the Copilot quota.

## Install

### Requirements

- Windows with **OpenCode Desktop 2.6.0 or later** (Rune), open when you install.
- **WSL** (Ubuntu or another distribution) with `git` and `python3`. (`bun` is needed only to run unit tests.)
- [`gh`](https://cli.github.com) in WSL, signed in (`gh auth login`) to a GitHub account with Copilot. The plugin
  installs without it, but then the Copilot segment shows "unavailable".

### Command

Run this in a WSL terminal:

```sh
git clone https://github.com/krzypra/opencode2-gui-status ~/.local/share/opencode2-gui-status && sh ~/.local/share/opencode2-gui-status/scripts/install-desktop.sh
```

The output must report `opencode-status: active:gui=True`. Approve the `process` and `network` capabilities in
**Settings → Extensions → Plugins** if prompted. The status bar then shows at the bottom of the OpenCode Desktop window.

To update:

```sh
git -C ~/.local/share/opencode2-gui-status pull && sh ~/.local/share/opencode2-gui-status/scripts/install-desktop.sh
```

To check an install: `sh ~/.local/share/opencode2-gui-status/scripts/install-desktop.sh --check`.

### Install with an agent

Tell your agent (OpenCode in WSL, or any coding agent with a WSL shell):

> Install the OpenCode Desktop status bar plugin from https://github.com/krzypra/opencode2-gui-status.
> Follow "Instructions for agents" in its README.

#### Instructions for agents

The goal is a plugin that OpenCode Desktop reports as `active`, with all its segments working, including the
Copilot quota. Work in WSL. Use the method that fits this machine; the commands below are examples.

1. Check the requirements in "Requirements" above. Install each one that is missing:
   - `git`, `python3`: from the distribution packages.
   - `bun`: the official installer from <https://bun.sh>, or the package manager that the machine already uses.
   - `gh` (GitHub CLI): the official method for the distribution from <https://cli.github.com>. The Copilot
     segment needs it. Do not skip it.
2. Check that `gh` is signed in: `gh auth status`. If it is not, ask the user to sign in with `gh auth login`.
   The sign-in is interactive, so the user does it, not you. The account must have GitHub Copilot.
3. If an install needs `sudo` and you cannot give the password, ask the user to run that one command, then go on.
4. Clone the repository and run `scripts/install-desktop.sh`, as in "Command" above. If it was cloned before,
   pull it first.
5. If the script prints a `FAIL:` line, fix the cause that it names and run it again.
6. Done means: the script prints `OK: the plugin is active.` and exits with code 0. Report the last lines of its
   output to the user.
7. Tell the user to look at the bottom of the OpenCode Desktop window. If the Copilot segment shows "unavailable",
   check `gh auth status` and `gh auth token` in WSL.

Do not change other entries in `%USERPROFILE%\.config\opencode\opencode.json`. The script adds only its own entry.

### What the script does

1. It checks the requirements and stops with a `FAIL:` line if one is missing.
2. It builds the plugin with `bun`.
3. It copies the bundle to `%USERPROFILE%\.local\share\opencode-status`.
4. It adds that folder to `plugins` in `%USERPROFILE%\.config\opencode\opencode.json`. OpenCode Desktop loads
   GUI plugins only from this Windows config. The script keeps all other entries.
5. It asks OpenCode Desktop for its plugin list, and passes only if `opencode-status` is `active`.

To remove the plugin, delete its entry from `plugins` in that file.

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
