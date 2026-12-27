import { mergeScopedExport } from "./scopedExport.ts";
import * as vscode from "vscode";
import { dirname } from "node:path";
import type { Export, Issue } from "./model.ts";
import { buildTree, mergeFetchedUntracked, mergeStaleUntracked, shouldExpandRepos, sortTracks, repoDescription, visibilityTierBadge, trackCountsLabel, suggestedIssueNode } from "./treeModel.ts";
import type { RepoNode, TrackNode, UntrackedGroupNode, UntrackedIssueNode, EmptyRepoNode, FetchUntrackedNode, TierDupWarningNode, SuggestedGroupNode, SuggestedIssueNode, NeedsReviewGroupNode, StatusCategory, TrackSort } from "./treeModel.ts";
import type { SuggestionBuckets } from "./suggestions.ts";
import { applyLens } from "./webview/lenses.ts";
import type { Lens } from "./webview/lenses.ts";
import { lensShouldApply } from "./autofocus.ts";
import { DEFAULT_STALE_DAYS, describeActivity, isStaleTrack, normalizeStaleDays } from "./recency.ts";
import type { StaleOpts } from "./recency.ts";
import type { LensSource } from "./autofocus.ts";
import type { AuthState } from "./cli.ts";
import { SingleFlight } from "./singleFlight.ts";
import { suggestedIssueTooltipMarkdown, tierDupTooltipMarkdown, trackTooltipMarkdown } from "./tooltipMarkdown.ts";
import { fitsSizeCap, makeSnapshot, readSnapshot, shouldPersist } from "./authCache.ts";
import type { SnapshotStore } from "./authCache.ts";
import { keepLastGoodIssues, pausedUntilMs } from "./rateLimit.ts";

// Re-export the node types so extension.ts only needs to import from tree.ts.
export type { RepoNode, TrackNode, UntrackedGroupNode, UntrackedIssueNode, EmptyRepoNode, FetchUntrackedNode, TierDupWarningNode, SuggestedGroupNode, SuggestedIssueNode, NeedsReviewGroupNode };

/** Every node kind the Tracks tree can render. */
type TreeNode =
  | RepoNode
  | TrackNode
  | UntrackedGroupNode
  | UntrackedIssueNode
  | EmptyRepoNode
  | FetchUntrackedNode
  | TierDupWarningNode
  | SuggestedGroupNode
  | SuggestedIssueNode
  | NeedsReviewGroupNode;
// Re-export Lens so extension.ts only needs to import from tree.ts.
export type { Lens };
// Re-export TrackSort so extension.ts only needs to import from tree.ts.
export type { TrackSort };

// ---------------------------------------------------------------------------
// Icon helper (pure mapping — kept in tree.ts because it references vscode)
// ---------------------------------------------------------------------------

interface IconSpec {
  icon: string;
  color: string;
}

function categoryIcon(category: StatusCategory): IconSpec {
  switch (category) {
    case "blocked":
      // Distinct SHAPE, not just a red tint — blocked vs active must be
      // tellable apart without colour (#208). List-semantic token (not
      // charts.red) so it meets non-text contrast in dark themes (a11y pass).
      return { icon: "circle-slash", color: "list.errorForeground" };
    case "active":
      return { icon: "circle-filled", color: "charts.blue" };
    case "shipped":
      // charts.green (vivid "done") not charts.gray, which goes muted on dark.
      return { icon: "pass-filled", color: "charts.green" };
    case "parked":
      // descriptionForeground is the theme-tuned de-emphasized token — legible
      // where charts.gray dipped below 3:1 on dark themes.
      return { icon: "circle-outline", color: "descriptionForeground" };
  }
}

// ---------------------------------------------------------------------------
// WorkPlanTreeProvider
// ---------------------------------------------------------------------------

export class WorkPlanTreeProvider
  implements vscode.TreeDataProvider<TreeNode>
{
  private _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private cache: Export | null = null;
  private _filteredCache: Export | null = null;
  private roots: RepoNode[] = [];
  private _activeLens: Lens = { kind: "all" };
  // Who set _activeLens (#357). Auto-focus uses this to never override a lens the
  // user picked. Starts "auto" so the first activation auto-focus can apply.
  private _lensSource: LensSource = "auto";
  private _activeSort: TrackSort = "default";
  // `workPlan.trackStaleDays` (#428). Display-only: a change re-applies the lens
  // from the cached export, never refetches.
  private _staleDays = DEFAULT_STALE_DAYS;
  // On-demand open-issue fetches for trackless repos (#303), keyed by github
  // slug. `export` doesn't emit untracked for repos with no tracks, so the user
  // fetches them explicitly; we cache the result here and merge it into the repo
  // node's `untracked` on every (re)build. Survives lens/sort re-renders and a
  // full refresh (a snapshot until the user re-fetches), cleared on nothing.
  private readonly _fetchedUntracked = new Map<string, Issue[]>();
  // Last genuinely-successful `untracked` list per repo (github_fetch_errors),
  // keyed by github slug. Updated ONLY from a repo's successful fetch inside
  // _doRefresh — never cleared or overwritten while that repo keeps failing —
  // so mergeStaleUntracked's retention survives any number of consecutive
  // failed refreshes and every re-render path (sort/lens/on-demand fetch),
  // not just the single refresh immediately following a good one (#454 review).
  private readonly _lastGoodUntrackedByRepo = new Map<string, Issue[]>();
  // Auto-slot suggestions (#241), keyed by github slug: the suggested/needsReview
  // buckets parsed from each repo's per-repo answers file, plus the batch_id of
  // the scan they belong to (so a stale answers file from a prior scan is
  // ignored). Populated by setSuggestions when an fs.watch fires or on cold-open.
  private readonly _suggestionsByRepo = new Map<string, SuggestionBuckets>();
  private readonly _batchIdByRepo = new Map<string, string>();
  // Last GitHub-auth probe result (#auth). null before the first probe. Drives
  // the `workPlanGitHubAuthed` context key + lets activation show its one-time
  // toast off the same probe the tree already ran (no second `gh` call).
  private _lastAuth: AuthState | null = null;
  // Epoch ms of the last last-good-snapshot write attempt (#485), null before
  // the first. Throttles persistence; see _saveSnapshot.
  private _lastSnapshotWriteAt: number | null = null;
  private readonly _refreshFlight: SingleFlight;
  // Epoch ms the last refresh (export) finished, success or not (#628). Feeds the
  // background-refresh minimum gap; null before the first refresh completes.
  private _lastRefreshFinishedAt: number | null = null;
  // Set while only this repo's data is current (#673).
  private _scopedTo: string | undefined;
  // Scope of the load running now, so a focus change during it is seen (#673).
  private _loadingScope: string | undefined;
  // True while the first folder lookup runs, so the shared saved tree is not
  // drawn with every repo (#686).
  private _holdForFocus = false;
  // The repos loaded so far, undefined once everything has loaded. The others
  // must not show as empty (#673).
  private _loadedRepos: Set<string> | undefined;

  constructor(
    private readonly load: (repo?: string) => Promise<Export>,
    private readonly checkAuth: () => Promise<AuthState>,
    /** Optional last-good-tree persistence (#485). Omitted in tests and in any
     *  caller that doesn't want cross-reload caching. */
    private readonly snapshotStore?: SnapshotStore,
  ) {
    this._refreshFlight = new SingleFlight(async () => {
      try {
        await this._doRefresh();
      } finally {
        this._lastRefreshFinishedAt = Date.now();
      }
    });
    this._hydrateFromSnapshot();
  }

  /**
   * Seeds the tree from the persisted last-good export (#485) so a window reload
   * during a network blip doesn't blank the view. The activation refresh
   * overwrites this within a second on the happy path; the snapshot only
   * actually SURVIVES when that refresh comes back untrustworthy.
   *
   * Deliberately does not fire the tree-data event — nothing is subscribed yet
   * during construction, and the activation refresh fires one regardless.
   */
  private _hydrateFromSnapshot(): void {
    if (!this.snapshotStore) return;
    const snap = readSnapshot(this.snapshotStore, Date.now());
    if (!snap) return;
    this.cache = snap.export;
    this._filteredCache = applyLens(this.cache, this._activeLens, this.staleOpts);
    this.roots = this._applySortToRepos(
      mergeStaleUntracked(buildTree(this._filteredCache), this._lastGoodUntrackedByRepo),
    );
    // Restore the signed-in context key ONLY on a positive prior state, so the
    // tree can render immediately instead of flashing an onboarding banner while
    // the probe runs. A negative state is never resurrected — that would assert
    // a logout we haven't confirmed this session.
    if (snap.wasAuthenticated) {
      void vscode.commands.executeCommand("setContext", "workPlanGitHubAuthed", true);
      void vscode.commands.executeCommand("setContext", "workPlanConfigured", true);
      void vscode.commands.executeCommand(
        "setContext", "workPlanHasTracks", this.cache.tracks.length > 0,
      );
      void vscode.commands.executeCommand("setContext", "workPlanConfigLoaded", true);
    }
  }

  /** Persists the current export as the last-good snapshot (#485). Throttled,
   *  because a real export runs to hundreds of KB and refreshes can be on a
   *  timer. Best-effort: a storage failure must never break a refresh that
   *  otherwise succeeded. */
  private _saveSnapshot(exp: Export, auth: AuthState): void {
    if (!this.snapshotStore) return;
    const now = Date.now();
    if (!shouldPersist(this._lastSnapshotWriteAt, now)) return;
    // Stamp the attempt regardless of outcome, so an export that can't be
    // persisted isn't re-serialised on every single refresh.
    this._lastSnapshotWriteAt = now;
    try {
      const snap = makeSnapshot(exp, auth, now);
      if (fitsSizeCap(snap)) {
        this.snapshotStore.set(snap);
      } else {
        // Too big to keep current — drop any prior snapshot rather than leave a
        // stale tree we've stopped updating.
        this.snapshotStore.set(undefined);
      }
    } catch {
      /* persistence is an optimisation, never a requirement */
    }
  }

  /** The most recent auth probe result (null before the first refresh). */
  get lastAuth(): AuthState | null {
    return this._lastAuth;
  }

  /**
   * Returns the lens-filtered export (what the tree and panel currently show).
   * Returns null before first refresh. Cached — computed once per refresh/setLens.
   */
  get currentExport(): Export | null {
    return this._filteredCache;
  }

  /** Returns the raw unfiltered export. Use to populate lens choices. */
  get rawExport(): Export | null {
    return this.cache;
  }

  /** Returns the currently active lens. */
  get activeLens(): Lens {
    return this._activeLens;
  }

  /** Returns the currently active sort mode. */
  get activeSort(): TrackSort {
    return this._activeSort;
  }

  /** The stale threshold and a fresh clock reading, for lens derivation (#428). */
  get staleOpts(): StaleOpts {
    return { staleDays: this._staleDays, now: Date.now() };
  }

  /**
   * Applies a new `workPlan.trackStaleDays` (#428). Re-evaluates the lens from
   * the cached export when the Stale lens is active — no CLI refetch. Any other
   * lens is unaffected by the threshold, so nothing re-renders.
   */
  setStaleDays(value: unknown): void {
    const days = normalizeStaleDays(value);
    if (days === this._staleDays) return;
    this._staleDays = days;
    if (this._activeLens.kind === "stale") {
      this.setLens(this._activeLens, "user");
    }
  }

  /**
   * Applies sort to each repo's tracks. Returns a new RepoNode[] with each
   * repo's tracks replaced by the sorted result. Does NOT mutate the input
   * nor the RepoNodes produced by buildTree.
   */
  private _applySortToRepos(repos: RepoNode[]): RepoNode[] {
    return repos.map(repo => ({
      ...repo,
      tracks: sortTracks(repo.tracks, this._activeSort),
    }));
  }

  /**
   * Records an on-demand open-issue fetch for `repo` (#303) and re-renders so
   * the trackless repo shows its Untracked bucket. Works off the cached filtered
   * export — no CLI re-fetch of the whole export.
   */
  setFetchedUntracked(repo: string, issues: Issue[]): void {
    this._fetchedUntracked.set(repo, issues);
    const built = this._filteredCache
      ? mergeStaleUntracked(buildTree(this._filteredCache), this._lastGoodUntrackedByRepo)
      : [];
    this.roots = this._applySortToRepos(mergeFetchedUntracked(built, this._fetchedUntracked));
    this._onDidChangeTreeData.fire();
  }

  /**
   * Records the batch_id of the active auto-slot scan for `repo` (#241), so a
   * later answers-file read can validate the file belongs to this scan. Called by
   * the Suggest Tracks command right after the scan emits its batch.
   */
  setBatchId(repo: string, batchId: string): void {
    this._batchIdByRepo.set(repo, batchId);
  }

  /** The active scan's batch_id for `repo`, or undefined if none scanned yet. */
  getBatchId(repo: string): string | undefined {
    return this._batchIdByRepo.get(repo);
  }

  /** Absolute paths of the directories holding the loaded tracks' files (#589). */
  trackDirs(): string[] {
    const dirs = new Set<string>();
    for (const t of this.cache?.tracks ?? []) {
      if (t.path) dirs.add(dirname(t.path));
    }
    return [...dirs];
  }

  /**
   * Stores freshly-parsed auto-slot suggestions for `repo` (#241) and re-renders
   * so the Suggested / Needs review buckets appear (or clear). Works off the
   * cached filtered export — no CLI re-fetch. Empty buckets are stored too, so a
   * watch event that empties the file removes the buckets.
   */
  setSuggestions(repo: string, buckets: SuggestionBuckets): void {
    this._suggestionsByRepo.set(repo, buckets);
    this._onDidChangeTreeData.fire();
  }

  /** The parsed suggestions for `repo`, or undefined when none have been read. */
  getSuggestions(repo: string): SuggestionBuckets | undefined {
    return this._suggestionsByRepo.get(repo);
  }

  /**
   * Changes the sort mode and re-renders the tree from the cached filtered
   * export. Does not re-fetch from the CLI. Sort is applied to `roots` (tree)
   * only — `currentExport`/`rawExport` are unaffected.
   */
  setSort(mode: TrackSort): void {
    this._activeSort = mode;
    const filtered = this._filteredCache
      ? mergeStaleUntracked(buildTree(this._filteredCache), this._lastGoodUntrackedByRepo)
      : [];
    this.roots = this._applySortToRepos(mergeFetchedUntracked(filtered, this._fetchedUntracked));
    this._onDidChangeTreeData.fire();
  }

  /**
   * Applies a new lens and re-renders the tree (works off the cached export — no
   * CLI re-fetch). `source` records who chose it (#357): user choices are sticky,
   * so an `"auto"` call is a no-op once the user has set a lens. Defaults to
   * `"user"` so every existing call site (the QuickPick, the milestone filter, the
   * "All tracks" reset) marks its lens user-chosen without passing the arg.
   */
  setLens(lens: Lens, source: LensSource = "user"): void {
    if (!lensShouldApply(this._lensSource, source)) return;
    this._lensSource = source;
    this._activeLens = lens;
    this._filteredCache = this.cache ? applyLens(this.cache, lens, this.staleOpts) : null;
    this.roots = this._applySortToRepos(
      mergeFetchedUntracked(
        this._filteredCache
          ? mergeStaleUntracked(buildTree(this._filteredCache), this._lastGoodUntrackedByRepo)
          : [],
        this._fetchedUntracked,
      ),
    );
    this._onDidChangeTreeData.fire();
    // Leaving the focused repo: the others are old, so load everything (#673).
    // A load still running counts too; refresh() queues one run behind it.
    const scoped = this._loadingScope ?? this._scopedTo;
    if (scoped && !(lens.kind === "repo" && lens.repo === scoped)) {
      void this.refresh();
    }
  }

  /**
   * Re-arms auto-focus by clearing a prior user override (#357). Called when the
   * workspace folders change, so opening a different folder can auto-focus again.
   * State-only — no re-render. A plain refresh() deliberately does NOT call this,
   * so a background poll can never clobber the lens the user chose.
   */
  resetLensSource(): void {
    this._lensSource = "auto";
  }

  /** Epoch ms GitHub's rate limit resets while issue data is paused, else null (#630). */
  get rateLimitPausedUntil(): number | null {
    return pausedUntilMs(this.cache, Date.now());
  }

  /** Epoch ms the last refresh finished (#628), null if none has yet. */
  get lastRefreshFinishedAt(): number | null {
    return this._lastRefreshFinishedAt;
  }

  /**
   * Fetches fresh data from the CLI and fires a tree refresh.
   * Concurrent calls coalesce onto the in-flight run (with a trailing run so
   * the last caller always sees fresh data). Errors propagate to the caller
   * (extension.ts wraps with showErrorMessage).
   */
  async refresh(): Promise<void> {
    return this._refreshFlight.run();
  }

  /**
   * Background-poll variant of refresh() (#423): starts a refresh only when
   * none is in flight and never queues a trailing run. Resolves false when the
   * tick was skipped.
   */
  async refreshIfIdle(): Promise<boolean> {
    return this._refreshFlight.runIfIdle();
  }

  /**
   * The actual fetch+render work. Wrapped in a VS Code progress indicator so
   * the Tracks view shows a native progress bar while the CLI is running.
   * Errors propagate out of withProgress → out of this method → through
   * SingleFlight → to the refresh() caller.
   *
   * Three-state gate (#398):
   *  1. CLI missing (cliPresent false) — authoritative; clear tree, no-cli banner.
   *  2. Not authenticated:
   *     a. Transient probe error (probeOk false) + last-good tree exists → keep tree.
   *     b. Authoritative logged-out (probeOk true) OR no last-good → clear tree.
   *  3. Authenticated — run export; keep last-good on load failure.
   *
   * 2a is the common case, not the exotic one (#485): `gh auth status` validates
   * the token over the network, so every sleep/VPN blip lands here. It depends on
   * a last-good tree existing, which is why the export is persisted across
   * reloads (see _hydrateFromSnapshot) — without that, the first refresh after a
   * window reload has no cache to protect and falls through to 2b.
   *
   * viewsWelcome is driven off CONFIG state (repos present) not tracks.length, so a
   * configured-but-empty user never sees "No repos yet" onboarding (#398).
   */
  private async _doRefresh(): Promise<void> {
    await vscode.window.withProgress(
      { location: { viewId: "workPlan.tree" } },
      async () => {
        // Probe GitHub auth FIRST (#auth). Without it, the export below returns
        // tracks with zeroed issues and unknown visibility — a misleading
        // "empty but working" tree.
        const auth = await this.checkAuth();
        this._lastAuth = auth;
        this._setAuthContext(auth);

        // 1. CLI missing — authoritative "install the CLI" state. Clear tree.
        if (!auth.cliPresent) {
          this.roots = [];
          void vscode.commands.executeCommand("setContext", "workPlanLoadError", false);
          this._onDidChangeTreeData.fire();
          return;
        }

        // 2. Not authenticated.
        if (!auth.authenticated) {
          if (!auth.probeOk && this.cache !== null) {
            // Transient probe error AND we have a last-good tree — keep it.
            // Surface a subtle load-error indicator so the user knows the tree
            // may be stale, but don't wipe it with an onboarding banner.
            void vscode.commands.executeCommand("setContext", "workPlanLoadError", true);
            this._onDidChangeTreeData.fire();
            return;
          }
          // Authoritative not-signed-in (probeOk true), or no last-good tree.
          // Clear the tree so the connect banner renders.
          this.roots = [];
          void vscode.commands.executeCommand("setContext", "workPlanLoadError", false);
          this._onDidChangeTreeData.fire();
          return;
        }

        // 3. Authenticated — load export.
        let loaded: import("./model.ts").Export;
        try {
          const lens = this._activeLens;
          this._loadingScope = lens.kind === "repo" ? lens.repo : undefined;
          loaded = await this.load(this._loadingScope);
        } catch {
          // Load failed (CLI error, parse failure, etc.).
          if (this.cache !== null) {
            // Keep last-good tree; surface load-error indicator.
            void vscode.commands.executeCommand("setContext", "workPlanLoadError", true);
            this._onDidChangeTreeData.fire();
          } else {
            // No last-good tree — show empty view with error context.
            this.roots = [];
            void vscode.commands.executeCommand("setContext", "workPlanLoadError", true);
            this._onDidChangeTreeData.fire();
          }
          return;
        } finally {
          this._loadingScope = undefined;
        }

        // A rate-limit-skipped export has no issue data: keep the last-good
        // issues instead of blanking the tree (#630).
        loaded = keepLastGoodIssues(loaded, this.cache);
        this._scopedTo = loaded.scope;
        if (!loaded.scope) this._loadedRepos = undefined;
        else if (!this.cache) this._loadedRepos = new Set([loaded.scope]);
        else this._loadedRepos?.add(loaded.scope);
        loaded = mergeScopedExport(loaded, this.cache);
        this.cache = loaded;
        // Persist it as the last-good tree so a reload during a later network
        // blip has something to fall back on (#485).
        this._saveSnapshot(loaded, auth);
        // Update the per-repo last-good cache from every repo that fetched
        // successfully THIS round (export.py omits a failed repo from
        // `untracked` entirely, so every entry here is genuinely fresh data).
        // A repo currently failing is left untouched — its prior entry (if
        // any) survives — so retention works across any number of
        // consecutive failed refreshes, not just the one right after a good
        // fetch (#454 review).
        for (const entry of loaded.untracked ?? []) {
          this._lastGoodUntrackedByRepo.set(entry.repo, entry.issues);
        }
        void vscode.commands.executeCommand("setContext", "workPlanLoadError", false);
        this._filteredCache = applyLens(this.cache, this._activeLens, this.staleOpts);
        this.roots = this._applySortToRepos(
          mergeFetchedUntracked(
            mergeStaleUntracked(buildTree(this._filteredCache), this._lastGoodUntrackedByRepo),
            this._fetchedUntracked,
          ),
        );
        this._onDidChangeTreeData.fire();

        // Drive viewsWelcome off CONFIG state (repos present OR tracks present)
        // so a configured-but-empty user never sees "No repos yet" onboarding.
        // Use the RAW (unfiltered) data so an active lens that hides everything
        // doesn't incorrectly flip these flags.
        const configured =
          (this.cache.repos?.length ?? 0) > 0 || this.cache.tracks.length > 0;
        void vscode.commands.executeCommand("setContext", "workPlanConfigured", configured);
        void vscode.commands.executeCommand(
          "setContext",
          "workPlanHasTracks",
          this.cache.tracks.length > 0,
        );
        void vscode.commands.executeCommand("setContext", "workPlanConfigLoaded", true);
      },
    );
  }

  /** Sets the `workPlanGitHubAuthed` context key that gates the Tracks
   *  viewsWelcome banners: `true` (signed in), `false` (gh present, not signed
   *  in), `"no-gh"` (gh not installed), `"no-cli"` (the work-plan CLI itself
   *  wasn't found on PATH — #402; the most common Remote-WSL failure), or
   *  `"probe-error"` (the CLI ran but returned no trustworthy answer — a runtime
   *  / dependency problem, NOT a sign-in state; e.g. an older launcher gating the
   *  probe behind a missing yq). Order matters: a missing CLI means we never
   *  reached gh; an untrustworthy probe means `ghPresent`/`false` are guesses, so
   *  both are checked before the authoritative signed-out value. */
  private _setAuthContext(auth: AuthState): void {
    const value: boolean | string = auth.authenticated
      ? true
      : !auth.cliPresent
        ? "no-cli"
        : !auth.probeOk
          ? "probe-error"
          : auth.ghPresent
            ? false
            : "no-gh";
    void vscode.commands.executeCommand("setContext", "workPlanGitHubAuthed", value);
  }

  get holdingForFocus(): boolean {
    return this._holdForFocus;
  }

  /** Draws no repos while the first folder lookup runs (#686). Releasing redraws. */
  holdForFocus(on: boolean): void {
    if (this._holdForFocus === on) return;
    this._holdForFocus = on;
    this._onDidChangeTreeData.fire();
  }

  getChildren(element?: TreeNode): TreeNode[] {
    if (!element) {
      if (this._holdForFocus) return [];
      // Root: return the cached repo nodes (empty [] before first refresh).
      return this.roots;
    }
    if (element.kind === "repo") {
      const untrackedGroup: UntrackedGroupNode[] =
        element.untracked.length > 0
          ? [{ kind: "untrackedGroup", repo: element.repo, issues: element.untracked }]
          : [];

      // Read-only tier-duplicate advisory (#361), pinned at the top of the repo
      // so the "exists in both tiers" condition is visible at a glance instead
      // of buried in unread stderr. No command — cleanup stays in the CLI.
      const tierDupWarn: TierDupWarningNode[] =
        element.tierDuplicates.length > 0
          ? [{
              kind: "tierDupWarning",
              repo: element.repo,
              folder: element.folder,
              count: element.tierDuplicates.length,
              safeCount: element.tierDuplicates.filter(d => d.safe).length,
            }]
          : [];

      // A configured-but-empty repo (#288): the dimmed "add a track" affordance,
      // plus — for a real repo (has a slug to query) — an on-demand fetch of its
      // open issues (#303), since `export` doesn't emit untracked for a trackless
      // repo. After a fetch, the Untracked bucket renders alongside.
      if (element.tracks.length === 0) {
        // The "add a track" empty-state must only show for a repo that is
        // genuinely empty in the RAW (unfiltered) export. A repo with tracks in
        // the raw data but zero here is hidden by an active lens — rendering
        // "No tracks yet — add one" for it reads as data loss (the repo-lens
        // "my tracks vanished" bug). applyLens already drops lens-filtered repos
        // from the forwarded `repos` list, so post-fix such a node shouldn't
        // reach here at all; this is the belt-and-suspenders guard against any
        // future lens that forwards a repo with no surviving track.
        if (this._loadedRepos && !this._loadedRepos.has(element.repo)) {
          return tierDupWarn; // not loaded yet (#673)
        }
        const genuinelyEmpty =
          !this.cache || !this.cache.tracks.some(t => t.repo === element.repo);
        const children: TreeNode[] = [
          ...tierDupWarn,
          ...(genuinelyEmpty
            ? [{ kind: "emptyRepo", repo: element.repo, folder: element.folder } as TreeNode]
            : []),
          ...untrackedGroup,
        ];
        if (element.repo !== "(no repo)") {
          children.push({
            kind: "fetchUntracked",
            repo: element.repo,
            fetched: this._fetchedUntracked.has(element.repo),
            count: element.untracked.length,
          });
        }
        return children;
      }
      return [...tierDupWarn, ...element.tracks, ...untrackedGroup];
    }
    if (element.kind === "untrackedGroup") {
      // Auto-slot suggestion sub-buckets (#241) nest as the FIRST children of the
      // Untracked group, ahead of the plain untracked issues. They appear only
      // after the user explicitly runs Suggest Tracks for this repo (nothing
      // generates them in the background), so the explicit command IS the opt-in
      // — there's no separate enable setting to forget (#373 follow-up).
      const children: TreeNode[] = [];
      // Issue numbers surfaced in a suggestion sub-bucket are removed from the
      // plain list below, so a suggested issue shows in ONE place, not two.
      const bucketed = new Set<number>();
      const buckets = this._suggestionsByRepo.get(element.repo);
      if (buckets) {
        if (buckets.suggested.length > 0) {
          children.push({ kind: "suggestedGroup", repo: element.repo, suggestions: buckets.suggested });
          for (const s of buckets.suggested) bucketed.add(s.issueNumber);
        }
        if (buckets.needsReview.length > 0) {
          children.push({ kind: "needsReviewGroup", repo: element.repo, suggestions: buckets.needsReview });
          for (const s of buckets.needsReview) bucketed.add(s.issueNumber);
        }
      }
      return [
        ...children,
        ...element.issues
          .filter(issue => !bucketed.has(issue.number))
          .map((issue): UntrackedIssueNode => ({ kind: "untrackedIssue", repo: element.repo, issue })),
      ];
    }
    if (element.kind === "suggestedGroup") {
      const untracked = this.roots.find(r => r.repo === element.repo)?.untracked ?? [];
      return element.suggestions.map(s => suggestedIssueNode(element.repo, s, untracked, "suggested"));
    }
    if (element.kind === "needsReviewGroup") {
      const untracked = this.roots.find(r => r.repo === element.repo)?.untracked ?? [];
      return element.suggestions.map(s => suggestedIssueNode(element.repo, s, untracked, "needsReview"));
    }
    // TrackNode, UntrackedIssueNode, or SuggestedIssueNode — leaves; no children.
    return [];
  }

  /**
   * Parent lookup — required for `TreeView.reveal()` (used by Reveal-in-tree
   * from the search results panel, #272). Only the track→repo and
   * untracked→repo edges are needed in practice; repos are roots.
   */
  getParent(
    element: TreeNode,
  ): RepoNode | UntrackedGroupNode | undefined {
    if (element.kind === "repo") return undefined;
    if (element.kind === "emptyRepo") {
      return this.roots.find(r => r.repo === element.repo);
    }
    if (element.kind === "track") {
      return this.roots.find(r => r.tracks.includes(element));
    }
    if (element.kind === "untrackedGroup") {
      return this.roots.find(r => r.repo === element.repo);
    }
    if (element.kind === "fetchUntracked") {
      return this.roots.find(r => r.repo === element.repo);
    }
    if (element.kind === "tierDupWarning") {
      return this.roots.find(r => r.repo === element.repo);
    }
    // suggestedGroup / needsReviewGroup / suggestedIssue → the repo's Untracked
    // group (the suggestion sub-buckets and their issues all nest under it).
    if (
      element.kind === "suggestedGroup" ||
      element.kind === "needsReviewGroup" ||
      element.kind === "suggestedIssue"
    ) {
      const repoNode = this.roots.find(r => r.repo === element.repo);
      if (repoNode) {
        return { kind: "untrackedGroup", repo: repoNode.repo, issues: repoNode.untracked };
      }
      return undefined;
    }
    // untrackedIssue → its group
    const repoNode = this.roots.find(r => r.repo === element.repo);
    if (repoNode && repoNode.untracked.length > 0) {
      return { kind: "untrackedGroup", repo: repoNode.repo, issues: repoNode.untracked };
    }
    return undefined;
  }

  /**
   * Finds the live TrackNode for a (name, repo) pair among the current roots, so
   * callers can hand the exact instance to `TreeView.reveal()`. Returns null when
   * the track isn't visible (e.g. filtered out by the active lens).
   */
  findTrackNode(name: string, repo: string | null): TrackNode | null {
    for (const r of this.roots) {
      for (const t of r.tracks) {
        if (t.name === name && (repo === null || t.repo === repo)) {
          return t;
        }
      }
    }
    return null;
  }

  getTreeItem(node: TreeNode): vscode.TreeItem {
    if (node.kind === "repo") {
      return this._repoTreeItem(node);
    }
    if (node.kind === "emptyRepo") {
      return this._emptyRepoTreeItem(node);
    }
    if (node.kind === "fetchUntracked") {
      return this._fetchUntrackedTreeItem(node);
    }
    if (node.kind === "untrackedGroup") {
      return this._untrackedGroupTreeItem(node);
    }
    if (node.kind === "untrackedIssue") {
      return this._untrackedIssueTreeItem(node);
    }
    if (node.kind === "tierDupWarning") {
      return this._tierDupWarningTreeItem(node);
    }
    if (node.kind === "suggestedGroup") {
      return this._suggestedGroupTreeItem(node);
    }
    if (node.kind === "needsReviewGroup") {
      return this._needsReviewGroupTreeItem(node);
    }
    if (node.kind === "suggestedIssue") {
      return this._suggestedIssueTreeItem(node);
    }
    return this._trackTreeItem(node);
  }

  private _tierDupWarningTreeItem(node: TierDupWarningNode): vscode.TreeItem {
    const item = new vscode.TreeItem(
      `${node.count} track${node.count === 1 ? "" : "s"} duplicated across tiers`,
      vscode.TreeItemCollapsibleState.None,
    );
    const cmd = node.folder ? `dedupe-tiers --repo=${node.folder}` : "dedupe-tiers";
    item.description = cmd;
    item.iconPath = new vscode.ThemeIcon(
      "warning",
      new vscode.ThemeColor("list.warningForeground"),
    );
    item.contextValue = "workPlanTierDupWarning";
    const md = new vscode.MarkdownString(undefined, true);
    md.appendMarkdown(tierDupTooltipMarkdown({ count: node.count, safeCount: node.safeCount, cmd }));
    item.tooltip = md;
    return item;
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private _repoTreeItem(node: RepoNode): vscode.TreeItem {
    const expand = shouldExpandRepos(
      this.roots.length,
      vscode.workspace
        .getConfiguration("workPlan")
        .get<boolean>("expandReposByDefault", false)
    );
    const item = new vscode.TreeItem(
      node.repo,
      expand
        ? vscode.TreeItemCollapsibleState.Expanded
        : vscode.TreeItemCollapsibleState.Collapsed
    );
    item.description = node.fetchFailed
      ? `${repoDescription(node)} · ⚠ GitHub fetch failed`
      : repoDescription(node);
    item.contextValue = node.hasPlanBranch ? "workPlanRepo planBranch" : "workPlanRepo";
    item.iconPath = new vscode.ThemeIcon("repo");
    if (node.fetchFailed) {
      item.tooltip =
        "GitHub fetch failed for this repo's open issues — showing last known data. " +
        "Run the refresh command to retry.";
    }
    return item;
  }

  private _trackTreeItem(node: TrackNode): vscode.TreeItem {
    const item = new vscode.TreeItem(
      node.name,
      vscode.TreeItemCollapsibleState.None
    );

    // Visibility × tier badge (#259): a codicon cluster prefixing the description,
    // loud only for the public+shared "exposed" state.
    const badge = visibilityTierBadge(node.track);
    // "N open · C/T" — the closed/total count (#220) makes progress glanceable
    // in the tree (the detail panel has the bar). Reference scope (if any)
    // carries its own open count so a 0-owned convergence track doesn't read
    // as "nothing to do" when its references are still open (#462 follow-up).
    const counts = trackCountsLabel(node);
    // 🧹 marks a track flagged as a cleanup candidate (#328/#329/#330) — a
    // reversible frontmatter flag, surfaced alongside the visibility/tier badge.
    const cleanup = node.track.cleanup_candidate ? " 🧹" : "";
    // 📦 marks an archived-tier track (#328), shown only under the Show-archived
    // toggle. It's greyed (muted icon) and offers Unarchive instead of the
    // active-track actions.
    const archivedMark = node.track.archived ? "📦 " : "";
    item.description = node.hint
      ? `${archivedMark}${badge.descriptionPrefix}  ${counts}  ${node.hint}${cleanup}`
      : `${archivedMark}${badge.descriptionPrefix}  ${counts}${cleanup}`;

    const { icon, color } = categoryIcon(node.category);
    // Archived tracks read as set-aside: an archive glyph in the muted token.
    item.iconPath = node.track.archived
      ? new vscode.ThemeIcon("archive", new vscode.ThemeColor("descriptionForeground"))
      : new vscode.ThemeIcon(icon, new vscode.ThemeColor(color));

    item.contextValue = node.track.archived ? "workPlanTrackArchived" : "workPlanTrack";
    // MarkdownString (supportThemeIcons) so the $(icon) glyphs render in the tooltip.
    const tip = new vscode.MarkdownString(undefined, true);
    const reference = node.track.reference_rollup;
    const referenceOpen = reference?.open ?? 0;
    const referenceTotal = referenceOpen + (reference?.closed ?? 0);
    // The context menu is the only place the track's actions live, and menu
    // entries can't carry hover text — so the tooltip teaches the interaction model.
    // Untrusted values (name, status, cleanup reason) are escaped by the builder.
    tip.appendMarkdown(trackTooltipMarkdown({
      name: node.name,
      status: node.status,
      open: node.open,
      referenceOpen,
      referenceTotal,
      badgeMarkdown: badge.tooltipMarkdown,
      cleanupCandidate: !!node.track.cleanup_candidate,
      cleanupReason: node.track.cleanup_reason,
      activity: describeActivity(node.track, Date.now()),
      stale: isStaleTrack(node.track, this._staleDays, Date.now()),
      nextUp: node.track.next_up ?? [],
    }));
    item.tooltip = tip;

    item.command = {
      command: "workPlan.openTrack",
      title: "Open Track",
      arguments: [node.track],
    };

    return item;
  }

  private _emptyRepoTreeItem(node: EmptyRepoNode): vscode.TreeItem {
    const item = new vscode.TreeItem(
      "No tracks yet — add one",
      vscode.TreeItemCollapsibleState.None,
    );
    // Dimmed/italic via the resource-label theme; ThemeIcon("add") signals the
    // affordance. Clicking starts a New Track prefilled for THIS repo.
    item.description = "";
    item.iconPath = new vscode.ThemeIcon("add");
    item.contextValue = "workPlanEmptyRepo";
    item.tooltip = node.repo === "(no repo)"
      ? "Add a track"
      : `Add a track to ${node.repo}`;
    item.command = {
      command: "workPlan.newTrack",
      title: "New Track",
      // Hand newTrack a RepoNode-shaped arg so it can prefill the github slug.
      arguments: [this._repoNodeFor(node)],
    };
    return item;
  }

  /** Reconstructs a minimal RepoNode from an empty-state child so the click
   *  hands newTrack the same prefill arg as a context-menu invocation. */
  private _repoNodeFor(node: EmptyRepoNode): RepoNode {
    return (
      this.roots.find(r => r.repo === node.repo) ?? {
        kind: "repo",
        repo: node.repo,
        isPublic: false,
        tier: "private",
        tracks: [],
        untracked: [],
        tierDuplicates: [],
        folder: node.folder,
        hasLocal: false,
        hasPlanBranch: false,
        fetchFailed: false,
      }
    );
  }

  private _fetchUntrackedTreeItem(node: FetchUntrackedNode): vscode.TreeItem {
    const label = node.fetched
      ? node.count > 0
        ? "Refresh open issues"
        : "No open issues — re-check"
      : "Fetch open issues";
    const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
    item.iconPath = new vscode.ThemeIcon("cloud-download");
    item.contextValue = "workPlanFetchUntracked";
    item.tooltip =
      `Fetch this repo's open GitHub issues (issues in no track) for ${node.repo}. ` +
      "export doesn't pull these automatically for a repo with no tracks.";
    item.command = {
      command: "workPlan.fetchOpenIssues",
      title: "Fetch open issues",
      arguments: [{ repo: node.repo }],
    };
    return item;
  }

  private _untrackedGroupTreeItem(node: UntrackedGroupNode): vscode.TreeItem {
    const item = new vscode.TreeItem(
      "Untracked",
      vscode.TreeItemCollapsibleState.Collapsed
    );
    item.description = `${node.issues.length}`;
    item.iconPath = new vscode.ThemeIcon("circle-slash");
    item.contextValue = "workPlanUntrackedGroup";
    item.tooltip = `${node.issues.length} open issue(s) in no track`;
    return item;
  }

  private _untrackedIssueTreeItem(node: UntrackedIssueNode): vscode.TreeItem {
    const item = new vscode.TreeItem(
      `#${node.issue.number}  ${node.issue.title}`,
      vscode.TreeItemCollapsibleState.None
    );
    item.iconPath = new vscode.ThemeIcon("issue-opened");
    item.contextValue = "workPlanUntrackedIssue";
    item.tooltip = node.issue.title;
    item.command = {
      command: "workPlan.openIssue",
      title: "Open Issue",
      arguments: [{ repo: node.repo, number: node.issue.number }],
    };
    return item;
  }

  // --- Auto-slot suggestion nodes (#241) ---

  private _suggestedGroupTreeItem(node: SuggestedGroupNode): vscode.TreeItem {
    const item = new vscode.TreeItem(
      "Suggested",
      vscode.TreeItemCollapsibleState.Expanded,
    );
    const offline = this._suggestionsByRepo.get(node.repo)?.source === "heuristic";
    item.description = offline ? `${node.suggestions.length} · offline` : `${node.suggestions.length}`;
    item.iconPath = new vscode.ThemeIcon("sparkle");
    item.contextValue = "workPlanSuggestedGroup";
    item.tooltip =
      `${node.suggestions.length} issue(s) with a confident track suggestion — ` +
      "accept individually, or Accept All from the right-click menu." +
      (offline ? "\n\nOffline matches (no AI) — lower-trust; review before accepting." : "");
    return item;
  }

  private _needsReviewGroupTreeItem(node: NeedsReviewGroupNode): vscode.TreeItem {
    const item = new vscode.TreeItem(
      "Needs review",
      vscode.TreeItemCollapsibleState.Collapsed,
    );
    item.description = `${node.suggestions.length}`;
    item.iconPath = new vscode.ThemeIcon("sparkle");
    item.contextValue = "workPlanNeedsReviewGroup";
    item.tooltip =
      `${node.suggestions.length} lower-confidence or close-call suggestion(s) — ` +
      "no one-click accept; click an issue to open it and decide.";
    return item;
  }

  private _suggestedIssueTreeItem(node: SuggestedIssueNode): vscode.TreeItem {
    const item = new vscode.TreeItem(
      `#${node.issue.number}  ${node.issue.title}`,
      vscode.TreeItemCollapsibleState.None,
    );
    // Lead with the rationale + target track, NOT the percentage (the spec keeps
    // the number out of the at-a-glance label; it lives in the tooltip only).
    const rationale = node.rationale.trim();
    item.description = rationale
      ? `→ ${node.suggestedTrack} · ${rationale}`
      : `→ ${node.suggestedTrack}`;
    item.iconPath = new vscode.ThemeIcon("lightbulb");
    item.contextValue =
      node.tier === "suggested" ? "workPlanSuggestedIssue" : "workPlanNeedsReviewIssue";

    const pct = Math.round(node.confidence * 100);
    const tip = new vscode.MarkdownString(undefined, true);
    tip.appendMarkdown(suggestedIssueTooltipMarkdown({
      number: node.issue.number,
      title: node.issue.title,
      suggestedTrack: node.suggestedTrack,
      runnerUp: node.runnerUp,
      confidencePct: pct,
      margin: node.margin,
      rationale,
    }));
    item.tooltip = tip;

    // A "Suggested" (one-click) issue opens the accept QuickPick on click; a
    // "Needs review" issue opens the issue itself (no one-click accept).
    item.command =
      node.tier === "suggested"
        ? { command: "workPlan.acceptSuggestion", title: "Accept suggestion", arguments: [node] }
        : { command: "workPlan.openIssue", title: "Open Issue", arguments: [{ repo: node.repo, number: node.issue.number }] };

    return item;
  }
}
