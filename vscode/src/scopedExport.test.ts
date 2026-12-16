import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mergeScopedExport } from "./scopedExport.ts";
import type { Export } from "./model.ts";

const exp = (o: object): Export =>
  ({ schema: 1, generated_at: "t", tracks: [], ...o }) as unknown as Export;
const repo = (slug: string, visibility: string | null) => ({ repo: slug, visibility });

describe("mergeScopedExport", () => {
  const prev = exp({
    tracks: [{ name: "a", repo: "o/one" }, { name: "old", repo: "o/two" }, { name: "x", repo: "o/gone" }],
    repos: [repo("o/one", "PUBLIC"), repo("o/two", "PRIVATE"), repo("o/gone", "PRIVATE")],
    github_fetch_errors: ["o/two"],
  });
  const next = exp({
    scope: "o/two",
    tracks: [{ name: "new", repo: "o/two" }],
    repos: [repo("o/one", null), repo("o/two", "PRIVATE")],
  });

  it("replaces the scoped repo and keeps the others", () => {
    const out = mergeScopedExport(next, prev);
    assert.deepEqual(out.tracks.map(t => t.name), ["a", "new"]);
    assert.equal(out.repos?.[0].visibility, "PUBLIC");
    assert.deepEqual(out.github_fetch_errors, []);
    assert.equal(out.scope, undefined);
  });

  it("passes a full export through", () => {
    const full = exp({});
    assert.equal(mergeScopedExport(full, prev), full);
  });

  it("passes a scoped export through when there is nothing to merge", () => {
    assert.equal(mergeScopedExport(next, null), next);
  });
});
