import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { gateRunner, makeTimedSync, NO_PROMPT_ENV, parseSyncResult, syncArgs, syncToast } from "./planSync.ts";

const json = (o: object): string => JSON.stringify({
  repo: "r", plan_branch: "p", ahead: 0, behind: 0, incoming: [], dirty_paths: [], moved: false, message: "", ...o,
});

describe("planSync", () => {
  it("builds the CLI args", () => {
    assert.deepEqual(syncArgs("demo"), ["plan-branch", "sync", "demo", "--json"]);
  });

  it("parses a result and tolerates missing fields", () => {
    const r = parseSyncResult(json({ state: "fast-forwarded", moved: true, incoming: ["a one", "b two"] }))!;
    assert.deepEqual([r.state, r.moved, r.incoming.length], ["fast-forwarded", true, 2]);
    assert.equal(parseSyncResult('{"state":"dirty"}')!.incoming.length, 0);
  });

  it("an unknown state reads as an error; non-sync output is null", () => {
    assert.equal(parseSyncResult(json({ state: "surprise" }))!.state, "error");
    assert.equal(parseSyncResult("usage: work_plan.py plan-branch <init|status|push>"), null);
    assert.equal(parseSyncResult("[]"), null);
    assert.equal(parseSyncResult('{"x":1}'), null);
  });

  it("toasts: success, no-ops, refusals", () => {
    const t = (o: object) => syncToast(parseSyncResult(json(o)), "o/r");
    assert.match(t({ state: "fast-forwarded", incoming: ["a"] }).text, /1 new plan commit from your team/);
    assert.match(t({ state: "fast-forwarded", incoming: ["a", "b"] }).text, /2 new plan commits/);
    assert.equal(t({ state: "up-to-date" }).level, "info");
    assert.equal(t({ state: "ahead" }).level, "info");
    assert.equal(t({ state: "unpublished" }).level, "info");
    const dirty = t({ state: "dirty", message: "Uncommitted changes in /wt. Commit or stash them." });
    assert.equal(dirty.level, "warning");
    assert.match(dirty.text, /Commit or stash/);
    assert.equal(t({ state: "diverged", message: "run git rebase" }).level, "warning");
    assert.equal(t({ state: "offline", message: "Could not reach origin." }).level, "warning");
    assert.equal(t({ state: "missing", message: "Run init." }).level, "error");
    const none = t({ state: "unconfigured", message: "Use git pull." });
    assert.deepEqual(none, { level: "info", text: "Work Plan: Use git pull." });
  });

  it("an older CLI gets an update prompt", () => {
    const x = syncToast(null, "o/r");
    assert.equal(x.level, "error");
    assert.match(x.text, /newer work-plan CLI/);
  });
});

describe("makeTimedSync skipped run", () => {
  it("says nothing when the gate skips a repo", async () => {
    const lines: string[] = [];
    const tick = makeTimedSync(async () => null, (l) => lines.push(l));
    assert.equal(await tick([{ folder: "a", repo: "o/a", local: "/x", has_local: true, visibility: null }]), false);
    assert.deepEqual(lines, []);
  });
});

describe("makeTimedSync", () => {
  const repo = (folder: string | null, has_local = true) =>
    ({ folder, repo: `o/${folder}`, local: has_local ? "/x" : null, has_local, visibility: null });
  const reply = (state: string, moved = false) =>
    ({ stdout: JSON.stringify({ state, moved, behind: 0, incoming: moved ? ["a"] : [], message: "why" }) });

  it("syncs only repos with a config key and a local clone", async () => {
    const seen: string[][] = [];
    const tick = makeTimedSync(async (a) => { seen.push(a); return reply("up-to-date"); }, () => {});
    await tick([repo("a"), repo("b", false), repo(null)]);
    assert.deepEqual(seen, [syncArgs("a")]);
  });

  it("reports whether any plan moved", async () => {
    const tick = makeTimedSync(async (a) => (a[2] === "b" ? reply("fast-forwarded", true) : reply("up-to-date")), () => {});
    assert.equal(await tick([repo("a"), repo("b")]), true);
    assert.equal(await tick([repo("a")]), false);
  });

  it("logs a refusal once, not on every tick", async () => {
    const lines: string[] = [];
    const tick = makeTimedSync(async () => reply("dirty"), (l) => lines.push(l));
    await tick([repo("a")]);
    await tick([repo("a")]);
    assert.equal(lines.length, 1);
    assert.match(lines[0], /why/);
  });

  it("stays quiet for up-to-date and unconfigured repos", async () => {
    const lines: string[] = [];
    const tick = makeTimedSync(async (a) => reply(a[2] === "a" ? "up-to-date" : "unconfigured"), (l) => lines.push(l));
    await tick([repo("a"), repo("b")]);
    assert.deepEqual(lines, []);
  });

  it("carries on to the next repo when one run throws", async () => {
    const lines: string[] = [];
    const tick = makeTimedSync(async (a) => {
      if (a[2] === "a") throw new Error("boom");
      return reply("fast-forwarded", true);
    }, (l) => lines.push(l));
    assert.equal(await tick([repo("a"), repo("b")]), true);
    assert.match(lines[0], /boom/);
  });

  it("skips a tick while the previous one is running", async () => {
    let calls = 0;
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const tick = makeTimedSync(async () => { calls++; await gate; return reply("up-to-date"); }, () => {});
    const first = tick([repo("a")]);
    assert.equal(await tick([repo("a")]), false);
    release();
    await first;
    assert.equal(calls, 1);
  });
});

describe("gateRunner", () => {
  const ok = { code: 0, stdout: "{}", stderr: "" };
  const deferred = () => {
    let release = () => {};
    const wait = new Promise<void>((r) => { release = r; });
    return { wait, release };
  };
  const settle = () => new Promise((r) => setImmediate(r));

  it("holds a write until the timed sync has finished", async () => {
    const d = deferred();
    const seen: string[] = [];
    const g = gateRunner(async (a) => { seen.push(a[0]); if (a[0] === "plan-branch") await d.wait; return ok; });
    const timed = g.timed(syncArgs("a"));
    const write = g.run(["slot"]);
    await settle();
    assert.deepEqual(seen, ["plan-branch"]);
    d.release();
    await Promise.all([timed, write]);
    assert.deepEqual(seen, ["plan-branch", "slot"]);
  });

  it("does not hold an export", async () => {
    const d = deferred();
    const seen: string[] = [];
    const g = gateRunner(async (a) => { seen.push(a[0]); if (a[0] === "plan-branch") await d.wait; return ok; });
    const timed = g.timed(syncArgs("a"));
    await g.run(["export", "--json"]);
    assert.deepEqual(seen, ["plan-branch", "export"]);
    d.release();
    await timed;
  });

  it("skips the timed sync while a write is running", async () => {
    const d = deferred();
    const seen: string[] = [];
    const g = gateRunner(async (a) => { seen.push(a[0]); await d.wait; return ok; });
    const write = g.run(["slot"]);
    await settle();
    assert.equal(await g.timed(syncArgs("a")), null);
    d.release();
    await write;
    assert.deepEqual(seen, ["slot"]);
  });

  it("runs the timed sync with prompts turned off, and only that", async () => {
    const envs: unknown[] = [];
    const g = gateRunner(async (_a, o) => { envs.push(o?.env); return ok; });
    await g.timed(syncArgs("a"));
    await g.run(syncArgs("a"));
    assert.deepEqual(envs, [NO_PROMPT_ENV, undefined]);
  });

  it("releases the gate when a timed sync fails", async () => {
    const g = gateRunner(async (a) => { if (a[0] === "plan-branch") throw new Error("boom"); return ok; });
    await assert.rejects(g.timed(syncArgs("a")));
    assert.equal((await g.run(["slot"])).code, 0);
  });
});
