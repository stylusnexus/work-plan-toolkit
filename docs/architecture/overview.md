# Architecture Overview

> Companion to: [README.md](../../README.md) · [AGENTS.md](../../AGENTS.md) · [skills/work-plan/SKILL.md](../../skills/work-plan/SKILL.md)
> See also: [components.md](components.md) · [data-flow.md](data-flow.md) · [../architecture.md](../architecture.md)
>
> Last checked against `dev` at `60e3294` and VS Code extension `0.26.0`.

## What this is

A pure-Python CLI with multiple delivery faces. The **CLI is the single engine**; everything else is a face on it:

- a **Claude Code plugin** and a **Codex plugin** (one repo, two manifests — `.claude-plugin/` and `.codex-plugin/`), distributed via the `stylusnexus/agent-plugins` marketplace;
- a **`SKILL.md`** that teaches the LLM when to invoke the CLI and how to relay output;
- the legacy **`install.sh`/`install.ps1`** script path for Cursor / Copilot / direct-CLI users;
- the **VS Code viewer** (`vscode/`, a separate TypeScript project) that reads `work-plan export --json` (plus small read verbs such as `list-prs`) and writes by shelling to the CLI.

The CLI is portable to any shell; the plugin/skill discovery layers on top. Whatever the face, the rules (tier choice, the public-repo heads-up, push approval, GitHub-budget protection, frontmatter↔table sync, GitHub-as-canonical) live in the one CLI — no logic is duplicated per face.

![System context: three delivery faces call one Python CLI, which reads GitHub through gh, git clones, and track files.](diagrams/overview-system-context.svg)

*Text version:* the Claude/Codex plugin, the VS Code viewer and a plain terminal all call the one `work-plan` CLI. The CLI talks to GitHub only through `gh`, to git clones through `git`, and to track files (private `notes_root` and shared `.work-plan/`) through `yq`.

## Technology stack

| Layer | Implementation |
|---|---|
| CLI runtime | Python 3.9+, **stdlib only** (no `pip install` step). Argparse-style dispatching done by hand. |
| YAML I/O | Shells out to **mikefarah `yq`** (Go binary). Used in two places: `lib/config.py` (read config) and `lib/frontmatter.py` (read/write track frontmatter). |
| Git access | Shells out to `git` (`lib/git_state.py`). |
| GitHub access | Shells out to `gh` only (`lib/github_state.py`, `lib/rate_limit.py`, `lib/new_issues.py`) — including `gh api graphql` for batched issue reads and `gh api rate_limit` for the budget check. No tokens are read or stored; `gh auth` is the only credential surface. Calls are bounded: 30 s timeout each and at most 4 `gh` processes at once. See [GitHub budget protection](#github-budget-protection). |
| LLM access | None directly. Two-step subcommands (`group`, `suggest-priorities`, `auto-triage`) print a prompt to the terminal and rely on the surrounding agent (Claude Code, Codex, etc.) to write JSON to a per-user cache file under `~/.claude/work-plan/cache/`. The CLI then re-reads it on `--apply`. |
| VS Code viewer | `vscode/` — TypeScript, own `package.json`, esbuild bundle, `node --test`. Spawns the CLI as a child process; never talks to GitHub itself. Published to the VS Code Marketplace and Open VSX. Declares a minimum CLI version (`MIN_CLI_VERSION`) and warns on an older CLI. |
| Distribution | **Plugin (recommended):** `stylusnexus/agent-plugins` marketplace with a per-host index — `.claude-plugin/marketplace.json` (Claude) and `.agents/plugins/marketplace.json` (Codex; Codex can't parse Claude's source form, so it needs its own). Manifests `.claude-plugin/plugin.json` + `.codex-plugin/plugin.json`, version = CalVer synced by `version-bump.yml`. |
| Installer (script path) | `install.sh` (bash) + `install.ps1` (PowerShell), in lockstep. Copies skills into `~/.claude/skills/`, installs the `bin/work-plan` launcher (+ `bin/work-plan.cmd` on Windows), copies the standalone dispatcher from `installer/work-plan.md`, and **self-seeds** config via the CLI (one home: `~/.claude/work-plan/`). |
| CLI launcher | `bin/work-plan` — resolves `work_plan.py` relative to itself (works in the plugin cache, `~/.claude`, `~/.agents`). Plugin installs get `bin/` on PATH automatically. |
| Tests | `unittest` from stdlib: **~1,800 test functions across ~120 files** under `skills/work-plan/tests/`, plus launcher and installer tests in the repo-root `tests/`. All `gh` / `git` calls are mocked; offline. The viewer has its own Node test suite (`vscode/src/**/*.test.ts`). |

## High-level architecture

```mermaid
flowchart TB
    subgraph user["User surface"]
        slash["/work-plan &lt;sub&gt;<br/>(Claude Code slash command)"]
        terminal["Direct CLI<br/>(python3 work_plan.py &lt;sub&gt;)"]
    end

    subgraph skill["~/.claude/skills/work-plan/ (installed copy)"]
        skillmd["SKILL.md<br/><i>prompt-engineering: when to relay verbatim,<br/>when to set next_up, two-step AI flow</i>"]
        dispatcher["work_plan.py<br/><i>SUBCOMMANDS dict → import commands.&lt;name&gt;</i>"]
    end

    subgraph commands["commands/ (~50 modules)"]
        bhoh["brief · handoff · orient · hygiene<br/><i>verbatim-relay outputs</i>"]
        edit["slot · move · close · set · new-track · refresh-md · reconcile<br/><i>edit track frontmatter / body</i>"]
        ai["group · suggest-priorities · auto-triage<br/><i>two-step LLM-in-the-loop</i>"]
        ps["plan-status · plan-*<br/><i>doc/plan liveness vs git+fs</i>"]
        admin["init-repo · list · export · list-prs · doctor · plan-branch · push-track"]
    end

    subgraph lib["lib/ (~35 helpers, no third-party deps)"]
        config["config.py<br/>tracks.py<br/>frontmatter.py"]
        derive["github_state.py · rate_limit.py<br/>git_state.py · git_snapshot.py<br/>new_issues.py · next_up.py"]
        body["status_table.py<br/>session_log.py<br/>drift.py · closure.py<br/>write_guard.py · membership_guard.py · archive.py"]
        plan["manifest.py · verdict.py<br/>doc_discovery.py · status_header.py<br/>llm_evidence.py · reconcile_actions.py<br/>export_model.py · plan_worktree.py · notes_vcs.py"]
        present["render.py · prompts.py"]
    end

    subgraph external["External tools (shelled out, never wrapped)"]
        gh["gh CLI<br/>(uses user's gh auth)"]
        git["git"]
        yq["yq (mikefarah, Go)"]
    end

    subgraph state["Local state"]
        cfg["~/.claude/work-plan/config.yml"]
        notes["&lt;notes_root&gt;/&lt;repo&gt;/&lt;track&gt;.md<br/><i>YAML frontmatter + markdown body</i>"]
    end

    slash --> dispatcher
    terminal --> dispatcher
    skillmd -.->|"read by LLM at session start"| slash
    dispatcher --> commands
    commands --> lib
    lib --> external
    external --> gh
    external --> git
    external --> yq
    lib <--> state
```

## Delivery modes

There are three ways the CLI reaches a user; all run the same `work_plan.py`:

| Mode | Install | Where the code lives | Invoke |
|---|---|---|---|
| **Claude plugin** (recommended) | `/plugin install work-plan@stylus-nexus` | `~/.claude/plugins/cache/stylus-nexus/work-plan/<ver>/` | `/work-plan:brief` … `/work-plan:run <sub>` (namespaced) |
| **Codex plugin** | `codex plugin add work-plan@stylus-nexus` | `~/.codex/plugins/cache/…` | `@work-plan` / `/skills` |
| **Script** (Cursor/direct) | `./install.sh` / `.\install.ps1` | `~/.claude/skills/work-plan/` | bare `/work-plan <sub>` or `python3 …/work_plan.py` |

The `bin/work-plan` launcher resolves the CLI in any of these layouts. The `export --json` read surface (schema 1) is the viewer's main read path. Smaller read verbs such as `list-prs` cover the rest; all of them go through the CLI.

## Source vs runtime (script-install gap)

The toolkit has a meaningful gap between **source** and **runtime** for the script path:

```mermaid
flowchart LR
    src["Repo<br/>(this directory)"]
    inst["install.sh / install.ps1"]
    run["~/.claude/skills/work-plan/<br/>(installed copy)"]
    cli["/work-plan slash command<br/>uses installed copy"]

    src -->|"copy + drop .installed-from marker"| inst
    inst --> run
    run --> cli
    src -.->|"./install.sh re-run after every edit"| inst
```

**Implication for development**: editing files in this repo does not affect the running `/work-plan` command. After every change you want to test through the slash command, re-run `./install.sh`. To skip that gap during development, invoke the CLI directly (`python3 skills/work-plan/work_plan.py <sub>`) — it doesn't need to be installed to run.

## Data model: derive, don't duplicate

GitHub is canonical for issue state. Track markdown files are lightweight references — they list issue numbers in YAML frontmatter, plus a few derived fields (`priority`, `milestone`, `next_up`, `last_handoff` timestamp). Every CLI invocation re-derives state live from `gh` / `git` / the markdown body. There is no cache, no database, no sync job. (The viewer keeps its last good export in memory, and in VS Code's own storage, purely so a failed refresh does not blank the tree. That is the viewer's copy, never a source of truth.)

Track frontmatter shape (canonical example):

```yaml
---
track: ux-redesign                  # slug, also matches filename stem
status: active                      # active | in-progress | blocked | parked | shipped | abandoned
launch_priority: P1
milestone_alignment: v1.0.0
github:
  repo: stylusnexus/myproject
  issues: [4167, 4148, 4149]        # all issues this track tracks
  branches: [feat/ux-overhaul]      # optional; enables git attribution in handoff
  references: [4210]                # optional: cross-track scope, not ownership
next_up: [4167]                     # what to pick up next session
next_up_order: flow                 # optional ranking preset: flow | priority-driven | backlog | custom
last_touched: 2026-04-29T09:14
last_handoff: 2026-04-28T18:02
---
```

Other optional keys include `blockers`, `depends_on` (track-level dependencies), `plan` (link to a plan/spec doc) and `next_up_auto`. The body is freeform markdown, but `commands/` care about two specific structures: a **canonical issue table** (parsed by `lib/status_table.py`) and a **session log** section (`## Session log` with `### Session — <ts>` entries appended by `lib/session_log.py`).

## Where tracks live (two tiers)

| Tier | Location | Shared how |
|---|---|---|
| **Private** | `notes_root/<repo>/<slug>.md` | Not shared. Optional local-only history with `notes-vcs` (a personal git repo that is never pushed). |
| **Shared** | `.work-plan/<slug>.md` in the repo clone | Through git. When a repo sets `plan_branch`, the CLI reads and writes this tier in a dedicated git worktree on that branch (default `work-plan/plan`, an orphan branch), so planning never lands on code branches or in PRs. With no `plan_branch`, it is the clone's own `.work-plan/` folder. |

`discover_tracks()` merges both tiers; on a name clash the shared copy wins. `push-track` promotes a private track to the shared tier, and `unshare-track` reverses it. See [../architecture.md](../architecture.md#track-model) for the storage diagram.

## GitHub budget protection

GitHub gives each account a limited GraphQL budget per hour, and most `gh` reads spend it. The export (which feeds the viewer) is the biggest reader, so it is bounded:

- **Batched reads.** Issues are fetched with `gh api graphql`, 100 numbers per query, per repo.
- **Bounded fan-out.** A shared semaphore allows at most 4 `gh` processes at a time, across every repo and phase. Each call has a 30 s timeout.
- **Capped fallback.** Numbers GraphQL did not return get a single-issue fetch, but only up to 40 per export. Numbers past the cap, and every repo hit by a rate-limit error, are reported in `github_fetch_errors` instead of being retried.
- **Free budget check.** Before any GitHub phase the export reads `gh api rate_limit` (a REST call that does not spend the GraphQL budget). If fewer than 250 points remain, it skips every GitHub phase and returns local data plus a `github_rate_limit` field (`remaining`, `limit`, `reset_epoch`, `reset_iso`, `skipped`).
- **One repo under repo focus.** The viewer passes `--repo`, so GitHub is read for the focused repo only.
- **Nothing sleeps or retries.** The CLI reports; the caller decides. The viewer pauses its own background refreshes until the reset time. See [data-flow.md](data-flow.md#refresh-and-export-with-github-budget-protection).

## Write safety

- **Public-repo heads-up.** A write to a public repo (or one whose visibility is unknown) prints `needs_confirm` JSON with a token and changes nothing. The caller re-runs with `--confirm=<token>`.
- **Push approval.** Commands that push the plan branch (`push-track`, `unshare-track`, `plan-branch push`) first resolve where `git push origin` really goes. If that is not the configured GitHub repo, or the push would also publish other unpushed commits, `push-track` and `unshare-track` need an approval token bound to that destination, command, track, branch and exact commit list. If the destination or commit list cannot be read, they refuse. `plan-branch push` publishes the whole branch, so it checks the destination and offers `--dry-run` to preview the commits.
- **Contained paths.** Reading a track file and moving a file into an archive both refuse paths that pass through a symlink or leave their root (`tracks.is_contained_track_file`, `archive.check_move`).
- **Concurrent edits.** `slot`, `batch-slot` and viewer-assisted slotting can pass `--expect=<fingerprint>`; the CLI re-reads the file and aborts if the issue list changed since the fingerprint was taken (`membership_guard`).

![Write and push approval gates: visibility check and confirm token for every write, then destination check, outgoing commit list, approval gate and a single-commit push.](diagrams/write-push-flow.svg)

## Cross-platform / cross-tool surface

Two parallel installer pairs (`install.sh` ↔ `install.ps1`, `uninstall.sh` ↔ `uninstall.ps1`) must stay in lockstep — they implement the same auto-detection (`~/.claude` for Claude Code, `~/.agents` for Codex), the same dependency check (`gh`, `git`, `yq`, `python3`), the same config seeding, and the same `.installed-from` marker semantics for safe overwrites. Launcher ownership additionally requires a stable product marker whose recorded SHA-256 matches the current launcher bytes; an unmanaged or user-modified launcher is preserved by default.

For tools without a native skill system (Cursor, GitHub Copilot), the `shims/` directory contains drop-in instruction files (`.cursorrules`, `copilot-instructions.md`) that approximate what `SKILL.md` provides on Claude Code — condensed CLI usage, verbatim-relay rules, and the two-step AI subcommand pattern.

## Security posture

- No tokens stored. All GitHub access is through the user's existing `gh auth` session.
- No telemetry. No HTTP calls outside `gh`.
- Local-only writes: the skills dirs (`~/.claude/skills/…` for the script path, or the plugin cache for plugin installs), the ownership-verified `bin/work-plan` launcher, `~/.claude/commands/work-plan.md` (script path only), `~/.claude/work-plan/config.yml` (one config home, self-seeded), and the configured `notes_root`.
- `init-repo` writes to config via `yq -i` with JSON-encoded inputs to prevent YAML injection from `--github=` values.
- Symlinked track files and symlinked folders inside a tier are skipped on read, and refused on archive moves (see [Write safety](#write-safety)).
- Pushes are bound to a verified destination and an approved commit list (see [Write safety](#write-safety)).
- GitHub rate limits are respected, not fought: the export stops early when the budget is low and never retries in a loop (see [GitHub budget protection](#github-budget-protection)).
- Installers touch only user-owned dirs; no `sudo`, no privilege escalation.
- Two-step AI subcommands send issue **titles only** to the model (not bodies, code, or PR contents).
- Least-privilege agent tools: both skills declare `allowed-tools` frontmatter, so Claude Code scopes them to their own entrypoints (`work-plan`: `Bash(work-plan:*), Bash(python3:*), Write`; `repo-activity-summary`: `Bash(gh:*)`) rather than unrestricted Bash.
