# Component Reference

> Companion to: [overview.md](overview.md) · [data-flow.md](data-flow.md)
>
> Last checked against `dev` at `60e3294` and VS Code extension `0.26.0`.

Module-level breakdown of `skills/work-plan/` (the CLI) and `vscode/` (the viewer). The full canonical user-facing description of each subcommand lives in `work_plan.py` (`DESCRIPTIONS` list), the README subcommand table, and `SKILL.md` — this doc covers internal structure only.

![CLI component map: dispatcher, three groups of command modules, four groups of lib helpers, and the gh, git and yq tools they shell out to.](diagrams/components-cli.svg)

*Text version:* `work_plan.py` routes a subcommand name to a module in `commands/`. Command modules are thin and call shared helpers in `lib/` (fetch and budget, tracks and storage, write safety, plans and triage). The helpers reach the outside world only through `gh`, `git` and `yq`.

## Top-level layout

```
work-plan-toolkit/
├── .claude-plugin/plugin.json   # Claude plugin manifest (version = CalVer)
├── .codex-plugin/plugin.json    # Codex plugin manifest ("skills": "./skills/")
├── bin/work-plan(.cmd)          # self-locating CLI launcher (PATH entry under a plugin)
├── commands/                    # plugin command suite (brief/handoff/orient/hygiene/status/run)
├── installer/work-plan.md       # standalone dispatcher (install.sh copies this; plugin-excluded)
├── shims/                       # Cursor / Copilot instruction files
├── skills/work-plan/
│   ├── work_plan.py             # Dispatcher. SUBCOMMANDS dict + DESCRIPTIONS help text.
│   ├── SKILL.md                 # LLM-facing usage rules (verbatim relay, next_up flow, ...).
│   ├── commands/                # ~50 subcommand modules. Each exports `run(args) -> int`.
│   ├── lib/                     # ~35 shared helpers. Pure stdlib, importable from any command.
│   └── tests/                   # stdlib unittest, offline
├── skills/repo-activity-summary/SKILL.md
├── vscode/                      # VS Code viewer (TypeScript, own npm project)
├── scripts/                     # check_site.py, lint_py39_unions.py
├── site/                        # static GitHub Pages site
└── .github/workflows/           # test, vscode, vscode-publish, npm-publish, version-bump, pages, site-check, lockfile-integrity
```

**Two `commands/` dirs, distinct roles:** the repo-root `commands/` holds the **plugin** command
suite (namespaced `/work-plan:brief` …, thin wrappers over the `bin/work-plan` launcher);
`skills/work-plan/commands/` holds the **CLI subcommand modules** (the actual logic). See
[Plugin packaging](#plugin-packaging).

## `work_plan.py` (dispatcher)

The entry point. Three responsibilities:

1. Map subcommand name → module path (`SUBCOMMANDS` dict). Supports both `brief` and `--brief` forms; flag-style aliases exist for the four essentials (`--brief`, `--handoff`, `--orient`, `--hygiene`), plus `--reconcile` and `--plan-status`.
2. Print rich help (`--help` / `-h` / no args) using the hand-maintained `DESCRIPTIONS` list — this is the user-facing reference, not auto-generated.
3. Dynamic-import the chosen module and call `module.run(argv[2:])`.

**Adding a subcommand**: write `commands/<name>.py` with `def run(args: list[str]) -> int`, register in BOTH `SUBCOMMANDS` and `DESCRIPTIONS`. Forgetting `DESCRIPTIONS` makes the subcommand work but leaves it undocumented in `--help`.

## `commands/` — subcommand modules

Each module is thin orchestration over `lib/`. Grouped by job:

### Read and relay (output is the deliverable)

| Module | Role |
|---|---|
| `brief.py` | Multi-track snapshot. Reads GitHub **once per repo** (not once per track) and git once per distinct repo/branch (`lib/git_snapshot.py`), then partitions the data back into tracks. Auto-scopes to the repo of the current directory (`lib/cwd_repo.py`) unless `--repo=all`. Time-aware framing from `lib/render.py`. Verbatim relay. |
| `handoff.py` | The most complex command. Derives recent commits attributable to a track (explicit branches, or scan-and-filter by `#NNNN` mentions), uncommitted files (only if the current branch belongs to this track), GitHub-closed-since-last-handoff, and a "fresh-session prompt" copy block. Appends the session log, updates the body table, and supports `--set-next` / `--auto-next` for `next_up`. |
| `where_was_i.py` (`orient`) | Track mode: ~15-line paste block. No-arg mode: branch + recent commits + modified files for the current directory. `--pick` forces the picker. `--resume` prints the short session-start note (`lib/resume_note.py`). |
| `hygiene.py` | Weekly wrapper: `refresh-md`, `reconcile`, `dedupe-tiers` (report-only), `milestone-drift` (report-only) and `duplicates`. |
| `export.py` | `export --json`: the viewer's read surface (schema 1). Fetches issues with the budget protections described in [data-flow.md](data-flow.md), and adds plan badges, hot-branch data, tier duplicates, `github_fetch_errors` and `github_rate_limit`. Read-only. |
| `list_prs.py` | `list-prs --repo=<key>`: a configured repo's open pull requests as JSON (the 50 most recently updated, one GraphQL query). A failed fetch exits non-zero with `error_kind`, never an empty list. Read-only. |
| `list_cmd.py`, `list_open_issues.py`, `coverage.py`, `which_repo.py`, `auth_status.py`, `doctor.py` | Read-only listings and probes: tracks, open issues for the Slot pick-list, untracked-issue coverage, cwd-to-repo resolution, `gh` sign-in state (with a trust flag so a network blip is not read as a sign-out), and config-drift diagnostics (`--fix` for two safe cases). |
| `duplicates.py`, `milestone_drift.py` | Title-similarity scan; audit of a track's `next_up` queue against live GitHub. |

### Track and issue writes

| Module | Role |
|---|---|
| `slot.py`, `batch_slot.py`, `move.py`, `demote_to_reference.py` | Change which issues a track owns (`github.issues`) or only references (`github.references`). Guarded by `lib/membership_guard.py` (re-read before write, optional `--expect` fingerprint). |
| `new_track.py`, `rename_track.py`, `init.py`, `init_repo.py`, `remove_repo.py`, `set_notes_root.py` | Create and rename tracks; register, update or remove repos in config. |
| `set_field.py`, `set_next_up.py`, `mark_cleanup.py` | Guarded frontmatter edits. `set-next-up` writes the per-track ranking preset (`next_up_order`) or `next_up_auto`, never the `next_up` list itself. |
| `close.py`, `archive_track.py`, `unarchive_track.py`, `delete_track.py` | Retire, set aside (reversible), restore, or delete a track. Archive moves go through `lib/archive.py`. Deleting never touches GitHub. |
| `refresh_md.py`, `reconcile.py`, `canonicalize.py`, `lift_rationale.py`, `dedupe_tiers.py` | Keep the body table, issue membership and tiers in step with GitHub and each other. |
| `push_track.py`, `unshare_track.py`, `plan_branch.py` | Move tracks between tiers and publish the plan branch, behind the push approval gates. |
| `notes_vcs.py` | Opt-in local history and undo for the private tier (`init`, `enable`, `disable`, `status`, `undo`). |
| `resume_hook.py` | `resume-hook enable\|disable\|status`: add or remove one SessionStart hook in Claude Code's settings. Off until enabled. |
| `close_issue.py`, `in_progress.py` | The two commands that change GitHub issues directly (close an issue; add or clear the `work-plan:in-progress` label). `close-issue --verify` runs a command first and closes only if it exits 0. Also `suggest-priorities --apply` writes priority labels. |

### Plans and AI two-step

| Module | Role |
|---|---|
| `plan_status.py` | Doc/plan **liveness**: correlate each plan's declared file manifest (`Create:`/`Modify:`/`Test:` paths) against git and the filesystem to give a verdict — shipped / partial / dead / manifest-less / foreign. Read-only by default; `--stamp`, `--llm`, `--archive` and `--issues` act behind gates. |
| `plan_confirm.py`, `plan_ack.py`, `plan_baseline.py` | Frontmatter-only writes into a plan doc: a human verdict override, a durable acknowledgment, a drift baseline. |
| `plan_archive.py`, `plan_unarchive.py` | Move one shipped plan into or out of `archive/shipped/`. |
| `group.py`, `suggest_priorities.py`, `auto_triage.py` | Two-step AI subcommands (CLI prints a prompt, the agent writes JSON to the cache dir, `--apply` reads it). `auto-triage --heuristic` produces the same answer shape offline with no LLM (`lib/heuristic_triage.py`). |

## `lib/` — shared helpers

| Group | Modules | Purpose |
|---|---|---|
| Config and tracks | `config.py`, `tracks.py`, `frontmatter.py`, `track_labels.py`, `cwd_repo.py` | Load config (via `yq`); discover tracks across both tiers and resolve one by name (`find_track_by_name`, with `track@repo` for clashes); read and write frontmatter, preserving the body; map the current directory to a repo. `tracks.is_contained_track_file` rejects symlinked files and symlinked folders. |
| Session-start note | `resume_note.py`, `resume_hook.py`, `visibility_cache.py` | Build the note from local files and git (no network); edit the one hook entry; remember which repos are private. |
| GitHub reads | `github_state.py`, `rate_limit.py`, `new_issues.py` | `gh` wrappers. `fetch_repo_issues_graphql` (100 per query), `fetch_export_issues` (capped fallback, `unavailable_repos`), a shared 4-slot semaphore and 30 s timeout, rate-limit detection, repo visibility, `fetch_open_prs`. `rate_limit.read_graphql_budget` reads the free REST budget; `LOW_BUDGET_THRESHOLD = 250`. |
| Git reads | `git_state.py`, `git_snapshot.py` | Branch, commits-ahead, uncommitted files, hot-branch issue numbers. Always `git -C <path>`, list-form argv. `GitSnapshots` remembers each answer for one command run. |
| Body and tables | `status_table.py`, `session_log.py`, `drift.py`, `closure.py`, `render.py`, `prompts.py` | Find and edit the canonical issue table (`<!-- canonical-issue-table -->`), append session logs, detect drift between body icons and GitHub, gate closing, compose output, shared flag parsing (`parse_flags`). |
| Next-up and triage | `next_up.py`, `blockers.py`, `heuristic_triage.py`, `membership_guard.py`, `in_progress.py` | Ranking presets (`flow`, `priority-driven`, `backlog`, or a custom criterion list), blocker normalization, offline suggestions for untracked issues, the compare-and-swap guard for membership edits, the in-progress signal. |
| Write safety and storage | `write_guard.py`, `archive.py`, `plan_worktree.py`, `notes_vcs.py`, `notes_readme.py`, `verify_command.py` | Confirm tokens and the push approval gate; the collision- and symlink-checked archive move; plan-branch worktree, destination resolution and outgoing-commit listing; opt-in local history for the private tier. |
| Plan liveness | `manifest.py`, `verdict.py`, `doc_discovery.py`, `status_header.py`, `llm_evidence.py`, `reconcile_actions.py`, `plan_fm.py` | The mechanical spine of `plan-status`; `plan_fm.py` is the single frontmatter-only write path for plan docs. |
| Export and diagnostics | `export_model.py`, `preflight.py`, `scratch.py` | Build the schema-1 export (`github_fetch_errors`, `github_rate_limit`); preflight checks behind `doctor`; the per-user `0700` cache dir (`~/.claude/work-plan/cache/`) for the two-step AI files. |

### Write safety in code

- `write_guard.needs_confirm(repo, cfg)` — True for PUBLIC and for unknown visibility (fail closed); `assume_private_when_unknown: true` only relaxes the unknown case. `make_token` / `valid_token` give the deterministic confirm token.
- `plan_worktree.resolve_push_destination` — verifies every push URL of `origin`; returns a verified slug, an unverified (credential-redacted) URL, or a refusal.
- `plan_worktree.outgoing_commits` — what a push would publish, measured against the remote's real tip; returns `None` when it cannot tell, so callers fail closed.
- `write_guard.push_approval_gate` — returns the `needs_confirm` JSON unless `--confirm` equals the token for exactly this destination, command, track, branch and commit list.
- `plan_worktree.push_commit` — pushes only the command's own commit, and only if the branch tip is still the one that was approved.
- `archive.check_move` / `archive.is_contained` — refuse a move whose source or destination passes through a symlink or leaves the root; never overwrite.

`status_table.py` also has `render_issue_row` / `append_rows` / `sync_missing_rows`: `refresh-md` and `handoff` **append** rows for frontmatter issues missing from the canonical table, not just update existing cells.

## VS Code viewer (`vscode/src/`)

![Viewer component map: extension.ts wires the tracks tree, plans and pull request trees, and detail panel; refresh guards, write path and a message guard sit under them; cli.ts spawns the CLI.](diagrams/components-viewer.svg)

*The Pull Requests view and the timed pull have their own diagram in [data-flow.md](data-flow.md#viewer-pull-requests-and-the-timed-pull).*

*Text version:* `extension.ts` shows an open-folder prompt in an empty window and initializes the project views when a folder is open. See the [viewer startup flow](data-flow.md#viewer-startup). The tracks tree, Pull Requests tree, plans tree and detail panel (a webview) show data. Refresh guards decide when an export may run; the write path handles confirm dialogs; a message guard filters what the webview may send. `cli.ts` is the only door to the CLI. `agentOpen.ts` is the way out to Claude and Codex.

| Area | Files | What they do |
|---|---|---|
| Wiring | `extension.ts` | Activation, commands, the auto-refresh timer, the track-folder watcher, window-focus catch-up. |
| Start in Agent | `agentOpen.ts` | Open Claude CLI, Claude Code App, Codex CLI or Codex App with a track's summary ready and not sent. See [data-flow.md](data-flow.md#viewer-start-in-agent). |
| CLI bridge | `cli.ts`, `doctor.ts`, `autofocus.ts` | Spawn the CLI and parse JSON; check `MIN_CLI_VERSION`; show config-drift status and the Run Diagnostics report; auto-focus the repo that matches the workspace folder (`which-repo`). |
| Tracks tree | `tree.ts`, `treeModel.ts`, `scopedExport.ts`, `recency.ts`, `model.ts` | The tree provider and its pure model (repos → tracks → issues, lenses, sort, state filter); stale-track flag (default 14 days, `workPlan.trackStaleDays`); typed export model. `tree.ts` also holds the last good export. Under repo focus, `scopedExport.ts` merges a one-repo export into it. |
| Refresh control | `refreshGate.ts`, `singleFlight.ts`, `rateLimit.ts`, `authCache.ts` | See below. `authCache.ts` persists the last good tree (at most once a minute, dropped after 7 days) so a reload during a network blip does not show a false sign-in banner. |
| Pull Requests tree | `prTree.ts`, `prModel.ts` | Repos, then open pull requests, with a loading row while one is fetched and a per-repo refresh. `prModel.ts` picks the status word, sorts, and holds what is loaded in memory; nothing polls, and a low GitHub budget pauses loading. |
| Plans tree | `plansTree.ts`, `planModel.ts`, `planSync.ts` | Verdict buckets for plan/spec docs, the icon legend, "Sync Shared Plan" (fast-forward the plan worktree). `planSync.ts` also holds the timed pull (`makeTimedSync`) and the command gate (`gateRunner`). |
| Writes | `write.ts`, `fingerprint.ts`, `pathSafety.ts`, `issuePick.ts` | Map actions to CLI verbs; run the `needs_confirm` → modal → re-run flow; compute the same issue-list fingerprint as the CLI for `--expect`; open plan files only when the path is a real file inside the repo (no symlinks, no escape); build issue pick-lists. |
| Suggestions | `suggestions.ts` | Read the answers file from `auto-triage`, split into "Suggested" (one-click accept) and "Needs review", and accept with the fingerprint guard. |
| Detail panel | `webview/panel.ts`, `html.ts`, `detail.ts`, `lenses.ts`, `search*.ts`, `tableController.ts`, `tableView.ts`, `stateFilter.ts` | Track detail with milestone-banded tables (sort, filter, row limit, saved choices), lenses (repo, milestone, status, blocked, stale), keyword search. |
| Graph | `webview/graph.ts`, `criticalPath.ts`, `criticalPathRender.ts`, `rollup.ts`, `flowCopy.ts` | Mermaid dependency graph; the critical-path engine (rank = steps in the longest chain of open hard blockers, from issue `blocked_by` links and track `depends_on`); per-track and per-milestone roll-ups (startable, in progress, waiting, blocked); copy a traced flow as paths, tasks or order. |
| Message guard | `webview/messages.ts` | `isWebviewMessage` validates every message from the webview; a handler with no matching guard case is silently dropped. |

### How the viewer limits GitHub traffic

- `BackgroundRefreshGate` (`refreshGate.ts`) decides for timer, file-watcher and focus catch-up refreshes: run, defer (10 s minimum gap after the last export), drop (a watcher event within 3 s of the extension's own write is that write's echo), skip while the window or view is hidden (one catch-up refresh when it returns), or skip while GitHub is rate-limited. Manual and post-write refreshes never ask the gate.
- `SingleFlight` (`singleFlight.ts`) coalesces overlapping refreshes: a manual or write refresh that arrives mid-flight queues exactly one trailing run, while background ticks (`runIfIdle`) are simply dropped.
- `rateLimit.ts` reads `github_rate_limit` from the export. When `skipped` is true or `remaining` is under 250 and the reset time is still ahead, background refreshes pause until that time (status note: "GitHub rate limit low — issue data paused until HH:MM"); a timer fires one catch-up refresh just after the reset. `keepLastGoodIssues` fills a skipped export's tracks and untracked lists from the last good export so the tree does not blank.

## Command → lib dependency cheat-sheet

```mermaid
flowchart LR
    classDef cmd fill:#e8f3ff,stroke:#3b82f6
    classDef lib fill:#fff4e0,stroke:#f59e0b

    brief(brief):::cmd
    lprs(list-prs):::cmd
    handoff(handoff):::cmd
    orient(orient):::cmd
    rmd(refresh-md):::cmd
    rec(reconcile):::cmd
    grp(group):::cmd
    sp(suggest-priorities):::cmd
    close(close):::cmd

    config[config]:::lib
    tracks[tracks]:::lib
    fm[frontmatter]:::lib
    ghs[github_state]:::lib
    gs[git_state]:::lib
    st[status_table]:::lib
    sl[session_log]:::lib
    drift[drift]:::lib
    closure[closure]:::lib
    render[render]:::lib

    brief --> tracks --> fm
    lprs --> config
    lprs --> ghs
    brief --> ghs
    brief --> render
    brief --> drift --> st
    brief --> closure
    handoff --> tracks
    handoff --> ghs
    handoff --> gs
    handoff --> st
    handoff --> sl
    orient --> tracks
    orient --> ghs
    orient --> gs
    rmd --> tracks
    rmd --> ghs
    rmd --> st
    rmd --> drift
    rec --> tracks
    rec --> ghs
    grp --> ghs
    sp --> ghs
    close --> tracks
    close --> closure
    tracks --> config
```

(Most commands also use `prompts.py` for `parse_flags`; omitted from the diagram for clarity.)

## Tests

- **CLI:** mirror of `commands/` and `lib/` under `skills/work-plan/tests/` — about 1,800 test functions across about 120 files, pure stdlib `unittest`, offline (every `gh` / `git` subprocess is mocked). Launcher and installer tests live in the repo-root `tests/`. CI runs Python 3.9–3.12 on Linux plus 3.12 on macOS and Windows plus a Python 3.9 union-syntax check (`scripts/lint_py39_unions.py`).
- **Viewer:** `vscode/src/**/*.test.ts` run with `node --test`; CI (`vscode.yml`) also runs typecheck, the esbuild bundle and `vsce package`. Pure modules (gate, single-flight, rate limit, critical path, message guard, tables) are tested without a VS Code host.
- Notable files: `test_handoff_set_next.py` (the `--set-next` round-trip), `test_status_table.py` (narrative vs canonical tables), `test_drift.py`, `test_smoke.py` (module imports; dispatcher returns `2` on no args), `refreshGate.test.ts`, `singleFlight.test.ts`, `rateLimit.test.ts`.

## Plugin packaging

The toolkit is also distributed as plugins (one repo, two manifests) — the human/agent delivery layer over the same CLI:

- **`.claude-plugin/plugin.json`** / **`.codex-plugin/plugin.json`** — manifests; `version` = the CalVer `VERSION`, synced into both by `.github/workflows/version-bump.yml` on deploy. The Codex manifest declares `"skills": "./skills/"`.
- **`bin/work-plan`** (+ `bin/work-plan.cmd` for Windows) — launcher that resolves `work_plan.py` relative to itself (plugin cache), then `${CLAUDE_PLUGIN_ROOT}`/`${PLUGIN_ROOT}`/`~/.claude`/`~/.agents`. Plugins put `bin/` on PATH automatically.
- **`commands/*.md`** (repo root) — the namespaced command suite (`/work-plan:brief` …); each is a thin wrapper calling the launcher with unquoted `$ARGUMENTS`. The standalone dispatcher is kept **out** of this dir (in `installer/work-plan.md`) to avoid a `work-plan` command/skill name collision; `install.sh` copies only that one.
- **Marketplace:** the separate `stylusnexus/agent-plugins` repo carries a per-host index — `.claude-plugin/marketplace.json` (Claude; `source: github`) and `.agents/plugins/marketplace.json` (Codex; `source: url` + `policy` + `category`, because Codex can't parse Claude's source form). Both pin a release tag.
- **Config seeding** moved into the CLI (`lib/config.py::ensure_config`, called by `load_config`) so plugin installs — which run no install hook — still get a config on first run, at one home `~/.claude/work-plan/`.
- **VS Code extension:** shipped separately (Marketplace and Open VSX) from `vscode/`; it needs a CLI at or above its `MIN_CLI_VERSION`.

## Companion skill: `skills/repo-activity-summary/`

A single-file skill (`SKILL.md` only — no Python). Pure prompt engineering on top of three `gh` commands run in parallel: `gh issue list`, `gh pr list`, `gh run list`. Used as a global "what's open across the whole repo" view, complementary to the per-track `work-plan` lens.
