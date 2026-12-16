import type { Export } from "./model.ts";

/**
 * Folds a one-repo export (#673) into the last one, so the other repos keep
 * their last loaded data. A full export (no `scope`) passes through.
 */
export function mergeScopedExport(next: Export, prev: Export | null): Export {
  const scope = next.scope;
  if (!scope || !prev) return next;
  const configured = new Set((next.repos ?? []).map(r => r.repo));
  const keep = (repo: string | null | undefined): boolean =>
    repo !== scope && (!repo || configured.has(repo));
  const before = new Map((prev.repos ?? []).map(r => [r.repo, r.visibility]));
  return {
    ...next,
    scope: undefined,
    tracks: [...prev.tracks.filter(t => keep(t.repo)), ...next.tracks],
    untracked: [
      ...(prev.untracked ?? []).filter(u => keep(u.repo)),
      ...(next.untracked ?? []),
    ],
    repos: next.repos?.map(r =>
      r.repo === scope ? r : { ...r, visibility: r.visibility ?? before.get(r.repo) ?? null }),
    tier_duplicates: [
      ...(prev.tier_duplicates ?? []).filter(d => keep(d.repo)),
      ...(next.tier_duplicates ?? []),
    ],
    github_fetch_errors: [
      ...(prev.github_fetch_errors ?? []).filter(keep),
      ...(next.github_fetch_errors ?? []),
    ],
  };
}
