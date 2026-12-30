# Changelog

All notable changes to the **Work Plan Viewer** VS Code extension. Shown on
the Marketplace listing's Changelog tab. See [`README.md`](./README.md#status)
for the fuller narrative (including releases before this file started); new
entries land here going forward on every publish, alongside the `## Status`
line in `README.md`.

## [0.30.0] - 2026-12-30

Update the CLI to get the changes to `/work-plan` itself.

### Added

- **Start in Agent.** Right-click a track, or use the ▷ icon on its row, to
  open Claude CLI, Claude Code App, Codex CLI or Codex App with the track's
  summary ready and not sent. Codex CLI cannot be pre-filled: paste the summary.

### In the CLI

- `resume-hook enable` adds a short note about where you left off when a Claude
  Code session starts. It is off until you turn it on.
- `close-issue --verify` runs a check you give, and closes the issue only if it
  passes.

## [0.29.0] - 2026-12-29

These changes need an updated CLI.

### Added

- **Filter the Pull Requests view.** Use the filter button to hide bot pull
  requests or drafts, show only yours and those waiting for your review, or
  include pull requests closed or merged in the last 14 days. The view keeps
  your choice.

### Fixed

- Moving an issue that was already in the target track now removes it from its
  old track.
- `batch-slot` looks up milestones several at a time, so large batches finish
  sooner.
- The `/work-plan` skill now tells agents to slot or move many issues in one
  command.

## [0.28.1] - 2026-12-27

### Fixed

These changes need an updated CLI. With an older CLI the menus stay as they were.

- **Sync Shared Plan** and **Take Tracks Local-Only** appear only on repos with
  a separate plan branch. They always failed on repos that keep the shared plan
  in their normal checkout.
- **Publish to Team** on such a repo says how to share the track by hand. It no
  longer promises to push to a plan branch that does not exist.
- Messages on such a repo no longer suggest `plan-branch init`, which can point
  the Tracks view at a new, empty branch.

## [0.28.0] - 2026-12-26

### Added

- **Confirm Verdict on several plans.** Select plans in the Plans view, choose
  **Confirm Verdict…** and pick one verdict for all of them. Plans that already
  have a confirmed verdict do not change.
- **Undo on several plans.** Clear Confirmation, Clear Baseline, Clear Saved
  Acknowledgment, Un-acknowledge and Restore to Live work on a selection.
- **Refresh Plans.** Right-click a repo in the Plans view to rescan that repo
  only.

### Changed

- Stamp Baseline skips plans it cannot watch and says how many. These are plans
  that list no files in the repo and plans with a confirmed verdict.
- A bulk Stamp Baseline asks once per public repo, and one failed file no longer
  stops the rest.

### Fixed

- Clear Confirmation, Clear Saved Acknowledgment and Un-acknowledge appear on
  shipped plans. They were hidden there.

## [0.27.1] - 2026-12-20

### Fixed

- Empty editor windows wait for a project folder before loading Work Plan
  repositories. Tracks shows an open-folder prompt while it waits.
- Tracks waits for the initial repo-focus lookup before showing repository
  rows in a new workspace. Setup prompts wait for a configuration result.

### Documentation

- Added screenshots for Full Map, Critical Path, and Pull Requests, along
  with examples of the three Critical Path clipboard formats.

## [0.27.0] - 2026-12-16

### Added

- **Refresh PRs.** Right-click a repo in the Pull Requests view to reload that
  repo only.
- **Number and title on hover.** A pull request's hover text starts with its
  number and full title, which a narrow sidebar cuts off in the row.

### Fixed

- **Repo focus applies at once.** Pull Requests no longer keeps every repo on
  screen while the focused repo loads. Startup applies the focus stored for the
  workspace before the saved tree is drawn.

### Security

- Updated DOMPurify, minimatch and semver. The graph's Mermaid file is now built
  from the installed packages, so it gets the DOMPurify update too.

## [0.26.1] - 2026-12-16

### Changed

- **Faster repo focus.** While one repo is focused, the viewer loads that repo
  only. The other repos keep their last loaded data until you leave the focus.
  It needs the matching CLI; an older CLI still loads every repo.

## [0.26.0] - 2026-12-16

### Added

- **Pull Requests view.** A read-only list between Tracks and Plans shows each
  repo's open pull requests as `status · title  #number`. It needs a CLI with
  `list-prs`; with an older CLI, the view asks you to update it.
- **Timed pull of the shared plan.** `workPlan.sharedPlanSyncInterval` (off by
  default) pulls teammates' plan changes every 5 minutes, 15 minutes or hour.
  It only fast-forwards the plan branch, and takes turns with the extension's
  own commands.

### Changed

- **Updated the graph library** to Mermaid 12.4.1, and updated development
  dependencies.

## [0.25.2] - 2026-12-03

### Fixed

- **Pick lists show issue and track text as written.** Issue titles, track
  names and milestones in pick lists can no longer draw a theme icon.

## [0.25.1] - 2026-12-02

### Fixed

- **Safer handling of text and numbers from issues, tracks and plans.** Hover
  text and numbers shown in the viewer are now escaped or checked before they
  are displayed, Next Up entries must be valid issue numbers, and the viewer no
  longer acts on an issue from a view that has been replaced. Update the CLI to
  get the matching Next Up check at export.

## [0.25.0] - 2026-12-02

### Added

- **Refreshes pause when your GitHub budget runs low.** Below 250 requests left,
  automatic refreshes stop until the limit resets, the tree shows when they
  resume, and the issue data you already have stays on screen. Manual refresh
  still works.

### Changed

- **Far fewer background refreshes.** Saving a track no longer starts a chain of
  exports, and refreshes triggered close together merge into one.
- **A refresh costs about 50 GitHub requests instead of 500–1,000.** The CLI no
  longer falls back to one request per issue when a batch fails.

### Security

- Closing, renaming or pushing a track now refuses symlinked files and asks for
  approval when a push would go to a public repo or include other pending
  commits.

## [0.24.2] - 2026-11-26

### Fixed

- **Critical path's issue chain shows names, not internal ids.** Linked tracks,
  issues from outside the tracks, the “done that blocked this” item and the
  hidden-issues box showed codes such as `k_0`, on screen and in copied text.
  Long names now wrap.

## [0.24.1] - 2026-11-26

### Security

- **Updated the graph library (Mermaid 12.3.0).** It includes a newer version
  of the library it uses to clean unsafe content, which addresses two published
  advisories (GHSA-55q2-fjhq-7xh7, medium; GHSA-6688-9rhm-gjv2, low). We have
  not determined whether the viewer was exposed to either.

## [0.24.0] - 2026-11-26

### Added

- **Choose which issue states you see (#598).** New **Issue state** checkboxes
  beside the graph buttons apply to Focus on track, Full map, Critical path and
  the issue tables, replacing "Show closed" and the "Done" status choice.
- **Sort and filter the issue table from its headings (#598).** Every column
  sorts, within each milestone group. Title filters by the text it contains,
  State changes the Issue state setting, and Assignee is a checklist that
  includes Unassigned. Your choices stay through a refresh.
- **Lock the graph (#597).** A padlock button stops the mouse wheel and
  dragging from moving or zooming the graph, so the wheel scrolls the page. A
  locked graph keeps its zoom and position through a refresh. The same button
  unlocks it.

### Changed

- **Only open issues show to start.** Check **Closed** to see closed issues.
  Your choice is kept while the viewer panel is open.

### Fixed

- **Milestone groups no longer look empty in long tracks.** With more than 50
  issues, rows past the limit stay in their own group.
- **The graph header fits a narrow panel.** It wraps onto more lines instead of
  overlapping or running off the edge.

## [0.23.1] - 2026-11-14

### Fixed

- **Slotted issues no longer stay in Untracked (#589).** The viewer now watches
  your track files, so a `work-plan slot` (or any edit) run from a terminal
  refreshes the tree within a couple of seconds, without a manual refresh. An
  issue that is in a track never shows under Untracked.

## [0.23.0] - 2026-11-12

### Added

- **Take Tracks Local-Only (#349).** Right-click a repo and choose **Take Tracks
  Local-Only…** to move all of its shared tracks back to your private notes and
  off the shared plan branch. The confirm says how many tracks move and warns
  that earlier versions stay in the branch's git history (louder for a public
  repo). Needs a CLI from this release.

### Fixed

- **The activity-bar badge follows the repo you focus (#580).** With one repo
  focused, the badge now counts only that repo's blocked tracks or open issues
  instead of every repo's.

## [0.22.0] - 2026-11-11

### Added

- **Owner, status and milestone in the critical path (#554, #555, #556).** Each
  issue shows who owns it, where it is (not started, in progress, in review,
  done) and its milestone, on the graph and in the text flow and copied flows.
  Three new filters sit beside Track: Owner (with Unassigned), Status (with "Not
  started and startable") and Milestone (with No milestone). A milestone filter
  keeps the open issues upstream that still gate it, drawn dashed, and says how
  many are left. Status is written out, separate from the blocked and waiting
  marks. "In review" means an open, non-draft pull request in the same repo that
  says Fixes, Closes or Resolves for the issue, or one linked by hand. Needs a
  CLI from this release for "in review". With an older CLI the In review filter
  is greyed out, and a note says the CLI is too old.
- **Progress summary per track and milestone (#557).** A collapsible section at
  the top of the critical-path panel shows closed of total with a bar, how many
  issues are ready to start, in progress, waiting (1 step) and stuck (2+ steps),
  the next issues to pick up, and the issues that hold up the most other work.
  The headline in the summary line answers "how far along are we".
- **Sync Shared Plan (#426).** Right-click a repo, choose **Sync Shared Plan**,
  and the shared plan branch fast-forwards to a teammate's pushed changes. It
  never touches a worktree with uncommitted changes or one that has diverged; it
  says what to run instead. Needs a CLI from this release.

### Fixed

- **Roll-up headers wrap at spaces (#573).** "In progress" no longer breaks
  mid-word in narrow panels.

## [0.21.1] - 2026-11-09

### Fixed

- **Suggest Tracks (with AI) sends the agent everything it needs (#563).** The
  prompt used to carry only the instructions, so the agent answered that the
  batch id, the existing tracks and the untracked issues were missing. The
  prompt now includes all three. Needs a CLI from this release; an older CLI
  still sends the short prompt.

### Security

- Updated bundled dompurify to 3.4.17 (three advisories, one critical) and the
  packaging tools' qs, minimatch and msal-node dependencies. `npm audit` now
  reports no vulnerabilities.

## [0.21.0] - 2026-10-21

### Added

- **Critical-path view in the dependency graph (#445).** A third button,
  **Show critical path**, lays open issues out left to right in columns by how
  many steps each is from startable, using GitHub blocked-by/blocking links and
  track `depends_on`. Numbers are steps, not priority, and only links that
  exist on GitHub count. Issues in a loop get their own column. Issues with no
  links collapse into one node (a checkbox draws them). A track filter,
  focus-on-issue and show-closed narrow the view.
- **Blocked and waiting marks.** Issues 2+ steps from startable, or in a loop,
  are red with ⛔. Issues 1 step out are amber with ⏳. The track colour stays
  on the border.
- **Click an issue to trace its chain.** Everything outside what it waits on
  and what it unblocks fades. Click it again, click empty space, or press Esc
  to clear.
- **The chain as text.** Above the graph: what the issue waits on, the issue,
  what it unblocks, one issue per row. Issues reached by two branches are
  drawn once and tagged. Click an issue number to trace from it.
- **Copy the flow.** Pick numbers-only paths with an order line, a markdown
  task list, or a numbered work order. The extension remembers the format.
  Closed issues and status marks are left out of the copy.

## [0.20.3] - 2026-10-20

### Fixed

- Refresh Track checks the CLI build and refuses to run on earlier dates or
  the known unsafe same-day build `2026.10.20+6477802` and earlier dates.
  Release-stamped builds can use a new hash without changing the CLI behavior.
  The command offers a link to update the CLI.

## [0.20.1] - 2026-10-06

### Changed

- **Auto-refresh no longer piles up.** A background poll that comes due while
  a refresh is still running is skipped instead of queued, so a slow export
  can no longer keep the tree permanently busy. The dependency graph also
  redraws only when what it shows has changed, instead of reloading on every
  poll (#423).
- **Faster export.** Tier-duplicate detection reuses the tracks `export`
  already parsed instead of re-reading both tiers, roughly halving the `yq`
  launches on a tree with many tracks (#425).
- The dependency graph now bundles **Mermaid 12**.

### Fixed

- A `repos:` key in `config.yml` that is empty, a list or a bare string now
  gives a clear error instead of a crash (#432). `init-repo --update` and
  Doctor's config fix now migrate a scalar entry (`foo: org/foo`) to
  `github:` form instead of failing on it, and keep its comment (#440).

## [0.20.0] - 2026-10-06

### Added

- **Stale tracks** lens and **Least recently touched** sort: find active,
  in-progress or blocked tracks that have gone quiet. New setting
  `workPlan.trackStaleDays` (default 14). Display only; nothing is archived or
  edited. The tooltip and detail panel show a human-readable age (#428).
- **Label search**: Search Issues matches GitHub labels with a `label:`
  prefix (`label:security`, `label:priority/%`), case-insensitively with the
  same `%` wildcards, across tracked and untracked issues. Results show each
  issue's labels (#429).
- **Work Plan: Run Diagnostics**: runs the CLI's dependency preflight (Python
  3.9+, git, gh and its sign-in, yq, config, notes_root, plan-branch
  worktrees) and prints every check with its fix (#427).

### Changed

- **Suggest Tracks (with AI)** opens Claude Code with the prompt ready, or
  copies it to the clipboard for other agents, instead of only writing it to
  the output channel (#496).
- Needs a CLI from this release for label search and diagnostics; an older CLI
  is detected and the panel says so.

## [0.19.10] - 2026-08-09

### Fixed

- A transient `gh` probe failure no longer looks like being signed out
  (#485).

## [0.19.9] - 2026-07-23

### Changed

- The track right-click menu is regrouped by how often each action is used,
  with clearer intent-first labels (#475).

## [0.19.8] - 2026-07-19

### Fixed

- Tree-row wording for convergence tracks: owned and referenced open counts no
  longer share the word "open" (#468).

## [0.19.7] - 2026-07-19

### Fixed

- A convergence track that owns no issues but has open cross-track references
  no longer reads as "nothing to do" (#466).

## [0.19.6] - 2026-07-19

### Added

- Cross-track issue references: a track can point at an issue owned by another
  track for coordination visibility via `github.references`, without taking
  ownership (#458).

## [0.19.5] - 2026-07-18

### Fixed

- A failed GitHub open-issues fetch (outage, auth lapse, rate limit) no longer
  looks like "zero untracked issues" (#454).

## [0.19.4] - 2026-07-16

### Added

- This changelog file, so the Marketplace listing shows a Changelog tab.

### Changed

- Republished alongside paired CLI changes: a yq-capability installer check
  (#433) and `brief`/`export` GitHub-read batching for a faster daily brief
  and viewer refresh (#420, #424, #422). Extension code unchanged.

## [0.19.3] - 2026-07-16

### Added

- Config-drift status-bar indicator (#439): a quiet check at activation for
  `config.yml` drift — a renamed local folder or GitHub repo, a broken local
  path, duplicate entries, an invalid `notes_root`, an orphaned notes folder,
  or a stale per-track repo slug. Shows a warning only when something's
  actually wrong; click it for details in the "Work Plan" output channel.
  Pairs with the CLI's `work-plan doctor [--json] [--fix]`.

### Changed

- CLI floor raised to `2026.07.15`.

## [0.19.2] - 2026-07-13

### Added

- Repo-qualified tracks and issues end to end (#430) — same-named tracks or
  same-numbered issues in different repositories no longer collide in graph
  state, detail selection, or write actions.

### Fixed

- Declared plan links now open only when the repo-relative file resolves
  safely inside the configured clone; absolute, traversal, missing, and
  symlinked escapes stay inactive (#195).

## [0.19.1] - 2026-07-10

### Fixed

- A `brief` crash for any track whose `next_up` mixed issue numbers with a
  non-issue token, e.g. an epic name (#417).

### Changed

- Least-privilege `allowed-tools` scoping (#415) on the bundled skills, so
  Claude Code grants scoped Bash rather than unrestricted shell.
