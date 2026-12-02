#!/bin/sh
# Build the plugin in WSL and install it into OpenCode Desktop on Windows.
#
#   sh scripts/install-desktop.sh            install, or update after a change
#   sh scripts/install-desktop.sh --check    only check that the app loads the plugin
#
# OpenCode Desktop loads GUI plugins from its own Windows server, which reads only the Windows
# %USERPROFILE%\.config\opencode\opencode.json. So the script copies the bundle to
# %USERPROFILE%\.local\share\opencode-status and lists that folder there. The app reloads the
# plugin when the bundle changes.
#
# Exit code 0: the plugin is installed and the app reports it "active".
# Exit code 1: a prerequisite is missing, or the app does not report the plugin "active".
set -e
src=$(cd "$(dirname "$0")/.." && pwd)

fail() { echo "FAIL: $*" >&2; exit 1; }

# Prerequisites.
[ -n "$WSL_DISTRO_NAME" ] || grep -qi microsoft /proc/version 2>/dev/null || fail "run this script in WSL"
cmd=$(command -v cmd.exe || echo /mnt/c/Windows/System32/cmd.exe)
[ -x "$cmd" ] || fail "cmd.exe not found; WSL interop must be on"
win_home=$(cd /mnt/c 2>/dev/null; "$cmd" /c 'echo %USERPROFILE%' 2>/dev/null | tr -d '\r')
[ -n "$win_home" ] || fail "cmd.exe did not answer; WSL interop must be on"
home=$(wslpath "$win_home")
dest="$home/.local/share/opencode-status"
cfg="$home/.config/opencode/opencode.json"
cli=$(ls -d "$home"/AppData/Roaming/ai.opencode.desktop/cli/*/opencode-cli.exe 2>/dev/null | sort -V | tail -1)
[ -n "$cli" ] || fail "OpenCode Desktop is not installed on Windows (no $home/AppData/Roaming/ai.opencode.desktop/cli/*/opencode-cli.exe)"

check() {
  # An idle server can answer before it loads the user plugins, so ask up to 6 times.
  for attempt in 1 2 3 4 5 6; do
    state=$(plugin_state)
    [ "$state" = "active" ] && break
    sleep 5
  done
  echo "opencode-status: $state"
  [ "$state" = "active" ] || fail "the app does not report the plugin active (is OpenCode Desktop running?)"
  echo "OK: the plugin is active. The status bar shows at the bottom of the OpenCode Desktop window."
}

plugin_state() {
  (cd /mnt/c && timeout 60 "$cli" api get /api/plugin 2>/dev/null) | python3 -c '
import json, sys
try:
    data = json.load(sys.stdin)["data"]
except Exception:
    print("no-answer"); sys.exit()
for p in data:
    if p.get("id") == "opencode-status":
        print(p["state"]["status"]); sys.exit()
print("not-listed")'
}

if [ "$1" = "--check" ]; then check; exit 0; fi

command -v bun >/dev/null 2>&1 || fail "bun not found; install it with: curl -fsSL https://bun.sh/install | bash"
command -v python3 >/dev/null 2>&1 || fail "python3 not found"

cd "$src"
bun install --silent
bun run build

mkdir -p "$dest/dist" "$(dirname "$cfg")"

# The Windows server stops watching plugin files when it is idle, and then a new bundle is not seen.
# A request to it loads the plugins again and starts the watchers, so the copy below reloads the plugin.
(cd /mnt/c && timeout 60 "$cli" api get /api/plugin >/dev/null 2>&1) || true
sleep 2

cp package.json "$dest/package.json"
cp dist/gui-experimental.cjs "$dest/dist/gui-experimental.cjs"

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

sleep 3
check
