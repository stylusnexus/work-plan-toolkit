import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { codexUrl, openInCodex, type CodexOpenDeps } from "./codexOpen.ts";

const PROMPT = 'a & b # c % d "e"\nf?g=h+i';

const deps = (over: Partial<CodexOpenDeps> = {}) => {
  const ran: [string, string[]][] = [];
  const copied: string[] = [];
  const value: CodexOpenDeps = {
    platform: "darwin",
    remoteName: undefined,
    run: async (command, args) => {
      ran.push([command, args]);
    },
    copy: async (text) => {
      copied.push(text);
    },
    ...over,
  };
  return { value, ran, copied };
};

describe("codexUrl", () => {
  test("round-trips text that would break an unencoded link", () => {
    const url = new URL(codexUrl(PROMPT, "/tmp/my repo"));
    assert.equal(url.searchParams.get("prompt"), PROMPT);
    assert.equal(url.searchParams.get("path"), "/tmp/my repo");
  });

  test("omits the path when there is none", () => {
    assert.equal(new URL(codexUrl("x", undefined)).searchParams.has("path"), false);
  });
});

describe("openInCodex", () => {
  test("opens the link on macOS and leaves the clipboard alone", async () => {
    const d = deps();
    assert.equal(await openInCodex("x", undefined, d.value), "codex");
    assert.deepEqual(d.ran, [["open", ["codex://new?prompt=x"]]]);
    assert.deepEqual(d.copied, []);
  });

  test("uses the protocol handler on Windows", async () => {
    const d = deps({ platform: "win32" });
    await openInCodex("x", undefined, d.value);
    assert.deepEqual(d.ran, [["rundll32", ["url.dll,FileProtocolHandler", "codex://new?prompt=x"]]]);
  });

  const noApp = async () => {
    throw new Error("no handler");
  };
  for (const [name, over] of [
    ["Linux", { platform: "linux" }],
    ["a remote window", { remoteName: "ssh-remote" }],
    ["no app", { run: noApp }],
  ] as const) {
    test(`copies the text for ${name}`, async () => {
      const d = deps(over);
      assert.equal(await openInCodex("x", undefined, d.value), "clipboard");
      assert.deepEqual(d.copied, ["x"]);
    });
  }
});
