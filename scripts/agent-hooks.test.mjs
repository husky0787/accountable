import assert from "node:assert/strict";
import test from "node:test";
import {
  envGuardReply,
  isEnvFile,
  readonlyCommandGuardReply,
  shortenOutput,
  stopHookReply,
} from "./agent-hooks.mjs";

test("isEnvFile matches .env across path styles and ignores variants", () => {
  assert.equal(isEnvFile(".env"), true);
  assert.equal(isEnvFile("backend/.env"), true);
  assert.equal(isEnvFile("C:\\Users\\dev\\accountable\\.ENV"), true);
  assert.equal(isEnvFile(".env.example"), false);
  assert.equal(isEnvFile(".venv/pyvenv.cfg"), false);
});

test("envGuardReply blocks file edits targeting .env", () => {
  const blockedEdit = envGuardReply({
    toolCall: {
      name: "edit_file",
      args: { Path: "c:/repo/.env", Target: "A=1", Replacement: "A=2" },
    },
  });
  assert.equal(blockedEdit.decision, "deny");
  assert.match(blockedEdit.reason, /\.env/);

  const blockedWrite = envGuardReply({
    toolCall: { name: "write_file", args: { Path: ".env", Content: "KEY=1" } },
  });
  assert.equal(blockedWrite.decision, "deny");
});

test("envGuardReply blocks shell commands naming .env and allows safe edits", () => {
  const blockedCmd = envGuardReply({
    toolCall: {
      name: "run_command",
      args: { CommandLine: "echo SECRET=1 > .env" },
    },
  });
  assert.equal(blockedCmd.decision, "deny");

  assert.deepEqual(
    envGuardReply({
      toolCall: {
        name: "edit_file",
        args: { Path: "c:/repo/.env.example", Target: "a", Replacement: "b" },
      },
    }),
    { decision: "allow" },
  );
  assert.deepEqual(
    envGuardReply({
      toolCall: {
        name: "run_command",
        args: { CommandLine: "npm run check:quick" },
      },
    }),
    { decision: "allow" },
  );
});

test("stopHookReply blocks once on failure and allows stop on continuationActive", () => {
  let checkCalls = 0;
  const firstStop = stopHookReply(
    { continuationActive: false, terminationReason: "NO_TOOL_CALL" },
    () => {
      checkCalls += 1;
      return { passed: false, output: "\u001b[31meslint failed\u001b[0m" };
    },
  );
  assert.equal(checkCalls, 1);
  assert.equal(firstStop.decision, "continue");
  assert.match(firstStop.reason, /eslint failed/);
  assert.doesNotMatch(firstStop.reason, /\u001b\[31m/);

  const secondStop = stopHookReply(
    { continuationActive: true, terminationReason: "NO_TOOL_CALL" },
    () => {
      checkCalls += 1;
      return { passed: false, output: "still failing" };
    },
  );
  assert.equal(checkCalls, 1);
  assert.deepEqual(secondStop, {});

  const execNumStop = stopHookReply(
    {
      continuationActive: false,
      executionNum: 1,
      terminationReason: "NO_TOOL_CALL",
    },
    () => {
      checkCalls += 1;
      return { passed: false, output: "still failing" };
    },
  );
  assert.equal(checkCalls, 1);
  assert.deepEqual(execNumStop, {});
});

test("stopHookReply allows stop when check passes or user canceled", () => {
  assert.deepEqual(
    stopHookReply(
      { continuationActive: false, terminationReason: "NO_TOOL_CALL" },
      () => ({
        passed: true,
        output: "All good",
      }),
    ),
    {},
  );
  assert.deepEqual(
    stopHookReply(
      { continuationActive: false, terminationReason: "USER_CANCELED" },
      () => {
        throw new Error("should not run");
      },
    ),
    {},
  );
});

test("shortenOutput preserves head and tail when text exceeds limit", () => {
  const longText = Array.from(
    { length: 400 },
    (_, idx) => `line-${idx}-${"x".repeat(30)}`,
  ).join("\n");
  const shortened = shortenOutput(longText, 3000);
  assert.ok(shortened.length <= 3000);
  assert.match(shortened, /^line-0-/);
  assert.match(shortened, /Some output was omitted/);
  assert.match(shortened, /line-399-/);
});

test("readonlyCommandGuardReply allows git, grep, and PowerShell read inspection commands", () => {
  const allowedCommands = [
    "git diff main...HEAD",
    "git log -n 10 --oneline --decorate",
    "git show 77705c4 --stat",
    "git status -sb",
    'git grep -n "theme" -- frontend',
    "git branch -vv",
    "git branch --show-current",
    "git -C frontend status",
    'grep -rn "->" docs/spec.md',
    'rg -n "foo|bar" frontend | head -n 20',
    "Get-Content backend\\db.py",
    "Get-ChildItem -File docs | Select-Object Name",
    'Select-String -Pattern "REVIEW" AGENTS.md',
  ];
  for (const CommandLine of allowedCommands) {
    assert.deepEqual(
      readonlyCommandGuardReply({
        toolCall: { name: "run_command", args: { CommandLine } },
      }),
      { decision: "allow" },
      CommandLine,
    );
  }
  assert.deepEqual(
    readonlyCommandGuardReply({
      toolCall: { name: "read_file", args: { Path: "AGENTS.md" } },
    }),
    {
      decision: "allow",
    },
  );
});

test("readonlyCommandGuardReply blocks mutating commands, redirects, and subshells", () => {
  const blockedCommands = [
    "",
    'git commit -m "nope"',
    "git checkout main",
    "git add .",
    "git branch new-branch",
    "git branch -D old-branch",
    "git tag v1.0",
    "git diff > out.diff",
    "git log >> out.log",
    "git log $(whoami)",
    'grep "foo" "$(rm -rf .)"',
    "git show `pwd`",
    "rm -rf backend",
    "npm run format",
    'node -e "console.log(1)"',
    "Get-Content a.txt | Out-File b.txt",
    'find . -name "*.ts" -delete',
    "sort -o sorted.txt items.txt",
  ];
  for (const CommandLine of blockedCommands) {
    const reply = readonlyCommandGuardReply({
      toolCall: { name: "run_command", args: { CommandLine } },
    });
    assert.equal(reply.decision, "deny", CommandLine);
    assert.match(reply.reason, /read-only/i);
  }
});
