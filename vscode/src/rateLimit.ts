// ---------------------------------------------------------------------------
// GitHub rate-limit handling for the viewer (#630, viewer half). Pure: no vscode
// import. The CLI reports `github_rate_limit` on every export; when its budget
// is low it skips the GitHub phases and returns tracks with no issue data.
// ---------------------------------------------------------------------------
import { trackKey } from "./model.ts";
import type { Export, GithubRateLimit } from "./model.ts";

/** Same line the CLI uses to skip GitHub phases (about 5 exports of headroom). */
export const RATE_LIMIT_LOW_THRESHOLD = 250;

/**
 * Epoch ms until which background refreshes should pause, or null when they may
 * run. Paused only while the reset time is still in the future.
 */
export function pausedUntilMs(
  exp: Pick<Export, "github_rate_limit"> | null | undefined,
  nowMs: number,
): number | null {
  const rl = exp?.github_rate_limit;
  if (!rl) return null;
  if (!rl.skipped && !(rl.remaining < RATE_LIMIT_LOW_THRESHOLD)) return null;
  const until = rl.reset_epoch * 1000;
  return until > nowMs ? until : null;
}

/** Plain-words status note with the reset time in local time. */
export function pausedNote(untilMs: number, what = "issue data"): string {
  const d = new Date(untilMs);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `GitHub rate limit low — ${what} paused until ${hh}:${mm}`;
}

/**
 * A skipped export carries no issue data. Fill each track's issues (and rollup)
 * and the untracked lists from the last-good export so the tree does not blank.
 * A non-skipped export is returned untouched.
 */
export function keepLastGoodIssues(fresh: Export, lastGood: Export | null): Export {
  const rl: GithubRateLimit | null | undefined = fresh.github_rate_limit;
  if (!rl?.skipped || !lastGood) return fresh;
  const prior = new Map(lastGood.tracks.map((t) => [trackKey(t), t]));
  const tracks = fresh.tracks.map((t) => {
    const p = prior.get(trackKey(t));
    return p ? { ...t, issues: p.issues, rollup: p.rollup } : t;
  });
  // A one-repo export (#673) must only get that repo back, or the merge
  // that follows would hold every other repo twice.
  const fallback = fresh.scope
    ? lastGood.untracked?.filter((u) => u.repo === fresh.scope)
    : lastGood.untracked;
  const untracked = fresh.untracked && fresh.untracked.length > 0 ? fresh.untracked : fallback;
  return { ...fresh, tracks, untracked };
}
