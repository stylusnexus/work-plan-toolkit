/**
 * A render that throws must not leave the host on a new track while the old
 * document stays on screen, and actions from a replaced document are dropped.
 * Loads panel.ts against a minimal `vscode` stub.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import type { Export } from "../model.ts";
import { trackKey } from "../model.ts";
import { makeIssue, makeTrack } from "../testFixtures.ts";
import { isWebviewMessage } from "./messages.ts";

type Call = { command: string; arg: unknown };
const calls: Call[] = [];
let onMessage: ((raw: unknown) => void) | undefined;
const webview = {
  html: "",
  cspSource: "vscode-resource:",
  asWebviewUri: () => ({ toString: () => "vscode-resource:/mermaid.min.js" }),
  onDidReceiveMessage: (cb: (raw: unknown) => void) => { onMessage = cb; },
};

const stub = {
  window: {
    activeTextEditor: undefined,
    activeColorTheme: { kind: 1 },
    createWebviewPanel: () => ({
      webview,
      onDidDispose: () => undefined,
      reveal: () => undefined,
      visible: true,
    }),
    onDidChangeActiveColorTheme: () => ({ dispose: () => undefined }),
    showInformationMessage: () => Promise.resolve(undefined),
    showErrorMessage: () => Promise.resolve(undefined),
    showQuickPick: () => Promise.resolve(undefined),
  },
  workspace: { getConfiguration: () => ({ get: (_k: string, d: unknown) => d }) },
  commands: {
    executeCommand: (command: string, arg: unknown) => { calls.push({ command, arg }); return Promise.resolve(); },
  },
  env: { openExternal: () => Promise.resolve(true), clipboard: { writeText: () => Promise.resolve() } },
  Uri: { joinPath: () => ({}), file: () => ({}), parse: () => ({}) },
  ViewColumn: { Active: -1, Beside: -2 },
  ColorThemeKind: { Light: 1, Dark: 2, HighContrast: 3, HighContrastLight: 4 },
};
(globalThis as Record<string, unknown>).__vscodeStub = stub;

const stubSource =
  "const v = globalThis.__vscodeStub;" +
  ["window", "workspace", "commands", "env", "Uri", "ViewColumn", "ColorThemeKind"]
    .map(k => `export const ${k} = v.${k};`).join("");
register(
  "data:text/javascript," + encodeURIComponent(
    "export async function resolve(spec, ctx, next) {" +
    "  if (spec === 'vscode') return { url: 'data:text/javascript,' + " +
    JSON.stringify(encodeURIComponent(stubSource)) + ", shortCircuit: true };" +
    "  return next(spec, ctx);" +
    "}",
  ),
);
const { WorkPlanPanel } = await import("./panel.ts");

// Old track: issue #7 in o/r. New track: a different repo, and a next_up entry
// that makes the graph build throw.
const alpha = makeTrack({
  name: "alpha", repo: "o/r", folder: "o/r",
  issues: [makeIssue({ number: 7, title: "owned by alpha" })],
});
const evil = makeTrack({
  name: "evil", repo: "victim/repo", folder: "victim/repo",
  next_up: ['7"><b>x' as unknown as number],
  issues: [makeIssue({ number: 7, title: "owned by evil" })],
});
const beta = makeTrack({
  name: "beta", repo: "x/y", folder: "x/y",
  issues: [makeIssue({ number: 9, title: "owned by beta" })],
});
const exp: Export = { schema: 1, generated_at: "t", tracks: [alpha, evil, beta] };

/** The generation the shown document tags its messages with. */
function shownGen(): number {
  const m = /var GEN = (\d+);/.exec(webview.html);
  assert.ok(m, "document embeds its generation");
  return Number(m[1]);
}

function send(raw: unknown): void {
  assert.ok(onMessage, "panel registered a message handler");
  onMessage(raw);
}

describe("panel render failure and stale actions", () => {
  let panel: ReturnType<typeof WorkPlanPanel.createOrShow>;
  beforeEach(() => {
    calls.length = 0;
    panel = WorkPlanPanel.createOrShow({} as never);
    panel.render(exp, trackKey(alpha));
  });

  it("a render that throws keeps the old track and document together", () => {
    const before = webview.html;
    const gen = shownGen();
    assert.throws(() => panel.render(exp, trackKey(evil)));
    assert.equal(panel.currentTrackKey, trackKey(alpha));
    assert.equal(webview.html, before);

    // The old document's action now resolves against the old track and repo.
    send({ type: "toggleInProgress", number: 7, clear: false, gen });
    assert.deepEqual(calls, [{
      command: "workPlan.toggleInProgress",
      arg: { repo: "o/r", number: 7, clear: false },
    }]);
  });

  it("drops an action from a replaced document", () => {
    const oldGen = shownGen();
    panel.render(exp, trackKey(beta));
    assert.notEqual(shownGen(), oldGen);
    send({ type: "toggleInProgress", number: 9, clear: false, gen: oldGen });
    send({ type: "closeIssue", number: 9, gen: oldGen });
    send({ type: "setNextUp", gen: oldGen });
    assert.deepEqual(calls, []);
  });

  it("drops an action with no generation", () => {
    send({ type: "toggleInProgress", number: 7, clear: false });
    assert.deepEqual(calls, []);
  });

  it("drops toggleInProgress for an issue the current track does not own", () => {
    send({ type: "toggleInProgress", number: 9, clear: false, gen: shownGen() });
    assert.deepEqual(calls, []);
  });

  it("an unchanged re-render keeps the document and its generation", () => {
    const gen = shownGen();
    panel.render(exp, trackKey(alpha));
    assert.equal(shownGen(), gen);
    send({ type: "toggleInProgress", number: 7, clear: true, gen });
    assert.equal(calls.length, 1);
  });
});

describe("message guard: generation tag", () => {
  it("accepts a message with a non-negative integer gen", () => {
    assert.equal(isWebviewMessage({ type: "setNextUp", gen: 3 }), true);
  });

  it("rejects a malformed gen", () => {
    for (const gen of [-1, 1.5, "1", null, Number.NaN]) {
      assert.equal(isWebviewMessage({ type: "setNextUp", gen }), false, `gen=${String(gen)}`);
    }
  });
});
