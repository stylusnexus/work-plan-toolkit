// ---------------------------------------------------------------------------
// Pull Requests view (#663). Pure: no vscode import. Status words, sort order,
// repo list, rows, and the in-memory load state behind the tree.
// ---------------------------------------------------------------------------
import { pausedNote, pausedUntilMs } from "./rateLimit.ts";
import type { ConfigRepo, PrList, PullRequest } from "./model.ts";

export type PrStatus =
  | "Draft" | "Conflicts" | "Checks failing" | "Changes requested"
  | "Checks running" | "Review needed" | "Checks passed" | "Open" | "Merged" | "Closed";

/** Codicon per status (each a different shape) and sort rank (drafts last). */
export const STATUS_META: Record<PrStatus, { icon: string; rank: number }> = {
  "Conflicts": { icon: "warning", rank: 0 },
  "Checks failing": { icon: "error", rank: 1 },
  "Changes requested": { icon: "request-changes", rank: 2 },
  "Checks running": { icon: "sync", rank: 3 },
  "Review needed": { icon: "eye", rank: 4 },
  "Checks passed": { icon: "pass", rank: 5 },
  "Open": { icon: "git-pull-request", rank: 6 },
  "Draft": { icon: "git-pull-request-draft", rank: 7 },
  "Merged": { icon: "git-merge", rank: 8 },
  "Closed": { icon: "git-pull-request-closed", rank: 9 },
};

/** What the view shows (#706). All off: every open pull request. */
export interface PrFilters {
  hideBots: boolean;
  hideDrafts: boolean;
  onlyMine: boolean;
  includeClosed: boolean;
}

export const NO_PR_FILTERS: PrFilters = {
  hideBots: false, hideDrafts: false, onlyMine: false, includeClosed: false,
};

export function prFiltersActive(f: PrFilters): boolean {
  return f.hideBots || f.hideDrafts || f.onlyMine || f.includeClosed;
}

/** The line beside the view title, so the list never reads as something else. */
export function prFilterSummary(f: PrFilters): string {
  return [
    f.includeClosed ? "open + merged/closed (14 days)" : "open only",
    ...(f.hideBots ? ["no bots"] : []),
    ...(f.hideDrafts ? ["no drafts"] : []),
    ...(f.onlyMine ? ["mine + my reviews"] : []),
  ].join(" · ");
}

/** One status word; first match wins. UNKNOWN mergeability is not a conflict. */
export function prStatus(pr: PullRequest): PrStatus {
  if (pr.state === "merged") return "Merged";
  if (pr.state === "closed") return "Closed";
  if (pr.is_draft) return "Draft";
  if (pr.mergeable === "CONFLICTING") return "Conflicts";
  if (pr.checks === "failing") return "Checks failing";
  if (pr.review_decision === "CHANGES_REQUESTED") return "Changes requested";
  if (pr.checks === "running") return "Checks running";
  if (pr.review_decision === "REVIEW_REQUIRED") return "Review needed";
  if (pr.checks === "passing") return "Checks passed";
  return "Open";
}

export function sortPrs(prs: PullRequest[]): PullRequest[] {
  return [...prs].sort(
    (a, b) =>
      STATUS_META[prStatus(a)].rank - STATUS_META[prStatus(b)].rank ||
      b.updated_at.localeCompare(a.updated_at),
  );
}

export interface PrRepo {
  repoKey: string;
  slug: string;
  expanded: boolean;
}

/** Configured repos with a GitHub slug, narrowed by the repo focus. The focused
 *  or only repo starts expanded. */
export function prRepos(repos: ConfigRepo[], focused?: string): PrRepo[] {
  const seen = new Map<string, string>();
  for (const r of repos) {
    if (r.folder && r.repo && (!focused || r.repo === focused)) seen.set(r.folder, r.repo);
  }
  return Array.from(seen, ([repoKey, slug]) => ({
    repoKey, slug, expanded: focused !== undefined || seen.size === 1,
  }));
}

const SLUG_RE = /^(?!\.+\/)[\w.-]+\/(?!\.+$)[\w.-]+$/;

/** The repo's pull-request page, or one PR on it; null for a malformed input. */
export function prUrl(slug: string, number?: number): string | null {
  if (!SLUG_RE.test(slug)) return null;
  if (number === undefined) return `https://github.com/${slug}/pulls`;
  if (!Number.isInteger(number) || number <= 0) return null;
  return `https://github.com/${slug}/pull/${number}`;
}

/** Plain text (never Markdown): these values come from GitHub. */
export function prTooltip(slug: string, pr: PullRequest): string {
  const issues = pr.closes_issues
    .map((i) => (i.repo === slug ? `#${i.number}` : `${i.repo}#${i.number}`))
    .join(", ");
  return [
    `#${pr.number} · ${pr.title}`,
    `Author: ${pr.author ?? "unknown"}`,
    `Branches: ${pr.head_ref} → ${pr.base_ref}`,
    `Updated: ${new Date(pr.updated_at).toLocaleString()}`,
    `Closes: ${issues || "no linked issues"}`,
  ].join("\n");
}

export function prPausedNote(untilMs: number): string {
  return pausedNote(untilMs, "pull requests");
}

export interface PrEntry {
  prs: PullRequest[];
  total: number;
  truncated: boolean;
  error: string | null;
  outdated: boolean;
  closedDays?: number | null;
  closedTruncated?: boolean;
}

export type PrRow =
  | { kind: "pr"; pr: PullRequest }
  | { kind: "message"; text: string; icon: string; action?: "update" | "github" };

/** The rows under a repo. `entry` is null only when a pause stopped the first load. */
export function prRows(
  entry: PrEntry | null, pausedUntil: number | null, filters: PrFilters = NO_PR_FILTERS,
): PrRow[] {
  if (!entry) {
    const text = pausedUntil === null ? "Pull requests not loaded. Use Refresh." : prPausedNote(pausedUntil);
    return [{ kind: "message", text, icon: "clock" }];
  }
  if (entry.outdated) {
    return [{ kind: "message", text: "Update work-plan to list pull requests", icon: "arrow-up", action: "update" }];
  }
  const rows: PrRow[] = [];
  if (entry.error) {
    rows.push({ kind: "message", text: `Could not load pull requests: ${entry.error}`, icon: "error" });
  }
  // An older CLI sends no filter fields: say so rather than filter on nothing.
  const lacksFields =
    ((filters.hideBots || filters.onlyMine) && entry.prs.some((p) => p.mine === undefined)) ||
    (filters.includeClosed && !entry.error && entry.closedDays === undefined);
  if (lacksFields) {
    rows.push({ kind: "message", text: "Update work-plan to use these filters", icon: "arrow-up", action: "update" });
  }
  // Rows held from before the filter was turned off are not listed (or counted).
  const listed = entry.prs.filter((p) => filters.includeClosed || !p.state || p.state === "open");
  const shown = listed.filter(
    (p) =>
      !(filters.hideBots && p.author_is_bot) &&
      !(filters.hideDrafts && p.is_draft) &&
      !(filters.onlyMine && p.mine === false),
  );
  const hidden = listed.length - shown.length;
  rows.push(...sortPrs(shown).map((pr): PrRow => ({ kind: "pr", pr })));
  if (hidden > 0) {
    rows.push({ kind: "message", text: `${hidden} hidden by filters`, icon: "filter" });
  }
  if (entry.truncated) {
    rows.push({
      kind: "message",
      text: `${hidden > 0 ? "Loaded" : "Showing"} ${entry.prs.filter((p) => !p.state || p.state === "open").length} of ${entry.total} open. See all on GitHub`,
      icon: "link-external",
      action: "github",
    });
  }
  if (filters.includeClosed && entry.closedTruncated) {
    rows.push({ kind: "message", text: "More merged or closed on GitHub", icon: "link-external", action: "github" });
  }
  if (rows.length === 0) {
    const text = filters.includeClosed ? "No pull requests." : "No open pull requests.";
    rows.push({ kind: "message", text, icon: "pass" });
  }
  return rows;
}

/**
 * What the view has loaded, per repo. In memory only, filled when a repo is
 * expanded and re-fetched only after refresh(). While GitHub's budget is low it
 * fetches nothing and keeps the rows it has.
 */
export class PrStore {
  private entries = new Map<string, PrEntry>();
  private stale = new Set<string>();
  private inFlight = new Map<string, Promise<PrEntry | null>>();
  private ownPause: number | null = null;

  // Explicit fields: the test runner strips types and rejects parameter properties.
  private readonly fetch: (repoKey: string) => Promise<PrList | "outdated">;
  private readonly exportPause: () => number | null;
  private readonly now: () => number;

  constructor(
    fetch: (repoKey: string) => Promise<PrList | "outdated">,
    exportPause: () => number | null,
    now: () => number = Date.now,
  ) {
    this.fetch = fetch;
    this.exportPause = exportPause;
    this.now = now;
  }

  /** Epoch ms fetching resumes, or null when it may run. */
  pausedUntil(): number | null {
    const own = this.ownPause !== null && this.ownPause > this.now() ? this.ownPause : null;
    const exp = this.exportPause();
    return own === null && exp === null ? null : Math.max(own ?? 0, exp ?? 0);
  }

  /** Re-fetch one repo, or every repo when no key is given. */
  refresh(repoKey?: string): void {
    for (const key of repoKey === undefined ? this.entries.keys() : [repoKey]) this.stale.add(key);
    if (repoKey === undefined) this.inFlight.clear();
    else this.inFlight.delete(repoKey);
  }

  /** What is held for a repo now, and whether load() would fetch it. */
  peek(repoKey: string): { entry: PrEntry | null; due: boolean } {
    const entry = this.entries.get(repoKey) ?? null;
    return { entry, due: (!entry || this.stale.has(repoKey)) && this.pausedUntil() === null };
  }

  load(repoKey: string): Promise<PrEntry | null> {
    const held = this.entries.get(repoKey) ?? null;
    if ((held && !this.stale.has(repoKey)) || this.pausedUntil() !== null) {
      return Promise.resolve(held);
    }
    const running = this.inFlight.get(repoKey);
    if (running) return running;
    const run: Promise<PrEntry | null> = this.fetchEntry(repoKey).then((entry) => {
      // A refresh() during the fetch dropped this run; its answer is stale.
      if (this.inFlight.get(repoKey) !== run) return entry;
      this.inFlight.delete(repoKey);
      if (entry) {
        this.entries.set(repoKey, entry);
        this.stale.delete(repoKey);
      }
      return entry ?? this.entries.get(repoKey) ?? null;
    });
    this.inFlight.set(repoKey, run);
    return run;
  }

  /** null = rate limited with a known resume time: keep what we have. */
  private async fetchEntry(repoKey: string): Promise<PrEntry | null> {
    const held = this.entries.get(repoKey);
    const failed = (error: string): PrEntry => ({
      prs: held?.prs ?? [], total: held?.total ?? 0, truncated: held?.truncated ?? false,
      closedDays: held?.closedDays, closedTruncated: held?.closedTruncated,
      error, outdated: false,
    });
    try {
      const res = await this.fetch(repoKey);
      if (res === "outdated") {
        return { prs: [], total: 0, truncated: false, error: null, outdated: true };
      }
      const until = pausedUntilMs(res, this.now());
      this.ownPause = until;
      if (res.error_kind === "rate_limit" && until !== null) return null;
      if (res.error) return failed(res.error);
      return {
        prs: res.prs, total: res.total_count, truncated: res.truncated, error: null, outdated: false,
        closedDays: res.closed_days, closedTruncated: res.closed_truncated,
      };
    } catch (err: unknown) {
      return failed(err instanceof Error ? err.message : String(err));
    }
  }
}

/** Row text. Status leads: a narrow sidebar truncates the end of the row. */
export function prRowText(status: string, title: string, number: number): { label: string; description: string } {
  return { label: `${status} · ${title}`, description: `#${number}` };
}
