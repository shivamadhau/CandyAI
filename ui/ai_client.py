"""Multi-provider AI client and .env configuration helper for CandyAI Studio.

Supports:
- claude_cli: Local `claude -p` CLI (uses existing Claude Code auth)
- anthropic:  Anthropic Messages API (ANTHROPIC_API_KEY)
- gemini:     Google Gemini REST API (GEMINI_API_KEY)
- openai:     OpenAI-compatible Chat Completions API (OPENAI_API_KEY)

Stdlib only.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENV_PATH = ROOT / ".env"

DEFAULT_MODELS = {
    "claude_cli": "default",
    "anthropic": "claude-sonnet-4-20250514",
    "gemini": "gemini-2.5-flash",
    "openai": "gpt-4o-mini",
}

ENV_KEYS = (
    "CANDYAI_PROVIDER",
    "CANDYAI_MODEL",
    "ANTHROPIC_API_KEY",
    "GEMINI_API_KEY",
    "OPENAI_API_KEY",
    "OPENAI_BASE_URL",
)


def read_env_file(path: Path = ENV_PATH) -> dict[str, str]:
    """Parse key=value pairs from .env without evaluating shell syntax."""
    data: dict[str, str] = {}
    if not path.is_file():
        return data
    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        key = k.strip()
        val = v.strip()
        if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
            val = val[1:-1]
        if key:
            data[key] = val
    return data


def get_config() -> dict[str, str]:
    """Merge process environment with .env (giving .env precedence for UI-saved keys)."""
    merged = {k: os.environ.get(k, "") for k in ENV_KEYS}
    merged.update({k: v for k, v in read_env_file().items() if k in ENV_KEYS})
    provider = merged.get("CANDYAI_PROVIDER") or (
        "claude_cli" if shutil.which("claude") else "anthropic"
    )
    merged["CANDYAI_PROVIDER"] = provider
    if not merged.get("CANDYAI_MODEL"):
        merged["CANDYAI_MODEL"] = DEFAULT_MODELS.get(provider, "")
    return merged


def save_env_updates(updates: dict[str, str]) -> None:
    """Safely update known keys in .env while preserving unrelated lines."""
    existing_lines = ENV_PATH.read_text(encoding="utf-8").splitlines() if ENV_PATH.is_file() else []
    clean_updates = {k: str(v).replace("\n", "").replace("\r", "").strip() for k, v in updates.items() if k in ENV_KEYS}

    written: set[str] = set()
    out_lines: list[str] = []
    for raw in existing_lines:
        stripped = raw.strip()
        if stripped and not stripped.startswith("#") and "=" in stripped:
            k = stripped.split("=", 1)[0].strip()
            if k in clean_updates:
                val = clean_updates[k]
                if val:
                    out_lines.append(f'{k}="{val}"')
                written.add(k)
                continue
        out_lines.append(raw)

    for k, val in clean_updates.items():
        if k not in written and val:
            out_lines.append(f'{k}="{val}"')

    ENV_PATH.write_text("\n".join(out_lines) + ("\n" if out_lines else ""), encoding="utf-8")


def mask_secret(val: str) -> str:
    if not val:
        return ""
    if len(val) <= 8:
        return "****"
    return f"{val[:4]}...{val[-4:]}"


def public_config_summary() -> dict:
    cfg = get_config()
    return {
        "provider": cfg["CANDYAI_PROVIDER"],
        "model": cfg["CANDYAI_MODEL"],
        "claude_cli_available": bool(shutil.which("claude")),
        "keys": {
            "ANTHROPIC_API_KEY": {
                "configured": bool(cfg.get("ANTHROPIC_API_KEY")),
                "masked": mask_secret(cfg.get("ANTHROPIC_API_KEY", "")),
            },
            "GEMINI_API_KEY": {
                "configured": bool(cfg.get("GEMINI_API_KEY")),
                "masked": mask_secret(cfg.get("GEMINI_API_KEY", "")),
            },
            "OPENAI_API_KEY": {
                "configured": bool(cfg.get("OPENAI_API_KEY")),
                "masked": mask_secret(cfg.get("OPENAI_API_KEY", "")),
            },
        },
        "openai_base_url": cfg.get("OPENAI_BASE_URL") or "https://api.openai.com/v1",
        "default_models": DEFAULT_MODELS,
    }


def _http_json(url: str, payload: dict, headers: dict[str, str], timeout: int = 120) -> dict:
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        err_text = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code}: {err_text[:400]}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Network error: {exc.reason}") from exc


def generate_text(system_prompt: str, user_prompt: str, max_tokens: int = 4096) -> str:
    """Run text generation using the active configured provider."""
    cfg = get_config()
    provider = cfg["CANDYAI_PROVIDER"]
    model = cfg["CANDYAI_MODEL"] or DEFAULT_MODELS.get(provider, "")

    if provider == "claude_cli":
        claude_bin = shutil.which("claude")
        if not claude_bin:
            raise RuntimeError("Claude Code CLI ('claude') was not found on PATH.")
        combined = f"{system_prompt.strip()}\n\n---\n\n{user_prompt.strip()}"
        cmd = [claude_bin, "-p", "--output-format", "text"]
        if model and model != "default":
            cmd.extend(["--model", model])
        res = subprocess.run(
            cmd,
            input=combined,
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=180,
        )
        if res.returncode != 0:
            raise RuntimeError(f"claude CLI failed (exit {res.returncode}): {(res.stderr or res.stdout)[:400]}")
        return res.stdout.strip()

    if provider == "anthropic":
        api_key = cfg.get("ANTHROPIC_API_KEY", "")
        if not api_key:
            raise RuntimeError("ANTHROPIC_API_KEY is not configured in Settings (.env).")
        data = _http_json(
            "https://api.anthropic.com/v1/messages",
            {
                "model": model,
                "max_tokens": max_tokens,
                "system": system_prompt,
                "messages": [{"role": "user", "content": user_prompt}],
            },
            {
                "Content-Type": "application/json",
                "x-api-key": api_key,
                "anthropic-version": "2023-06-01",
            },
        )
        parts = [b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"]
        return "\n".join(parts).strip()

    if provider == "gemini":
        api_key = cfg.get("GEMINI_API_KEY", "")
        if not api_key:
            raise RuntimeError("GEMINI_API_KEY is not configured in Settings (.env).")
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        data = _http_json(
            url,
            {
                "systemInstruction": {"parts": [{"text": system_prompt}]},
                "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                "generationConfig": {"maxOutputTokens": max_tokens},
            },
            {"Content-Type": "application/json"},
        )
        candidates = data.get("candidates") or []
        if not candidates:
            raise RuntimeError(f"Gemini returned no candidates: {json.dumps(data)[:300]}")
        parts = candidates[0].get("content", {}).get("parts", [])
        return "\n".join(p.get("text", "") for p in parts).strip()

    if provider == "openai":
        api_key = cfg.get("OPENAI_API_KEY", "")
        if not api_key:
            raise RuntimeError("OPENAI_API_KEY is not configured in Settings (.env).")
        base = (cfg.get("OPENAI_BASE_URL") or "https://api.openai.com/v1").rstrip("/")
        data = _http_json(
            f"{base}/chat/completions",
            {
                "model": model,
                "max_tokens": max_tokens,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            },
            {
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
        )
        choices = data.get("choices") or []
        if not choices:
            raise RuntimeError(f"OpenAI returned no choices: {json.dumps(data)[:300]}")
        return (choices[0].get("message", {}).get("content") or "").strip()

    raise RuntimeError(f"Unsupported AI provider: {provider}")


def extract_json_block(text: str) -> dict | list:
    """Extract JSON from an LLM response that may wrap output in ```json fences."""
    cleaned = text.strip()
    if "```" in cleaned:
        start = cleaned.find("```")
        newline = cleaned.find("\n", start)
        end = cleaned.rfind("```")
        if newline != -1 and end > newline:
            cleaned = cleaned[newline + 1 : end].strip()
    return json.loads(cleaned)
