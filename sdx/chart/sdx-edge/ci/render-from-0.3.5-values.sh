#!/usr/bin/env bash
# Render current templates with 0.3.5-shaped values (no renewal/rotation maps
# and no bootstrap.stageSecret / bootstrap.deferRestart). That matches Helm 3
# --reuse-values on a release upgraded from chart 0.3.5, where new chart
# defaults are not merged in. Listen strings stay in the image, so this render
# must not set KONG_PROXY_LISTEN or KONG_ADMIN_LISTEN.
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
    ):
        continue
    out.append(line)
path.write_text("".join(out))
text = path.read_text()
for key in ("renewal:", "rotation:", "stageSecret:", "deferRestart:"):
    if key in text:
        raise SystemExit(f"failed to omit {key} from old-values fixture")
PY

helm template old-upgrade "$TMP/sdx-edge" > "$TMP/render.yaml"
python3 - "$TMP/render.yaml" <<'PY'
import sys
from pathlib import Path

text = Path(sys.argv[1]).read_text()
for name in ("KONG_PROXY_LISTEN", "KONG_ADMIN_LISTEN"):
    if name in text:
        raise SystemExit(f"rendered manifest sets {name}; leave that to the image")
if "http2" in text:
    raise SystemExit("rendered manifest contains http2")
print("rendered manifest leaves listen config to the image")
PY
echo "ok: templates render with 0.3.5-shaped values (renewal/rotation omitted)"
