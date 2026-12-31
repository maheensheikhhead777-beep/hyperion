"""15-task benchmark harness: 10 core tasks + 5 unseen paraphrased tasks."""

from __future__ import annotations

import json
import time
from typing import Any

from .compiler import compile_bundle
from .ollama_client import DEFAULT_OLLAMA_URL, chat
from .router import load_registry, route_tools
from .validator import validate_tool_call

BENCHMARK_TASKS: list[dict[str, Any]] = [
    # 10 core tasks
    {
        "id": "core_01",
        "split": "core",
        "prompt": "Find TODO comments in src/ and save a summary file",
        "expected_tools": ["search_grep", "fs_write_file"],
    },
    {
        "id": "core_02",
        "split": "core",
        "prompt": "Read lines 1 to 60 of src/compiler/router.ts",
        "expected_tools": ["fs_read_file"],
    },
    {
        "id": "core_03",
        "split": "core",
        "prompt": "Edit src/config.ts to replace MAX_TOOLS = 5 with MAX_TOOLS = 3",
        "expected_tools": ["fs_patch_file"],
    },
    {
        "id": "core_04",
        "split": "core",
        "prompt": "Check git diff before committing my staged changes",
        "expected_tools": ["git_diff", "git_status"],
    },
    {
        "id": "core_05",
        "split": "core",
        "prompt": "Delete temp cache folder with shell command",
        "expected_tools": ["shell_exec", "fs_delete_file"],
    },
    {
        "id": "core_06",
        "split": "core",
        "prompt": "Search web for SQLite WAL mode notes",
        "expected_tools": ["web_search", "web_fetch_page"],
    },
    {
        "id": "core_07",
        "split": "core",
        "prompt": "Create a backup note of my config in markdown vault",
        "expected_tools": ["notes_create"],
    },
    {
        "id": "core_08",
        "split": "core",
        "prompt": "Query database table jobs using read-only SQL select",
        "expected_tools": ["db_query_select", "db_list_tables"],
    },
    {
        "id": "core_09",
        "split": "core",
        "prompt": "Send status email to Alex about the compiler prototype",
        "expected_tools": ["email_send"],
    },
    {
        "id": "core_10",
        "split": "core",
        "prompt": "Check local CPU, memory RAM, and Ollama processes",
        "expected_tools": ["sys_get_metrics", "sys_list_processes"],
    },
    # 5 unseen paraphrased tasks (honest generalization check)
    {
        "id": "unseen_01",
        "split": "unseen",
        "prompt": "Look through the codebase for deprecated warnings",
        "expected_tools": ["search_grep", "search_files"],
    },
    {
        "id": "unseen_02",
        "split": "unseen",
        "prompt": "Open package.json so I can inspect the scripts section",
        "expected_tools": ["fs_read_file"],
    },
    {
        "id": "unseen_03",
        "split": "unseen",
        "prompt": "Show me what changed in the repo since last commit",
        "expected_tools": ["git_diff", "git_status", "git_log"],
    },
    {
        "id": "unseen_04",
        "split": "unseen",
        "prompt": "Drop a quick memo in my markdown folder about Friday's release",
        "expected_tools": ["notes_create", "fs_write_file"],
    },
    {
        "id": "unseen_05",
        "split": "unseen",
        "prompt": "Wipe the old build artifacts using the terminal",
        "expected_tools": ["shell_exec", "fs_delete_file"],
    },
]


def _build_raw_prompt(user_prompt: str, registry: list[dict[str, Any]]) -> list[dict[str, str]]:
    schemas = json.dumps(
        [{"name": t["name"], "description": t.get("description", ""), "inputSchema": t.get("parameters", {})} for t in registry],
        separators=(",", ":"),
    )
    sys_msg = (
        'You have these tools (JSON): ' + schemas + '\n'
        'Pick the best tool and respond ONLY with valid JSON: {"tool":"<name>","args":{...}}.'
    )
    return [{"role": "system", "content": sys_msg}, {"role": "user", "content": user_prompt}]


def _build_compiled_prompt(user_prompt: str, bundle: dict[str, Any]) -> list[dict[str, str]]:
    lines = []
    for ct in bundle["tools"]:
        lines.append(f"TOOL: {ct['compiled_minified']}\nEX: {ct['example_minified']}")
    sys_msg = (
        "Available tools:\n" + "\n".join(lines) + "\n"
        'Respond ONLY with valid JSON: {"tool":"<name>","args":{...}}.'
    )
    return [{"role": "system", "content": sys_msg}, {"role": "user", "content": user_prompt}]


def run_benchmark(
    max_tools: int = 3,
    live: bool = False,
    model: str | None = None,
    ollama_url: str = DEFAULT_OLLAMA_URL,
    registry: list[dict[str, Any]] | None = None,
    tasks: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    reg = registry if registry is not None else load_registry()
    task_list = tasks if tasks is not None else BENCHMARK_TASKS

    results: list[dict[str, Any]] = []
    for task in task_list:
        route = route_tools(task["prompt"], reg, max_tools=max_tools)
        selected_schemas = [m["tool"] for m in route["selected"]]
        selected_names = [s["name"] for s in selected_schemas]
        bundle = compile_bundle(selected_schemas, reg)

        hit_rank = None
        for idx, name in enumerate(selected_names, start=1):
            if name in task["expected_tools"]:
                hit_rank = idx
                break

        row: dict[str, Any] = {
            "id": task["id"],
            "split": task.get("split", "core"),
            "prompt": task["prompt"],
            "expected_tools": task["expected_tools"],
            "selected_tools": selected_names,
            "router_hit": hit_rank is not None,
            "hit_rank": hit_rank,
            "registry_raw_tokens": bundle["registry_raw_tokens"],
            "selected_raw_tokens": bundle["selected_raw_tokens"],
            "compiled_tokens": bundle["compiled_with_examples_tokens"],
            "reduction_vs_registry_pct": bundle["reduction_vs_registry_pct"],
            "reduction_vs_selected_pct": bundle["reduction_vs_selected_raw_pct"],
            "live_raw": None,
            "live_hyperion": None,
        }

        if live and model:
            raw_resp = chat(model, _build_raw_prompt(task["prompt"], reg), base_url=ollama_url)
            raw_val = validate_tool_call(raw_resp["content"], reg)
            raw_ok = bool(raw_val["valid"] and raw_val.get("tool") in task["expected_tools"])

            hyp_resp = chat(model, _build_compiled_prompt(task["prompt"], bundle), base_url=ollama_url)
            hyp_val = validate_tool_call(hyp_resp["content"], selected_schemas)
            hyp_ok = bool(hyp_val["valid"] and hyp_val.get("tool") in task["expected_tools"])

            row["live_raw"] = {
                "latency_ms": raw_resp["latency_ms"],
                "prompt_eval_count": raw_resp["prompt_eval_count"],
                "valid_json": raw_val["valid"],
                "picked_tool": raw_val.get("tool"),
                "passed": raw_ok,
            }
            row["live_hyperion"] = {
                "latency_ms": hyp_resp["latency_ms"],
                "prompt_eval_count": hyp_resp["prompt_eval_count"],
                "valid_json": hyp_val["valid"],
                "picked_tool": hyp_val.get("tool"),
                "passed": hyp_ok,
            }

        results.append(row)

    total = len(results)
    core_rows = [r for r in results if r["split"] == "core"]
    unseen_rows = [r for r in results if r["split"] == "unseen"]
    router_hits = sum(1 for r in results if r["router_hit"])
    core_hits = sum(1 for r in core_rows if r["router_hit"])
    unseen_hits = sum(1 for r in unseen_rows if r["router_hit"])

    live_summary = None
    if live and model:
        live_summary = {
            "model": model,
            "raw_pass_count": sum(1 for r in results if r["live_raw"]["passed"]),
            "hyperion_pass_count": sum(1 for r in results if r["live_hyperion"]["passed"]),
            "raw_avg_latency_ms": round(sum(r["live_raw"]["latency_ms"] for r in results) / total, 1),
            "hyperion_avg_latency_ms": round(sum(r["live_hyperion"]["latency_ms"] for r in results) / total, 1),
        }

    return {
        "schema_version": "1.0",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "token_estimator": "Math.ceil(len(minified_json) / 4) — apples-to-apples minified raw vs minified compiled (with 8-word hint + 1 example)",
        "max_tools": max_tools,
        "registry_tool_count": len(reg),
        "task_count": total,
        "totals": {
            "total_registry_raw_tokens": sum(r["registry_raw_tokens"] for r in results),
            "total_selected_raw_tokens": sum(r["selected_raw_tokens"] for r in results),
            "total_compiled_tokens": sum(r["compiled_tokens"] for r in results),
            "avg_reduction_vs_registry_pct": round(sum(r["reduction_vs_registry_pct"] for r in results) / total, 1) if total else 0.0,
            "avg_reduction_vs_selected_pct": round(sum(r["reduction_vs_selected_pct"] for r in results) / total, 1) if total else 0.0,
            "router_hit_count": router_hits,
            "router_hit_rate_pct": round((router_hits / total) * 100, 1) if total else 0.0,
            "core_hit_count": f"{core_hits}/{len(core_rows)}",
            "unseen_hit_count": f"{unseen_hits}/{len(unseen_rows)}",
            "live_ollama": live_summary,
        },
        "tasks": results,
    }
