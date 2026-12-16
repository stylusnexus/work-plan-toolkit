import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { RATE_LIMIT_LOW_THRESHOLD, keepLastGoodIssues, pausedNote, pausedUntilMs } from "./rateLimit.ts";
import { makeIssue, makeTrack } from "./testFixtures.ts";
import type { Export, GithubRateLimit } from "./model.ts";

const NOW = 1_800_000_000_000;
const RESET = NOW / 1000 + 600;

function rl(over: Partial<GithubRateLimit> = {}): GithubRateLimit {
  return { remaining: 4000, limit: 5000, reset_epoch: RESET, reset_iso: "x", skipped: false, ...over };
}
function exp(over: Partial<Export> = {}): Export {
  return { schema: 1, generated_at: "t", tracks: [], ...over };
}

describe("pausedUntilMs", () => {
  test("null for healthy budget, absent field, or null field", () => {
    assert.equal(pausedUntilMs(exp({ github_rate_limit: rl() }), NOW), null);
    assert.equal(pausedUntilMs(exp(), NOW), null);
    assert.equal(pausedUntilMs(exp({ github_rate_limit: null }), NOW), null);
    assert.equal(pausedUntilMs(null, NOW), null);
  });
  test("paused when skipped", () => {
    assert.equal(pausedUntilMs(exp({ github_rate_limit: rl({ skipped: true, remaining: 12 }) }), NOW), RESET * 1000);
  });
  test("paused when remaining is below the threshold even if not skipped", () => {
    const low = exp({ github_rate_limit: rl({ remaining: RATE_LIMIT_LOW_THRESHOLD - 1 }) });
    assert.equal(pausedUntilMs(low, NOW), RESET * 1000);
    const edge = exp({ github_rate_limit: rl({ remaining: RATE_LIMIT_LOW_THRESHOLD }) });
    assert.equal(pausedUntilMs(edge, NOW), null);
  });
  test("resumes automatically once the reset time has passed", () => {
    const e = exp({ github_rate_limit: rl({ skipped: true }) });
    assert.equal(pausedUntilMs(e, RESET * 1000 - 1), RESET * 1000);
    assert.equal(pausedUntilMs(e, RESET * 1000), null);
  });
});

describe("pausedNote", () => {
  test("plain words with a local HH:MM", () => {
    const d = new Date(NOW);
    const hhmm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    assert.equal(pausedNote(NOW), `GitHub rate limit low — issue data paused until ${hhmm}`);
  });
});

describe("keepLastGoodIssues", () => {
  const good = exp({
    tracks: [makeTrack({ name: "a", issues: [makeIssue({ number: 1, title: "kept" })], rollup: { open: 1, closed: 0 } })],
    untracked: [{ repo: "o/r", issues: [makeIssue({ number: 9 })] }],
  });
  const skipped = (tracks = [makeTrack({ name: "a" })]) =>
    exp({ tracks, github_rate_limit: rl({ skipped: true }) });

  test("restores issues, rollup and untracked on a skipped export", () => {
    const out = keepLastGoodIssues(skipped(), good);
    assert.equal(out.tracks[0].issues[0].title, "kept");
    assert.deepEqual(out.tracks[0].rollup, { open: 1, closed: 0 });
    assert.equal(out.untracked?.[0].repo, "o/r");
    assert.equal(out.github_rate_limit?.skipped, true);
  });
  test("a one-repo export restores that repo's untracked only", () => {
    const two = exp({ untracked: [{ repo: "o/r", issues: [] }, { repo: "o/s", issues: [] }] });
    const out = keepLastGoodIssues({ ...skipped(), scope: "o/s" }, two);
    assert.deepEqual(out.untracked?.map((u) => u.repo), ["o/s"]);
  });
  test("a track unknown to the last-good export stays as the CLI sent it", () => {
    const out = keepLastGoodIssues(skipped([makeTrack({ name: "new" })]), good);
    assert.deepEqual(out.tracks[0].issues, []);
  });
  test("a non-skipped export is returned untouched", () => {
    const fresh = exp({ tracks: [makeTrack({ name: "a" })], github_rate_limit: rl() });
    assert.equal(keepLastGoodIssues(fresh, good), fresh);
  });
  test("nothing to restore from is a no-op", () => {
    const s = skipped();
    assert.equal(keepLastGoodIssues(s, null), s);
  });
});
