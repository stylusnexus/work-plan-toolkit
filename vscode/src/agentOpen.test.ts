import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  AGENTS,
  claudeCliArgs,
  CLAUDE_PROGRAM,
  CODEX_PROGRAM,
  findProgram,
  openInAgent,
  type Agent,
  type AgentOpenDeps,
} from "./agentOpen.ts";

const PROMPT = 'a & b # c % d "e"\nf?g=h+i';

const deps = (over: Partial<AgentOpenDeps> = {}) => {
  const ran: [string, string[]][] = [];
  const copied: string[] = [];
  const value: AgentOpenDeps = {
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

describe("agent links", () => {
  for (const [agent, textKey, pathKey] of [
    ["claudeDesktop", "q", "folder"],
    ["codex", "prompt", "path"],
  ] as const) {
    test(`${agent} round-trips text and folder`, () => {
      const url = new URL(AGENTS[agent].url(PROMPT, "/tmp/my repo"));
      assert.equal(url.searchParams.get(textKey), PROMPT);
      assert.equal(url.searchParams.get(pathKey), "/tmp/my repo");
      assert.equal(new URL(AGENTS[agent].url("x", undefined)).searchParams.has(pathKey), false);
    });
  }
});

describe("openInAgent", () => {
  test("opens the link and leaves the clipboard alone", async () => {
    const d = deps();
    assert.equal(await openInAgent("codex", "x", undefined, d.value), "opened");
    assert.deepEqual(d.ran, [["open", ["codex://new?prompt=x"]]]);
    assert.deepEqual(d.copied, []);
  });

  test("uses the protocol handler on Windows", async () => {
    const d = deps({ platform: "win32" });
    await openInAgent("claudeDesktop", "x", undefined, d.value);
    assert.deepEqual(d.ran, [["rundll32", ["url.dll,FileProtocolHandler", "claude://code/new?q=x"]]]);
  });

  test("cuts long text to the app's limit without splitting an emoji", async () => {
    const d = deps();
    await openInAgent("codex", "a".repeat(13999) + "😀tail", undefined, d.value);
    const sent = new URL(d.ran[0][1][0]).searchParams.get("prompt");
    assert.equal(sent, "a".repeat(13999));
  });

  const noApp = async () => {
    throw new Error("no handler");
  };
  for (const [name, agent, over] of [
    ["Codex on Linux", "codex", { platform: "linux" }],
    ["a remote window", "claudeDesktop", { remoteName: "ssh-remote" }],
    ["no app", "claudeDesktop", { run: noApp }],
  ] as [string, Agent, Partial<AgentOpenDeps>][]) {
    test(`copies the text for ${name}`, async () => {
      const d = deps(over);
      assert.equal(await openInAgent(agent, "x", undefined, d.value), "clipboard");
      assert.deepEqual(d.copied, ["x"]);
    });
  }
});

describe("claude CLI", () => {
  test("passes the whole text as one argument, past the terminal's 1,024 bytes", () => {
    const long = "─".repeat(2000);
    assert.deepEqual(claudeCliArgs(long), ["--prefill", long]);
  });

  test("looks on PATH, then in ~/.local/bin", () => {
    const find = (platform: string, path: string, home: string, file: string, names = CLAUDE_PROGRAM) =>
      findProgram(names, platform, path, home, (f) => f === file);
    assert.equal(find("darwin", "/a:/b", "/home/u", "/b/claude"), "/b/claude");
    assert.equal(find("darwin", "/a", "/home/u", "/home/u/.local/bin/claude"), "/home/u/.local/bin/claude");
    assert.equal(find("win32", "C:\\a", "C:\\u", "C:\\a\\claude.cmd"), undefined);
    assert.equal(find("win32", "C:\\a", "C:\\u", "C:\\a\\claude.exe"), "C:\\a\\claude.exe");
    assert.equal(find("win32", "C:\\a", "C:\\u", "C:\\a\\codex.cmd", CODEX_PROGRAM), "C:\\a\\codex.cmd");
  });
});
