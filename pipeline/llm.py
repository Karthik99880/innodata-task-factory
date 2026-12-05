"""One entry point for every model call. LLM=codex (default) runs `codex exec` pinned to CODEX_MODEL; LLM=claude
runs `claude -p`. Both return text, or the parsed object when `schema` is given."""
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

CODEX_MODEL = "gpt-6.1-terra"
CODEX_EFFORT = {"read": "low", "write": "medium"}


def strict(s: dict) -> dict:
    s = dict(s)
    if "enum" in s and "type" not in s:
        s["type"] = "string"
    if "properties" in s:
        s["properties"] = {k: strict(v) for k, v in s["properties"].items()}
        s["required"], s["additionalProperties"] = list(s["properties"]), False
    if "items" in s:
        s["items"] = strict(s["items"])
    return s


def run(cmd: list, prompt: str, cwd: str | None, timeout: int) -> subprocess.CompletedProcess:
    proc = subprocess.run(cmd, input=prompt, capture_output=True, text=True, encoding="utf-8", errors="replace",
                          cwd=cwd, timeout=timeout)
    if proc.returncode != 0:
        raise RuntimeError(f"{cmd[0]} exited {proc.returncode}: {(proc.stderr + proc.stdout)[-2000:]}")
    return proc


def codex(prompt: str, schema: dict | None, cwd: str | None, tools: str, timeout: int) -> str | dict:
    exe = shutil.which("codex") or str(Path(os.environ.get("APPDATA", "")) / "npm" / "codex.cmd")
    writes = any(t in tools for t in ("Edit", "Write", "Bash"))
    sandbox = "workspace-write" if writes else "read-only"
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "last.txt"
        cmd = [exe, "exec", "-m", CODEX_MODEL, "-c", f"model_reasoning_effort={CODEX_EFFORT['write' if writes else 'read']}", "--skip-git-repo-check",
               "--sandbox", sandbox, "-c", "sandbox_workspace_write.network_access=true", "-o", str(out)]
        if cwd:
            cmd += ["-C", str(Path(cwd).resolve())]
        if schema:
            (Path(tmp) / "schema.json").write_text(json.dumps(strict(schema)), encoding="utf-8")
            cmd += ["--output-schema", str(Path(tmp) / "schema.json")]
        run(cmd + ["-"], prompt, cwd, timeout)
        text = out.read_text(encoding="utf-8")
    return json.loads(text) if schema else text


def claude(prompt: str, model: str, schema: dict | None, cwd: str | None, tools: str, max_turns: int,
           timeout: int) -> str | dict:
    cmd = ["claude", "-p", "--output-format", "json", "--model", model, "--max-turns", str(max_turns), "--tools", tools]
    if tools:
        cmd += ["--allowedTools", tools]
    if schema:
        cmd += ["--json-schema", json.dumps(schema)]
    out = json.loads(run(cmd, prompt, cwd, timeout).stdout)
    if out.get("is_error"):
        raise RuntimeError(f"claude error: {out.get('result')}")
    return out.get("structured_output") if schema else out["result"]


def ask(prompt: str, *, model: str = "sonnet", schema: dict | None = None, cwd: str | None = None,
        tools: str = "", max_turns: int = 1, timeout: int = 900) -> str | dict:
    if os.environ.get("LLM", "codex") == "claude":
        return claude(prompt, model, schema, cwd, tools, max_turns, timeout)
    return codex(prompt, schema, cwd, tools, timeout)
