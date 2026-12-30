# Data Flow

> Companion to: [overview.md](overview.md) · [components.md](components.md)
>
> Last checked against `dev` at `60e3294` and VS Code extension `0.26.0`.

Flows that carry the most complexity:

1. [Refresh and export with GitHub budget protection](#refresh-and-export-with-github-budget-protection) — what the viewer and `export --json` do to stay inside GitHub's limits
2. [Write and push with approval gates](#write-and-push-with-approval-gates) — public-repo heads-up and push approval
3. [`brief`](#brief--multi-track-snapshot) — multi-track snapshot
4. [`handoff`](#handoff--with-claude-driven-next_up) — wrap up a work block + Claude-driven `next_up`
5. [`orient` (track mode)](#orient--track-mode) — re-orient on a track
6. [Two-step AI subcommands](#two-step-ai-subcommands-group--suggest-priorities--auto-triage) — `group`, `suggest-priorities`, `auto-triage`
7. [Viewer: critical path and graph](#viewer-critical-path-and-graph)
8. [Viewer: pull requests and the timed pull](#viewer-pull-requests-and-the-timed-pull)

Start with [Viewer startup](#viewer-startup) to see when project loading begins.

A note on delivery (plugin vs script) and the source-vs-runtime gap is at the [end](#delivery--install-time).

---

## Viewer startup

![Viewer startup and CLI handoff: an empty window waits, while an open folder lets the viewer request JSON from the installed CLI.](diagrams/viewer-cli-startup.svg)

The extension requires the installed `work-plan` CLI. The Claude Code and Codex skills are optional. The CLI reads track Markdown, local Git state and GitHub issues through `gh`. The viewer uses the returned JSON to populate Tracks and graph views. Plans and Pull Requests use dedicated CLI reads, and write actions invoke their corresponding CLI subcommands.

With no folder, the viewer leaves the saved export unopened and makes no Work Plan CLI calls. With a folder and auto-focus enabled, the Tracks view uses a remembered focus immediately. On the first visit, it holds Tracks until the folder lookup resolves.

## Refresh and export with GitHub budget protection

The viewer never talks to GitHub. It runs `work-plan export --json` and shows the result. Most `gh` reads spend GitHub's hourly GraphQL budget, so both sides add limits.

![Sequence: the viewer gate allows an export; the CLI reads the free rate limit; with a low budget it returns local data, otherwise it fetches issues in batches of 100 and falls back to at most 40 single fetches; the reply lists unreadable repos.](diagrams/refresh-flow.svg)

*Text version:*

1. **Viewer gate.** Timer, folder-watcher and window-focus refreshes ask `BackgroundRefreshGate` first. It skips when the window or view is hidden (and catches up once on return), waits until 10 s after the last export, drops a watcher event that is the echo of the extension's own write (within 3 s), and skips while GitHub is rate-limited. Manual and post-write refreshes go straight through. Overlapping refreshes are coalesced by `SingleFlight`.

   **Repo focus.** See [viewer startup](#viewer-startup) for the folder and focus checks. While one repo is focused, the viewer runs `export --json --repo=<owner/name>`, so the steps below cover that repo only. `mergeScopedExport` keeps the other repos' last loaded data. Leaving the focus runs a full export. At startup, the focus stored for the workspace is applied to the saved tree before `which-repo` answers.
2. **Budget check.** The CLI reads `gh api rate_limit` once. That REST call is free. If the budget cannot be read, the export carries on as before.
3. **Low budget (under 250 left).** The CLI skips visibility, issue and open-issue reads, and returns tracks with no issue data plus `github_rate_limit` (`skipped: true`, with `remaining`, `limit`, `reset_epoch`, `reset_iso`).
4. **Otherwise.** Per repo, issues come from GraphQL in chunks of 100 (`fetch_repo_issues_graphql`). Visibility and open-issue reads run in the same bounded pool. A shared semaphore keeps at most 4 `gh` processes in flight across all of it, each with a 30 s timeout.
5. **Fallback.** Numbers GraphQL did not return (deleted, moved, no access) get a single-issue fetch, at most 40 per export (`EXPORT_FALLBACK_CAP`). If any chunk hit a rate limit, no fallback calls are made at all, because the limit is account-wide.
6. **Errors are data.** Repos that lost issues to a rate limit or to the cap (`unavailable_repos`), and repos whose open-issue read failed, are listed in `github_fetch_errors`. Nothing sleeps or retries.
7. **Viewer after the reply.** If `github_rate_limit` says `skipped` (or `remaining` is under 250) and the reset time is ahead, background refreshes pause until then and a status note shows the time. A skipped export has no issue data, so `keepLastGoodIssues` copies each track's issues, roll-up and the untracked lists from the last good export. A timer fires one refresh just after the reset.

Other commands read GitHub through the same batched helper: `brief` fetches once per repo (not once per track) and `fetch_issues` falls back to single fetches only when GraphQL misses a number and GitHub has not said it is rate-limiting.

---

## Write and push with approval gates

Every write command works without a terminal: flags in, JSON out. Two kinds of gate can stop it before it changes anything.

![Flowchart: a write checks repo visibility; public or unknown visibility returns a confirm token and the caller re-runs with it; a push also verifies its destination, lists outgoing commits, passes an approval gate and pushes only its own commit.](diagrams/write-push-flow.svg)

*Text version:*

- **Public-repo heads-up (every write).** `write_guard.needs_confirm` asks `gh` for the repo's visibility. Private: write. Public or unknown: print `{"needs_confirm": true, "reason": …, "token": …}`, exit 0, change nothing. The caller (the viewer shows a modal) re-runs with `--confirm=<token>`. Unknown visibility fails closed unless `assume_private_when_unknown: true`; public is never relaxed.
- **Push approval (`push-track`, `unshare-track`).** Before any change, `resolve_push_destination` checks every push URL of `origin`. A plain github.com URL matching the configured repo is verified; any other URL is "unverified" and needs approval; several different URLs, or a failed read, refuse. `outgoing_commits` lists what a push would publish, measured against the remote's real tip; if that cannot be read, the command refuses. When the destination is unverified, or other unpushed commits would go out too, the command prints `needs_confirm` with the destination and the commit subjects (first 10). The token is bound to destination, command, track, branch and the exact commit list, so approving one thing never covers another.
- **Push own commit.** After approval the command commits, then `push_commit` pushes only that commit, and only if the branch tip is still the approved tip plus exactly one commit; otherwise nothing is pushed and the commit stays local.
- **`plan-branch push`.** Publishes the whole plan branch by design. It verifies the destination the same way, asks for a token on an unverified or public destination, and `--dry-run` previews the commits.
- **Archive moves** (`archive-track`, `plan-archive`, `close`) refuse any path that passes through a symlink or leaves its root, and never overwrite an existing file.

---

---

## Session-start resume note

Off until you run `resume-hook enable`, which adds one SessionStart hook to Claude Code's settings.

```mermaid
flowchart TD
    A["Session starts, /clear or compact"] --> B["where-was-i --resume --hook"]
    B --> C{"Folder belongs to a configured repo with an active track?"}
    C -- no --> N["Print nothing"]
    C -- yes --> D{"More than one track?"}
    D -- yes --> L["Note lists the track names"]
    D -- no --> E{"Private repo, and last session readable and 30 days old or less?"}
    E -- no --> S["Note has the track name and last session date"]
    E -- yes --> F["Note adds next pick, summary and local git state"]
```

The note reads local files and local git only: no `gh`, no network, no writes. Visibility comes from a local cache that `resume-hook enable` fills (`lib/resume_note.py`).

## Close an issue with a check

```mermaid
flowchart TD
    A["close-issue --verify CMD"] --> B{"One configured local clone?"}
    B -- no --> X["Stop: issue stays open"]
    B -- yes --> C{"Public or unknown repo without a valid confirm token?"}
    C -- yes --> T["Return needs_confirm: nothing runs"]
    C -- no --> D["Run CMD in the clone"]
    D -- "exit 0" --> E["Close the issue and record CMD in a comment"]
    D -- "fails or times out" --> X
```

## Viewer: Start in Agent

```mermaid
flowchart TD
    A["Start in Agent on a track"] --> B["CLI: where-was-i for the track"]
    B --> C{"Which agent?"}
    C -- "Claude CLI" --> D["VS Code terminal: claude --prefill"]
    C -- "Codex CLI" --> E["Copy summary, open codex in a VS Code terminal, user pastes"]
    C -- "Claude Code App or Codex App" --> F{"Supported platform and local window?"}
    F -- yes --> G["Open the app link with the summary"]
    F -- no --> H["Copy summary to clipboard"]
    G -- "open fails" --> H
```

Nothing is sent for the user. The agent starts in the repo's local clone when one is configured. A CLI that is not installed also gets the summary on the clipboard.

## `brief` — multi-track snapshot

Read-only. Walks every active track, reads GitHub state once per repo, and prints a sorted snapshot. Output is the deliverable — the LLM relays it verbatim into chat. With no `--repo`, `brief` scopes itself to the repo of the current directory (`--repo=all` forces everything).

```mermaid
sequenceDiagram
    actor User
    participant LLM as Claude Code
    participant CLI as work_plan.py brief
    participant FS as Track files (.md)
    participant gh
    participant git

    User->>LLM: /work-plan brief
    LLM->>CLI: Bash(python3 ... brief)
    CLI->>FS: load_config() → notes_root, repos
    CLI->>FS: discover_tracks() — both tiers, parse frontmatter
    loop per repo
        CLI->>gh: fetch_issues(all issue numbers of that repo's tracks)<br/>(batched GraphQL, 100 per query)
        gh-->>CLI: issue state, labels, milestone
        CLI->>gh: recent issues for new-issue hints
    end
    loop per active track
        opt local clone configured
            CLI->>git: branch / uncommitted / ahead (one read per repo+branch)
            git-->>CLI: state
        end
        CLI->>CLI: detect_drift(body, github_issues)
        CLI->>CLI: closure.is_closure_ready(signals)
    end
    CLI->>CLI: render.time_aware_framing(gap, hour)
    CLI-->>LLM: full snapshot text (stdout)
    LLM-->>User: relay verbatim in fenced code block
```

**Why numbers, not `gh issue list`**: tracks reference specific issue numbers; fetching only those (100 per GraphQL query) is cheaper than listing a whole repo and avoids label-filter drift. Tracks that share a repo share one fetch, and tracks that share a branch share one set of git reads (`lib/git_snapshot.py`).

---

## `handoff` — with Claude-driven `next_up`

The most complex flow in the system. The CLI does the deriving; the LLM does the picking. Two CLI invocations bracket one LLM reasoning step.

```mermaid
sequenceDiagram
    actor User
    participant LLM as Claude Code
    participant CLI as work_plan.py handoff
    participant FS as Track file
    participant gh
    participant git

    User->>LLM: /work-plan handoff <track>
    LLM->>CLI: Bash(python3 ... handoff <track>)

    CLI->>FS: parse_file → meta, body
    CLI->>FS: extract last_session, open_items from canonical table

    Note over CLI,git: Attribution rules (handoff.py _recent_commits)
    alt frontmatter has github.branches
        CLI->>git: git log <branch> --since=<last_handoff>
    else no branches listed
        CLI->>git: git log --all --since=<last_handoff>
        CLI->>CLI: filter to commits mentioning #NNNN<br/>where NNNN ∈ track.github.issues
    end

    CLI->>git: uncommitted (only if current branch ∈ track.github.branches)
    CLI->>gh: fetch_issues(track.repo, issue_nums)
    gh-->>CLI: issues incl. closedAt
    CLI->>CLI: filter to closed-since-last_handoff
    CLI->>CLI: find_new_issues_for_tracks (recent unlinked)

    CLI->>FS: append_session_log(### Session — <ts>)
    CLI->>FS: update_row_status for each issue (canonical table)
    CLI->>FS: write_file with new last_handoff timestamp
    CLI-->>LLM: full handoff output + fresh-session prompt block

    Note over LLM: Claude reads output + project memory<br/>(MEMORY.md, ~/.claude/projects/.../memory/)<br/>Picks next single issue OR tight cluster (2-4)<br/>Justifies the pick in 1-2 sentences

    LLM->>CLI: Bash(... handoff <track> --set-next 4167,4148)
    CLI->>FS: write next_up: [4167, 4148] to frontmatter
    CLI-->>LLM: ✓ next_up set to [4167, 4148]
    LLM-->>User: relay handoff output + show pick + invite override
```

**Body-first principle**: when `git`/`gh` data is missing or unattributable, the output still lands meaningfully because the canonical body table + last session log are always available. See `handoff.py:_open_items_from_canonical`.

**Branch-attribution conservatism**: if no branches are listed in frontmatter and the current branch isn't recognized, `_uncommitted_files` returns empty rather than misattributing another track's work-in-progress. This is deliberate — false attribution is worse than missing data.

---

## `orient` — track mode

Read-only. Produces a ~15-line paste block designed to be pasted into a fresh terminal in another Claude Code session. No writes.

```mermaid
sequenceDiagram
    actor User
    participant LLM as Claude Code
    participant CLI as work_plan.py orient
    participant FS as Track file
    participant gh
    participant git

    User->>LLM: /work-plan orient <track>
    LLM->>CLI: Bash(python3 ... orient <track>)

    alt track arg given
        CLI->>FS: find_track_by_name(name, tracks)
    else no arg
        CLI->>git: branch + recent commits + modified files for cwd
        Note over CLI: Falls through to cwd-snapshot mode<br/>(non-track-bound work)
    end

    CLI->>FS: parse_file → meta, body
    CLI->>gh: fetch_issues(track.repo, track.meta.github.issues)
    opt local clone configured
        CLI->>git: branch / ahead / uncommitted
    end

    CLI->>CLI: extract last_session block from body
    CLI->>CLI: format paste block (priority · last session · next pick · git state)
    CLI-->>LLM: ~15-line paste block (stdout)
    LLM-->>User: relay verbatim in fenced code block
```

The cwd-fallthrough is what makes `orient` viable for non-track work — drop into a directory that isn't yet a track, run `/work-plan orient`, get a useful snapshot anyway.

---

## Two-step AI subcommands (`group` / `suggest-priorities` / `auto-triage`)

All run as **CLI → LLM → CLI** with a JSON file in a per-user cache directory (`~/.claude/work-plan/cache/`, mode `0700`) as the handoff format. The CLI never makes an LLM call directly.

```mermaid
sequenceDiagram
    actor User
    participant LLM as Claude Code
    participant CLI as work_plan.py
    participant gh
    participant Tmp as ~/.claude/work-plan/cache/*.answers.json

    User->>LLM: /work-plan group --milestone=v1.0.0
    LLM->>CLI: Bash(... group --milestone=v1.0.0)
    CLI->>gh: gh issue list (matching milestone/label/repo)
    gh-->>CLI: issues (number + title only)
    CLI-->>LLM: prompt block: "cluster these issues into thematic tracks, then write JSON to the cache dir (groups.answers.json)"

    Note over LLM: Read titles, decide clusters,<br/>generate slug + member-issue-list per cluster
    LLM->>Tmp: Write tool → JSON
    LLM-->>User: show proposed clusters BEFORE applying

    User->>LLM: looks good
    LLM->>CLI: Bash(... group --apply)
    CLI->>Tmp: read JSON
    CLI->>CLI: write <repo>/<slug>.md per cluster<br/>(frontmatter + canonical issue table)
    CLI-->>LLM: ✓ created N tracks
    LLM-->>User: confirmation
```

Identical structure for `suggest-priorities`, except the JSON contains `{issue_num: "P0|P1|P2|P3"}` and `--apply` runs `gh issue edit --add-label priority/PN`.

`auto-triage` assigns untracked open issues to existing tracks. The scan stamps a `batch_id` into the batch file; the agent writes answers with a verdict per issue (suggest or abstain), a track, a runner-up, a confidence and a rationale. `--apply` slots the accepted ones. `--heuristic` produces the same answer shape with no LLM at all (milestone match, track-label match, title keywords; stamped `source: "heuristic"`). The VS Code viewer reads the answers file into a **Suggested** bucket (clear, confident) and a **Needs review** bucket, and ignores a file whose `batch_id` does not match the current scan.

**Collision guard.** When the viewer accepts a suggestion it passes `--expect=<fingerprint>`, a hash of the target track's current issue list (`issues_fingerprint`; the viewer's `fingerprint.ts` must match the CLI byte for byte). The CLI re-reads the track file just before writing; if the list changed since the fingerprint was taken, it aborts with a stale marker and the viewer re-offers on fresh data. Only the issue list is replaced, so concurrent edits to the body or other frontmatter survive.

**Privacy note**: only issue **titles** are sent to the model. Issue bodies, code, and PR contents are not.

---

## Viewer: critical path and graph

Both are derived in the viewer from the export; the CLI adds no extra data for them.

![Critical Path copy flow: CLI export becomes a viewer trace, then Copy formats it as Path, Task list or Work order.](diagrams/viewer-critical-path-copy.svg)

The viewer handles **Format → Copy** locally. See the [copy examples](../../vscode/README.md#full-map-and-critical-path) for the exact text each format returns.

- **Inputs:** each issue's `blocked_by` links (from GitHub issue dependencies, fetched with the issue) and each track's `depends_on` list.
- **Rank:** the number of steps in the longest chain of open hard blockers behind an issue. Rank 0 is startable; one step behind is "waiting"; two or more steps, or a loop, is "blocked". An issue already in progress is counted on its own, so startable + in progress + waiting + blocked equals open.
- **Outputs:** the Mermaid dependency graph in the detail panel, per-track and per-milestone roll-ups, and a copyable trace of one issue's flow (as paths, a task list or an order). Pure functions with no clock or randomness, so the same export always draws the same graph.
- **Next-up ranking** is separate and lives in the CLI: per-track presets (`flow`, `priority-driven`, `backlog`, or a custom list) order open, unblocked issues; `set-next-up` writes the preset and `next_up_auto: true` makes `brief` compute the queue live.

---

## Viewer: pull requests and the timed pull

![Flowchart: the Pull Requests view and the timed pull both pass the command gate; list-prs reads GitHub with one GraphQL query; plan-branch sync fetches and fast-forwards the shared plan branch.](diagrams/viewer-prs-and-sync.svg)

*Text version:*

- **Pull Requests view.** Expanding a repo runs `work-plan list-prs --repo=<key> --json`: one GraphQL query for the 50 most recently updated open pull requests. A repo with nothing loaded shows a loading row at once, and the view redraws when the reply arrives. Rows are held in memory until **Refresh** (every repo) or **Refresh PRs** on a repo row (that repo). Nothing polls. While GitHub's budget is low (reported by the export or by `list-prs` itself), loaded rows stay and nothing new is fetched. A CLI without `list-prs` gives an "update work-plan" row.
- **Timed pull.** `workPlan.sharedPlanSyncInterval` is 0 (off) by default, or 300, 900 or 3600 seconds. A tick is skipped unless the window is focused and the Tracks view or detail panel is visible. It runs `plan-branch sync <repo> --json` for each configured repo with a local clone, with git and ssh password prompts turned off. It only fast-forwards, and leaves a dirty or diverged plan worktree alone. If a plan moved, the viewer requests a background refresh. Problems go to the output channel.
- **Command gate** (`gateRunner`). An extension command waits for a running pull to finish. A pull is skipped, not queued, while a command runs. `export` only reads, so it passes through.

---

## Delivery & install-time

The flows above describe **run-time**. Install is separate, and now has two shapes — a **plugin** install (recommended) and the **script** install.

```mermaid
sequenceDiagram
    actor User
    participant MP as agent-plugins marketplace
    participant Cache as plugin cache (~/.claude/plugins/… or ~/.codex/…)
    participant CLI as work_plan.py

    Note over User,Cache: Plugin install (Claude or Codex)
    User->>MP: /plugin install work-plan@stylus-nexus  (or codex plugin add)
    MP->>Cache: fetch repo at the pinned release tag → <ver>/
    Note over Cache: bin/ on PATH, commands/ namespaced as /work-plan:*
    User->>CLI: /work-plan:brief  → bin/work-plan resolves work_plan.py relative to itself
    CLI->>CLI: load_config() → ensure_config() seeds ~/.claude/work-plan/ on first run
```

```mermaid
sequenceDiagram
    actor Dev
    participant SH as install.sh / .ps1
    participant Home as ~/.claude/
    participant CLI as /work-plan slash command

    Note over Dev,CLI: Script install (Cursor / direct / dev loop)
    Dev->>SH: ./install.sh
    SH->>SH: verify gh + git + yq + python3 on PATH
    SH->>Home: cp -R skills/work-plan ~/.claude/skills/ (+ .installed-from marker)
    SH->>Home: install bin/work-plan launcher (+ .cmd on Windows)
    SH->>Home: cp installer/work-plan.md → ~/.claude/commands/work-plan.md  (dispatcher only)
    SH->>CLI: seed config via the CLI (one home ~/.claude/work-plan/)
    SH->>SH: smoke test (work_plan.py --help)
    Dev->>CLI: /work-plan brief
```

**Source-vs-runtime gap (script path):** editing files in the repo does not affect an installed copy — re-run `./install.sh`. Direct CLI invocation (`python3 skills/work-plan/work_plan.py …`) bypasses the gap and is the recommended dev-loop shortcut. (Plugin installs update via `/plugin update` when the marketplace tag advances.)

> Storage tiers (private `notes_root` and the shared `.work-plan/` tier on a plan branch) are described in [overview.md](overview.md#where-tracks-live-two-tiers) and [../architecture.md](../architecture.md#track-model).
