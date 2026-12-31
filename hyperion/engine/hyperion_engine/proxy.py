"""Zero-dependency OpenAI-compatible local proxy (Agents/MCP -> Hyperion -> Ollama / llama.cpp).

Point Hermes, Cline, OpenCode, or any OpenAI-SDK client at:
    http://127.0.0.1:8787/v1

Hyperion intercepts bloated `tools` arrays on POST /v1/chat/completions,
filters them down to the top-K relevant tools for the latest user message,
compacts each schema (preserving strict JSON Schema types/required/enums and
an <= 8-word description), and forwards the request to local Ollama or llama.cpp.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

from .compiler import estimate_tokens, reduction_pct
from .router import route_tools

DEFAULT_UPSTREAM = "http://127.0.0.1:11434"
DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8787

CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
}


def _extract_last_user_prompt(messages: list[dict[str, Any]]) -> str:
    for msg in reversed(messages):
        if msg.get("role") == "user":
            content = msg.get("content", "")
            if isinstance(content, str):
                return content
            if isinstance(content, list):
                return " ".join(
                    str(part.get("text", "")) for part in content if isinstance(part, dict)
                )
    return ""


def _openai_tool_to_internal(tool_entry: dict[str, Any]) -> dict[str, Any]:
    fn = tool_entry.get("function", tool_entry)
    name = str(fn.get("name", "unknown_tool"))
    desc = str(fn.get("description", ""))
    params = fn.get("parameters", {"type": "object", "properties": {}, "required": []})
    if not isinstance(params, dict):
        params = {"type": "object", "properties": {}, "required": []}
    props = params.get("properties", {}) if isinstance(params.get("properties"), dict) else {}
    required = params.get("required", []) if isinstance(params.get("required"), list) else []
    name_parts = [p for p in name.replace("-", "_").split("_") if p]
    return {
        "name": name,
        "description": desc,
        "safetyClass": "reversible",
        "parameters": {"type": "object", "properties": props, "required": required},
        "tags": {
            "domain": name_parts[0].lower() if name_parts else "general",
            "verbs": [p.lower() for p in name_parts[:2]],
            "nouns": [p.lower() for p in name_parts[1:]],
            "keywords": [p.lower() for p in name_parts],
        },
        "_original": tool_entry,
    }


def _compact_openai_tool(internal_tool: dict[str, Any], max_desc_words: int = 8) -> dict[str, Any]:
    fn = internal_tool["_original"].get("function", internal_tool["_original"])
    params = internal_tool["parameters"]
    compact_props: dict[str, Any] = {}
    for pname, pdef in params.get("properties", {}).items():
        if not isinstance(pdef, dict):
            continue
        slim: dict[str, Any] = {"type": pdef.get("type", "string")}
        if "enum" in pdef:
            slim["enum"] = pdef["enum"]
        if pdef.get("type") == "array" and isinstance(pdef.get("items"), dict):
            slim["items"] = {"type": pdef["items"].get("type", "string")}
        compact_props[pname] = slim

    desc = str(fn.get("description", "")).strip()
    short_desc = " ".join(desc.split(".")[0].strip().split()[:max_desc_words]) if desc else ""

    return {
        "type": "function",
        "function": {
            "name": internal_tool["name"],
            "description": short_desc,
            "parameters": {
                "type": "object",
                "properties": compact_props,
                "required": params.get("required", []),
            },
        },
    }


def compile_chat_payload(payload: dict[str, Any], max_tools: int = 3) -> tuple[dict[str, Any], dict[str, Any]]:
    """Filter and compact the `tools` array of an OpenAI /v1/chat/completions payload."""
    tools = payload.get("tools")
    messages = payload.get("messages", [])
    if not isinstance(tools, list) or len(tools) <= max_tools:
        raw_tokens = estimate_tokens(json.dumps(tools, separators=(",", ":"))) if isinstance(tools, list) else 0
        return payload, {
            "tools_in": len(tools) if isinstance(tools, list) else 0,
            "tools_out": len(tools) if isinstance(tools, list) else 0,
            "tokens_in": raw_tokens,
            "tokens_out": raw_tokens,
            "reduction_pct": 0.0,
            "compiled": False,
        }

    query = _extract_last_user_prompt(messages)
    if not query.strip():
        return payload, {
            "tools_in": len(tools),
            "tools_out": len(tools),
            "tokens_in": estimate_tokens(json.dumps(tools, separators=(",", ":"))),
            "tokens_out": estimate_tokens(json.dumps(tools, separators=(",", ":"))),
            "reduction_pct": 0.0,
            "compiled": False,
        }

    internal_tools = [_openai_tool_to_internal(t) for t in tools if isinstance(t, dict)]
    routed = route_tools(query, internal_tools, max_tools=max_tools)
    compact_tools = [_compact_openai_tool(item["tool"]) for item in routed["selected"]]

    tokens_in = estimate_tokens(json.dumps(tools, separators=(",", ":")))
    tokens_out = estimate_tokens(json.dumps(compact_tools, separators=(",", ":")))

    updated = dict(payload)
    updated["tools"] = compact_tools
    return updated, {
        "tools_in": len(tools),
        "tools_out": len(compact_tools),
        "selected": [item["tool"]["name"] for item in routed["selected"]],
        "tokens_in": tokens_in,
        "tokens_out": tokens_out,
        "reduction_pct": reduction_pct(tokens_in, tokens_out),
        "compiled": True,
    }


def serve_proxy(
    host: str = DEFAULT_HOST,
    port: int = DEFAULT_PORT,
    upstream: str = DEFAULT_UPSTREAM,
    max_tools: int = 3,
    timeout: float = 120.0,
) -> None:
    upstream_base = upstream.rstrip("/")

    class HyperionProxyHandler(BaseHTTPRequestHandler):
        def _send_json(self, code: int, body: dict[str, Any], extra_headers: dict[str, str] | None = None) -> None:
            raw = json.dumps(body).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            for k, v in CORS_HEADERS.items():
                self.send_header(k, v)
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            self.end_headers()
            self.wfile.write(raw)

        def do_OPTIONS(self) -> None:  # noqa: N802
            self.send_response(204)
            self.send_header("Content-Length", "0")
            for k, v in CORS_HEADERS.items():
                self.send_header(k, v)
            self.end_headers()

        def do_GET(self) -> None:  # noqa: N802
            if self.path == "/health":
                self._send_json(200, {
                    "status": "ok",
                    "service": "hyperion-tool-compiler-proxy",
                    "upstream": upstream_base,
                    "max_tools": max_tools,
                })
                return
            try:
                headers: dict[str, str] = {}
                auth = self.headers.get("Authorization")
                if auth:
                    headers["Authorization"] = auth
                req = urllib.request.Request(f"{upstream_base}{self.path}", headers=headers, method="GET")
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    data = resp.read()
                    self.send_response(resp.status)
                    self.send_header("Content-Type", resp.headers.get("Content-Type", "application/json"))
                    self.send_header("Content-Length", str(len(data)))
                    for k, v in CORS_HEADERS.items():
                        self.send_header(k, v)
                    self.end_headers()
                    self.wfile.write(data)
            except urllib.error.URLError as exc:
                self._send_json(502, {"error": f"Upstream unreachable at {upstream_base}: {exc.reason}"})

        def do_POST(self) -> None:  # noqa: N802
            length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(length) if length > 0 else b"{}"
            extra_headers: dict[str, str] = {}
            client_wants_stream = False

            if self.path.rstrip("/") == "/v1/chat/completions":
                try:
                    payload = json.loads(raw_body.decode("utf-8"))
                    client_wants_stream = isinstance(payload, dict) and payload.get("stream") is True
                    compiled_payload, stats = compile_chat_payload(payload, max_tools=max_tools)
                    raw_body = json.dumps(compiled_payload).encode("utf-8")
                    extra_headers = {
                        "X-Hyperion-Tools-In": str(stats["tools_in"]),
                        "X-Hyperion-Tools-Out": str(stats["tools_out"]),
                        "X-Hyperion-Tokens-In": str(stats["tokens_in"]),
                        "X-Hyperion-Tokens-Out": str(stats["tokens_out"]),
                        "X-Hyperion-Reduction-Pct": str(stats["reduction_pct"]),
                    }
                    if stats.get("compiled"):
                        print(
                            f"[Hyperion] {stats['tools_in']}->{stats['tools_out']} tools | "
                            f"~{stats['tokens_in']}->{stats['tokens_out']} tok ({stats['reduction_pct']}% saved) | "
                            f"picked={stats.get('selected')}"
                        )
                except json.JSONDecodeError:
                    self._send_json(400, {"error": "Invalid JSON body"})
                    return

            try:
                post_headers = {"Content-Type": self.headers.get("Content-Type", "application/json")}
                auth = self.headers.get("Authorization")
                if auth:
                    post_headers["Authorization"] = auth
                req = urllib.request.Request(
                    f"{upstream_base}{self.path}",
                    data=raw_body,
                    headers=post_headers,
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    resp_ct = resp.headers.get("Content-Type", "application/json")
                    is_stream = "text/event-stream" in resp_ct.lower() or client_wants_stream
                    if is_stream:
                        self.send_response(resp.status)
                        self.send_header("Content-Type", resp_ct)
                        self.send_header("Cache-Control", "no-cache")
                        for k, v in CORS_HEADERS.items():
                            self.send_header(k, v)
                        for k, v in extra_headers.items():
                            self.send_header(k, v)
                        self.end_headers()
                        self.wfile.flush()
                        reader = getattr(resp, "read1", resp.read)
                        while True:
                            chunk = reader(4096)
                            if not chunk:
                                break
                            self.wfile.write(chunk)
                            self.wfile.flush()
                        return
                    data = resp.read()
                    self.send_response(resp.status)
                    self.send_header("Content-Type", resp_ct)
                    self.send_header("Content-Length", str(len(data)))
                    for k, v in CORS_HEADERS.items():
                        self.send_header(k, v)
                    for k, v in extra_headers.items():
                        self.send_header(k, v)
                    self.end_headers()
                    self.wfile.write(data)
            except urllib.error.HTTPError as exc:
                err_data = exc.read()
                self.send_response(exc.code)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(err_data)))
                for k, v in CORS_HEADERS.items():
                    self.send_header(k, v)
                self.end_headers()
                self.wfile.write(err_data)
            except urllib.error.URLError as exc:
                self._send_json(502, {"error": f"Upstream unreachable at {upstream_base}: {exc.reason}"})

        def log_message(self, fmt: str, *args: Any) -> None:  # quiet default HTTP spam
            return

    server = ThreadingHTTPServer((host, port), HyperionProxyHandler)
    print(f"Hyperion Tool Compiler Proxy listening on http://{host}:{port}/v1")
    print(f"Forwarding to upstream: {upstream_base} (max_tools={max_tools})")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping Hyperion proxy.")
    finally:
        server.server_close()
