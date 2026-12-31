"""Unit tests for hyperion_engine (including OpenAI proxy compiler)."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from hyperion_engine.benchmark import run_benchmark
from hyperion_engine.compiler import compile_bundle, compile_tool, estimate_tokens
from hyperion_engine.proxy import compile_chat_payload
from hyperion_engine.router import load_registry
from hyperion_engine.validator import rollback_snapshot, snapshot_file, validate_tool_call


class TestHyperionEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.registry = load_registry()

    def test_registry_has_40_tools(self) -> None:
        self.assertEqual(len(self.registry), 40)
        names = {t["name"] for t in self.registry}
        self.assertEqual(len(names), 40)

    def test_token_estimator(self) -> None:
        self.assertEqual(estimate_tokens(""), 0)
        self.assertEqual(estimate_tokens("abcd"), 1)
        self.assertEqual(estimate_tokens("abcde"), 2)

    def test_apples_to_apples_schema_compiler(self) -> None:
        write_tool = next(t for t in self.registry if t["name"] == "fs_write_file")
        compiled = compile_tool(write_tool)
        self.assertNotIn("\n  ", compiled["raw_minified"])
        self.assertLess(compiled["compiled_total_tokens"], compiled["raw_tokens"])
        self.assertIn("hint", compiled["compiled_object"])
        bundle = compile_bundle([write_tool], self.registry)
        self.assertGreater(bundle["reduction_vs_registry_pct"], 85.0)

    def test_proxy_filters_and_compacts_openai_tools(self) -> None:
        openai_tools = [
            {
                "type": "function",
                "function": {
                    "name": t["name"],
                    "description": t["description"],
                    "parameters": t["parameters"],
                },
            }
            for t in self.registry
        ]
        payload = {
            "model": "llama3.2:3b",
            "messages": [{"role": "user", "content": "Check git diff before committing my staged changes"}],
            "tools": openai_tools,
        }
        out, stats = compile_chat_payload(payload, max_tools=3)
        self.assertTrue(stats["compiled"])
        self.assertEqual(stats["tools_in"], 40)
        self.assertEqual(stats["tools_out"], 3)
        self.assertLess(stats["tokens_out"], stats["tokens_in"])
        self.assertEqual(len(out["tools"]), 3)
        self.assertIn("git_diff", [t["function"]["name"] for t in out["tools"]])

    def test_validator_errors_gates_and_real_rollback(self) -> None:
        write_tool = next(t for t in self.registry if t["name"] == "fs_write_file")
        shell_tool = next(t for t in self.registry if t["name"] == "shell_exec")
        active = [write_tool, shell_tool]

        fenced = "```json\n" + json.dumps({"tool": "fs_write_file", "args": write_tool["sampleArgs"]}) + "\n```"
        ok_rev = validate_tool_call(fenced, active)
        self.assertTrue(ok_rev["valid"])
        self.assertTrue(ok_rev["extracted_from_fence"])
        self.assertEqual(ok_rev["mode"], "reversible_snapshot")

        ok_irr = validate_tool_call(json.dumps({"tool": "shell_exec", "args": shell_tool["sampleArgs"]}), active)
        self.assertTrue(ok_irr["valid"])
        self.assertEqual(ok_irr["mode"], "irreversible_gate")

        bad_json = validate_tool_call("{tool: broken", active)
        self.assertFalse(bad_json["valid"])
        self.assertEqual(bad_json["issues"][0]["code"], "INVALID_JSON")
        self.assertNotIn("JSONDecodeError", bad_json["retry_prompt"])

        missing = validate_tool_call(json.dumps({"tool": "fs_write_file", "args": {"path": "a.md"}}), active)
        self.assertFalse(missing["valid"])
        self.assertTrue(any(i["code"] == "MISSING_REQUIRED_FIELD" for i in missing["issues"]))

        wrong_type = validate_tool_call(json.dumps({"tool": "shell_exec", "args": {"command": 123}}), active)
        self.assertFalse(wrong_type["valid"])
        self.assertTrue(any(i["code"] == "TYPE_MISMATCH" for i in wrong_type["issues"]))

        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            target = tmp_dir / "note.txt"
            target.write_text("original", encoding="utf-8")
            snap = snapshot_file(target, undo_dir=tmp_dir / ".undo")
            target.write_text("modified", encoding="utf-8")
            rollback_snapshot(snap["snapshot_id"], undo_dir=tmp_dir / ".undo")
            self.assertEqual(target.read_text(encoding="utf-8"), "original")

    def test_benchmark_15_tasks(self) -> None:
        report = run_benchmark(max_tools=3, live=False, registry=self.registry)
        self.assertEqual(report["task_count"], 15)
        self.assertEqual(report["registry_tool_count"], 40)
        self.assertIsNone(report["totals"]["live_ollama"])
        self.assertGreaterEqual(report["totals"]["router_hit_count"], 12)


if __name__ == "__main__":
    unittest.main()
