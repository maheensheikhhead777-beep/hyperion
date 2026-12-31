import { calcReductionPct, estimateTokens, safeJsonStringify } from './tokens';
import type {
  CompiledBundleSummary,
  CompiledParamSpec,
  CompiledSchemaPayload,
  CompiledTool,
  JsonSchemaProperty,
  ToolSchema,
} from './types';

/**
 * Concise disambiguation hints (strictly <= 8 words each) emitted inside
 * every compiled schema so 3B–8B models don't guess wrong on similar names.
 */
const TOOL_HINTS: Record<string, string> = {
  fs_read_file: 'Read text or line range from file',
  fs_write_file: 'Create or overwrite a workspace file',
  fs_patch_file: 'Replace exact snippet inside existing file',
  fs_delete_file: 'Permanently delete a file or folder',
  git_status: 'Check branch and modified or staged files',
  git_diff: 'Show line-level uncommitted or staged diff',
  git_log: 'List recent commit history with authors',
  git_commit: 'Record staged changes as new git commit',
  search_grep: 'Search text or regex across source files',
  search_files: 'Find workspace file paths matching a glob',
  search_symbols: 'Locate exported function, class, or type definitions',
  search_references: 'Find all imports and usages of symbol',
  shell_exec: 'Run an arbitrary shell command (gated)',
  shell_run_tests: 'Execute configured unit test runner on target',
  shell_install_pkg: 'Install dependency via npm, pnpm, pip, cargo',
  shell_kill_process: 'Send POSIX termination signal to local PID',
  web_search: 'Search web index for docs and snippets',
  web_fetch_page: 'HTTP GET URL and return clean text',
  web_http_post: 'Send HTTP POST JSON to remote endpoint',
  web_summarize_url: 'Fetch public URL and return key bullets',
  notes_create: 'Save a new local Markdown note',
  notes_read: 'Read full Markdown note by id',
  notes_search: 'Full-text search inside local Markdown notes',
  notes_append: 'Append text block to an existing note',
  db_query_select: 'Run read-only SQL SELECT on local SQLite',
  db_list_tables: 'List tables and views in local database',
  db_describe_table: 'Show columns and indexes for one table',
  db_execute_write: 'Run mutating SQL write statement (gated)',
  email_send: 'Send outbound email to recipients (gated)',
  email_draft_create: 'Save unsent email draft locally',
  email_search_inbox: 'Search mailbox headers by sender or subject',
  email_delete_thread: 'Permanently purge email thread from mailbox',
  calendar_list_events: 'List upcoming calendar events in date window',
  calendar_create_event: 'Schedule new meeting and invite attendees',
  calendar_find_free_slots: 'Find open calendar slots for duration',
  calendar_delete_event: 'Cancel and remove calendar event by id',
  sys_get_metrics: 'Read host CPU, RAM, swap, disk, GPU',
  sys_list_processes: 'List running processes sorted by memory/CPU',
  sys_env_read: 'Inspect redacted local environment variable keys',
  sys_write_env_var: 'Persist environment variable in local dotenv file',
};

function resolveHint(tool: ToolSchema): string {
  const candidate = tool.hint ?? TOOL_HINTS[tool.name] ?? tool.description;
  const words = candidate.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 8).join(' ');
}

function compactPropertyType(prop: JsonSchemaProperty, isRequired: boolean): string | CompiledParamSpec {
  const hasEnum = Array.isArray(prop.enum) && prop.enum.length > 0;
  const hasItems = prop.type === 'array' && prop.items;

  if (!hasEnum && !hasItems) {
    return isRequired ? prop.type : `${prop.type}?`;
  }

  const spec: CompiledParamSpec = {
    type: isRequired ? prop.type : `${prop.type}?`,
  };
  if (hasEnum && prop.enum) {
    spec.enum = prop.enum;
  }
  if (hasItems && prop.items) {
    spec.items = prop.items.type;
  }
  return spec;
}

/**
 * Compiles a verbose MCP tool schema into a tight strict contract with a short
 * disambiguation hint (<= 8 words) and 1 concrete JSON call example.
 * Token counts compare MINIFIED raw JSON vs MINIFIED compiled JSON strictly
 * apples-to-apples while preserving pretty-printed rawJson for UI viewing.
 */
export function compileToolSchema(tool: ToolSchema): CompiledTool {
  const rawObject = {
    name: tool.name,
    description: tool.description,
    inputSchema: tool.parameters,
  };

  const requiredSet = new Set(tool.parameters.required);
  const compactArgs: Record<string, string | CompiledParamSpec> = {};

  for (const [propName, propDef] of Object.entries(tool.parameters.properties)) {
    const isRequired = requiredSet.has(propName);
    compactArgs[propName] = compactPropertyType(propDef, isRequired);
  }

  const hint = resolveHint(tool);

  const compiledObject: CompiledSchemaPayload = {
    tool: tool.name,
    hint,
    safety: tool.safetyClass,
    args: compactArgs,
    required: [...tool.parameters.required],
  };

  const exampleCall = {
    tool: tool.name,
    args: tool.sampleArgs,
  };

  // Pretty-printed strictly for UI code viewer
  const rawJson = safeJsonStringify(rawObject, 2);
  // Apples-to-apples minified payloads for token math
  const rawMinifiedJson = JSON.stringify(rawObject);
  const compiledJson = JSON.stringify(compiledObject);
  const exampleJson = JSON.stringify(exampleCall);

  const compiledWithExampleJson = safeJsonStringify(
    {
      schema: compiledObject,
      example: exampleCall,
    },
    2,
  );

  const rawTokens = estimateTokens(rawMinifiedJson);
  const compiledTokens = estimateTokens(compiledJson);
  const exampleTokens = estimateTokens(exampleJson);
  const compiledTotalTokens = compiledTokens + exampleTokens;
  const savedTokens = Math.max(0, rawTokens - compiledTotalTokens);
  const reductionPct = calcReductionPct(rawTokens, compiledTotalTokens);

  return {
    name: tool.name,
    domain: tool.tags.domain,
    safetyClass: tool.safetyClass,
    hint,
    rawObject,
    compiledObject,
    exampleCall,
    rawJson,
    rawMinifiedJson,
    compiledJson,
    exampleJson,
    compiledWithExampleJson,
    rawTokens,
    compiledTokens,
    exampleTokens,
    compiledTotalTokens,
    savedTokens,
    reductionPct,
  };
}

/**
 * Compiles the selected top-K tools and computes live apples-to-apples token
 * totals (minified raw vs. minified compiled+hint+example) against both the
 * full MCP registry and the selected uncompiled subset.
 */
export function compileToolBundle(
  selectedTools: ToolSchema[],
  fullRegistry: ToolSchema[],
): CompiledBundleSummary {
  const fullRawPayload = fullRegistry.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.parameters,
  }));
  const registryRawJson = safeJsonStringify(fullRawPayload, 2);
  const registryRawMinifiedJson = JSON.stringify(fullRawPayload);
  const registryRawTokens = estimateTokens(registryRawMinifiedJson);

  const tools = selectedTools.map(compileToolSchema);
  const selectedRawTokens = tools.reduce((sum, t) => sum + t.rawTokens, 0);
  const compiledOnlyTokens = tools.reduce((sum, t) => sum + t.compiledTokens, 0);
  const compiledWithExamplesTokens = tools.reduce((sum, t) => sum + t.compiledTotalTokens, 0);

  return {
    tools,
    registryRawJson,
    registryRawMinifiedJson,
    registryRawTokens,
    selectedRawTokens,
    compiledOnlyTokens,
    compiledWithExamplesTokens,
    savedVsRegistryTokens: Math.max(0, registryRawTokens - compiledWithExamplesTokens),
    reductionVsRegistryPct: calcReductionPct(registryRawTokens, compiledWithExamplesTokens),
    savedVsSelectedRawTokens: Math.max(0, selectedRawTokens - compiledWithExamplesTokens),
    reductionVsSelectedRawPct: calcReductionPct(selectedRawTokens, compiledWithExamplesTokens),
  };
}
