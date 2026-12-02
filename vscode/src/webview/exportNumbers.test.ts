/**
 * Numbers from the export (issue numbers, counts) are written into the page
 * and the graph text. A hostile export can put markup in those fields; none of
 * it may reach the page as markup or as an action attribute.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Issue, Track } from "../model.ts";
import { makeIssue, makeTrack } from "../testFixtures.ts";
import { safeInt } from "./safeInt.ts";
import { renderDetail } from "./detail.ts";
import { buildHtml } from "./html.ts";
import type { WebviewHtmlOptions } from "./html.ts";
import type { RollupRow } from "./rollup.ts";
import { buildSearchHtml } from "./searchHtml.ts";
import type { SearchHit } from "./search.ts";
import { computeCriticalPath } from "./criticalPath.ts";
import { renderCriticalPath } from "./criticalPathRender.ts";
import type { CriticalFilter } from "./criticalPathRender.ts";

const ATTACK = '1"><img src=x onerror=alert(1)><button data-inprogress="999">x</button>';
const evil = ATTACK as unknown as number;

/** No raw markup and no injected action anywhere in the output. */
function assertInert(out: string): void {
  assert.ok(!out.includes("<img"), `raw <img> leaked:\n${out}`);
  assert.ok(!out.includes("<button data-inprogress"), `injected element leaked:\n${out}`);
  assert.ok(!out.includes('data-inprogress="999"'), `injected action leaked:\n${out}`);
}

describe("safeInt", () => {
  it("writes safe integers as themselves", () => {
    assert.equal(safeInt(0), "0");
    assert.equal(safeInt(42), "42");
    assert.equal(safeInt(-3), "-3");
  });

  it("writes anything else as ?", () => {
    for (const v of [ATTACK, "7", 1.5, Number.NaN, Infinity, 2 ** 53, null, undefined, true, [1], {}]) {
      assert.equal(safeInt(v), "?", String(v));
    }
  });
});

describe("renderDetail with hostile export numbers", () => {
  const hostileIssue = (over: Partial<Issue> = {}): Issue => makeIssue({
    number: evil,
    title: "t",
    state: "open",
    blocked_by: [{ number: evil, repo: "o/r", title: "d" }],
    blocking: [{ number: evil, repo: "x/y", title: "d" }],
    ...over,
  });
  const track: Track = makeTrack({
    name: "alpha",
    repo: "o/r",
    rollup: { open: evil, closed: evil },
    reference_rollup: { open: evil, closed: 1 },
    issues: [hostileIssue()],
    references: [hostileIssue()],
    blockers: [],
    plan: {
      rel: "docs/p.md", resolved: true, verdict: "on-track",
      files_present: evil, files_declared: evil,
      checkboxes_done: evil, checkboxes_total: evil,
    } as unknown as Track["plan"],
  });

  it("issue numbers, dep numbers, rollup and plan counts never render as markup", () => {
    assertInert(renderDetail(track));
  });

  it("numeric strings are not passed through as issue numbers", () => {
    const html = renderDetail(makeTrack({
      name: "beta", repo: "o/r",
      issues: [makeIssue({ number: "999" as unknown as number, title: "t" })],
    }));
    assert.ok(!html.includes('data-inprogress="999"'), html);
    assert.ok(!html.includes('data-close="999"'), html);
    assert.ok(!html.includes('data-move="999"'), html);
  });
});

describe("critical-path roll-up with hostile export numbers", () => {
  const row: RollupRow = {
    label: "r", open: evil, closed: evil, startable: evil, inProgress: evil,
    waiting: evil, blocked: evil,
    next: [{ number: evil, title: "n" } as RollupRow["next"][number]],
    gating: [{ number: evil, title: "g", blocks: evil } as RollupRow["gating"][number]],
  };
  const opts: WebviewHtmlOptions = {
    issueStates: { open: true, closed: false },
    graphNote: null,
    trackKey: "k",
    cspSource: "vscode-resource:",
    nonce: "aBcDeFgHiJkLmNoPqRsTuVwXyZ012345",
    mermaidUri: "vscode-resource:/m.js",
    graphDef: "graph LR",
    detailHtml: "",
    trackName: "alpha",
    isModule: false,
    mode: "critical",
    isDark: false,
    hasTrackFile: true,
    critical: {
      trackFilter: null, owner: null, milestone: null, status: null,
      ownerOptions: [], milestoneOptions: [], filterNote: null, focusIssueLabel: null,
      banner: null, legend: [], tooLargeMessage: null, autoFilterNote: null,
      emptyMessage: null, trackOptions: [], showUnlinked: false,
      unlinkedCount: evil,
      rollup: { tracks: [row], milestones: [row] },
    },
  };

  it("roll-up counts, issue numbers and the unlinked count never render as markup", () => {
    assertInert(buildHtml(opts));
  });
});

describe("critical-path graph with a hostile issue number", () => {
  it("never writes the number into the graph text", () => {
    const exp = {
      schema: 1, generated_at: "t",
      tracks: [makeTrack({ name: "alpha", repo: "o/r", issues: [makeIssue({ number: evil, title: "t" })] })],
    };
    const model = computeCriticalPath(exp, "o/r");
    const f: CriticalFilter = {
      trackKey: null, owner: null, milestone: null, status: null,
      focusIssue: null, showClosed: false, showUnlinked: true,
    };
    const out = renderCriticalPath(model, f, { dark: false });
    assertInert(out.mermaid);
    assertInert(JSON.stringify(out.nodeTitles));
  });
});

describe("search results with hostile hit fields", () => {
  it("issue number and state never render as markup", () => {
    const hit: SearchHit = {
      number: evil, title: "t", state: ATTACK as unknown as "open",
      assignee: "—", milestone: null, repo: "o/r", track: null,
    };
    const html = buildSearchHtml({
      query: "q", hits: [hit], generatedAt: "t",
      cspSource: "vscode-resource:", nonce: "aBcDeFgHiJkLmNoPqRsTuVwXyZ012345",
    });
    assertInert(html);
  });
});
