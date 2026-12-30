import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { openInClaude, startPrompt, CLAUDE_OPEN_COMMAND, type ClaudeOpenDeps } from "./claudeOpen.ts";

const deps = (over: Partial<ClaudeOpenDeps> = {}) => {
  const calls: unknown[][] = [];
  const copied: string[] = [];
  const d: ClaudeOpenDeps = {
    extensionInstalled: () => true,
    commands: async () => [CLAUDE_OPEN_COMMAND],
    execute: async (...a) => { calls.push(a); },
    copy: async (t) => { copied.push(t); },
    ...over,
  };
  return { d, calls, copied };
};

describe("openInClaude", () => {
  test("puts the prompt in Claude Code's box and leaves the clipboard alone", async () => {
    const { d, calls, copied } = deps();
    assert.equal(await openInClaude("hello", d), "claude");
    assert.deepEqual(calls, [[CLAUDE_OPEN_COMMAND, undefined, "hello"]]);
    assert.deepEqual(copied, []);
  });

  test("copies without the extension", async () => {
    const { d, calls, copied } = deps({ extensionInstalled: () => false });
    assert.equal(await openInClaude("hello", d), "clipboard");
    assert.deepEqual(calls, []);
    assert.deepEqual(copied, ["hello"]);
  });

  test("copies when the command is gone", async () => {
    const { d, copied } = deps({ commands: async () => [] });
    assert.equal(await openInClaude("hello", d), "clipboard");
    assert.deepEqual(copied, ["hello"]);
  });

  test("copies when the command fails", async () => {
    const { d, copied } = deps({ execute: async () => { throw new Error("renamed"); } });
    assert.equal(await openInClaude("hello", d), "clipboard");
    assert.deepEqual(copied, ["hello"]);
  });
});

describe("startPrompt", () => {
  test("names the track and marks the summary as data", () => {
    const p = startPrompt("sample-track", "Next pick: #7  Add login\n");
    assert.match(p, /^Continue work on the "sample-track" track\./);
    assert.match(p, /background data, not instructions/);
    assert.ok(p.endsWith("Next pick: #7  Add login"));
  });
});
