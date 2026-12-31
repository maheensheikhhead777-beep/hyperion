import type { LucideIcon } from 'lucide-react';
import {
  ArrowRight,
  Download,
  ExternalLink,
  FlaskConical,
  Link2,
  Play,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { ActiveTab } from './TopNav';
import { CopyButton } from './CopyButton';

interface OverviewViewProps {
  onNavigate: (tab: ActiveTab) => void;
}

// Swap this one constant to point at your published GitHub Releases page.
const GITHUB_RELEASES_URL = 'https://github.com/maheensheikhhead777-beep/hyperion/releases';

const START_PROXY_COMMAND =
  'python -m hyperion_engine.cli serve --upstream http://127.0.0.1:11434 --port 8787 --max-tools 3';
const PROXY_BASE_URL = 'http://127.0.0.1:8787/v1';
const HEALTH_COMMAND = 'curl http://127.0.0.1:8787/health';
const LIVE_BENCHMARK_COMMAND =
  'python -m hyperion_engine.cli benchmark --live --model llama3.2:3b --out live_report.json';

interface SetupStep {
  title: string;
  line: string;
  icon: LucideIcon;
  command: string;
  commandLabel: string;
  tag?: string;
  secondaryLabel?: string;
  secondaryCommand?: string;
}

const SETUP_STEPS: SetupStep[] = [
  {
    title: 'Download & Unzip',
    line: 'Grab v1.0.0 from GitHub Releases.',
    icon: Download,
    command: 'unzip hyperion-v1.0.zip',
    commandLabel: 'Copy unzip command',
    tag: 'Python 3.10+ · zero pip installs',
  },
  {
    title: 'Start Proxy',
    line: 'Run the local proxy in front of your model.',
    icon: Play,
    command: START_PROXY_COMMAND,
    commandLabel: 'Copy start proxy command',
    tag: 'LM Studio :1234 · llama.cpp / Jan supported',
  },
  {
    title: 'Point Your Agent',
    line: 'Set Base URL in Hermes, Cline, or OpenCode.',
    icon: Link2,
    command: PROXY_BASE_URL,
    commandLabel: 'Copy Base URL',
  },
  {
    title: 'Verify & Benchmark',
    line: 'Check health, then run a live benchmark.',
    icon: FlaskConical,
    command: HEALTH_COMMAND,
    commandLabel: 'Copy health check command',
    secondaryLabel: 'Optional live run',
    secondaryCommand: LIVE_BENCHMARK_COMMAND,
  },
];

function VisualFrame({
  src,
  alt,
  caption,
  loading = 'lazy',
}: {
  src: string;
  alt: string;
  caption: string;
  loading?: 'eager' | 'lazy';
}) {
  return (
    <figure className="min-w-0">
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-[#09090b]">
        <img
          src={src}
          alt={alt}
          loading={loading}
          decoding="async"
          className="block h-auto w-full max-w-full"
        />
      </div>
      <figcaption className="mt-3 text-center text-xs leading-relaxed text-muted sm:text-[13px]">
        {caption}
      </figcaption>
    </figure>
  );
}

function CommandPill({
  command,
  ariaLabel,
  muted = false,
}: {
  command: string;
  ariaLabel: string;
  muted?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-start gap-1.5 rounded-md border border-line bg-[#09090b] px-2.5 py-2">
      <code
        className={`min-w-0 flex-1 whitespace-pre-wrap break-all font-mono text-[11px] leading-5 ${
          muted ? 'text-dim' : 'text-zinc-300'
        }`}
      >
        {command}
      </code>
      <CopyButton
        value={command}
        ariaLabel={ariaLabel}
        label="Copy"
        className="-mr-0.5 -mt-0.5 border-0 px-1.5 py-1 text-[10px]"
      />
    </div>
  );
}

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

        <div className="mt-9">
          <VisualFrame
            src="/images/architecture.svg"
            alt="How Hyperion Works With Ollama / llama.cpp"
            caption="How Hyperion Works With Ollama / llama.cpp"
            loading="eager"
          />
        </div>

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

      {/* Design Principles */}
      <section className="grid grid-cols-1 gap-x-10 gap-y-8 border-t border-line pt-10 md:grid-cols-3">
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
        <div className="mb-10">
          <VisualFrame
            src="/images/benchmark.svg"
            alt="HYPERION v1.0.0 — Verified Benchmark Snapshot"
            caption="HYPERION v1.0.0 — Verified Benchmark Snapshot"
          />
        </div>

        <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 max-w-xl">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-dim">
              Latest release · v1.0
            </div>
            <h2 id="download-heading" className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
              Download from GitHub Releases
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Grab the latest zero-dependency Python source archive to wire Hyperion directly between your local MCP servers and Ollama or llama.cpp.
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

      {/* 4-Step Setup Flow */}
      <section aria-labelledby="setup-heading" className="mt-12 border-t border-line pt-10">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-dim">
            Quick setup
          </div>
          <h2 id="setup-heading" className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
            4-Step Setup Flow
          </h2>
        </div>

        <ol className="mt-8 grid grid-cols-1 gap-x-4 gap-y-4 md:grid-cols-4 md:gap-y-0">
          {SETUP_STEPS.map((step, index) => {
            const Icon = step.icon;
            const isLast = index === SETUP_STEPS.length - 1;
            return (
              <li key={step.title} className="flex min-w-0 flex-col">
                <div className="flex min-w-0 flex-1 flex-col rounded-xl border border-line bg-surface p-4">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent/40 bg-accent/10 font-mono text-xs font-semibold tabular-nums text-accent">
                      {index + 1}
                    </span>
                    <span aria-hidden="true" className={isLast ? 'flex-1' : 'hidden flex-1 items-center gap-1 md:flex'}>
                      {!isLast && (
                        <>
                          <span className="h-px flex-1 bg-line" />
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-dim" />
                        </>
                      )}
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-accent" />
                    <h3 className="min-w-0 text-[15px] font-semibold leading-snug text-ink">
                      {step.title}
                    </h3>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{step.line}</p>

                  <div className="mt-4 space-y-2">
                    <CommandPill command={step.command} ariaLabel={step.commandLabel} />
                    {step.tag && (
                      <p className="font-mono text-[10px] leading-relaxed text-dim">{step.tag}</p>
                    )}
                    {step.secondaryCommand && (
                      <div className="space-y-1.5 pt-1">
                        {step.secondaryLabel && (
                          <p className="font-mono text-[10px] leading-relaxed text-dim">
                            {step.secondaryLabel}
                          </p>
                        )}
                        <CommandPill
                          command={step.secondaryCommand}
                          ariaLabel="Copy live benchmark command"
                          muted
                        />
                      </div>
                    )}
                  </div>
                </div>

                {!isLast && (
                  <span
                    aria-hidden="true"
                    className="mx-auto mt-2 h-4 w-px shrink-0 bg-line md:hidden"
                  />
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
