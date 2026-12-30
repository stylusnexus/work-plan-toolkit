# Architecture

> Last checked against `dev` at `60e3294` and VS Code extension `0.26.0`. For the longer tour see [architecture/overview.md](architecture/overview.md), [components.md](architecture/components.md) and [data-flow.md](architecture/data-flow.md).

## System overview

The work-plan toolkit has three layers that all read from the same sources of truth:

```
┌─────────────────────────────────────────────────┐
│                  Sources of truth                │
│  GitHub issues (gh CLI) · git state · track .md │
└────────────┬──────────────┬────────────┬────────┘
             │              │            │
    ┌────────▼───┐  ┌───────▼──────┐  ┌──▼───────────┐
    │ Python CLI │  │ SKILL.md     │  │ VS Code ext.  │
    │ (stdlib)   │  │ (prompt-eng) │  │ (TypeScript)  │
    └────┬───────┘  └──────┬───────┘  └──────┬────────┘
         │                 │                 │
    ┌────▼─────────────────▼─────────────────▼───────┐
    │                  Consumers                     │
    │  Claude Code · Codex · Cursor · Copilot · CLI  │
    └────────────────────────────────────────────────┘
```

Every invocation re-derives state live — no cache, no mirror, no daemon.

![System context: Claude/Codex plugin, VS Code viewer and terminal all call one Python CLI, which reads GitHub through gh, git clones, and track files.](architecture/diagrams/overview-system-context.svg)

The CLI is the one engine. The viewer, the plugins and a plain shell are faces on it; none of them holds its own copy of the rules.

## Track model

A **track** is a YAML-frontmattered markdown file. The frontmatter holds structured metadata; the body holds a session log, status table, and narrative notes.

### Two-tier storage

| Tier | Location | Synced via | Visibility |
|------|----------|------------|------------|
| **Shared** | `<repo-clone>/.work-plan/<slug>.md` | `git push` / `git pull` | Teammates |
| **Private** | `<notes_root>/<folder>/<slug>.md` | None | Local only |

Shared tracks win on `(repo, name)` collisions. The CLI prints a reminder to commit after every shared write, but never auto-pushes.

![Track tiers: discover_tracks reads the private tier and the shared tier; the shared tier pushes to origin through an approval gate; the private tier can have opt-in local history.](architecture/diagrams/track-tiers.svg)

*Text version:* `discover_tracks()` merges the private tier (`notes_root`, never pushed, optional `notes-vcs` history) and the shared tier (`.work-plan/`). A repo can pin the shared tier to a **plan branch** (`plan-branch init`; default `work-plan/plan`, an orphan branch) that the CLI reads and writes through its own git worktree, so planning never lands on code branches or PRs. Publishing that branch to `origin` goes through the approval gates in [data-flow.md](architecture/data-flow.md#write-and-push-with-approval-gates). `push-track` moves a private track to the shared tier; `unshare-track` moves it back.

Files that are symlinks, or that sit behind a symlinked folder inside a tier, are skipped when tracks are discovered (`tracks.is_contained_track_file`).

### Track discovery (`lib/tracks.py`)

`discover_tracks()` unions shared + private tiers, deduplicating by `(repo, name)`. Each `Track` object carries a `tier` field (`"shared"` or `"private"`) and a `local_path` for git-aware subcommands (handoff uses it to attribute commits; orient uses it for branch/uncommitted status).

`find_track_by_name()` resolves a single track by slug, raising `AmbiguousTrackError` when the same slug exists in multiple repos — callers surface a `--repo=<key>` / `track@repo` hint.

## Data flow

### Read path

All GitHub reads go through `gh` CLI subprocess calls. The toolkit never stores or reads GitHub tokens — it reuses the user's `gh auth`.

```
track .md frontmatter
       │
       ├─► github.issues → gh issue list / gh issue view → live state
       ├─► github.branches → git log → commit attribution
       └─► github.paths → fnmatch → commit path attribution
```

**Batched GraphQL fetch** (`lib/github_state.py`): `fetch_issues()` uses batched GraphQL (`issueOrPullRequest` nodes, 100 per query) with per-issue `gh issue view` fallback for any numbers the GraphQL query misses (skipped once GitHub reports a rate limit). `fetch_export_issues()` uses the same batched primitive for the VS Code viewer's `export --json` surface, with extra limits:

| Limit | Value | Where |
|---|---|---|
| Issues per GraphQL query | 100 (`GQL_CHUNK`) | `fetch_repo_issues_graphql` |
| Concurrent `gh` processes | 4 (`GH_MAX_CONCURRENT`, one shared semaphore) | `_gh_run` |
| Timeout per `gh` call | 30 s (`GH_TIMEOUT`) | `_gh_run` |
| Single-issue fallback calls per export | 40 (`EXPORT_FALLBACK_CAP`); none after a rate-limit error | `fetch_export_issues` |
| Skip all GitHub phases when GraphQL budget is below | 250 (`LOW_BUDGET_THRESHOLD`) | `lib/rate_limit.py`, `export` |

The budget is read with `gh api rate_limit`, a REST call that does not spend the GraphQL budget. The export reports the result as `github_rate_limit` (`remaining`, `limit`, `reset_epoch`, `reset_iso`, `skipped`) and lists repos it could not fully read in `github_fetch_errors`. Nothing retries or sleeps; the caller decides. See [data-flow.md](architecture/data-flow.md#refresh-and-export-with-github-budget-protection).

### Write path

Track writes go to local markdown files. GitHub is written only by a few explicit commands: `suggest-priorities --apply` (priority labels), `plan-status --issues` (opens issues), `close-issue` (closes one issue, after an optional `--verify` check) and `in-progress` (adds or clears the `work-plan:in-progress` label). Publishing the plan branch is a git push, covered below.

```
command → frontmatter write → yq → track .md
                              │
                              └─► public repo? → confirm-token gate
```

## Security model

### Public-repo gate (`lib/write_guard.py`)

Every write to a **public** repo (or one whose visibility `gh` can't determine) is gated behind a confirm token:

1. The command checks `repo_visibility(repo)` via `gh repo view`
2. PUBLIC → print `{"needs_confirm": true, "reason": "…", "token": "<hash>"}` and exit 0 without writing
3. The caller re-invokes with `--confirm=<token>` to proceed
4. PRIVATE → write straight through

The token is a deterministic SHA-256 hash of `(repo, track)`, not a security boundary — it proves the caller saw the heads-up for this specific write.

### Push approval (`lib/write_guard.py`, `lib/plan_worktree.py`)

`push-track`, `unshare-track` and `plan-branch push` publish the plan branch, which is the point where private planning text can leave the machine. Before pushing they:

1. Resolve where `git push origin` really goes (`resolve_push_destination`). A plain github.com URL that matches the configured repo is verified. Any other URL (an SSH alias, another host, a local path) is unverified, and several different push URLs, or a failed read, mean refuse.
2. For `push-track` and `unshare-track`, list the commits a push would publish (`outgoing_commits`), measured against the remote's real tip. If that cannot be read, refuse.
3. If the destination is unverified, or other unpushed commits would go out with the command's own, print `needs_confirm` with the destination and commit subjects. The token (`push_approval_gate`) is bound to destination, command, track, branch and the exact commit list.
4. After approval, push only the command's own commit (`push_commit`), and only if the branch tip is still the approved one plus that commit.

`plan-branch push` publishes the whole branch by design, so it only checks the destination (and `--dry-run` previews the commits).

### Contained paths

Reading a track file (`tracks.is_contained_track_file`) and moving a file into or out of an archive (`archive.check_move`) both refuse any path that passes through a symlink or resolves outside its root. Archive moves also never overwrite.

### Concurrent edits

Issue-membership writes (`slot`, `batch-slot`) can take `--expect=<fingerprint>` (`lib/membership_guard.py`). The CLI re-reads the file right before writing and aborts if the issue list changed since the fingerprint was taken. Only the issue list is replaced; body edits and other frontmatter changes survive.

`needs_confirm` **fails closed**: unknown visibility requires confirmation. An all-private team can opt out of the unknown-visibility case by setting `assume_private_when_unknown: true` in config; PUBLIC repos are never suppressed.

### Non-interactive surface

Every write verb supports flag-only invocation (no TTY prompts). The VS Code extension drives these directly. The confirm-token flow is surfaced in the extension as a modal dialog.

Local state kept by the toolkit: the config file, the notes folder, per-user two-step AI files in `~/.claude/work-plan/cache/` (mode `0700`), plan-branch worktrees beside the config, and the viewer's last good export in VS Code's own storage (only a fallback when a refresh fails).

### No credential storage

GitHub access reuses the user's `gh auth`. No tokens are read, stored, or proxied. All network calls go through `gh` subprocesses.

### Least-privilege tool access (`allowed-tools`)

Both skills declare `allowed-tools` frontmatter so Claude Code grants a scoped allowlist instead of unrestricted Bash: `skills/work-plan/SKILL.md` gets `Bash(work-plan:*), Bash(python3:*), Write` (Write covers the two-step AI subcommands' `~/.claude/work-plan/cache/` JSON files), and `skills/repo-activity-summary/SKILL.md` gets `Bash(gh:*)`. This narrows what a prompt-injection or misfiring agent step can invoke to the toolkit's own entrypoints — defense-in-depth atop the list-argv discipline and the public-repo gate.

## CLI internals

### Dispatcher (`work_plan.py`)

Maps subcommand name to module via the `SUBCOMMANDS` dict. Help text is hand-written in `DESCRIPTIONS`. Each subcommand module exports `run(args: list[str]) -> int`.

### Key libraries

| Module | Role |
|--------|------|
| `lib/config.py` | Load `~/.claude/work-plan/config.yml` via `yq`, normalize repo entries |
| `lib/tracks.py` | Discover tracks across tiers, resolve by name+repo, deduplicate |
| `lib/github_state.py` | All `gh` issue and pull-request calls — batched GraphQL, per-issue fallback, visibility, labels, concurrency limit |
| `lib/rate_limit.py` | Free REST budget read, rate-limit detection, plain-words message, the `github_rate_limit` export field |
| `lib/git_state.py` | Branch, commits-ahead, uncommitted files, timestamp parsing |
| `lib/frontmatter.py` | Parse/write YAML frontmatter via `yq`, body-preserving |
| `lib/write_guard.py` | Public-repo confirm token and the push approval gate |
| `lib/membership_guard.py` | Compare-and-swap guard for issue-list writes |
| `lib/plan_worktree.py` | Plan-branch worktree, push destination check, outgoing-commit list |
| `lib/archive.py` | Symlink- and collision-checked archive moves |
| `lib/next_up.py` | Next-up ranking presets (`flow`, `priority-driven`, `backlog`, custom) |
| `lib/status_table.py` | Markdown status table parsing, canonical table detection, row updates |
| `lib/session_log.py` | Append `### Session — <ts>` blocks to track bodies |
| `lib/export_model.py` | Build the schema-1 JSON read surface for the VS Code extension |

### Command lifecycle

```
work_plan.py main() → import commands.<name> → run(argv[2:]) → return int
```

- 0 = success, 1 = user/config error, 2 = usage/flag error
- All output to stdout (stderr for warnings)
- JSON output for machine consumers (export, confirm flow, `doctor --json`, `auth-status --json`)

## VS Code extension

![Viewer component map](architecture/diagrams/components-viewer.svg)

### Architecture

```
Extension host (TypeScript, vscode/src)
  ├── extension.ts → activation, commands, timer, folder watcher, focus catch-up
  ├── tree.ts + treeModel.ts → Tracks tree (repos → tracks → issues), lenses, sort
  ├── prTree.ts + prModel.ts → Pull Requests tree (open PRs per repo, read-only)
  ├── plansTree.ts + planModel.ts → Plans tree (plan/spec verdicts)
  ├── planSync.ts → Sync Shared Plan, timed pull, command gate
  ├── agentOpen.ts → Start in Agent: open Claude or Codex with a track summary, unsent
  ├── refreshGate.ts · singleFlight.ts · rateLimit.ts · authCache.ts → when to refresh, keep last-good data
  ├── cli.ts → spawn the work-plan CLI, parse JSON, check MIN_CLI_VERSION
  ├── write.ts → action→CLI arg mapping + confirm-token flow (modal)
  ├── suggestions.ts → auto-triage answers → Suggested / Needs review
  └── webview/
      ├── panel.ts + html.ts + detail.ts → detail panel (CSP-locked HTML)
      ├── graph.ts + criticalPath.ts + rollup.ts → dependency graph, critical path, roll-ups
      ├── lenses.ts, search*.ts, tableController.ts → filters, keyword search, sortable tables
      └── messages.ts → isWebviewMessage guard for every inbound message
```

![Pull Requests view and timed pull: both go through a command gate to the CLI, which reads pull requests from GitHub and fast-forwards the shared plan branch.](architecture/diagrams/viewer-prs-and-sync.svg)

### Data flow

The [viewer startup flow](architecture/data-flow.md#viewer-startup) shows where the viewer calls the installed CLI and what happens in an empty editor window. The [Critical Path copy flow](architecture/data-flow.md#viewer-critical-path-and-graph) shows which work happens inside the viewer after the CLI responds.

1. **Refresh**: `cli.ts` runs `work-plan export --json` and parses the schema-1 JSON. Background refreshes (timer, folder watcher, window focus) first pass `BackgroundRefreshGate`: 10 s minimum gap, own-write echoes dropped, nothing while hidden, nothing while GitHub is rate-limited. Overlaps are coalesced by `SingleFlight`. Under repo focus it adds `--repo=<owner/name>` and merges the result into the last export. At startup the viewer applies the focus stored for the workspace to the saved tree, then checks it with `which-repo`.
2. **Rate limit**: the export carries `github_rate_limit`. When it says the budget is low, issue data is paused until the reset time and the tree keeps the last good issues.
3. **Tree**: `treeModel.ts` groups tracks by repo and sorts them (blocked first, then by open count, or by recency); a stale-track flag marks live tracks idle past `workPlan.trackStaleDays` (default 14).
4. **Detail**: `detail.ts` renders track issues in milestone-banded tables with sort and filter menus.
5. **Graph**: `graph.ts` derives a Mermaid graph from issue blockers, track `depends_on`, `next_up` and cross-track references; `criticalPath.ts` ranks issues by the longest chain of open hard blockers.
6. **Pull requests**: expanding a repo runs `work-plan list-prs --repo=<key> --json`. The view draws a loading row first and redraws when the reply arrives. **Refresh PRs** on a repo row fetches that repo only.

The graph uses `dist/mermaid.min.js`, which `esbuild.js` builds from `node_modules`, so a dependency update reaches the copy of DOMPurify inside it.
7. **Timed pull** (off by default): `plan-branch sync` per repo that has a local clone. See [data-flow.md](architecture/data-flow.md#viewer-pull-requests-and-the-timed-pull).
8. **Start in Agent**: the viewer runs `where-was-i` for the track and hands the summary to Claude or Codex, unsent. See [data-flow.md](architecture/data-flow.md#viewer-start-in-agent).

### Session-start resume note

After `resume-hook enable`, Claude Code runs `work-plan where-was-i --resume --hook` when a session starts. See [data-flow.md](architecture/data-flow.md#session-start-resume-note).

### Read/write contract

- **Reads**: `export --json`, plus small read verbs (`list-prs`, `list-open-issues`, `plan-status --json`, `auth-status`, `which-repo`, `doctor`, `notes-vcs status`) — no mutation.
- **Writes**: every write goes through `runWrite()` / `executeWrite()` to a CLI verb (`set`, `slot`, `batch-slot`, `move`, `close`, `new-track`, `rename-track`, `set-next-up`, `archive-track`, `push-track`, `unshare-track`, `plan-confirm`, `close-issue`, `in-progress`, and more). "Sync Shared Plan" and the timed pull run `plan-branch sync`. The viewer holds no write logic of its own.
- **Confirm flow**: `executeWrite()` in `write.ts` handles the two-step `needs_confirm` → `writeAnyway` / `cancel` flow, for both the public-repo heads-up and push approval.
- **Message guard**: a message from the webview is acted on only if `isWebviewMessage` accepts its shape.
- **Safe file open**: a plan path is opened only if it is a real file inside the repo (no symlink, no escape; `pathSafety.ts`).

## Configuration

Single config file: `~/.claude/work-plan/config.yml` (or `~/.agents/work-plan/config.yml` on Codex).

```yaml
notes_root: /absolute/path/to/notes
repos:
  myproject:
    github: org/myproject
    local: /path/to/local/checkout   # optional — enables shared tracks + git state
```

`notes_root` houses private tracks. Setting `local:` on a repo entry opts into shared tracks under that clone's `.work-plan/` directory. Setting `plan_branch:` on a repo entry pins that shared tier to a dedicated branch (see `plan-branch init`).

Other optional keys: `assume_private_when_unknown` (all-private teams), `stall_days` (plan-staleness window), `next_up_default` (global next-up preset) and `brief_auto_scope`.

## Testing

```
# Python CLI (offline — every gh/git call is mocked)
cd skills/work-plan && python3 -m unittest discover tests

# VS Code extension (Node test runner)
cd vscode && npm run typecheck && npm test && npm run build
```

Both suites are fully offline. The Python suite uses `unittest.mock` for all subprocess calls; the Node suite uses a fake `CliRunner` that never spawns real processes.
