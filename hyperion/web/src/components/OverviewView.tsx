import { ArrowRight, ExternalLink, ShieldCheck, Terminal } from 'lucide-react';
import type { ActiveTab } from './TopNav';
import { CopyButton } from './CopyButton';

interface OverviewViewProps {
  onNavigate: (tab: ActiveTab) => void;
}

// Swap this one constant to point at your published GitHub Releases page.
const GITHUB_RELEASES_URL = 'https://github.com/maheensheikhhead777-beep/hyperion/releases';

const QUICKSTART_COMMAND = 'python3 -m hyperion_engine.cli serve';

export function OverviewView({ onNavigate }: OverviewViewProps) {
  return (
    <div className="mx-auto max-w-[1120px] px-5 py-10 sm:py-16">
      {/* Positioning Hero */}
      <section className="pb-12 sm:pb-16">
        <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-dim">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />
          Small-Model Tool Compiler · MCP ↔ Ollama / llama.cpp
        </p>
        <h1
          className="mt-5 max-w-3xl text-[36px] font-semibold leading-[1.05] tracking-[-0.035em] text-ink sm:text-[56px]"
          style={{ textWrap: 'balance' }}
        >
          The model isn&apos;t the bottleneck, the interface is.
        </h1>
        <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-muted sm:text-base">
          Hyperion is a lightweight compiler layer between bloated MCP tool servers (30–100 verbose JSON schemas) and local 3B–8B models. It emits only the top 1–3 compact, strict contracts per turn, with validation, concise retry feedback, and reversible file-edit rollback.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={() => onNavigate('lab')}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-ink px-5 py-2.5 text-sm font-semibold text-canvas transition-colors hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
          >
            Open Compiler Lab
            <ArrowRight className="h-4 w-4" />
          </button>
          <a
            href={GITHUB_RELEASES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-md border border-line bg-transparent px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
          >
            Download from GitHub Releases
            <ExternalLink className="h-4 w-4 text-muted" />
          </a>
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-accent" />
            Deterministic routing · no hidden router LLM call
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Terminal className="h-3.5 w-3.5 text-dim" />
            Runs 100% client-side · optional local Ollama
          </span>
        </div>
      </section>

      {/* Quickstart */}
      <section aria-labelledby="quickstart-heading" className="space-y-4 border-t border-line pt-10">
        <div>
          <h2 id="quickstart-heading" className="text-lg font-semibold tracking-tight text-ink">
            Quickstart
          </h2>
          <p className="mt-1 text-sm text-muted">
            Start the local Python proxy, then point Ollama at your browser origin.
          </p>
        </div>
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
            <span className="font-mono text-[11px] text-dim">terminal · start local proxy</span>
            <CopyButton value={QUICKSTART_COMMAND} ariaLabel="Copy quickstart command" label="Copy" />
          </div>
          <div className="code-scroll overflow-x-auto bg-[#0c0c0e] px-4 py-3.5">
            <code className="whitespace-nowrap font-mono text-xs text-zinc-200 sm:text-[13px]">
              <span className="select-none text-dim">$ </span>
              {QUICKSTART_COMMAND}
            </code>
          </div>
        </div>
      </section>

      {/* Architecture Diagram */}
      <section aria-labelledby="arch-heading" className="mt-12 space-y-4 border-t border-line pt-10">
        <div>
          <h2 id="arch-heading" className="text-lg font-semibold tracking-tight text-ink">
            Compiler Architecture
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Every turn passes through deterministic routing, schema compaction, and code-level safety validation before touching local files or external endpoints.
          </p>
        </div>

        <div className="code-scroll max-w-full overflow-x-auto rounded-lg border border-line bg-surface p-4 sm:p-6">
          <svg
            viewBox="0 0 1040 200"
            className="h-auto w-full min-w-[780px]"
            role="img"
            aria-label="Architecture diagram: User Query flows into Hyperion Router and Schema Compiler, then to a 3B to 8B Local Model, then to Validator and Safety Gate, and finally to MCP Tools with a retry loop back to the local model."
          >
            <defs>
              <marker id="arrow-neutral" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#52525b" />
              </marker>
              <marker id="arrow-amber" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#fbbf24" />
              </marker>
            </defs>

            {/* Box 1: User Query */}
            <rect x="16" y="42" width="150" height="84" rx="8" fill="#111113" stroke="#27272a" strokeWidth="1" />
            <text x="91" y="76" textAnchor="middle" fill="#fafafa" fontFamily="Inter, sans-serif" fontSize="14" fontWeight="600">User Query</text>
            <text x="91" y="98" textAnchor="middle" fill="#a1a1aa" fontFamily="JetBrains Mono, monospace" fontSize="11">natural language</text>

            {/* Arrow 1 -> 2 */}
            <line x1="166" y1="84" x2="210" y2="84" stroke="#52525b" strokeWidth="1.2" markerEnd="url(#arrow-neutral)" />

            {/* Box 2: Hyperion Router / Compiler */}
            <rect x="214" y="28" width="210" height="112" rx="8" fill="#18181b" stroke="#3f3f46" strokeWidth="1" />
            <text x="319" y="60" textAnchor="middle" fill="#fafafa" fontFamily="Inter, sans-serif" fontSize="14" fontWeight="600">Hyperion Compiler</text>
            <text x="319" y="83" textAnchor="middle" fill="#d4d4d8" fontFamily="JetBrains Mono, monospace" fontSize="11">1. BM25 Route (40 → K)</text>
            <text x="319" y="102" textAnchor="middle" fill="#d4d4d8" fontFamily="JetBrains Mono, monospace" fontSize="11">2. Strip prose &amp; defaults</text>
            <text x="319" y="121" textAnchor="middle" fill="#a1a1aa" fontFamily="JetBrains Mono, monospace" fontSize="11">3. Add 1 JSON example</text>

            {/* Arrow 2 -> 3 */}
            <line x1="424" y1="84" x2="468" y2="84" stroke="#52525b" strokeWidth="1.2" markerEnd="url(#arrow-neutral)" />

            {/* Box 3: Local Model */}
            <rect x="472" y="42" width="160" height="84" rx="8" fill="#111113" stroke="#27272a" strokeWidth="1" />
            <text x="552" y="75" textAnchor="middle" fill="#fafafa" fontFamily="Inter, sans-serif" fontSize="14" fontWeight="600">3B–8B Model</text>
            <text x="552" y="97" textAnchor="middle" fill="#a1a1aa" fontFamily="JetBrains Mono, monospace" fontSize="11">Ollama / llama.cpp</text>

            {/* Arrow 3 -> 4 */}
            <line x1="632" y1="84" x2="676" y2="84" stroke="#52525b" strokeWidth="1.2" markerEnd="url(#arrow-neutral)" />

            {/* Box 4: Validator & Gate */}
            <rect x="680" y="28" width="180" height="112" rx="8" fill="#18181b" stroke="#3f3f46" strokeWidth="1" />
            <text x="770" y="60" textAnchor="middle" fill="#fafafa" fontFamily="Inter, sans-serif" fontSize="14" fontWeight="600">Validator &amp; Gate</text>
            <text x="770" y="83" textAnchor="middle" fill="#d4d4d8" fontFamily="JetBrains Mono, monospace" fontSize="11">JSON &amp; type checks</text>
            <text x="770" y="102" textAnchor="middle" fill="#d4d4d8" fontFamily="JetBrains Mono, monospace" fontSize="11">Reversible snapshot</text>
            <text x="770" y="121" textAnchor="middle" fill="#fcd34d" fontFamily="JetBrains Mono, monospace" fontSize="11">Irreversible confirm</text>

            {/* Arrow 4 -> 5 */}
            <line x1="860" y1="84" x2="900" y2="84" stroke="#52525b" strokeWidth="1.2" markerEnd="url(#arrow-neutral)" />

            {/* Box 5: MCP Tools */}
            <rect x="904" y="42" width="120" height="84" rx="8" fill="#111113" stroke="#27272a" strokeWidth="1" />
            <text x="964" y="75" textAnchor="middle" fill="#fafafa" fontFamily="Inter, sans-serif" fontSize="14" fontWeight="600">MCP Tools</text>
            <text x="964" y="97" textAnchor="middle" fill="#a1a1aa" fontFamily="JetBrains Mono, monospace" fontSize="11">fs / git / sql</text>

            {/* Retry feedback arc */}
            <path
              d="M 770 140 L 770 172 L 552 172 L 552 130"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="1.2"
              strokeDasharray="5 4"
              markerEnd="url(#arrow-amber)"
            />
            <rect x="556" y="159" width="210" height="22" rx="4" fill="#111113" />
            <text x="661" y="174" textAnchor="middle" fill="#fcd34d" fontFamily="JetBrains Mono, monospace" fontSize="11">
              concise retry prompt (on error)
            </text>
          </svg>
        </div>
      </section>

      {/* Design Principles */}
      <section className="mt-12 grid grid-cols-1 gap-x-10 gap-y-8 border-t border-line pt-10 md:grid-cols-3">
        <div>
          <div className="font-mono text-[11px] tabular-nums text-dim">01</div>
          <h3 className="mt-2 text-[15px] font-semibold text-ink">General BM25 Routing</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Zero hardcoded phrase boosts. Scores all 40 tools with weighted BM25 matching plus symmetric verb/noun synonyms, tested on both 10 core tasks and 5 unseen paraphrased prompts.
          </p>
        </div>
        <div>
          <div className="font-mono text-[11px] tabular-nums text-dim">02</div>
          <h3 className="mt-2 text-[15px] font-semibold text-ink">Apples-to-Apples Math</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Compares minified raw JSON against minified compiled schemas (including ≤8-word hints and 1 example) via <span className="font-mono text-zinc-300">Math.ceil(len / 4)</span>. Live Ollama metrics stay null until run.
          </p>
        </div>
        <div>
          <div className="font-mono text-[11px] tabular-nums text-dim">03</div>
          <h3 className="mt-2 text-[15px] font-semibold text-ink">Extractable Core</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            The router, compiler, validator, rollback snapshotter, benchmark suite, and Ollama client live inside pure TypeScript modules under <span className="font-mono text-zinc-300">src/compiler/</span>.
          </p>
        </div>
      </section>

      {/* Download Section */}
      <section
        id="download-releases"
        aria-labelledby="download-heading"
        className="mt-12 border-t border-line pt-10"
      >
        <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 max-w-xl">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-dim">
              Latest release · v1.0
            </div>
            <h2 id="download-heading" className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
              Download from GitHub Releases
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Grab the latest pre-built middleware binary or source archive to wire Hyperion directly between your local MCP servers and Ollama or llama.cpp.
            </p>
            <p className="mt-3 font-mono text-[11px] text-dim [overflow-wrap:anywhere]">
              {GITHUB_RELEASES_URL}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-stretch gap-2 sm:flex-row sm:items-center lg:flex-col lg:items-stretch">
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-ink px-6 py-3 text-sm font-semibold text-canvas transition-colors hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
            >
              Open GitHub Releases
              <ExternalLink className="h-4 w-4" />
            </a>
            <CopyButton
              value={GITHUB_RELEASES_URL}
              ariaLabel="Copy GitHub Releases URL"
              label="Copy release URL"
              className="justify-center py-2.5"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
