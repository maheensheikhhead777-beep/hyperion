# HYPERION — Small-Model Tool Compiler (v1.0)

> **The model isn't the bottleneck, the interface is.**

## What Hyperion Is

Hyperion is **not** a standalone AI agent framework competing with Hermes, Cline, or OpenCode. It is a lightweight **Small-Model Tool Compiler** middleware layer that sits between bloated MCP tool servers (30–100 verbose JSON schemas) and local 3B–8B LLMs running on Ollama or llama.cpp.

For each user turn, Hyperion:

1. **Routes** the full registry down to the top `K` (1–5, default 3) candidate tools using deterministic, general-purpose BM25-weighted scoring and symmetric verb/noun synonym groups — no hardcoded task-phrase boosts and no hidden router LLM call.
2. **Compiles** each selected verbose MCP JSON schema into a compact strict contract with a short disambiguation `hint` (≤ 8 words) and 1 concrete JSON call example.
3. **Validates & Gates** raw model output JSON (including markdown code fences), emitting concise small-model retry prompts on failure, reversible before/after diff snapshots for local edits, and a Dry-Run / Confirm Gate for irreversible actions.

## Honest Token Benchmark Methodology

Every `~tokens` metric in Hyperion is calculated live in the browser from the actual tool JSON strings:

- **Apples-to-Apples Serialization**: Both the raw MCP schema(s) and the compiled Hyperion schema(s) + hint + 1-shot example are **minified** with `JSON.stringify(...)` before counting tokens. Pretty-printed JSON is used strictly for visual readability inside code viewers.
- **Estimator**: `Math.ceil(minifiedJson.length / 4)`, always labeled `~tokens`.
- **Two Benchmark Suites (15 Tasks Total)**:
  - **Core Suite (10 tasks)**: Everyday local-laptop tasks across file I/O, search, git, shell, web, notes, SQLite, email, and system diagnostics.
  - **Unseen Paraphrased Suite (5 tasks)**: Deliberately avoids tool names and schema keywords to honestly stress-test router generalization.
- **Zero Fabricated Metrics**: Model latency (`live_latency_ms`), `prompt_eval_count`, and pass rate remain `null` until you execute a real run against your own local Ollama server.

## How to Connect Local Ollama

Hyperion runs 100% client-side in your browser. To run live **Raw (all 40 schemas) vs. Hyperion (Top-K compiled schemas)** benchmarks against a local model:

1. Install Ollama and pull a local 3B–8B model, for example:
   ```bash
   ollama pull llama3.2:3b
   ollama pull qwen2.5-coder:7b
   ```
2. Start Ollama with browser CORS enabled so the web app can call `http://localhost:11434`:
   ```bash
   OLLAMA_ORIGINS="*" ollama serve
   ```
3. Open the **Benchmark** tab, verify your Ollama URL and model name, click **Test Ollama Connection**, select the tasks you want to test, and click **Run Live Benchmark (Ollama)**.
4. Click **Export JSON** to download both the minified schema/token metrics and your real measured Ollama latency, `prompt_eval_count`, valid-JSON rate, and tool-hit rate.

## Local Development

```bash
npm install
npm run test     # Runs src/compiler/compiler.test.ts via node:test
npm run lint     # Type-checks with tsc --noEmit
npm run build    # Builds static bundle into dist/
npm run dev      # Starts Vite dev server on port 3000
```

## Architecture

The compiler engine lives in pure, UI-independent TypeScript modules under `src/compiler/`:

- `src/compiler/registry.ts` — 40 realistic MCP-style tool schemas across 10 domains
- `src/compiler/router.ts` — BM25-weighted tool router with symmetric synonym groups
- `src/compiler/schemaCompiler.ts` — Minified schema compactor with `<= 8`-word hints and micro-examples
- `src/compiler/validator.ts` — JSON/type validator, retry formatter, rollback snapshots, and confirm gate
- `src/compiler/benchmark.ts` — 15-task evaluation suite (10 core + 5 unseen paraphrased)
- `src/compiler/ollamaClient.ts` — Zero-dependency browser client for live local Ollama benchmarks

## Download & Releases

https://github.com/maheensheikhhead777-beep/hyperion/releases
