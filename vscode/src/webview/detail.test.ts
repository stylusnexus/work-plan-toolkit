/**
 * Tests for src/webview/detail.ts — pure HTML detail-panel renderer.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Issue, Track } from "../model.ts";
import { renderDetail, renderPlanSection } from "./detail.ts";
import { makeTrack } from "../testFixtures.ts";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const platformHealth: Track = makeTrack({
  name: "platform-health",
  repo: "your-org/myproject",
  tier: "private",
  status: "blocked",
  launch_priority: "P0",
  milestone_alignment: "M1",
  visibility: "PRIVATE",
  blockers: [4821],
  next_up: [487, 1556],
  depends_on: ["idea-mode", "org-sharing"],
  rollup: { open: 12, closed: 8 },
  issues: [
    { number: 4821, title: "OAuth scopes",   state: "open",   assignee: "@carol", milestone: null,  in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
    { number: 487,  title: "auth rate limit", state: "open",  assignee: "@alice", milestone: "M1",  in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
    { number: 1556, title: "session cache",  state: "open",   assignee: "@bob",   milestone: "M1",  in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
    { number: 2196, title: "RLS audit",      state: "closed", assignee: "—",      milestone: null,  in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
  ],
});

const emptyTrack: Track = makeTrack({
  name: "empty-track",
  repo: "stylusnexus/test",
  tier: "private",
  status: "parked",
  launch_priority: null,
  milestone_alignment: null,
  visibility: null,
  blockers: [],
  next_up: [],
  depends_on: [],
  rollup: { open: 0, closed: 0 },
  issues: [],
});

const xssTrack: Track = makeTrack({
  name: "xss-track",
  repo: "stylusnexus/test",
  tier: "private",
  status: "active",
  launch_priority: null,
  milestone_alignment: null,
  visibility: null,
  blockers: [],
  next_up: [999],
  depends_on: [],
  rollup: { open: 1, closed: 0 },
  issues: [
    {
      number: 999,
      title: "<script>alert('xss')</script>",
      state: "open",
      assignee: "<b>evil</b>",
      milestone: null,
      in_progress: false,
      in_progress_label: false,
      blocked_by: [],
      blocking: [],
    },
  ],
});

// ---------------------------------------------------------------------------
// Tests: platform-health track
// ---------------------------------------------------------------------------

describe("renderDetail — rollup", () => {
  it("contains rollup open count 12", () => {
    const html = renderDetail(platformHealth);
    // Must render "12" as the open count — wrapped in <b>
    assert.ok(
      html.includes("Owned issues:</b> 12 open"),
      `Expected bold 12 open in:\n${html}`,
    );
  });

  it("contains rollup closed count 8", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes("12 open · 8 closed"),
      `Expected bold 8 closed in:\n${html}`,
    );
  });

  it("rollup line has both 'open' and 'closed' text", () => {
    const html = renderDetail(platformHealth);
    assert.ok(html.includes("open"), "missing 'open'");
    assert.ok(html.includes("closed"), "missing 'closed'");
  });
});

describe("renderDetail — issues table", () => {
  it("contains a row for issue #487", () => {
    const html = renderDetail(platformHealth);
    assert.ok(html.includes("487"), `Missing issue #487:\n${html}`);
  });

  it("num-cell links carry a real GitHub href (works even if the webview JS doesn't run)", () => {
    // Defense-in-depth: the openIssue postMessage handler still fires (and
    // preventDefaults), but a real href means clicking opens GitHub even when
    // the webview script is blocked/stale/errored — instead of href="#" silently
    // scrolling to the top of the panel.
    const html = renderDetail(platformHealth);
    assert.ok(
      /<td class="num"><a href="https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+"/.test(html),
      `num-cell anchor must have a real github issue href, not href="#":\n${html.slice(0, 600)}`,
    );
    assert.ok(!html.includes('class="num"><a href="#"'), "num-cell must not use href=\"#\"");
  });

  it("contains the title 'auth rate limit' for #487", () => {
    const html = renderDetail(platformHealth);
    assert.ok(html.includes("auth rate limit"), `Missing title:\n${html}`);
  });

  it("contains an 'open' pill for open issues", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes('class="pill open"') || html.includes("class='pill open'"),
      `Expected open pill:\n${html}`,
    );
  });

  it("contains a 'closed' pill for closed issues", () => {
    const html = renderDetail(platformHealth);
    // #2196 RLS audit is closed
    assert.ok(
      html.includes('class="pill closed"') || html.includes("class='pill closed'"),
      `Expected closed pill:\n${html}`,
    );
  });

  it("contains the assignee '@alice'", () => {
    assert.ok(renderDetail(platformHealth).includes("@alice"));
  });
});

describe("renderDetail — clickable issue links", () => {
  it("emits data-repo / data-issue anchors when the track has a repo", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes('data-repo="your-org/myproject"'),
      `Expected data-repo attribute:\n${html}`,
    );
    assert.ok(
      html.includes('data-issue="487"'),
      `Expected data-issue="487" for the #487 row:\n${html}`,
    );
  });

  it("renders plain-text numbers (no anchor) when repo is null", () => {
    const noRepoTrack: Track = {
      ...platformHealth,
      repo: null as unknown as string,
    };
    const html = renderDetail(noRepoTrack);
    assert.ok(
      !html.includes("data-issue="),
      `Expected no data-issue anchors for a null-repo track:\n${html}`,
    );
    // The number itself should still render as plain text.
    assert.ok(html.includes("#487"), `Expected #487 to still render:\n${html}`);
  });
});

describe("renderDetail — blocker chips", () => {
  it("contains ⛔ blocker chip for #4821", () => {
    const html = renderDetail(platformHealth);
    assert.ok(html.includes("⛔"), `Expected ⛔ symbol:\n${html}`);
    assert.ok(html.includes("4821"), `Expected 4821 in blockers:\n${html}`);
  });

  it("includes title 'OAuth scopes' next to blocker #4821", () => {
    const html = renderDetail(platformHealth);
    assert.ok(html.includes("OAuth scopes"), `Expected OAuth scopes title:\n${html}`);
  });

  it("renders a free-text blocker as escaped prose, not '#<sentence>'", () => {
    const track: Track = {
      ...platformHealth,
      blockers: ["gated on the load-test result <urgent> & needs #5548"],
    };
    const html = renderDetail(track);
    // The prose shows as a chip…
    assert.ok(html.includes("gated on the load-test result"), html);
    // …but never as a bogus "#<sentence>" issue ref…
    assert.ok(!html.includes("#gated"), html);
    // …and its angle brackets / ampersand are HTML-escaped (no raw injection).
    assert.ok(!html.includes("<urgent>"), html);
    assert.ok(html.includes("&lt;urgent&gt;"), html);
  });
});

describe("renderDetail — next_up steps", () => {
  it("contains #487 in next-up", () => {
    const html = renderDetail(platformHealth);
    // next_up = [487, 1556] — both must appear in the steps section
    assert.ok(html.includes("487"), `Expected 487 in next_up:\n${html}`);
  });

  it("contains #1556 in next-up", () => {
    const html = renderDetail(platformHealth);
    assert.ok(html.includes("1556"), `Expected 1556 in next_up:\n${html}`);
  });

  it("steps are separated by →", () => {
    const html = renderDetail(platformHealth);
    assert.ok(html.includes("→"), `Expected → separator in steps:\n${html}`);
  });
});

describe("renderDetail — empty blockers / next_up branches", () => {
  it("empty blockers → renders 'None.'", () => {
    const html = renderDetail(emptyTrack);
    assert.ok(html.includes("None."), `Expected 'None.' for empty blockers:\n${html}`);
  });

  it("empty next_up → renders 'empty'", () => {
    const html = renderDetail(emptyTrack);
    assert.ok(html.includes("empty"), `Expected 'empty' for empty next_up:\n${html}`);
  });
});

describe("renderDetail — depends_on (#102)", () => {
  it("renders depends_on chips with same-repo composite track keys", () => {
    const html = renderDetail(platformHealth);
    // platformHealth depends_on: ["idea-mode", "org-sharing"]
    assert.ok(
      html.includes("idea-mode"),
      `Expected 'idea-mode' depends_on chip:\n${html}`,
    );
    assert.ok(
      html.includes("org-sharing"),
      `Expected 'org-sharing' depends_on chip:\n${html}`,
    );
    // Chips navigate with the selected track's repo qualifier, not a globally
    // ambiguous display name (#430).
    assert.ok(
      html.includes('data-track-key="[&quot;your-org/myproject&quot;,&quot;idea-mode&quot;]"'),
      `Expected repo-qualified key on idea-mode chip:\n${html}`,
    );
    assert.ok(
      html.includes('data-track-key="[&quot;your-org/myproject&quot;,&quot;org-sharing&quot;]"'),
      `Expected repo-qualified key on org-sharing chip:\n${html}`,
    );
    // Uses the depends-chip CSS class
    assert.ok(
      html.includes("depends-chip"),
      `Expected depends-chip class:\n${html}`,
    );
  });

  it("uses the config folder as the dependency qualifier when present", () => {
    const html = renderDetail({ ...platformHealth, folder: "my-local-key" });
    assert.ok(
      html.includes('data-track-key="[&quot;my-local-key&quot;,&quot;idea-mode&quot;]"'),
      `Expected folder-qualified dependency key:\n${html}`,
    );
  });

  it("empty depends_on → renders 'None.'", () => {
    const html = renderDetail(emptyTrack);
    assert.ok(
      html.includes("Depends on:"),
      `Expected 'Depends on:' heading even when empty:\n${html}`,
    );
    // The "None." text should appear in the depends-on section.
    // We check that "None." appears after "Depends on:".
    const dependsIdx = html.indexOf("Depends on:");
    const noneIdx = html.indexOf("None.", dependsIdx);
    assert.ok(
      noneIdx > dependsIdx,
      `Expected 'None.' after 'Depends on:' for empty depends_on:\n${html}`,
    );
  });
});

describe("renderDetail — HTML escaping", () => {
  it("raw '<script>' does NOT appear unescaped in output", () => {
    const html = renderDetail(xssTrack);
    assert.ok(
      !html.includes("<script>"),
      `Raw <script> found unescaped in:\n${html}`,
    );
  });

  it("'<script>' is escaped as '&lt;script&gt;'", () => {
    const html = renderDetail(xssTrack);
    assert.ok(
      html.includes("&lt;script&gt;"),
      `Expected &lt;script&gt; escaped form:\n${html}`,
    );
  });

  it("assignee '<b>evil</b>' is escaped", () => {
    const html = renderDetail(xssTrack);
    // Raw <b>evil</b> should not appear as-is (it would be rendered as bold)
    // The escaped form &lt;b&gt;evil&lt;/b&gt; should appear instead
    assert.ok(
      !html.includes("<b>evil</b>"),
      `Raw <b>evil</b> should be escaped:\n${html}`,
    );
    assert.ok(
      html.includes("&lt;b&gt;"),
      `Expected escaped &lt;b&gt; for evil assignee:\n${html}`,
    );
  });

  it("escapes a crafted issue.state in the attribute position", () => {
    // The `state` type is "open"|"closed", but adversarial export JSON can supply
    // anything at runtime. Cast to bypass the compile-time guard.
    const attackTrack: Track = {
      ...emptyTrack,
      issues: [
        {
          number: 1,
          title: "ok",
          state: 'open" onmouseover="x' as unknown as "open",
          assignee: "@x",
          milestone: null,
          in_progress: false,
          in_progress_label: false,
          blocked_by: [],
          blocking: [],
        },
      ],
    };
    const html = renderDetail(attackTrack);
    assert.ok(
      !html.includes('onmouseover="x"'),
      `Crafted state broke out of the attribute (live onmouseover):\n${html}`,
    );
    assert.ok(
      html.includes("&quot;"),
      `Expected the crafted double-quote escaped to &quot;:\n${html}`,
    );
  });
});

describe("renderDetail — milestone bands", () => {
  it("renders milestone band headers when multiple milestone groups exist", () => {
    const html = renderDetail(platformHealth);
    // platformHealth has issues in M1 and null milestones → 2 groups → bands
    assert.ok(
      html.includes("milestone-band-header"),
      `Expected milestone-band-header for multi-milestone track:\n${html}`,
    );
  });

  it("active milestone band (M1) is expanded (no 'collapsed' class)", () => {
    const html = renderDetail(platformHealth);
    // The FIRST tbody.milestone-band should not have 'collapsed'
    const firstBand = html.match(/<tbody class="milestone-band[^"]*"[^>]*>/);
    assert.ok(firstBand !== null, "Expected at least one milestone-band tbody");
    assert.ok(
      !firstBand![0].includes("collapsed"),
      `First band should not be collapsed:\n${firstBand![0]}`,
    );
  });

  it("non-active milestone band is collapsed", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes("collapsed"),
      `Expected a 'collapsed' class on at least one band:\n${html}`,
    );
  });

  it("renders the milestone label (M1) in the band header", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes("<b>M1</b>"),
      `Expected M1 label in band header:\n${html}`,
    );
  });

  it("renders 'No milestone' for the null-milestone band", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes("<b>No milestone</b>"),
      `Expected No milestone label:\n${html}`,
    );
  });

  it("renders the issue count in the band header", () => {
    const html = renderDetail(platformHealth);
    // M1 has 2 issues (#487, #1556) → (2)
    assert.ok(
      html.includes("(2)"),
      `Expected issue count (2) for M1 band:\n${html}`,
    );
  });

  it("single milestone group renders flat (no bands)", () => {
    const singleMsTrack: Track = {
      ...emptyTrack,
      issues: [
        { number: 1, title: "one", state: "open", assignee: "@x", milestone: "v1", in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
        { number: 2, title: "two", state: "open", assignee: "@y", milestone: "v1", in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
      ],
      rollup: { open: 2, closed: 0 },
    };
    const html = renderDetail(singleMsTrack);
    assert.ok(
      !html.includes("milestone-band-header"),
      `Single-milestone track should render flat (no bands):\n${html}`,
    );
  });

  it("all-null milestone track renders flat (no bands)", () => {
    const allNullTrack: Track = {
      ...emptyTrack,
      issues: [
        { number: 1, title: "one", state: "open", assignee: "@x", milestone: null, in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
        { number: 2, title: "two", state: "open", assignee: "@y", milestone: null, in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
      ],
      rollup: { open: 2, closed: 0 },
    };
    const html = renderDetail(allNullTrack);
    assert.ok(
      !html.includes("milestone-band-header"),
      `All-null-milestone track should render flat:\n${html}`,
    );
  });

  it("issues within each band are in number order", () => {
    // Create a track with multiple milestones to verify number-sort within groups
    const multiTrack: Track = {
      ...emptyTrack,
      milestone_alignment: "v1",
      issues: [
        { number: 30, title: "c", state: "open", assignee: "@x", milestone: "v2",  in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
        { number: 10, title: "a", state: "open", assignee: "@x", milestone: "v1",  in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
        { number: 20, title: "b", state: "open", assignee: "@x", milestone: "v1",  in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
        { number: 40, title: "d", state: "open", assignee: "@x", milestone: null,  in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
      ],
      rollup: { open: 4, closed: 0 },
    };
    const html = renderDetail(multiTrack);
    // v1 band (#10, #20) should appear before v2 #30 before null #40
    const idx10 = html.indexOf("#10");
    const idx20 = html.indexOf("#20");
    const idx30 = html.indexOf("#30");
    const idx40 = html.indexOf("#40");
    assert.ok(idx10 < idx20, "#10 should appear before #20 within v1 band");
    assert.ok(idx20 < idx30, "v1 band should appear before v2 band");
    assert.ok(idx30 < idx40, "v2 band should appear before null-milestone band");
  });

  it("active milestone band comes first even when alphabetically last", () => {
    // milestone_alignment is the alphabetically-LAST label here, so an
    // alphabetical sort would wrongly put v0.4.0 first. Active-milestone-first
    // ordering must surface v2.0.0 (the track's alignment) before v0.4.0.
    const futureFocusedTrack: Track = {
      ...emptyTrack,
      milestone_alignment: "v2.0.0",
      issues: [
        { number: 10, title: "near", state: "open", assignee: "@x", milestone: "v0.4.0", in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
        { number: 20, title: "far", state: "open", assignee: "@x", milestone: "v2.0.0", in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
        { number: 30, title: "someday", state: "open", assignee: "@x", milestone: null,  in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
      ],
      rollup: { open: 3, closed: 0 },
    };
    const html = renderDetail(futureFocusedTrack);
    const idxActive = html.indexOf("<b>v2.0.0</b>");
    const idxOther = html.indexOf("<b>v0.4.0</b>");
    const idxNull = html.indexOf("<b>No milestone</b>");
    assert.ok(idxActive !== -1 && idxOther !== -1, "both milestone bands should render");
    assert.ok(idxActive < idxOther, "active milestone (v2.0.0) band must precede v0.4.0 band");
    assert.ok(idxOther < idxNull, "no-milestone band stays last");
    // The active band is the first one → expanded (not collapsed).
    const firstBand = html.match(/<tbody class="milestone-band[^"]*"[^>]*>/);
    assert.ok(firstBand !== null && !firstBand[0].includes("collapsed"),
      "active milestone band should be the expanded first band");
  });
});

// ---------------------------------------------------------------------------
// Issue cap tests (#169)
// ---------------------------------------------------------------------------

describe("renderDetail — issue cap", () => {
  /** Build a track with `n` issues numbered 1..n, all open, no milestone. */
  function makeBigTrack(n: number): Track {
    const issues: Issue[] = [];
    for (let i = 1; i <= n; i++) {
      issues.push({
        number: i,
        title: `Issue ${i}`,
        state: "open",
        assignee: "@dev",
        milestone: null,
        in_progress: false,
        in_progress_label: false,
        blocked_by: [],
        blocking: [],
      });
    }
    return makeTrack({
      name: "big-track",
      repo: "org/repo",
      tier: "private",
      status: "active",
      launch_priority: null,
      milestone_alignment: null,
      visibility: null,
      blockers: [],
      next_up: [],
      depends_on: [],
      rollup: { open: n, closed: 0 },
      issues,
    });
  }

  it("renders every issue row", () => {
    const track = makeBigTrack(30);
    const html = renderDetail(track);
    // All 30 issues should be in the visible table
    assert.ok(html.includes("#1"), "missing #1");
    assert.ok(html.includes("#30"), "missing #30");
    // The Show all button stays hidden until the page script needs it.
    assert.ok(html.includes('<tbody class="issue-cap-band" hidden>'));
  });

  it("caps at 50 with collapsible overflow for flat table", () => {
    const track = makeBigTrack(75);
    const html = renderDetail(track);
    const [group, cap] = html.split('<tbody class="issue-cap-band" hidden>');
    assert.equal(group.split('class="issue-row"').length - 1, 75, "every row stays in the group");
    assert.ok(cap.includes("issue-cap-toggle") && !cap.split("</tbody>")[0].includes("issue-row"));
    // Overflow stays inside the issues table — no invalid nested <table>/<details> (#232)
    assert.ok(!html.includes("<details>") && !html.includes("<table>"));
  });

  it("keeps every row inside its own milestone group (#598)", () => {
    // 3 milestones × 20 issues = 60 total, cap at 50 → 10 in overflow
    const issues: Issue[] = [];
    for (let i = 1; i <= 60; i++) {
      const ms = i <= 20 ? "v1" : i <= 40 ? "v2" : null;
      issues.push({
        number: i,
        title: `Issue ${i}`,
        state: "open",
        assignee: "@dev",
        milestone: ms,
        in_progress: false,
        in_progress_label: false,
        blocked_by: [],
        blocking: [],
      });
    }
    const track: Track = makeTrack({
      name: "multi-ms-big",
      repo: "org/repo",
      tier: "private",
      status: "active",
      launch_priority: null,
      milestone_alignment: "v1",
      visibility: null,
      blockers: [],
      next_up: [],
      depends_on: [],
      rollup: { open: 60, closed: 0 },
      issues,
    });

    const html = renderDetail(track);
    const groups = html.split('<tbody class="issue-cap-band"')[0].split('<tbody class="milestone-band').slice(1);
    assert.deepEqual(groups.map(g => g.split('class="issue-row"').length - 1), [20, 20, 20]);
    assert.deepEqual(groups.map(g => g.match(/data-group="(\d+)"/)?.[1]), ["0", "1", "2"]);
  });

  it("milestone-band header spans all 5 columns (no colspan=4 regression)", () => {
    // Multi-milestone track renders bands; the header must span every column,
    // including the move column, so it never leaves a ragged cell. (#232)
    const html = renderDetail(platformHealth);
    assert.ok(html.includes('colspan="5"'), "band header should span 5 columns");
    assert.ok(!html.includes('colspan="4"'), "stale colspan=4 must be gone");
  });

  it("caps referenced issues at 50 with a collapsible overflow toggle (#458)", () => {
    // Regression test: the references table used to silently .slice(0, CAP)
    // with no toggle, so "Referenced issues (N)" and the visible row count
    // silently diverged with no way to reveal the rest.
    const references: Issue[] = [];
    for (let i = 1; i <= 60; i++) {
      references.push({
        number: i,
        title: `Ref ${i}`,
        state: "open",
        assignee: "@dev",
        milestone: null,
        in_progress: false,
        in_progress_label: false,
        blocked_by: [],
        blocking: [],
      });
    }
    const track: Track = makeTrack({
      name: "with-refs",
      repo: "org/repo",
      tier: "private",
      status: "active",
      launch_priority: null,
      milestone_alignment: null,
      visibility: null,
      blockers: [],
      next_up: [],
      depends_on: [],
      rollup: { open: 0, closed: 0 },
      issues: [],
      reference_rollup: { open: 60, closed: 0 },
      references,
    });

    const html = renderDetail(track);
    assert.ok(html.includes("Referenced issues (60)"), "missing reference heading count");
    assert.ok(html.includes("#1"), "missing first reference row");
    assert.equal(html.split('class="issue-row"').length - 1, 60, "every reference row is rendered");
    assert.ok(html.includes("issue-cap-toggle"), "missing cap toggle for references");
    // References table has 4 columns (no Actions/move column) — the toggle's
    // colspan must match, not reuse the owned-issues table's 5.
    const refTableStart = html.indexOf('<caption class="sr-only">Referenced issues');
    const refTableHtml = html.slice(refTableStart);
    assert.ok(refTableHtml.includes('colspan="4"'), "reference cap toggle should span 4 columns");
  });
});

// ---------------------------------------------------------------------------
// Table accessibility (#232)
// ---------------------------------------------------------------------------

describe("renderDetail — table accessibility", () => {
  it("marks every header cell with scope=col", () => {
    const html = renderDetail(platformHealth);
    // 5 columns → 5 scoped headers (Num, Title, State, Assignee, Move)
    const scoped = html.match(/<th scope="col"[ >]/g) ?? [];
    assert.equal(scoped.length, 5, `expected 5 scoped <th>, got ${scoped.length}:\n${html}`);
    // No unscoped header cells leak through.
    assert.ok(!html.includes("<th>"), "found an unscoped <th>");
  });

  it("gives the table a caption naming the track", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes('<caption class="sr-only">Owned issues in platform-health</caption>'),
      `expected an sr-only caption naming the track:\n${html}`,
    );
  });

  it("labels the actions column header for screen readers", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes('<span class="sr-only">Actions</span>'),
      `expected an sr-only 'Actions' label on the actions column header:\n${html}`,
    );
  });

  it("escapes the track name in the caption", () => {
    const evilNameTrack: Track = {
      ...emptyTrack,
      name: '<img src=x onerror=alert(1)>',
    };
    const html = renderDetail(evilNameTrack);
    assert.ok(!html.includes("<img src=x"), `caption must escape the track name:\n${html}`);
    assert.ok(html.includes("&lt;img"), "expected the track name escaped in the caption");
  });

  it("gives each move button an aria-label naming the issue (#214)", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes('aria-label="Move issue #487 to another track"'),
      `move button missing an issue-specific aria-label:\n${html}`,
    );
  });
});

describe("renderDetail — milestone band filter + keyboard toggle (#218/#248)", () => {
  it("renders an explicit filter control (separate from the name) with data-milestone + aria-label", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes('<button class="milestone-filter-btn" data-milestone="M1" title="Filter the view to M1" aria-label="Filter the view to M1">filter</button>'),
      `expected a distinct, aria-labelled filter button for M1:\n${html}`,
    );
  });

  it("the milestone name is inside the collapse button, not the filter control (#248)", () => {
    const html = renderDetail(platformHealth);
    // The name + count live in the toggle button so clicking the header strip
    // collapses (the dominant expectation); filtering is the separate control.
    assert.ok(
      /<button class="milestone-toggle-btn"[^>]*>\s*<span class="milestone-toggle" aria-hidden="true">▸<\/span> <b>M1<\/b>/.test(html),
      `milestone name should sit inside the collapse button:\n${html}`,
    );
  });

  it("the 'No milestone' band is plain text, not a filter target (no lens for it)", () => {
    const html = renderDetail(platformHealth);
    assert.ok(html.includes("<b>No milestone</b>"), "No-milestone heading should still render");
    assert.ok(
      !html.includes('data-milestone="No milestone"'),
      "the no-milestone group must not be a filter target",
    );
  });

  it("the collapse toggle is a keyboard-operable button with aria-expanded", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes('class="milestone-toggle-btn" aria-expanded="true"'),
      "the first (active) band's toggle should be expanded",
    );
    assert.ok(html.includes('aria-expanded="false"'), "a later band's toggle should be collapsed");
  });
});

describe("renderDetail — depends-chip + issue-cap a11y (#244)", () => {
  it("depends-on chips are keyboard-operable buttons", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes('<button type="button" class="depends-chip" data-track-key="[&quot;your-org/myproject&quot;,&quot;idea-mode&quot;]"'),
      `depends-chip should be a <button>:\n${html}`,
    );
  });

  it("the issue-cap 'Show all' toggle carries aria-expanded", () => {
    const issues: Issue[] = [];
    for (let i = 1; i <= 75; i++) {
      issues.push({ number: i, title: `Issue ${i}`, state: "open", assignee: "@dev", milestone: null, in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] });
    }
    const big: Track = {
      ...emptyTrack, name: "big", repo: "org/repo", rollup: { open: 75, closed: 0 }, issues,
    };
    const html = renderDetail(big);
    assert.ok(
      html.includes('class="issue-cap-toggle" aria-expanded="false"'),
      `issue-cap toggle should have aria-expanded:\n${html}`,
    );
  });
});

// ---------------------------------------------------------------------------
// Tests: plan section (#285)
// ---------------------------------------------------------------------------

describe("renderPlanSection", () => {
  it("shows 'None linked' when the track declares no plan", () => {
    assert.ok(renderPlanSection(null).includes("None linked"));
    assert.ok(renderPlanSection(undefined).includes("None linked"));
  });

  it("renders a clickable badge for a resolved plan", () => {
    const html = renderPlanSection({
      rel: "docs/superpowers/plans/idea-mode-ui.md", resolved: true,
      verdict: "shipped", glyph: "✅", files_present: 9, files_declared: 9,
      checkboxes_done: 0, checkboxes_total: 24, lie_gap: false, stalled: false,
      override: "shipped",
    });
    assert.ok(html.includes('class="plan-open"'), html);
    assert.ok(html.includes("✅ shipped"), html);
    assert.ok(html.includes("9/9 files"), html);
    assert.ok(html.includes("0/24 phases"), html);
    assert.ok(html.includes("✋ confirmed"), html);   // override marker
    assert.ok(html.includes("idea-mode-ui.md"), html);
  });

  it("shows the lie-gap marker when unconfirmed", () => {
    const html = renderPlanSection({
      rel: "p.md", resolved: true, verdict: "shipped", glyph: "✅",
      files_present: 9, files_declared: 9, checkboxes_done: 0, checkboxes_total: 24,
      lie_gap: true, stalled: false, override: null,
    });
    assert.ok(html.includes("⚠ lie-gap"), html);
    assert.ok(!html.includes("✋ confirmed"), html);
  });

  it("renders a non-clickable not-found note for an unresolved link", () => {
    const html = renderPlanSection({ rel: "docs/plans/gone.md", resolved: false });
    assert.ok(!html.includes('class="plan-open"'), html);  // nothing to open
    assert.ok(html.includes("not found"), html);
    assert.ok(html.includes("gone.md"), html);
  });

  it("escapes the plan path", () => {
    const html = renderPlanSection({ rel: "docs/<script>.md", resolved: false });
    assert.ok(!html.includes("<script>"), html);
  });
});

describe("renderDetail — close-on-GitHub button (#305)", () => {
  it("renders a close button for an OPEN issue in a repo'd track", () => {
    const html = renderDetail(platformHealth);   // #487 is open
    assert.ok(html.includes('class="close-issue-btn" data-close="487"'), html);
  });
  it("does not render a close button for a CLOSED issue", () => {
    // #2196 RLS audit is closed → no close affordance
    const html = renderDetail(platformHealth);
    assert.ok(!html.includes('data-close="2196"'), html);
  });
  it("no close button when the track has no repo", () => {
    const noRepo: Track = { ...platformHealth, repo: null as unknown as string };
    assert.ok(!renderDetail(noRepo).includes("close-issue-btn"));
  });
});

describe("renderDetail — progress bar (#220)", () => {
  it("renders a labelled role=progressbar for a non-empty track", () => {
    const html = renderDetail(platformHealth);   // rollup 12 open / 8 closed → 20 total, 40%
    assert.ok(html.includes('role="progressbar"'), html);
    assert.ok(html.includes('aria-valuenow="8"') && html.includes('aria-valuemax="20"'), html);
    assert.ok(html.includes('aria-label="8 of 20 owned issues closed (40%)"'), html);
    assert.ok(html.includes("width:40%"), html);
  });
  it("omits the bar for an empty track (no divide-by-zero)", () => {
    assert.ok(!renderDetail(emptyTrack).includes("progressbar"));
  });
});

// ---------------------------------------------------------------------------
// In-progress badge (#271)
// ---------------------------------------------------------------------------

describe("renderDetail — in-progress badge (#271)", () => {
  it("renders an in-progress badge on a flagged issue", () => {
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      issues: [
        { number: 271, title: "hot issue", state: "open", assignee: "@alice", milestone: null, in_progress: true, in_progress_label: false, blocked_by: [], blocking: [] },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    assert.ok(html.includes("in-progress"), html);
    assert.ok(html.includes('data-issue="271"'), html);
  });

  it("omits the badge when not in progress", () => {
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      issues: [
        { number: 9, title: "quiet issue", state: "open", assignee: "@bob", milestone: null, in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    // The in-progress STATE PILL must not appear (the toggle button is present,
    // but its title/aria-label say "Mark in-progress", not the badge class).
    assert.ok(!html.includes('class="pill in-progress"'), `in-progress pill must be absent:\n${html}`);
  });
});

// ---------------------------------------------------------------------------
// In-progress toggle button (#271 B4)
// ---------------------------------------------------------------------------

describe("renderDetail — in-progress toggle button (#271 B4)", () => {
  it("renders a toggle button with data-inprogress for an open issue in a repo'd track", () => {
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      issues: [
        { number: 271, title: "hot issue", state: "open", assignee: "@alice", milestone: null, in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    assert.ok(html.includes('data-inprogress="271"'), `expected data-inprogress="271" in:\n${html}`);
  });

  it("toggle button sets data-clear=0 when issue is not in-progress", () => {
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      issues: [
        { number: 271, title: "hot issue", state: "open", assignee: "@alice", milestone: null, in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    assert.ok(html.includes('data-clear="0"'), `expected data-clear="0" in:\n${html}`);
  });

  it("toggle button sets data-clear=1 when issue has the in-progress label", () => {
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      issues: [
        { number: 271, title: "hot issue", state: "open", assignee: "@alice", milestone: null, in_progress: true, in_progress_label: true, blocked_by: [], blocking: [] },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    assert.ok(html.includes('data-clear="1"'), `expected data-clear="1" in:\n${html}`);
  });

  it("does not render a toggle button when the track has no repo", () => {
    const noRepo: Track = { ...emptyTrack, repo: null as unknown as string, issues: [
      { number: 5, title: "no-repo issue", state: "open", assignee: "@x", milestone: null, in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] },
    ], rollup: { open: 1, closed: 0 } };
    const html = renderDetail(noRepo);
    assert.ok(!html.includes("data-inprogress"), `expected no toggle button for no-repo track:\n${html}`);
  });

  it("the toggle button and the in-progress badge coexist for an in-progress issue", () => {
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      issues: [
        { number: 271, title: "hot issue", state: "open", assignee: "@alice", milestone: null, in_progress: true, in_progress_label: true, blocked_by: [], blocking: [] },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    // Badge is present
    assert.ok(html.includes('class="pill in-progress"'), `expected in-progress badge:\n${html}`);
    // Toggle button is also present
    assert.ok(html.includes('data-inprogress="271"'), `expected toggle button:\n${html}`);
  });

  it("hot-branch-only issue: badge lit (in_progress=true) but toggle shows Mark (in_progress_label=false)", () => {
    // The bug: before this fix the toggle drove off in_progress (the union), so a
    // hot-branch-only issue showed "Clear" — clicking it removed an absent label
    // while the badge stayed lit.  After the fix, toggle drives off in_progress_label.
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      issues: [
        { number: 42, title: "branch-only", state: "open", assignee: "@dev", milestone: null,
          in_progress: true, in_progress_label: false, blocked_by: [], blocking: [] },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    // Badge fires from the union signal (in_progress=true)
    assert.ok(html.includes('class="pill in-progress"'), `badge must be lit for hot-branch-only:\n${html}`);
    // Toggle uses label signal (in_progress_label=false) → data-clear="0" → "Mark"
    assert.ok(html.includes('data-clear="0"'), `toggle must say Mark (data-clear="0") for label-absent issue:\n${html}`);
    assert.ok(html.includes('title="Mark in-progress"'), `toggle title must be "Mark in-progress":\n${html}`);
  });

  it("label-only issue: badge lit (in_progress=true) and toggle shows Clear (in_progress_label=true)", () => {
    // Label present but no hot branch: both union and label signals agree.
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      issues: [
        { number: 43, title: "label-only", state: "open", assignee: "@dev", milestone: null,
          in_progress: true, in_progress_label: true, blocked_by: [], blocking: [] },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    assert.ok(html.includes('class="pill in-progress"'), `badge must be lit for label-only issue:\n${html}`);
    assert.ok(html.includes('data-clear="1"'), `toggle must say Clear (data-clear="1") for label-present issue:\n${html}`);
    assert.ok(html.includes('title="Clear in-progress"'), `toggle title must be "Clear in-progress":\n${html}`);
  });
});

// ---------------------------------------------------------------------------
// Dep disclosure button + chips (#257 B3)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Next-up preset indicator (#326)
// ---------------------------------------------------------------------------

describe("renderDetail — next_up_preset indicator (#326)", () => {
  const presetTrack: Track = {
    ...emptyTrack,
    next_up_preset: "priority-driven",
  };

  it("renders the preset row when showNextUpPreset=true and next_up_preset is set", () => {
    const html = renderDetail(presetTrack, { showNextUpPreset: true });
    assert.ok(
      html.includes("Next-up order:"),
      `expected 'Next-up order:' heading:\n${html}`,
    );
    assert.ok(
      html.includes("priority-driven"),
      `expected preset name 'priority-driven':\n${html}`,
    );
  });

  it("does NOT render the preset row when showNextUpPreset=false", () => {
    const html = renderDetail(presetTrack, { showNextUpPreset: false });
    assert.ok(
      !html.includes("Next-up order:"),
      `preset row must be hidden when showNextUpPreset=false:\n${html}`,
    );
  });

  it("does NOT render the preset row when next_up_preset is absent (older CLI)", () => {
    const html = renderDetail(emptyTrack, { showNextUpPreset: true });
    assert.ok(
      !html.includes("Next-up order:"),
      `preset row must be hidden when next_up_preset is absent:\n${html}`,
    );
  });

  it("does NOT render the preset row when opts is omitted (default: hidden)", () => {
    const html = renderDetail(presetTrack);
    assert.ok(
      !html.includes("Next-up order:"),
      `preset row must be hidden when opts is omitted:\n${html}`,
    );
  });

  it("HTML-escapes the preset name in the preset row", () => {
    const evilPresetTrack: Track = {
      ...emptyTrack,
      next_up_preset: '<script>alert("xss")</script>',
    };
    const html = renderDetail(evilPresetTrack, { showNextUpPreset: true });
    assert.ok(
      !html.includes("<script>"),
      `raw <script> must not appear in preset row:\n${html}`,
    );
    assert.ok(
      html.includes("&lt;script&gt;"),
      `preset name must be HTML-escaped:\n${html}`,
    );
  });

  it("renders 'flow' preset correctly", () => {
    const flowTrack: Track = { ...emptyTrack, next_up_preset: "flow" };
    const html = renderDetail(flowTrack, { showNextUpPreset: true });
    assert.ok(html.includes("flow"), `expected 'flow' preset name:\n${html}`);
    assert.ok(html.includes("Next-up order:"), `expected heading:\n${html}`);
  });

  it("renders 'backlog' preset correctly", () => {
    const backlogTrack: Track = { ...emptyTrack, next_up_preset: "backlog" };
    const html = renderDetail(backlogTrack, { showNextUpPreset: true });
    assert.ok(html.includes("backlog"), `expected 'backlog' preset name:\n${html}`);
  });

  it("preset row appears inside a 'next-up-preset' div", () => {
    const html = renderDetail(presetTrack, { showNextUpPreset: true });
    assert.ok(
      html.includes('class="next-up-preset"'),
      `expected next-up-preset div class:\n${html}`,
    );
  });
});

// ---------------------------------------------------------------------------
// Next-up auto indicator (#338)
// ---------------------------------------------------------------------------

describe("renderDetail — next_up_auto indicator (#338)", () => {
  const autoTrack: Track = {
    ...emptyTrack,
    next_up_preset: "flow",
    next_up_auto: true,
  };

  const manualTrack: Track = {
    ...emptyTrack,
    next_up_preset: "priority-driven",
    next_up_auto: false,
  };

  it("renders '· auto' suffix when next_up_auto=true and showNextUpPreset=true", () => {
    const html = renderDetail(autoTrack, { showNextUpPreset: true });
    assert.ok(
      html.includes("· auto"),
      `expected '· auto' suffix in preset row:\n${html}`,
    );
    assert.ok(
      html.includes("flow"),
      `expected preset name 'flow':\n${html}`,
    );
  });

  it("does NOT render '· auto' suffix when next_up_auto=false", () => {
    const html = renderDetail(manualTrack, { showNextUpPreset: true });
    assert.ok(
      !html.includes("· auto"),
      `'· auto' suffix must not appear when next_up_auto=false:\n${html}`,
    );
    assert.ok(
      html.includes("priority-driven"),
      `expected preset name 'priority-driven':\n${html}`,
    );
  });

  it("does NOT render '· auto' suffix when next_up_auto is absent (older CLI)", () => {
    const noAutoTrack: Track = { ...emptyTrack, next_up_preset: "flow" };
    const html = renderDetail(noAutoTrack, { showNextUpPreset: true });
    assert.ok(
      !html.includes("· auto"),
      `'· auto' suffix must not appear when next_up_auto is absent:\n${html}`,
    );
  });

  it("does NOT render the preset row at all when showNextUpPreset=false (auto has no effect)", () => {
    const html = renderDetail(autoTrack, { showNextUpPreset: false });
    assert.ok(
      !html.includes("Next-up order:"),
      `preset row must be hidden when showNextUpPreset=false:\n${html}`,
    );
  });

  it("'· auto' suffix is plain text — no HTML entities needed", () => {
    const html = renderDetail(autoTrack, { showNextUpPreset: true });
    // The suffix uses a literal · (middle dot) — not an entity. Verify the
    // rendered text contains it directly so it displays correctly.
    assert.ok(
      html.includes("· auto"),
      `expected literal '· auto' in rendered HTML:\n${html}`,
    );
  });
});

describe("renderDetail — dep disclosure button (#257)", () => {
  it("an issue with blocked_by renders dep-toggle-btn carrying data-depissue and a dep-detail-row", () => {
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      issues: [
        {
          number: 100,
          title: "blocked issue",
          state: "open",
          assignee: "@alice",
          milestone: null,
          in_progress: false,
          in_progress_label: false,
          blocked_by: [{ number: 200, repo: "your-org/myproject", title: "upstream thing" }],
          blocking: [],
        },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    // Disclosure button in title cell
    assert.ok(
      html.includes('class="dep-toggle-btn" data-depissue="100"'),
      `expected dep-toggle-btn with data-depissue="100":\n${html}`,
    );
    // Sub-row present
    assert.ok(
      html.includes('class="dep-detail-row" data-depissue="100"'),
      `expected dep-detail-row with data-depissue="100":\n${html}`,
    );
    // Chip content: blocked by
    assert.ok(html.includes("blocked by"), `expected "blocked by" label:\n${html}`);
    // Dep link for #200
    assert.ok(
      html.includes('data-issue="200"'),
      `expected dep link with data-issue="200":\n${html}`,
    );
  });

  it("same-repo blocked_by dep in track.blockers is deduped (not rendered as dep chip)", () => {
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      blockers: [300],
      issues: [
        {
          number: 101,
          title: "issue with blocked-by that is already a manual blocker",
          state: "open",
          assignee: "@bob",
          milestone: null,
          in_progress: false,
          in_progress_label: false,
          // #300 is same-repo AND in track.blockers → deduped
          blocked_by: [{ number: 300, repo: "your-org/myproject", title: "manual blocker" }],
          blocking: [],
        },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    // The dep-toggle-btn should NOT appear (no remaining deps after dedupe, no blocking)
    assert.ok(
      !html.includes('data-depissue="101"'),
      `dep-toggle-btn must not appear when all blocked_by are deduped:\n${html}`,
    );
    // The manual ⛔ blocker chip still renders (blockers section)
    assert.ok(html.includes("⛔"), `manual blocker chip must still render:\n${html}`);
  });

  it("a STRING-form blocker (\"#300\") still dedupes its same-repo blocked_by dep", () => {
    // Regression: `blockers.includes(dep.number)` compared 300 (number) against
    // "#300" (string) → false → the dep double-rendered. Must resolve refs first.
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      blockers: ["#300"],
      issues: [
        {
          number: 101,
          title: "blocked-by already a manual (string-form) blocker",
          state: "open",
          assignee: "@bob",
          milestone: null,
          in_progress: false,
          in_progress_label: false,
          blocked_by: [{ number: 300, repo: "your-org/myproject", title: "manual blocker" }],
          blocking: [],
        },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    assert.ok(
      !html.includes('data-depissue="101"'),
      `string-form blocker must dedupe its same-repo blocked_by dep:\n${html}`,
    );
  });

  it("cross-repo blocked_by dep with same number as a manual blocker is NOT deduped (kept)", () => {
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      blockers: [300],
      issues: [
        {
          number: 102,
          title: "cross-repo blocked-by",
          state: "open",
          assignee: "@carol",
          milestone: null,
          in_progress: false,
          in_progress_label: false,
          // #300 is in track.blockers but it's from a DIFFERENT repo → keep it
          blocked_by: [{ number: 300, repo: "other-org/otherrepo", title: "cross-repo dep" }],
          blocking: [],
        },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    // dep-toggle-btn should render (cross-repo dep kept)
    assert.ok(
      html.includes('data-depissue="102"'),
      `dep-toggle-btn must appear when cross-repo dep is present:\n${html}`,
    );
    // The dep link for cross-repo #300 should render with owner/repo#N label form
    assert.ok(
      html.includes("other-org/otherrepo#300"),
      `expected cross-repo link label "other-org/otherrepo#300":\n${html}`,
    );
    assert.ok(
      html.includes('data-repo="other-org/otherrepo"'),
      `expected data-repo="other-org/otherrepo" on the dep link:\n${html}`,
    );
  });

  it("cross-repo dep renders owner/repo#N link label", () => {
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      issues: [
        {
          number: 103,
          title: "cross-repo issue",
          state: "open",
          assignee: "@dave",
          milestone: null,
          in_progress: false,
          in_progress_label: false,
          blocked_by: [{ number: 42, repo: "external-org/externalrepo", title: "ext dep" }],
          blocking: [],
        },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    assert.ok(
      html.includes("external-org/externalrepo#42"),
      `cross-repo dep must render as "owner/repo#N":\n${html}`,
    );
  });

  it("an issue with no blocked_by and no blocking renders NO dep-toggle-btn and NO dep-detail-row", () => {
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      issues: [
        {
          number: 104,
          title: "plain issue",
          state: "open",
          assignee: "@eve",
          milestone: null,
          in_progress: false,
          in_progress_label: false,
          blocked_by: [],
          blocking: [],
        },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    assert.ok(
      !html.includes("dep-toggle-btn"),
      `no dep-toggle-btn expected for plain issue:\n${html}`,
    );
    assert.ok(
      !html.includes("dep-detail-row"),
      `no dep-detail-row expected for plain issue:\n${html}`,
    );
  });

  it("a blocking edge renders the ⇒ blocking chip with dep link", () => {
    const track: Track = {
      ...emptyTrack,
      repo: "your-org/myproject",
      issues: [
        {
          number: 105,
          title: "blocking issue",
          state: "open",
          assignee: "@frank",
          milestone: null,
          in_progress: false,
          in_progress_label: false,
          blocked_by: [],
          blocking: [{ number: 500, repo: "your-org/myproject", title: "downstream issue" }],
        },
      ],
      rollup: { open: 1, closed: 0 },
    };
    const html = renderDetail(track);
    // Disclosure button
    assert.ok(
      html.includes('data-depissue="105"'),
      `expected dep-toggle-btn for issue with blocking edge:\n${html}`,
    );
    // The dep-detail-row exists
    assert.ok(
      html.includes('class="dep-detail-row" data-depissue="105"'),
      `expected dep-detail-row for blocking issue:\n${html}`,
    );
    // blocking chip content
    assert.ok(html.includes("blocking"), `expected "blocking" label:\n${html}`);
    // Dep link for #500
    assert.ok(
      html.includes('data-issue="500"'),
      `expected blocking dep link with data-issue="500":\n${html}`,
    );
  });
});

// ---------------------------------------------------------------------------
// Tests: Set Next-Up button in the next-up section
// ---------------------------------------------------------------------------

describe("renderDetail — Set Next-Up button", () => {
  it("renders the work-plan-set-next button in the next-up section", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes('id="work-plan-set-next"'),
      `Expected work-plan-set-next button id in:\n${html.slice(0, 1000)}`,
    );
  });

  it("button label is 'Set Next-Up'", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes("Set Next-Up"),
      `Expected 'Set Next-Up' label in:\n${html.slice(0, 1000)}`,
    );
  });

  it("button has aria-label for screen readers", () => {
    const html = renderDetail(platformHealth);
    assert.ok(
      html.includes("Set which issues are next up for this track"),
      `Expected aria-label / title on Set Next-Up button:\n${html.slice(0, 1000)}`,
    );
  });

  it("button renders even for tracks with empty next_up", () => {
    const html = renderDetail(emptyTrack);
    assert.ok(
      html.includes('id="work-plan-set-next"'),
      `Expected work-plan-set-next button even on empty next_up:\n${html.slice(0, 1000)}`,
    );
  });

  it("button appears inside the next-up section div", () => {
    const html = renderDetail(platformHealth);
    const nextUpStart = html.indexOf('class="next-up"');
    assert.ok(nextUpStart !== -1, "Expected .next-up section");
    const nextUpEnd = html.indexOf("</div>", nextUpStart);
    const section = html.slice(nextUpStart, nextUpEnd);
    assert.ok(
      section.includes('id="work-plan-set-next"'),
      `Expected Set Next-Up button inside .next-up section:\n${section}`,
    );
  });
});

describe("renderDetail — activity line (#428)", () => {
  const NOW = new Date(2026, 9, 5, 12, 0).getTime();

  it("shows a human-readable age and the raw timestamp", () => {
    const html = renderDetail({ ...platformHealth, last_touched: "2026-09-14" }, { now: NOW });
    assert.match(html, /<b>Activity:<\/b> last touched 3 weeks ago \(2026-09-14\)/);
  });

  it("falls back to last_handoff", () => {
    const html = renderDetail({ ...platformHealth, last_touched: null, last_handoff: "2026-10-04" }, { now: NOW });
    assert.match(html, /last touched 1 day ago \(2026-10-04\)/);
  });

  it("is omitted when there is no usable timestamp (older CLI, junk value)", () => {
    for (const t of [platformHealth, { ...platformHealth, last_touched: "junk" }]) {
      assert.doesNotMatch(renderDetail(t, { now: NOW }), /Activity:/);
    }
  });

  it("shows the timestamp that was actually used, not an unparseable one", () => {
    const html = renderDetail(
      { ...platformHealth, last_touched: "<img src=x onerror=alert(1)>", last_handoff: "2026-10-04" },
      { now: NOW },
    );
    assert.match(html, /last touched 1 day ago \(2026-10-04\)/);
    assert.doesNotMatch(html, /<img|onerror/);
  });
});

describe("renderDetail — table controls (#598)", () => {
  const html = renderDetail(platformHealth);

  it("puts sort and filter buttons on the headings", () => {
    for (const [col, label] of [["num", "Num"], ["title", "Title"], ["state", "State"], ["assignee", "Assignee"]]) {
      assert.ok(html.includes(`class="th-sort" data-col="${col}" aria-label="Sort by ${label}"`), label);
      const filter = html.includes(`class="th-filter" data-col="${col}" aria-label="Filter by ${label}" aria-haspopup="dialog" aria-expanded="false"`);
      assert.equal(filter, col !== "num", label);
    }
    assert.equal(html.split('class="th-sort"').length - 1, 4);
  });

  it("carries escaped row data without reusing data-inprogress", () => {
    const track = makeTrack({
      name: "d", repo: "o/r",
      issues: [{ number: 7, title: 'a"<&', state: "open", assignee: "@a, @b", milestone: null, in_progress: true, in_progress_label: false, blocked_by: [], blocking: [] }],
      rollup: { open: 1, closed: 0 },
      references: [{ number: 8, title: "ref", state: "closed", assignee: "—", milestone: null, in_progress: false, in_progress_label: false, blocked_by: [], blocking: [] }],
      reference_rollup: { open: 0, closed: 1 },
    });
    const out = renderDetail(track);
    assert.ok(out.includes('<tr class="issue-row" data-num="7" data-title="a&quot;&lt;&amp;" data-state="open" data-wip="1" data-assignees="@a @b">'), out);
    assert.ok(out.includes('<tr class="issue-row" data-num="8" data-title="ref" data-state="closed" data-wip="0" data-assignees="">'), out);
  });

  it("has the table ids, summary, status, empty block, note and scroller", () => {
    for (const part of [
      'id="work-plan-issues"', 'id="work-plan-table-summary"', 'id="work-plan-summary-text"',
      'id="work-plan-clear-filters"', 'id="work-plan-table-status" class="sr-only" role="status"',
      'id="work-plan-table-empty"', 'id="work-plan-empty-text"', 'id="work-plan-both-states"',
      '<div class="table-scroll" tabindex="0" role="region" aria-label="Owned issues">',
    ]) assert.ok(html.includes(part), part);
    const refs = renderDetail({ ...platformHealth, references: platformHealth.issues, reference_rollup: { open: 1, closed: 0 } });
    assert.ok(refs.includes('id="work-plan-refs"') && refs.includes('id="work-plan-refs-note"'));
  });

  it("lets the milestone toggle name include its count", () => {
    assert.ok(!html.includes('aria-label="Toggle '));
    assert.ok(html.includes('<th colspan="5" scope="colgroup">'));
    assert.ok(html.includes('aria-label="Filter the view to M1"'));
  });

  it("keeps headings and says so for a track with no issues", () => {
    const out = renderDetail(emptyTrack);
    assert.ok(out.includes('class="th-sort" data-col="title"'));
    assert.ok(out.includes('<span id="work-plan-empty-text">No owned issues</span>'));
  });
});

describe("renderDetail — hostile next_up is escaped", () => {
  it("never emits raw markup or a clickable action from a next_up entry", () => {
    const attack = '1"><img src=x onerror=alert(1)><button data-inprogress="999">x</button>';
    const html = renderDetail({
      ...platformHealth,
      next_up: [attack as unknown as number],
    });
    assert.ok(!html.includes("<img"), `raw <img> leaked:\n${html}`);
    assert.ok(!html.includes('data-inprogress="999"'), `injected action leaked:\n${html}`);
    assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"), `expected escaped text:\n${html}`);
  });
});
