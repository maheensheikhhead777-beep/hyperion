"""CLI entrypoint for Hyperion Tool Compiler engine."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .benchmark import run_benchmark
from .compiler import compile_bundle
from .ollama_client import DEFAULT_OLLAMA_URL, chat, check_connection
from .proxy import DEFAULT_HOST, DEFAULT_PORT, DEFAULT_UPSTREAM, serve_proxy
from .router import load_registry, route_tools
from .validator import rollback_snapshot, validate_tool_call


def _cmd_route(args: argparse.Namespace) -> int:
    registry = load_registry(args.registry)
    res = route_tools(args.prompt, registry, max_tools=args.max_tools)
    selected = [m["tool"] for m in res["selected"]]
    bundle = compile_bundle(selected, registry)

    print(f"Scanned {res['scanned_count']} tools -> selected top {len(selected)}:")
    for item in res["selected"]:
        print(f"  - {item['tool']['name']} (score={item['score']}, safety={item['tool']['safetyClass']}, matched={item['matched_terms']})")
    print(
        f"\nTokens (minified vs minified): "
        f"registry={bundle['registry_raw_tokens']} | "
        f"selected_raw={bundle['selected_raw_tokens']} | "
        f"compiled+hint+ex={bundle['compiled_with_examples_tokens']} "
        f"({bundle['reduction_vs_registry_pct']}% vs full registry, "
        f"{bundle['reduction_vs_selected_raw_pct']}% vs selected raw)"
    )
    print("\nCompiled tools:")
    for ct in bundle["tools"]:
        print(f"  {ct['compiled_minified']}")
        print(f"  EX: {ct['example_minified']}")
    return 0


def _cmd_benchmark(args: argparse.Namespace) -> int:
    registry = load_registry(args.registry)
    if args.live:
        ok, info = check_connection(args.ollama_url)
        if not ok:
            print(f"Error: {info}", file=sys.stderr)
            return 1
        if not args.model:
            print(f"Error: --model is required with --live. Installed models: {info}", file=sys.stderr)
            return 1

    report = run_benchmark(
        max_tools=args.max_tools,
        live=args.live,
        model=args.model,
        ollama_url=args.ollama_url,
        registry=registry,
    )
    t = report["totals"]
    print(f"Hyperion Benchmark ({report['task_count']} tasks, {report['registry_tool_count']} tools, top-{report['max_tools']})")
    print(f"  Router hits:   {t['router_hit_count']}/{report['task_count']} ({t['router_hit_rate_pct']}%)  [core {t['core_hit_count']} | unseen {t['unseen_hit_count']}]")
    print(f"  Tokens (min):  registry={t['total_registry_raw_tokens']} -> compiled={t['total_compiled_tokens']}  (avg {t['avg_reduction_vs_registry_pct']}% saved vs full registry)")
    print(f"  Selected raw:  {t['total_selected_raw_tokens']} -> compiled={t['total_compiled_tokens']}  (avg {t['avg_reduction_vs_selected_pct']}% saved vs selected raw)")
    if t["live_ollama"]:
        lo = t["live_ollama"]
        print(f"  Live Ollama ({lo['model']}): raw={lo['raw_pass_count']}/{report['task_count']} ({lo['raw_avg_latency_ms']} ms) | hyperion={lo['hyperion_pass_count']}/{report['task_count']} ({lo['hyperion_avg_latency_ms']} ms)")
    else:
        print("  Live Ollama:   pending (run with --live --model <name>)")

    if args.out:
        Path(args.out).write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"\nSaved report -> {args.out}")
    return 0


def _cmd_run(args: argparse.Namespace) -> int:
    ok, info = check_connection(args.ollama_url)
    if not ok:
        print(f"Error: {info}", file=sys.stderr)
        return 1

    registry = load_registry(args.registry)
    res = route_tools(args.prompt, registry, max_tools=args.max_tools)
    selected = [m["tool"] for m in res["selected"]]
    bundle = compile_bundle(selected, registry)

    lines = [f"TOOL: {ct['compiled_minified']}\nEX: {ct['example_minified']}" for ct in bundle["tools"]]
    messages = [
        {"role": "system", "content": "Available tools:\n" + "\n".join(lines) + '\nRespond ONLY with valid JSON: {"tool":"<name>","args":{...}}.'},
        {"role": "user", "content": args.prompt},
    ]

    for attempt in range(1, args.retries + 2):
        resp = chat(args.model, messages, base_url=args.ollama_url)
        val = validate_tool_call(resp["content"], selected)
        print(f"[Attempt {attempt}] {resp['latency_ms']} ms | prompt_tokens={resp['prompt_eval_count']} | valid={val['valid']}")
        if val["valid"]:
            print(f"Tool:   {val['tool']} ({val['safety_class']})")
            print(f"Args:   {json.dumps(val['args'])}")
            if val["mode"] == "irreversible_gate":
                print("GATE:   Irreversible action blocked pending explicit user confirmation.")
            else:
                print("STATUS: Valid reversible tool call ready to execute with snapshot rollback.")
            return 0
        messages.append({"role": "assistant", "content": resp["content"]})
        messages.append({"role": "user", "content": val["retry_prompt"]})

    print("Failed after retries. Last issues:", val["issues"], file=sys.stderr)
    return 1


def _cmd_serve(args: argparse.Namespace) -> int:
    serve_proxy(
        host=args.host,
        port=args.port,
        upstream=args.upstream,
        max_tools=args.max_tools,
    )
    return 0


def _cmd_undo(args: argparse.Namespace) -> int:
    outcome = rollback_snapshot(args.snapshot_id)
    print(json.dumps(outcome, indent=2))
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="hyperion", description="Hyperion Small-Model Tool Compiler CLI")
    parser.add_argument("--registry", default=None, help="Path to custom MCP tool registry JSON")
    sub = parser.add_subparsers(dest="command", required=True)

    p_route = sub.add_parser("route", help="Route a prompt to top-K tools and inspect compiled schemas")
    p_route.add_argument("prompt")
    p_route.add_argument("--max-tools", type=int, default=3)
    p_route.set_defaults(func=_cmd_route)

    p_bench = sub.add_parser("benchmark", help="Run the 15-task benchmark (optional --live Ollama)")
    p_bench.add_argument("--max-tools", type=int, default=3)
    p_bench.add_argument("--live", action="store_true")
    p_bench.add_argument("--model", default=None)
    p_bench.add_argument("--ollama-url", default=DEFAULT_OLLAMA_URL)
    p_bench.add_argument("--out", default=None, help="Write JSON report to path")
    p_bench.set_defaults(func=_cmd_benchmark)

    p_run = sub.add_parser("run", help="Compile, send to local Ollama, validate, and retry if needed")
    p_run.add_argument("prompt")
    p_run.add_argument("--model", required=True)
    p_run.add_argument("--max-tools", type=int, default=3)
    p_run.add_argument("--retries", type=int, default=2)
    p_run.add_argument("--ollama-url", default=DEFAULT_OLLAMA_URL)
    p_run.set_defaults(func=_cmd_run)

    p_serve = sub.add_parser("serve", help="Start drop-in OpenAI-compatible Tool Compiler proxy")
    p_serve.add_argument("--host", default=DEFAULT_HOST)
    p_serve.add_argument("--port", type=int, default=DEFAULT_PORT)
    p_serve.add_argument("--upstream", default=DEFAULT_UPSTREAM)
    p_serve.add_argument("--max-tools", type=int, default=3)
    p_serve.set_defaults(func=_cmd_serve)

    p_undo = sub.add_parser("undo", help="Rollback a local file snapshot created by Hyperion")
    p_undo.add_argument("snapshot_id")
    p_undo.set_defaults(func=_cmd_undo)

    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
