"""Run with python3 ci/runtime.py using Helm, PyYAML and Docker."""
import json
from pathlib import Path
import subprocess
import tempfile
import time

import yaml

chart = Path(__file__).resolve().parents[1]
record = {
    "service": {"tags": ["sdx", "service:demo", "client:old", "client:a:b", "rghost:edge"]},
    "request": {"url": "https://example.org:443/a?x=y", "headers": {"cookie": "private"}},
    "consumer": {"username": "demo-user", "id": "private", "tags": ["private"]},
    "route": {"name": "route", "id": "private"},
    "response": {"status": 401, "headers": {"other": "private"}},
}
expected = {
    "service": {"tags": {"service": "demo", "client": "a:b", "rghost": "edge"}},
    "request_uri_host": "example.org",
    "consumer": {"username": "demo-user"},
    "route": {"name": "route"},
    "response": {"status": 401},
}


def check(directory, operator=True, lua_error=False):
    cmd = ["helm", "template", "edge", str(chart), "-s", "templates/fluentbit.yaml"]
    if not operator:
        cmd.extend(["--set", "shared.fluentbit.p2pOperator.enabled=false"])
    resources = {obj["kind"]: obj for obj in yaml.safe_load_all(subprocess.check_output(cmd))}
    data = resources["ConfigMap"]["data"]
    image = resources["Deployment"]["spec"]["template"]["spec"]["containers"][0]["image"]
    config = yaml.safe_load(data["fluentbit.yaml"])
    pipeline = config["pipeline"]
    streams = ["p2p.runtime"]
    if operator:
        streams.append("p2p.operator")
    else:
        assert "p2p.operator" not in data["fluentbit.yaml"]
    assert [out["match"] for out in pipeline["outputs"]] == streams
    for out in pipeline["outputs"]:
        assert out["uri"] == "/" + out["match"]
    # Keep the rendered filters and tags, replacing only external I/O.
    tag = pipeline["inputs"][0]["tag"]
    pipeline["inputs"] = [{"name": "dummy", "dummy": json.dumps(record), "tag": tag, "samples": 1}]
    pipeline["outputs"] = [
        {"name": "stdout", "match": name, "format": "json_lines", "json_date_key": name}
        for name in streams
    ]
    config["service"] = {"flush": 1, "grace": 1}
    script = 'function runtime() error("injected") end' if lua_error else data["runtime.lua"]
    (directory / "runtime.lua").write_text(script)
    (directory / "test.yaml").write_text(yaml.safe_dump(config, sort_keys=False))
    container = subprocess.check_output(
        ["docker", "run", "-d", "--network", "none", "-v", f"{directory}:/fb:ro",
         image, "-c", "/fb/test.yaml"], text=True,
    ).strip()
    try:
        time.sleep(4)
        subprocess.run(["docker", "stop", container], check=True, stdout=subprocess.DEVNULL)
        result = subprocess.run(["docker", "logs", container], capture_output=True, text=True, check=True)
    finally:
        subprocess.run(["docker", "rm", "-f", container], check=True, stdout=subprocess.DEVNULL)
    rows = [json.loads(line) for line in result.stdout.splitlines() if line.startswith("{")]
    if lua_error:
        assert "injected" in result.stderr, result.stderr
        streams = ["p2p.operator"] if operator else []
    assert len(rows) == len(streams), (rows, result.stderr)
    for name in streams:
        row = next(row for row in rows if name in row)
        del row[name]
        assert row == (record if name == "p2p.operator" else expected), row


with tempfile.TemporaryDirectory(dir=chart.parent) as temp:
    check(Path(temp))
    check(Path(temp), operator=False)
    check(Path(temp), lua_error=True)
    check(Path(temp), operator=False, lua_error=True)
