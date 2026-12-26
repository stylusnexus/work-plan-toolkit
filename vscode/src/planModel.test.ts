import { readFileSync } from "node:fs";
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { isStalledForDisplay, planBucket, planDescription, ackKey, unregisteredTrackRepos,
         BUCKET_META, BUCKET_RANK, LEGEND, isArchivable, archivableSelection, selectedDocNodes, canBaseline } from "./planModel.ts";
import type { PlanBucket } from "./planModel.ts";
import type { Export, PlanDoc, Track } from "./model.ts";

function doc(o: Partial<PlanDoc> = {}): PlanDoc {
  return { rel: "docs/superpowers/plans/p.md", kind: "plan", verdict: "partial", glyph: "🟡",
    rationale: "", files_present: 3, files_declared: 7, checkboxes_done: 2, checkboxes_total: 6,
    last_touched: null, manifest_last_touched: "2026-05-01", stalled: true, lie_gap: false,
    unchecked_items: [], stall_days: 14, ...o };
}

describe("isStalledForDisplay", () => {
  const NOW = Date.parse("2026-06-12");
  test("partial + manifest older than threshold = stalled", () => {
    assert.equal(isStalledForDisplay(doc({ manifest_last_touched: "2026-05-01" }), 14, NOW), true);
  });
  test("raising the threshold re-thresholds to not-stalled", () => {
    assert.equal(isStalledForDisplay(doc({ manifest_last_touched: "2026-05-01" }), 60, NOW), false);
  });
  test("non-partial is never stalled", () => {
    assert.equal(isStalledForDisplay(doc({ verdict: "shipped" }), 14, NOW), false);
  });
  test("partial with null manifest date (present-but-never-committed) = stalled", () => {
    assert.equal(isStalledForDisplay(doc({ manifest_last_touched: null }), 14, NOW), true);
  });
  test("null threshold (Match CLI) falls back to the CLI's emitted stalled boolean", () => {
    assert.equal(isStalledForDisplay(doc({ stalled: true }), null, NOW), true);
    assert.equal(isStalledForDisplay(doc({ stalled: false }), null, NOW), false);
  });
  test("calendar-day math: exactly stallDays calendar days back is stalled; one fewer is not", () => {
    // Build `now` from a LOCAL midnight so the count is the user's calendar-day
    // delta, matching the CLI's date-based (today - commit_date).days — and so
    // the assertion is timezone-independent rather than UTC-anchored.
    const now = new Date(2026, 5, 12).getTime(); // local midnight 2026-06-12
    const minus = (days: number): string => {
      const dt = new Date(2026, 5, 12 - days);
      const m = String(dt.getMonth() + 1).padStart(2, "0");
      const d = String(dt.getDate()).padStart(2, "0");
      return `${dt.getFullYear()}-${m}-${d}`;
    };
    assert.equal(isStalledForDisplay(doc({ manifest_last_touched: minus(14) }), 14, now), true);
    assert.equal(isStalledForDisplay(doc({ manifest_last_touched: minus(13) }), 14, now), false);
  });
});

describe("planBucket", () => {
  const NOW = Date.parse("2026-06-12");
  test("stalled outranks everything", () => assert.equal(planBucket(doc(), 14, NOW), "stalled"));
  test("lie_gap shipped is lie-gap", () => assert.equal(planBucket(doc({ verdict: "shipped", lie_gap: true }), 14, NOW), "lie-gap"));
  test("warm partial is active", () => assert.equal(planBucket(doc({ manifest_last_touched: "2026-06-11" }), 14, NOW), "active"));
  test("clean shipped is shipped", () => assert.equal(planBucket(doc({ verdict: "shipped", lie_gap: false }), 14, NOW), "shipped"));
  test("dead is dead", () => assert.equal(planBucket(doc({ verdict: "dead" }), 14, NOW), "dead"));
});

describe("planDescription", () => {
  test("leads with phases, then files, then coldness for a stalled doc", () => {
    const d = planDescription(doc({ manifest_last_touched: "2026-05-01" }), 14, Date.parse("2026-06-12"));
    assert.match(d, /^2\/6 phases · 3\/7 files · \d+d cold$/);
  });
  test("warm doc omits the cold suffix", () => {
    const d = planDescription(doc({ manifest_last_touched: "2026-06-11" }), 14, Date.parse("2026-06-12"));
    assert.equal(d, "2/6 phases · 3/7 files");
  });
  test("override appends a confirmed marker (#286)", () => {
    const d = planDescription(doc({ verdict: "shipped", lie_gap: false, override: "shipped",
      manifest_last_touched: "2026-06-11" }), 14, Date.parse("2026-06-12"));
    assert.equal(d, "2/6 phases · 3/7 files · ✋ confirmed");
  });
});

describe("ackKey", () => {
  test("is repo::rel", () => assert.equal(ackKey("org/repo", "docs/x.md"), "org/repo::docs/x.md"));
});

describe("unregisteredTrackRepos", () => {
  // Minimal Track — only `repo` matters for this helper.
  const track = (repo: string | null): Track => ({
    name: "t", repo: repo as string, path: null, folder: null, tier: "private",
    status: "active", launch_priority: null, milestone_alignment: null, visibility: null,
    blockers: [], next_up: [], depends_on: [], rollup: { open: 0, closed: 0 }, issues: [],
  });
  const configRepo = (repo: string) => ({
    folder: repo.split("/")[1], repo, local: null, has_local: false, visibility: null,
  });
  const exp = (tracks: Track[], repos: Export["repos"]): Export => ({
    schema: 1, generated_at: "", tracks, ...(repos !== undefined && { repos }),
  });

  test("returns a track slug that has no repos: entry", () => {
    const result = unregisteredTrackRepos(exp([track("org/untracked")], []));
    assert.deepEqual(result, ["org/untracked"]);
  });

  test("excludes a track slug that IS in repos:", () => {
    const result = unregisteredTrackRepos(
      exp([track("org/registered")], [configRepo("org/registered")]),
    );
    assert.deepEqual(result, []);
  });

  test("dedupes two tracks on the same unregistered slug", () => {
    const result = unregisteredTrackRepos(exp([track("org/x"), track("org/x")], []));
    assert.deepEqual(result, ["org/x"]);
  });

  test("excludes a null/empty track repo", () => {
    const result = unregisteredTrackRepos(exp([track(null), track("")], []));
    assert.deepEqual(result, []);
  });

  test("returns slugs sorted for a stable render", () => {
    const result = unregisteredTrackRepos(exp([track("org/zed"), track("org/abe")], []));
    assert.deepEqual(result, ["org/abe", "org/zed"]);
  });

  test("treats a missing repos field as zero registered (all track slugs unregistered)", () => {
    const result = unregisteredTrackRepos(exp([track("org/x")], undefined));
    assert.deepEqual(result, ["org/x"]);
  });

  test("empty when every track slug is registered", () => {
    const result = unregisteredTrackRepos(
      exp([track("org/a"), track("org/b")], [configRepo("org/a"), configRepo("org/b")]),
    );
    assert.deepEqual(result, []);
  });
});

// ---------------------------------------------------------------------------
// Drift baseline (#286 slice 2)
// ---------------------------------------------------------------------------

describe("planBucket — drift", () => {
  const NOW = Date.parse("2026-06-12");
  test("verdict_drift → 'drift' bucket (loud)", () => {
    assert.equal(planBucket(doc({ verdict: "partial", verdict_drift: true, manifest_last_touched: "2026-06-11" }), 14, NOW), "drift");
  });
  test("no drift → normal verdict bucket", () => {
    assert.equal(planBucket(doc({ verdict: "shipped", lie_gap: false, verdict_drift: false }), 14, NOW), "shipped");
  });
  test("stalled outranks drift", () => {
    // stalled (cold partial) takes precedence even if drift is also set
    assert.equal(planBucket(doc({ verdict: "partial", verdict_drift: true, manifest_last_touched: "2026-05-01" }), 14, NOW), "stalled");
  });
});

describe("planDescription — baseline markers", () => {
  const NOW = Date.parse("2026-06-12");
  test("drifted shows direction baseline → live", () => {
    const d = planDescription(doc({ verdict: "partial", verdict_baseline: "shipped", verdict_drift: true, manifest_last_touched: "2026-06-11" }), 14, NOW);
    assert.ok(d.includes("⚠ drifted (shipped → partial)"), d);
  });
  test("baseline present but matching shows faint marker", () => {
    const d = planDescription(doc({ verdict: "shipped", lie_gap: false, verdict_baseline: "shipped", verdict_drift: false, manifest_last_touched: "2026-06-11" }), 14, NOW);
    assert.ok(d.includes("📌 baseline"), d);
    assert.ok(!d.includes("drifted"), d);
  });
  test("no baseline → no marker", () => {
    const d = planDescription(doc({ verdict: "shipped", lie_gap: false, manifest_last_touched: "2026-06-11" }), 14, NOW);
    assert.ok(!d.includes("baseline"), d);
    assert.ok(!d.includes("drifted"), d);
  });
});

describe("planDescription — off-tree paths (#286 slice 3)", () => {
  const NOW = Date.parse("2026-06-12");
  test("flags a count when off-tree paths exist", () => {
    const d = planDescription(doc({ verdict: "partial", offtree_paths: ["../x.ts", "/etc/y"], manifest_last_touched: "2026-06-11" }), 14, NOW);
    assert.ok(d.includes("⚠ 2 off-tree paths"), d);
  });
  test("singular wording for one", () => {
    const d = planDescription(doc({ verdict: "partial", offtree_paths: ["../x.ts"], manifest_last_touched: "2026-06-11" }), 14, NOW);
    assert.ok(d.includes("⚠ 1 off-tree path") && !d.includes("paths"), d);
  });
  test("no marker when none", () => {
    const d = planDescription(doc({ verdict: "shipped", lie_gap: false, manifest_last_touched: "2026-06-11" }), 14, NOW);
    assert.ok(!d.includes("off-tree"), d);
  });
});

// All seven buckets planBucket can emit. Keep in sync with the PlanBucket union;
// the "every bucket" tests below fail loudly if a new bucket is added without
// metadata/legend coverage.
const ALL_BUCKETS: PlanBucket[] = ["stalled", "lie-gap", "drift", "active", "shipped", "dead", "other"];

describe("BUCKET_META (#348)", () => {
  test("has an entry for every bucket", () => {
    for (const b of ALL_BUCKETS) assert.ok(BUCKET_META[b], `missing meta for ${b}`);
    assert.equal(Object.keys(BUCKET_META).length, ALL_BUCKETS.length);
  });
  test("every bucket has a non-empty icon, color, label, and blurb", () => {
    for (const b of ALL_BUCKETS) {
      const m = BUCKET_META[b];
      for (const [k, v] of Object.entries(m)) assert.ok(v.length > 0, `${b}.${k} is empty`);
    }
  });
  // The #208 a11y invariant: every state is distinguishable by SHAPE, never by
  // colour alone — so no two buckets may share a codicon.
  test("icons are distinct shapes across buckets (#208)", () => {
    const icons = ALL_BUCKETS.map((b) => BUCKET_META[b].icon);
    assert.equal(new Set(icons).size, icons.length, `duplicate icon: ${icons}`);
  });
  test("labels are distinct and human-readable across buckets", () => {
    const labels = ALL_BUCKETS.map((b) => BUCKET_META[b].label);
    assert.equal(new Set(labels).size, labels.length, `duplicate label: ${labels}`);
  });
});

describe("LEGEND (#348)", () => {
  test("covers every bucket in rank order, then the ack'd modifier last", () => {
    const buckets = [...ALL_BUCKETS].sort((a, b) => BUCKET_RANK[a] - BUCKET_RANK[b]);
    const expected = buckets.map((b) => BUCKET_META[b].label);
    assert.deepEqual(LEGEND.slice(0, buckets.length).map((r) => r.label), expected);
    const last = LEGEND[LEGEND.length - 1];
    assert.equal(LEGEND.length, buckets.length + 1);
    assert.ok(last.modifier === true && last.label === "Acknowledged", "ack'd row missing/last");
  });
  test("ack'd modifier icon matches the muted override in plansTree (circle-outline)", () => {
    assert.equal(LEGEND[LEGEND.length - 1].icon, "circle-outline");
  });
});

// ---------------------------------------------------------------------------
// isArchivable (#387)
// ---------------------------------------------------------------------------

function archDoc(over: Partial<PlanDoc>): PlanDoc {
  return {
    rel: "p.md", kind: "plan", verdict: "shipped", glyph: "✅", rationale: "",
    files_present: 1, files_declared: 1, checkboxes_done: 1, checkboxes_total: 1,
    last_touched: null, manifest_last_touched: null, stalled: false,
    lie_gap: false, unchecked_items: [], stall_days: 14, ...over,
  };
}

describe("isArchivable", () => {
  test("plain shipped is archivable", () => {
    assert.strictEqual(isArchivable(archDoc({ verdict: "shipped" })), true);
  });
  test("lie-gap shipped is archivable", () => {
    assert.strictEqual(isArchivable(archDoc({ verdict: "shipped", lie_gap: true })), true);
  });
  test("override-confirmed shipped is archivable", () => {
    assert.strictEqual(isArchivable(archDoc({ verdict: "shipped", override: "shipped" })), true);
  });
  test("partial / dead / manifest-less / foreign are not", () => {
    for (const v of ["partial", "dead", "manifest-less", "foreign"] as const) {
      assert.strictEqual(isArchivable(archDoc({ verdict: v })), false);
    }
  });
  test("an already-archived doc is not re-archivable", () => {
    assert.strictEqual(isArchivable(archDoc({ verdict: "shipped", archived: true })), false);
  });
});

describe("archivableSelection (#393)", () => {
  const docNode = (repoKey: string, over: Partial<PlanDoc>) =>
    ({ kind: "doc", repoKey, doc: archDoc(over) });

  test("keeps only archivable doc nodes", () => {
    const sel = archivableSelection([
      docNode("r1", { rel: "a.md", verdict: "shipped" }),
      docNode("r1", { rel: "b.md", verdict: "partial" }),       // not shipped
      docNode("r1", { rel: "c.md", verdict: "shipped", archived: true }), // already archived
      { kind: "repo", repoKey: "r1" },                          // not a doc
      { kind: "archived", repoKey: "r1" },                      // folder node
    ]);
    assert.deepStrictEqual(sel, [{ repoKey: "r1", rel: "a.md", lieGap: false }]);
  });

  test("carries lieGap + spans repos, deduped", () => {
    const sel = archivableSelection([
      docNode("r1", { rel: "a.md", verdict: "shipped", lie_gap: true }),
      docNode("r2", { rel: "x.md", verdict: "shipped" }),
      docNode("r1", { rel: "a.md", verdict: "shipped", lie_gap: true }), // dup
    ]);
    assert.deepStrictEqual(sel, [
      { repoKey: "r1", rel: "a.md", lieGap: true },
      { repoKey: "r2", rel: "x.md", lieGap: false },
    ]);
  });

  test("empty / undefined selection → []", () => {
    assert.deepStrictEqual(archivableSelection([]), []);
    assert.deepStrictEqual(archivableSelection(undefined), []);
  });
});

// ---------------------------------------------------------------------------
// selectedDocNodes (#396)
// ---------------------------------------------------------------------------

describe("selectedDocNodes (#396)", () => {
  const sdDoc = (over: Partial<PlanDoc>): PlanDoc =>
    archDoc({ verdict: "partial", lie_gap: false, stalled: false, ...over });

  const docNode = (repoKey: string, over: Partial<PlanDoc>) =>
    ({ kind: "doc", repoKey, doc: sdDoc(over) });

  const alwaysTrue = (_doc: PlanDoc) => true;
  const alwaysFalse = (_doc: PlanDoc) => false;

  test("filters out non-doc nodes", () => {
    const result = selectedDocNodes([
      docNode("r1", { rel: "a.md" }),
      { kind: "repo", repoKey: "r1" },
      { kind: "archived", repoKey: "r1" },
    ], alwaysTrue);
    assert.equal(result.length, 1);
    assert.equal(result[0].rel, "a.md");
  });

  test("filters out nodes that fail the predicate", () => {
    const result = selectedDocNodes([
      docNode("r1", { rel: "a.md" }),
      docNode("r1", { rel: "b.md" }),
    ], alwaysFalse);
    assert.deepStrictEqual(result, []);
  });

  test("respects predicate selectively", () => {
    const result = selectedDocNodes([
      docNode("r1", { rel: "a.md", verdict: "dead" }),
      docNode("r1", { rel: "b.md", verdict: "partial" }),
    ], (d) => d.verdict === "dead");
    assert.equal(result.length, 1);
    assert.equal(result[0].rel, "a.md");
  });

  test("dedupes by repoKey+rel", () => {
    const result = selectedDocNodes([
      docNode("r1", { rel: "a.md" }),
      docNode("r1", { rel: "a.md" }),  // dup
      docNode("r2", { rel: "a.md" }),  // same rel, different repo
    ], alwaysTrue);
    assert.equal(result.length, 2);
    assert.deepEqual(result.map((t) => t.repoKey), ["r1", "r2"]);
  });

  test("spans repos", () => {
    const result = selectedDocNodes([
      docNode("r1", { rel: "x.md" }),
      docNode("r2", { rel: "y.md" }),
    ], alwaysTrue);
    assert.equal(result.length, 2);
    assert.deepEqual(result.map((t) => t.repoKey), ["r1", "r2"]);
  });

  test("empty / undefined selection → []", () => {
    assert.deepStrictEqual(selectedDocNodes([], alwaysTrue), []);
    assert.deepStrictEqual(selectedDocNodes(undefined, alwaysTrue), []);
  });

  test("carries the full doc in each target", () => {
    const result = selectedDocNodes([docNode("r1", { rel: "a.md", verdict: "dead" })], alwaysTrue);
    assert.equal(result[0].doc.verdict, "dead");
  });
});

// ---------------------------------------------------------------------------
// Plans menu rules (package.json)
// ---------------------------------------------------------------------------

describe("undo menu rules (#691, #692)", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const items: { command: string; when: string }[] = pkg.contributes.menus["view/item/context"];
  const cases: [string, string][] = [
    ["clearConfirmation", "workPlanPlanConfirmed"],
    ["clearDocAck", "workPlanPlanDocAcked"],
    ["unacknowledge", "workPlanAckedPlan"],
  ];
  for (const [command, state] of cases) {
    const when = items.find((m) => m.command === `workPlan.plans.${command}`)!.when;
    const pattern = new RegExp(/viewItem =~ \/(.+)\//.exec(when)![1]);

    test(`${command} shows on its state, including shipped plans tagged archivable`, () => {
      assert.match(state, pattern);
      assert.match(`${state} archivable`, pattern);
    });

    test(`${command} stays hidden on other plans`, () => {
      assert.doesNotMatch("workPlanPlan-shipped archivable", pattern);
      for (const [, other] of cases) {
        if (other !== state) { assert.doesNotMatch(other, pattern); }
      }
    });
  }
});

describe("canBaseline (#695)", () => {
  test("only plans with a verdict that can change later", () => {
    for (const verdict of ["shipped", "partial", "dead"] as const) {
      assert.equal(canBaseline(archDoc({ verdict })), true);
    }
    for (const verdict of ["manifest-less", "foreign"] as const) {
      assert.equal(canBaseline(archDoc({ verdict })), false);
    }
    assert.equal(canBaseline(archDoc({ verdict: "shipped", override: "shipped" })), false);
  });
});
