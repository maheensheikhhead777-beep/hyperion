# HYPERION v1.0 — The Small-Model Tool Compiler

![How Hyperion Works With Ollama / llama.cpp](web/public/images/architecture.svg)

![HYPERION v1.0.0 — Verified Benchmark Snapshot](web/public/images/benchmark.svg)

> *"The model isn't the bottleneck, the interface is."*

Hyperion is **not** a standalone AI agent framework competing with Hermes, Cline, or OpenCode. It is a lightweight **Tool Compiler** that sits between bloated tool registries (MCP / OpenAI tool arrays) and small local LLMs (**Ollama / `llama.cpp`**), cutting 40+ schemas down to the top 1–3 compact strict tools per turn.

## Repository Layout

| Folder | Purpose | Stack |
|---|---|---|
| `engine/` | The real local Tool Compiler CLI & drop-in OpenAI-compatible proxy (`http://127.0.0.1:8787/v1`) | Zero-dependency Python 3.10+ |
| `web/` | Interactive showcase, live browser Ollama benchmark runner, and download site (polish in Freebuff & deploy to Vercel/GitHub Pages) | Vite + React 19 + TypeScript + Tailwind v4 |

## Quickstart — `engine/` (Real Local Product)

```bash
cd engine

# 1. Run unit tests (6/6 passing)
python3 -m unittest test_engine.py -v

# 2. Start the drop-in proxy in front of local Ollama (point Hermes/Cline/OpenCode to http://127.0.0.1:8787/v1)
python3 -m hyperion_engine.cli serve --upstream http://127.0.0.1:11434 --port 8787 --max-tools 3

# 3. Inspect routing & minified token savings on any prompt
python3 -m hyperion_engine.cli route "Check git diff before committing"

# 4. Run the live 15-task benchmark against your local Ollama model
python3 -m hyperion_engine.cli benchmark --live --model llama3.2:3b --out live_report.json
```

## Quickstart — `web/` (Showcase & Live Browser Benchmark)

```bash
cd web
npm install
npm test
npm run build
```

For browser-to-Ollama live benchmarks, start Ollama with CORS enabled:
```bash
OLLAMA_ORIGINS="*" ollama serve
```

## Honest Benchmark Numbers (Minified vs. Minified, 40 Tools, Top-3)
- **Zero hardcoded router boosts** — general BM25-weighted field scoring + symmetric synonyms.
- **Router hit rate:** **14/15 (93.3%)** combined — **10/10 core**, **4/5 unseen paraphrased**.
- **Token math (`Math.ceil(len(minified_json) / 4)`):**
  - `engine/` (Python): **126,105 → 3,781 ~tokens** (**97.0% avg saved** vs. full 40-tool registry; **62.4% avg saved** vs. selected raw schemas).
  - `web/` (TypeScript): **126,105 → 3,642 ~tokens** (**97.1% avg saved** vs. full 40-tool registry; **64.1% avg saved** vs. selected raw schemas).
- **Live model latency & pass rate:** Pending local Ollama run (`null` until measured on real hardware).

## Downloads
Get **`hyperion-v1.0.zip`** on GitHub Releases: https://github.com/maheensheikhhead777-beep/hyperion/releases
