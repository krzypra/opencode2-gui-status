# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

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
