# work-plan toolkit

[![CI](https://github.com/stylusnexus/work-plan-toolkit/actions/workflows/test.yml/badge.svg?branch=dev)](https://github.com/stylusnexus/work-plan-toolkit/actions/workflows/test.yml)
[![npm](https://img.shields.io/npm/v/@stylusnexus/work-plan)](https://www.npmjs.com/package/@stylusnexus/work-plan)
[![VS Code Marketplace](https://vsmarketplacebadges.dev/version-short/stylusnexus.work-plan-viewer.svg)](https://marketplace.visualstudio.com/items?itemName=stylusnexus.work-plan-viewer)
[![Open VSX](https://img.shields.io/open-vsx/v/stylusnexus/work-plan-viewer?label=Open%20VSX)](https://open-vsx.org/extension/stylusnexus/work-plan-viewer)
[![Open VSX downloads](https://img.shields.io/open-vsx/dt/stylusnexus/work-plan-viewer?label=Open%20VSX%20downloads)](https://open-vsx.org/extension/stylusnexus/work-plan-viewer)
![License: MIT](https://img.shields.io/badge/license-MIT-blue)
![Python 3.9+ stdlib](https://img.shields.io/badge/python-3.9%2B%20stdlib-3776AB)
![Claude Code](https://img.shields.io/badge/Claude%20Code-plugin-7C3AED)
![Codex](https://img.shields.io/badge/Codex-plugin-10A37F)

Track-aware daily work planning for developers running parallel Claude Code / Codex sessions across many GitHub issues.

## What this is

A daily work-planning system for developers running parallel AI sessions across many GitHub issues.

It's made of three things:

- A pure-Python stdlib CLI.
- A set of YAML-frontmattered markdown files ("tracks").
- A `SKILL.md` that tells your AI how to use the CLI.

Together they give you and your agent a shared, live picture of what's in flight, without asking you to maintain it manually.

**Installs as:**

- A plugin for Claude Code and Codex (see [Quick install](#quick-install) for the exact commands).
- An npm global for any editor or terminal (`npm install -g @stylusnexus/work-plan`).
- A VS Code extension (search "Work Plan", publisher `stylusnexus`).

**State is live.** The system derives state from GitHub (`gh`), `git`, and your track files on every run. Nothing is mirrored or cached.

AI sessions get a paste-ready context block. You stay oriented even when switching between a dozen parallel workstreams.

**Why it exists:** born from the frustration of building detailed plans that die the moment you open a new agent session and start over.

Inspired by [Andrej Karpathy's notes on vibe coding](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) and the specific pain of doing enthusiastic work on the wrong thing.

## What this is not

- **Not a Jira / Linear / GitHub Projects replacement.** It doesn't manage sprints, roadmaps, or capacity planning. It helps *you and your AI agent* stay oriented on GitHub issues you already have.
- **Not a standalone issue tracker.** GitHub is canonical. `work-plan` just reads and references it.
- **Not zero-setup.** Requires Python 3.9+, the `gh` GitHub CLI (authenticated), and `yq` (the Go version, not the Python one).
- **Not a background service.** No daemon, no cache, no sync loop. `git pull` is the sync mechanism for shared tracks.
- **Not a replacement for reading your code.** It tells you *what* to work on and *where you left off*, not what the code does.

## Quick install

**Claude Code (recommended):**

```
/plugin marketplace add stylusnexus/agent-plugins
/plugin install work-plan@stylus-nexus
```

**Codex:**

```
codex plugin marketplace add stylusnexus/agent-plugins
codex plugin add work-plan@stylus-nexus
```

**npm (any editor / standalone CLI):**

```
npm install -g @stylusnexus/work-plan
```

**VS Code extension** (the visual viewer):

- Search **"Work Plan"** (publisher `stylusnexus`) in the Extensions view, or run `code --install-extension stylusnexus.work-plan-viewer`.
- Install the `work-plan` CLI too. The Claude Code and Codex skills are optional.
- See [VS Code extension](#vs-code-extension).

**Cursor / Copilot / direct:** clone + `./install.sh` (see [Install](#install)).

Full multi-agent guide: the [**agent-plugins** marketplace README](https://github.com/stylusnexus/agent-plugins). See [Install](#install) below for details, the npm path, and updating.

> **Command names:** examples below use the standalone form `/work-plan <subcommand>` (what `install.sh` gives you).
>
> **Installed as a plugin, commands are namespaced:**
>
> - `/work-plan brief` → `/work-plan:brief`
> - `/work-plan handoff` → `/work-plan:handoff`
> - The long tail is `/work-plan:run <subcommand>`.
>
> On Codex, invoke via `@work-plan` / `/skills`.

## Everyday commands

The essentials you'll use 80% of the time are:

| Command | When |
|---|---|
| `/work-plan brief` | Morning. What's on your plate across every active track. [More](#using-brief) |
| `/work-plan handoff <track>` | End of a work block. Captures what you touched. [More](#using-handoff) |
| `/work-plan orient <track>` | Switching context. [More](#using-orient) |
| `/work-plan resume-hook enable` | Optional. A short resume note for Claude Code. [More](#resume-note-at-session-start) |
| `/work-plan reconcile <track> \| --all \| --repo=<key> [--draft] [--yes]` | Track membership drifted from GitHub labels. [More](#using-reconcile) |
| `/work-plan hygiene [--repo=<key>]` | **Weekly all-in-one cleanup.** [More](#using-hygiene) |
| `/work-plan in-progress <n> [--clear]` | Starting or stopping active work on an issue. [More](#using-in-progress) |
| `/work-plan doctor --fix` | **Preflight + drift check.** [More](#using-doctor) |

### Using `brief`

- Gives a multi-track snapshot across every active track.
- Run it inside a configured repo's checkout and it **auto-scopes to that repo** (one-line banner). `--repo=all` shows everything.
- Add `--repo=<key>` to scope to a specific project.

### Using `handoff`

Three ways to choose `next_up`:

- `--auto-next`: an algorithmic priority-sorted `next_up` (no LLM).
- `--set-next 1,2,3`: explicit numbers.
- Pair with Claude in chat for a curated pick.

### Using `orient`

Gives a ~15-line paste-block of priority / last session / next pick / git state. Drop it into a fresh Claude Code terminal.

### Using `reconcile`

- Use it on label-driven tracks only. For hand-curated tracks, use `refresh-md` instead.
- In an `--all`/`--repo` sweep it also moves issues relabeled from one track to another in the same repo.
- `--draft` previews proposed ADDs/MOVEs/FLAGs.
- `--yes` applies without prompting.
- `--repo=<key>` scopes the sweep to one repo.

### Using `hygiene`

It runs five steps:

1. `refresh-md --all`: pull live GitHub state into every active track's status table.
2. `reconcile --all`: sync frontmatter membership against GitHub labels.
3. `dedupe-tiers`: report shared/private duplicate tracks. No deletes.
4. `milestone-drift`: report `next_up` entries that are closed, un-milestoned, or ordered against their milestones.
5. `duplicates`: flag likely-duplicate issues.

`--repo=<key>` scopes every step to one repo. Without it, step 5 is skipped when more than one repo is configured.

### Using `in-progress`

- Adds the `work-plan:in-progress` label on GitHub, or removes it with `--clear`.
- The repo is resolved from the issue number. You can pass `--repo=<key|slug>` to disambiguate.
- `brief`/`orient`/the VS Code viewer also detect in-progress automatically from a hot `feat/<n>-`/`fix/<n>-` branch.

### Using `doctor`

First it confirms the machine can run work-plan, naming the fix for anything missing:

- Python 3.9+, `git`, `gh` signed in, mikefarah `yq`
- config and `notes_root`

Then it detects config drift after a folder rename or GitHub repo move. It checks whether config.yml, local clones, track frontmatter, and GitHub match (renamed local folder, renamed repo, broken path, duplicate entries, stale per-track `github.repo`).

`--fix` corrects the two safe cases (GitHub-confirmed rename, stale track slug) and re-scans.

## More capabilities

Over forty more subcommands cover:

- slotting new issues into tracks
- closing tracks (shipped/abandoned/parked)
- one-time priority-label backfill

Some capabilities worth calling out explicitly:

### Sharing with teammates

- Track files can live *inside your repo clone* (`.work-plan/<slug>.md`), so teammates see the same planning state via `git pull`.
- The default is private (`notes_root/<repo>/`).
- Register a local clone with `init-repo --local=<path>` to opt into shared mode.
- Pass `--private` to `group` or `new-track` to keep a specific track local. Other commands reject the flag.

See [Shared tracks](#shared-tracks).

### AI-powered clustering (`group`)

Hand a flat list of GitHub issues to your AI and get back thematic track files.

1. Run `group --milestone=X` to fetch all issues in a milestone and get a clustering prompt.
2. Save the JSON answer.
3. Run `group --apply` to create the tracks.

It pairs with `auto-triage` for ongoing maintenance: once tracks exist, `auto-triage` assigns newly-filed untracked issues back into them.

### Coverage and auto-triage

`coverage --repo=<key>` reports how many open issues fall outside the track model (42% on a real production repo). It splits them into:

- issues **already labelled for a track** (a `reconcile --all` fixes those)
- **genuinely unassigned** ones that need a triage decision

`auto-triage --repo=<key>` then produces an AI prompt to assign those orphans to existing tracks. Run both periodically to keep the backlog visible.

### Cross-track dependencies

Set `depends_on: [<track-slug>]` in a track's frontmatter to declare dependencies between tracks.

- The VS Code viewer draws them as thick amber `==>` edges in the dependency graph.
- The detail panel shows clickable dependency chips that go directly to the dependent track.
- Set them with `/work-plan set <track> depends_on=slug1,slug2` or the "Edit Track Fields" right-click menu in VS Code.
- They complement the "owns" edges already inferred from blockers.

### Did the plan ship? (`plan-status`)

Beyond issue tracking, **`plan-status`** answers a different question: *which of your accumulated plan/spec docs actually shipped, half-shipped, or died*.

It checks each plan's declared file-manifest (`Create:`/`Modify:`/`Test:` paths) against git and the filesystem. It does not trust checkboxes, which are routinely left unchecked even for shipped work.

It is read-only by default. Optionally:

- `--stamp`: stamp the verdict into each doc.
- `--llm`: get an AI verdict on prose/ambiguous docs.
- `--archive` (dead plans) and `--issues` (partial ones): act on the results behind confirmation gates.

See [Plan & doc liveness](#plan--doc-liveness-plan-status).

## How it works

The toolkit treats GitHub as the canonical source of issue state and never tries to mirror it.

Track markdown files are lightweight references. They list issue numbers and a few pieces of derived metadata (priority, milestone, `next_up`, `depends_on`, last session timestamp).

The CLI re-derives everything else live from `gh`, `git`, and the markdown body.

```mermaid
flowchart TB
    subgraph sources["Data sources (canonical)"]
        direction LR
        gh["GitHub issues<br/>(via gh CLI)"]
        git["git state<br/>(branch, commits, modified files)"]
        md["Track markdown<br/>(YAML frontmatter + body)"]
    end

    subgraph cli["work-plan CLI (Python stdlib)"]
        direction LR
        brief["brief<br/><i>multi-track view</i>"]
        handoff["handoff<br/><i>capture session + algorithmic or LLM next_up</i>"]
        orient["orient<br/><i>paste-block context for new session</i>"]
        hygiene["hygiene<br/><i>weekly drift + dup sweep</i>"]
    end

    subgraph outputs["Outputs"]
        direction LR
        paste["Paste-ready blocks<br/>(relayed verbatim to chat)"]
        update["Updated frontmatter<br/>(next_up, session log, status table)"]
        sync["GitHub label sync<br/>(reconcile, refresh-md)"]
    end

    sources --> cli
    cli --> outputs
    update -.->|"next day"| md
```

### Daily rhythm

**Morning**

- `brief` shows your multi-track plate.
- Then `orient <track>` produces a ~15-line paste-block to drop into a fresh agent session.

**End of work block**

`handoff <track>` captures what you touched. See [setting `next_up`](#setting-next_up-for-tomorrow).

**Weekly**

`hygiene` runs these in sequence:

- `refresh-md --all`
- `reconcile --all`
- `dedupe-tiers` (report-only)
- `milestone-drift` (report-only)
- `duplicates`

This keeps status icons, GitHub labels, tier dedup, next-up freshness, and issue-dedup state honest.

### Setting `next_up` for tomorrow

There are three ways:

- **Algorithmic:** `handoff <track> --auto-next` (no LLM). Picks the top 3 by priority, then most-recently-updated, with blockers excluded. An interactive `[Y/n/edit]` prompt lets you accept, edit, or skip.
- **Explicit:** `handoff <track> --set-next 4167,4148`, when you know exactly which issues are next.
- **Free-form:** via Claude in your agent session, which can review project memory and write a curated list back.

The two `--*-next` flags are the no-LLM paths.

`--suggest-next` is the read-only, non-interactive sibling of `--auto-next`. It prints the same suggestion as JSON and writes nothing. It feeds the picker that the VS Code **Set Next-Up (auto-suggest)** command confirms, since the TTY prompt can't run under the extension.

### Automatic `next_up` and ranking presets

If you don't want to curate a track at all, set `next_up_auto: true` in its frontmatter. `brief` then derives the list live on each run and ignores what's stored.

When `next_up_auto: true` is on, the default ranking is `flow`.

| Preset | Order |
|---|---|
| `flow` (default) | milestone → dependency → priority → recency |
| `priority-driven` | priority first, no milestone bias. Good for backlogs with no milestones |
| `backlog` | oldest issues first. Surfaces stalled work |

- Override per track: `set-next-up <track> --preset=<name>`.
- Global fallback: set `next_up_default: <name>` in your config.
- Custom criterion order: `set-next-up <track> --order=aging,priority,dependency`.
- Clear a track's override: `--clear`.
- Toggle auto-derivation: `--auto=on|off` (no hand-editing frontmatter required).

### Frontmatter comments survive writes

(#491) Unchanged frontmatter is kept byte-for-byte, and changed keys are edited in place.

A comment between list entries travels with a neighbouring entry. So comments on an entry you remove may be dropped, and the write prints a warning with the count.

Rationale in the body (`lift-rationale`) is still the only place it renders or reaches the VS Code viewer.

### When should I run `refresh-md`?

Run it any time you close or merge issues and want the track body to reflect the new state.

- `handoff` rewrites the status table for one track on every run.
- `brief` reads GitHub live but writes nothing back. A track you haven't `handoff`'d recently stays stale on disk.
- `refresh-md <track>` (or **Refresh Track from GitHub** in VS Code) fixes that on demand.
- `hygiene` sweeps all tracks weekly.

### Blocked issues

`brief` and `orient` mark blocked issues with `⊘ blocked by #N`.

- This is read-only. It comes from GitHub's native dependency edges, and nothing is written back.
- Cross-repo blockers show as `owner/repo#N`.
- Same-repo duplicates of manually-declared blockers are deduplicated.

### Free-text blockers

A manual `blockers:` entry is normally an issue number (`- 5550` or `- "#5550"`). The VS Code dependency graph draws it as a `blocks` edge.

It can also be prose (e.g. `- "gated on the load-test result"`), for when the blocker isn't a single issue.

- Free-text blockers still mark the track blocked.
- They render as prose in `brief`/`orient` and the detail panel.
- They don't draw a graph edge, so prefer an issue number when there is one.

### What can change GitHub

**GitHub access is read-only by default, with four explicit, opt-in write actions.**

- Issue *data* always comes from read-only `gh` calls (`gh issue list`, `gh issue view`).
- Every routine write (frontmatter, status table, session log) goes to your local markdown files only.

The four GitHub-*mutating* actions are all opt-in and gated:

| Action | What it changes |
|---|---|
| `suggest-priorities --apply` | **Adds** a `priority/PN` label to each issue in your saved answers (`gh issue edit`) |
| `plan-status --issues` | **Creates** a GitHub issue per partial plan (`gh issue create`, prompts before opening) |
| `close-issue` (#305) | **Closes** an issue (`gh issue close`) |
| `in-progress` (#271) | **Adds or removes** the `work-plan:in-progress` label on an issue |

- `close-issue` is for the common case where a PR merged to `dev` left its issue OPEN (GitHub auto-closes only from the default branch). The VS Code viewer fires a mandatory "Close on GitHub? — cannot be undone" modal on every close.
- `in-progress` is public-repo gated via the confirm-token flow.

Nothing else touches GitHub state.

## Resume note at session start

Optional and off by default, for Claude Code only.

`work-plan resume-hook enable` shows the change to `~/.claude/settings.json`, asks first and keeps a backup.

After that, a new session, `/clear` or a compact in a configured repo adds a note of at most 1,200 characters:

- the track
- the date of the last session
- the next pick
- the local git state

Rules:

- It reads local files only. It does not call GitHub and it writes nothing.
- Handoff text appears only when the repo was last seen as private. For a public or unknown repo the note has the track name and date. Running `resume-hook enable` again refreshes what is known.
- With more than one active track in the repo, it lists their names.
- A note older than 30 days is marked STALE and has no details.
- `work-plan resume-hook disable` removes only the entry it added. `doctor` shows whether the hook is on.
- If you installed as a plugin, run `resume-hook enable` again after an update moves the plugin folder. `resume-hook status` then says `stale`.

## Shared tracks

By default, track files live under `notes_root/<repo>/`. They are local only and never committed.

**Shared tracks** live inside the repo clone itself (`.work-plan/<slug>.md`) and travel with the repo via `git pull`/`git push`. Teammates see the same planning state without a separate notes sync.

**Set up shared tracks for a repo:**

```bash
# Register the local clone path in your config
/work-plan init-repo myproject --github=org/myproject --local=/path/to/clone
```

Once `local:` is set and points to a valid git repo, all new tracks for that repo go into `.work-plan/` automatically.

**Syncing:**

```bash
git pull                          # pull teammates' track changes
git add .work-plan/ && git commit && git push  # share your own
```

The CLI never auto-pushes. When you create or update a shared track, it prints a reminder:
```
↑ shared — commit + push to share with teammates.
```

### Canonical plan branch (`plan-branch`)

Storing the plan as files *in* the repo makes it branch-scoped. But a track's status and priorities are facts about the **project**, not about a code branch.

On a repo with `dev` + `main` + feature branches, that means:

- the plan diverges across branches
- merge conflicts on status-table edits
- planning churn in feature PRs and the deploy diff

`plan-branch` pins the shared tier to **one canonical branch** per repo, read and written through a dedicated git worktree. The plan lives off your code branches entirely, yet the CLI and VS Code viewer always show it from any checkout.

```bash
/work-plan plan-branch init myproject        # orphan branch `work-plan/plan` + skeleton (local only)
/work-plan plan-branch status myproject      # exists? published? how many unpushed commits?
/work-plan plan-branch sync myproject        # pull a teammate's pushed plan (fast-forward only; --dry-run to preview)
/work-plan plan-branch push myproject        # share it — gated with a confirm token on PUBLIC repos
```

- The default branch is an **orphan** `work-plan/plan` (no shared history with your code, like `gh-pages`). Override with `--branch=<name>`.
- `init` is **local only**. If a teammate already published the branch, you are auto-**connected** instead of it being re-created.
- Once `plan_branch` is set, every shared-track write is committed onto that branch via the worktree (never your working branch).
- `push` is the one deliberate step that shares it. `push --dry-run` previews exactly what would be exposed first.

> **Tip:** exclude the plan branch from CI by adding `!work-plan/**` to your workflow's `on: push` branch filter, so planning commits never trigger builds or deploys.

### Sharing without a plan branch

**You don't need a plan branch to share tracks.** A repo with no `plan_branch` keeps its shared tracks in `.work-plan/` in the normal checkout.

To share a private track there:

1. Move its `.md` file into `.work-plan/`.
2. Commit and push it like any other file.

Teammates get it with `git pull`.

`push-track`, `unshare-track` and `plan-branch sync`/`push` work only with a plan branch.

> **Before you run `plan-branch init`** on a repo that already has tracks in `.work-plan/`: it does not copy them to the new branch, and Work Plan then reads the shared plan from that branch.

### Keeping one track private

Pass `--private` to route a specific track to `notes_root` instead:

```bash
/work-plan group --milestone='v1.0' --private   # keep clusters local
/work-plan new-track myproject exploration       # --private for one-off tracks
```

### Same track name in two repos

If the same track slug exists in two repos, qualify with `@<repo>` or `--repo=<key>`:

```bash
/work-plan slot 4234 auth-flow@myproject
/work-plan close auth-flow --repo=myproject
```

## Plan & doc liveness (`plan-status`)

The track commands above are about *issues*. `plan-status` is about *documents*: the plans, specs, and design docs that pile up in a repo and then quietly **go to die**. This is especially true of the ones planning workflows like Superpowers generate.

Months later, nobody can tell what actually got built, what's half-done, and what was abandoned.

### The checkboxes lie

A plan's `- [ ]` / `- [x]` boxes are supposed to track completion. But the agent executing the plan tracks progress in its own scratchpad and rarely edits the file. So boxes stay empty even when the whole feature shipped.

On one real repo, **134 of 140 shipped plans showed fewer than 25% of their boxes checked**. They looked abandoned. They were done.

### What it checks instead

`plan-status` ignores the checkboxes. A well-formed plan declares the **exact files it will create, modify, and test**, so every plan is really a *manifest of files that should exist*.

The tool asks git and the filesystem: *of the files this plan promised, how many now exist and were committed?* That number is the real completion.

```
$ /work-plan plan-status --repo=myproject

# plan-status — /path/to/myproject
332 docs · 140 shipped · 20 partial · 172 manifest-less
lie-gap (shipped but <25% boxes checked): 134

## ✅ shipped (140)
  docs/plans/2026-03-16-project-summary-ui.md
      9/9 declared files present (boxes stale)
  ...
## 🟡 partial (20)
  docs/plans/2026-05-01-v0.4.0-one-week-closeout.md
      19/40 declared files present
  ...
```

### Verdicts

Each doc reaches one of these verdicts:

| Verdict | Meaning |
|---|---|
| ✅ **shipped** | (nearly) all declared files present — done, even if the boxes say otherwise |
| 🟡 **partial** | some files present — genuinely in progress; *this is your to-do list* |
| 💀 **dead** | no files, long untouched — an abandonment candidate |
| 👻 **manifest-less** | a prose doc with no file-manifest (e.g. a design spec) — needs a judgment call |
| 🧳 **foreign** | a misfiled plan whose declared files live in *another* repo — not this repo's work at all |

### Judging the ambiguous ones (`--llm`)

Prose specs (no manifest) and plans whose files look absent get a two-step AI pass:

1. `--llm` gathers each candidate plus its git evidence and prints a prompt.
2. You save the model's JSON verdicts to the cache.
3. `--llm --apply` merges them in.

The CLI never calls an LLM itself. This is the same two-step contract as `group`/`suggest-priorities`.

### Acting on the results (gated)

Once you trust the verdicts:

- `--archive` moves 💀 dead plans into `archive/abandoned/` (history-preserving `git mv`).
- `--issues` opens a GitHub issue per 🟡 partial plan, listing its unsatisfied files.

Both are confirmation-gated and honor `--draft` (preview, zero side effects).

### Stamping (`--stamp`)

Add `--stamp` and the verdict is written *into the doc itself* as a small, idempotent header, so the truth lives next to the plan:

```markdown
# Idea Mode UI — Implementation Plan

<!-- plan-status: BEGIN -->
> **Status:** ✅ shipped · 9/9 files · last touched 2026-03-20
<!-- plan-status: END -->
```

The block is derived entirely from evidence (no timestamp), so re-stamping unchanged docs produces zero diff. Run it as often as you like. `--draft` previews exactly which docs would change and writes nothing.

### Safety and usage

- Read-only by default. It mutates nothing unless you pass `--stamp`, `--archive`, or `--issues`, and those last two prompt before acting.
- Git is the only local state it touches, so stamps and archives are reversible with `git restore`.
- Point it at a repo with `--repo=<key>` (from your config), or just run it from inside the repo.
- In a Claude session you don't need the flags. Ask in plain language ("*which plans in this repo are done vs unfinished?*", "*stamp the plan statuses*", "*archive the dead plans*") and the skill maps it to the right command.

## Requirements

The toolkit is a Python CLI that shells out to standard tools. You need **all four** installed before running `install.sh` / `install.ps1`:

| Tool | Min version | Why |
|---|---|---|
| Python | **3.9+** | The CLI itself. [Details](#tool-notes) |
| `gh` | recent | Live GitHub state queries (issues, milestones, labels). Must be authenticated |
| `git` | any 2.x | Current branch, ahead-of-upstream count, modified files |
| `yq` (mikefarah/yq, Go-based) | 4.x | Reads and edits YAML frontmatter and config. [Details](#tool-notes) |

### Tool notes

- **Python:** uses PEP 585 generics (`list[dict]`, `dict[int, str]`), no 3.10+ features, and no third-party libraries (stdlib only, so no `pip install` step).
- **`gh`:** run `gh auth login` once before first run.
- **`yq`:** Python `yq` (kislyuk/yq, the jq wrapper) won't work. Install the Go version.

### Install the tools

Install per platform (one-liners):

```bash
# macOS (Homebrew)
brew install python@3 gh git yq

# Linux (Debian/Ubuntu)
sudo apt update && sudo apt install python3 git
# gh: https://github.com/cli/cli/blob/trunk/docs/install_linux.md
# yq: sudo wget -qO /usr/local/bin/yq https://github.com/mikefarah/yq/releases/download/v4.53.2/yq_linux_amd64 && sudo chmod +x /usr/local/bin/yq

# Linux (Arch)
sudo pacman -S python github-cli git go-yq

# Windows (PowerShell with winget)
winget install Python.Python.3 GitHub.cli Git.Git MikeFarah.yq
```

### Checking your machine

`install.sh` and `install.ps1` do these checks before doing anything else, and print install hints if anything is missing:

- all four tools are on `PATH`
- Python is **3.9 or newer**
- `yq` is the mikefarah build

Run **`/work-plan doctor`** at any time to re-check the whole machine (Python, `git`, `gh` and its sign-in, `yq`, config, `notes_root`, plan-branch worktrees). Each failure names the fix.

After installing, authenticate `gh` once:

```bash
gh auth login   # follow the prompts; needs `repo` scope to read issues
```

## Compatible tools

A skill has two distinct contracts:

1. The underlying **CLI** that does the work.
2. The **SKILL.md prompt-engineering** that tells the LLM how to use it (when to relay output verbatim, how to pick `next_up`, etc.).

The CLI is portable. The prompt-engineering is model-specific. Honest split:

| Layer | Claude Code | Codex | Cursor | GitHub Copilot |
|---|---|---|---|---|
| **1. Python CLI** | ✅ Proven | ✅ Proven | ✅ Direct invocation | ✅ Direct invocation |
| **2. Skill auto-discovery** | ✅ Proven | ⚠️ **Unverified** | ❌ Use the shim | ❌ Use the shim |
| **3. Instruction compliance** | ✅ Tested | ⚠️ Likely | ⚠️ Varies | ⚠️ Often weak |

**Layer 1, Python CLI:** `work_plan.py` + subcommands. Pure stdlib, shells out to `gh`/`git`/`yq`.

**Layer 2, skill auto-discovery:** the LLM client reads SKILL.md frontmatter and surfaces the skill on relevant prompts.

- Claude Code: proven via `~/.claude/skills/`.
- Codex: per spec via `~/.agents/skills/`, but **unverified**.
- Cursor: no native skill system. Use the Cursor shim (see below).
- GitHub Copilot: no native skill system. Use the Copilot shim (see below).

**Layer 3, instruction compliance:** the model follows prompt-engineered rules (verbatim relay, Claude-driven `next_up` flow, two-step AI subcommands).

- Claude Code: tested with Opus 4.x and Sonnet 4.x.
- Codex: likely with GPT-4 class, may degrade with smaller models.
- Cursor: depends on which model Cursor is set to. Less reliable than purpose-built skill systems.
- GitHub Copilot: Copilot Chat models often ignore long context. Basic CLI usage works, prompt-engineered behaviors don't.

### Install per platform

| Tool | Install | Then invoke as |
|---|---|---|
| **npm (standalone CLI / any editor)** | `npm install -g @stylusnexus/work-plan` | `work-plan <subcommand>` |
| **Claude Code** | Plugin (recommended) or script | Plugin: `/work-plan:brief` … `/work-plan:run <sub>`. Script: bare `/work-plan <subcommand>` |
| **Codex** | Plugin or script | Plugin: `@work-plan` / `/skills`. Script: direct CLI |
| **Cursor** | Clone + shim (skip installer) | `python3 <toolkit>/skills/work-plan/work_plan.py <sub>` (alias `wp` recommended) |
| **GitHub Copilot** | Clone + shim (skip installer) | Direct CLI as above |
| **Any other tool** | Just `git clone` (skip installer) | Direct CLI |

**npm:** requires `python3` + `yq` + `gh` already on PATH. The CLI warns on first run if any are missing.

**Claude Code**

- Plugin: `/plugin marketplace add stylusnexus/agent-plugins` → `/plugin install work-plan@stylus-nexus`
- Script: `./install.sh` / `.\install.ps1`

**Codex**

- Plugin: `codex plugin marketplace add stylusnexus/agent-plugins` → `codex plugin add work-plan@stylus-nexus`
- Script: `./install.sh --target=$HOME/.agents`

**Cursor:** copy `shims/cursor/work-plan.cursorrules` into your project's `.cursorrules` (or merge it in).

**GitHub Copilot:** copy `shims/copilot/work-plan-copilot-instructions.md` into your project's `.github/copilot-instructions.md` (merge if it already exists).

Shell rc alias for the direct-CLI cases:

```bash
# bash/zsh (~/.bashrc, ~/.zshrc)
alias wp="python3 /path/to/work-plan-toolkit/skills/work-plan/work_plan.py"

# PowerShell ($PROFILE)
function wp { python "C:\path\to\work-plan-toolkit\skills\work-plan\work_plan.py" @args }
```

To install for **both** Claude Code AND Codex, run the installer twice with different `--target` values.

### VS Code extension

The **Work Plan** extension is the visual face of the CLI.

**Sidebar and details**

- A sidebar tree (repos → tracks) with per-track open/closed counts.
- An **activity-bar badge** for blocked/open status.
- Per-track detail with an **open/closed progress bar** and a one-click **Plan** link.
- A **per-issue in-progress badge + toggle**.
- Expandable **blocked-by / blocking dependency chips** and cross-track dependency chips.
- The Untracked bucket.
- Per-issue move/close buttons.
- An inline **active lens + sort** indicator under the view title.

**Dependency graph**

- A Mermaid dependency graph with a focus toggle and a repo-scoped full map.
- Draws **GitHub-native blocked-by edges**.
- A **critical-path view** that lays open issues out by steps from startable, marks blocked and waiting work, and traces one issue's chain and copies it as text.
- An **Issue state** setting (open only to start) for every graph view and issue table.
- A **graph lock** that holds zoom and position.

**Tables, search and views**

- An issue table that **sorts and filters from its headings**.
- **Keyword issue search** (`%wildcard%` substitution, results in a dedicated tab).
- A read-only **Pull Requests** list with a status word per row.
- A **Plans view** with confirm-gated frontmatter writes (verdict / acknowledge / drift-baseline).

**Actions**

- The daily-driver **Brief / Re-orient / Handoff** commands.
- **Next-up controls:** a **Set Next-Up** button and a **Change Next-Up Ranking…** preset picker (`flow` / `priority-driven` / `backlog`), with the active preset shown inline.
- Full read/write (slot/close/edit/move/new-track/push-track/…) with a public-repo confirm modal.
- An opt-in **timed pull** of the shared plan (off by default).
- A fast-fail GitHub-auth banner.

#### Start an agent on a track

Right-click a track and choose **Start in Agent**. The choices are Claude CLI, Claude Code App, Codex CLI or Codex App. The track's summary is ready and not sent.

Codex CLI cannot be pre-filled, so it opens with an empty box:

1. Paste (Cmd+V on macOS, Ctrl+V on Windows, Ctrl+Shift+V on Linux).
2. Review.
3. Send.

![Work Plan Viewer Full Map with example tracks, issues and dependencies](vscode/media/screenshots/full-map.png)

#### Critical Path copy

Select an issue, choose a **Format**, and click **Copy**. With multiple branches, **Path** includes a comma-delimited `Order:` line. `(this)` marks the selected issue in the other two formats.

| Format | Example output |
| --- | --- |
| **Path** | `Order: #110, #115, #120, #130` |
| **Task list (Markdown)** | `- [ ] #120 Build the project summary (this)` |
| **Work order** | `3. #120 Build the project summary (this)` |

<details>
<summary>See all three clipboard outputs</summary>

**Path**

```text
#110 → #120 → #130
#115 → #120 → #130
Order: #110, #115, #120, #130
```

**Task list (Markdown)**

```markdown
- [ ] #110 Expose project counts
- [ ] #115 Add project status fields
- [ ] #120 Build the project summary (this)
- [ ] #130 Add filters to the dashboard
```

**Work order**

```text
1. #110 Expose project counts
2. #115 Add project status fields
3. #120 Build the project summary (this)
4. #130 Add filters to the dashboard
```

</details>

See the [complete clipboard outputs](vscode/README.md#full-map-and-critical-path) and [how the viewer calls the CLI](docs/architecture/data-flow.md#viewer-startup).

#### Project windows and repo focus

Open a project folder to load Work Plan. An empty editor window waits without loading repositories.

Enable `workPlan.autoFocusRepo` to show the configured repo that matches your open folder.

#### Pull Requests

See open PRs by repo with their checks or review status. Right-click a repo and select **Refresh PRs** to reload just that repo.

![Pull Requests view showing checks and review status for an example repo](vscode/media/screenshots/pull-requests.png)

![The Filter Pull Requests checklist with bot pull requests hidden and merged and closed ones included](vscode/media/screenshots/pr-filter-picker.png)

![Pull Requests view with filters on, showing merged and closed rows and one hidden pull request](vscode/media/screenshots/pr-filtered.png)

#### Install the extension

Install it from either registry:

- **VS Code Marketplace:** Extensions view → search **"Work Plan"** (publisher `stylusnexus`), or `code --install-extension stylusnexus.work-plan-viewer`.
- **Open VSX** (VS Codium / Cursor / Windsurf): search **"Work Plan"**, or `ovsx get stylusnexus.work-plan-viewer`.

The extension requires a separate **`work-plan` CLI** installation. The Claude Code and Codex skills are optional. Extensions auto-update from the registry.

- **CLI missing:** Tracks shows the npm command, **Install instructions**, and **Retry**.
- **Refresh Track version:** the **Refresh Track** action requires a CLI dated 2026.10.20 or later. It blocks earlier dates and the known unsafe same-day build `2026.10.20+6477802`, which can overwrite issue titles in malformed tables.
- **CLI not on the editor's `PATH`:** common when VS Code is launched from the Dock/Finder rather than a terminal. Set **`workPlan.cliPath`** in Settings to an absolute launcher path (e.g. `/path/to/work-plan-toolkit/bin/work-plan`, or the npm global bin), then reload the window.

#### Windows + WSL, Remote-SSH and dev containers

> **Install the CLI where the extension *runs*, not where you clicked.**

When you open a folder in WSL (e.g. `code .` from a WSL shell, or **Reopen in WSL**; the window shows **`WSL: <distro>`** at the bottom-left), VS Code runs the extension *inside WSL*. It looks for `work-plan`, `gh`, `python3`, and `yq` on the **WSL** `PATH`.

A CLI installed on **Windows-native** is invisible to it. You'll see a **"work-plan CLI not found"** banner (or, on older builds, a misleading "Not signed in to GitHub" one) even though `gh` is signed in.

Fix:

1. Open the **WSL** terminal.
2. Run `npm install -g @stylusnexus/work-plan` there (plus install `gh`, `python3`, `yq`).
3. **Reload the window**.

The same rule applies to Remote-SSH and dev containers: the CLI must live in the remote, not on your local machine. (`gh auth` is likewise per-environment: `gh auth login` inside WSL authenticates the WSL `gh`, which is what the extension reads.)

#### Also in the extension

- A **Stale tracks** lens and **Least recently touched** sort for finding tracks that quietly went quiet.
- **Label search** in Search Issues (`label:security`, `label:priority/%`).
- **Work Plan: Run Diagnostics** for a one-click dependency check.

See the [extension README](vscode/README.md) for the full list.

#### Useful settings

| Setting | Default | What it does |
|---|---|---|
| `workPlan.cliPath` | `"work-plan"` | Absolute path to the CLI, if it's not on the editor's PATH |
| `workPlan.trackStaleDays` | `14` | Days without activity before an active track counts as stale (drives the Stale tracks lens; display only) |
| `workPlan.autoRefreshInterval` | `0` (off) | Silent background re-poll of the CLI, in seconds |
| `workPlan.expandReposByDefault` | `false` | Expand all repo groups on load (single-repo workspaces always expand) |

For `workPlan.autoRefreshInterval`, set 30, 60, 300, or 900 if teammates are pushing shared-track changes and you want the tree to stay current without manual refresh.

Shared tracks show a **`shared`** tag in the tree description, so you can tell which tracks travel via `git push/pull` and which are local-only.

### Updating

| Installed via | Update with |
|---|---|
| **npm** | `npm install -g @stylusnexus/work-plan@latest` (or `npm update -g @stylusnexus/work-plan`) |
| **Claude Code / Codex plugin** | `/plugin update work-plan@stylus-nexus` (Codex: `codex plugin update …`) |
| **Script (`install.sh`)** | `git pull` in the toolkit repo, then re-run `./install.sh` (or `.\install.ps1`) |
| **VS Code extension** | Auto-updates; or Extensions view → update manually |

Check your version any time with `work-plan --version`.

### What the shims do

For tools without a native skill system (Cursor, Copilot), `shims/` contains drop-in files. They give the LLM the same prompt-engineered behavior the SKILL.md provides on Claude Code:

- condensed CLI usage
- when to relay verbatim
- the two-step AI subcommand pattern
- a pointer to the full toolkit docs

The shims are **per-project**. Copy them into each repo where you want the work-plan tool surfaced to your agent. They don't auto-load globally.

## Install

Pick the path for your tool. All three install the same CLI + skills.

### Claude Code (recommended): plugin, easy updates

```
/plugin marketplace add stylusnexus/agent-plugins
/plugin install work-plan@stylus-nexus
```

Commands are namespaced under the plugin:

- `/work-plan:brief`
- `/work-plan:handoff`
- `/work-plan:orient`
- `/work-plan:hygiene`
- `/work-plan:status`
- `/work-plan:run <subcommand>` for everything else

Update with `/plugin update work-plan@stylus-nexus`. Works in the CLI and the VS Code / JetBrains extensions.

### Codex: plugin

```
codex plugin marketplace add stylusnexus/agent-plugins
codex plugin add work-plan@stylus-nexus
```

### Cursor / direct / other: script

```bash
git clone <this-repo> work-plan-toolkit
cd work-plan-toolkit && ./install.sh          # macOS / Linux / WSL
# or, on Windows native PowerShell:  .\install.ps1
# or, for Codex's skills dir:        ./install.sh --target=$HOME/.agents
```

This gives the single bare `/work-plan <subcommand>` (no namespace). Re-run after `git pull` to refresh (the plugin paths above update themselves).

The installer:

- **Copies** (not symlinks, for Windows compatibility) `skills/work-plan` and `skills/repo-activity-summary` into `~/.claude/skills/`.
- Installs the `work-plan` launcher (`bin/work-plan` + `bin/work-plan.cmd` on Windows).
- Copies the standalone dispatcher (`installer/work-plan.md`) into `~/.claude/commands/work-plan.md` (the per-verb suite is plugin-only).
- **Self-seeds** `~/.claude/work-plan/config.yml` on first run if absent (one config home for every install mode), with `notes_root` at `~/.claude/work-plan/notes`.
- Drops `.installed-from` ownership markers. Skill copies retain their source marker. Launchers use a stable product marker plus a SHA-256 of the installed bytes, so modified or unmanaged launchers are preserved by default on both reinstall and uninstall.

External dependencies (verified by the installer): `gh`, `git`, `yq`, `python3`.

> **Versioning:** releases use CalVer (`YYYY.MM.DD+<sha>`, auto-bumped on deploy and synced into the plugin manifests), not SemVer.

### What gets created

After clone, the toolkit looks like this:

```
work-plan-toolkit/
├── README.md
├── LICENSE
├── .gitignore
├── install.sh / install.ps1            # macOS+Linux+WSL / Windows
├── uninstall.sh / uninstall.ps1
├── skills/
│   ├── work-plan/
│   │   ├── SKILL.md
│   │   ├── work_plan.py                # CLI entry
│   │   ├── commands/                   # 52 subcommand modules
│   │   ├── lib/                        # config, frontmatter, gh, git, prompts, …
│   │   └── tests/                      # 1,600+ unittest cases
│   └── repo-activity-summary/
│       └── SKILL.md                    # bundled companion skill
├── commands/                           # plugin slash commands (/work-plan:brief, :run, …)
├── installer/
│   └── work-plan.md                    # standalone /work-plan dispatcher (install.sh)
├── docs/
│   └── usage-examples.md
├── shims/                              # Drop-in instruction files for non-skill-aware tools
│   ├── README.md
│   ├── cursor/work-plan.cursorrules
│   └── copilot/work-plan-copilot-instructions.md
└── notes/
    └── README.md                       # track-folder layout reference (not the default notes_root)
```

After running `install.sh` (or `install.ps1`), the installer creates this in your home directory:

```
~/.claude/
├── skills/
│   ├── work-plan/                      # copy of toolkit's skills/work-plan/
│   │   ├── SKILL.md
│   │   ├── work_plan.py
│   │   ├── commands/
│   │   ├── lib/
│   │   ├── tests/
│   │   └── .installed-from             # marker file (toolkit absolute path)
│   └── repo-activity-summary/
│       ├── SKILL.md
│       └── .installed-from             # marker file
├── commands/
│   └── work-plan.md                    # copy of toolkit's installer/work-plan.md
└── work-plan/
    └── config.yml                      # auto-seeded on first run, notes_root set
                                        # to ~/.claude/work-plan/notes (edit this one)
```

Then, when you run `/work-plan init-repo myproject --github=your-org/myproject`, your `notes_root` gets a per-repo subdir:

```
<notes_root>/
└── myproject/                          # created by init-repo
    ├── archive/
    │   ├── shipped/.gitkeep            # close mv's shipped tracks here
    │   └── abandoned/.gitkeep          # close mv's abandoned tracks here
    └── <track-slug>.md                 # active tracks live at top level
```

## Configure

After install, bootstrap your first repo with the **`init-repo`** subcommand:

```bash
/work-plan init-repo myproject --github=your-org/myproject --local=/path/to/checkout
```

This creates `<notes_root>/myproject/archive/{shipped,abandoned}/` and adds the repo block to your `~/.claude/work-plan/config.yml` (idempotent; errors if the key already exists). Skip `--github` / `--local` to be prompted interactively.

You can also edit `~/.claude/work-plan/config.yml` directly:

```yaml
notes_root: /absolute/path/to/your/notes/    # or keep the bundled default
repos:
  myproject:
    github: your-org/myproject
    local: /path/to/local/checkout           # optional, enables in-progress detection
notes_vcs:
  auto_commit: true                          # opt-in local history for notes_root (set by `notes-vcs init`)
```

`notes_vcs.auto_commit` is added by `/work-plan notes-vcs init` (or `enable`) — when on, every track-mutating command commits `notes_root` so private-tier edits are undoable. Absent → off.

### Where your config lives

The active config the skill reads is **`~/.claude/work-plan/config.yml`** — seeded by the CLI on its first run (`install.sh` / `install.ps1` trigger that run; npm and plugin installs seed it the first time you use the CLI). There's no template file in the repo to confuse with the runtime config; the CLI just writes the right two lines directly.

After a fresh install, it looks like:

```yaml
# work-plan config — auto-seeded on first run. Edit to customize.
# Run /work-plan init-repo <key> --github=<org/repo> to populate repos:.
notes_root: /Users/you/.claude/work-plan/notes
repos: {}
```

`notes_root` is the **absolute path of `~/.claude/work-plan/notes`** (created on first run), so the default works out of the box. To change it (e.g., to `~/Documents/Project Notes/`), edit this file or run `set-notes-root`.

That folder stays empty until you run `/work-plan init-repo <key>`, which adds a per-repo subdir + writes the repo block back into this same config file via `yq`.

## Security & data handling

For vulnerability reporting, threat model, and past advisories, see [SECURITY.md](./SECURITY.md).

### Credentials and network

- **No credentials stored.** All GitHub access goes through your existing `gh auth`. This toolkit never reads, writes, or stores GitHub tokens.
- **No telemetry, no network calls beyond `gh`.** All GitHub operations go through `gh` (your authenticated session). No direct HTTP requests are made.

### What gets written

**Writes are local by default. Every remote/GitHub write is opt-in and gated.**

The skill writes to:

- `~/.claude/skills/work-plan/`
- `~/.claude/skills/repo-activity-summary/`
- `~/.claude/commands/work-plan.md`
- `~/.claude/work-plan/config.yml`
- your `notes_root`

**Repo-confined writes**

- The `plan-status` action flags: `--stamp` writes a status header into discovered plan docs, and `--archive` `git mv`s dead plans into `archive/abandoned/`. All honor `--draft` and prompt.
- The frontmatter-only plan writers. Each writes one key into a plan doc's **YAML frontmatter only** (never its body/checkboxes/manifest), and is public-repo gated:
  - `plan-confirm` (`verdict_override`)
  - `plan-ack` (`acknowledged`)
  - `plan-baseline` (`verdict_baseline`)

**GitHub-mutating (opt-in, gated)**

- `suggest-priorities --apply` *adds* `priority/PN` labels.
- `plan-status --issues` *creates* an issue per partial plan.
- `close-issue` *closes* an issue (`gh issue close`).
- `in-progress` *adds or removes* the `work-plan:in-progress` label on an issue.

**Remote git push (opt-in, public-repo gated):** `plan-branch push` and `push-track` publish the shared plan branch.

Nothing else.

### What reaches your AI session

Four commands put repo content in a prompt that goes to your AI session (Claude, via Claude Code's existing integration):

| Command | What it sends |
|---|---|
| `group`, `suggest-priorities` | Each issue's number, title, labels and milestone |
| `auto-triage` | The same issue fields, plus every active track's slug, name, milestone, priority and `scope`/`description` text from your track notes |
| `plan-status --llm` | For each plan or spec doc it cannot judge mechanically: the path, title, last-touched date and the **first 1,500 characters of the document** |

- `auto-triage --heuristic` sends nothing.
- Issue bodies, code and PR contents are never sent.
- If your repo is private and you're cautious about what reaches the model, skip these subcommands or use `--heuristic`.

### Safeguards

- **`init-repo` writes to your config via `yq -i`.** Inputs are JSON-encoded before being passed to `yq`, so a maliciously crafted `--github=` value can't break out of the YAML edit.
- **`install.sh` / `install.ps1` only touch user-owned dirs.** No `sudo`, no system-wide changes, no privilege escalation.
- **Plan and shared-track paths are repository-contained.** Plan discovery, stamping, export badges, and the VS Code opener reject absolute, traversal, and symlink escapes. Stamped docs are atomically replaced, so a hard link cannot write through to an outside inode. Shared `.work-plan/` creation likewise refuses a symlinked or escaping tier root.
- **Cross-repo identity stays explicit.** The export model and VS Code viewer qualify tracks and issues by repository, so same-named tracks and same-numbered issues in different repos cannot collide in graph state, selections, or write actions.
- **Installer ownership is content-verified.** Script-installed launchers carry a stable product marker plus a SHA-256 of the installed bytes. Reinstall and uninstall preserve unmanaged or user-modified launchers by default. An incomplete required-skill install or failed smoke test exits nonzero.
- **Least-privilege tool access.** The `work-plan` and `repo-activity-summary` skills declare `allowed-tools` frontmatter, so Claude Code grants them a scoped allowlist rather than unrestricted shell:
  - `work-plan` gets `Bash(work-plan:*)`, `Bash(python3:*)`, and `Write` (the two-step AI subcommands' JSON cache).
  - `repo-activity-summary` gets `Bash(gh:*)`.

## Usage walkthrough

See `docs/usage-examples.md` for end-to-end scenarios (morning brief, mid-work handoff, fresh-session orient, weekly hygiene).

## Subcommand reference

| Subcommand | What it does |
|---|---|
| `brief [--repo=<key> \| --repo=all]` | Multi-track snapshot of all active tracks. [Details](#brief-details) |
| `which-repo [--json]` | Show which configured repo the current directory belongs to. [Details](#which-repo-details) |
| `handoff <track> [--auto-next \| --set-next 1,2,3 \| --suggest-next] [--repo=<key>]` | Wrap up a work block. [Details](#handoff-details) |
| `orient [track] [--pick] [--repo=<key>]` (alias: `where-was-i`) | Read-only paste block for re-orienting. [Details](#orient-details) |
| `resume-hook <enable\|disable\|status>` | Add or remove the Claude Code hook for the [resume note](#resume-note-at-session-start). Off by default. [Details](#resume-hook-details) |
| `slot <issue-num> [track]` | Add a new GitHub issue to a track. [Details](#slot-details) |
| `batch-slot <issue-num>... <track> [--move \| --no-move \| --reference] [--repo=<key>] [--confirm=<token>] [--expect=<fp>]` | Slot several issues into one track at once. [Details](#batch-slot-details) |
| `demote-to-reference <issue-num>... <track>` | Turn a track's owned issues into references. [Details](#demote-to-reference-details) |
| `move <issue-num> <from-track> <to-track> [--repo=<key>] [--confirm=<token>]` | Move an issue from one track to another. [Details](#move-details) |
| `close <track> [--state=shipped\|parked\|abandoned] [--note=<text>] [--repo=<key>] [--confirm=<token>]` | Mark a track shipped, parked, or abandoned. [Details](#close-details) |
| `refresh-md <track>` `\|` `--all` `\|` `--repo=<key>` `[--yes]` | Sync issue state from GitHub into the track's status table. [Details](#refresh-md-details) |
| `hygiene [--repo=<key>] [--yes] [--no-duplicates] [--timeout=N]` | Weekly all-in-one cleanup. [Details](#hygiene-details) |
| `doctor [--json] [--fix]` | Preflight and config drift check. [Details](#doctor-details) |
| `dedupe-tiers [--repo=<key>] [--apply]` | Remove private copies that a shared track replaces. [Details](#dedupe-tiers-details) |
| `lift-rationale [--repo=<key>] [--track=<name>] [--apply]` | Move rationale from frontmatter comments into the body. [Details](#lift-rationale-details) |
| `milestone-drift [--repo=<key>] [--unranked]` | Audit `next_up` queues against live GitHub. Report-only. [Details](#milestone-drift-details) |
| `list [--all] [--sort=recent\|priority]` | List active tracks, or all. [Details](#list-details) |
| `init <path> [--priority=P0..P3] [--milestone=<m>] [--confirm=<token>]` | Add frontmatter to an existing track file. [Details](#init-details) |
| `init-repo <key> --github=<slug> [--local=<path>] [--update [--clear-local]]` | Register a repo, or update one. [Details](#init-repo-details) |
| `remove-repo <key>` | Unregister a repo. Config only. [Details](#remove-repo-details) |
| `new-track <repo> <slug> [--priority=P0..P3] [--milestone=<m>] [--private] [--commit] [--confirm=<token>]` | Create a new track file, non-interactively. [Details](#new-track-details) |
| `rename-track <old-slug \| old@repo> <new-slug> [--repo=<key>] [--fix-refs] [--commit] [--confirm=<token>]` | Rename an active track's slug. [Details](#rename-track-details) |
| `mark-cleanup <track> [--reason=<text>] [--clear] [--confirm] [--repo=<key>]` | Flag a track as a cleanup candidate. [Details](#mark-cleanup-details) |
| `archive-track <track> [--confirm] [--repo=<key>]` | Set a track aside, reversibly. [Details](#archive-track-details) |
| `unarchive-track <track> [--confirm] [--repo=<key>]` | Restore an archived track. [Details](#unarchive-track-details) |
| `delete-track <track> [--confirm] [--repo=<key>]` | **DESTRUCTIVE:** remove a track's local `.md`. [Details](#delete-track-details) |
| `set <track> field=value [field=value …] [--repo=<key>] [--confirm=<token>]` | Edit a track's frontmatter fields. [Details](#set-details) |
| `set-next-up <track> (--preset=<name> \| --order=a,b,c \| --clear \| --auto=on\|off) [--repo=<key>] [--confirm=<token>]` | Configure `next_up` ranking and auto-derivation. [Details](#set-next-up-details) |
| `set-notes-root <path>` | Move where private track notes live (config only). [Details](#set-notes-root-details) |
| `notes-vcs <init\|enable\|disable\|status\|undo> [<sha>] [--no-enable] [--json]` | Local history and undo for private notes. [Details](#notes-vcs-details) |
| `push-track <track\|track@repo> [--repo=<key>] [--no-push] [--confirm=<token>]` | Promote a private track to shared and publish it. [Details](#push-track-details) |
| `unshare-track <track\|track@repo> [--repo=<key>] [--no-push]` · `unshare-track --all --repo=<key> [--no-push]` | Take shared tracks back to private. [Details](#unshare-track-details) |
| `plan-branch <init\|status\|sync\|push> <repo> [--branch=<name>] [--confirm=<token>] [--dry-run] [--json]` | Set up and share a repo's plan branch. [Details](#plan-branch-details) |
| `suggest-priorities [--repo=<key>] [--apply]` | AI backfill of priority labels. [Details](#suggest-priorities-details) |
| `group [--milestone=X] [--label=Y] [--repo=Z] [--private] [--apply] [--limit=N]` | AI-cluster issues into track files. [Details](#group-details) |
| `auto-triage [--repo=<key>] [--apply] [--json] [--heuristic] [--limit=N]` | AI-assign untracked issues to tracks. [Details](#auto-triage-details) |
| `coverage [--repo=<key>] [--list] [--limit=N]` | Count open issues that are in no track. Read-only. [Details](#coverage-details) |
| `reconcile <track>` `\|` `--all` `\|` `--repo=<key> [--draft] [--yes]` | Sync track membership against GitHub labels. [Details](#reconcile-details) |
| `duplicates [--repo=<key>] [--min-similarity=0.7] [--limit=20] [--state=open] [--timeout=N]` | Find likely-duplicate issues. [Details](#duplicates-details) |
| `canonicalize <track>` `\|` `--all [--force] [--repo=<key>]` | Add a canonical issue table to a track file. [Details](#canonicalize-details) |
| `plan-status [--repo=<key>] [--json] [--stamp [--draft]] [--llm [--apply]] [--archive \| --issues] [--draft] [--since-days=N] [--type=plan\|spec] [--stall-days=N]` | Judge every plan/spec doc in a repo. [Details](#plan-status-details) |
| `plan-confirm --repo=<key> --verdict=shipped\|partial\|dead [--clear] [--confirm=<token>] -- <rel>` | Record a human verdict on one plan doc. [Details](#plan-confirm-details) |
| `plan-archive --repo=<key> [--draft] [--yes] [--json] -- <rel>` | Archive one shipped plan doc. [Details](#plan-archive-details) |
| `plan-unarchive --repo=<key> [--draft] [--yes] [--json] -- <rel>` | Restore one archived plan doc. [Details](#plan-unarchive-details) |
| `plan-ack --repo=<key> [--clear] [--confirm=<token>] -- <rel>` | Save "stop flagging this" into one plan doc. [Details](#plan-ack-details) |
| `plan-baseline --repo=<key> [--clear] [--confirm=<token>] -- <rel>` | Stamp the current verdict as a drift tripwire. [Details](#plan-baseline-details) |
| `close-issue --repo=<key\|slug> [--reason=completed\|not_planned] [--comment=<text>] [--verify "<cmd>"] -- <number>` | ⚠️ Closes a GitHub issue. [Details](#close-issue-details) |
| `in-progress <n> [--clear] [--repo=<key\|slug>] [--confirm=<token>]` | ⚠️ Adds or removes the in-progress label on GitHub. [Details](#in-progress-details) |
| `export --json [--include-archived] [--repo=<owner/name>]` | The VS Code viewer's read surface. Read-only. [Details](#export-details) |
| `auth-status [--json]` | Report whether `gh` is installed and signed in. Read-only. [Details](#auth-status-details) |
| `list-open-issues --repo=<owner/name> [--exclude=<csv>]` | Emit a repo's open issues as JSON. Read-only. [Details](#list-open-issues-details) |
| `list-prs --repo=<key> [--json]` | Emit a repo's open pull requests as JSON. Read-only. [Details](#list-prs-details) |

Run `python3 ~/.claude/skills/work-plan/work_plan.py --help` for the full list with examples.

## Subcommand details

### `brief` details

- Shows all active tracks across configured repos.
- When `--repo` is omitted and you're inside a configured repo's checkout, it **auto-scopes to that repo** (resolved by clone path, then git remote) and prints a one-line banner.
- `--repo=all` forces the full cross-repo view.
- `--repo=<key>` filters to one project. It matches the folder name under `notes_root` or the `org/repo` GitHub slug.
- In all cases the archived-reopen callouts are scoped to the same repo.
- Disable cwd auto-scope with `brief_auto_scope: false` in `config.yml`.

### `which-repo` details

- Resolves the current directory to one configured repo: by local clone path first, then the git `origin` remote.
- Prints the matched config key + GitHub slug, or reports no match.
- Read-only. It's the shared resolver behind `brief`'s cwd auto-scope and the VS Code viewer's repo auto-focus.

### `handoff` details

Writes a `### Session — <ts>` entry.

- `--auto-next` suggests a priority-sorted top 3 from open issues (interactive: apply / edit / skip).
- `--set-next 1,2,3` is the explicit form. It writes the session entry too. For a field-only `next_up` change with no session log, use `set next_up=…`.
- Without either flag, it just captures the session summary and reads any pre-existing `next_up`.

### `orient` details

Alias: `where-was-i`.

- With a track name: a ~15-line track summary (priority, last session, next pick, git state).
- With no track: a cwd snapshot (branch, recent commits, modified files) for non-track work.
- Add `--pick` for the interactive track picker.

### `resume-hook` details

`orient --resume` prints the same note by hand.

### `slot` details

Use it when a new GitHub issue should belong to a track. It adds the issue to the track's `github.issues` ownership list.

To add cross-track coordination scope without changing ownership, use `batch-slot <issues> <track> --reference`. It writes under `github.references`. The viewer labels those issues separately and excludes them from status/progress.

Non-interactive flags:

- `--move`/`--no-move`: relocate the issue off its prior track, or leave it. Default is no-move.
- `--confirm=<token>`: public-repo gate (see [below](#non-interactive-writes--the-public-repo-gate)).
- `--expect=<fp>`: compare-and-swap. It is the fingerprint of the track's issue list as the caller last saw it. If the on-disk list changed since, the write aborts with a `{stale}` JSON signal instead of clobbering. Used by the viewer's assisted-slot flow (#241).

The write always re-reads the file and merges onto fresh disk. For a shared-tier track on a `plan_branch`, it fetch+rebases the worktree first and aborts with `{needs_rebase}` on an un-rebasable divergence.

### `batch-slot` details

- `--reference` adds the issues under `github.references` (cross-track coordination scope) without changing ownership.
- `--move` relocates ownership off their current track.
- Same `--confirm`/`--expect` gates as `slot`.

### `demote-to-reference` details

Moves issues a track lists in `github.issues` purely to surface counts into `github.references`, once a specialist track has taken real ownership. This is the cleanup step after adopting cross-track references.

**All-or-nothing preflight:** it refuses (no changes to the target track) if ANY requested issue:

- isn't currently owned by the target, or
- has no other active owning track in the same repo.

It never creates an orphan.

**Idempotent:** an issue already in `github.references` is reported as skipped rather than refused, so a repeat run is safe.

Same non-interactive flags as `slot`/`batch-slot`:

- `--confirm=<token>`: public-repo gate.
- `--expect=<fp>`: compare-and-swap on the fingerprint of the track's combined issues+references state. A concurrent change aborts with `{stale}` instead of clobbering.
- `--repo=<key>`

### `move` details

- Removes the issue from the source frontmatter and adds it to the destination.
- Both tracks must be active and in the same repo.
- Public-repo gated.

### `close` details

- Moves the track to `archive/<state>/` for shipped/abandoned.
- Pass `--state=` (and an optional `--note=`) to run without prompts.

### `refresh-md` details

Syncs issue STATE (open/closed, status labels). It does NOT change track membership. This is the right tool for "refresh the work I just completed."

**Tables**

- A **canonical** table is re-derived as a whole block from live data, milestone-ordered (active milestone first; see `canonicalize`). It self-heals and stays grouped instead of decaying.
- Narrative (non-canonical) tables are updated conservatively in place.
- Adjacent tables are parsed separately.

**Failure cases**

- Rows whose cell count differs from their header are left untouched and reported as malformed, with a nonzero exit. This prevents a status update from overwriting a title when the table shape is inconsistent.
- If the live fetch comes back incomplete (GitHub timeout/permission error, or a frontmatter issue that no longer resolves), that track is **skipped and left untouched** rather than rewriting valid rows as `(not fetched)`. The command exits nonzero so sweeps can flag the degraded run.

**Scope:** `--all` sweeps every active track. `--repo=<key>` scopes the sweep to one repo.

### `hygiene` details

Runs `refresh-md` + `reconcile` + `dedupe-tiers` (report-only) + `milestone-drift` (report-only) + `duplicates`.

- With `--repo=<key>`, every step scopes to that repo. Without it, the `duplicates` step is skipped when more than one repo is configured.
- `--yes` applies the refresh/reconcile steps without prompting.
- `--no-duplicates` skips step 5.
- `--timeout=N` sets the `gh` timeout for the `duplicates` step only (default 30s).

### `doctor` details

**Drift check.** Detects:

- a renamed local folder or GitHub repo that `config.yml` no longer matches
- a non-git local path
- duplicate entries
- an invalid/missing `notes_root`
- an orphaned notes folder
- a stale per-track `github.repo`

Run this right after any rename/move. `--fix` corrects only the two mechanically-safe cases (a GitHub-confirmed rename, a stale track slug) and always re-scans afterward. `--json` gives machine output.

**Preflight (#427).** It also runs a read-only preflight first:

- Python 3.9+, `git`
- `gh` and its sign-in
- mikefarah/`yq` (a missing `yq` and a wrong one are separate checks)
- config loading and `notes_root` access
- the installed version
- the plan-branch worktree of each repo that has one (wrong branch, stuck rebase/merge, stale directory). This is always a warning, since it only degrades the shared tier.

Each failed check names itself and its fix.

**Exit codes (text mode)**

| Code | Meaning |
|---|---|
| **0** | healthy |
| **1** | warning (drift or an unverified check) |
| **2** | blocking (a required tool is missing/too old, or config cannot load) |

`--json` always exits 0. It carries `status` and a `checks` list (`{id, status, message, remediation}`) beside the existing `findings`.

### `dedupe-tiers` details

Removes private track copies that a shared twin in a repo's `.work-plan/` supersedes (#359).

When a track is promoted to the shared tier, its private original under `notes_root` is sometimes left behind (bulk/manual promotion, or a failed unlink during `push-track`). `discover_tracks` then warns `exists in both shared and private` on every run with no cleanup path.

- It removes the safe orphans.
- It **refuses** any whose private copy references issue numbers the shared one lacks. No silent data loss: the invariant is `issue_refs(private) ⊆ issue_refs(shared)`.
- It covers active and archived tiers.
- The default is a **dry-run report**. `--apply` deletes (auto-committed to `notes_root`, so undoable via `notes-vcs undo`).
- `--repo=<key>` scopes to one repo.

### `lift-rationale` details

Moves a track's rationale out of YAML frontmatter comments into a `## Ranking rationale` body section (#491).

Writes now preserve frontmatter comments, but the body is the only place rationale is **visible**. Frontmatter comments never render as markdown, never reach the VS Code viewer, and never appear in `export --json`.

- Comments attached to a `next_up` entry become bullets naming that issue.
- Section headers become paragraphs.
- Dry-run by default. `--apply` writes.

### `milestone-drift` details

Audits each track's hand-curated `next_up` queue against live GitHub (#489). It reports three kinds of rot that are invisible from inside the file, because the list still reads like a plausible order:

- **Ranked but closed:** finished work still occupying the queue. One real track's entire HEAD was closed issues.
- **Milestone inversion:** an issue ranked *above* another while carrying a *later* milestone, so the ranking and the release plan disagree.
- **Ranked with no milestone.**

Details:

- Milestone order comes from `due_on`, falling back to title. When a repo's milestones can't be read, the inversion check is skipped rather than guessed.
- `--unranked` adds open track issues absent from `next_up`. It is off by default because `next_up` is a shortlist for most tracks (measured: ~1000 findings vs ~30 without it).
- **Report-only always.** Either side of an inversion can be the wrong one, so the fix is a judgement call.

### `list` details

- `--all` includes parked/archived tracks.
- `--sort=recent` orders by `last_touched` (most recent first).
- `--sort=priority` orders by `launch_priority` (P0→P3), with recency as tiebreaker.
- The default keeps discovery order.

### `init` details

- For a brand-new track .md file. The file must already exist.
- Pass `--priority=`/`--milestone=` to skip the prompts.

### `init-repo` details

- Creates `<notes_root>/<key>/archive/{shipped,abandoned}/` and adds the repo block to your config.
- `--github` is required for an add. `--local` is optional.
- `--update` on an existing key changes its local/github.
- `--update --clear-local` forgets the saved local path (keeps github + other fields).
- `--clear-local` and `--local` are mutually exclusive.

### `remove-repo` details

- Deletes the repo's block from your config.
- **Config-only:** the notes folder, any tracks, and the local clone are left untouched.
- A notes folder or tracks that referenced it are now orphaned and can be removed by hand.
- Completes the add/update/remove trio with `init-repo`.

### `new-track` details

One-shot, non-interactive. `<repo>` is a config key **or** an `org/repo` slug.

- Creates the track file with frontmatter in the repo's shared `.work-plan/` when it has a local clone, else under `notes_root`.
- `--private` forces `notes_root`.
- `--commit` commits a shared track.
- Public-repo gated.
- Unlike `init`, it makes the file for you. This is the headless creation path the VS Code viewer uses.

### `rename-track` details

- Moves the track's `.md` file and updates the frontmatter `track` field + `last_touched`.
- Validates `<new-slug>` like `new-track` and rejects a name already taken in the same repo/tier.
- For shared tracks, `--commit` stages + commits the move. Otherwise it prints a "commit to share" hint.
- `--fix-refs` rewrites sibling tracks' `depends_on` that reference the old slug. Without it they're just warned about.
- Archived tracks are immutable.
- Public-repo gated.

### `mark-cleanup` details

- Writes `cleanup_candidate: true` (+ optional `cleanup_reason`) into the track's frontmatter.
- It is a reversible earmark that `hygiene` surfaces (🧹) so stale tracks aren't lost.
- `--clear` removes it.
- Non-destructive. Public-repo gated (#329).

### `archive-track` details

- Moves the track's `.md` into `archive/parked/`, so it drops out of the active views but is kept. This is distinct from `close`, which is terminal.
- Git-aware: a shared track archives as a staged `git mv` (commit & push to share), a private one as a filesystem move.
- Never touches GitHub (#328).

### `unarchive-track` details

Restores a parked/shipped/abandoned track back into the active set. It is the inverse of `archive-track` and of `close`'s move (#328).

### `delete-track` details

- **Never touches GitHub.** The issues the track referenced outlive it.
- Private tier: an undoable notes-vcs commit.
- Shared tier: a staged `git rm` to commit & push (recoverable from git history until then).
- Prefer `archive-track` for a reversible set-aside.
- The VS Code viewer adds a hard modal + type-to-confirm on shared tracks (#330).

### `set` details

- Guarded edit of these fields: `status`, `launch_priority`, `milestone_alignment`, `blockers`, `next_up`, `plan`, `depends_on`.
- Writes only the frontmatter field. For `next_up` plus a session-log entry, use `handoff --set-next`.
- Public-repo gated.

### `set-next-up` details

**Presets** (`--preset`):

| Preset | What it does |
|---|---|
| `flow` | Default: milestone → dependency → priority → recency |
| `priority-driven` | Priority first, ignores milestone bias, for backlogs with no milestones |
| `backlog` | Oldest issues first, surfaces stalled work |
| `custom` | Requires `--order` |

**Other flags**

- `--order=a,b,c` sets a custom comma-separated criterion list (`milestone`, `dependency`, `priority`, `recency`, `aging`).
- `--clear` reverts to the global `next_up_default` config or the default `flow`.
- `--auto=on` activates `next_up_auto`, so brief/orient/export derive the next-up list live from the ranking preset (ignoring the curated list).
- `--auto=off` clears it to revert to the curated list.
- `--auto` can be used standalone or combined with `--preset`/`--order`/`--clear`.

**What it writes:** `next_up_order` and/or `next_up_auto` in the track's frontmatter. It does NOT touch the `next_up` issue list.

Global default: add `next_up_default: <preset>` to `~/.claude/work-plan/config.yml`. Public-repo gated.

### `set-notes-root` details

- Updates `notes_root` in config.
- Does not move existing tracks. It warns if any would be orphaned.

### `notes-vcs` details

Opt-in **local** version control for the private `notes_root` tier: history/undo for tracks on your machine, never pushed.

- `init` git-inits `notes_root` as a personal repo (baseline commit of existing tracks) and turns on auto-commit. `--no-enable` skips turning it on.
- For safety, `init` **refuses** a `notes_root` that already has a git remote or is a repo work-plan didn't create.
- When on, every track-mutating command (`slot`/`group`/`handoff`/`close`/`set`/…) commits **only the files it changed** as an undoable commit. Pre-existing uncommitted edits are left alone.
- The shared tier is unaffected. It's versioned by its own repo.
- `status` shows whether `notes_root` is a repo, whether auto-commit is on, and the last commit. `--json` is the machine shape the VS Code viewer polls.
- `undo [<sha>]` reverts a commit (default HEAD), which reverses the last edit.

### `push-track` details

**Promotes a private track to the shared tier and publishes it** (#306).

1. Moves the track's `.md` from `notes_root` into the repo's `.work-plan/` (on its `plan_branch`, via a worktree).
2. Removes the private copy so it isn't duplicated.
3. Commits to the plan branch.
4. Pushes, unless `--no-push`.

Tier is derived from location, so this is a file move, not a frontmatter edit.

- Requires a local clone and a configured `plan_branch`.
- If the plan is in the normal checkout, it says how to share the file by hand.
- With no shared plan, it suggests `plan-branch init`.
- Pushing to a **public** repo makes the track world-visible, so it is confirm-token gated.

### `unshare-track` details

**Takes shared tracks back to the private tier** (#349). It is the inverse of `push-track`.

- Moves the track's `.md` from the repo's `.work-plan/` into `notes_root/<repo>/`.
- Commits the removal to the `plan_branch` and pushes, unless `--no-push`.
- `--all --repo=<key>` demotes every shared track in that repo in one commit.
- No content is deleted (the plan survives locally).
- A failed commit exits non-zero without pushing.

> ⚠️ It hides a plan going forward but does **not** unpublish it. Earlier versions stay in the plan branch's git history, and teammates who already pulled keep their copies. On a public repo, treat sensitive text as already exposed.

### `plan-branch` details

The `.work-plan/` tier is pinned to ONE per-repo `plan_branch`, read/written through a dedicated git worktree, so planning never diverges across code branches or pollutes PR / deploy diffs.

Requires a repo registered via `init-repo` with a local clone path.

**`init`**

- Creates that branch + a `.work-plan/` skeleton and records `plan_branch` in config, or **connects** to a teammate's already-published branch if one exists.
- The default is an **orphan** `work-plan/plan` (zero shared history with code, like `gh-pages`). Override with `--branch`.
- It is **local only** (no push).

**`status`**

Reports whether the branch exists, is published to origin, and how many commits are unpushed (`--json` for the machine shape).

**`sync`** (#426)

- Fetches origin and fast-forwards your local plan worktree, so a teammate's pushed changes show up.
- It only moves a branch that is behind.
- It never touches a worktree with uncommitted changes or one that has diverged (it prints the fix instead).
- It leaves local state alone when offline.
- `--dry-run` reports without moving.
- `--json` states: `up-to-date`, `ahead`, `fast-forwarded`, `would-fast-forward`, `unpublished`, `diverged`, `dirty`, `offline`, `missing`, `no-worktree`, `error`, `unconfigured`.
- `unconfigured` means no `plan_branch`. If the plan lives in the normal checkout, it says to use `git pull` there.
- VS Code: right-click a repo that has a `plan_branch` → **Sync Shared Plan**.

**`push`**

- Shares the branch.
- On a **public** repo it prints a confirm heads-up + token and exits. Re-run with `--confirm=<token>`.
- `--dry-run` previews the commits that would push.

### `suggest-priorities` details

Two-step: the CLI fetches unlabeled issues, Claude proposes priorities, `--apply` writes labels via `gh`.

### `group` details

Clusters GitHub issues into thematic track files, in three steps:

1. The CLI prints a prompt.
2. You save the JSON answer.
3. `--apply` creates the tracks.

- `--private` routes to `notes_root` instead of `.work-plan/`.
- `--limit` controls how many issues are shown in the prompt (default 100).

### `auto-triage` details

Assigns untracked open issues to existing tracks. It is two-step (same pattern as `group`). Run `coverage` first to measure the gap.

- The scan stamps a `batch_id` and writes a per-repo cache file.
- `--json` emits the batch (+ prompt + answers path) as one JSON object on stdout, instead of the human prompt, for the VS Code viewer's Suggested bucket (#241).
- `--limit` controls how many untracked issues are shown (default 100).

**`--heuristic`** (#373) skips the LLM:

- Scores each issue against the candidate tracks with local signals (milestone match, track-label overlap, title/scope keyword overlap).
- Writes the v2 answers file itself (`source: "heuristic"`, abstain-first).
- So suggestions work with no Claude session (lower-trust, offline).

**`--apply`** accepts:

- the **v2** abstain-first answers shape: `{version,batch_id,suggestions:[{issue,verdict,track,confidence,margin,rationale}]}`. Only clear-margin `suggest` verdicts are slotted. Abstains/narrow stay untracked.
- the legacy v1 `[{track,issues}]`.

### `coverage` details

- Splits the untracked issues into those already labelled for an active track (run `reconcile --all`) and the genuinely unassigned.
- `--list` prints titles.

### `reconcile` details

Updates track MEMBERSHIP (the `github.issues` list in frontmatter) by syncing against a GitHub label. Read-only on GitHub.

**Matching**

- Always matches the track's own `track/<slug>` label, plus any `github.labels: [...]` in frontmatter.
- OR semantics: extra labels add to the default, they never replace it.

**Flags and sweeps**

- In an `--all`/`--repo` sweep it also detects **MOVEs**: an issue relabeled from one track to another in the same repo is removed from the old track and added to the new. Ambiguous targets stay as FLAGs.
- `--draft` previews the label drift (ADDs/MOVEs/FLAGs) without prompting or writing.
- `--yes` applies without prompting (non-interactive, e.g. the VS Code extension). PUBLIC-repo move destinations are skipped under `--yes`.
- `--repo=<key>` scopes the sweep to one repo.

**Warning:** NOT for hand-curated tracks (it'll propose dropping curated issues every run). Use `refresh-md` if you only want to update issue state. When >50% of frontmatter issues lack the label, reconcile prints a hint pointing to `refresh-md`.

### `duplicates` details

- Matches by title similarity (stdlib `difflib`).
- Prints `gh issue close` consolidation commands.

### `canonicalize` details

- Gives `refresh-md` a known place to update.
- The table carries a `Milestone` column and is ordered active-milestone-first: issues in the track's `milestone_alignment` milestone, then other milestones grouped (blank divider row between groups), then no-milestone last. So "what's next" sits above "someday" (#101).
- It's one table (not per-milestone sub-tables), so `refresh-md` re-derives it cleanly.

### `plan-status` details

Correlates each doc's declared file-manifest against git + the filesystem: ✅ shipped / 🟡 partial / 💀 dead / 👻 manifest-less / 🧳 foreign. Read-only by default.

- `--stamp` writes an idempotent status header into each doc (`--draft` previews).
- `--llm` runs a two-step AI verdict on prose/ambiguous docs.
- `--archive` moves dead plans to `archive/abandoned/`.
- `--issues` opens issues for partial plans.
- `--archive` and `--issues` are both gated, and both honor `--draft`.
- `--json` gives machine output.
- `--archive-shipped` batch-archives every clean shipped doc. Lie-gap docs are excluded unless you add `--include-lie-gap`.
- `--include-archived` also lists archived docs (tagged `archived`/`archive_kind`) in `--json`.

### `plan-confirm` details

Affirms a **human** verdict on ONE plan/spec doc by writing `verdict_override` into its YAML **frontmatter only** (never the body, checkboxes, manifest, or status banner).

- `plan-status` then pins that verdict over the mechanical one and silences the "shipped but boxes unchecked" lie-gap.
- Use it when a genuinely-shipped plan is flagged only because its phase checkboxes were never ticked.
- `<rel>` is the repo-relative doc path.
- Public-repo gated (`--confirm=<token>`).
- `--clear` removes the override.

### `plan-archive` details

Archives ONE plan/spec doc whose effective verdict is **shipped**: a history-preserving `git mv` into `archive/shipped/`.

- Refuses non-shipped docs.
- Skips (never overwrites) a name collision.
- `--draft` previews.
- `--yes` skips the prompt for non-interactive callers (the VS Code viewer).
- `--json` emits a single `{action,rel,outcome,dest}` object.

The `outcome` tells two cases apart, so archive never silently fails on an untracked path (#399):

| `outcome` | Doc | What happens |
|---|---|---|
| `archived` | **tracked** | A staged history-preserving `git mv`. Commit & push to share it |
| `archived_local` | **gitignored/untracked** | A plain filesystem move, not git-tracked |

### `plan-unarchive` details

Restores ONE archived plan/spec doc back **out** of `archive/<kind>/` to its live location. It is the inverse of `plan-archive` (#388).

- Refuses (never overwrites) a collision with a live doc of the same name.
- Git-aware staged/local move.
- `--draft` previews. `--yes`/`--json` are for non-interactive callers.
- `<rel>` is the archived doc's path (from `plan-status --json --include-archived`).

### `plan-ack` details

Persists a **durable acknowledgment** into ONE plan/spec doc's YAML **frontmatter only** (`acknowledged: true`).

- It is committed with the repo and shared with teammates, unlike the VS Code viewer's per-machine `workspaceState` ack.
- `plan-status` reads it back (emits `acknowledged`) and demotes the doc.
- `<rel>` is the repo-relative doc path.
- Public-repo gated (`--confirm=<token>`).
- `--clear` removes it.

### `plan-baseline` details

Stamps the **current computed verdict** into ONE plan/spec doc's YAML **frontmatter only** (`verdict_baseline`) as a drift tripwire.

`plan-status` then flags **drift** (emits `verdict_drift`) when the live verdict later diverges from the baseline. This catches a once-shipped plan that silently **regressed** (its declared files were deleted/moved), the third "started, then drifted off" signal beyond stalled + lie-gap.

- The value is computed authoritatively, not taken from the caller.
- A human `verdict_override` suppresses drift.
- A plan that lists no files, or mostly files outside the repo, is refused: there is nothing to watch.
- So is a plan with a confirmed verdict, which silences drift.
- Public-repo gated. `--clear` removes it.

### `close-issue` details

⚠️ **A GitHub-mutating command.** It closes a GitHub issue via `gh issue close`.

PRs merged to `dev` don't auto-close issues (GitHub auto-closes only from the default branch), so done-but-OPEN issues pile up. This closes one explicitly.

- `--reason` maps to GitHub's completed/not-planned.
- `--comment` posts a closing note.
- The VS Code viewer gates this behind a mandatory "Close on GitHub? — cannot be undone" modal.

**`--verify "<cmd>"`**

- The command runs in the repo's local clone (no shell, so `&&`, `;` and `|` are refused; 5-minute limit).
- The issue closes only on exit 0, with the command noted in the closing comment.
- On failure the last 20 output lines are printed and nothing changes.
- A public or unknown repo needs `--confirm=<token>` first.

### `in-progress` details

⚠️ **A GitHub-mutating command.** It marks a tracked issue in-progress by adding the `work-plan:in-progress` label (or removes it with `--clear`).

- The repo is resolved from the issue number. Pass `--repo` to disambiguate.
- The label is auto-created on first use.
- Public-repo gated (`--confirm=<token>`).
- `brief`/`orient`/the VS Code viewer also derive in-progress automatically from a hot `feat/<n>-`/`fix/<n>-` branch. The label is for issues with no hot branch yet.

### `export` details

See [Non-interactive writes & the public-repo gate](#non-interactive-writes--the-public-repo-gate).

- `--include-archived` adds archived tracks, tagged `archived`.
- `--repo` reads GitHub for that repo only and adds a `scope` field.

### `auth-status` details

It is the viewer's auth probe. See [`auth-status`](#viewer-auth-probe) below.

### `list-open-issues` details

It feeds the viewer's Slot pick-list. See [Viewer reads](#viewer-read-surfaces) below.

### `list-prs` details

It feeds the viewer's Pull Requests view. See [Viewer reads](#viewer-read-surfaces) below.

## Non-interactive writes & the public-repo gate

Every write verb the VS Code extension drives runs **without a TTY**. It uses explicit flags instead of prompts, and surfaces the public-repo heads-up as structured JSON instead of blocking on input.

When a write targets a **public** repo (or one whose visibility `gh` can't determine):

1. The command makes no change.
2. It prints `{"needs_confirm": true, "reason": …, "token": …}`.
3. The caller re-invokes with `--confirm=<token>` to proceed.

Private repos write straight through.

`needs_confirm` fails **closed**: unknown visibility prompts too. An all-private team can opt out of the *unknown-visibility* case (e.g. when a `gh` lookup flakes) by setting `assume_private_when_unknown: true` in `~/.claude/work-plan/config.yml`. **Public repos always prompt regardless.**

### Viewer read surfaces

#### `export --json`

This is the viewer's read surface (schema 1). Per repo, it contains:

- every frontmatter'd track, with optional `last_touched` / `last_handoff` activity timestamps, or `null` (#428)
- an additive `untracked` list of open issues that no track references

It also emits a top-level `repos` list: every configured repo (`folder`/`repo`/`local`/`has_local`/`visibility`), tracked or not. The viewer can then show a freshly registered repo in the sidebar, whether or not it has any tracks yet.

#### Track to plan link (#285)

A track can name its plan/spec doc with a `plan: <repo-relative-path>` field in its frontmatter.

- Set it with `set <track> plan=docs/superpowers/plans/<file>.md`.
- An empty `plan=` clears it.
- A path that doesn't resolve in the repo checkout is saved with an advisory warning.

`export --json` resolves that link into a per-track `plan` object: `{rel, resolved, verdict, glyph, files_present/declared, checkboxes_done/total, lie_gap, stalled, override}`.

It is computed by the **same evaluator `plan-status` uses**, so the badge never disagrees with the Plans view.

An unresolvable link (no local clone, or the file is absent) emits `{rel, resolved:false}`. Only the *declared* link is trusted. There is no filename-to-slug guessing (which false-matches and misses). The viewer shows this as a one-click **Plan** link on the track detail panel.

#### `list-open-issues --repo=<owner/name> [--exclude=<csv>]`

- Emits a repo's **open** issues as JSON (`{repo, issues:[…]}`, the same per-issue shape as `export`).
- The extension's **Slot** command uses it to offer a pick-list instead of a typed number.
- `--exclude` drops the track's current issues so they don't reappear.
- Unlike `export`'s `untracked` (open issues in *no* track), this includes issues tracked by *other* tracks, since they're valid slot targets.
- Read-only.

#### `list-prs --repo=<key> [--json] [--include-closed]`

This is the read surface for the viewer's **Pull Requests** view. It runs one `gh` GraphQL query for the 50 most recently updated open pull requests of a configured repo.

Each pull request comes with:

- draft state, review decision, rolled-up checks and mergeability
- the issues it closes (body keywords are read too, so pull requests into `dev` count)
- whether it is open, merged or closed (`state`)
- whether a bot opened it (`author_is_bot`)
- whether it is yours or waits on your review (`mine`)

Notes:

- `truncated` is true when there are more.
- `--include-closed` adds up to 50 pull requests merged or closed in the last 14 days.
- A failed fetch exits non-zero with `error_kind` (`config`, `fetch` or `rate_limit`) and never reads as an empty list.
- Output is always JSON. Read-only.

### Viewer auth probe

`auth-status [--json]` runs `gh auth status` and emits `{gh_present, authenticated, probe_ok, user, error}`.

| Exit | Meaning |
|---|---|
| `0` | authenticated |
| `1` | gh present but not signed in |
| `2` | gh not found |
| `3` | the probe couldn't reach a verdict |

Every GitHub read goes through `gh`, and the fetch helpers return empty rather than erroring. So an unauthenticated session would otherwise look like an empty-but-working one.

The extension calls this at activation (and after every refresh) to **fast-fail with a clear "Not signed in to GitHub" banner + a Sign in path** instead of showing a misleadingly empty tree. It tells apart "not signed in" (`gh auth login`) from "gh not installed" (a different fix). Read-only.

#### `probe_ok` is the trust flag

This is why the probe is more than an exit-code check.

- `gh auth status` makes a *live* token-validation request. A momentary network failure (a waking laptop, a reconnecting VPN) exits non-zero and misreports the cause as `The token in keyring is invalid.`
- It also exits non-zero when *any* configured account fails validation. One stale second account would otherwise read as a logout of a healthy active one.

Only two verdicts are therefore treated as authoritative (`probe_ok: true`):

- a clean exit `0`
- the explicit "not logged into any GitHub hosts" message

Everything else (a validation failure, a timeout, an unrecognised exit) is `probe_ok: false`. That means *unverified, not signed out*. Callers keep whatever state they last had rather than prompting for a sign-in that isn't needed.

## Plans view (VS Code)

### What it reads

`plan-status --json` is the viewer's **Plans view** read surface. Alongside each doc's verdict it emits:

| Field | Meaning |
|---|---|
| `manifest_last_touched` | Most recent commit date across the plan's declared files |
| `stalled` | A `partial` plan with no recent commit on its manifest (build gone cold) |
| `lie_gap` | A plan scored shipped whose own phase checkboxes are mostly unticked |
| `unchecked_items` | Also emitted |
| `stall_days` | The staleness window |
| `override` | The human `verdict_override`: `shipped`/`partial`/`dead` or `null` |
| `acknowledged` | The durable frontmatter ack set via `plan-ack` |
| `verdict_baseline` | The drift tripwire set via `plan-baseline` |
| `verdict_drift` | True when the live verdict no longer matches the stamped baseline. Suppressed under an override |
| `offtree_paths` | Declared manifest paths that resolve **outside** the repo |

- **Staleness window:** set `stall_days:` in `~/.claude/work-plan/config.yml`, or pass `--stall-days=<n>`. Precedence: flag → config → default 14.
- **`override`:** set via `plan-confirm`. When present, the CLI pins the verdict to it and forces `lie_gap` false.
- **`offtree_paths`:** covers absolute, `~`, `..`-escape and junk `/` paths. It is a read-only flag for a typo or misfiled plan that would otherwise silently drag the file score down. The 🧳 foreign verdict only fires when *most* paths are off-tree, and this surfaces the sub-threshold ones too. Never auto-fixed.

### What it can write

**The Plans view can write to plan-doc frontmatter, and only frontmatter.** Right-click a plan in the viewer:

| Menu items | Writes |
|---|---|
| **Confirm Verdict…** / **Clear Confirmation** | `verdict_override` |
| **Acknowledge & Save to Doc** / **Clear Saved Acknowledgment** | `acknowledged` |
| **Stamp Baseline — Watch for Drift** / **Clear Baseline** | `verdict_baseline` |

- Each drives the matching CLI write behind a mandatory modal.
- The modal names the exact file (or, for a multi-selection, lists the first files and the total).
- It states the write touches only the doc's YAML frontmatter, never its prose body, checkboxes, or declared-file manifest.
- These are the only viewer-initiated writes to a plan doc. Each touches one frontmatter key and nothing else.
- On a public repo each also passes through the public-repo confirm modal above. A multi-select **Confirm Verdict…**, clear or restore asks once per repo.
- The default **Acknowledge (stop flagging)** remains per-machine and writes nothing to git. **Acknowledge & Save to Doc** is the opt-in durable, shared variant.
- Everything else the Plans view does (scan, local acknowledge) remains read-only on git.

### Archived plans

Archived shipped plans (`plan-archive` / `plan-status --archive-shipped`) move into `archive/shipped/` and drop out of the live verdict buckets. The viewer shows them in a collapsed **"Archived (N)"** node per repo.

To archive:

- Right-click a shipped plan → **Archive Plan…**
- Multi-select several (Cmd/Ctrl/Shift-click) → **Archive Plan…** to archive the batch behind one confirm.
- Right-click a repo → **Archive shipped plans…** to sweep them all.

## Version

```bash
python3 ~/.claude/skills/work-plan/work_plan.py --version
# work-plan 2026.04.30+a1b2c3d
```

The version is **calver + git short SHA** of the deploy commit on `main`.

- It's auto-bumped whenever a deploy PR merges into `main`, by `.github/workflows/version-bump.yml`. There's no hand-maintained version constant.
- Re-running `./install.sh` (or `.\install.ps1`) after a `git pull` refreshes the value in your installed copy.
- Include this string in any bug report so the maintainer knows exactly which commit you're on.

## Composes with

- **`/repo-activity-summary`** (bundled) — Global "what's open across the whole repo" view. Use when you need a wider lens than per-track.
- For non-track-bound work (you're in a directory but no track exists yet for what you're doing), run `/work-plan orient` with no track arg — it falls through to a cwd snapshot of branch + recent commits + modified files. No external skill needed.

## Philosophy

- **Derive, don't duplicate.** GitHub is canonical for issue state; markdown references issues by ID. The skill queries `gh` live and synthesizes the answer rather than caching what `gh` already knows.
- **Session-bootstrap commands output paste blocks, not data dumps.** `orient` returns ~15 lines you can drop into a fresh Claude Code terminal with full context. Never bury the suggested next move under historical noise.
- **Track files are durable across parallel sessions.** Five Claude Code terminals open on five different tracks shouldn't conflict — each session reads/writes its own track file, and the frontmatter `last_handoff` timestamp lets you tell which session last touched a track.
- **Heuristic priority backfill is one-shot, not continuous.** `suggest-priorities` is a migration tool; once issues are labeled, GitHub stays canonical. The skill doesn't reclassify on every run.

## Testing

```bash
cd skills/work-plan
python3 -m unittest discover tests
```

1,600+ tests, no external dependencies (mocks `gh`/`git` calls).

## License

MIT — see `LICENSE`.

## Maintainer

Stylus Nexus Holdings LLC · [@stylusnexus](https://github.com/stylusnexus)
