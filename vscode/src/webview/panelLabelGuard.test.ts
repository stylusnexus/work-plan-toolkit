/**
 * Host-side guard: label and move actions from the page act only on issues
 * the current track owns. Loads panel.ts against a minimal `vscode` stub.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import type { Export } from "../model.ts";
import { trackKey } from "../model.ts";
import { makeIssue, makeTrack } from "../testFixtures.ts";
import { exportJson } from "../cli.ts";

type Call = { command: string; arg: unknown };
const calls: Call[] = [];
const quickPicks: unknown[] = [];
let onMessage: ((raw: unknown) => void) | undefined;

const stub = {
  window: {
    activeTextEditor: undefined,
    activeColorTheme: { kind: 1 },
    createWebviewPanel: () => ({
      webview: {
        html: "",
        cspSource: "vscode-resource:",
        asWebviewUri: () => ({ toString: () => "vscode-resource:/mermaid.min.js" }),
        onDidReceiveMessage: (cb: (raw: unknown) => void) => { onMessage = cb; },
      },
      onDidDispose: () => undefined,
      reveal: () => undefined,
      visible: true,
    }),
    onDidChangeActiveColorTheme: () => ({ dispose: () => undefined }),
    showInformationMessage: () => Promise.resolve(undefined),
    showErrorMessage: () => Promise.resolve(undefined),
    showQuickPick: (items: unknown) => { quickPicks.push(items); return Promise.resolve(undefined); },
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

const ATTACK = '1"><img src=x onerror=alert(1)><button data-inprogress="999">';

const track = makeTrack({
  name: "alpha",
  repo: "o/r",
  folder: "o/r",
  next_up: [ATTACK as unknown as number, 7],
  issues: [makeIssue({ number: 7, title: "owned" })],
});
// A second track in the same repo, so an unguarded move would open the picker.
const other = makeTrack({ name: "beta", repo: "o/r", folder: "o/r" });
const hostile: Export = { schema: 1, generated_at: "t", tracks: [track, other] };
// Same path as the extension: the export enters through exportJson.
const exp = await exportJson(() => Promise.resolve({ code: 0, stdout: JSON.stringify(hostile), stderr: "" }));

/** Tags a message like the page does, when the page embeds a render generation. */
function send(raw: Record<string, unknown>): void {
  assert.ok(onMessage, "panel registered a message handler");
  const html = (WorkPlanPanel.getCurrent() as unknown as { _panel: { webview: { html: string } } })
    ._panel.webview.html;
  const m = /var GEN = (\d+);/.exec(html);
  onMessage(m ? { ...raw, gen: Number(m[1]) } : raw);
}

describe("panel label/move actions are limited to the current track", () => {
  beforeEach(() => {
    calls.length = 0;
    quickPicks.length = 0;
    const panel = WorkPlanPanel.createOrShow({} as never);
    panel.render(exp, trackKey(track));
  });

  it("rejects toggleInProgress for an issue the track does not own", () => {
    send({ type: "toggleInProgress", number: 999, clear: false });
    assert.deepEqual(calls, []);
  });

  it("forwards toggleInProgress for an owned issue with the track's repo", () => {
    send({ type: "toggleInProgress", number: 7, clear: true });
    assert.deepEqual(calls, [{
      command: "workPlan.toggleInProgress",
      arg: { repo: "o/r", number: 7, clear: true },
    }]);
  });

  it("rejects moveIssue for an issue the track does not own", async () => {
    send({ type: "moveIssue", number: 999 });
    await new Promise(r => setImmediate(r));
    assert.deepEqual(quickPicks, []);
  });

  it("still opens the move picker for an owned issue", async () => {
    send({ type: "moveIssue", number: 7 });
    await new Promise(r => setImmediate(r));
    assert.equal(quickPicks.length, 1);
  });

  it("drops a hostile next_up entry before it reaches the page", () => {
    assert.deepEqual(exp.tracks[0].next_up, [7]);
    const panel = WorkPlanPanel.getCurrent();
    assert.ok(panel);
    const html = (panel as unknown as { _panel: { webview: { html: string } } })._panel.webview.html;
    assert.ok(!html.includes('data-inprogress="999"'), "injected action must not render");
    assert.ok(!html.includes("onerror=alert"), "hostile markup must not render");
  });
});
