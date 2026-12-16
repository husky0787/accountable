import { stripVTControlCharacters } from "node:util";

const MOST_OUTPUT_SENT = 8000;
const KEPT_FROM_THE_END = 2000;

const FILE_REASON =
  ".env holds local secrets and cannot be edited by the agent. Ask the user to make the change directly.";
const COMMAND_REASON =
  "This command names .env, which holds local secrets and cannot be modified by the agent. Ask the user directly if changes or values from .env are needed.";

// Match .env as a standalone name, not part of .env.example or .venv.
const NAMES_ENV = /(?<![\w.-])\.env(?![\w.-])/i;
const COMMAND_TOOLS = new Set(["run_command", "Bash", "PowerShell"]);
const SKIP_STOP_REASONS = new Set([
  "USER_CANCELED",
  "ERROR",
  "MAX_INVOCATIONS",
  "MAX_FORCED_INVOCATIONS",
  "MAX_TOKEN_BUDGET_EXCEEDED",
  "TERMINAL_CUSTOM_HOOK",
]);

/** True when filePath points to a file named .env in any directory. */
export function isEnvFile(filePath) {
  const baseName = filePath.split(/[\\/]/).pop() ?? "";
  return baseName.toLowerCase() === ".env";
}

function getEnvGuardReason(toolName, toolArgs) {
  if (COMMAND_TOOLS.has(toolName)) {
    const commandLine = toolArgs.CommandLine ?? toolArgs.command ?? "";
    return typeof commandLine === "string" && NAMES_ENV.test(commandLine)
      ? COMMAND_REASON
      : null;
  }

  const filePath =
    toolArgs.Path ??
    toolArgs.TargetFile ??
    toolArgs.AbsolutePath ??
    toolArgs.file_path ??
    toolArgs.path;
  return typeof filePath === "string" && isEnvFile(filePath)
    ? FILE_REASON
    : null;
}

/**
 * Evaluate an Antigravity PreToolUse payload and return the JSON response.
 * Returns {} when the tool call does not target .env so normal permission checks apply.
 */
export function envGuardReply(payload = {}) {
  const toolCall = payload.toolCall ?? {};
  const toolName = toolCall.name ?? "";
  const toolArgs = toolCall.args ?? {};
  const reason = getEnvGuardReason(toolName, toolArgs);
  if (!reason) {
    return { decision: "allow" };
  }
  return {
    decision: "deny",
    reason,
  };
}

function lastLineBreak(text) {
  const index = text.lastIndexOf("\n");
  return index === -1 ? text.length : index;
}

/** Trim middle lines when output exceeds maxLength, preserving head and summary tail. */
export function shortenOutput(text, maxLength = MOST_OUTPUT_SENT) {
  if (text.length <= maxLength) {
    return text;
  }
  const note =
    "\n[Some output was omitted. Run npm run check:quick to see full output.]\n";
  const headLimit = Math.max(0, maxLength - KEPT_FROM_THE_END - note.length);
  const head = text.slice(0, headLimit);
  const tail = text.slice(-KEPT_FROM_THE_END);
  const nextLine = tail.indexOf("\n");
  return (
    head.slice(0, lastLineBreak(head)) +
    note +
    (nextLine === -1 ? tail : tail.slice(nextLine + 1))
  );
}

function buildFailureReason(output) {
  return [
    "npm run check:quick failed. Fix the issues and re-run npm run check:quick to confirm.",
    "This hook only blocks once per turn, so explain any remaining blocker if it cannot be resolved.",
    "",
    shortenOutput(stripVTControlCharacters(output).trim()),
  ].join("\n");
}

const READONLY_DENY_REASON =
  "reviewer only runs read-only inspection commands (such as git diff, git log, git show, git grep, grep, rg, or read-only directory/file readers).";

const ALWAYS_READONLY_GIT_SUBCOMMANDS = new Set([
  "blame",
  "cat-file",
  "check-ignore",
  "count-objects",
  "describe",
  "diff",
  "diff-files",
  "diff-index",
  "diff-tree",
  "for-each-ref",
  "grep",
  "log",
  "ls-files",
  "ls-tree",
  "merge-base",
  "name-rev",
  "rev-list",
  "rev-parse",
  "shortlog",
  "show",
  "show-ref",
  "status",
  "whatchanged",
]);

const READONLY_BRANCH_VALUE_FLAGS = new Set([
  "--abbrev",
  "--color",
  "--contains",
  "--format",
  "--merged",
  "--no-contains",
  "--no-merged",
  "--points-at",
  "--sort",
]);

const READONLY_BRANCH_FLAGS = new Set([
  "-a",
  "--all",
  "-r",
  "--remotes",
  "-v",
  "-vv",
  "--verbose",
  "--show-current",
  "--list",
  "--no-color",
  "--no-abbrev",
]);

const READONLY_COMMANDS = new Set([
  "ack",
  "ag",
  "basename",
  "cat",
  "cmp",
  "diff",
  "dir",
  "dirname",
  "egrep",
  "fgrep",
  "file",
  "find",
  "findstr",
  "fl",
  "format-list",
  "format-table",
  "ft",
  "gc",
  "gci",
  "get-childitem",
  "get-content",
  "get-item",
  "get-itemproperty",
  "get-location",
  "gl",
  "grep",
  "head",
  "join-path",
  "jq",
  "ls",
  "measure-object",
  "nl",
  "pwd",
  "readlink",
  "realpath",
  "resolve-path",
  "rg",
  "select",
  "select-object",
  "select-string",
  "sls",
  "sort",
  "sort-object",
  "split-path",
  "stat",
  "tail",
  "test-path",
  "tree",
  "uniq",
  "wc",
  "where",
  "where-object",
  "which",
  "whoami",
]);

const UNSAFE_FIND_FLAGS = new Set([
  "-delete",
  "-exec",
  "-execdir",
  "-fls",
  "-fprint",
  "-fprint0",
  "-fprintf",
  "-ok",
  "-okdir",
]);

const UNSAFE_RG_FLAGS = new Set(["--pre", "--pre-glob"]);

function readSeparatorLength(text, index) {
  const two = text.slice(index, index + 2);
  if (two === "&&" || two === "||") {
    return 2;
  }
  const ch = text[index];
  return ch === "|" || ch === ";" || ch === "\n" || ch === "\r" ? 1 : 0;
}

function isDisallowedSubshell(ch, next) {
  return ch === "`" || (ch === "$" && next === "(");
}

function splitPipelineTokens(commandLine) {
  const state = {
    segments: [],
    tokens: [],
    current: "",
    quote: null,
    hasToken: false,
  };

  const pushToken = () => {
    if (state.hasToken || state.current.length > 0) {
      state.tokens.push(state.current);
      state.current = "";
      state.hasToken = false;
    }
  };
  const pushSegment = () => {
    pushToken();
    state.segments.push(state.tokens);
    state.tokens = [];
  };

  for (let i = 0; i < commandLine.length; i += 1) {
    const ch = commandLine[i];
    const next = commandLine[i + 1];
    if (state.quote === "'") {
      if (ch === "'") state.quote = null;
      else state.current += ch;
      continue;
    }
    if (isDisallowedSubshell(ch, next)) return null;
    if (state.quote === '"') {
      if (ch === "\\" && (next === '"' || next === "\\")) {
        state.current += next;
        i += 1;
      } else if (ch === '"') {
        state.quote = null;
      } else {
        state.current += ch;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      state.quote = ch;
      state.hasToken = true;
      continue;
    }
    if (ch === ">" || (ch === "<" && next === "(")) return null;
    const sepLen = readSeparatorLength(commandLine, i);
    if (sepLen > 0) {
      pushSegment();
      i += sepLen - 1;
      continue;
    }
    if (/\s/.test(ch)) {
      pushToken();
      continue;
    }
    state.current += ch;
    state.hasToken = true;
  }

  if (state.quote !== null) return null;
  pushSegment();
  return state.segments;
}

function isReadonlyGitBranch(args) {
  let listingMode = false;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    const flagName = arg.split("=")[0];
    if (READONLY_BRANCH_VALUE_FLAGS.has(flagName)) {
      if (!arg.includes("=")) i += 1;
      continue;
    }
    if (flagName === "--list") {
      listingMode = true;
      continue;
    }
    if (READONLY_BRANCH_FLAGS.has(flagName)) {
      continue;
    }
    if (arg.startsWith("-") || !listingMode) {
      return false;
    }
  }
  return true;
}

function isReadonlyGitCommand(tokens) {
  let idx = 1;
  while (idx < tokens.length && tokens[idx].startsWith("-")) {
    const flag = tokens[idx];
    if (flag === "-C") {
      idx += 2;
    } else if (
      flag === "--no-pager" ||
      flag === "-P" ||
      flag === "--paginate" ||
      flag === "--literal-pathspecs"
    ) {
      idx += 1;
    } else {
      return false;
    }
  }
  const subcommand = tokens[idx]?.toLowerCase();
  if (!subcommand) {
    return false;
  }
  if (ALWAYS_READONLY_GIT_SUBCOMMANDS.has(subcommand)) {
    return true;
  }
  const args = tokens.slice(idx + 1);
  if (subcommand === "branch") {
    return isReadonlyGitBranch(args);
  }
  if (subcommand === "stash") {
    return args[0] === "list" || args[0] === "show";
  }
  if (subcommand === "remote") {
    return (
      args.length === 0 ||
      args[0] === "-v" ||
      args[0] === "--verbose" ||
      args[0] === "show"
    );
  }
  if (subcommand === "tag") {
    return args.length === 0 || args[0] === "-l" || args[0] === "--list";
  }
  return false;
}

function isSafeCommandArgs(cmd, args) {
  if (cmd === "sort") {
    return !args.some(
      (arg) =>
        /^-[a-zA-Z]*o/.test(arg) ||
        arg === "--output" ||
        arg.startsWith("--output="),
    );
  }
  if (cmd === "find") {
    return !args.some((arg) => UNSAFE_FIND_FLAGS.has(arg.toLowerCase()));
  }
  if (cmd === "rg") {
    return !args.some((arg) => UNSAFE_RG_FLAGS.has(arg.split("=")[0]));
  }
  return true;
}

function isReadonlySegment(tokens) {
  if (tokens.length === 0) {
    return false;
  }
  const rawName = tokens[0].split(/[\\/]/).pop() ?? "";
  const cmd = rawName.toLowerCase().replace(/\.exe$/, "");
  if (cmd === "git") {
    return isReadonlyGitCommand(tokens);
  }
  if (!READONLY_COMMANDS.has(cmd)) {
    return false;
  }
  return isSafeCommandArgs(cmd, tokens.slice(1));
}

/** True when every pipeline/chained segment in commandLine is strictly read-only. */
export function isReadonlyCommand(commandLine) {
  if (typeof commandLine !== "string" || commandLine.trim().length === 0) {
    return false;
  }
  const segments = splitPipelineTokens(commandLine);
  if (!segments) {
    return false;
  }
  const nonEmpty = segments.filter(
    (segment, index) => segment.length > 0 || index < segments.length - 1,
  );
  return nonEmpty.length > 0 && nonEmpty.every(isReadonlySegment);
}

/** Evaluate an Antigravity PreToolUse payload for read-only subagent command calls. */
export function readonlyCommandGuardReply(payload = {}) {
  const toolCall = payload.toolCall ?? {};
  const toolName = toolCall.name ?? "";
  if (!COMMAND_TOOLS.has(toolName)) {
    return { decision: "allow" };
  }
  const toolArgs = toolCall.args ?? {};
  const commandLine = toolArgs.CommandLine ?? toolArgs.command ?? "";
  if (isReadonlyCommand(commandLine)) {
    return { decision: "allow" };
  }
  return {
    decision: "deny",
    reason: READONLY_DENY_REASON,
  };
}

/**
 * Evaluate an Antigravity Stop payload and decide whether to continue.
 * Blocks at most once per turn by checking continuationActive.
 */
export function stopHookReply(payload = {}, runCheck) {
  if (
    payload.continuationActive ||
    (typeof payload.executionNum === "number" && payload.executionNum > 0)
  ) {
    return {};
  }
  if (
    payload.terminationReason &&
    SKIP_STOP_REASONS.has(payload.terminationReason)
  ) {
    return {};
  }
  const { passed, output } = runCheck();
  if (passed) {
    return {};
  }
  return {
    decision: "continue",
    reason: buildFailureReason(output),
  };
}
