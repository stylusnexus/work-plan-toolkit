import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { AGENTS, openInAgent, type Agent, type AgentOpenDeps } from "./agentOpen.ts";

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
    ["claudeCli", "q", "cwd"],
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
    await openInAgent("claudeCli", "a".repeat(4999) + "😀tail", undefined, d.value);
    const sent = new URL(d.ran[0][1][0]).searchParams.get("q");
    assert.equal(sent, "a".repeat(4999));
  });

  const noApp = async () => {
    throw new Error("no handler");
  };
  for (const [name, agent, over] of [
    ["Codex on Linux", "codex", { platform: "linux" }],
    ["a remote window", "claudeCli", { remoteName: "ssh-remote" }],
    ["no app", "claudeDesktop", { run: noApp }],
  ] as [string, Agent, Partial<AgentOpenDeps>][]) {
    test(`copies the text for ${name}`, async () => {
      const d = deps(over);
      assert.equal(await openInAgent(agent, "x", undefined, d.value), "clipboard");
      assert.deepEqual(d.copied, ["x"]);
    });
  }
});
