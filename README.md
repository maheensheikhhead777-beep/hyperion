# HYPERION v1.0.0 — The Small-Model Tool Compiler

> *"The model isn't the bottleneck, the interface is."*

A lightweight zero-dependency Python proxy that sits between AI agents (Hermes, Cline, OpenCode) and OpenAI-compatible local runners (Ollama, LM Studio, `llama.cpp`, Jan). It cuts 40+ bloated tool schemas down to the top 1–3 compact strict tools per turn.

![How Hyperion works](./hyperion/web/public/images/architecture.svg)

![HYPERION v1.0.0 benchmark snapshot](./hyperion/web/public/images/benchmark.svg)

## Download

Get `hyperion-v1.0.zip` from [GitHub Releases v1.0.0](https://github.com/maheensheikhhead777-beep/hyperion/releases/tag/v1.0.0).

## Quickstart

```bash
unzip hyperion-v1.0.zip
cd hyperion/engine
python -m hyperion_engine.cli serve --upstream http://127.0.0.1:11434 --port 8787 --max-tools 3
```

Point your agent Base URL to `http://127.0.0.1:8787/v1`.

## Verified Numbers

- Router hit rate: **14/15 (93.3%)** combined — 10/10 core, 4/5 unseen.
- Token savings: **126,105 → 3,781 ~tokens** (minified vs. minified, 97.0% avg saved vs. full registry, 62.4% avg saved vs. selected raw).
- Live Ollama benchmark: **pending local run**.

## Docs

Full docs, layout, and tests: [`./hyperion/README.md`](./hyperion/README.md).
