import type {
  ConfirmGatePayload,
  DiffLine,
  JsonSchemaProperty,
  ParsedToolCall,
  RollbackSnapshot,
  ToolSchema,
  ValidationIssue,
  ValidationResult,
} from './types';

function extractJsonPayload(raw: string): { jsonText: string; extractedFromFence: boolean } {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    return { jsonText: fenceMatch[1].trim(), extractedFromFence: true };
  }
  return { jsonText: trimmed, extractedFromFence: false };
}

function describeJsType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function matchesExpectedType(value: unknown, prop: JsonSchemaProperty): boolean {
  switch (prop.type) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'array': {
      if (!Array.isArray(value)) return false;
      if (prop.items) {
        return value.every((item) => {
          if (prop.items?.type === 'integer') {
            return typeof item === 'number' && Number.isInteger(item);
          }
          if (prop.items?.type === 'number') {
            return typeof item === 'number' && Number.isFinite(item);
          }
          if (prop.items?.type === 'array') {
            return Array.isArray(item);
          }
          if (prop.items?.type === 'object') {
            return typeof item === 'object' && item !== null && !Array.isArray(item);
          }
          return typeof item === prop.items?.type;
        });
      }
      return true;
    }
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value);
    default:
      return true;
  }
}

function buildRetryPrompt(issues: ValidationIssue[], activeTools: ToolSchema[], targetTool?: ToolSchema): string {
  const lines: string[] = ['INVALID_TOOL_CALL — Fix and return JSON only:'];
  for (const issue of issues.slice(0, 4)) {
    lines.push(`- ${issue.message}`);
  }
  if (targetTool) {
    const req = targetTool.parameters.required.length
      ? targetTool.parameters.required.join(', ')
      : '(none)';
    lines.push(`Expected tool: "${targetTool.name}" | required args: ${req}`);
    lines.push(`Valid shape: ${JSON.stringify({ tool: targetTool.name, args: targetTool.sampleArgs })}`);
  } else {
    lines.push(`Allowed tools: ${activeTools.map((t) => t.name).join(', ')}`);
    lines.push('Valid shape: {"tool":"<name>","args":{...}}');
  }
  return lines.join('\n');
}

function computeSimpleDiff(beforeText: string, afterText: string): DiffLine[] {
  const beforeLines = beforeText.split('\n');
  const afterLines = afterText.split('\n');
  const maxLen = Math.max(beforeLines.length, afterLines.length);
  const diff: DiffLine[] = [];

  for (let i = 0; i < maxLen; i += 1) {
    const b = beforeLines[i];
    const a = afterLines[i];
    if (b === a && b !== undefined) {
      diff.push({
        type: 'context',
        lineNumberBefore: i + 1,
        lineNumberAfter: i + 1,
        text: b,
      });
    } else {
      if (b !== undefined) {
        diff.push({
          type: 'removed',
          lineNumberBefore: i + 1,
          text: b,
        });
      }
      if (a !== undefined) {
        diff.push({
          type: 'added',
          lineNumberAfter: i + 1,
          text: a,
        });
      }
    }
  }
  return diff;
}

function buildSimulatedSnapshot(tool: ToolSchema, args: Record<string, unknown>, idSuffix: string): RollbackSnapshot {
  const pathArg =
    typeof args.path === 'string'
      ? args.path
      : typeof args.note_id === 'string'
        ? args.note_id
        : typeof args.title === 'string'
          ? `${typeof args.folder === 'string' ? args.folder : 'inbox'}/${args.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`
          : typeof args.repo_path === 'string'
            ? `${args.repo_path}/.hyperion-read-trace.log`
            : `workspace/${tool.name}.snapshot`;

  let beforeContent = '';
  let afterContent = '';
  let summary = '';

  if (tool.name === 'fs_patch_file' && typeof args.search === 'string' && typeof args.replace === 'string') {
    beforeContent = `// Simulated workspace file: ${pathArg}\n${args.search}\nexport const MODE = 'local';`;
    afterContent = `// Simulated workspace file: ${pathArg}\n${args.replace}\nexport const MODE = 'local';`;
    summary = `Patched 1 occurrence in ${pathArg}`;
  } else if (tool.name === 'fs_write_file' && typeof args.content === 'string') {
    beforeContent = `// Previous ${pathArg} (empty draft)\n`;
    afterContent = args.content.trimEnd();
    summary = `Wrote ${afterContent.split('\n').length} lines to ${pathArg}`;
  } else if (tool.name === 'notes_create' && typeof args.body === 'string') {
    const title = typeof args.title === 'string' ? args.title : 'Untitled Note';
    beforeContent = `(no existing file at ${pathArg})`;
    afterContent = `# ${title}\n\n${args.body.trimEnd()}`;
    summary = `Created Markdown note at ${pathArg}`;
  } else if (tool.name === 'notes_append' && typeof args.text === 'string') {
    beforeContent = `# Existing Note\n\n- Initial checklist item`;
    afterContent = `# Existing Note\n\n- Initial checklist item\n${args.text}`;
    summary = `Appended block to ${pathArg}`;
  } else {
    beforeContent = `// Snapshot baseline before ${tool.name}\n{\n  "tool": "${tool.name}",\n  "state": "unchanged"\n}`;
    afterContent = `// Simulated result payload for ${tool.name}\n${JSON.stringify({ tool: tool.name, args, status: 'simulated_ok' }, null, 2)}`;
    summary = `Captured simulated reversible action for ${tool.name}`;
  }

  return {
    id: `snap_${idSuffix}`,
    toolName: tool.name,
    targetPath: pathArg,
    createdAt: new Date().toISOString(),
    status: 'applied',
    summary,
    beforeContent,
    afterContent,
    diff: computeSimpleDiff(beforeContent, afterContent),
  };
}

function buildConfirmGate(tool: ToolSchema, args: Record<string, unknown>, idSuffix: string): ConfirmGatePayload {
  let summary = `Review ${tool.name} arguments before allowing execution.`;
  if (tool.name === 'shell_exec' && typeof args.command === 'string') {
    summary = `Execute shell command: "${args.command}"`;
  } else if (tool.name === 'fs_delete_file' && typeof args.path === 'string') {
    summary = `Permanently delete path: "${args.path}"`;
  } else if (tool.name === 'email_send') {
    const to = Array.isArray(args.to) ? args.to.join(', ') : String(args.to ?? '');
    summary = `Send outbound email to ${to || 'recipient'}`;
  } else if (tool.name === 'web_http_post' && typeof args.url === 'string') {
    summary = `Send HTTP POST payload to ${args.url}`;
  } else if (tool.name === 'db_execute_write' && typeof args.sql === 'string') {
    summary = `Run mutating SQL statement: ${args.sql}`;
  }

  return {
    id: `gate_${idSuffix}`,
    toolName: tool.name,
    safetyClass: 'irreversible',
    reason:
      tool.irreversibleReason ??
      'This tool causes external or destructive side effects that cannot be automatically rolled back.',
    summary,
    args,
    status: 'pending',
  };
}

let counter = 1;
function nextId(): string {
  counter += 1;
  return `${Date.now().toString(36)}_${counter}`;
}

/**
 * Validates raw LLM JSON output against the active compiled tool set.
 * - Handles markdown code fences gracefully.
 * - Returns concise small-model retry instructions on failure (no stack traces).
 * - Creates a RollbackSnapshot for reversible tools, or a ConfirmGate for irreversible tools.
 */
export function validateToolCall(rawOutput: string, activeTools: ToolSchema[]): ValidationResult {
  const { jsonText, extractedFromFence } = extractJsonPayload(rawOutput);

  if (!jsonText) {
    const issues: ValidationIssue[] = [
      {
        code: 'EMPTY_OUTPUT',
        message: 'Output is empty. Emit exactly one JSON object with "tool" and "args".',
      },
    ];
    return {
      valid: false,
      extractedFromFence,
      issues,
      retryPrompt: buildRetryPrompt(issues, activeTools),
      mode: 'error',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    const issues: ValidationIssue[] = [
      {
        code: 'INVALID_JSON',
        message: 'Malformed JSON syntax. Check quotes, commas, and closing braces.',
      },
    ];
    return {
      valid: false,
      extractedFromFence,
      issues,
      retryPrompt: buildRetryPrompt(issues, activeTools),
      mode: 'error',
    };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    const issues: ValidationIssue[] = [
      {
        code: 'NOT_AN_OBJECT',
        expected: 'object',
        received: describeJsType(parsed),
        message: `Top-level value must be a JSON object, got ${describeJsType(parsed)}.`,
      },
    ];
    return {
      valid: false,
      extractedFromFence,
      issues,
      retryPrompt: buildRetryPrompt(issues, activeTools),
      mode: 'error',
    };
  }

  const record = parsed as Record<string, unknown>;
  const toolName = typeof record.tool === 'string' ? record.tool : typeof record.name === 'string' ? record.name : '';

  if (!toolName) {
    const issues: ValidationIssue[] = [
      {
        code: 'MISSING_TOOL_NAME',
        field: 'tool',
        message: 'Missing string field "tool" specifying which compiled tool to invoke.',
      },
    ];
    return {
      valid: false,
      extractedFromFence,
      issues,
      retryPrompt: buildRetryPrompt(issues, activeTools),
      mode: 'error',
    };
  }

  const matchedTool = activeTools.find((t) => t.name === toolName);
  if (!matchedTool) {
    const issues: ValidationIssue[] = [
      {
        code: 'UNKNOWN_TOOL',
        field: 'tool',
        received: toolName,
        message: `Tool "${toolName}" is not in the active compiled set (${activeTools.map((t) => t.name).join(', ')}).`,
      },
    ];
    return {
      valid: false,
      extractedFromFence,
      issues,
      retryPrompt: buildRetryPrompt(issues, activeTools),
      mode: 'error',
    };
  }

  const argsCandidate = record.args !== undefined ? record.args : record.arguments;
  if (argsCandidate === undefined) {
    const issues: ValidationIssue[] = [
      {
        code: 'MISSING_ARGS',
        field: 'args',
        message: `Missing "args" object for tool "${matchedTool.name}".`,
      },
    ];
    return {
      valid: false,
      extractedFromFence,
      matchedTool,
      issues,
      retryPrompt: buildRetryPrompt(issues, activeTools, matchedTool),
      mode: 'error',
    };
  }

  if (typeof argsCandidate !== 'object' || argsCandidate === null || Array.isArray(argsCandidate)) {
    const issues: ValidationIssue[] = [
      {
        code: 'ARGS_NOT_OBJECT',
        field: 'args',
        expected: 'object',
        received: describeJsType(argsCandidate),
        message: `Field "args" must be a JSON object, got ${describeJsType(argsCandidate)}.`,
      },
    ];
    return {
      valid: false,
      extractedFromFence,
      matchedTool,
      issues,
      retryPrompt: buildRetryPrompt(issues, activeTools, matchedTool),
      mode: 'error',
    };
  }

  const args = argsCandidate as Record<string, unknown>;
  const issues: ValidationIssue[] = [];

  for (const reqField of matchedTool.parameters.required) {
    const val = args[reqField];
    if (val === undefined || val === null || val === '') {
      issues.push({
        code: 'MISSING_REQUIRED_FIELD',
        field: reqField,
        expected: matchedTool.parameters.properties[reqField]?.type,
        message: `Missing required field "${reqField}" (${matchedTool.parameters.properties[reqField]?.type ?? 'value'}).`,
      });
    }
  }

  for (const [key, value] of Object.entries(args)) {
    const propDef = matchedTool.parameters.properties[key];
    if (!propDef || value === undefined || value === null) continue;

    if (!matchesExpectedType(value, propDef)) {
      issues.push({
        code: 'TYPE_MISMATCH',
        field: key,
        expected: propDef.type,
        received: describeJsType(value),
        message: `Field "${key}" expected ${propDef.type}, got ${describeJsType(value)}.`,
      });
      continue;
    }

    if (propDef.enum && propDef.enum.length > 0 && !propDef.enum.includes(value as string | number | boolean)) {
      issues.push({
        code: 'ENUM_MISMATCH',
        field: key,
        expected: propDef.enum.join(' | '),
        received: String(value),
        message: `Field "${key}" must be one of [${propDef.enum.join(', ')}], got "${String(value)}".`,
      });
    }
  }

  if (issues.length > 0) {
    return {
      valid: false,
      extractedFromFence,
      matchedTool,
      issues,
      retryPrompt: buildRetryPrompt(issues, activeTools, matchedTool),
      mode: 'error',
    };
  }

  const parsedCall: ParsedToolCall = { tool: matchedTool.name, args };
  const idSuffix = nextId();

  if (matchedTool.safetyClass === 'irreversible') {
    return {
      valid: true,
      extractedFromFence,
      parsedCall,
      matchedTool,
      issues: [],
      confirmGate: buildConfirmGate(matchedTool, args, idSuffix),
      mode: 'irreversible_gate',
    };
  }

  return {
    valid: true,
    extractedFromFence,
    parsedCall,
    matchedTool,
    issues: [],
    snapshot: buildSimulatedSnapshot(matchedTool, args, idSuffix),
    mode: 'reversible_snapshot',
  };
}
