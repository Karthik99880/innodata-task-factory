"""Claude via the Claude Code CLI (`claude -p`), so the pipeline runs on the organizer-provided subscription."""
import json
import subprocess


def ask(prompt: str, *, model: str = "sonnet", schema: dict | None = None, cwd: str | None = None,
        tools: str = "", max_turns: int = 1, timeout: int = 900) -> str | dict:
    """Send one prompt; return text, or the parsed object when `schema` is given."""
    cmd = ["claude", "-p", "--output-format", "json", "--model", model, "--max-turns", str(max_turns), "--tools", tools]
    if tools:
        cmd += ["--allowedTools", tools]
    if schema:
        cmd += ["--json-schema", json.dumps(schema)]
    proc = subprocess.run(cmd, input=prompt, capture_output=True, text=True, encoding="utf-8",
                          errors="replace", cwd=cwd, timeout=timeout)
    if proc.returncode != 0:
        raise RuntimeError(f"claude exited {proc.returncode}: {(proc.stderr + proc.stdout)[-2000:]}")
    out = json.loads(proc.stdout)
    if out.get("is_error"):
        raise RuntimeError(f"claude error: {out.get('result')}")
    return out.get("structured_output") if schema else out["result"]
