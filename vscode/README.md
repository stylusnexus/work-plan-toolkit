# Work Plan — VS Code Extension

Work Plan Viewer displays the tracks, issues and PRs returned by the [`work-plan` CLI](https://github.com/stylusnexus/work-plan-toolkit).

- **Install the CLI separately.**
- The Claude Code and Codex skills are optional.

The viewer calls CLI commands such as `export --json` and `list-prs --json` to read data. It renders the results and sends write actions back to the CLI. See the [viewer and CLI data flow](https://github.com/stylusnexus/work-plan-toolkit/blob/main/docs/architecture/data-flow.md#viewer-startup).

## What it does

- **See** your tracks, issues, dependencies, pull requests and plans.
- **Act** on them. Every action runs the CLI under the hood.
- **Start from empty** without using the CLI.

### Sidebar tree

The tree lists repos, then tracks, with the live state of every tracked GitHub repo. Each track shows:

- a status dot
- the open count and a **closed/total** count
- blocked and next hints
- a ⚠ badge on public repos
- a **visibility × tier** badge
- a **· N references** count, if the track has cross-track references

About these badges:

- **Visibility × tier:** 🔒 private repo, 🌐 public repo, ☁ shared tier.
- It flags the one **exposed** state. A plan committed to a *public* repo's shared tier is world-visible.
- **References:** the tooltip lists which of those issues are owned by other tracks.

The Work Plan **activity-bar icon carries a badge**, so you can check status without opening the view. It shows the blocked-track count, and falls back to the total open count.

**Plan branch.** The shared tier can be pinned to a dedicated **canonical plan branch**.

- Set it up with the CLI's `plan-branch` command.
- Planning then lives off your code branches and out of PR and deploy diffs.
- The viewer reads it from any checkout.

### Dependency graph and track detail

A **Mermaid dependency graph** sits with a **per-track detail** panel. The panel shows:

- an issue table and blockers
- **depends-on chips** and an ordered next-up
- a **Plan** link
- a thin **open/closed progress bar**
- a separate **Referenced issues** table

The **Referenced issues** table holds cross-track coordination references. They do not count toward the track's status or progress. The table is capped and collapsible in the same way as owned issues.

Graph views and controls:

- A focus toggle zooms in on the selected track.
- A full map covers the track's repo.
- **Zoom, pan and fit-to-width:** use scroll-wheel and drag, or the header buttons.
- **Export as SVG or PNG.**
- These controls keep a dense map navigable.

Tracks and issues stay tied to their repo in the graph, panel and write actions. Same-named tracks or same-numbered issues in different repos stay separate.

### Show critical path

A third graph view lays out the repo's open issues in left-to-right columns. Each column is how many steps an issue is from startable.

- It uses GitHub blocked-by and blocking links, and track `depends_on`.
- Numbers are steps, not priority.
- It only knows the links that exist on GitHub.

| Mark | Meaning |
|---|---|
| Red with ⛔ | 2 or more steps out, or stuck in a loop |
| Amber with ⏳ | 1 step out |
| Border colour | The track |

Click an issue to fade everything outside its chain.

- The same chain appears as text above the graph: what it waits on, the issue, what it unblocks.
- **Copy** it as numbers-only paths, a markdown task list or a numbered work order.

### Lock the graph

The padlock button beside the zoom controls locks the graph.

- The mouse wheel and dragging no longer move or zoom it, so the wheel scrolls the page.
- The zoom buttons and click-to-trace still work.
- The same button unlocks it.
- The graph starts unlocked. Your choice is kept while the panel is open.
- While locked, the graph also keeps its zoom and position when the viewer refreshes.

### Choose which issue states you see

The **Issue state** checkboxes sit beside the graph buttons.

- They apply to Focus on track, Full map, Critical path and the issue tables.
- Only **Open** is checked to start.
- Your choice is kept while the panel is open.
- Critical path charts open work, so it asks you to check Open if you uncheck it.

### Sort and filter the issue table

Use the column headings. Every column sorts.

| Heading | Filter |
|---|---|
| **Title** | Text the title contains |
| **State** | Changes the Issue state setting |
| **Assignee** | A checklist, including Unassigned |

- Sorting stays inside each milestone group.
- A line above the table shows what is filtered, with **Clear filters**.
- The 50-row limit applies to matching rows. Use **Show all** for the rest.
- The Referenced issues table follows the Issue state setting only.

### Plan link

A track can declare its plan or spec doc with `plan:` in frontmatter. The detail panel then shows a one-click button that opens the plan.

- The button carries that doc's execution badge: verdict glyph plus files and phases.
- Markers show ✋ confirmed, ⚠ lie-gap or stalled.
- The same evaluator as the Plans view computes the badge, so the two never disagree.
- Only the *declared* link is shown. There is no fuzzy name-matching.

A link stays inactive, with a quiet "not found" note, if it is:

- missing
- symlinked
- pointing outside the configured repository

### Project windows

Open a project folder, or a workspace containing a folder, to load Work Plan repositories. In an empty editor window, the viewer waits for a project before loading Tracks, Pull Requests or Plans.

![Empty Work Plan view prompting you to open a project folder](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/no-project.png)

### Start an agent on a track

Right-click a track and choose **Start in Agent**. The track's summary is ready and not sent. The choices are:

- Claude CLI
- Claude Code App
- Codex CLI
- Codex App

**Codex CLI is the exception.** It has no way to fill its input box, so it opens empty and you paste:

| Platform | Paste |
|---|---|
| macOS | Cmd+V |
| Windows | Ctrl+V |
| Linux | Ctrl+Shift+V |

### Lenses and sorting

**Lenses** filter the view by:

- milestone
- status: active, shipped or parked
- blocked
- stale

**Sort** options are default, blocked, most-open, name and least recently touched.

Each milestone band in the detail panel has a **filter** button.

- It applies that milestone's lens to the whole view. The band header itself collapses the band.
- You can clear the filter straight from its confirmation toast.

**Repo auto-focus (opt-in).** Turn on `workPlan.autoFocusRepo`. It is off by default.

- The repo lens is then selected automatically when the open workspace folder *is* a configured repo.
- A manual lens choice always wins.
- The **Select View** picker has one repo toggle at the top: **Focus current repo** ↔ **Display all repos**.
- The toggle flips scoping and updates `workPlan.autoFocusRepo` to match.

### Untracked issues

Each repo has an **"Untracked" bucket**: open GitHub issues that no track references.

- Click an issue to open it on GitHub.
- Right-click an issue to slot it into a track.
- To slot several, right-click the bucket → **Add Untracked Issues to Track**.

A **registered repo with no tracks** does not have its issues pulled automatically by `export`.

- Use **Fetch open issues** under the repo to pull them on demand.
- They appear as that repo's Untracked bucket.
- Right-click the repo to refresh them.

### Track suggestions for untracked issues (opt-in)

Running a scan is the opt-in. There are two ways to scan.

**With AI**

1. Right-click the **Untracked** bucket or a repo.
2. Choose **Suggest Tracks for Untracked Issues (with AI)…**. It scans the repo.
3. Claude Code opens with the prompt ready. For other agents, the prompt is copied to the clipboard.
4. Your agent writes the suggestions JSON to the answers path. The Work Plan output channel shows the prompt and that path.

**Offline, no AI**

- No Claude session? Choose **Suggest Tracks for Untracked Issues (offline, no AI)…**.
- It scores matches locally on milestone, label and keyword overlap, and fills the buckets immediately.
- Results are flagged "heuristic" and are lower-trust, but it works standalone.

**Results** appear in two sub-buckets under Untracked:

| Sub-bucket | What is in it | What you can do |
|---|---|---|
| **Suggested** | High confidence, clear margin | One-click **Accept** |
| **Needs review** | Lower confidence or close calls | Open the issue |

- **Accept** asks you to pick or confirm the track, then slots the issue.
- If the track changed since the scan, it is offered again instead of overwritten.
- **Accept All**, **Dismiss** and **Dismiss All** are also available.
- Each item leads with the reason and target track. The confidence percentage is in the tooltip.
- Set the one-click cutoff with `workPlan.autoSlotConfidenceThreshold` (default 0.7).

### Duplicate-track warning (read-only)

A track can be left in *both* a repo's shared `.work-plan/` and the private notes tier, for example as a stray copy after promotion.

- A ⚠ row appears under the repo: `N tracks duplicated across tiers`.
- It names the `dedupe-tiers` command that resolves it.
- The tooltip splits them into safe and needs-review.
- Otherwise this condition only warns to stderr.
- Cleanup stays in the CLI, so the viewer never deletes anything.

### Pull requests

A **Pull Requests** view sits between Tracks and Plans ([details](#pull-requests-view)).

- It shows each repo's open pull requests, with one status word per row.
- It is read-only.
- Right-click a repo and choose **Refresh PRs** to reload just that repo.

![Example Pull Requests view showing checks, review status, and drafts](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/pull-requests.png)

![The Filter Pull Requests checklist with bot pull requests hidden and merged and closed ones included](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/pr-filter-picker.png)

![Pull Requests view with filters on, showing merged and closed rows and one hidden pull request](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/pr-filtered.png)

### Pull the shared plan

This applies to a repo with a plan branch.

- Right-click the repo → **Sync Shared Plan** to fetch teammates' plan changes.
- Or turn on a timed pull with `workPlan.sharedPlanSyncInterval` (off by default).
- Both fast-forward the plan branch only.

### Actions you can take

Every action runs the CLI under the hood.

**Change tracks and issues**

- **Edit fields:** status, priority, milestone, blockers, next-up and **cross-track dependencies**.
- **Set next-up** and **Slot** an issue.
- **New track**.
- **Close** a track as shipped, parked or abandoned.
- **Refresh** a track body.
- **Reconcile:** preview a draft, then apply it in one click.
- **Run hygiene**.
- **Move Issue to Another Track:** start from the source track, then pick a destination in the same repo.

**Reference an issue from another track**

- Right-click a track → **More Actions** → **Reference Issue from Another Track**.
- It adds a coordination reference through `github.references`, without taking ownership.
- It uses the same public-repo confirm step as any other write.

**Publish to Team (Shared Tier)**

- Promotes a private track to the repo's shared plan branch.
- A confirm dialog names the repo and warns when it is public and world-visible.
- On a repo that keeps its shared plan in the normal checkout, it shows how to share the file by hand.

### Retire a track: stale, archive, delete

Right-click a track. None of these touch GitHub issues.

| Action | What happens | Reversible? |
|---|---|---|
| **Mark as Stale 🧹** | Flags it as a retirement candidate | Yes |
| **Archive Track** | Moves it into `archive/parked/` | Yes |
| **Delete Track (Permanent)…** | Removes the track's `.md` | See below |

**Archived tracks**

- The **Show Archived Tracks** title-bar toggle shows them greyed with 📦.
- Right-click → **Restore from Archive** to restore one.

**Deleting**

- A confirm dialog states that GitHub issues are untouched.
- It also states how to recover: notes-vcs undo for a private track, git history for a shared one.
- Deleting a **shared** track also requires typing the track name.

### Public-repo confirm

Before any write into a public repo, you see a **"Write anyway / Keep private"** dialog. The same happens if `gh` cannot determine the repo's visibility.

- It shows the CLI's leak warning in the editor instead of a terminal prompt.
- The extension then runs the command again with a confirm token.
- Private repos write straight through.

### Close an issue on GitHub

This is for the common case where a PR merged to `dev` left its issue open.

- Right-click an **Untracked** issue → **Close Issue on GitHub…**.
- Or use the **⊗** action on a tracked issue row in the detail panel.
- Pick a reason: Completed or Not planned.
- Add a closing comment if you want.
- Confirm **"Close on GitHub? — cannot be undone"**. It appears on *every* close, public or private.

### Mark or clear in-progress on GitHub

- Use the in-progress toggle on a tracked issue row in the detail panel.
- It adds or removes the `work-plan:in-progress` label.
- Public repos go through the confirm dialog.
- The viewer also detects in-progress from a hot `feat/<n>-` or `fix/<n>-` branch. The label is for issues with no hot branch yet.

Closing an issue and this label are the only GitHub writes the extension makes. Everything else is read-only on GitHub.

### Archive shipped plans

| To archive | Do this |
|---|---|
| One plan | Right-click a ✅ shipped plan → **Archive Plan…** |
| Several plans | Cmd/Ctrl/Shift-click to select, then **Archive Plan…** (one confirm) |
| Every clean shipped plan | Right-click a repo → **Archive shipped plans…** |

- Archiving moves a plan to `archive/shipped/`.
- Archived plans sit in a collapsed **Archived (N)** folder per repo.
- Right-click one → **Restore to Live** to move it back out of `archive/`.
- Unverified (lie-gap) shipped plans can be archived one at a time, with a warning. The repo-wide action skips them by default.

After each archive or restore, a message says which kind of move it was:

- **Staged** `git mv`: a tracked doc. Commit and push it to share it.
- **Local** move: a gitignored or untracked doc. It moved on disk and is not git-tracked.

### Get started from empty

A new user can do this without the CLI.

With a project folder open and no Work Plan repos configured, the tree shows **Add a repo** and **Set notes location** buttons.

- **Add Repo** runs `init-repo`.
- **Set Notes Location** runs `set-notes-root`, so your private track notes live wherever you choose, not just the hidden default.
- The CLI creates the config itself on first run.

### Sign-in problems

All issue data comes through the GitHub CLI (`gh`). If it cannot be used, a banner appears instead of a misleadingly empty tree. Signed-in users never see these.

| Banner | When | What it offers |
|---|---|---|
| **Not signed in to GitHub** | `gh` is not signed in | **Sign in to GitHub** (runs `gh auth login` in a terminal), then **Retry** |
| **GitHub CLI not found** | `gh` is not installed | An install link |
| **Couldn't verify GitHub sign-in** | The check ran but gave no verdict | Avoids a pointless sign-in loop |

The third banner is most often a temporary network failure. Sometimes a CLI dependency (`gh`, `git` or `yq`) is missing.

**A network blip won't log you out of the viewer.**

- `gh auth status` checks your token over the network.
- A waking laptop or reconnecting VPN makes it fail, and `gh` wrongly reports `The token in keyring is invalid.`
- The viewer treats that as *unverified*, not *signed out*.
- Your tracks stay on screen with a small stale indicator.
- The last good tree is **kept across window reloads**.
- A real `gh auth logout` still shows the sign-in banner.

### Loading

- A loading bar shows while the CLI fetch runs.
- Refreshes that arrive together are merged, so they cannot start overlapping fetches.

## Screenshots

![Repos → tracks in the Work Plan sidebar](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/sidebar-tree.png)
*Repos → tracks: status dots, open counts, and a ⚠ badge on public repos.*

![Mermaid dependency graph and track detail](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/dependency-graph.png)
*The dependency graph and track detail panel: blockers, cross-track dependency chips, next-up flow and per-issue move buttons.*

![Critical-path view with a traced issue](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/critical-path.png)
*The critical-path view (example data).*

- Columns are steps from startable, with red ⛔ blocked and amber ⏳ waiting issues.
- A clicked issue's chain stays clear while the rest fades. It is also printed as text with a Copy button.
- Owner, Status and Milestone filters sit beside Track.
- A progress summary by track and milestone sits above the graph.

### Full Map and Critical Path

![Full Map of an example project with three tracks, linked issues, and the issue detail table](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/full-map.png)

**Show full map** displays the tracks, issues and dependencies across the selected repo. Use **SVG** or **PNG** in the graph toolbar to save the current view as an image.

![Critical Path with issue #120 selected, its dependencies traced, and Format and Copy controls visible](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/critical-path-copy.png)

To copy a chain in **Show critical path**:

1. Select an issue.
2. Choose a **Format**.
3. Click **Copy**.

The viewer puts the traced issue chain on your clipboard and remembers your format.

![Format menu with Path, Task list (markdown), and Work order](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/critical-path-formats.png)

For example, when both #110 and #115 must finish before #120, and #120 blocks #130, the three formats return the following.

**Path** gives one line per branch. When there are multiple paths, the comma-delimited `Order:` line lists each issue once in dependency order.

```text
#110 → #120 → #130
#115 → #120 → #130
Order: #110, #115, #120, #130
```

**Task list (markdown)** gives a checklist you can paste into an issue or PR.

```markdown
- [ ] #110 Expose project counts
- [ ] #115 Add project status fields
- [ ] #120 Build the project summary (this)
- [ ] #130 Add filters to the dashboard
```

**Work order** gives a numbered list with issue titles.

```text
1. #110 Expose project counts
2. #115 Add project status fields
3. #120 Build the project summary (this)
4. #130 Add filters to the dashboard
```

### Writes, untracked issues and setup

![Public-repo confirm modal](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/write-confirm-modal.png)
*The "Write anyway / Keep private" dialog before any write into a public repo.*

![The Untracked group with three open issues and the menu of one issue, offering Add Untracked Issue to Track and Close Issue on GitHub](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/untracked-bucket.png)
*Open issues that no track references. Right-click one to add it to a track.*

![Cold-start onboarding](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/onboarding.png)
*Get started from empty: add a repo and choose where your notes live, with no CLI needed.*

![The Tracks view overflow menu: Show Archived Tracks, New Track, Add Repo, Set Notes Location, Local History and Run Hygiene](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/command-menu.png)
*The ⋯ menu at the top of Tracks.*

## Install

1. **Install the extension.** Search **"Work Plan"** (publisher `stylusnexus`) in the Extensions view, or run:
   - VS Code: `code --install-extension stylusnexus.work-plan-viewer`
   - VS Codium / Cursor / Windsurf (Open VSX): `ovsx get stylusnexus.work-plan-viewer`
2. **Install the CLI**, which the extension drives: `npm install -g @stylusnexus/work-plan`, or any method in the [toolkit README](https://github.com/stylusnexus/work-plan-toolkit#install).
   - If the CLI is missing, Tracks shows the npm command, **Install instructions** and **Retry**.
   - Install the CLI, then select **Retry**.
3. **Set the path, if needed.** If `work-plan` isn't on your editor's `PATH`, set **`workPlan.cliPath`** to an absolute launcher path and reload the window. A missing `PATH` entry is common when VS Code is opened from the Dock or Finder, not a terminal.

### WSL, Remote-SSH and dev containers

> **Install the CLI inside the remote**, not on your local machine.

- If the window shows **`WSL: <distro>`** (or a remote) at the bottom-left, the extension runs there.
- It looks for `work-plan`, `gh`, `python3` and `yq` on the **remote** `PATH`. A Windows-native install is invisible to it.
- Run `npm install -g @stylusnexus/work-plan` in the WSL or remote terminal, then reload the window.
- `gh auth login` is also per environment. Sign in inside WSL so the WSL `gh` that the extension reads is authenticated.

## Requirements

- **VS Code 1.90.0 or later.**
- **The `work-plan` CLI** on your `PATH`, or set in `workPlan.cliPath`.
- The extension checks the CLI version at activation. It points you at an update if the CLI is too old for the read and write features it needs.
- **Refresh Track** needs a CLI dated 2026.10.20 or later.
- It blocks earlier dates, and the known unsafe same-day build `2026.10.20+6477802`. That build can overwrite issue titles in malformed tables.

## Commands & controls

Every action runs the CLI under the hood. Commands are found in three places:

- the **title bar** (icons and the `⋯` overflow)
- a **track's right-click** menu
- the **command palette**

### View controls — filtering & sorting (title bar)

| Control | What it does |
|---|---|
| **Refresh** (↻) | Fetch live state from the CLI and redraw the tree and graph. |
| **Select View** (filter icon) | Filter the tree *and* graph by a lens. |
| **Sort Tracks** | Order tracks within each repo. |
| **Daily Brief** | Snapshot across all your tracks. |
| **Search Issues** | Find issues by title or label. |
| **Open Settings** (⚙ gear, last icon) | Open this extension's settings. |

#### Select View

| Lens | Shows |
|---|---|
| **Milestone** | One milestone |
| **Status** | Active, Shipped or Parked |
| **Only blocked tracks** | Blocked tracks |
| **Stale tracks** | Active, in-progress or blocked tracks idle for `workPlan.trackStaleDays` days or more |

- **Stale tracks** is offered only when at least one track qualifies.
- Choose "All tracks" to clear the filter.

The repo toggle at the top reads **Focus current repo** when every repo is shown, and **Display all repos** once focused.

- It appears only when the open workspace folder maps to a configured repo.
- Choosing it also sets `workPlan.autoFocusRepo`, so the default follows your last choice.

#### Sort Tracks

- **Default** (discovery order)
- **Blocked first**
- **Most open**
- **Name (A–Z)**
- **Least recently touched** (tracks with no usable timestamp sort last)

#### Active filter label

A lens or non-default sort is shown next to the **Tracks** view title, for example `milestone: v2.0.0 · blocked-first`. You can always see why tracks are hidden. The label clears when you return to "All tracks" with the default sort.

#### Daily Brief

- Shows what is in progress, ready to close and up next, across all your tracks.
- Writes to the Work Plan output channel.
- Read-only. Same as `work-plan brief`.
- Also in the command palette.

#### Search Issues

Type a term to search every track and the Untracked bucket. Search ignores case.

| Term | Matches |
|---|---|
| `depends` | anywhere |
| `%depends%` | contains |
| `fix%` | starts with |
| `%audit` | ends with |

**Results**

- Matches open in an **Issue Search** tab, grouped by repo, open issues first.
- Click a row to open the issue on GitHub.
- Use the row's reveal button to jump to its track in the tree.
- Results show each issue's labels.
- Search uses the loaded snapshot. **Refresh & re-run** pulls again and searches again.

**Search by label**

- Start the query with `label:`, for example `label:security` or `label:priority/%`.
- It matches GitHub label names instead of titles, across tracked and untracked issues.
- The same `%` wildcards work. `*` is not a wildcard.
- A query without `label:` searches titles only.
- An older CLI exports no labels, and the panel says so.

#### Open Settings

- Opens the Settings UI filtered to `@ext:stylusnexus.work-plan-viewer`, with no searching.
- Includes settings such as `workPlan.stallDays` and `workPlan.plansAutoRefresh`.
- Also **Work Plan: Open Settings** in the command palette.

### Track actions (right-click a track)

![The right-click menu of a track, with More Actions open to show Publish to Team](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/track-menu.png)

![The right-click menu of a track, with Start in Agent open to show the four agents](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/start-agent.png)
*Right-click a track for its actions. Publish to Team is under More Actions.*

![The right-click menu of a repository, listing New Track, Fetch Open Issues, two Suggest Tracks choices, Sync Shared Plan, Take Tracks Local-Only, Clear Local Path and Remove Repo](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/repo-menu.png)
*Right-click a repository. Sync Shared Plan and Take Tracks Local-Only show only when the shared plan has its own branch.*

The menu is ordered by how often you use each action:

1. Open the file
2. Session actions
3. Next-up
4. Issues
5. Refresh
6. Close and Archive (reversible or archived, not deletions)
7. **More Actions ▸** (rarely used and config actions)
8. A **Help** link (**What Do These Actions Do?** opens this section in your browser)
9. **Delete**, the one destructive action, alone at the bottom

| Command | What it does |
|---|---|
| **Open Track File (.md)** | Open the track's file for hand-edits. |
| *— separator —* | |
| **Where Was I? (Re-orient)** | Print where the track stands. |
| **Start in Agent ▸** (or the ▷ icon on the row) | Open an agent with the track's summary. |
| **Wrap Up Session — Log & Handoff** | Log the session and get a handoff prompt. |
| *— separator —* | |
| **Set Next-Up (pick manually)…** | You choose the next-up issues. |
| **Set Next-Up (auto-suggest)…** | The tool suggests them. |
| *— separator —* | |
| **Add Issue to Track (owned)…** | Add an issue the track owns. |
| **Move Issue to Another Track…** | Move an issue within the same repo. |
| *— separator —* | |
| **Refresh Track from GitHub** | Update issue states from GitHub. |
| *— separator —* | |
| **Close Track…** | Mark it shipped, parked or abandoned. |
| **Archive Track (Set Aside)** | Set it aside, reversibly. |

#### Open Track File (.md)

- Opens the `.md` beside the active editor in preview mode, for edits other actions don't cover.
- Shows an already-open tab instead of opening a second one.
- Also available as **Open file** in the detail panel header.
- That button is disabled, with a tooltip, when the path cannot be resolved. An example is a remote or WSL workspace where the CLI's path does not match the editor's files.
- A single left-click on the track opens the **Work Plan** detail panel ("Show in Work Plan"), not the file.

#### Where Was I?

- Prints a paste-ready snapshot of about 15 lines: priority, milestone, last session and open items.
- Writes to the Work Plan output channel.
- Read-only. Same as `work-plan where-was-i <track>`.

#### Start in Agent

The agent opens with the Where Was I summary in its text box, not sent.

| Choice | Opens in | Notes |
|---|---|---|
| **Claude CLI** | A VS Code terminal | |
| **Claude Code App** | The app | |
| **Codex CLI** | A VS Code terminal | Text is on your clipboard. Paste it. |
| **Codex App** | The app | macOS and Windows only |

- Agents open in the repo's local clone when one is configured.
- If one cannot be opened, the text is copied to the clipboard.
- The desktop apps also copy the text in a remote window.

**Codex CLI opens with an empty box.** Unlike the other three, it cannot be pre-filled, and passing it the text would send it.

1. Work Plan copies the summary to your clipboard.
2. Wait for Codex to be ready.
3. Paste: Cmd+V on macOS, Ctrl+V on Windows, Ctrl+Shift+V on Linux.
4. Review the text, then press Enter.

#### Wrap Up Session

- Adds a session-log entry from git and GitHub activity since the last handoff.
- Stamps `last_handoff`.
- Sends a paste-ready fresh-session prompt to the output channel.
- A public-repo write needs the confirm dialog.
- Same as `work-plan handoff <track>`.

#### Set Next-Up (pick manually)

- Pick the track's open issues one at a time, in priority order, then choose Done.
- Pick order *is* the next-up order.
- It also adds a session-log entry and refreshes the status table (it runs `handoff --set-next`).
- To set `next_up` with no session log, use **Edit Track Fields → next_up**.

#### Set Next-Up (auto-suggest)

The editor version of the CLI's `handoff --auto-next`.

- Gets a priority-sorted suggestion, worked out by rules rather than AI, using the read-only `handoff --suggest-next`.
- The suggestion holds open, non-blocker issues. Issues claimed by sibling tracks are dropped.
- It appears pre-checked in a multi-select list, where order is priority order.
- Uncheck any issue to drop it.
- Confirming writes through `handoff --set-next`, with the public-repo confirm and a session log.
- There is no terminal prompt.

#### Add Issue to Track (owned)

- An owned issue counts toward the track's open and closed progress.
- Pick from the repo's open issues (`#142  Add SSO`). You can filter the list, and issues already in the track are left out.
- Or choose *Enter an issue number…* for one that is not listed.
- If the issues cannot be fetched, you get a plain number prompt.
- To link an issue *without* owning it, use **Reference Issue from Another Track** under More Actions.

#### Move Issue to Another Track

1. Pick the issue from the source track's list (`#87  Fix auth`). Type to filter, so you need no number.
2. Pick the destination track in the same repo.

#### Refresh Track from GitHub

**Run this after closing or merging issues.**

- Fetches each issue's open or closed state and rewrites the status cells.
- Refreshes the dependency graph and next-up display.
- Same as `work-plan refresh-md <track> --yes`.

#### Close Track and Archive Track

**Close Track…**

- Mark it shipped, parked or abandoned, with an optional wrap-up note.
- Shipped and abandoned tracks are archived.
- **Abandon** asks for confirmation first, because it is the destructive close.
- Undo a close with **Restore from Archive** on the archived track.

**Archive Track (Set Aside)**

- The track leaves the active views but is kept, not deleted.
- Restore it with **Restore from Archive**.
- It differs from Close (a lifecycle verdict) and Delete (permanent).

#### More Actions ▸ (rarely-touched and config actions)

| Command | What it does |
|---|---|
| **Edit Track Fields (status, milestone…)** | Change one field: status, launch priority, milestone, blockers or next-up. |
| **Change Next-Up Ranking…** | Choose how auto-suggest orders issues. |
| **Reference Issue from Another Track…** | Link an issue without owning it. |
| **Preview Label Drift (label-driven tracks)…** | Compare a track with its GitHub labels. |
| **Publish to Team (Shared Tier)…** | Share a private track with teammates. |
| **Take Tracks Local-Only…** (on a repo with a plan branch) | Move all shared tracks back to private notes. |
| **Rename Track…** | Change the track's slug. |
| **Mark as Stale 🧹** | Flag it for later review. Deletes nothing. |
| **Clear Stale Flag 🧹** | Remove that flag. |

**Change Next-Up Ranking**

- This is **configuration, not a next-up list edit**. It does **not** change the current list.
- Sets the ranking preset that auto-suggest uses: `flow`, `priority-driven` or `backlog`.
- Set it once. Same as `work-plan set-next-up <track>`.

**Reference Issue from Another Track**

- The issue is shown separately and **excluded** from this track's status and progress counts.
- Use it only for coordination between tracks.

**Preview Label Drift**

- **Only useful for tracks whose membership comes from a GitHub label.**
- Drafts where the track's frontmatter disagrees with those labels.
- **Apply reconcile** writes the adds and moves (`work-plan reconcile <track> --yes`) with no terminal.
- It changes local frontmatter only. Moves into public tracks are skipped.
- A public-repo write shows the confirm dialog.
- If you add issues by hand, there is no label to drift from. Use **Refresh Track from GitHub** instead.

**Publish to Team**

- Moves the file into the repo's `.work-plan/` and pushes it on the plan branch.
- Needs a local clone and a configured plan branch.
- If the repo keeps its shared plan in its normal checkout, it shows how to share the file by hand.
- Pushing to a public repo needs confirmation.
- Same as `work-plan push-track <track>`.

**Take Tracks Local-Only**

- The reverse of Publish to Team, for **all** of the repo's shared tracks.
- Moves them to your private notes, removes them from the shared plan branch, then pushes that removal.
- Nothing is deleted from your machine.
- Same as `work-plan unshare-track --all --repo=<key>`.

> **It does not unpublish.** Earlier versions stay in the branch's git history. Teammates who already pulled keep their copies. On a public repo, treat past content as exposed.

**Rename Track**

- Enter a new lowercase slug, then confirm.
- It moves the file and updates the frontmatter.
- A public-repo write also needs the confirm dialog.

**Mark as Stale and Clear Stale Flag**

- Mark as Stale writes a reversible `cleanup_candidate` flag.
- The weekly **hygiene** run then shows the track (🧹) as worth reviewing.
- Remove the flag with **Clear Stale Flag**.

#### Help & destructive

| Command | What it does |
|---|---|
| **What Do These Actions Do?** | Open this section in your browser. It explains every right-click action and when to use it. |
| **Delete Track (Permanent)…** | **Permanently delete** the track file. This is irreversible. |

To set a track aside reversibly, use **Archive Track** or **Close Track** instead.

#### Other right-click menus

| Item | Choices |
|---|---|
| **Archived** track | **Open Track File (.md)**, **Restore from Archive** (undoes Archive or Close), **Delete Track (Permanent)** |
| **Untracked** issue | **Add Untracked Issue to Track** |

### Pull Requests view

A list of **open pull requests**, between Tracks and Plans, grouped by repo.

- Uses your existing `gh` sign-in.
- Read-only.
- If your `work-plan` has no `list-prs`, the view asks you to update it.

**Loading**

- A repo loads when you expand it, and shows a loading row until the reply arrives.
- The focused repo, or the only repo, expands itself.
- With a repo focus on, only that repo is listed.
- Only repos registered in your config with a GitHub slug are listed.

**Rows**

Each row shows the status, the title, then `#number`. The status is the first of these that matches, and each has its own icon shape:

1. **Draft**
2. **Conflicts**
3. **Checks failing**
4. **Changes requested**
5. **Checks running**
6. **Review needed**
7. **Checks passed**
8. **Open** (no checks)

**Order and details**

- Sorted by status (Conflicts first, drafts last), then most recently updated.
- Hover for the number, full title, author, branches, updated time and linked issues.

**Actions**

- Click or press Enter to open a pull request on GitHub.
- Right-click a pull request for **Open** or **Copy Link**.
- Right-click a repo for **Refresh PRs**, which reloads that repo only.
- **Refresh** in the title bar reloads all repos.
- There is no automatic polling.

**Limits**

- The list holds the 50 most recently updated. A last row links to the rest on GitHub.
- While GitHub's rate limit is low, loaded rows stay and the view shows when it resumes.

**Filters**

The filter button in the view title can:

- hide pull requests from bots
- hide drafts
- show only yours, or those waiting on your review
- include those merged or closed in the last 14 days

The title line says what is listed, and your choice is remembered. Filters apply to the 50 most recently updated open pull requests.

### Plans view

![The Plans view listing six plan files for an example repository, each with a status icon and its phase and file counts, above an Archived group](https://raw.githubusercontent.com/stylusnexus/work-plan-toolkit/main/vscode/media/screenshots/plans-view.png)
*The Plans view: each plan shows its status, its progress and whether it has gone cold.*

A second tree below the Tracks view, in the same Work Plan container.

- Tracks is about *issues*. Plans is about *documents*: the plan and spec docs in your repos and their `plan-status` health.
- It catches plans that **started and then drifted off**: half-built work across repos that no issue tracker shows.
- It is read-only except for a few writes, listed under **What this view can write**.
- Track ↔ plan navigation (from a track to its plan and back) is tracked in [this issue](https://github.com/stylusnexus/work-plan-toolkit/issues/285).

#### Verdict icons

Every plan row has a verdict icon. The **ℹ️** title-bar button (`Show Plan Icon Legend`) lists each real icon with its name and meaning. The hover tooltip starts with the same name.

| Icon | Verdict | Means |
|---|---|---|
| 🕐 `clock` | **Stalled** | A `partial` plan whose listed files have gone cold |
| ✕ `error` | **Unverified** (lie-gap) | Files say shipped, but phases are mostly unticked |
| `issue-reopened` | **Drifted** | The verdict no longer matches your saved baseline |
| ● `circle-filled` | **In progress** | A `partial` plan touched recently |
| ✓ `pass-filled` | **Shipped** | Done: phases checked and listed files present |
| ⊘ `circle-slash` | **Abandoned** | Marked `dead`, dropped on purpose |
| ? `question` | **Unknown** | No clear verdict (foreign doc, or no file list) |
| ○ `circle-outline` | **Acknowledged** | Dimmed because you acknowledged or confirmed it |

- The first three stand out. The rest stay quiet.
- Every state differs by icon **shape**, never colour alone.
- **Acknowledged** can apply on top of any other verdict.

About the three loud verdicts:

- **Stalled:** no commit touched the plan's listed files (its declared manifest) within the staleness window. It uses those files' git activity, not the plan doc's date, which is empty for gitignored docs.
- **Unverified:** fewer than a quarter of the plan's phase checkboxes are ticked. It is often a *false alarm*, where the work shipped and nobody ticked the boxes. **Confirm Verdict** silences it.
- **Drifted:** for example, a shipped plan whose listed files were deleted now reads partial. It shows `⚠ drifted (shipped → partial)`. Only plans with a saved baseline can drift, and **Confirm Verdict** suppresses it.

#### Paths outside the repo

A plan whose file list points outside the repo gets a read-only **⚠ N off-tree path** marker.

- This means an absolute, `~`, `..`-escape or junk `/` path, usually a typo or a misfiled plan.
- The tooltip names the paths.
- These paths lower the file score, so the verdict may look worse than the work.
- The viewer never edits a plan's file list.

#### Scanning and refreshing

- **Lazy scan.** Each repo scans its plans when you first expand it.
- **Scan All Plans** (title bar) scans every repo and builds a **stalled roll-up**. Results appear as repos finish.
- **One repo:** right-click it and choose **Refresh Plans**.
- **Refresh** in the title bar rescans every repo you have expanded.
- **Click** a plan to open its `.md` in an editor tab.

**Automatic updates**

- Once a repo is scanned, the view watches its git refs and **scans it again when a commit lands**. Committing a stalled plan's files clears the stalled state.
- It waits briefly so a rebase does not trigger repeated scans.
- Only expanded repos are watched.
- Plans that go cold as days pass are re-checked when the view or window gets focus.
- Toggle this with **`workPlan.plansAutoRefresh`** (on by default).

#### Which repos are listed

- **Every configured repo with a local clone**, even one with no tracks. A newly registered repo with a local path is ready to scan.
- Repos with no local checkout show a greyed "no local clone" state, because there is no file history to read.

#### Stale window

**`workPlan.stallDays`** sets the staleness window.

- **Match CLI** (default) follows the CLI's own threshold.
- Or choose 14, 30, 45, 60 or 90 days.
- A change re-evaluates stalled plans at once, with no new fetch.

#### What this view can write

| Action | What it writes |
|---|---|
| **Confirm Verdict**, **Acknowledge & Save to Doc**, **Stamp Baseline** | The plan's frontmatter only |
| **Archive Plan…**, **Archive shipped plans…** | A `git mv` of a shipped doc into `archive/shipped/` |
| **Restore to Live** | The reverse `git mv` back out |

The GUI has no stamp or issue-opening actions. Those stay CLI-only.

#### Acknowledge (this machine only)

- Right-click a stalled or dead plan → **Acknowledge (stop flagging)**.
- The plan is dimmed, not hidden.
- It is saved **per machine** (in `workspaceState`), not in git.
- **Toggle Show Acknowledged** in the title bar brings acknowledged plans back into view.
- Cmd/Ctrl/Shift-click several stalled or dead plans to acknowledge them at once.

#### Acknowledge & Save to Doc (shared)

This is the opt-in shared version. The per-machine Acknowledge stays the default.

- Right-click → **Acknowledge & Save to Doc**.
- It writes `acknowledged: true` to the plan's frontmatter. Commit it to share it with teammates.
- A dialog names the file, and public repos ask you to confirm.
- The plan then reads **✅ ack'd (saved)**.
- **Clear Saved Acknowledgment** removes it.
- Select several to save them behind one confirm.

#### Stamp Baseline — Watch for Drift

- Right-click → **Stamp Baseline**.
- It records the plan's current verdict as `verdict_baseline` in frontmatter.
- The row carries a faint **📌 baseline** while it still matches.
- It shows **⚠ drifted (shipped → partial)** if the live verdict later differs, for example after files are deleted or moved.
- Stamp again to accept the new state. **Clear Baseline** stops watching.
- A drifted row can be acknowledged like other loud rows.
- A dialog names the file, and public repos ask you to confirm.
- Select several to stamp them behind one confirm.
- Some plans are skipped and counted: those that list no files in the repo, and those with a confirmed verdict.

#### Confirm Verdict

1. Right-click a plan → **Confirm Verdict…**.
2. Pick shipped, partial or dead.
3. Confirm the dialog. It names the exact file.

- The extension writes `verdict_override` to the doc's **YAML frontmatter**.
- It **only** touches frontmatter, never the text, checkboxes or file list.
- `plan-status` then uses that verdict, the lie-gap warning stops and the row shows **✋ confirmed**.
- **Clear Confirmation** removes it.
- Unlike Acknowledge, this is a real file edit that you commit.
- On a public repo, you also get the public-repo confirm.

**Several plans at once** (Cmd/Ctrl/Shift-click):

- One verdict is written to all of them, behind one confirm.
- The confirm lists the first ten files, then a count.
- Plans with a confirmed verdict are left unchanged.
- A public repo asks once for the whole set.
- If one file fails, the rest are still written.

#### Undo several at once

These work on several selected plans (Cmd/Ctrl/Shift-click):

- **Un-acknowledge**
- **Clear Saved Acknowledgment**
- **Clear Baseline**
- **Clear Confirmation**
- **Restore to Live…**

There is one confirm for the set. Un-acknowledge writes no file, so it does not ask. Selected plans that the action does not apply to are skipped.

### Create & setup (the `⋯` overflow)

| Command | What it does |
|---|---|
| **New Track** | Create a track: pick the repo and a slug. |
| **Add Repo** | Register a repo. |
| **Clear Local Path** *(right-click a repo)* | Forget a repo's local checkout path. |
| **Sync Shared Plan** *(right-click a repo with a plan branch)* | Get teammates' shared plan changes. |
| **Remove Repo** *(right-click a repo)* | Unregister a repo. |
| **Set Notes Location** | Choose where private track notes live (the CLI's `notes_root`). |
| **Local History (private notes)…** | Turn on undo history for private notes. |
| **Run Hygiene** | Weekly all-in-one cleanup. |

#### Add Repo

- Enter a key, the `org/repo` slug and, optionally, a local checkout path.
- The repo appears at once, even with no tracks. Right-click it → **New Track** to start.
- Plan scanning (the Plans view) needs the local path, so add it if you have a checkout.
- Run Add Repo again on a registered key to set or update its path. This is the fix if you skipped it.

#### Clear Local Path

- Keeps the repo registered. Use it when the checkout moved or you no longer want it scanned.
- Asks first. The repo and its tracks stay.

#### Sync Shared Plan

- Fast-forwards the plan branch only, never your code branch.
- Leaves uncommitted or diverged plan edits alone.
- Hidden if the repo keeps its shared plan in its normal checkout. Use `git pull` there.
- Same as `work-plan plan-branch sync <key>`.

#### Remove Repo

- The repo leaves the sidebar and brief.
- **Only the config changes.** Your notes, tracks and local clone are untouched.
- Notes folders or tracks that referenced it are left orphaned. Clean them up by hand if you want.
- Asks for confirmation first.

#### Local History

- The git history is local and never pushed.
- Track edits can be undone with `work-plan notes-vcs undo`.
- You can also turn auto-commit on or off and see the current status.

#### Run Hygiene

It runs five steps:

1. Refresh every active track's status table from GitHub.
2. Reconcile track frontmatter against GitHub labels.
3. Report tracks duplicated across the shared and private tiers.
4. Report stale or wrongly ordered next-up entries.
5. Scan for duplicate issues. This is skipped when more than one repo is configured.

To update just one track after closing issues, use **Refresh Track from GitHub**.

### GitHub access

> **Read-only by default, with two opt-in writes.**

- All issue data comes from read-only `gh` calls.
- Routine writes (status tables, frontmatter, session logs) go to your local markdown files only.
- Before any write into a **public** or unknown-visibility repo, you see **"Write anyway / Keep private"**. Private repos write straight through.

You start both GitHub writes yourself, and each is gated:

| Write | Gate |
|---|---|
| **Close Issue on GitHub** | A confirm dialog on every close |
| **Mark or clear in-progress** (`work-plan:in-progress` label) | The public-repo confirm on public repos |

Nothing else changes GitHub.

## Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `workPlan.cliPath` | `"work-plan"` | Path to the CLI launcher. Reload the window after changing it. |
| `workPlan.trackStaleDays` | `14` | Idle days before a track counts as stale. |
| `workPlan.expandReposByDefault` | `false` | Expand all repo groups on load. |
| `workPlan.autoFocusRepo` | `false` | Start the Tracks view on the open repo. |
| `workPlan.autoRefreshInterval` | `0` (off) | Refresh in the background: 0, 30 s, 60 s, 5 min or 15 min. |
| `workPlan.sharedPlanSyncInterval` | `0` (off) | Run **Sync Shared Plan** on a timer: 0, 5 min, 15 min or 1 hour. |
| `workPlan.showNextUpPreset` | `true` | Show the next-up ranking preset in track detail. |
| `workPlan.stallDays` | `"match"` | Plans staleness window: `match` (the CLI's threshold) or 14 / 30 / 45 / 60 / 90 days. |
| `workPlan.plansAutoRefresh` | `true` | Rescan a repo's plans when its git activity changes. |
| `workPlan.autoSlotConfidenceThreshold` | `0.7` | Cutoff (0–1) for **Suggested** rather than **Needs review**. |

### Setting details

**`workPlan.cliPath`** is read at activation.

**`workPlan.trackStaleDays`**

- Counts days since `last_touched`, or else `last_handoff`.
- Applies to active, in-progress and blocked tracks.
- Drives the **Stale tracks** lens and a tooltip flag.
- Display only. Nothing is archived or edited.
- A change redraws from cached data, with no new fetch.

**`workPlan.expandReposByDefault`:** a single-repo workspace always expands.

**`workPlan.autoFocusRepo`**

- **Off by default, so Tracks shows every repo.**
- When on, and the open folder is a configured repo, Tracks starts on that repo. You don't read another repo's issues by accident.
- The repo is matched by clone path, then git remote.
- A manual lens choice always wins.
- **Select View → Focus current repo / Display all repos** flips this setting, so your last choice becomes the default.
- While one repo is focused, a refresh loads only that repo. Others keep their last data until you leave the focus.

**`workPlan.autoRefreshInterval`**

- Useful when teammates push shared-track changes.
- A poll that comes due during a refresh is skipped, not queued.
- The dependency graph redraws only when what it shows changed.

**`workPlan.sharedPlanSyncInterval`**

- Runs for each repo.
- Fast-forwards the shared plan branch only, never your code branch.
- Leaves uncommitted or diverged plan edits alone.
- Runs while the window is focused and the Tracks view or detail panel is visible.
- Problems go to the Work Plan output channel, not pop-ups.

**`workPlan.showNextUpPreset`:** hidden when the track has no preset.

### Diagnostics

**Work Plan: Run Diagnostics** (Command Palette) runs the full check on demand. It prints every result to the Work Plan output channel, with the exact fix under anything that needs attention. It checks:

- Python 3.9+
- `git`
- `gh` and its sign-in
- mikefarah `yq`
- config
- `notes_root`
- plan-branch worktrees

It needs a CLI that supports diagnostics, and says so if yours is older.

### Config-drift indicator

At activation, the extension silently checks whether `config.yml` still matches reality. Examples of drift:

- a renamed local folder or GitHub repo
- an invalid `notes_root`
- a stale per-track repo slug

If it finds anything, `⚠ Work Plan: N config issues` appears in the status bar. Click it to see details in the "Work Plan" output channel. Nothing appears when everything is clean.

To fix the safe subset automatically, run `work-plan doctor --fix` in a terminal, then reload the window.

## Build & run

```bash
# From the vscode/ directory:
npm install          # esbuild, TypeScript, @types/vscode, mermaid
npm run typecheck    # tsc --noEmit
npm test             # node --test (pure modules; no VS Code host needed)
npm run build        # compiles extension + copies the Mermaid bundle into dist/
```

Then launch the extension host to try it live. The last argument is the workspace folder to open, which carries `workPlan.cliPath`:

```bash
code --new-window --disable-extensions --extensionDevelopmentPath=./vscode <workspace-folder>
```

The `build` step copies `node_modules/mermaid/dist/mermaid.min.js` into `dist/` automatically. `dist/` is gitignored, so the Mermaid file is never committed.

## Architecture

**Pure logic lives in vscode-free modules.** They are unit-tested by Node's native test runner, with no VS Code host:

- `model.ts`, `cli.ts`, `treeModel.ts`, `write.ts`, `singleFlight.ts`
- `webview/graph.ts`, `detail.ts`, `html.ts`, `lenses.ts`

Only these import `vscode`: `tree.ts`, `plansTree.ts`, `webview/panel.ts`, `webview/searchPanel.ts` and `extension.ts`.

The write layer maps a UI action to CLI arguments in `write.ts` (`actionToArgs`, plus the confirm-token flow in `executeWrite`). `extension.ts` is the thin glue that gathers input and shows dialogs.

### How Mermaid is loaded

The webview loads **`dist/mermaid.min.js`**, the **UMD bundle** from Mermaid 12 (`mermaid@^12.1.0`).

- It is one self-contained file of about 5.2 MB.
- It exposes a global `mermaid` through a classic `<script nonce="…" src="…">` tag.
- It is not the ESM build, which needs about 160 chunk files.
- The webview uses a strict CSP, a per-document nonce and a single `acquireVsCodeApi()` call.

If the graph fails to render:

- Check that `dist/mermaid.min.js` was copied (`ls vscode/dist/`).
- Check that the webview CSP allows `'wasm-unsafe-eval'`, which Mermaid needs.

## Status

**Published — v0.30.0 on the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=stylusnexus.work-plan-viewer) and [Open VSX](https://open-vsx.org/extension/stylusnexus/work-plan-viewer)** (publisher `stylusnexus`).

- **v0.30.0** — **Start an agent on a track.**
  - Open Claude CLI, Claude Code App, Codex CLI or Codex App with the track's summary ready and not sent.
  - The CLI adds an opt-in resume note and `close-issue --verify`. Update the CLI to get those two.
- **v0.29.0** — **Filter pull requests, and move issues reliably.**
  - The Pull Requests view can hide bots and drafts, show only yours, or include those closed in the last 14 days.
  - Moving an issue now removes it from its old track.
  - Agents slot many issues in one command.
  - Update the CLI to get these changes.
- **v0.28.1** — **Shared-plan actions match how the repo is set up.**
  - On a repo that keeps its shared plan in the normal checkout, **Sync Shared Plan** and **Take Tracks Local-Only** no longer appear.
  - There, **Publish to Team** says how to share the track by hand, and messages no longer suggest `plan-branch init`.
  - Update the CLI to get these changes.
- **v0.28.0** — **Act on several plans at once.**
  - Select plans and confirm one verdict for all of them.
  - Undo confirmations, baselines, acknowledgments and archiving together.
  - Right-click a repo in Plans and choose **Refresh Plans** to rescan it.
  - Stamp Baseline skips plans it cannot watch. Update the CLI so `plan-baseline` refuses them too.
- **v0.27.1** — **Work Plan waits for a project folder.**
  - Empty windows show an open-folder prompt.
  - With automatic repo focus on, Tracks waits for the first lookup before showing repository rows.
  - The feature guide includes new screenshots and Critical Path copy examples.
- **v0.27.0** — **Repo focus applies at once, and one repo can be refreshed.**
  - Right-click a repo under Pull Requests and choose **Refresh PRs**.
  - With a repo focus on, both views show only that repo straight away, except on the first start in a workspace.
  - Dependency security updates, including DOMPurify in the graph.
- **v0.26.1** — **Faster repo focus.**
  - While one repo is focused, the viewer loads that repo only.
  - Update the CLI to get the speed-up.
- **v0.26.0** — **Open pull requests, and a plan that stays current.**
  - A new read-only **Pull Requests** view sits between Tracks and Plans. It needs a CLI with `list-prs`.
  - The new `workPlan.sharedPlanSyncInterval` setting (off by default) pulls the shared plan on a timer.
  - Mermaid is updated to 12.4.1.
- **v0.25.2** — **Pick lists show text as written.**
  - Issue titles, track names and milestones in pick lists can no longer draw a theme icon.
- **v0.25.1** — **Safer display of issue, track and plan text.**
  - Hover text and numbers from your data are escaped or checked before they are shown.
  - Next Up entries must be valid issue numbers.
  - The viewer ignores actions from a view that has been replaced.
  - Update the CLI for the matching export check.
- **v0.25.0** — **Cheaper, calmer refreshes.**
  - A refresh now costs about 50 GitHub requests instead of 500–1,000.
  - Background refreshes merge instead of piling up.
  - Below 250 requests left, automatic refreshes pause until the limit resets, and you keep the issue data you have.
  - Tightens symlink and push-approval checks.
  - Works with the current CLI. Update the CLI for the full effect.
- **v0.24.2** — **Readable issue chains.**
  - In Critical path, linked tracks and other non-issue items now show their names, on screen and in copied text, instead of codes such as `k_0`.
- **v0.24.1** — **Security update to the graph library.**
  - Mermaid 12.3.0 brings a newer content-cleaning library that addresses two published advisories (GHSA-55q2-fjhq-7xh7, GHSA-6688-9rhm-gjv2).
  - No CLI change is required.
- **v0.24.0** — **See only what you need.**
  - New **Issue state** checkboxes apply to every graph view and the issue tables.
  - **Only open issues are shown to start.** Check **Closed** for the rest.
  - The issue table now sorts and filters from its headings, like a spreadsheet.
  - A padlock button locks the graph so scrolling the page no longer zooms it. A locked graph keeps its zoom and position through a refresh.
  - Fixes milestone groups that looked empty in tracks with more than 50 issues.
  - Fixes a graph header that overlapped in narrow panels.
  - No CLI change is required.
- **v0.23.1** — **The tree keeps up with your terminal.**
  - The viewer now watches your track files.
  - Slotting an issue with `work-plan slot`, or editing a track, refreshes the tree within a couple of seconds.
  - A slotted issue no longer lingers under Untracked.
- **v0.23.0** — **Take a repo's tracks local-only, and a badge that follows your repo.**
  - Right-click a repo and choose **Take Tracks Local-Only…** to move its shared tracks back to your private notes and off the shared plan branch.
  - The confirm warns that earlier versions stay in git history, louder for a public repo.
  - With one repo focused, the activity-bar badge now counts only that repo.
  - Take Tracks Local-Only needs a CLI from this release. With an older CLI the command reports an error.
- **v0.22.0** — **Who, where and how far, at a glance.**
  - Critical path shows each issue's **owner**, **work status** (not started, in progress, in review, done) and **milestone**.
  - Each has a filter: Owner (with Unassigned), Status (with "Not started and startable") and Milestone (with No milestone).
  - A milestone filter also keeps the open issues upstream that still gate it.
  - A collapsible **progress summary** at the top of the panel shows each track and milestone: closed of total; ready, in progress, waiting and stuck counts; what to pick up next; and the biggest blockers.
  - **Sync Shared Plan** on a repo fast-forwards the shared plan branch to a teammate's pushed changes. It never touches uncommitted or diverged work.
  - "In review" and Sync Shared Plan need a CLI from this release. With an older CLI, the In review filter is greyed out with a note, and Sync Shared Plan asks you to update.
- **v0.21.1** — **Suggest Tracks (with AI) now sends the whole batch.**
  - The prompt given to Claude Code, or copied to the clipboard, used to hold only the instructions. The agent replied that the batch id, tracks and issues were missing.
  - It now includes all three.
  - Needs a CLI from this release.
  - Updates bundled dompurify (3.4.17) and the packaging tools' dependencies to clear all open security advisories.
- **v0.21.0** — **See what's blocking what, in order.**
  - A third graph view, **Show critical path**, lays open issues out in columns by steps from startable.
  - It uses GitHub blocked-by and blocking links and track `depends_on`.
  - Unlinked issues collapse into one node, and loops get their own column.
  - A track filter, focus-on-issue and show-closed controls narrow it.
  - Red ⛔ marks issues 2+ steps out or in a loop. Amber ⏳ marks issues 1 step out.
  - Clicking an issue fades everything outside its chain and prints the chain as text (waits on → issue → unblocks, converging branches tagged).
  - **Copy** puts it on the clipboard as numbered paths, a markdown task list or a work order.
  - No CLI change is required.
- **v0.20.3** — **Protect track titles during refresh.**
  - Refresh Track now checks the CLI build before running.
  - It blocks earlier dates and the known unsafe same-day build `2026.10.20+6477802`, which can overwrite titles when a track table is malformed.
- **v0.20.1** — **Quieter background refresh, faster export, sturdier config.**
  - Auto-refresh skips a poll that comes due mid-refresh instead of queueing it.
  - The dependency graph redraws only when its content changed.
  - `export` reuses the tracks it already parsed to find tier duplicates, roughly halving `yq` launches.
  - A malformed `repos:` in `config.yml` now gives a clear error.
  - `init-repo --update` and Doctor's config fix now migrate plain `key: org/repo` entries instead of failing.
  - Mermaid is now v12.
  - No CLI change is required beyond v0.20.0.
- **v0.20.0** — **Find stale work, search by label, check your setup.**
  - A **Stale tracks** lens and **Least recently touched** sort show active tracks that have gone quiet (`workPlan.trackStaleDays`, default 14). Display only, nothing is archived.
  - An age line appears in the tooltip and detail panel.
  - **Search Issues** matches GitHub labels with a `label:` prefix (`label:security`, `label:priority/%`), ignoring case, with the same `%` wildcards, across tracked and untracked issues.
  - **Work Plan: Run Diagnostics** runs the CLI's new check (Python 3.9+, `git`, `gh` and its sign-in, `yq`, config, `notes_root`, plan-branch worktrees) and prints each result with its fix.
  - **Suggest Tracks (with AI)** now opens Claude Code with the prompt ready, or copies it to the clipboard for other agents.
  - Label search and diagnostics need a CLI from this release. An older CLI is detected and the panel says so.
- **v0.19.10** — **A network blip no longer looks like being signed out.**
  - Returning to a sleeping laptop could show **"Not signed in to GitHub"** and an empty tree while `gh` was signed in.
  - The cause: `gh auth status` checks your token over the network, so a reconnecting VPN or waking machine makes it fail. `gh` reports that as `The token in keyring is invalid.` and the viewer believed it.
  - The viewer now separates *unverified* from *signed out*. Only a clean success or an explicit "not logged into any hosts" is trusted.
  - A failed check keeps your tracks on screen behind a "couldn't verify" banner instead of the setup prompt.
  - The last good tree is **kept across window reloads**, which is what made the banner return every time.
  - Fixes multi-account setups, where one stale `gh` account made the check fail and look like a logout of the healthy active one.
  - A real `gh auth logout` still shows the sign-in banner.
  - Paired with a CLI release that adds a `probe_ok` trust flag to `auth-status`. The viewer also recognises the failure without it, so the fix works with an already-installed CLI.
- **v0.19.9** — **Clarifies and reorganizes the track right-click menu.**
  - The 18 flat actions, named after how they worked, are now grouped by how often you use them, with clearer labels.
  - **Sync Issue States from GitHub → Refresh Track from GitHub.**
  - **Mark for Cleanup → Mark as Stale 🧹**, moved out of the destructive group because it deletes nothing.
  - **Set Next-Up Order → Change Next-Up Ranking**, because it is config, not a list edit.
  - The two next-up methods are paired as **Set Next-Up (pick manually / auto-suggest)**.
  - Edit Fields, ranking, cross-track reference, label drift, publish, rename and stale flags move into **More Actions ▸**.
  - **Delete Track (Permanent)** is now the only item in the fenced danger zone.
  - Close and Archive move to a reversible "lifecycle" group.
  - Adds a **What Do These Actions Do?** entry that opens the docs.
  - Adds a track hover tooltip with next-up and a left/right-click hint.
  - Extension only. CLI unchanged.
- **v0.19.8** — Wording fix for a convergence track's tree row.
  - `N open · X references (Y open)` used "open" for both owned issues and referenced issues, so it read as contradictory.
  - It now reads `N owned · Y of X referenced still open`. The tooltip is unchanged.
- **v0.19.7** — Fixes a misleading tree-row count.
  - A convergence track with no owned issues but open cross-track references (`github.references`) showed only `0 open · N references`, which reads as "nothing to do".
  - The row now shows `0 open · N references (M open)`, and the tooltip says how many referenced issues are open.
  - The gap was found through the `demote-to-reference` migration CLI command.
- **v0.19.6** — Adds **cross-track issue references**.
  - A track can point at an issue owned by *another* track through `github.references`, without owning it. `github.issues` stays the only ownership list that slot, move and reconcile use.
  - Right-click a track → **Add Cross-Track Reference**.
  - The tree shows a **· N references** count.
  - The detail panel has a separate **Referenced issues** table, excluded from the track's status and progress.
  - The paired CLI release adds `batch-slot --reference`.
  - It fixes a data-loss bug where `dedupe-tiers --apply` could delete a private track whose only content was cross-track references.
  - It also fixes a missing staleness check on reference writes, a duplicate-entry bug and a `next_up` filtering bug.
- **v0.19.5** — Fixes failed open-issue fetches that looked like "zero untracked issues".
  - This happened on an outage, auth lapse or rate limit.
  - The repo row now shows "⚠ GitHub fetch failed" and keeps its last known Untracked bucket.
  - Suggest Tracks also warns about a fetch failure.
  - Paired with a CLI fix that stops turning fetch failures into empty results.
- **v0.19.4** — Adds a `CHANGELOG.md`.
  - The Marketplace listing now has a Changelog tab, seeded from the last 3 published versions.
  - Republishes with the paired CLI's yq installer fix.
  - The CLI also batches GitHub reads in `brief` and `export`, for a faster daily brief and viewer refresh.
  - Extension code unchanged.
- **v0.19.3** — **Config-drift detection.**
  - A quiet status-bar indicator checks once at activation whether `config.yml` still matches reality.
  - It looks for a renamed local folder or GitHub repo, a broken local path, duplicate entries, an invalid `notes_root`, an orphaned notes folder or a stale per-track repo slug.
  - `⚠ Work Plan: N config issues` shows only when something is wrong. Click it for details in the "Work Plan" output channel.
  - Pairs with the CLI's new `work-plan doctor [--json] [--fix]`.
  - `--fix` corrects the two safe cases: a GitHub-confirmed rename and a stale track slug.
  - Minimum CLI raised to 2026.07.15.
- **v0.19.2** — Security and identity hardening.
  - Tracks and issues now stay **tied to their repo end to end**. Same-named tracks or same-numbered issues in different repos no longer collide in the graph, detail selection or writes.
  - Declared plan links open only when the repo-relative file resolves safely inside the configured clone. Absolute, traversal, missing and symlinked escapes stay inactive.
  - The paired CLI release adds shared-tier containment, hard-link-safe plan stamping and content-verified installer ownership.
- **v0.19.1** — Maintenance.
  - Fixes a **`brief` crash**. `brief` and `brief --repo=<key>` raised `TypeError: '<' not supported between 'str' and 'int'` when a track's `next_up` mixed issue numbers with other text, such as an epic name like `golden-path-v2`. That text is now left out of the issue fetch.
  - **Least-privilege `allowed-tools`** on the `work-plan` and `repo-activity-summary` skills. Claude Code grants scoped Bash (the CLI, `python3`, `gh`) instead of an unrestricted shell.
  - Extension code unchanged. Republished for version parity.
- **v0.19.0** — **Track lifecycle.**
  - **Mark for Cleanup:** a reversible 🧹 flag.
  - **Archive Track:** moves it into `archive/parked/`. **Show Archived Tracks** reveals archived rows greyed 📦, and right-click → **Unarchive** restores one.
  - **Delete Track…:** removes the `.md` only, leaving GitHub issues alone. It has a confirm dialog, type-to-confirm on shared tracks and clear permanent-or-recoverable messages.
  - **Restore an archived plan:** right-click a doc in the 📦 Archived folder → **Restore to Live**, the reverse of Archive Plan.
  - CLI-side auth fix: a missing `yq` no longer looks like "Not signed in to GitHub". The viewer separates a failed check from a real sign-out.
- **v0.18.0** — Plans view and onboarding changes.
  - **Onboarding no longer shows for configured users.** Any `gh` blip used to wipe the tree to the "Connect to GitHub" banner, and "No repos yet" depended on the track count.
  - A last good cache now survives a temporary check or load error.
  - Empty states are now separate: new user (onboarding), configured with no tracks ("No tracks yet") and load error ("Couldn't load — Retry").
  - **Batch Acknowledge, Save to Doc and Stamp Baseline:** select stalled, dead or any plans and apply behind one confirm. Confirm Verdict stays single-only.
  - **Archive reports staged or local:** a tracked plan is a staged `git mv` ("commit & push to share"), and a gitignored or untracked plan is a plain file move. No more silent "git mv failed" on an untracked path.
  - Minimum CLI unchanged.
- **v0.17.2** — Fixes a **misleading "Not signed in to GitHub" banner**.
  - In a Remote-WSL window the extension runs inside WSL and starts the `work-plan` CLI there. A CLI installed only on Windows was not found, and this showed as a GitHub sign-in failure.
  - The viewer now separates a **missing CLI** (a new banner explaining where to install it for WSL or remote) from **not signed in** and **gh not installed**.
  - This README gains WSL, Remote-SSH and dev-container install guidance.
  - CLI unchanged.
- **v0.17.1** — Fixes a **dependency-graph crash on free-text blockers**.
  - A `blockers:` entry can be a note, not just an issue number. The text was put into a Mermaid node id, causing "Syntax error in text" across the whole graph.
  - Free-text blockers are now left out of graph lines (the track still shows ⛔ blocked) and appear as a chip in the detail panel.
  - A text reference like `"#5548"` still draws a real `blocks` line and is not duplicated with its blocked-by line.
  - A paired CLI fix makes `brief` and `orient` print a free-text blocker as text instead of `#<sentence>`.
  - Minimum CLI unchanged.
- **v0.17.0** — Adds **multi-select batch archive**.
  - Select several shipped plans in Plans (Cmd/Ctrl/Shift-click) → **Archive Plan…**. One confirm, and one refresh per affected repo.
  - A paired CLI **speed fix** batches `plan-status`'s `git` calls into one pass (about 40s → 14s on large repos), so the refresh after archiving no longer hangs the view.
- **v0.16.0** — Adds **archive a shipped plan**.
  - Right-click a ✅ shipped plan → **Archive Plan…** (moves it to `archive/shipped/` with `git mv`), or a repo → **Archive shipped plans…** for all of them.
  - Archived docs leave the live verdict groups and appear in a collapsed **Archived (N)** folder per repo, with a message after archiving and a repo "· N shipped" count.
  - Unverified (lie-gap) shipped plans can be archived one at a time, with a warning, but are left out of the bulk action by default.
  - Minimum CLI unchanged (≥ `2026.06.15`). Older CLIs still work, but the Archived folder stays empty.
- **v0.15.0** — Fixes a repo-focus bug and reworks repo scoping.
  - A repo lens, including auto-focus, passed on the full list of configured repos, so other repos' tracks looked gone.
  - `applyLens` now limits the forwarded repos to the lens.
  - `workPlan.autoFocusRepo` now defaults to off, and `autoFocusRepo` reacts at runtime (no reload).
  - The per-repo lens list is replaced by one **Focus current repo** ↔ **Display all repos** toggle, which also writes `workPlan.autoFocusRepo`.
  - Security: `undici`, `form-data` and `dompurify` updated to clear 5 Dependabot alerts.
- **v0.14.2** — Renames the AI command to **"Suggest Tracks for Untracked Issues (with AI)…"**.
  - It now mirrors the **(offline, no AI)** version and matches the offline message's "try Suggest Tracks (with AI)" hint, which named a label that did not exist.
- **v0.14.1** — Fixes v0.14.0's suggestion experience.
  - **Suggest Tracks** crashed with "could not parse auto-triage JSON" on a repo with **no active tracks**.
  - The CLI's `--json` scan now emits a machine-readable `{note}`, and the viewer says "create a track first".
  - The **opt-in setting was removed**. Running Suggest Tracks is the opt-in, and the Suggested and Needs review buckets appear after any scan.
  - The offline version is renamed **"Suggest Tracks (offline, no AI)"** and its message reports the real match count.
- **v0.14.0** — Adds **proactive track suggestions** (opt-in via `workPlan.autoSlotSuggestions`).
  - Right-click the **Untracked** bucket → **Suggest Tracks** scans the repo.
  - An AI session fills **Suggested** (one-click Accept, with a staleness check and shared-tier rebase) and **Needs review**.
  - **Suggest Tracks (offline heuristic)** fills them with no AI, scoring milestone, label and keyword matches locally.
  - **Critical fix:** escaped quotes in an inline script had been causing a syntax error since 0.9.0, so no webview click worked. A test now fails CI on this kind of error.
  - Minimum CLI unchanged (≥ `2026.06.15`).
- **v0.13.0** — Adds **repo auto-focus**, label-drift apply and a duplicate warning.
  - When the open workspace folder is a configured repo, Tracks starts on that repo. A manual lens choice wins, and `workPlan.autoFocusRepo` (default on) turns it off.
  - **Check Label Drift** now offers a one-click **Apply reconcile**.
  - A read-only warning: when a track is in both tiers, a ⚠ row under the repo names the `dedupe-tiers` CLI command.
  - Minimum CLI unchanged (≥ `2026.06.15`).
- **v0.12.0** — Feature release. Requires CLI ≥ `2026.06.15`.
  - **Graph zoom, pan, fit-to-width** and **Export as SVG or PNG**.
  - **Plans view updates on git activity**, with a per-repo `.git` watcher and the `workPlan.plansAutoRefresh` toggle.
  - **Suggest Next-Up (auto)** picker, bringing the CLI's `--auto-next` to the viewer.
  - **Plans icon legend:** an ℹ️ title-bar button opens a list with plain labels.
  - A **gear button** opens this extension's settings.
- **v0.11.1** — **Edit Track Fields** now matches **New Track**.
  - Editing `launch_priority` offers a `P0`–`P3` list.
  - Editing `milestone_alignment` offers existing milestones (deduplicated and sorted), "Type a new milestone…" and "Clear milestone".
- **v0.11.0** — Adds **auto next-up on/off** to the **Set Next-Up Order…** picker.
  - "Auto next-up: ON / OFF" items sit at the top, with ✓ on the current state.
  - It writes `set-next-up --auto=on|off` through the existing confirm step.
  - The detail panel's "Next-up order:" row adds `· auto` when on.
- **v0.10.1** — Adds a **Set Next-Up** button in the "Next up:" section of track detail.
  - It runs the existing `workPlan.setNext` command, so no right-click is needed.
- **v0.10.0** — Adds per-track next-up ordering presets.
  - **Set Next-Up Order…** offers `flow`, `priority-driven` or `backlog`.
  - The choice is written with `set-next-up --preset=<name>` through the public-repo confirm step.
  - The active preset shows in the detail panel when `workPlan.showNextUpPreset` is on.
  - The write requires CLI ≥ `2026.06.14`. Older CLIs still work.
- **v0.9.2** — Hardens detail-panel issue links.
  - They carry a real GitHub `href` instead of `href="#"`, so an issue number opens GitHub even if the webview script is blocked, stale or errored.
  - Adds a `font-src` CSP directive.
- **v0.9.1** — Hotfix for a false "CLI version may be incompatible" warning.
  - v0.9.0 set its minimum CLI one day ahead of the release (`2026.06.15` vs the `2026.06.14` CLI shipped with it), so every updated user saw it.
  - The minimum is now `2026.06.14`, and a test stops it exceeding the repo's own CLI `VERSION`.
- **v0.9.0** — Adds GitHub **blocked-by and blocking** links (read-only). Requires CLI ≥ `2026.06.14`.
  - A same-repo blocked-by line in the focused dependency graph.
  - An expandable ⛓ section on detail-panel issue rows with ⊘ blocked-by and ⇒ blocking chips.
- **v0.8.0** — Adds a **per-issue in-progress badge and toggle**. Requires CLI ≥ `2026.06.14`.
  - A `work-plan:in-progress` label shows as a live badge in the detail panel, with a toggle to mark or clear it.
  - In-progress is also detected from a hot `feat/<n>-` or `fix/<n>-` branch, with no label.
  - Fixes v0.7.0 problems that carried into v0.7.1: the **Close-on-GitHub** button now renders, and the **open plan** button no longer errors when the plan path cannot be resolved.
- **v0.7.1** — Accessibility and polish after v0.7.0.
  - **Dark-mode contrast:** status and verdict icons use theme-tuned colours that meet WCAG non-text contrast, and detail-panel action icons are readable at rest.
  - A per-track **open/closed progress bar** in the detail card, with `closed/total` in the tree.
  - An **activity-bar badge** with the blocked-track count, or else total open.
  - Fixes two v0.7.0 problems: **Fetch Open Issues** now leaves out tracked issues, and the **Close-on-GitHub** button renders correctly.
- **v0.7.0** — The Plans view can now *act*, not just report. Requires CLI ≥ `2026.06.13`.
  - **Frontmatter-only writes**, all confirmed: **Confirm Verdict**, **Acknowledge & Save to Doc** and **Stamp Baseline — Watch for Drift**.
  - A read-only **off-tree file path** flag.
  - A **track ↔ plan link** in the detail panel.
  - A **"Not signed in to GitHub" banner** that appears fast, with a sign-in path.
  - **Fetch Open Issues** for repos with no tracks.
  - **Close Issue on GitHub**, the viewer's gated issue close.
  - **Push to Shared Tier** promotes a private track to the shared plan branch.
- **v0.6.3** — A repo with **tracks but no registered local clone** now shows in **Plans**.
  - It appears as a greyed **"not registered"** row. Click it for **Add Repo** with the slug filled in.
  - Pairs with v0.6.2, which fixed the reverse case: a **registered repo with no tracks** was missing from **Tracks** because `applyLens` was silently dropping the configured-repos list.
- **v0.6.2** — Fixes **registered repos with no tracks** vanishing from Tracks.
  - `applyLens` now passes `repos` on unchanged, so empty registered repos appear. Right-click → **New Track** to start.
- **v0.6.1** — Polishes the Plans view.
  - The **Plans section is collapsed by default**, so Tracks stays the main view.
  - The **"Scan All Plans"** empty state is clickable and runs the scan.
  - The title-bar icon is now `$(telescope)`, so it is not confused with Search.
  - Show Acknowledged moved to the `…` overflow.
- **v0.6.0** — Adds the **Plans view**. Requires CLI ≥ `2026.06.13`.
  - A read-only second tree of plan and spec docs and their `plan-status` health.
  - **Stalled** and **lie-gap** stand out across repos, with a **"Scan All"** stalled roll-up.
  - Per-repo scanning on demand, acknowledge and dismiss, a `workPlan.stallDays` setting and click-to-open.
  - **Registered repos appear in the sidebar even with no tracks**, with **Add Repo**, **Remove Repo** and **Clear Local Path**.
  - New **Open Track File**.
  - **Pick from a list** for **Move**, **Set Next-Up** and **Add Issue to Track**.
- **v0.5.1** — Small fix to the **Daily Brief** button.
  - A clearer `$(checklist)` icon, since the old one looked like a menu.
  - Repeat clicks no longer start several `brief` runs.
- **v0.5.0** — Daily use and discovery.
  - New **Search Issues** with `%wildcard%` matching, opening in an **Issue Search** tab grouped by repo.
  - **Daily Brief**, **Re-orient** and **Wrap Up Session (Handoff)** can be run from the title bar and track menus.
  - The **active lens and sort** show under the Tracks view title.
  - Milestones in **Select View** sort by number (`v0.5.0` before `v0.10.0`).
- **v0.4.2** — Fixes the **visibility × tier badge**.
  - Icon codes (`$(globe)`, `$(lock)`, `$(cloud)`) showed as text in the tree, because `TreeItem.description` is plain text.
  - The badge now uses 🌐 / 🔒 / ☁️, and ⚠️ for the exposed state.
- **v0.4.1** — Adds the per-track **visibility × tier badge**.
  - 🔒 private or 🌐 public repo, and ☁ shared tier, on every tree item.
  - It flags the **exposed** state: a plan committed to a public repo's shared tier is world-visible.
  - Pairs with the CLI's new `plan-branch` workflow.
- **v0.4.0** — Broad usability and accessibility pass.
  - A tidier command palette with categories and clearer names.
  - A track menu grouped by frequency, with confirms on destructive actions.
  - Graph and detail panel follow the editor theme (light, dark, high contrast).
  - A **per-milestone filter** in the detail panel.
  - Progress feedback on every write.
  - Accessibility: distinct status-icon shapes, keyboard-operable disclosures and chips, table semantics and graph alt text.
- **Earlier v0.3.x** — Added the Local History command, Rename Track, milestone bands, Move Issue from Track and cross-track dependency chips.

## Development notes

- Tests run with Node's native type-stripping.
- The manifest stays CJS (no `"type": "module"`), because the VS Code extension host and `esbuild.js` require CommonJS. That is why the test script suppresses the `MODULE_TYPELESS_PACKAGE_JSON` warning.
- `vscode/` has its own CI job (`.github/workflows/vscode.yml`: typecheck · `node --test` · esbuild · `vsce package`), separate from the Python matrix.
- The local gate is `npm run typecheck && npm test && npm run build`.
