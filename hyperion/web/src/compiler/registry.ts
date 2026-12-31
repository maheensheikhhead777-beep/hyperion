import type { ToolDomain, ToolSchema } from './types';

export const TOOL_DOMAINS: ToolDomain[] = [
  'files',
  'git',
  'search',
  'shell',
  'web',
  'notes',
  'database',
  'email',
  'calendar',
  'system',
];

export const TOOL_REGISTRY: ToolSchema[] = [
  // ─────────────────────────── FILES (4) ───────────────────────────
  {
    name: 'fs_read_file',
    server: 'mcp-filesystem',
    safetyClass: 'reversible',
    description:
      'Reads the UTF-8 or binary-decoded textual contents of a single file located within the allowed workspace directories. Supports optional line range slicing to prevent context overflow when inspecting large source files, configuration manifests, or log outputs.',
    tags: {
      domain: 'files',
      verbs: ['read', 'open', 'view', 'inspect', 'load', 'cat'],
      nouns: ['file', 'contents', 'text', 'source', 'config', 'lines'],
      keywords: ['utf8', 'line', 'lines', 'range', 'workspace', 'path', 'ts'],
    },
    parameters: {
      type: 'object',
      description: 'Arguments describing which workspace file to read and optional slicing boundaries.',
      properties: {
        path: {
          type: 'string',
          description: 'Workspace-relative or canonical absolute path to the target file that should be read.',
          examples: ['src/index.ts', 'package.json'],
          minLength: 1,
        },
        start_line: {
          type: 'integer',
          description: 'Optional 1-indexed line number to begin reading from. Defaults to the first line of the file.',
          default: 1,
          minimum: 1,
        },
        end_line: {
          type: 'integer',
          description: 'Optional 1-indexed inclusive line number at which reading stops. Omit to read until EOF.',
          minimum: 1,
        },
        encoding: {
          type: 'string',
          description: 'Character encoding used to decode the file buffer prior to returning text content.',
          enum: ['utf-8', 'ascii', 'latin1'],
          default: 'utf-8',
        },
        include_line_numbers: {
          type: 'boolean',
          description: 'When enabled, prefixes every returned line with its 1-based line number for easier patch referencing.',
          default: false,
        },
      },
      required: ['path'],
      additionalProperties: false,
    },
    sampleArgs: {
      path: 'src/compiler/router.ts',
      start_line: 1,
      end_line: 60,
    },
  },
  {
    name: 'fs_write_file',
    server: 'mcp-filesystem',
    safetyClass: 'reversible',
    description:
      'Creates a new file or completely overwrites an existing file at the specified workspace path. Automatically records a pre-write snapshot in the local rollback ledger when invoked through a guarded runtime so users can revert unintended edits.',
    tags: {
      domain: 'files',
      verbs: ['write', 'save', 'create', 'overwrite', 'export', 'dump'],
      nouns: ['file', 'summary', 'output', 'report', 'config'],
      keywords: ['summary', 'save', 'write', 'create', 'content'],
    },
    parameters: {
      type: 'object',
      description: 'Destination path and textual payload to persist to the workspace filesystem.',
      properties: {
        path: {
          type: 'string',
          description: 'Target path relative to the workspace root where the file will be created or replaced.',
          examples: ['docs/todo-summary.md'],
          minLength: 1,
        },
        content: {
          type: 'string',
          description: 'Complete UTF-8 textual content to write into the destination file.',
        },
        create_parents: {
          type: 'boolean',
          description: 'If true, automatically creates any missing intermediate parent directories before writing.',
          default: true,
        },
        overwrite: {
          type: 'boolean',
          description: 'Controls whether an existing file at the target path may be replaced by the new payload.',
          default: true,
        },
        newline: {
          type: 'string',
          description: 'Line ending style enforced when serializing multiline text content to disk.',
          enum: ['lf', 'crlf'],
          default: 'lf',
        },
      },
      required: ['path', 'content'],
      additionalProperties: false,
    },
    sampleArgs: {
      path: 'docs/todo-summary.md',
      content: '# TODO Summary\n\n- src/app.ts:14 Handle timeout retry\n- src/db.ts:88 Add WAL checkpoint note\n',
    },
  },
  {
    name: 'fs_patch_file',
    server: 'mcp-filesystem',
    safetyClass: 'reversible',
    description:
      'Applies a targeted search-and-replace patch to an existing text file without rewriting unrelated sections. Fails safely if the target snippet cannot be matched unambiguously, and always captures a reversible snapshot before saving.',
    tags: {
      domain: 'files',
      verbs: ['edit', 'patch', 'replace', 'update', 'modify', 'fix'],
      nouns: ['file', 'snippet', 'code', 'line', 'diff'],
      keywords: ['replace', 'refactor', 'patch', 'change'],
    },
    parameters: {
      type: 'object',
      description: 'Search target and replacement text for patching a single file.',
      properties: {
        path: {
          type: 'string',
          description: 'Workspace path pointing to the existing text file that should be modified.',
        },
        search: {
          type: 'string',
          description: 'Exact verbatim substring to locate within the existing file contents.',
        },
        replace: {
          type: 'string',
          description: 'Replacement text that substitutes the matched substring verbatim.',
        },
        allow_multiple: {
          type: 'boolean',
          description: 'When false, aborts if the search snippet appears more than once to prevent accidental edits.',
          default: false,
        },
        dry_run: {
          type: 'boolean',
          description: 'Computes and returns the unified diff preview without modifying the underlying file on disk.',
          default: false,
        },
      },
      required: ['path', 'search', 'replace'],
      additionalProperties: false,
    },
    sampleArgs: {
      path: 'src/config.ts',
      search: 'export const MAX_TOOLS = 5;',
      replace: 'export const MAX_TOOLS = 3;',
    },
  },
  {
    name: 'fs_delete_file',
    server: 'mcp-filesystem',
    safetyClass: 'irreversible',
    irreversibleReason: 'Permanently removes a file or directory tree from the local filesystem outside the patch ledger.',
    description:
      'Permanently deletes a file or recursively removes a directory at the specified path on disk. Unlike reversible patch edits, this operation bypasses inline diffs and should always require explicit confirmation before executing.',
    tags: {
      domain: 'files',
      verbs: ['delete', 'remove', 'unlink', 'erase', 'purge', 'drop'],
      nouns: ['file', 'folder', 'directory', 'cache', 'artifact'],
      keywords: ['rm', 'permanent', 'recursive', 'cleanup'],
    },
    parameters: {
      type: 'object',
      description: 'Target path and recursion controls for destructive file removal.',
      properties: {
        path: {
          type: 'string',
          description: 'Path of the file or directory scheduled for permanent removal.',
        },
        recursive: {
          type: 'boolean',
          description: 'If true, removes directories along with all nested files and subdirectories.',
          default: false,
        },
        force: {
          type: 'boolean',
          description: 'Suppresses errors when the specified path does not exist or has read-only permissions.',
          default: false,
        },
        confirm_token: {
          type: 'string',
          description: 'Optional human confirmation token issued after dry-run review of affected file entries.',
        },
      },
      required: ['path'],
      additionalProperties: false,
    },
    sampleArgs: {
      path: '.cache/tmp-build',
      recursive: true,
    },
  },

  // ─────────────────────────── GIT (4) ───────────────────────────
  {
    name: 'git_status',
    server: 'mcp-git',
    safetyClass: 'reversible',
    description:
      'Inspects the current working tree and staging area of a local Git repository, reporting modified, staged, deleted, and untracked file paths alongside the active branch name and ahead/behind tracking counts.',
    tags: {
      domain: 'git',
      verbs: ['check', 'status', 'inspect', 'show', 'list'],
      nouns: ['git', 'repo', 'branch', 'changes', 'working tree', 'staged'],
      keywords: ['modified', 'untracked', 'commit', 'clean'],
    },
    parameters: {
      type: 'object',
      description: 'Options controlling how repository status entries are formatted and filtered.',
      properties: {
        repo_path: {
          type: 'string',
          description: 'Path to the root of the Git repository. Defaults to the current workspace directory.',
          default: '.',
        },
        include_untracked: {
          type: 'boolean',
          description: 'When enabled, enumerates newly created files that are not yet tracked by Git.',
          default: true,
        },
        short: {
          type: 'boolean',
          description: 'Returns compact two-letter porcelain status codes instead of verbose grouped headings.',
          default: true,
        },
      },
      required: [],
      additionalProperties: false,
    },
    sampleArgs: {
      repo_path: '.',
      short: true,
    },
  },
  {
    name: 'git_diff',
    server: 'mcp-git',
    safetyClass: 'reversible',
    description:
      'Computes a unified diff showing line-level additions and deletions in the working tree, staging index, or between two Git references. Useful for pre-commit code reviews and generating concise commit summaries.',
    tags: {
      domain: 'git',
      verbs: ['diff', 'compare', 'check', 'review', 'inspect'],
      nouns: ['git', 'diff', 'changes', 'patch', 'commit', 'staged'],
      keywords: ['before committing', 'unstaged', 'unified', 'hunk'],
    },
    parameters: {
      type: 'object',
      description: 'Scope selectors for computing a unified Git diff.',
      properties: {
        repo_path: {
          type: 'string',
          description: 'Local repository root directory path.',
          default: '.',
        },
        staged: {
          type: 'boolean',
          description: 'If true, compares the staging index against HEAD instead of unstaged working-tree edits.',
          default: false,
        },
        path_filter: {
          type: 'string',
          description: 'Optional relative file path or directory glob used to narrow the diff output.',
        },
        context_lines: {
          type: 'integer',
          description: 'Number of unchanged context lines included before and after every modified hunk.',
          default: 3,
          minimum: 0,
          maximum: 20,
        },
        stat_only: {
          type: 'boolean',
          description: 'Returns only per-file insertion and deletion counts without raw patch hunks.',
          default: false,
        },
      },
      required: [],
      additionalProperties: false,
    },
    sampleArgs: {
      repo_path: '.',
      staged: false,
      context_lines: 3,
    },
  },
  {
    name: 'git_log',
    server: 'mcp-git',
    safetyClass: 'reversible',
    description:
      'Queries recent commit history from the active Git branch or a specified revision range. Returns short hashes, author metadata, ISO timestamps, and commit subject lines with optional path filtering.',
    tags: {
      domain: 'git',
      verbs: ['list', 'show', 'history', 'log', 'inspect'],
      nouns: ['git', 'commits', 'history', 'log', 'author', 'branch'],
      keywords: ['recent', 'sha', 'revision', 'changelog'],
    },
    parameters: {
      type: 'object',
      description: 'Filters and pagination parameters for commit history inspection.',
      properties: {
        repo_path: {
          type: 'string',
          description: 'Path to the local Git repository root.',
          default: '.',
        },
        limit: {
          type: 'integer',
          description: 'Maximum number of recent commits to return in reverse chronological order.',
          default: 10,
          minimum: 1,
          maximum: 100,
        },
        author: {
          type: 'string',
          description: 'Optional case-insensitive substring matching commit author name or email address.',
        },
        since: {
          type: 'string',
          description: 'Optional date filter such as "7 days ago" or "2026-01-01".',
        },
        path_filter: {
          type: 'string',
          description: 'Limits results to commits that touched the specified file or directory path.',
        },
      },
      required: [],
      additionalProperties: false,
    },
    sampleArgs: {
      limit: 10,
    },
  },
  {
    name: 'git_commit',
    server: 'mcp-git',
    safetyClass: 'irreversible',
    irreversibleReason: 'Writes a new commit object into repository history and optionally stages modified files.',
    description:
      'Creates a new Git commit containing currently staged changes (or all tracked modified files if stage_all is enabled) with the supplied commit message. Requires explicit review because it alters local branch history.',
    tags: {
      domain: 'git',
      verbs: ['commit', 'save', 'record', 'snapshot', 'push'],
      nouns: ['git', 'commit', 'message', 'branch', 'history'],
      keywords: ['stage', 'amend', 'signoff', 'release'],
    },
    parameters: {
      type: 'object',
      description: 'Commit message and staging preferences for recording a new revision.',
      properties: {
        message: {
          type: 'string',
          description: 'Concise commit subject and optional body describing the recorded changes.',
          minLength: 3,
        },
        repo_path: {
          type: 'string',
          description: 'Path to the local Git repository root.',
          default: '.',
        },
        stage_all: {
          type: 'boolean',
          description: 'When enabled, automatically stages modified and deleted tracked files before committing.',
          default: false,
        },
        amend: {
          type: 'boolean',
          description: 'Replaces the previous commit on the active branch instead of appending a new commit.',
          default: false,
        },
      },
      required: ['message'],
      additionalProperties: false,
    },
    sampleArgs: {
      message: 'chore: tighten compiled schema output',
      stage_all: false,
    },
  },

  // ─────────────────────────── SEARCH (4) ───────────────────────────
  {
    name: 'search_grep',
    server: 'mcp-search',
    safetyClass: 'reversible',
    description:
      'Searches textual content across workspace source files using literal substring or regular expression matching. Ideal for finding TODO comments, function call sites, config keys, or error messages with bounded result counts.',
    tags: {
      domain: 'search',
      verbs: ['find', 'search', 'grep', 'locate', 'scan', 'match'],
      nouns: ['todo', 'comments', 'text', 'pattern', 'code', 'src'],
      keywords: ['regex', 'ripgrep', 'occurrences', 'lines', 'comments'],
    },
    parameters: {
      type: 'object',
      description: 'Query pattern, scope directory, and matching modifiers for workspace code search.',
      properties: {
        query: {
          type: 'string',
          description: 'Literal substring or regular expression pattern to search for across text files.',
          minLength: 1,
        },
        path: {
          type: 'string',
          description: 'Directory or file path relative to the workspace root to restrict the search scope.',
          default: 'src',
        },
        is_regex: {
          type: 'boolean',
          description: 'Interprets the query string as an ECMAScript regular expression instead of literal text.',
          default: false,
        },
        case_sensitive: {
          type: 'boolean',
          description: 'When true, enforces exact character casing during pattern matching.',
          default: false,
        },
        include_glob: {
          type: 'string',
          description: 'Optional glob filter restricting searched filenames, such as "*.ts" or "*.md".',
        },
        max_results: {
          type: 'integer',
          description: 'Upper bound on returned match entries to preserve local model context window space.',
          default: 50,
          minimum: 1,
          maximum: 200,
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    sampleArgs: {
      query: 'TODO',
      path: 'src',
      max_results: 25,
    },
  },
  {
    name: 'search_files',
    server: 'mcp-search',
    safetyClass: 'reversible',
    description:
      'Finds files and directories inside the workspace matching a glob pattern or filename fragment while automatically ignoring heavy build artifacts such as node_modules and dist.',
    tags: {
      domain: 'search',
      verbs: ['find', 'list', 'locate', 'glob', 'discover'],
      nouns: ['files', 'paths', 'folders', 'directory', 'modules'],
      keywords: ['glob', 'extension', 'tree', 'filename'],
    },
    parameters: {
      type: 'object',
      description: 'Filename pattern and directory constraints for workspace discovery.',
      properties: {
        pattern: {
          type: 'string',
          description: 'Glob expression or substring to match against relative file paths (for example "**/*.ts").',
        },
        root: {
          type: 'string',
          description: 'Base directory from which the recursive file walk starts.',
          default: '.',
        },
        max_depth: {
          type: 'integer',
          description: 'Maximum subdirectory nesting depth traversed during discovery.',
          default: 8,
          minimum: 1,
          maximum: 20,
        },
        exclude_dirs: {
          type: 'array',
          description: 'Directory names skipped during traversal.',
          items: { type: 'string' },
          default: ['node_modules', '.git', 'dist'],
        },
      },
      required: ['pattern'],
      additionalProperties: false,
    },
    sampleArgs: {
      pattern: 'src/**/*.ts',
      max_depth: 5,
    },
  },
  {
    name: 'search_symbols',
    server: 'mcp-search',
    safetyClass: 'reversible',
    description:
      'Locates exported classes, interfaces, types, and function definitions across a TypeScript, JavaScript, or Python codebase using lightweight AST symbol indexing.',
    tags: {
      domain: 'search',
      verbs: ['find', 'lookup', 'locate', 'jump', 'symbol'],
      nouns: ['function', 'class', 'interface', 'type', 'symbol', 'definition'],
      keywords: ['export', 'ast', 'declaration', 'signature'],
    },
    parameters: {
      type: 'object',
      description: 'Symbol query and kind filter for fast code navigation.',
      properties: {
        name: {
          type: 'string',
          description: 'Exact or partial identifier of the symbol definition to locate.',
        },
        kind: {
          type: 'string',
          description: 'Optional structural kind filter narrowing the index search.',
          enum: ['any', 'function', 'class', 'interface', 'type', 'variable'],
          default: 'any',
        },
        language: {
          type: 'string',
          description: 'Optional language scope for symbol extraction.',
          enum: ['all', 'typescript', 'javascript', 'python'],
          default: 'all',
        },
      },
      required: ['name'],
      additionalProperties: false,
    },
    sampleArgs: {
      name: 'routeTools',
      kind: 'function',
    },
  },
  {
    name: 'search_references',
    server: 'mcp-search',
    safetyClass: 'reversible',
    description:
      'Collects all import statements and call-site references pointing to a given identifier across workspace source files, helping estimate refactor blast radius before making edits.',
    tags: {
      domain: 'search',
      verbs: ['find', 'trace', 'check', 'analyze', 'list'],
      nouns: ['references', 'usages', 'imports', 'callers', 'symbol'],
      keywords: ['blast radius', 'usage', 'refactor', 'dependency'],
    },
    parameters: {
      type: 'object',
      description: 'Identifier and optional file filter for reference lookup.',
      properties: {
        symbol: {
          type: 'string',
          description: 'Identifier name whose imports and usages should be gathered.',
        },
        scope_dir: {
          type: 'string',
          description: 'Workspace subdirectory to scan for references.',
          default: 'src',
        },
        include_tests: {
          type: 'boolean',
          description: 'Includes *.test.* and *.spec.* files in the reference list.',
          default: true,
        },
      },
      required: ['symbol'],
      additionalProperties: false,
    },
    sampleArgs: {
      symbol: 'ToolSchema',
      scope_dir: 'src',
    },
  },

  // ─────────────────────────── SHELL (4) ───────────────────────────
  {
    name: 'shell_exec',
    server: 'mcp-shell',
    safetyClass: 'irreversible',
    irreversibleReason: 'Executes an arbitrary shell command on the host machine with side effects that cannot be automatically rolled back.',
    description:
      'Executes a non-interactive shell command inside the workspace working directory and captures stdout, stderr, and exit code. Because arbitrary commands can mutate files, delete directories, or touch network state, execution is always gated by human confirmation.',
    tags: {
      domain: 'shell',
      verbs: ['run', 'execute', 'exec', 'delete', 'remove', 'clean', 'invoke'],
      nouns: ['shell', 'command', 'bash', 'terminal', 'folder', 'cache', 'temp'],
      keywords: ['rm', 'cli', 'script', 'subprocess', 'command line'],
    },
    parameters: {
      type: 'object',
      description: 'Command invocation string, working directory, and execution guardrails.',
      properties: {
        command: {
          type: 'string',
          description: 'Exact POSIX shell command line to execute inside the workspace environment.',
          minLength: 1,
        },
        cwd: {
          type: 'string',
          description: 'Optional working directory relative to the project root where the command runs.',
          default: '.',
        },
        timeout_ms: {
          type: 'integer',
          description: 'Maximum wall-clock execution duration in milliseconds before SIGTERM is sent.',
          default: 15000,
          minimum: 500,
          maximum: 120000,
        },
        env: {
          type: 'object',
          description: 'Additional environment variable key-value overrides merged into the child process.',
          properties: {},
          required: [],
        },
      },
      required: ['command'],
      additionalProperties: false,
    },
    sampleArgs: {
      command: 'rm -rf ./tmp/cache',
      cwd: '.',
      timeout_ms: 10000,
    },
  },
  {
    name: 'shell_run_tests',
    server: 'mcp-shell',
    safetyClass: 'reversible',
    description:
      'Runs the repository configured test runner against a specific test file or glob pattern and returns a compact pass/fail summary with failing assertion excerpts.',
    tags: {
      domain: 'shell',
      verbs: ['run', 'test', 'verify', 'check', 'execute'],
      nouns: ['tests', 'suite', 'spec', 'assertions', 'unit'],
      keywords: ['vitest', 'jest', 'pytest', 'node test'],
    },
    parameters: {
      type: 'object',
      description: 'Target test file or filter pattern for bounded local test runs.',
      properties: {
        target: {
          type: 'string',
          description: 'Path or pattern matching the test file(s) to execute.',
        },
        runner: {
          type: 'string',
          description: 'Test runner executable configured for this project.',
          enum: ['auto', 'node', 'vitest', 'pytest', 'cargo'],
          default: 'auto',
        },
        bail_on_first_failure: {
          type: 'boolean',
          description: 'Stops running remaining tests immediately after the first failure to save time.',
          default: true,
        },
      },
      required: ['target'],
      additionalProperties: false,
    },
    sampleArgs: {
      target: 'src/compiler/compiler.test.ts',
      runner: 'node',
    },
  },
  {
    name: 'shell_install_pkg',
    server: 'mcp-shell',
    safetyClass: 'irreversible',
    irreversibleReason: 'Downloads external packages, modifies lockfiles, and may run third-party postinstall scripts.',
    description:
      'Installs a dependency using the project package manager (npm, pnpm, pip, or cargo), updating manifest and lockfiles on disk. Always requires explicit confirmation because external install scripts may run locally.',
    tags: {
      domain: 'shell',
      verbs: ['install', 'add', 'upgrade', 'fetch'],
      nouns: ['package', 'dependency', 'library', 'npm', 'pip'],
      keywords: ['node_modules', 'lockfile', 'crate', 'wheel'],
    },
    parameters: {
      type: 'object',
      description: 'Package identifier and package manager selection.',
      properties: {
        package_name: {
          type: 'string',
          description: 'Exact package name with optional pinned version specifier.',
        },
        manager: {
          type: 'string',
          description: 'Package manager binary to invoke.',
          enum: ['npm', 'pnpm', 'pip', 'cargo'],
          default: 'npm',
        },
        dev_dependency: {
          type: 'boolean',
          description: 'When enabled, installs the package into development-only dependencies.',
          default: false,
        },
      },
      required: ['package_name'],
      additionalProperties: false,
    },
    sampleArgs: {
      package_name: 'zod',
      manager: 'npm',
      dev_dependency: false,
    },
  },
  {
    name: 'shell_kill_process',
    server: 'mcp-shell',
    safetyClass: 'irreversible',
    irreversibleReason: 'Sends a termination signal to a running local OS process, potentially dropping unsaved state.',
    description:
      'Terminates an active local process by numeric PID using SIGTERM or SIGKILL. Useful for clearing stuck dev servers, though confirmation is mandatory to avoid shutting down the wrong process.',
    tags: {
      domain: 'shell',
      verbs: ['kill', 'stop', 'terminate', 'abort'],
      nouns: ['process', 'pid', 'server', 'worker'],
      keywords: ['sigterm', 'sigkill', 'port', 'hang'],
    },
    parameters: {
      type: 'object',
      description: 'Process identifier and termination signal selection.',
      properties: {
        pid: {
          type: 'integer',
          description: 'Numeric operating system process ID to signal.',
          minimum: 1,
        },
        signal: {
          type: 'string',
          description: 'POSIX signal dispatched to the process.',
          enum: ['SIGTERM', 'SIGINT', 'SIGKILL'],
          default: 'SIGTERM',
        },
      },
      required: ['pid'],
      additionalProperties: false,
    },
    sampleArgs: {
      pid: 48210,
      signal: 'SIGTERM',
    },
  },

  // ─────────────────────────── WEB (4) ───────────────────────────
  {
    name: 'web_search',
    server: 'mcp-web',
    safetyClass: 'reversible',
    description:
      'Queries a configured web search index and returns ranked result titles, canonical URLs, and concise text snippets. Designed to retrieve technical documentation, release notes, and reference answers with low token footprint.',
    tags: {
      domain: 'web',
      verbs: ['search', 'lookup', 'find', 'query', 'research'],
      nouns: ['web', 'docs', 'notes', 'articles', 'sqlite', 'internet'],
      keywords: ['wal', 'online', 'documentation', 'url', 'snippet'],
    },
    parameters: {
      type: 'object',
      description: 'Search query string and optional domain/freshness constraints.',
      properties: {
        query: {
          type: 'string',
          description: 'Natural language or keyword search query submitted to the search index.',
          minLength: 2,
        },
        max_results: {
          type: 'integer',
          description: 'Number of top-ranked search snippets returned to the model context.',
          default: 5,
          minimum: 1,
          maximum: 15,
        },
        domain_filter: {
          type: 'string',
          description: 'Optional hostname restriction such as "sqlite.org" or "developer.mozilla.org".',
        },
        freshness: {
          type: 'string',
          description: 'Optional publication recency filter for rapidly changing documentation.',
          enum: ['any', 'day', 'week', 'month', 'year'],
          default: 'any',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    sampleArgs: {
      query: 'SQLite WAL mode pragma notes',
      max_results: 5,
      domain_filter: 'sqlite.org',
    },
  },
  {
    name: 'web_fetch_page',
    server: 'mcp-web',
    safetyClass: 'reversible',
    description:
      'Performs a read-only HTTP GET request against a public URL, strips boilerplate navigation and scripts, and returns clean readable markdown or plaintext bounded by max_chars.',
    tags: {
      domain: 'web',
      verbs: ['fetch', 'get', 'download', 'read', 'scrape'],
      nouns: ['page', 'url', 'webpage', 'docs', 'html', 'article'],
      keywords: ['http', 'markdown', 'extract', 'link'],
    },
    parameters: {
      type: 'object',
      description: 'Target URL and extraction formatting settings for read-only fetching.',
      properties: {
        url: {
          type: 'string',
          description: 'Fully qualified HTTP or HTTPS URL to fetch and parse.',
          pattern: '^https?://',
        },
        format: {
          type: 'string',
          description: 'Output conversion format applied after stripping page chrome.',
          enum: ['markdown', 'text'],
          default: 'markdown',
        },
        max_chars: {
          type: 'integer',
          description: 'Hard character cap applied to extracted body text to keep prompts small.',
          default: 6000,
          minimum: 500,
          maximum: 32000,
        },
        follow_redirects: {
          type: 'boolean',
          description: 'Automatically follows up to three HTTP 3xx redirects.',
          default: true,
        },
      },
      required: ['url'],
      additionalProperties: false,
    },
    sampleArgs: {
      url: 'https://www.sqlite.org/wal.html',
      format: 'markdown',
      max_chars: 4000,
    },
  },
  {
    name: 'web_http_post',
    server: 'mcp-web',
    safetyClass: 'irreversible',
    irreversibleReason: 'Transmits an HTTP POST mutation payload to an external endpoint or webhook.',
    description:
      'Sends an HTTP POST request with a JSON payload to a remote REST endpoint or webhook URL. Always blocked behind explicit user confirmation because external API mutations cannot be rolled back locally.',
    tags: {
      domain: 'web',
      verbs: ['post', 'send', 'submit', 'webhook', 'trigger', 'push'],
      nouns: ['http', 'api', 'endpoint', 'webhook', 'payload', 'request'],
      keywords: ['rest', 'json', 'mutation', 'external'],
    },
    parameters: {
      type: 'object',
      description: 'Remote URL, headers, and JSON body for an outgoing HTTP POST request.',
      properties: {
        url: {
          type: 'string',
          description: 'Destination HTTPS endpoint URL accepting the POST request.',
        },
        body: {
          type: 'object',
          description: 'Structured JSON payload serialized in the HTTP request body.',
          properties: {},
          required: [],
        },
        headers: {
          type: 'object',
          description: 'Optional custom HTTP request headers (excluding sensitive tokens managed by the server).',
          properties: {},
          required: [],
        },
        timeout_ms: {
          type: 'integer',
          description: 'Request timeout threshold in milliseconds.',
          default: 8000,
          minimum: 500,
          maximum: 30000,
        },
      },
      required: ['url', 'body'],
      additionalProperties: false,
    },
    sampleArgs: {
      url: 'https://hooks.example.internal/deploy',
      body: { env: 'staging', sha: 'a1b2c3d' },
    },
  },
  {
    name: 'web_summarize_url',
    server: 'mcp-web',
    safetyClass: 'reversible',
    description:
      'Retrieves a public article or documentation URL and extracts key headings, bullet points, and code blocks into a compact digest suitable for small context windows.',
    tags: {
      domain: 'web',
      verbs: ['summarize', 'digest', 'condense', 'read', 'extract'],
      nouns: ['url', 'article', 'docs', 'summary', 'page'],
      keywords: ['tldr', 'highlights', 'bullets', 'web'],
    },
    parameters: {
      type: 'object',
      description: 'URL and target summary length configuration.',
      properties: {
        url: {
          type: 'string',
          description: 'Public HTTP or HTTPS URL to fetch and condense.',
        },
        max_bullets: {
          type: 'integer',
          description: 'Maximum number of key takeaway bullet points returned.',
          default: 6,
          minimum: 1,
          maximum: 20,
        },
        include_code_blocks: {
          type: 'boolean',
          description: 'Retains short fenced code snippets found in technical documentation.',
          default: true,
        },
      },
      required: ['url'],
      additionalProperties: false,
    },
    sampleArgs: {
      url: 'https://www.sqlite.org/wal.html',
      max_bullets: 5,
    },
  },

  // ─────────────────────────── NOTES (4) ───────────────────────────
  {
    name: 'notes_create',
    server: 'mcp-notes',
    safetyClass: 'reversible',
    description:
      'Creates a new local Markdown note inside the user vault with title, body content, and optional folder/tag metadata. Captures a reversible snapshot so accidental note creation can be undone cleanly.',
    tags: {
      domain: 'notes',
      verbs: ['create', 'write', 'save', 'backup', 'add', 'record'],
      nouns: ['note', 'backup', 'config', 'markdown', 'memo', 'vault'],
      keywords: ['backup note', 'journal', 'obsidian', 'scratchpad'],
    },
    parameters: {
      type: 'object',
      description: 'Title, Markdown body, and optional vault organization fields.',
      properties: {
        title: {
          type: 'string',
          description: 'Human-readable title used for the note heading and sanitized filename.',
          minLength: 1,
        },
        body: {
          type: 'string',
          description: 'Markdown text body saved inside the new note document.',
        },
        folder: {
          type: 'string',
          description: 'Optional subfolder path inside the notes vault.',
          default: 'inbox',
        },
        tags: {
          type: 'array',
          description: 'Optional list of lowercase keyword labels appended to note frontmatter.',
          items: { type: 'string' },
          default: [],
        },
        pin: {
          type: 'boolean',
          description: 'Marks the newly created note as pinned in the vault index.',
          default: false,
        },
      },
      required: ['title', 'body'],
      additionalProperties: false,
    },
    sampleArgs: {
      title: 'Config Backup',
      body: '## Hyperion Config\n\n- maxTools: 3\n- estimator: chars/4\n- safetyGate: strict\n',
      folder: 'backups',
    },
  },
  {
    name: 'notes_read',
    server: 'mcp-notes',
    safetyClass: 'reversible',
    description:
      'Retrieves the full Markdown body and frontmatter metadata for a single note identified by note_id or exact vault title.',
    tags: {
      domain: 'notes',
      verbs: ['read', 'open', 'get', 'view', 'fetch'],
      nouns: ['note', 'memo', 'markdown', 'vault', 'document'],
      keywords: ['id', 'frontmatter', 'load'],
    },
    parameters: {
      type: 'object',
      description: 'Identifier locating the note inside the local vault.',
      properties: {
        note_id: {
          type: 'string',
          description: 'Stable vault identifier or relative note slug.',
        },
        include_frontmatter: {
          type: 'boolean',
          description: 'When enabled, returns parsed YAML frontmatter fields alongside body text.',
          default: true,
        },
      },
      required: ['note_id'],
      additionalProperties: false,
    },
    sampleArgs: {
      note_id: 'backups/config-backup.md',
    },
  },
  {
    name: 'notes_search',
    server: 'mcp-notes',
    safetyClass: 'reversible',
    description:
      'Searches local Markdown notes by title, body text, and tags using lightweight full-text matching and returns compact excerpt snippets.',
    tags: {
      domain: 'notes',
      verbs: ['search', 'find', 'lookup', 'query', 'filter'],
      nouns: ['notes', 'vault', 'memo', 'tag', 'snippet'],
      keywords: ['obsidian', 'markdown', 'fulltext'],
    },
    parameters: {
      type: 'object',
      description: 'Search terms and optional folder filter for querying the note vault.',
      properties: {
        query: {
          type: 'string',
          description: 'Keyword or phrase matched against note titles and contents.',
        },
        folder: {
          type: 'string',
          description: 'Restricts matching to a specific vault subfolder.',
        },
        limit: {
          type: 'integer',
          description: 'Maximum number of matching note excerpts returned.',
          default: 10,
          minimum: 1,
          maximum: 50,
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    sampleArgs: {
      query: 'config backup',
      limit: 5,
    },
  },
  {
    name: 'notes_append',
    server: 'mcp-notes',
    safetyClass: 'reversible',
    description:
      'Appends a timestamped Markdown section or bullet entry to the end of an existing note while recording a reversible snapshot of the prior state.',
    tags: {
      domain: 'notes',
      verbs: ['append', 'add', 'update', 'log', 'extend'],
      nouns: ['note', 'entry', 'bullet', 'journal', 'memo'],
      keywords: ['daily', 'section', 'timestamp'],
    },
    parameters: {
      type: 'object',
      description: 'Target note ID and Markdown snippet to append.',
      properties: {
        note_id: {
          type: 'string',
          description: 'Identifier or relative path of the existing note to update.',
        },
        text: {
          type: 'string',
          description: 'Markdown text appended beneath existing note content.',
        },
        add_timestamp: {
          type: 'boolean',
          description: 'Prepends a local ISO timestamp header before the appended block.',
          default: false,
        },
      },
      required: ['note_id', 'text'],
      additionalProperties: false,
    },
    sampleArgs: {
      note_id: 'inbox/daily.md',
      text: '- Verified router score breakdown across 40 tools',
      add_timestamp: true,
    },
  },

  // ─────────────────────────── DATABASE (4) ───────────────────────────
  {
    name: 'db_query_select',
    server: 'mcp-sqlite',
    safetyClass: 'reversible',
    description:
      'Executes a strictly read-only SQL SELECT query against the configured local SQLite database file and returns tabular rows capped by row_limit to prevent overflowing local model context windows.',
    tags: {
      domain: 'database',
      verbs: ['query', 'select', 'read', 'inspect', 'count', 'fetch'],
      nouns: ['database', 'sql', 'sqlite', 'table', 'rows', 'db'],
      keywords: ['readonly', 'analytics', 'schema', 'record'],
    },
    parameters: {
      type: 'object',
      description: 'Read-only SQL statement and safety limits for local database inspection.',
      properties: {
        sql: {
          type: 'string',
          description: 'Read-only SELECT or WITH query executed inside a read transaction.',
        },
        database: {
          type: 'string',
          description: 'Logical database alias or relative path to the SQLite file.',
          default: 'app.db',
        },
        row_limit: {
          type: 'integer',
          description: 'Maximum rows returned in the JSON result array.',
          default: 50,
          minimum: 1,
          maximum: 500,
        },
      },
      required: ['sql'],
      additionalProperties: false,
    },
    sampleArgs: {
      sql: 'SELECT id, name, status FROM jobs ORDER BY created_at DESC LIMIT 10;',
      database: 'app.db',
      row_limit: 10,
    },
  },
  {
    name: 'db_list_tables',
    server: 'mcp-sqlite',
    safetyClass: 'reversible',
    description:
      'Enumerates user tables, views, and approximate row counts within the specified local database file so the model can discover schema names before composing queries.',
    tags: {
      domain: 'database',
      verbs: ['list', 'show', 'inspect', 'discover'],
      nouns: ['tables', 'database', 'schema', 'sqlite', 'views'],
      keywords: ['columns', 'catalog', 'metadata'],
    },
    parameters: {
      type: 'object',
      description: 'Target database selection and view inclusion options.',
      properties: {
        database: {
          type: 'string',
          description: 'Alias or path of the SQLite database to inspect.',
          default: 'app.db',
        },
        include_views: {
          type: 'boolean',
          description: 'Includes SQL views alongside base tables in the catalog output.',
          default: true,
        },
      },
      required: [],
      additionalProperties: false,
    },
    sampleArgs: {
      database: 'app.db',
      include_views: true,
    },
  },
  {
    name: 'db_describe_table',
    server: 'mcp-sqlite',
    safetyClass: 'reversible',
    description:
      'Returns column names, declared types, nullability, primary key markers, and index definitions for a single database table.',
    tags: {
      domain: 'database',
      verbs: ['describe', 'inspect', 'show', 'schema'],
      nouns: ['table', 'columns', 'index', 'database', 'schema'],
      keywords: ['ddl', 'foreign key', 'sqlite', 'types'],
    },
    parameters: {
      type: 'object',
      description: 'Target table name and optional index introspection toggle.',
      properties: {
        table_name: {
          type: 'string',
          description: 'Exact name of the table whose schema should be described.',
        },
        database: {
          type: 'string',
          description: 'SQLite database file alias.',
          default: 'app.db',
        },
        include_indexes: {
          type: 'boolean',
          description: 'Includes index definitions and uniqueness flags.',
          default: true,
        },
      },
      required: ['table_name'],
      additionalProperties: false,
    },
    sampleArgs: {
      table_name: 'jobs',
      database: 'app.db',
    },
  },
  {
    name: 'db_execute_write',
    server: 'mcp-sqlite',
    safetyClass: 'irreversible',
    irreversibleReason: 'Mutates or deletes rows or schema definitions inside the persistent database.',
    description:
      'Executes a mutating SQL statement (INSERT, UPDATE, DELETE, ALTER, or DROP) against the database. Always gated behind explicit human confirmation because destructive SQL statements may irreversibly alter stored records.',
    tags: {
      domain: 'database',
      verbs: ['execute', 'update', 'insert', 'delete', 'drop', 'alter', 'migrate'],
      nouns: ['database', 'sql', 'table', 'rows', 'record'],
      keywords: ['mutation', 'write', 'truncate', 'schema'],
    },
    parameters: {
      type: 'object',
      description: 'Mutating SQL statement and target database path.',
      properties: {
        sql: {
          type: 'string',
          description: 'Single parameterized or explicit SQL write statement to run.',
        },
        database: {
          type: 'string',
          description: 'Target SQLite database alias or path.',
          default: 'app.db',
        },
        wrap_transaction: {
          type: 'boolean',
          description: 'Executes the statement inside an explicit BEGIN/COMMIT transaction block.',
          default: true,
        },
      },
      required: ['sql'],
      additionalProperties: false,
    },
    sampleArgs: {
      sql: "DELETE FROM temp_sessions WHERE expired = 1;",
      database: 'app.db',
      wrap_transaction: true,
    },
  },

  // ─────────────────────────── EMAIL (4) ───────────────────────────
  {
    name: 'email_send',
    server: 'mcp-mail',
    safetyClass: 'irreversible',
    irreversibleReason: 'Transmits an outbound email to external recipients and cannot be undone once dispatched.',
    description:
      'Sends an email message through the configured SMTP or mail provider account to one or more recipients. Always requires explicit user confirmation because sent messages cannot be retracted.',
    tags: {
      domain: 'email',
      verbs: ['send', 'email', 'mail', 'message', 'notify', 'reply'],
      nouns: ['email', 'status', 'recipient', 'message', 'alex', 'mail'],
      keywords: ['smtp', 'subject', 'inbox', 'status email'],
    },
    parameters: {
      type: 'object',
      description: 'Recipient addressing, subject line, and plain or HTML body for outbound email.',
      properties: {
        to: {
          type: 'array',
          description: 'One or more destination email addresses or resolved contact aliases.',
          items: { type: 'string' },
          minLength: 1,
        },
        subject: {
          type: 'string',
          description: 'Concise subject line displayed in the recipient inbox.',
          minLength: 1,
        },
        body: {
          type: 'string',
          description: 'Plaintext message body sent to the listed recipients.',
        },
        cc: {
          type: 'array',
          description: 'Optional carbon-copy recipient email addresses.',
          items: { type: 'string' },
          default: [],
        },
        priority: {
          type: 'string',
          description: 'Delivery importance header attached to the outbound message.',
          enum: ['low', 'normal', 'high'],
          default: 'normal',
        },
      },
      required: ['to', 'subject', 'body'],
      additionalProperties: false,
    },
    sampleArgs: {
      to: ['alex@example.com'],
      subject: 'Weekly Status Update',
      body: 'Hi Alex,\n\nCompiler lab prototype is ready for review. All 40 schemas route locally.\n\nBest,',
    },
  },
  {
    name: 'email_draft_create',
    server: 'mcp-mail',
    safetyClass: 'reversible',
    description:
      'Saves a draft email inside the local Drafts folder without transmitting anything over the network, allowing safe human editing and review before sending.',
    tags: {
      domain: 'email',
      verbs: ['draft', 'compose', 'prepare', 'write', 'save'],
      nouns: ['email', 'draft', 'reply', 'message', 'mail'],
      keywords: ['unsent', 'review', 'subject'],
    },
    parameters: {
      type: 'object',
      description: 'Draft recipient list, subject, and body content.',
      properties: {
        to: {
          type: 'array',
          description: 'Intended recipient email addresses saved on the draft.',
          items: { type: 'string' },
        },
        subject: {
          type: 'string',
          description: 'Draft subject line.',
        },
        body: {
          type: 'string',
          description: 'Draft body copy in plaintext.',
        },
      },
      required: ['subject', 'body'],
      additionalProperties: false,
    },
    sampleArgs: {
      to: ['alex@example.com'],
      subject: 'Draft: Status Update',
      body: 'Quick draft for review before sending.',
    },
  },
  {
    name: 'email_search_inbox',
    server: 'mcp-mail',
    safetyClass: 'reversible',
    description:
      'Searches mailbox headers and message previews using sender, subject, or unread filters and returns concise metadata entries without altering read flags.',
    tags: {
      domain: 'email',
      verbs: ['search', 'find', 'check', 'list', 'read'],
      nouns: ['email', 'inbox', 'mail', 'messages', 'thread'],
      keywords: ['unread', 'sender', 'from', 'subject'],
    },
    parameters: {
      type: 'object',
      description: 'Mailbox search query and pagination limit.',
      properties: {
        query: {
          type: 'string',
          description: 'Search text matched against sender, subject, and body preview.',
        },
        unread_only: {
          type: 'boolean',
          description: 'Filters results to unread messages only.',
          default: false,
        },
        limit: {
          type: 'integer',
          description: 'Maximum number of message headers returned.',
          default: 10,
          minimum: 1,
          maximum: 50,
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    sampleArgs: {
      query: 'from:alex status',
      unread_only: true,
      limit: 5,
    },
  },
  {
    name: 'email_delete_thread',
    server: 'mcp-mail',
    safetyClass: 'irreversible',
    irreversibleReason: 'Permanently purges an email thread from the mailbox server.',
    description:
      'Permanently deletes an email thread identified by thread_id, bypassing reversible archive folders. Requires explicit confirmation before execution.',
    tags: {
      domain: 'email',
      verbs: ['delete', 'purge', 'remove', 'trash'],
      nouns: ['email', 'thread', 'message', 'mail'],
      keywords: ['permanent', 'inbox', 'cleanup'],
    },
    parameters: {
      type: 'object',
      description: 'Thread identifier and permanent deletion flag.',
      properties: {
        thread_id: {
          type: 'string',
          description: 'Mailbox identifier of the conversation thread to delete.',
        },
        permanent: {
          type: 'boolean',
          description: 'Skips the Trash folder and immediately purges the thread.',
          default: false,
        },
      },
      required: ['thread_id'],
      additionalProperties: false,
    },
    sampleArgs: {
      thread_id: 'thr_88412',
      permanent: false,
    },
  },

  // ─────────────────────────── CALENDAR (4) ───────────────────────────
  {
    name: 'calendar_list_events',
    server: 'mcp-calendar',
    safetyClass: 'reversible',
    description:
      'Lists upcoming calendar events within an ISO date window, returning event titles, start/end timestamps, locations, and attendee counts.',
    tags: {
      domain: 'calendar',
      verbs: ['list', 'check', 'show', 'view', 'get'],
      nouns: ['calendar', 'events', 'schedule', 'meetings', 'agenda'],
      keywords: ['today', 'tomorrow', 'week', 'availability'],
    },
    parameters: {
      type: 'object',
      description: 'Date window bounds for listing calendar entries.',
      properties: {
        start_date: {
          type: 'string',
          description: 'Inclusive ISO-8601 start date or timestamp (e.g. "2026-12-30").',
        },
        end_date: {
          type: 'string',
          description: 'Inclusive ISO-8601 end date or timestamp.',
        },
        calendar_id: {
          type: 'string',
          description: 'Calendar identifier to read from.',
          default: 'primary',
        },
        max_events: {
          type: 'integer',
          description: 'Maximum number of events returned.',
          default: 15,
          minimum: 1,
          maximum: 50,
        },
      },
      required: ['start_date'],
      additionalProperties: false,
    },
    sampleArgs: {
      start_date: '2026-12-30',
      end_date: '2027-01-06',
    },
  },
  {
    name: 'calendar_create_event',
    server: 'mcp-calendar',
    safetyClass: 'irreversible',
    irreversibleReason: 'Creates a calendar entry and may dispatch invitation emails to external attendees.',
    description:
      'Schedules a new calendar event and optionally invites participants via email notifications. Gated behind explicit confirmation when attendees are notified.',
    tags: {
      domain: 'calendar',
      verbs: ['create', 'schedule', 'book', 'invite', 'add'],
      nouns: ['event', 'meeting', 'calendar', 'call', 'slot'],
      keywords: ['attendees', 'invite', 'duration', 'timezone'],
    },
    parameters: {
      type: 'object',
      description: 'Timing, title, and attendee specifications for a new calendar event.',
      properties: {
        title: {
          type: 'string',
          description: 'Display title of the scheduled meeting or focus block.',
        },
        start_iso: {
          type: 'string',
          description: 'Event start timestamp in ISO-8601 format.',
        },
        duration_minutes: {
          type: 'integer',
          description: 'Total length of the event in minutes.',
          default: 30,
          minimum: 5,
          maximum: 480,
        },
        attendees: {
          type: 'array',
          description: 'Optional email addresses receiving calendar invitations.',
          items: { type: 'string' },
          default: [],
        },
      },
      required: ['title', 'start_iso'],
      additionalProperties: false,
    },
    sampleArgs: {
      title: 'Compiler Review',
      start_iso: '2026-12-30T15:00:00Z',
      duration_minutes: 30,
      attendees: ['alex@example.com'],
    },
  },
  {
    name: 'calendar_find_free_slots',
    server: 'mcp-calendar',
    safetyClass: 'reversible',
    description:
      'Computes open scheduling windows across the primary calendar matching a requested minimum duration without creating or modifying any events.',
    tags: {
      domain: 'calendar',
      verbs: ['find', 'check', 'suggest', 'locate'],
      nouns: ['slots', 'availability', 'calendar', 'time', 'meeting'],
      keywords: ['free', 'open', 'busy', 'schedule'],
    },
    parameters: {
      type: 'object',
      description: 'Day range and minimum meeting length for free-busy lookup.',
      properties: {
        date: {
          type: 'string',
          description: 'ISO date to evaluate for open availability.',
        },
        duration_minutes: {
          type: 'integer',
          description: 'Minimum contiguous free duration required in minutes.',
          default: 30,
          minimum: 15,
          maximum: 240,
        },
      },
      required: ['date'],
      additionalProperties: false,
    },
    sampleArgs: {
      date: '2026-12-30',
      duration_minutes: 45,
    },
  },
  {
    name: 'calendar_delete_event',
    server: 'mcp-calendar',
    safetyClass: 'irreversible',
    irreversibleReason: 'Deletes a calendar event and may transmit cancellation notices to all participants.',
    description:
      'Cancels and removes an existing event from the calendar by event_id. Requires explicit user confirmation to prevent accidental meeting cancellations.',
    tags: {
      domain: 'calendar',
      verbs: ['delete', 'cancel', 'remove'],
      nouns: ['event', 'meeting', 'calendar', 'appointment'],
      keywords: ['notify', 'cancellation'],
    },
    parameters: {
      type: 'object',
      description: 'Target event ID and cancellation notification setting.',
      properties: {
        event_id: {
          type: 'string',
          description: 'Unique calendar event identifier scheduled for cancellation.',
        },
        notify_attendees: {
          type: 'boolean',
          description: 'Sends cancellation emails to invited participants.',
          default: true,
        },
      },
      required: ['event_id'],
      additionalProperties: false,
    },
    sampleArgs: {
      event_id: 'evt_2091',
      notify_attendees: true,
    },
  },

  // ─────────────────────────── SYSTEM (4) ───────────────────────────
  {
    name: 'sys_get_metrics',
    server: 'mcp-system',
    safetyClass: 'reversible',
    description:
      'Reads a lightweight local snapshot of host CPU load, memory consumption, swap usage, and disk availability to help diagnose local LLM memory pressure.',
    tags: {
      domain: 'system',
      verbs: ['check', 'get', 'inspect', 'monitor', 'read'],
      nouns: ['cpu', 'memory', 'ram', 'disk', 'system', 'gpu'],
      keywords: ['vram', 'load', 'metrics', 'hardware', 'laptop'],
    },
    parameters: {
      type: 'object',
      description: 'Subsystem flags controlling which host metrics are collected.',
      properties: {
        include_disk: {
          type: 'boolean',
          description: 'Includes free and total capacity for mounted local volumes.',
          default: true,
        },
        include_gpu: {
          type: 'boolean',
          description: 'Attempts to read VRAM utilization when a local GPU driver is present.',
          default: true,
        },
      },
      required: [],
      additionalProperties: false,
    },
    sampleArgs: {
      include_disk: true,
      include_gpu: true,
    },
  },
  {
    name: 'sys_list_processes',
    server: 'mcp-system',
    safetyClass: 'reversible',
    description:
      'Lists active local processes sorted by CPU or memory usage so developers can locate runaway scripts, local inference servers, or occupied ports.',
    tags: {
      domain: 'system',
      verbs: ['list', 'show', 'inspect', 'find'],
      nouns: ['processes', 'pid', 'memory', 'cpu', 'ports', 'system'],
      keywords: ['ollama', 'llama', 'ps', 'top'],
    },
    parameters: {
      type: 'object',
      description: 'Sorting and filtering criteria for process enumeration.',
      properties: {
        sort_by: {
          type: 'string',
          description: 'Metric used to order returned process rows.',
          enum: ['memory', 'cpu', 'pid'],
          default: 'memory',
        },
        name_filter: {
          type: 'string',
          description: 'Optional case-insensitive substring matching process command name.',
        },
        limit: {
          type: 'integer',
          description: 'Maximum process entries returned.',
          default: 15,
          minimum: 1,
          maximum: 100,
        },
      },
      required: [],
      additionalProperties: false,
    },
    sampleArgs: {
      sort_by: 'memory',
      name_filter: 'ollama',
      limit: 10,
    },
  },
  {
    name: 'sys_env_read',
    server: 'mcp-system',
    safetyClass: 'reversible',
    description:
      'Inspects non-secret environment variable keys and safely redacted presence indicators for debugging local runtime configuration.',
    tags: {
      domain: 'system',
      verbs: ['read', 'check', 'get', 'inspect', 'list'],
      nouns: ['env', 'environment', 'variable', 'config', 'system'],
      keywords: ['runtime', 'path', 'redacted', 'dotenv'],
    },
    parameters: {
      type: 'object',
      description: 'Key name or prefix selector for safe environment inspection.',
      properties: {
        prefix: {
          type: 'string',
          description: 'Optional environment variable prefix filter (such as "OLLAMA_").',
        },
        redact_values: {
          type: 'boolean',
          description: 'Masks variable values and only reports whether they are defined.',
          default: true,
        },
      },
      required: [],
      additionalProperties: false,
    },
    sampleArgs: {
      prefix: 'OLLAMA_',
      redact_values: true,
    },
  },
  {
    name: 'sys_write_env_var',
    server: 'mcp-system',
    safetyClass: 'irreversible',
    irreversibleReason: 'Writes persistent configuration into the local runtime profile or .env file.',
    description:
      'Sets or updates an environment variable inside the local runtime configuration file. Always gated behind confirmation because altered runtime variables can affect subsequent processes.',
    tags: {
      domain: 'system',
      verbs: ['set', 'write', 'update', 'configure'],
      nouns: ['env', 'environment', 'variable', 'setting', 'system'],
      keywords: ['dotenv', 'export', 'persist'],
    },
    parameters: {
      type: 'object',
      description: 'Environment variable key, value, and target file.',
      properties: {
        key: {
          type: 'string',
          description: 'Uppercase environment variable name to write.',
          pattern: '^[A-Z0-9_]+$',
        },
        value: {
          type: 'string',
          description: 'New string value assigned to the variable.',
        },
        target_file: {
          type: 'string',
          description: 'Target local environment file path.',
          default: '.env.local',
        },
      },
      required: ['key', 'value'],
      additionalProperties: false,
    },
    sampleArgs: {
      key: 'OLLAMA_NUM_CTX',
      value: '4096',
      target_file: '.env.local',
    },
  },
];

export function getToolByName(name: string): ToolSchema | undefined {
  return TOOL_REGISTRY.find((t) => t.name === name);
}
