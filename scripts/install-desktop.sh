#!/bin/sh
# Install (or update) the OpenCode Desktop (Rune) opencode-status plugin on Windows, from WSL.
#
#   sh scripts/install-desktop.sh            install, or update after a change
#   sh scripts/install-desktop.sh --check    only check that the app loads the plugin
#
# OpenCode Desktop loads GUI plugins from its own Windows server, which reads only the Windows
# %USERPROFILE%\.config\opencode\opencode.json. So this script copies package.json + gui/ to
# %USERPROFILE%\.local\share\opencode-status and lists that folder there. No build step is required.
#
# Exit code 0: the plugin is installed and the app reports it active with gui: true.
# Exit code 1: a prerequisite is missing, or the app does not report the plugin active.
set -e
src=$(cd "$(dirname "$0")/.." && pwd)

fail() { echo "FAIL: $*" >&2; exit 1; }

[ -n "$WSL_DISTRO_NAME" ] || grep -qi microsoft /proc/version 2>/dev/null || fail "run this script in WSL"
cmd=$(command -v cmd.exe || echo /mnt/c/Windows/System32/cmd.exe)
[ -x "$cmd" ] || fail "cmd.exe not found; WSL interop must be on"
win_home=$(cd /mnt/c 2>/dev/null; "$cmd" /c 'echo %USERPROFILE%' 2>/dev/null | tr -d '\r')
[ -n "$win_home" ] || fail "cmd.exe did not answer; WSL interop must be on"
home=$(wslpath "$win_home")
dest="$home/.local/share/opencode-status"
cfg="$home/.config/opencode/opencode.json"
cli=$(ls -d "$home"/AppData/Roaming/rune-opencode.stable/cli/*/opencode-cli.exe \
            "$home"/AppData/Roaming/ai.opencode.desktop/cli/*/opencode-cli.exe 2>/dev/null | sort -V | tail -1)
[ -n "$cli" ] || fail "OpenCode Desktop is not installed on Windows"

plugin_state() {
  (cd /mnt/c && timeout 60 "$cli" api get /api/plugin 2>/dev/null) | python3 -c '
import json, sys
try:
    data = json.load(sys.stdin)["data"]
except Exception:
    print("no-answer"); sys.exit()
for p in data:
    if p.get("id") == "opencode-status":
        gui = p.get("features", {}).get("gui", False)
        status = p.get("state", {}).get("status", "unknown")
        print(f"{status}:gui={gui}"); sys.exit()
print("not-listed")'
}

check() {
  for attempt in 1 2 3 4 5 6; do
    state=$(plugin_state)
    [ "$state" = "active:gui=True" ] && break
    sleep 3
  done
  echo "opencode-status: $state"
  [ "$state" = "active:gui=True" ] || fail "the app does not report the GUI plugin active (is OpenCode Desktop running?)"
  echo "OK: opencode-status is active. Approve process + network capabilities in Settings > Extensions > Plugins if prompted."
}

if [ "$1" = "--check" ]; then check; exit 0; fi

command -v python3 >/dev/null 2>&1 || fail "python3 not found"

mkdir -p "$dest/gui" "$(dirname "$cfg")"

# Wake the Windows server so file watchers pick up updated plugin files.
(cd /mnt/c && timeout 60 "$cli" api get /api/plugin >/dev/null 2>&1) || true
sleep 1

rm -rf "$dest/dist"
cp "$src/package.json" "$dest/package.json"
cp "$src/gui/plugin.toml" "$dest/gui/plugin.toml"
cp "$src/gui/"*.js "$dest/gui/"

python3 - "$cfg" "$win_home\\.local\\share\\opencode-status" <<'PY'
import json, sys
path, entry = sys.argv[1], sys.argv[2]
try:
    with open(path) as f:
        cfg = json.load(f)
except FileNotFoundError:
    cfg = {"$schema": "https://opencode.ai/config.json"}
def name(p):
    return p.get("package", "") if isinstance(p, dict) else p
plugins = cfg.get("plugins", [])
if not any(name(p) == entry for p in plugins):
    plugins.append(entry)
cfg["plugins"] = plugins
with open(path, "w") as f:
    json.dump(cfg, f, indent=2)
    f.write("\n")
print(f"{path}: opencode-status -> {entry}")
PY

sleep 2
check
