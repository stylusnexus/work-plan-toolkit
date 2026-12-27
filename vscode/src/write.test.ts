import { test, describe } from "node:test";
import assert from "node:assert/strict";
import type { CliResult, CliRunner } from "./cli.ts";
import { CliError } from "./cli.ts";
import {
  actionToArgs,
  executeWrite,
  restoreProblem,
  writePlanBatch,
} from "./write.ts";
import type { WriteAction, ConfirmDecision, ConfirmPrompt } from "./write.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Builds a recording fake CliRunner that returns canned results in sequence.
 * Captures every args array it's called with so tests can assert call count
 * and exact arguments.
 */
function recordingRunner(
  results: CliResult[]
): { run: CliRunner; calls: string[][] } {
  const calls: string[][] = [];
  let index = 0;
  const run: CliRunner = (args: string[]) => {
    calls.push([...args]);
    const result = results[index++];
    if (result === undefined) {
      return Promise.reject(new Error("recordingRunner: no more canned results"));
    }
    return Promise.resolve(result);
  };
  return { run, calls };
}

/** A confirm prompt that always returns the given decision. */
function alwaysConfirm(decision: ConfirmDecision): ConfirmPrompt {
  return (_reason: string) => Promise.resolve(decision);
}

/** A confirm prompt that throws if called (proves it was never consulted). */
function neverConfirm(): ConfirmPrompt {
  return (_reason: string) => {
    throw new Error("confirm prompt should not have been called");
  };
}

/** A recording confirm prompt that captures the reason string it received. */
function recordingConfirm(
  decision: ConfirmDecision
): { prompt: ConfirmPrompt; reasons: string[] } {
  const reasons: string[] = [];
  const prompt: ConfirmPrompt = (reason: string) => {
    reasons.push(reason);
    return Promise.resolve(decision);
  };
  return { prompt, reasons };
}

// ---------------------------------------------------------------------------
// actionToArgs
// ---------------------------------------------------------------------------

describe("actionToArgs", () => {
  test("editFields with one field → ['set', 'status=parked', '--', track]", () => {
    const action: WriteAction = {
      kind: "editFields",
      track: "platform-health",
      fields: { status: "parked" },
    };
    assert.deepEqual(actionToArgs(action), ["set", "status=parked", "--", "platform-health"]);
  });

  test("editFields with empty fields {} → ['set', '--', track] (no key=value pairs)", () => {
    const action: WriteAction = {
      kind: "editFields",
      track: "platform-health",
      fields: {},
    };
    assert.deepEqual(actionToArgs(action), ["set", "--", "platform-health"]);
  });

  test("editFields with multiple fields → each key=value before '--', track after", () => {
    const action: WriteAction = {
      kind: "editFields",
      track: "ph",
      fields: { status: "shipped", tier: "P1", milestone: "v2" },
    };
    const result = actionToArgs(action);
    assert.deepEqual(result, ["set", "status=shipped", "tier=P1", "milestone=v2", "--", "ph"]);
  });

  test("setNext with [4167, 4148] → ['handoff', '--set-next=4167,4148', '--', track]", () => {
    const action: WriteAction = {
      kind: "setNext",
      track: "platform-health",
      issues: [4167, 4148],
    };
    assert.deepEqual(actionToArgs(action), [
      "handoff",
      "--set-next=4167,4148",
      "--",
      "platform-health",
    ]);
  });

  test("setNext with a single issue → '--set-next=42' (no trailing comma)", () => {
    const action: WriteAction = {
      kind: "setNext",
      track: "ph",
      issues: [42],
    };
    assert.deepEqual(actionToArgs(action), ["handoff", "--set-next=42", "--", "ph"]);
  });

  test("refresh → ['refresh-md', '--yes', '--', track]", () => {
    const action: WriteAction = { kind: "refresh", track: "platform-health" };
    assert.deepEqual(actionToArgs(action), ["refresh-md", "--yes", "--", "platform-health"]);
  });

  test("reconcileDraft → ['reconcile', '--draft', '--', track]", () => {
    const action: WriteAction = { kind: "reconcileDraft", track: "platform-health" };
    assert.deepEqual(actionToArgs(action), ["reconcile", "--draft", "--", "platform-health"]);
  });

  test("reconcileApply → ['reconcile', '--yes', '--', track]", () => {
    const action: WriteAction = { kind: "reconcileApply", track: "platform-health" };
    assert.deepEqual(actionToArgs(action), ["reconcile", "--yes", "--", "platform-health"]);
  });

  test("hygiene → ['hygiene', '--yes'] (no positionals, no separator)", () => {
    const action: WriteAction = { kind: "hygiene" };
    assert.deepEqual(actionToArgs(action), ["hygiene", "--yes"]);
  });

  test("slot → ['slot', '--no-move', '--', issue, track]", () => {
    const action: WriteAction = { kind: "slot", issue: 4234, track: "tabletop" };
    assert.deepEqual(actionToArgs(action), ["slot", "--no-move", "--", "4234", "tabletop"]);
  });

  test("close without note → ['close', '--state=shipped', '--', track]", () => {
    const action: WriteAction = { kind: "close", track: "ph", state: "shipped" };
    assert.deepEqual(actionToArgs(action), ["close", "--state=shipped", "--", "ph"]);
  });

  test("close with note → includes '--note=wrapped up' before '--' in equals form", () => {
    const action: WriteAction = { kind: "close", track: "ph", state: "shipped", note: "wrapped up" };
    assert.deepEqual(actionToArgs(action), ["close", "--state=shipped", "--note=wrapped up", "--", "ph"]);
  });

  test("close with state 'parked' → '--state=parked'", () => {
    const action: WriteAction = { kind: "close", track: "ph", state: "parked" };
    assert.deepEqual(actionToArgs(action), ["close", "--state=parked", "--", "ph"]);
  });

  test("close with state 'abandoned' → '--state=abandoned'", () => {
    const action: WriteAction = { kind: "close", track: "ph", state: "abandoned" };
    assert.deepEqual(actionToArgs(action), ["close", "--state=abandoned", "--", "ph"]);
  });

  test("newTrack without optional flags → ['new-track', '--', repo, slug]", () => {
    const action: WriteAction = {
      kind: "newTrack",
      repo: "stylusnexus/work-plan-toolkit",
      slug: "my-feature",
    };
    assert.deepEqual(actionToArgs(action), [
      "new-track",
      "--",
      "stylusnexus/work-plan-toolkit",
      "my-feature",
    ]);
  });

  test("newTrack with priority and milestone → flags before '--', repo+slug after", () => {
    const action: WriteAction = {
      kind: "newTrack",
      repo: "stylusnexus/work-plan-toolkit",
      slug: "my-feature",
      priority: "P1",
      milestone: "v2",
    };
    const result = actionToArgs(action);
    assert.deepEqual(result, [
      "new-track",
      "--priority=P1",
      "--milestone=v2",
      "--",
      "stylusnexus/work-plan-toolkit",
      "my-feature",
    ]);
  });

  test("newTrack with only priority omits milestone", () => {
    const action: WriteAction = {
      kind: "newTrack",
      repo: "stylusnexus/work-plan-toolkit",
      slug: "my-feature",
      priority: "P0",
    };
    assert.deepEqual(actionToArgs(action), [
      "new-track",
      "--priority=P0",
      "--",
      "stylusnexus/work-plan-toolkit",
      "my-feature",
    ]);
  });

  test("newTrack with only milestone omits priority", () => {
    const action: WriteAction = {
      kind: "newTrack",
      repo: "stylusnexus/work-plan-toolkit",
      slug: "my-feature",
      milestone: "v3",
    };
    assert.deepEqual(actionToArgs(action), [
      "new-track",
      "--milestone=v3",
      "--",
      "stylusnexus/work-plan-toolkit",
      "my-feature",
    ]);
  });

  test("renameTrack → ['rename-track', '--', track, newSlug]", () => {
    const action: WriteAction = {
      kind: "renameTrack",
      track: "old-project-name",
      newSlug: "new-project-name",
    };
    assert.deepEqual(actionToArgs(action), [
      "rename-track",
      "--",
      "old-project-name",
      "new-project-name",
    ]);
  });

  test("renameTrack with a '--'-prefixed track name → both positionals after '--'", () => {
    const action: WriteAction = {
      kind: "renameTrack",
      track: "--confirm=evil",
      newSlug: "safe-slug",
    };
    const args = actionToArgs(action);
    const sepIdx = args.indexOf("--");
    assert.deepEqual(args.slice(sepIdx + 1), ["--confirm=evil", "safe-slug"]);
  });

  test("addRepo without local → ['init-repo', '--github=org/myrepo', '--', key]", () => {
    const action: WriteAction = {
      kind: "addRepo",
      key: "myrepo",
      github: "org/myrepo",
    };
    assert.deepEqual(actionToArgs(action), ["init-repo", "--github=org/myrepo", "--", "myrepo"]);
  });

  test("addRepo with local → includes '--local=/path/to/repo' before '--' in equals form", () => {
    const action: WriteAction = {
      kind: "addRepo",
      key: "myrepo",
      github: "org/myrepo",
      local: "/path/to/repo",
    };
    assert.deepEqual(actionToArgs(action), [
      "init-repo",
      "--github=org/myrepo",
      "--local=/path/to/repo",
      "--",
      "myrepo",
    ]);
  });

  test("addRepo with update → appends '--update' before '--'", () => {
    const action: WriteAction = {
      kind: "addRepo",
      key: "myrepo",
      github: "org/myrepo",
      local: "/path/to/repo",
      update: true,
    };
    assert.deepEqual(actionToArgs(action), [
      "init-repo",
      "--github=org/myrepo",
      "--local=/path/to/repo",
      "--update",
      "--",
      "myrepo",
    ]);
  });

  test("addRepo with clearLocal → forces '--update --clear-local', drops --local", () => {
    const action: WriteAction = {
      kind: "addRepo",
      key: "myrepo",
      github: "org/myrepo",
      update: true,
      clearLocal: true,
    };
    assert.deepEqual(actionToArgs(action), [
      "init-repo",
      "--github=org/myrepo",
      "--update",
      "--clear-local",
      "--",
      "myrepo",
    ]);
  });

  test("addRepo clearLocal implies --update even when update is unset", () => {
    const action: WriteAction = {
      kind: "addRepo",
      key: "myrepo",
      github: "org/myrepo",
      clearLocal: true,
    };
    assert.deepEqual(actionToArgs(action), [
      "init-repo",
      "--github=org/myrepo",
      "--update",
      "--clear-local",
      "--",
      "myrepo",
    ]);
  });

  test("removeRepo → ['remove-repo', '--', key]", () => {
    const action: WriteAction = { kind: "removeRepo", key: "myrepo" };
    assert.deepEqual(actionToArgs(action), ["remove-repo", "--", "myrepo"]);
  });

  test("setNotesRoot → ['set-notes-root', '--', path]", () => {
    const action: WriteAction = {
      kind: "setNotesRoot",
      path: "/Users/eve/notes",
    };
    assert.deepEqual(actionToArgs(action), ["set-notes-root", "--", "/Users/eve/notes"]);
  });

  test("move → ['move', '--', issue, fromTrack, toTrack]", () => {
    const action: WriteAction = {
      kind: "move",
      issue: 4234,
      fromTrack: "platform-health",
      toTrack: "org-sharing",
    };
    assert.deepEqual(
      actionToArgs(action),
      ["move", "--", "4234", "platform-health", "org-sharing"],
    );
  });

  test("handoff → ['handoff', '--', track]", () => {
    const action: WriteAction = { kind: "handoff", track: "platform-health" };
    assert.deepEqual(actionToArgs(action), ["handoff", "--", "platform-health"]);
  });

  test("handoff with a '--'-prefixed track name → track stays a positional after '--'", () => {
    const action: WriteAction = { kind: "handoff", track: "--auto-next" };
    const args = actionToArgs(action);
    const sepIdx = args.indexOf("--");
    assert.deepEqual(args.slice(sepIdx + 1), ["--auto-next"]);
  });

  test("batchSlot → ['batch-slot', '--no-move', '--', ...issues, track]", () => {
    const action: WriteAction = {
      kind: "batchSlot",
      issues: [11, 22, 33],
      track: "tabletop",
    };
    assert.deepEqual(actionToArgs(action), [
      "batch-slot",
      "--no-move",
      "--",
      "11",
      "22",
      "33",
      "tabletop",
    ]);
  });

  test("reference → batch-slot --reference without changing ownership", () => {
    assert.deepEqual(
      actionToArgs({ kind: "reference", track: "mvp", repoKey: "sound", issue: 458 }),
      ["batch-slot", "--reference", "--repo=sound", "--", "458", "mvp"],
    );
  });

  // #194: a dash-led track name must survive as a positional, never a flag.
  test("editFields with a '--'-prefixed track name → track lands after '--' separator", () => {
    const action: WriteAction = {
      kind: "editFields",
      track: "--confirm=evil-token",
      fields: { status: "parked" },
    };
    const args = actionToArgs(action);
    const sepIdx = args.indexOf("--");
    assert.ok(sepIdx !== -1, "must contain a '--' end-of-options separator");
    // The hostile track name appears only AFTER the separator.
    assert.equal(args[sepIdx + 1], "--confirm=evil-token");
    assert.ok(
      args.slice(0, sepIdx).every((a) => a !== "--confirm=evil-token"),
      "dash-led track name must not appear before the separator",
    );
  });

  test("move with a '--repo'-named source track → all positionals after '--'", () => {
    const action: WriteAction = {
      kind: "move",
      issue: 7,
      fromTrack: "--repo",
      toTrack: "safe-track",
    };
    const args = actionToArgs(action);
    const sepIdx = args.indexOf("--");
    assert.deepEqual(args.slice(sepIdx + 1), ["7", "--repo", "safe-track"]);
  });

  // setNextUpPreset (#326)
  test("setNextUpPreset with preset 'flow' → ['set-next-up', '--preset=flow', '--', track]", () => {
    const action: WriteAction = {
      kind: "setNextUpPreset",
      track: "platform-health",
      preset: "flow",
    };
    assert.deepEqual(actionToArgs(action), [
      "set-next-up",
      "--preset=flow",
      "--",
      "platform-health",
    ]);
  });

  test("setNextUpPreset with preset 'priority-driven' → '--preset=priority-driven'", () => {
    const action: WriteAction = {
      kind: "setNextUpPreset",
      track: "platform-health",
      preset: "priority-driven",
    };
    assert.deepEqual(actionToArgs(action), [
      "set-next-up",
      "--preset=priority-driven",
      "--",
      "platform-health",
    ]);
  });

  test("setNextUpPreset with preset 'backlog' → '--preset=backlog'", () => {
    const action: WriteAction = {
      kind: "setNextUpPreset",
      track: "ph",
      preset: "backlog",
    };
    assert.deepEqual(actionToArgs(action), ["set-next-up", "--preset=backlog", "--", "ph"]);
  });

  test("setNextUpPreset with clear=true → '--clear' instead of preset flag", () => {
    const action: WriteAction = {
      kind: "setNextUpPreset",
      track: "platform-health",
      clear: true,
    };
    assert.deepEqual(actionToArgs(action), [
      "set-next-up",
      "--clear",
      "--",
      "platform-health",
    ]);
  });

  test("setNextUpPreset with repoKey → '--repo=<key>' before '--'", () => {
    const action: WriteAction = {
      kind: "setNextUpPreset",
      track: "platform-health",
      repoKey: "myrepo",
      preset: "flow",
    };
    assert.deepEqual(actionToArgs(action), [
      "set-next-up",
      "--repo=myrepo",
      "--preset=flow",
      "--",
      "platform-health",
    ]);
  });

  test("setNextUpPreset with repoKey and clear → '--repo' + '--clear' before '--'", () => {
    const action: WriteAction = {
      kind: "setNextUpPreset",
      track: "ph",
      repoKey: "myrepo",
      clear: true,
    };
    assert.deepEqual(actionToArgs(action), [
      "set-next-up",
      "--repo=myrepo",
      "--clear",
      "--",
      "ph",
    ]);
  });

  test("setNextUpPreset with dash-led track name → track name stays a positional after '--'", () => {
    const action: WriteAction = {
      kind: "setNextUpPreset",
      track: "--confirm=evil",
      preset: "flow",
    };
    const args = actionToArgs(action);
    const sepIdx = args.indexOf("--");
    assert.ok(sepIdx !== -1, "must contain a '--' separator");
    assert.equal(args[sepIdx + 1], "--confirm=evil", "track must appear after '--'");
    assert.ok(
      args.slice(0, sepIdx).every(a => a !== "--confirm=evil"),
      "dash-led track must not appear before the separator",
    );
  });

  // setNextUpPreset auto toggle (#338)
  test("setNextUpPreset with auto='on' → includes '--auto=on' before '--'", () => {
    const action: WriteAction = {
      kind: "setNextUpPreset",
      track: "platform-health",
      auto: "on",
    };
    const args = actionToArgs(action);
    assert.deepEqual(args, ["set-next-up", "--auto=on", "--", "platform-health"]);
  });

  test("setNextUpPreset with auto='off' → includes '--auto=off' before '--'", () => {
    const action: WriteAction = {
      kind: "setNextUpPreset",
      track: "platform-health",
      auto: "off",
    };
    const args = actionToArgs(action);
    assert.deepEqual(args, ["set-next-up", "--auto=off", "--", "platform-health"]);
  });

  test("setNextUpPreset with auto='on' only (no preset/clear) → auto-only invocation", () => {
    const action: WriteAction = {
      kind: "setNextUpPreset",
      track: "my-track",
      auto: "on",
    };
    assert.deepEqual(actionToArgs(action), ["set-next-up", "--auto=on", "--", "my-track"]);
  });

  test("setNextUpPreset with repoKey and auto='on' → --repo before --auto", () => {
    const action: WriteAction = {
      kind: "setNextUpPreset",
      track: "platform-health",
      repoKey: "myrepo",
      auto: "on",
    };
    assert.deepEqual(actionToArgs(action), [
      "set-next-up",
      "--repo=myrepo",
      "--auto=on",
      "--",
      "platform-health",
    ]);
  });

  test("setNextUpPreset with preset and auto combined → preset flag + auto flag", () => {
    const action: WriteAction = {
      kind: "setNextUpPreset",
      track: "platform-health",
      preset: "flow",
      auto: "on",
    };
    assert.deepEqual(actionToArgs(action), [
      "set-next-up",
      "--preset=flow",
      "--auto=on",
      "--",
      "platform-health",
    ]);
  });
});

// ---------------------------------------------------------------------------
// executeWrite — non-confirm path
// ---------------------------------------------------------------------------

describe("executeWrite — non-confirm path", () => {
  test("human success line → exactly ONE runWrite call; outcome {status:'written', stdout}", async () => {
    const successResult: CliResult = {
      code: 0,
      stdout: "✓ set status on ph",
      stderr: "",
    };
    const action: WriteAction = {
      kind: "editFields",
      track: "ph",
      fields: { status: "parked" },
    };
    const { run, calls } = recordingRunner([successResult]);

    const outcome = await executeWrite(run, action, neverConfirm());

    assert.equal(calls.length, 1, "should invoke runWrite exactly once");
    assert.deepEqual(outcome, { status: "written", stdout: "✓ set status on ph" });
  });

  test("non-JSON success stdout is returned verbatim in {status:'written'}", async () => {
    const action: WriteAction = { kind: "hygiene" };
    const { run } = recordingRunner([{ code: 0, stdout: "✓ hygiene done", stderr: "" }]);

    const outcome = await executeWrite(run, action, neverConfirm());

    assert.deepEqual(outcome, { status: "written", stdout: "✓ hygiene done" });
  });

  test("confirm prompt is never called when needs_confirm is absent", async () => {
    const action: WriteAction = { kind: "refresh", track: "ph" };
    const { run } = recordingRunner([{ code: 0, stdout: "refreshed", stderr: "" }]);

    // neverConfirm throws if called — no assertion needed beyond no-throw.
    await assert.doesNotReject(() => executeWrite(run, action, neverConfirm()));
  });
});

// ---------------------------------------------------------------------------
// executeWrite — needs_confirm → writeAnyway
// ---------------------------------------------------------------------------

describe("executeWrite — needs_confirm → writeAnyway", () => {
  const TOKEN = "abc1234567890def";
  const REASON = "platform-health is PUBLIC (or visibility unknown); edit will be written there.";

  const needsConfirmResult: CliResult = {
    code: 0,
    stdout: JSON.stringify({
      needs_confirm: true,
      reason: REASON,
      token: TOKEN,
    }),
    stderr: "",
  };
  const successResult: CliResult = {
    code: 0,
    stdout: "✓ set status on ph",
    stderr: "",
  };

  test("TWO runWrite calls; second call carries --confirm=<token> as a flag (before '--')", async () => {
    const action: WriteAction = {
      kind: "editFields",
      track: "ph",
      fields: { status: "shipped" },
    };
    const { run, calls } = recordingRunner([needsConfirmResult, successResult]);

    await executeWrite(run, action, alwaysConfirm("writeAnyway"));

    assert.equal(calls.length, 2, "should invoke runWrite exactly twice");

    const secondArgs = calls[1];

    // The token must be present in equals form.
    assert.ok(
      secondArgs.includes(`--confirm=${TOKEN}`),
      "confirm arg must use equals form"
    );

    // It MUST sit before the '--' separator so a strict parser reads it as a flag.
    const sepIdx = secondArgs.indexOf("--");
    const confirmIdx = secondArgs.indexOf(`--confirm=${TOKEN}`);
    assert.ok(sepIdx !== -1, "args must still contain the '--' separator");
    assert.ok(confirmIdx < sepIdx, "confirm flag must precede the '--' separator");

    // There must be no separate '--confirm' flag (space-separated) anywhere.
    assert.ok(
      !secondArgs.includes("--confirm"),
      "must not have a bare '--confirm' (space-separated form)"
    );
  });

  test("second call = original args with --confirm=<token> spliced in before '--'", async () => {
    const action: WriteAction = {
      kind: "editFields",
      track: "ph",
      fields: { status: "shipped" },
    };
    const { run, calls } = recordingRunner([needsConfirmResult, successResult]);

    await executeWrite(run, action, alwaysConfirm("writeAnyway"));

    const firstArgs = calls[0];
    const secondArgs = calls[1];

    // Exactly one element longer than the original.
    assert.equal(secondArgs.length, firstArgs.length + 1);
    // editFields → ["set", "status=shipped", "--confirm=<token>", "--", "ph"]
    assert.deepEqual(secondArgs, ["set", "status=shipped", `--confirm=${TOKEN}`, "--", "ph"]);
  });

  test("outcome is {status:'written', stdout} from the second call", async () => {
    const action: WriteAction = {
      kind: "editFields",
      track: "ph",
      fields: { status: "shipped" },
    };
    const { run } = recordingRunner([needsConfirmResult, successResult]);

    const outcome = await executeWrite(run, action, alwaysConfirm("writeAnyway"));

    assert.deepEqual(outcome, { status: "written", stdout: "✓ set status on ph" });
  });

  test("token used verbatim: deadbeefdeadbeef → --confirm=deadbeefdeadbeef", async () => {
    const specificToken = "deadbeefdeadbeef";
    const action: WriteAction = {
      kind: "editFields",
      track: "ph",
      fields: { status: "parked" },
    };
    const { run, calls } = recordingRunner([
      {
        code: 0,
        stdout: JSON.stringify({ needs_confirm: true, reason: "PUBLIC", token: specificToken }),
        stderr: "",
      },
      { code: 0, stdout: "✓ done", stderr: "" },
    ]);

    await executeWrite(run, action, alwaysConfirm("writeAnyway"));

    const secondArgs = calls[1];
    assert.ok(
      secondArgs.includes(`--confirm=${specificToken}`),
      `second call must include '--confirm=${specificToken}'`
    );
  });

  test("reason string from JSON is passed to the confirm prompt", async () => {
    const action: WriteAction = {
      kind: "editFields",
      track: "ph",
      fields: { status: "shipped" },
    };
    const { run } = recordingRunner([needsConfirmResult, successResult]);
    const { prompt, reasons } = recordingConfirm("writeAnyway");

    await executeWrite(run, action, prompt);

    assert.equal(reasons.length, 1, "confirm prompt called exactly once");
    assert.equal(reasons[0], REASON);
  });
});

// ---------------------------------------------------------------------------
// executeWrite — needs_confirm → cancel
// ---------------------------------------------------------------------------

describe("executeWrite — needs_confirm → cancel", () => {
  const needsConfirmResult: CliResult = {
    code: 0,
    stdout: JSON.stringify({
      needs_confirm: true,
      reason: "PUBLIC repo",
      token: "sometoken123",
    }),
    stderr: "",
  };

  test("cancel → exactly ONE runWrite call (no second invocation)", async () => {
    const action: WriteAction = {
      kind: "editFields",
      track: "ph",
      fields: { status: "parked" },
    };
    const { run, calls } = recordingRunner([needsConfirmResult]);

    await executeWrite(run, action, alwaysConfirm("cancel"));

    assert.equal(calls.length, 1, "should NOT make a second runWrite call on cancel");
  });

  test("cancel → outcome {status:'cancelled'}", async () => {
    const action: WriteAction = {
      kind: "editFields",
      track: "ph",
      fields: { status: "parked" },
    };
    const { run } = recordingRunner([needsConfirmResult]);

    const outcome = await executeWrite(run, action, alwaysConfirm("cancel"));

    assert.deepEqual(outcome, { status: "cancelled" });
  });
});

describe("executeWrite — confirmed re-run asks again (#616)", () => {
  test("a second needs_confirm after confirming is not reported as written", async () => {
    const action: WriteAction = { kind: "pushTrack", track: "t", repoKey: "demo" };
    const gate = JSON.stringify({ needs_confirm: true, reason: "r", token: "tok" });
    const { run } = recordingRunner([
      { code: 0, stdout: gate, stderr: "" },
      { code: 0, stdout: gate, stderr: "" },
    ]);
    await assert.rejects(
      executeWrite(run, action, alwaysConfirm("writeAnyway")),
      (err: unknown) => err instanceof CliError && /nothing was applied/.test(err.message),
    );
  });
});

// ---------------------------------------------------------------------------
// executeWrite — missing/fallback reason and token
// ---------------------------------------------------------------------------

describe("executeWrite — defensive reason/token fallbacks", () => {
  test("missing reason falls back to default message", async () => {
    const action: WriteAction = { kind: "editFields", track: "ph", fields: { status: "parked" } };
    const { run } = recordingRunner([
      {
        code: 0,
        stdout: JSON.stringify({ needs_confirm: true, token: "tok123" }),
        stderr: "",
      },
      { code: 0, stdout: "✓ done", stderr: "" },
    ]);
    const { prompt, reasons } = recordingConfirm("writeAnyway");

    await executeWrite(run, action, prompt);

    assert.equal(reasons[0], "This write targets a public repo.");
  });

  test("missing token falls back to empty string → --confirm=", async () => {
    const action: WriteAction = { kind: "editFields", track: "ph", fields: { status: "parked" } };
    const { run, calls } = recordingRunner([
      {
        code: 0,
        stdout: JSON.stringify({ needs_confirm: true, reason: "PUBLIC" }),
        stderr: "",
      },
      { code: 0, stdout: "✓ done", stderr: "" },
    ]);

    await executeWrite(run, action, alwaysConfirm("writeAnyway"));

    const secondArgs = calls[1];
    assert.ok(
      secondArgs.includes("--confirm="),
      "should still append --confirm= even with empty token"
    );
  });
});

// ---------------------------------------------------------------------------
// executeWrite — confirm flow for new verbs (slot/close/newTrack inherit it)
// ---------------------------------------------------------------------------

describe("executeWrite — new verbs inherit the confirm-token flow", () => {
  const TOKEN = "abc123def456";
  const REASON = "tabletop is PUBLIC (or visibility unknown); edit will be written there.";

  const needsConfirmResult: CliResult = {
    code: 0,
    stdout: JSON.stringify({
      needs_confirm: true,
      reason: REASON,
      token: TOKEN,
    }),
    stderr: "",
  };
  const successResult: CliResult = {
    code: 0,
    stdout: "✓ closed ph",
    stderr: "",
  };

  test("close: needs_confirm → writeAnyway → second call has close args + --confirm=<token>", async () => {
    const action: WriteAction = {
      kind: "close",
      track: "ph",
      state: "shipped",
    };
    const { run, calls } = recordingRunner([needsConfirmResult, successResult]);

    const outcome = await executeWrite(run, action, alwaysConfirm("writeAnyway"));

    assert.equal(calls.length, 2, "should invoke runWrite exactly twice");

    // First call: close args without confirm (positional after '--')
    assert.deepEqual(calls[0], ["close", "--state=shipped", "--", "ph"]);

    // Second call: --confirm spliced in before '--' so it parses as a flag.
    assert.deepEqual(calls[1], ["close", "--state=shipped", `--confirm=${TOKEN}`, "--", "ph"]);

    // Outcome is from second call
    assert.deepEqual(outcome, { status: "written", stdout: "✓ closed ph" });
  });

  test("close: needs_confirm → cancel → exactly ONE runWrite call, outcome cancelled", async () => {
    const action: WriteAction = {
      kind: "close",
      track: "ph",
      state: "parked",
    };
    const { run, calls } = recordingRunner([needsConfirmResult]);

    const outcome = await executeWrite(run, action, alwaysConfirm("cancel"));

    assert.equal(calls.length, 1, "should NOT make a second runWrite call on cancel");
    assert.deepEqual(outcome, { status: "cancelled" });
  });
});

// ---------------------------------------------------------------------------
// executeWrite — CliError propagation
// ---------------------------------------------------------------------------

describe("executeWrite — CliError propagation", () => {
  test("CliError from first runWrite call propagates out of executeWrite", async () => {
    const action: WriteAction = { kind: "editFields", track: "ph", fields: { status: "parked" } };
    const errorRunner: CliRunner = (_args: string[]) =>
      Promise.resolve({ code: 1, stdout: "", stderr: "track not found" });

    await assert.rejects(
      () => executeWrite(errorRunner, action, neverConfirm()),
      (err: unknown) => {
        assert.ok(err instanceof CliError, "should be a CliError");
        assert.equal((err as CliError).code, 1);
        return true;
      }
    );
  });

  test("CliError from second runWrite call (after writeAnyway) propagates", async () => {
    const action: WriteAction = { kind: "editFields", track: "ph", fields: { status: "parked" } };
    const { run } = recordingRunner([
      {
        code: 0,
        stdout: JSON.stringify({ needs_confirm: true, reason: "PUBLIC", token: "tok" }),
        stderr: "",
      },
      { code: 2, stdout: "", stderr: "server error" },
    ]);

    await assert.rejects(
      () => executeWrite(run, action, alwaysConfirm("writeAnyway")),
      (err: unknown) => {
        assert.ok(err instanceof CliError, "should be a CliError");
        assert.equal((err as CliError).code, 2);
        return true;
      }
    );
  });
});

// ---------------------------------------------------------------------------
// planConfirm / planConfirmClear — verdict-override frontmatter writes (#286)
// ---------------------------------------------------------------------------

describe("actionToArgs — planConfirm", () => {
  test("set verdict → plan-confirm --repo --verdict, rel after --", () => {
    const action: WriteAction = {
      kind: "planConfirm",
      repoKey: "myproject",
      rel: "docs/superpowers/plans/p.md",
      verdict: "shipped",
    };
    assert.deepEqual(actionToArgs(action), [
      "plan-confirm",
      "--repo=myproject",
      "--verdict=shipped",
      "--",
      "docs/superpowers/plans/p.md",
    ]);
  });

  test("clear → plan-confirm --repo --clear, rel after --", () => {
    const action: WriteAction = {
      kind: "planConfirmClear",
      repoKey: "myproject",
      rel: "docs/superpowers/plans/p.md",
    };
    assert.deepEqual(actionToArgs(action), [
      "plan-confirm",
      "--repo=myproject",
      "--clear",
      "--",
      "docs/superpowers/plans/p.md",
    ]);
  });

  test("inherits the public-repo confirm-token flow (token lands before --)", async () => {
    const action: WriteAction = {
      kind: "planConfirm",
      repoKey: "myproject",
      rel: "docs/superpowers/plans/p.md",
      verdict: "shipped",
    };
    const { run, calls } = recordingRunner([
      {
        code: 0,
        stdout: JSON.stringify({ needs_confirm: true, reason: "PUBLIC", token: "tok123" }),
        stderr: "",
      },
      { code: 0, stdout: "✓ confirmed", stderr: "" },
    ]);
    const outcome = await executeWrite(run, action, alwaysConfirm("writeAnyway"));
    assert.equal(outcome.status, "written");
    assert.equal(calls.length, 2);
    // Second call carries --confirm=<token> as a flag BEFORE the -- separator.
    assert.deepEqual(calls[1], [
      "plan-confirm",
      "--repo=myproject",
      "--verdict=shipped",
      "--confirm=tok123",
      "--",
      "docs/superpowers/plans/p.md",
    ]);
  });
});

// ---------------------------------------------------------------------------
// planAck / planAckClear — durable frontmatter acknowledgment (#286 slice 1)
// ---------------------------------------------------------------------------

describe("actionToArgs — planAck", () => {
  test("ack → plan-ack --repo, rel after --", () => {
    assert.deepEqual(
      actionToArgs({ kind: "planAck", repoKey: "myproject", rel: "docs/plans/p.md" }),
      ["plan-ack", "--repo=myproject", "--", "docs/plans/p.md"],
    );
  });

  test("clear → plan-ack --repo --clear, rel after --", () => {
    assert.deepEqual(
      actionToArgs({ kind: "planAckClear", repoKey: "myproject", rel: "docs/plans/p.md" }),
      ["plan-ack", "--repo=myproject", "--clear", "--", "docs/plans/p.md"],
    );
  });

  test("inherits the public-repo confirm-token flow (token before --)", async () => {
    const { run, calls } = recordingRunner([
      { code: 0, stdout: JSON.stringify({ needs_confirm: true, reason: "PUBLIC", token: "tk" }), stderr: "" },
      { code: 0, stdout: "✓ acknowledged", stderr: "" },
    ]);
    const outcome = await executeWrite(
      run, { kind: "planAck", repoKey: "cf", rel: "docs/plans/p.md" }, alwaysConfirm("writeAnyway"),
    );
    assert.equal(outcome.status, "written");
    assert.deepEqual(calls[1], ["plan-ack", "--repo=cf", "--confirm=tk", "--", "docs/plans/p.md"]);
  });
});

// ---------------------------------------------------------------------------
// planBaseline / planBaselineClear — drift baseline (#286 slice 2)
// ---------------------------------------------------------------------------

describe("actionToArgs — planBaseline", () => {
  test("stamp → plan-baseline --repo, rel after --", () => {
    assert.deepEqual(
      actionToArgs({ kind: "planBaseline", repoKey: "cf", rel: "docs/plans/p.md" }),
      ["plan-baseline", "--repo=cf", "--", "docs/plans/p.md"],
    );
  });
  test("clear → plan-baseline --repo --clear, rel after --", () => {
    assert.deepEqual(
      actionToArgs({ kind: "planBaselineClear", repoKey: "cf", rel: "docs/plans/p.md" }),
      ["plan-baseline", "--repo=cf", "--clear", "--", "docs/plans/p.md"],
    );
  });
});

// ---------------------------------------------------------------------------
// closeIssue — one of two GitHub-mutating actions (#305; the other is issueInProgress)
// ---------------------------------------------------------------------------

describe("actionToArgs — closeIssue", () => {
  test("with reason + comment", () => {
    assert.deepEqual(
      actionToArgs({ kind: "closeIssue", repo: "o/r", number: 287, reason: "completed", comment: "done via dev" }),
      ["close-issue", "--repo=o/r", "--reason=completed", "--comment=done via dev", "--", "287"],
    );
  });
  test("omits --comment when absent", () => {
    assert.deepEqual(
      actionToArgs({ kind: "closeIssue", repo: "o/r", number: 5, reason: "not_planned" }),
      ["close-issue", "--repo=o/r", "--reason=not_planned", "--", "5"],
    );
  });
});

// ---------------------------------------------------------------------------
// issueInProgress — per-issue in-progress toggle via label (#271)
// ---------------------------------------------------------------------------

describe("actionToArgs — issueInProgress", () => {
  test("issueInProgress add → in-progress with --repo, number after --", () => {
    assert.deepStrictEqual(
      actionToArgs({ kind: "issueInProgress", repo: "o/r", number: 271, clear: false }),
      ["in-progress", "--repo=o/r", "--", "271"]);
  });
  test("issueInProgress clear → adds --clear", () => {
    assert.deepStrictEqual(
      actionToArgs({ kind: "issueInProgress", repo: "o/r", number: 271, clear: true }),
      ["in-progress", "--clear", "--repo=o/r", "--", "271"]);
  });
});

// ---------------------------------------------------------------------------
// planArchive / planArchiveAllShipped — archive shipped plan docs (#387)
// ---------------------------------------------------------------------------

describe("actionToArgs — archive", () => {
  test("planArchive uses --yes --json and -- rel", () => {
    assert.deepStrictEqual(
      actionToArgs({ kind: "planArchive", repoKey: "proj", rel: "docs/plans/p.md" }),
      ["plan-archive", "--repo=proj", "--yes", "--json", "--", "docs/plans/p.md"],
    );
  });
  test("planArchiveAllShipped (clean only)", () => {
    assert.deepStrictEqual(
      actionToArgs({ kind: "planArchiveAllShipped", repoKey: "proj" }),
      ["plan-status", "--repo=proj", "--archive-shipped", "--yes", "--json"],
    );
  });
  test("planArchiveAllShipped with lie-gap opt-in", () => {
    assert.deepStrictEqual(
      actionToArgs({ kind: "planArchiveAllShipped", repoKey: "proj", includeLieGap: true }),
      ["plan-status", "--repo=proj", "--archive-shipped", "--yes", "--json", "--include-lie-gap"],
    );
  });
});

// ---------------------------------------------------------------------------
// pushTrack — promote a private track to the shared tier (#306)
// ---------------------------------------------------------------------------

describe("actionToArgs — pushTrack", () => {
  test("with repoKey → push-track --repo, track after --", () => {
    assert.deepEqual(
      actionToArgs({ kind: "pushTrack", track: "my-feature", repoKey: "demo" }),
      ["push-track", "--repo=demo", "--", "my-feature"],
    );
  });
  test("without repoKey → omits --repo", () => {
    assert.deepEqual(
      actionToArgs({ kind: "pushTrack", track: "my-feature" }),
      ["push-track", "--", "my-feature"],
    );
  });
});

describe("actionToArgs — takeRepoLocal (#349)", () => {
  test("→ unshare-track --all --repo=<key>", () => {
    assert.deepEqual(
      actionToArgs({ kind: "takeRepoLocal", repoKey: "demo" }),
      ["unshare-track", "--all", "--repo=demo"],
    );
  });
});

// ---------------------------------------------------------------------------
// #241 — staleness / shared-rebase guard threading
// ---------------------------------------------------------------------------

describe("actionToArgs — slot/batchSlot --expect (#241)", () => {
  test("slot with expect emits --expect=<fp> as a flag before '--'", () => {
    assert.deepEqual(
      actionToArgs({ kind: "slot", track: "tabletop", issue: 4234, expect: "deadbeef12345678" }),
      ["slot", "--no-move", "--expect=deadbeef12345678", "--", "4234", "tabletop"],
    );
  });

  test("slot without expect is unchanged (back-compat)", () => {
    assert.deepEqual(
      actionToArgs({ kind: "slot", track: "tabletop", issue: 4234 }),
      ["slot", "--no-move", "--", "4234", "tabletop"],
    );
  });

  test("batchSlot with expect emits --expect before '--'", () => {
    assert.deepEqual(
      actionToArgs({ kind: "batchSlot", track: "tabletop", issues: [1, 2], expect: "abc123def456abcd" }),
      ["batch-slot", "--no-move", "--expect=abc123def456abcd", "--", "1", "2", "tabletop"],
    );
  });
});

describe("actionToArgs — repo-qualified track writes (#430)", () => {
  const actions: WriteAction[] = [
    { kind: "editFields", track: "same", repoKey: "repo-b", fields: { status: "parked" } },
    { kind: "setNext", track: "same", repoKey: "repo-b", issues: [42] },
    { kind: "refresh", track: "same", repoKey: "repo-b" },
    { kind: "reconcileDraft", track: "same", repoKey: "repo-b" },
    { kind: "reconcileApply", track: "same", repoKey: "repo-b" },
    { kind: "slot", track: "same", repoKey: "repo-b", issue: 42 },
    { kind: "batchSlot", track: "same", repoKey: "repo-b", issues: [42, 43] },
    { kind: "close", track: "same", repoKey: "repo-b", state: "parked" },
    { kind: "renameTrack", track: "same", repoKey: "repo-b", newSlug: "same-new" },
    { kind: "move", fromTrack: "same", toTrack: "dep", repoKey: "repo-b", issue: 42 },
    { kind: "handoff", track: "same", repoKey: "repo-b" },
  ];

  for (const action of actions) {
    test(`${action.kind} emits the selected repo qualifier before '--'`, () => {
      const args = actionToArgs(action);
      const separator = args.indexOf("--");
      assert.ok(separator > 0);
      assert.ok(args.slice(0, separator).includes("--repo=repo-b"));
      assert.ok(!args.includes("--repo=repo-a"));
    });
  }

  test("destructive delete of repo B cannot target same-named track in repo A", () => {
    const args = actionToArgs({ kind: "deleteTrack", track: "same", repoKey: "repo-b" });
    assert.deepEqual(args, ["delete-track", "--repo=repo-b", "--", "same"]);
    assert.ok(!args.includes("--repo=repo-a"));
  });
});

describe("executeWrite — #241 guard outcomes", () => {
  test("first-call {stale} (private repo, no confirm) → {status:'stale', current}", async () => {
    const action: WriteAction = { kind: "slot", track: "tabletop", issue: 30, expect: "stalefp00000000" };
    const staleResult: CliResult = {
      code: 0,
      stdout: JSON.stringify({ stale: true, reason: "changed", current: [10, 20], track: "tabletop" }),
      stderr: "",
    };
    const { run, calls } = recordingRunner([staleResult]);
    const outcome = await executeWrite(run, action, neverConfirm());
    assert.equal(calls.length, 1);
    assert.deepEqual(outcome, { status: "stale", current: [10, 20] });
  });

  test("{needs_rebase} → {status:'needsRebase'}", async () => {
    const action: WriteAction = { kind: "slot", track: "shared-trk", issue: 30 };
    const rebaseResult: CliResult = {
      code: 0,
      stdout: JSON.stringify({ needs_rebase: true, reason: "diverged", track: "shared-trk" }),
      stderr: "",
    };
    const { run } = recordingRunner([rebaseResult]);
    const outcome = await executeWrite(run, action, neverConfirm());
    assert.deepEqual(outcome, { status: "needsRebase" });
  });

  test("confirm → writeAnyway, then the confirmed call comes back {stale}", async () => {
    const action: WriteAction = { kind: "slot", track: "pub", issue: 30, expect: "stalefp00000000" };
    const needsConfirm: CliResult = {
      code: 0,
      stdout: JSON.stringify({ needs_confirm: true, reason: "PUBLIC", token: "tok123" }),
      stderr: "",
    };
    const staleOnConfirmed: CliResult = {
      code: 0,
      stdout: JSON.stringify({ stale: true, current: [10], track: "pub" }),
      stderr: "",
    };
    const { run, calls } = recordingRunner([needsConfirm, staleOnConfirmed]);
    const outcome = await executeWrite(run, action, alwaysConfirm("writeAnyway"));
    assert.equal(calls.length, 2, "confirm flow re-invokes");
    // The confirmed re-invocation carries BOTH --confirm and --expect.
    assert.ok(calls[1].includes("--confirm=tok123"));
    assert.ok(calls[1].includes("--expect=stalefp00000000"));
    assert.deepEqual(outcome, { status: "stale", current: [10] });
  });

  test("normal slot write still returns {status:'written'} (no false guard trip)", async () => {
    const action: WriteAction = { kind: "slot", track: "t", issue: 30, expect: "fp" };
    const { run } = recordingRunner([{ code: 0, stdout: "✓ Slotted #30 into 't'.", stderr: "" }]);
    const outcome = await executeWrite(run, action, neverConfirm());
    assert.deepEqual(outcome, { status: "written", stdout: "✓ Slotted #30 into 't'." });
  });
});

// ---------------------------------------------------------------------------
// writePlanBatch — one plan action across a multi-selection
// ---------------------------------------------------------------------------

describe("writePlanBatch", () => {
  const confirmVerdicts = (
    run: CliRunner, targets: { repoKey: string; rel: string }[],
    verdict: "shipped" | "partial" | "dead", confirm: ConfirmPrompt,
  ) => writePlanBatch(run, targets, (t) => ({ kind: "planConfirm", ...t, verdict }), confirm);

  const ok: CliResult = { code: 0, stdout: "✓ confirmed", stderr: "" };
  const gate = (token: string): CliResult => ({
    code: 0,
    stdout: JSON.stringify({ needs_confirm: true, reason: "org/pub is PUBLIC", token }),
    stderr: "",
  });
  const promptSpy = (decision: ConfirmDecision) => {
    const reasons: string[] = [];
    const confirm: ConfirmPrompt = (r) => { reasons.push(r); return Promise.resolve(decision); };
    return { confirm, reasons };
  };

  test("writes the one picked verdict to every doc, across repos", async () => {
    const { run, calls } = recordingRunner([ok, ok]);
    const res = await confirmVerdicts(
      run, [{ repoKey: "r1", rel: "a.md" }, { repoKey: "r2", rel: "b.md" }], "shipped", neverConfirm());
    assert.deepEqual(calls, [
      ["plan-confirm", "--repo=r1", "--verdict=shipped", "--", "a.md"],
      ["plan-confirm", "--repo=r2", "--verdict=shipped", "--", "b.md"],
    ]);
    assert.deepEqual(res, { written: ["a.md", "b.md"], declined: [], failed: [] });
  });

  test("public repo: asks once, and still sends each doc its own token", async () => {
    const { run, calls } = recordingRunner([gate("t1"), ok, gate("t2"), ok]);
    const { confirm, reasons } = promptSpy("writeAnyway");
    const res = await confirmVerdicts(
      run, [{ repoKey: "pub", rel: "a.md" }, { repoKey: "pub", rel: "b.md" }], "dead", confirm);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /all 2 selected plans in this repo/);
    assert.ok(calls[1].includes("--confirm=t1"));
    assert.ok(calls[3].includes("--confirm=t2"));
    assert.deepEqual(res.written, ["a.md", "b.md"]);
  });

  test("approval for one public repo does not carry over to another", async () => {
    const { run } = recordingRunner([gate("t1"), ok, gate("t2"), ok]);
    const { confirm, reasons } = promptSpy("writeAnyway");
    await confirmVerdicts(
      run, [{ repoKey: "pub1", rel: "a.md" }, { repoKey: "pub2", rel: "b.md" }], "shipped", confirm);
    assert.equal(reasons.length, 2);
  });

  test("declining a public repo skips its docs but still writes other repos", async () => {
    const { run, calls } = recordingRunner([gate("t1"), ok]);
    const { confirm, reasons } = promptSpy("cancel");
    const res = await confirmVerdicts(run, [
      { repoKey: "pub", rel: "a.md" },
      { repoKey: "pub", rel: "b.md" },
      { repoKey: "priv", rel: "c.md" },
    ], "shipped", confirm);
    assert.equal(reasons.length, 1);
    assert.equal(calls.length, 2);
    assert.deepEqual(res, { written: ["c.md"], declined: ["a.md", "b.md"], failed: [] });
  });

  test("one failing doc is reported and the rest are still written", async () => {
    const { run } = recordingRunner([ok, { code: 1, stdout: "", stderr: "not a file" }, ok]);
    const res = await confirmVerdicts(
      run, ["a.md", "b.md", "c.md"].map((rel) => ({ repoKey: "r1", rel })), "partial", neverConfirm());
    assert.deepEqual(res.written, ["a.md", "c.md"]);
    assert.equal(res.failed.length, 1);
    assert.equal(res.failed[0].rel, "b.md");
  });

  test("a restore blocked by an existing file counts as failed, not written", async () => {
    const reply = (outcome: string): CliResult => ({ code: 0, stdout: JSON.stringify({ outcome }), stderr: "" });
    const { run } = recordingRunner([reply("restored"), reply("skipped_collision"), reply("restored_local")]);
    const res = await writePlanBatch(
      run, ["a.md", "b.md", "c.md"].map((rel) => ({ repoKey: "r1", rel })),
      (t) => ({ kind: "planUnarchive", ...t }), neverConfirm(), restoreProblem);
    assert.deepEqual(res.written, ["a.md", "c.md"]);
    assert.deepEqual(res.failed, [{ rel: "b.md", message: "a live doc already exists there" }]);
  });

  test("a restore reply that cannot be read is never reported as restored", () => {
    assert.equal(restoreProblem("not json"), "could not restore it");
  });
});
