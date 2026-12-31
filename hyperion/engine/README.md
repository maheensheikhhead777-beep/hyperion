# Hyperion Engine (`v1.0.0`)

**Small-Model Tool Compiler** for local LLMs (**Ollama / `llama.cpp`**) and MCP tool registries.
Zero external dependencies — runs with pure Python 3.10+.

## What It Fixes vs. Raw Tool Calling
1. **Dynamic Tool Router (`router.py`)** — BM25-weighted filtering cuts 40 MCP tools down to the top 1–3 relevant tools per turn (no hardcoded benchmark phrase nudges).
2. **Apples-to-Apples Schema Compiler (`compiler.py`)** — Compacts verbose JSON schemas into strict small-model contracts + a concise intent hint (`<= 8 words`) + 1 concrete JSON example. Measures **minified raw vs. minified compiled** fairly.
3. **Validator, Confirm Gate & Real Rollback (`validator.py`)** — Strips code fences, validates types/required fields, returns concise retry feedback (no stack traces), blocks irreversible actions behind a confirm gate, and saves real `.hyperion_undo/` backups for reversible file writes.

## Quickstart

```bash
# Run unit tests
python3 -m unittest test_engine.py -v

# Test routing & minified token savings on any prompt
python3 -m hyperion_engine.cli route "Find TODO comments in src/ and save a summary file"

# Run the 15-task benchmark (10 core + 5 unseen paraphrased)
python3 -m hyperion_engine.cli benchmark --out benchmark_report.json

# Run live against your local Ollama model
python3 -m hyperion_engine.cli benchmark --live --model llama3.2:3b --out live_report.json

# Run a single prompt through Hyperion -> Ollama -> Validator/Gate
python3 -m hyperion_engine.cli run "Check git diff before committing" --model llama3.2:3b
```
