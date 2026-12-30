import { test, describe, it } from "node:test";
import assert from "node:assert/strict";
import { prRowText,
  prStatus, sortPrs, NO_PR_FILTERS, prFilterSummary, prRepos, prUrl, prTooltip, prRows, prPausedNote, PrStore, STATUS_META,
} from "./prModel.ts";
import { listPrs } from "./cli.ts";
import type { PrList, PullRequest } from "./model.ts";
import type { CliResult } from "./cli.ts";

const pr = (over: Partial<PullRequest> = {}): PullRequest => ({
  number: 1, title: "T", url: "https://github.com/o/r/pull/1", author: "eve",
  is_draft: false, head_ref: "feat/x", base_ref: "dev", updated_at: "2026-12-16T10:00:00Z",
  review_decision: null, checks: null, mergeable: "UNKNOWN", closes_issues: [], ...over,
});

const list = (over: Partial<PrList> = {}): PrList => ({
  repo_key: "wp", repo: "o/r", prs: [pr()], total_count: 1, truncated: false,
  error: null, error_kind: null, github_rate_limit: null, ...over,
});

const NOW = Date.parse("2026-12-16T12:00:00Z");
const RESET = NOW / 1000 + 600;
const lowBudget = { remaining: 0, limit: 5000, reset_epoch: RESET, reset_iso: "", skipped: true };

describe("prStatus", () => {
  test("first match wins, in the spec order", () => {
    const all: Partial<PullRequest> = {
      is_draft: true, mergeable: "CONFLICTING", checks: "failing",
      review_decision: "CHANGES_REQUESTED",
    };
    assert.equal(prStatus(pr(all)), "Draft");
    assert.equal(prStatus(pr({ ...all, is_draft: false })), "Conflicts");
    assert.equal(prStatus(pr({ checks: "failing", review_decision: "CHANGES_REQUESTED" })), "Checks failing");
    assert.equal(prStatus(pr({ checks: "running", review_decision: "CHANGES_REQUESTED" })), "Changes requested");
    assert.equal(prStatus(pr({ checks: "running", review_decision: "REVIEW_REQUIRED" })), "Checks running");
    assert.equal(prStatus(pr({ checks: "passing", review_decision: "REVIEW_REQUIRED" })), "Review needed");
    assert.equal(prStatus(pr({ checks: "passing", review_decision: "APPROVED" })), "Checks passed");
  });

  test("no checks and unknown mergeability is Open", () => {
    assert.equal(prStatus(pr()), "Open");
  });

  test("every status has its own icon shape", () => {
    const icons = Object.values(STATUS_META).map((m) => m.icon);
    assert.equal(new Set(icons).size, 10);
  });
});

test("sortPrs: status order with drafts last, then newest", () => {
  const sorted = sortPrs([
    pr({ number: 1, is_draft: true }),
    pr({ number: 2, updated_at: "2026-12-01T00:00:00Z" }),
    pr({ number: 3, updated_at: "2026-12-10T00:00:00Z" }),
    pr({ number: 4, mergeable: "CONFLICTING" }),
  ]);
  assert.deepEqual(sorted.map((p) => p.number), [4, 3, 2, 1]);
});

describe("prRepos", () => {
  const repos = [
    { folder: "a", repo: "o/a", local: null, has_local: false, visibility: null },
    { folder: "b", repo: "o/b", local: null, has_local: false, visibility: null },
    { folder: "c", repo: null, local: null, has_local: false, visibility: null },
  ];
  test("lists configured repos with a slug, collapsed", () => {
    assert.deepEqual(prRepos(repos), [
      { repoKey: "a", slug: "o/a", expanded: false },
      { repoKey: "b", slug: "o/b", expanded: false },
    ]);
  });
  test("the focused repo is the only one and expands", () => {
    assert.deepEqual(prRepos(repos, "o/b"), [{ repoKey: "b", slug: "o/b", expanded: true }]);
  });
  test("the only repo expands", () => {
    assert.equal(prRepos(repos.slice(0, 1))[0].expanded, true);
  });
});

test("prUrl builds a github.com link and rejects bad input", () => {
  assert.equal(prUrl("o/r", 5), "https://github.com/o/r/pull/5");
  assert.equal(prUrl("o/r/../x", 5), null);
  assert.equal(prUrl("../r", 5), null);
  assert.equal(prUrl("o/r", 1.5), null);
});

test("prTooltip names author, branches, updated time and linked issues", () => {
  const text = prTooltip("o/r", pr({ closes_issues: [{ repo: "o/r", number: 3 }, { repo: "x/y", number: 4 }] }));
  assert.equal(text.split("\n")[0], "#1 · T");
  assert.match(text, /Author: eve/);
  assert.match(text, /feat\/x → dev/);
  assert.match(text, /Updated: /);
  assert.match(text, /Closes: #3, x\/y#4/);
});

test("prPausedNote gives the resume time", () => {
  assert.match(prPausedNote(NOW), /pull requests paused until \d\d:\d\d$/);
});

describe("PrStore + prRows", () => {
  const make = (results: (PrList | "outdated" | Error)[], paused: () => number | null = () => null) => {
    let calls = 0;
    const store = new PrStore(async () => {
      const r = results[Math.min(calls++, results.length - 1)];
      if (r instanceof Error) throw r;
      return r;
    }, paused, () => NOW);
    return { store, calls: () => calls };
  };
  const rows = async (store: PrStore) => prRows(await store.load("wp"), store.pausedUntil());
  const texts = async (store: PrStore) =>
    (await rows(store)).map((r) => (r.kind === "pr" ? `#${r.pr.number}` : r.text));

  test("loads once until refreshed", async () => {
    const { store, calls } = make([list()]);
    await Promise.all([store.load("wp"), store.load("wp")]);
    await store.load("wp");
    assert.equal(calls(), 1);
    store.refresh();
    await store.load("wp");
    assert.equal(calls(), 2);
  });

  test("peek says what can be shown before a fetch returns (#681)", async () => {
    const { store } = make([list(), list()]);
    assert.deepEqual(store.peek("wp"), { entry: null, due: true });
    await store.load("wp");
    assert.equal(store.peek("wp").due, false);
    store.refresh();
    const stale = store.peek("wp");
    assert.equal(stale.due, true);
    assert.equal(stale.entry?.prs.length, 1);
  });

  test("refreshing one repo leaves the others cached", async () => {
    const { store, calls } = make([list(), list(), list()]);
    await store.load("wp");
    await store.load("other");
    store.refresh("wp");
    await store.load("other");
    assert.equal(calls(), 2);
    await store.load("wp");
    assert.equal(calls(), 3);
  });

  test("empty list says so", async () => {
    const { store } = make([list({ prs: [], total_count: 0 })]);
    assert.deepEqual(await texts(store), ["No open pull requests."]);
  });

  test("a failed fetch never looks empty", async () => {
    for (const bad of [list({ prs: [], error: "boom", error_kind: "fetch" }), new Error("boom")]) {
      const { store } = make([bad]);
      const out = await texts(store);
      assert.equal(out.length, 1);
      assert.match(out[0], /Could not load pull requests: .*boom/);
    }
  });

  test("a failed refresh keeps the old rows under the error", async () => {
    const { store } = make([list(), list({ prs: [], error: "boom", error_kind: "fetch" })]);
    await store.load("wp");
    store.refresh();
    const out = await texts(store);
    assert.equal(out.length, 2);
    assert.match(out[0], /boom/);
    assert.equal(out[1], "#1");
  });

  test("an older CLI asks for an update", async () => {
    const { store } = make(["outdated"]);
    const [row] = await rows(store);
    assert.equal(row.kind, "message");
    assert.ok(row.kind === "message" && row.action === "update" && /Update work-plan/.test(row.text));
  });

  test("over 50 says so and links to GitHub", async () => {
    const { store } = make([list({ truncated: true, total_count: 80 })]);
    const last = (await rows(store)).at(-1);
    assert.ok(last?.kind === "message" && last.action === "github");
    assert.match(last.text, /Showing 1 of 80/);
  });

  test("a pause from the export fetches nothing and keeps rows", async () => {
    let paused: number | null = null;
    const { store, calls } = make([list()], () => paused);
    await store.load("wp");
    paused = NOW + 1000;
    store.refresh();
    assert.deepEqual(await texts(store), ["#1"]);
    assert.equal(calls(), 1);
  });

  test("a rate-limit answer keeps rows and sets the pause", async () => {
    const limited = list({ prs: [], error: "used up", error_kind: "rate_limit", github_rate_limit: lowBudget });
    const { store, calls } = make([list(), limited]);
    await store.load("wp");
    store.refresh();
    assert.deepEqual(await texts(store), ["#1"]);
    assert.equal(store.pausedUntil(), RESET * 1000);
    assert.deepEqual(await texts(store), ["#1"]);
    assert.equal(calls(), 2);
  });

  test("paused with nothing loaded is not shown as empty", async () => {
    const { store, calls } = make([list()], () => NOW + 1000);
    const out = await texts(store);
    assert.match(out[0], /paused until/);
    assert.equal(calls(), 0);
  });
});

describe("listPrs", () => {
  const run = (result: CliResult) => listPrs(async () => result, "wp");

  test("passes the repo key and parses the answer", async () => {
    let seen: string[] = [];
    const out = await listPrs(async (args) => {
      seen = args;
      return { code: 0, stdout: JSON.stringify(list()), stderr: "" };
    }, "wp");
    assert.deepEqual(seen, ["list-prs", "--repo=wp", "--json"]);
    assert.notEqual(out, "outdated");
  });

  test("an older CLI is 'outdated'", async () => {
    assert.equal(await run({ code: 2, stdout: "", stderr: "unknown subcommand 'list-prs'\n" }), "outdated");
  });

  test("a structured error is returned even on a non-zero exit", async () => {
    const body = list({ prs: [], error: "boom", error_kind: "fetch" });
    const out = await run({ code: 1, stdout: JSON.stringify(body), stderr: "" });
    assert.ok(out !== "outdated" && out.error === "boom");
  });

  test("a crash or a non-zero exit without an error throws", async () => {
    await assert.rejects(run({ code: 1, stdout: "", stderr: "Traceback" }), /Traceback/);
    await assert.rejects(run({ code: 1, stdout: JSON.stringify(list()), stderr: "x" }));
  });
});

describe("prRowText", () => {
  it("puts the status first so a truncated row still shows it", () => {
    assert.deepEqual(prRowText("Checks failing", "A long title", 7), {
      label: "Checks failing · A long title",
      description: "#7",
    });
  });
});

describe("PR filters (#706)", () => {
  const entry = (prs: PullRequest[], over = {}) =>
    ({ prs, total: prs.length, truncated: false, error: null, outdated: false, ...over });
  const rows = [
    pr({ number: 1, author_is_bot: true, mine: false }),
    pr({ number: 2, is_draft: true, author_is_bot: false, mine: false }),
    pr({ number: 3, author_is_bot: false, mine: true }),
  ];
  const numbers = (out: ReturnType<typeof prRows>) =>
    out.flatMap((r) => (r.kind === "pr" ? [r.pr.number] : [])).sort();
  const messages = (out: ReturnType<typeof prRows>) =>
    out.flatMap((r) => (r.kind === "message" ? [r.text] : []));

  test("each filter hides its own rows and says how many", () => {
    assert.deepEqual(numbers(prRows(entry(rows), null, { ...NO_PR_FILTERS, hideBots: true })), [2, 3]);
    assert.deepEqual(numbers(prRows(entry(rows), null, { ...NO_PR_FILTERS, hideDrafts: true })), [1, 3]);
    const mine = prRows(entry(rows), null, { ...NO_PR_FILTERS, onlyMine: true });
    assert.deepEqual(numbers(mine), [3]);
    assert.deepEqual(messages(mine), ["2 hidden by filters"]);
  });

  test("merged and closed get their own words", () => {
    assert.equal(prStatus(pr({ state: "merged", checks: "passing" })), "Merged");
    assert.equal(prStatus(pr({ state: "closed", is_draft: true })), "Closed");
  });

  test("an older CLI asks for an update and hides nothing", () => {
    const out = prRows(entry([pr()]), null, { ...NO_PR_FILTERS, onlyMine: true, includeClosed: true });
    assert.deepEqual(numbers(out), [1]);
    assert.deepEqual(messages(out), ["Update work-plan to use these filters"]);
  });

  test("the title line names what is listed", () => {
    assert.equal(prFilterSummary(NO_PR_FILTERS), "open only");
    assert.equal(
      prFilterSummary({ hideBots: true, hideDrafts: true, onlyMine: true, includeClosed: true }),
      "open + merged/closed (14 days) · no bots · no drafts · mine + my reviews",
    );
  });
});

describe("merged and closed toggle (#706)", () => {
  const held = { prs: [pr(), pr({ number: 2, state: "merged" })], total: 1, truncated: false,
    error: null, outdated: false, closedDays: 14, closedTruncated: true };

  test("off drops held merged rows before the refetch lands", () => {
    const out = prRows(held, null, NO_PR_FILTERS);
    assert.deepEqual(out.map((r) => (r.kind === "pr" ? r.pr.number : r.text)), [1]);
  });

  test("on does not ask for an update while the open-only list is still held", () => {
    const open = { ...held, prs: [pr()], closedDays: null, closedTruncated: false };
    const out = prRows(open, null, { ...NO_PR_FILTERS, includeClosed: true });
    assert.deepEqual(out.map((r) => r.kind), ["pr"]);
  });
});
