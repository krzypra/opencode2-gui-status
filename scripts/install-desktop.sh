#!/bin/sh
# Build the plugin in WSL and install it into OpenCode Desktop on Windows.
#
#   sh scripts/install-desktop.sh          again to update
#
# OpenCode Desktop loads GUI plugins from its own Windows server, which reads only the Windows
# %USERPROFILE%\.config\opencode\opencode.json. So the script copies the bundle to
# %USERPROFILE%\.local\share\opencode-status and lists that folder there. The app reloads the
# plugin when the bundle changes.
set -e
src=$(cd "$(dirname "$0")/.." && pwd)

cmd=$(command -v cmd.exe || echo /mnt/c/Windows/System32/cmd.exe)
win_home=$(cd /mnt/c 2>/dev/null; "$cmd" /c 'echo %USERPROFILE%' 2>/dev/null | tr -d '\r')
[ -n "$win_home" ] || { echo "cmd.exe did not answer: run this in WSL" >&2; exit 1; }
home=$(wslpath "$win_home")
dest="$home/.local/share/opencode-status"
cfg="$home/.config/opencode/opencode.json"

cd "$src"
bun install --silent
bun run build

mkdir -p "$dest/dist" "$(dirname "$cfg")"

# The Windows server stops watching plugin files when it is idle, and then a new bundle is not seen.
# A request to it loads the plugins again and starts the watchers, so the copy below reloads the plugin.
cli=$(ls -d "$home"/AppData/Roaming/ai.opencode.desktop/cli/*/opencode-cli.exe 2>/dev/null | sort -V | tail -1)
if [ -n "$cli" ]; then
  (cd /mnt/c && timeout 60 "$cli" api get /api/plugin >/dev/null 2>&1) || true
  sleep 2
fi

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
