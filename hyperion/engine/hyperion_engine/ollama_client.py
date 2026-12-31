"""Zero-dependency HTTP client for local Ollama (http://localhost:11434)."""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from typing import Any

DEFAULT_OLLAMA_URL = "http://localhost:11434"


def _post_json(url: str, payload: dict[str, Any], timeout: float = 120.0) -> dict[str, Any]:
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def list_models(base_url: str = DEFAULT_OLLAMA_URL, timeout: float = 10.0) -> list[str]:
    url = f"{base_url.rstrip('/')}/api/tags"
    with urllib.request.urlopen(url, timeout=timeout) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return [m.get("name", "") for m in data.get("models", []) if m.get("name")]


def chat(
    model: str,
    messages: list[dict[str, str]],
    base_url: str = DEFAULT_OLLAMA_URL,
    timeout: float = 120.0,
) -> dict[str, Any]:
    """Send a non-streaming chat request to Ollama and return content + real token/latency stats."""
    url = f"{base_url.rstrip('/')}/api/chat"
    payload = {
        "model": model,
        "messages": messages,
        "stream": False,
        "options": {"temperature": 0},
    }
    started = time.perf_counter()
    data = _post_json(url, payload, timeout=timeout)
    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 1)
    content = data.get("message", {}).get("content", "")
    return {
        "content": content,
        "latency_ms": elapsed_ms,
        "prompt_eval_count": data.get("prompt_eval_count"),
        "eval_count": data.get("eval_count"),
    }


def check_connection(base_url: str = DEFAULT_OLLAMA_URL) -> tuple[bool, list[str] | str]:
    try:
        models = list_models(base_url=base_url)
        return True, models
    except urllib.error.URLError as exc:
        return False, f"Could not reach Ollama at {base_url} ({exc.reason}). Is `ollama serve` running?"
    except Exception as exc:  # pragma: no cover
        return False, f"Ollama check failed: {exc}"
