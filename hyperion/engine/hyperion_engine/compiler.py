"""Schema compiler with honest minified-raw vs minified-compiled token accounting."""

from __future__ import annotations

import json
import math
from typing import Any


def estimate_tokens(text: str) -> int:
    """Transparent ~4 chars/token estimator."""
    if not text:
        return 0
    return math.ceil(len(text) / 4)


def reduction_pct(before: int, after: int) -> float:
    if before <= 0:
        return 0.0
    return round(((before - after) / before) * 100.0, 1)


def _compact_json(obj: Any) -> str:
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False)


def _compact_param(prop: dict[str, Any], is_required: bool) -> str | dict[str, Any]:
    base_type = str(prop.get("type", "string"))
    typed = base_type if is_required else f"{base_type}?"
    enum_vals = prop.get("enum")
    items = prop.get("items")

    if not enum_vals and not (base_type == "array" and isinstance(items, dict)):
        return typed

    spec: dict[str, Any] = {"type": typed}
    if enum_vals:
        spec["enum"] = enum_vals
    if base_type == "array" and isinstance(items, dict):
        spec["items"] = items.get("type", "string")
    return spec


def _short_hint(tool: dict[str, Any], max_words: int = 8) -> str:
    """Keep a tiny intent hint (<= 8 words) so small models don't guess ambiguous tools."""
    desc = str(tool.get("description", "")).strip()
    if not desc:
        return ""
    first_sentence = desc.split(".")[0].strip()
    words = first_sentence.split()
    return " ".join(words[:max_words])


def compile_tool(tool: dict[str, Any], include_hint: bool = True) -> dict[str, Any]:
    raw_obj = {
        "name": tool["name"],
        "description": tool.get("description", ""),
        "inputSchema": tool.get("parameters", {}),
    }

    params = tool.get("parameters", {})
    props = params.get("properties", {})
    required = list(params.get("required", []))
    required_set = set(required)

    compact_args = {
        name: _compact_param(defn, name in required_set)
        for name, defn in props.items()
    }

    compiled_obj: dict[str, Any] = {
        "tool": tool["name"],
        "safety": tool.get("safetyClass", "reversible"),
        "args": compact_args,
        "required": required,
    }
    if include_hint:
        hint = _short_hint(tool)
        if hint:
            compiled_obj["hint"] = hint

    example_call = {
        "tool": tool["name"],
        "args": tool.get("sampleArgs", {}),
    }

    # Apples-to-apples: BOTH raw and compiled are minified JSON
    raw_minified = _compact_json(raw_obj)
    compiled_minified = _compact_json(compiled_obj)
    example_minified = _compact_json(example_call)

    raw_tokens = estimate_tokens(raw_minified)
    compiled_tokens = estimate_tokens(compiled_minified)
    example_tokens = estimate_tokens(example_minified)
    total_compiled_tokens = compiled_tokens + example_tokens

    return {
        "name": tool["name"],
        "domain": tool.get("tags", {}).get("domain", ""),
        "safety_class": tool.get("safetyClass", "reversible"),
        "compiled_object": compiled_obj,
        "example_call": example_call,
        "raw_minified": raw_minified,
        "compiled_minified": compiled_minified,
        "example_minified": example_minified,
        "raw_tokens": raw_tokens,
        "compiled_tokens": compiled_tokens,
        "example_tokens": example_tokens,
        "compiled_total_tokens": total_compiled_tokens,
        "saved_tokens": max(0, raw_tokens - total_compiled_tokens),
        "reduction_pct": reduction_pct(raw_tokens, total_compiled_tokens),
    }


def compile_bundle(selected_tools: list[dict[str, Any]], full_registry: list[dict[str, Any]]) -> dict[str, Any]:
    full_raw_payload = [
        {
            "name": t["name"],
            "description": t.get("description", ""),
            "inputSchema": t.get("parameters", {}),
        }
        for t in full_registry
    ]
    registry_raw_minified = _compact_json(full_raw_payload)
    registry_raw_tokens = estimate_tokens(registry_raw_minified)

    compiled_tools = [compile_tool(t) for t in selected_tools]
    selected_raw_tokens = sum(t["raw_tokens"] for t in compiled_tools)
    compiled_only_tokens = sum(t["compiled_tokens"] for t in compiled_tools)
    compiled_with_examples_tokens = sum(t["compiled_total_tokens"] for t in compiled_tools)

    return {
        "tools": compiled_tools,
        "registry_raw_tokens": registry_raw_tokens,
        "selected_raw_tokens": selected_raw_tokens,
        "compiled_only_tokens": compiled_only_tokens,
        "compiled_with_examples_tokens": compiled_with_examples_tokens,
        "saved_vs_registry_tokens": max(0, registry_raw_tokens - compiled_with_examples_tokens),
        "reduction_vs_registry_pct": reduction_pct(registry_raw_tokens, compiled_with_examples_tokens),
        "saved_vs_selected_raw_tokens": max(0, selected_raw_tokens - compiled_with_examples_tokens),
        "reduction_vs_selected_raw_pct": reduction_pct(selected_raw_tokens, compiled_with_examples_tokens),
    }
