import { stripVTControlCharacters } from 'node:util';

const MOST_OUTPUT_SENT = 8000;
const KEPT_FROM_THE_END = 2000;

const FILE_REASON =
  '.env holds local secrets and cannot be edited by the agent. Ask the user to make the change directly.';
const COMMAND_REASON =
  'This command names .env, which holds local secrets and cannot be modified by the agent. Ask the user directly if changes or values from .env are needed.';

// Match .env as a standalone name, not part of .env.example or .venv.
const NAMES_ENV = /(?<![\w.-])\.env(?![\w.-])/i;
const COMMAND_TOOLS = new Set(['run_command', 'Bash', 'PowerShell']);
const SKIP_STOP_REASONS = new Set([
  'USER_CANCELED',
  'ERROR',
  'MAX_INVOCATIONS',
  'MAX_FORCED_INVOCATIONS',
  'MAX_TOKEN_BUDGET_EXCEEDED',
  'TERMINAL_CUSTOM_HOOK',
]);

/** True when filePath points to a file named .env in any directory. */
export function isEnvFile(filePath) {
  const baseName = filePath.split(/[\\/]/).pop() ?? '';
  return baseName.toLowerCase() === '.env';
}

function getEnvGuardReason(toolName, toolArgs) {
  if (COMMAND_TOOLS.has(toolName)) {
    const commandLine = toolArgs.CommandLine ?? toolArgs.command ?? '';
    return typeof commandLine === 'string' && NAMES_ENV.test(commandLine) ? COMMAND_REASON : null;
  }

  const filePath =
    toolArgs.Path ?? toolArgs.TargetFile ?? toolArgs.AbsolutePath ?? toolArgs.file_path ?? toolArgs.path;
  return typeof filePath === 'string' && isEnvFile(filePath) ? FILE_REASON : null;
}

/**
 * Evaluate an Antigravity PreToolUse payload and return the JSON response.
 * Returns {} when the tool call does not target .env so normal permission checks apply.
 */
export function envGuardReply(payload = {}) {
  const toolCall = payload.toolCall ?? {};
  const toolName = toolCall.name ?? '';
  const toolArgs = toolCall.args ?? {};
  const reason = getEnvGuardReason(toolName, toolArgs);
  if (!reason) {
    return { decision: 'allow' };
  }
  return {
    decision: 'deny',
    reason,
  };
}

function lastLineBreak(text) {
  const index = text.lastIndexOf('\n');
  return index === -1 ? text.length : index;
}

/** Trim middle lines when output exceeds maxLength, preserving head and summary tail. */
export function shortenOutput(text, maxLength = MOST_OUTPUT_SENT) {
  if (text.length <= maxLength) {
    return text;
  }
  const note = '\n[Some output was omitted. Run npm run check:quick to see full output.]\n';
  const headLimit = Math.max(0, maxLength - KEPT_FROM_THE_END - note.length);
  const head = text.slice(0, headLimit);
  const tail = text.slice(-KEPT_FROM_THE_END);
  const nextLine = tail.indexOf('\n');
  return head.slice(0, lastLineBreak(head)) + note + (nextLine === -1 ? tail : tail.slice(nextLine + 1));
}

function buildFailureReason(output) {
  return [
    'npm run check:quick failed. Fix the issues and re-run npm run check:quick to confirm.',
    'This hook only blocks once per turn, so explain any remaining blocker if it cannot be resolved.',
    '',
    shortenOutput(stripVTControlCharacters(output).trim()),
  ].join('\n');
}

/**
 * Evaluate an Antigravity Stop payload and decide whether to continue.
 * Blocks at most once per turn by checking continuationActive.
 */
export function stopHookReply(payload = {}, runCheck) {
  if (payload.continuationActive || (typeof payload.executionNum === 'number' && payload.executionNum > 0)) {
    return {};
  }
  if (payload.terminationReason && SKIP_STOP_REASONS.has(payload.terminationReason)) {
    return {};
  }
  const { passed, output } = runCheck();
  if (passed) {
    return {};
  }
  return {
    decision: 'continue',
    reason: buildFailureReason(output),
  };
}
