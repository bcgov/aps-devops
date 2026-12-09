#!/usr/bin/env bash
# Render current templates with 0.3.5-shaped values (no renewal/rotation maps,
# no bootstrap.stageSecret / bootstrap.deferRestart, and no kong listen
# strings). That matches Helm 3 --reuse-values on a release upgraded from
# chart 0.3.5, where new chart defaults are not merged in. The old image
# digest is reused too, so the template must still set the no-http2 listeners.
set -euo pipefail

CHART_DIR=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

cp -R "$CHART_DIR" "$TMP/sdx-edge"
rm -rf "$TMP/sdx-edge/ci"

python3 - "$TMP/sdx-edge/values.yaml" <<'PY'
from pathlib import Path
import sys

path = Path(sys.argv[1])
out = []
skip_map = False
for line in path.read_text().splitlines(True):
    if skip_map:
        if line.strip() == "" or line.startswith(" ") or line.startswith("\t") or line.lstrip().startswith("#"):
            continue
        skip_map = False
    if line.startswith("renewal:") or line.startswith("rotation:"):
        skip_map = True
        continue
    stripped = line.lstrip()
    indent = len(line) - len(stripped)
    if indent == 2 and (
        stripped.startswith("stageSecret:") or stripped.startswith("deferRestart:")
        or stripped.startswith("proxyListen:") or stripped.startswith("adminListen:")
    ):
        continue
    out.append(line)
path.write_text("".join(out))
text = path.read_text()
for key in ("renewal:", "rotation:", "stageSecret:", "deferRestart:", "proxyListen:", "adminListen:"):
    if key in text:
        raise SystemExit(f"failed to omit {key} from old-values fixture")
PY

helm template old-upgrade "$TMP/sdx-edge" > "$TMP/render.yaml"
python3 - "$TMP/render.yaml" <<'PY'
import sys
from pathlib import Path

text = Path(sys.argv[1]).read_text().splitlines()
wanted = {"KONG_PROXY_LISTEN", "KONG_ADMIN_LISTEN"}
found = {}
for i, line in enumerate(text):
    name = line.strip().removeprefix("- name: ").strip()
    if name in wanted and i + 1 < len(text):
        found[name] = text[i + 1].strip().removeprefix("value:").strip()
missing = wanted - found.keys()
if missing:
    raise SystemExit(f"rendered manifest is missing {', '.join(sorted(missing))}")
for name, value in found.items():
    if "http2" in value:
        raise SystemExit(f"{name} still contains http2: {value}")
if "3443 ssl" not in found["KONG_PROXY_LISTEN"]:
    raise SystemExit(f"KONG_PROXY_LISTEN is missing 3443: {found['KONG_PROXY_LISTEN']}")
print("listen fallback has no http2 and keeps 3443:")
for name in sorted(found):
    print(f"  {name}={found[name]}")
PY
echo "ok: templates render with 0.3.5-shaped values (renewal/rotation and listen keys omitted)"
