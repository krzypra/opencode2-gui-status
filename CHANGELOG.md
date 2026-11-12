# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-11-12

### Added

- Status bar in the `window.bottom` slot of OpenCode Desktop: Copilot quota, cache hit rate with trend,
  context use, last-step tokens, prompt cache time to live, and session cost.
- **Status** tab in the side region with the full numbers. A click on the bar opens and closes it.
- Copilot quota read in the main process every 5 minutes, with the token of `gh` in WSL.
- `scripts/install-desktop.sh`: build and install into the Windows config.
