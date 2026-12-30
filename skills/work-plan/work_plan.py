#!/usr/bin/env python3
"""Daily work planner CLI."""
import sys
from pathlib import Path


def _load_version() -> str:
    # Walk upward from this file looking for a VERSION file. Handles two layouts:
    # installed (VERSION sits next to work_plan.py via install.sh) and source
    # (VERSION at the repo root, two parents up). Walks to the filesystem root
    # rather than a fixed depth so vendored copies and unusual checkout layouts
    # still resolve.
    p = Path(__file__).resolve().parent
    while True:
        candidate = p / "VERSION"
        if candidate.is_file():
            return candidate.read_text(encoding="utf-8").strip() or "unknown"
        if p.parent == p:
            return "unknown"
        p = p.parent


VERSION = _load_version()

SUBCOMMANDS = {
    "brief": "commands.brief",
    "--brief": "commands.brief",          # flag-style alias
    "handoff": "commands.handoff",
    "--handoff": "commands.handoff",      # flag-style alias
    "where-was-i": "commands.where_was_i",
    "orient": "commands.where_was_i",
    "--orient": "commands.where_was_i",   # flag-style alias
    "slot": "commands.slot",
    "batch-slot": "commands.batch_slot",
    "demote-to-reference": "commands.demote_to_reference",
    "move": "commands.move",
    "close": "commands.close",
    "refresh-md": "commands.refresh_md",
    "list": "commands.list_cmd",
    "init": "commands.init",
    "init-repo": "commands.init_repo",
    "remove-repo": "commands.remove_repo",
    "suggest-priorities": "commands.suggest_priorities",
    "group": "commands.group",
    "auto-triage": "commands.auto_triage",
    "reconcile": "commands.reconcile",
    "--reconcile": "commands.reconcile",  # flag-style alias
    "duplicates": "commands.duplicates",
    "coverage": "commands.coverage",
    "canonicalize": "commands.canonicalize",
    "dedupe-tiers": "commands.dedupe_tiers",
    "lift-rationale": "commands.lift_rationale",
    "milestone-drift": "commands.milestone_drift",
    "hygiene": "commands.hygiene",
    "--hygiene": "commands.hygiene",      # flag-style alias
    "plan-status": "commands.plan_status",
    "--plan-status": "commands.plan_status",  # flag-style alias
    "plan-confirm": "commands.plan_confirm",
    "plan-archive": "commands.plan_archive",
    "plan-unarchive": "commands.plan_unarchive",
    "plan-ack": "commands.plan_ack",
    "plan-baseline": "commands.plan_baseline",
    "close-issue": "commands.close_issue",
    "in-progress": "commands.in_progress",
    "export": "commands.export",
    "which-repo": "commands.which_repo",
    "doctor": "commands.doctor",
    "resume-hook": "commands.resume_hook",
    "auth-status": "commands.auth_status",
    "list-open-issues": "commands.list_open_issues",
    "list-prs": "commands.list_prs",
    "set": "commands.set_field",
    "set-next-up": "commands.set_next_up",
    "new-track": "commands.new_track",
    "rename-track": "commands.rename_track",
    "mark-cleanup": "commands.mark_cleanup",
    "archive-track": "commands.archive_track",
    "unarchive-track": "commands.unarchive_track",
    "delete-track": "commands.delete_track",
    "set-notes-root": "commands.set_notes_root",
    "notes-vcs": "commands.notes_vcs",
    "plan-branch": "commands.plan_branch",
    "push-track": "commands.push_track",
    "unshare-track": "commands.unshare_track",
}

DESCRIPTIONS = [
    # (name, args, what, when, example)
    ("brief", "[--repo=<key>]",
     "Multi-track snapshot with time-aware framing. --repo scopes the brief (and the archived-reopen callouts) to one configured repo.",
     "Starting a work session, after a gap, or any time you want a status snapshot. Use --repo when you only want to think about one project today.",
     "/work-plan brief --repo=myproject"),
    ("handoff", "[track] [--set-next 1,2,3 | --auto-next] [--interactive]",
     "Wrap up a session: capture touched/next/blockers, update body status table. Use --set-next to set the next_up list explicitly — note this is a full handoff, so it also appends a session-log entry (use `set next_up=` for a field-only change with no log). Use --auto-next to suggest a priority-sorted list from open issues (interactive: apply / edit / skip).",
     "Ending a work block — before stepping away, going to bed, or switching tracks. Use --auto-next when you don't want to hand-pick issue numbers.",
     "/work-plan handoff tabletop --auto-next"),
    ("where-was-i", "[track | track@repo] [--pick] [--repo=<key>] | --resume",
     "Re-orient. With a track name: track paste-block. With no args: cwd snapshot (branch, recent commits, modified files). Add --pick to force the interactive track picker. Use --repo=<key> or track@repo to disambiguate when the same track slug exists in multiple repos. --resume prints a short note (local files only) for the session-start hook.",
     "Switching to a fresh Claude Code session — either on a known track or in a directory that doesn't yet belong to one.",
     "/work-plan where-was-i ux-redesign  (or just `/work-plan orient` for cwd snapshot)"),
    ("slot", "<issue-num> [track | track@repo] [--repo=<key>]",
     "Add a GitHub issue to a track's frontmatter. If the issue is already in another active track in the same repo, prompts to move it (remove from source) rather than duplicate. Use --repo=<key> or track@repo to disambiguate when the same track slug exists in multiple repos.",
     "When a new GitHub issue is filed and you want it associated with a track — or when an existing issue was relabeled and needs to move tracks.",
     "/work-plan slot 4234 tabletop"),
    ("batch-slot", "<issue-num>... <track | track@repo> [--repo=<key>] [--move|--no-move|--reference]",
     "Slot multiple GitHub issues into a track at once. `--reference` adds cross-track scope without changing issue ownership or removing source-track membership. Use --move to relocate ownership.",
     "After bulk-triage with auto-triage or group — when several issues need the same track assignment.",
     "/work-plan batch-slot 100 101 102 tabletop --move"),
    ("demote-to-reference", "<issue-num>... <track | track@repo> [--repo=<key>]",
     "Migrate issues a track lists in github.issues purely for count-surfacing"
     " into github.references, once a specialist track has taken real"
     " ownership. All-or-nothing: refuses (no changes) if any issue isn't"
     " currently owned by the target, or has no other active owner in the"
     " same repo (would orphan it). Idempotent — an issue already referenced"
     " is reported as skipped, not refused.",
     "Cleaning up a convergence/MVP track after cross-track references"
     " shipped, so its issue list reflects real ownership instead of"
     " duplicated counts.",
     "/work-plan demote-to-reference 100 101 102 mvp"),
    ("move", "<issue-num> <from-track> <to-track> [--repo=<key>]",
     "Move an issue from one track to another (remove from source frontmatter, add to destination). Source-first — the verb is the intent. Both tracks must be active and in the same repo.",
     "When an issue belongs in a different track than where it currently sits — cleaner than slot --move.",
     "/work-plan move 120 project-data project-dashboard"),
    ("close", "<track | track@repo> [--repo=<key>]",
     "Retire a track: shipped / parked / abandoned. Moves to archive/. Use --repo=<key> or track@repo to disambiguate when the same track slug exists in multiple repos.",
     "When a track is done, paused, or won't ship — frees mental space.",
     "/work-plan close tabletop"),
    ("refresh-md", "<track> | --all | --repo=<key> [--yes]",
     "Sync issue STATE (open/closed, status labels) from GitHub into the track body's status table. Does not change track membership. For a canonical table it re-derives the whole block from live data, milestone-ordered, so the table self-heals and stays grouped; narrative tables are updated in place.",
     "Usually NOT needed directly: `handoff` already refreshes the body table for its own track, and `brief` reads GitHub live. Reach for this when a sibling track has drifted because you haven't `handoff`'d it lately. `--all` sweeps every active track; `--repo=<key>` scopes the sweep to one repo (also runs as part of weekly `hygiene`).",
     "/work-plan refresh-md --repo=myproject"),
    ("list", "[--all] [--sort=recent|priority]",
     "List active tracks (or all including parked/archived).",
     "Quick scan of what tracks exist; --all to see archived. --sort orders by last_touched recency or launch_priority.",
     "/work-plan list --all"),
    ("init", "<path-to-md>",
     "Add frontmatter to an existing track .md file.",
     "After moving/creating a new .md file in Project Notes/<repo>/ that has no frontmatter.",
     "/work-plan init '<notes_root>/<repo-key>/foo.md'"),
    ("init-repo", "<key> --github=<org/repo> [--local=<path>] [--update [--clear-local]]",
     "Bootstrap a new repo: create <notes_root>/<key>/archive/{shipped,abandoned}/ and add the repo block to your config. With --update on an existing key, change its local/github; --update --clear-local drops the saved local path (keeps github + other fields). --clear-local and --local are mutually exclusive.",
     "When you start tracking a new GitHub repo. Replaces the old 'copy the example folder' setup. Use --update --clear-local to forget a stale checkout path without removing the repo.",
     "/work-plan init-repo myproject --github=your-org/myproject"),
    ("remove-repo", "<key>",
     "Unregister a repo: delete its block from your config (config-only). The notes folder, any tracks, and the local clone are LEFT UNTOUCHED — if a notes folder or tracks reference it they're now orphaned and can be cleaned up by hand.",
     "When you stop tracking a repo and want it out of the sidebar/brief without deleting your notes. Completes the add/update/remove trio with init-repo.",
     "/work-plan remove-repo myproject"),
    ("suggest-priorities", "[--repo=<folder>] [--apply]",
     "AI-assisted batch backfill of priority/PN labels.",
     "ONE-TIME setup, or whenever a wave of new unlabeled issues piles up.",
     "/work-plan suggest-priorities --repo=myproject"),
    ("group", "[--milestone=X] [--label=Y] [--repo=Z] [--apply] [--limit=N]",
     "AI-cluster GitHub issues into thematic track files. --limit controls how many issues are shown in the prompt (default 100).",
     "ONE-TIME bulk organization of an unsorted milestone, or after a re-org.",
     "/work-plan group --milestone='v1.0.0 — Public Launch'"),
    ("auto-triage", "[--repo=<key>] [--apply] [--json] [--heuristic] [--limit=N]",
     "AI-assign untracked open issues to existing tracks. Step 1 (no --apply): fetches untracked issues + existing tracks, prints an AI prompt and writes a per-repo batch file stamped with a batch_id; --json emits that batch (+ prompt + answers path) as one JSON object on stdout for the VS Code viewer instead of the human prompt. --heuristic (#373) skips the LLM entirely: it scores each issue against the candidate tracks using local signals (milestone match, track-label overlap, title/scope keyword overlap), writes the v2 answers file itself (stamped source:\"heuristic\", abstain-first), so suggestions work with no Claude session — lower-trust, but offline. Step 2 (--apply [--repo=<key>]): reads the answers (v2 abstain-first shape preferred — only clear-margin suggestions are slotted; legacy v1 [{track,issues}] still accepted) and slots each assignment into track frontmatter. Complements `group` (which creates new tracks); `auto-triage` assigns to tracks that already exist. --limit controls how many untracked issues are shown (default 100).",
     "Periodically — when new issues have piled up outside the track model. Run /work-plan coverage first to confirm there's a gap worth triaging.",
     "/work-plan auto-triage --repo=myproject"),
    ("reconcile", "<track> | --all | --repo=<key> [--draft] [--yes]",
     "Update track MEMBERSHIP (the `github.issues` list in frontmatter) by syncing it against a GitHub label. Default label is `track/<slug>`; override per-track via `github.labels: [...]` in frontmatter. Read-only on GitHub. In an --all/--repo sweep it also detects MOVEs — an issue relabeled from one track to another in the same repo is moved (removed from the old track, added to the new). Add --draft to preview the label drift (proposed ADDs/MOVEs/FLAGs) without prompting or writing; add --yes to apply without prompting (non-interactive, e.g. from the VS Code extension; PUBLIC-repo move destinations are skipped under --yes). NOT for hand-curated tracks — see `refresh-md` if you only want to update issue state.",
     "WEEKLY hygiene on label-driven tracks — pulls labeled issues into their tracks, flags un-labeled ones. Use --repo=<key> to scope the sweep to one repo. Skip on hand-curated tracks (it'll propose dropping curated issues every run).",
     "/work-plan reconcile --repo=myproject --draft"),
    ("duplicates", "[--min-similarity=0.7] [--limit=20] [--state=open] [--timeout=N]",
     "Find likely-duplicate issues by title similarity.",
     "WEEKLY hygiene, or before a milestone planning session — find consolidation candidates.",
     "/work-plan duplicates --min-similarity=0.85"),
    ("coverage", "[--repo=<key>] [--list] [--limit=N]",
     "Report how many open issues are not referenced by any track (per repo). --list prints issue titles (default: show 20; override with --limit=N). Read-only; derives live from gh.",
     "On-demand: measure how much of a repo's backlog has fallen outside the planning layer. Pairs with /work-plan group to bulk-cluster the orphans.",
     "/work-plan coverage --repo=myproject --list"),
    ("canonicalize", "<track | track@repo> | --all [--force] [--repo=<key>]",
     "Insert a canonical master issue table at the top of a track. The table has a Milestone column and is ordered active-milestone-first (the track's milestone_alignment milestone, then other milestones grouped with a blank divider row, then no-milestone last) so near-term work sits above someday work (#101). Refresh-md then targets ONLY this table, re-deriving it (so the order self-heals) and leaving narrative tables alone. Use --repo=<key> or track@repo to disambiguate; with --all, --repo=<key> scopes to one repo.",
     "ONE-TIME for hand-written tracks with multiple narrative tables, OR after restructuring a track.",
     "/work-plan canonicalize ux-redesign"),
    ("dedupe-tiers", "[--repo=<key>] [--apply]",
     "Remove private track copies that a shared twin in a repo's .work-plan/ supersedes (#359). When a track is promoted to the shared tier, the private original under notes_root is sometimes left behind (bulk/manual promotion, or a failed unlink) — discover_tracks then warns 'exists in both shared and private' on every run with no cleanup path. This removes the safe orphans and REFUSES any whose private copy references issue numbers the shared one lacks (no silent data loss; the invariant is issue_refs(private) ⊆ issue_refs(shared)). Covers active and archived tiers. Default is a dry-run report; --apply deletes (auto-committed to notes_root, so undoable).",
     "When `exists in both shared and private` warnings appear, or after a bulk promote that left private originals behind.",
     "/work-plan dedupe-tiers --repo=myproject --apply"),
    ("lift-rationale", "[--repo=<key>] [--track=<name>] [--apply]",
     "Move a track's rationale out of YAML frontmatter comments and into a '## Ranking rationale' body section (#491). Writes preserve frontmatter comments, but the body is the only place rationale is VISIBLE — frontmatter comments never render, never reach the VS Code viewer, and never appear in export --json. Comments attached to a next_up entry become bullets naming that issue; section headers become paragraphs. The body is also the only place rationale is VISIBLE — frontmatter comments never render, never reach the VS Code viewer, and never appear in export --json. Dry-run by default; --apply writes.",
     "ONE-TIME per track that keeps rationale in frontmatter comments and wants it visible in the body and the VS Code viewer.",
     "/work-plan lift-rationale --repo=myproject --apply"),
    ("milestone-drift", "[--repo=<key>] [--unranked]",
     "Audit each track's hand-curated next_up queue against live GitHub (#489). Reports three kinds of rot that are invisible from inside the file, because the list still reads like a plausible order: RANKED BUT CLOSED (finished work still occupying the queue — one real track's entire HEAD was closed issues), MILESTONE INVERSION (an issue ranked above another while carrying a LATER milestone, so the ranking and the release plan disagree), and RANKED WITH NO MILESTONE. Milestone order comes from due_on, falling back to title; when a repo's milestones cannot be read the inversion check is SKIPPED rather than guessed. --unranked additionally lists open track issues absent from next_up — off by default, because next_up is a shortlist for most tracks (measured on 33 real tracks: ~1000 findings with it, ~30 without). Report-only always — either side of an inversion can be the wrong one, so the fix is a judgement call.",
     "WEEKLY (runs inside hygiene), and before trusting a next_up order you did not just reconcile — e.g. when picking what to work on after a deploy.",
     "/work-plan milestone-drift --repo=myproject"),
    ("hygiene", "[--yes] [--no-duplicates] [--repo=<key>] [--timeout=N]",
     "Weekly cleanup wrapper: refresh-md + reconcile + dedupe-tiers (report-only) + milestone-drift (report-only) + duplicates. With --repo=<key>, steps 1–4 scope to that repo; the duplicates step (a global similarity scan) is skipped. --timeout=N sets the gh subprocess timeout for the duplicates step (default 30s).",
     "WEEKLY — runs all the hygiene commands in sequence so you don't have to remember each. Use --repo=<key> to clean up one project without touching the others.",
     "/work-plan hygiene --repo=myproject"),
    ("export", "--json [--include-archived] [--repo=<owner/name>]",
     "Emit the viewer-ready JSON read surface (schema 1): every frontmatter'd track with repo, tier, status, visibility, blockers, next_up, an open/closed rollup, and per-issue state/assignee/milestone. Read-only; derives live from gh. Consumed by the VS Code extension.",
     "When a tool (the VS Code viewer, or any script) needs structured track state instead of the human-facing brief/orient text.",
     "/work-plan export --json"),
    ("auth-status", "[--json]",
     "Report whether `gh` is installed and authenticated to GitHub. Read-only probe (`gh auth status`) — the toolkit's GitHub reads/writes all go through gh, and the fetch helpers return empty rather than erroring, so an unauthenticated session otherwise looks like an empty-but-working one. `--json` emits {gh_present, authenticated, user, error}; exit code: 0 authenticated, 1 gh present but not logged in, 2 gh not found. The VS Code viewer calls this at activation to fast-fail with a sign-in path instead of a misleadingly empty tree.",
     "When you (or the viewer) need to know up front whether GitHub calls will work, instead of discovering it via empty results.",
     "/work-plan auth-status --json"),
    ("list-open-issues", "--repo=<owner/name> [--exclude=<csv-issue-numbers>]",
     "Emit a repo's OPEN issues as JSON ({repo, issues:[{number,title,state,assignee,milestone}]}) — the same issue shape as export. Read-only; derives live from gh. --repo takes a bare org/repo slug; --exclude drops the given issue numbers (the viewer passes a track's current issues so already-slotted ones don't reappear). Unlike export's `untracked`, this includes issues tracked by OTHER tracks, since those are valid slot targets.",
     "When the VS Code viewer's Slot command needs the repo's open issues as a pick-list (the per-track export can't supply issues not yet in the track).",
     "/work-plan list-open-issues --repo=stylusnexus/work-plan-toolkit --exclude=87,91"),
    ("list-prs", "--repo=<key> [--json]",
     "Emit a configured repo's OPEN pull requests as JSON ({repo_key, repo, prs:[{number,title,url,author,is_draft,head_ref,base_ref,updated_at,review_decision,checks,mergeable,closes_issues}], total_count, truncated, error, error_kind, github_rate_limit}). Read-only; one gh GraphQL query. Holds the 50 most recently updated; truncated is true when there are more. A failed fetch exits non-zero with error_kind (config, fetch or rate_limit), never an empty success. Output is always JSON.",
     "When the VS Code viewer's Pull Requests view (or a script) needs a repo's open pull requests with their check and review status.",
     "/work-plan list-prs --repo=work-plan-toolkit --json"),
    ("set", "<track | track@repo> field=value [field=value …] [--repo=<key>] [--confirm=<token>]",
     "Guarded edit of a track's frontmatter fields (status, launch_priority, milestone_alignment, blockers, next_up). Validates field names + status values; blockers/next_up take comma-separated issue numbers. Setting `next_up` here writes ONLY the frontmatter field — for next_up plus a session-log entry (and a body refresh), use `handoff --set-next` instead. Writes into a PUBLIC repo only with a confirm token: without one it prints {needs_confirm, reason, token} and makes no change (the VS Code viewer surfaces that as a modal, then re-invokes with --confirm=<token>).",
     "Programmatic/GUI edits that have no dedicated verb — e.g. the VS Code extension changing a status or blockers list. On the terminal you'll usually use the named verbs instead.",
     "/work-plan set ux-redesign status=parked"),
    ("set-next-up", "<track | track@repo> (--preset=<name> | --order=a,b,c | --clear | --auto=on|off) [--repo=<key>] [--confirm=<token>]",
     "Configure the ranking preset and/or auto-derivation flag for a track's next_up list. --preset sets one of the named presets (flow, priority-driven, backlog) or 'custom' (which requires --order). --order=a,b,c sets a custom comma-separated criterion list (milestone, dependency, priority, recency, aging). --clear reverts to the global or default preset. --auto=on activates auto-derivation (brief/orient/export derive next-up live via the ranking preset instead of the curated list); --auto=off reverts to the curated list. --auto can be used standalone or combined with --preset/--order/--clear. Writes next_up_order and/or next_up_auto into the track's frontmatter (does NOT touch the next_up issue list). Public-repo gated: without --confirm it prints {needs_confirm, reason, token} and makes no change.",
     "When you want a track to use a different ranking order than the default (flow), or to activate auto-derivation so the viewer always shows a freshly-ranked list. Use priority-driven for pure backlog work with no milestones, backlog to surface oldest stalled issues first.",
     "/work-plan set-next-up my-track --preset=priority-driven --auto=on"),
    ("new-track", "<repo> <slug> [--priority=P0..P3] [--milestone=<m>] [--private] [--confirm=<token>]",
     "Create a brand-new track file under notes_root in one headless call. <repo> is either a configured key (e.g. 'myproject') or a bare org/repo slug (e.g. 'your-org/myproject'). Writes frontmatter with status=active and optional priority/milestone. Gates on public repos — prints {needs_confirm, token} and exits cleanly; re-run with --confirm=<token> to proceed.",
     "When a new feature branch or initiative starts and you want the track file created immediately — especially from a non-terminal caller like the VS Code extension that can't interactively run init.",
     "/work-plan new-track stylusnexus/work-plan-toolkit my-feature"),
    ("rename-track", "<old-slug | old@repo> <new-slug> [--repo=<key>] [--fix-refs] [--commit] [--confirm=<token>]",
     "Rename an active track's slug: moves the .md file, updates the frontmatter `track` field + last_touched. Resolve <old-slug> with track@repo or --repo when ambiguous. Validates <new-slug> like new-track and rejects a name already taken in the same repo/tier. For shared tracks, --commit stages + commits the move (else prints a 'commit to share' hint). --fix-refs rewrites sibling tracks' depends_on that reference the old slug (otherwise they're just warned about). Gates on public repos — prints {needs_confirm, token} and exits cleanly; re-run with --confirm=<token>.",
     "When a project pivots, a track name turns out misleading, or a slug needs norming — instead of hand-editing the file + frontmatter. Archived tracks are immutable (not renamable).",
     "/work-plan rename-track old-project-name new-project-name"),
    ("mark-cleanup", "<track | track@repo> [--repo=<key>] [--clear] [--reason=<text>] [--confirm=<token>]",
     "Flag a track as a cleanup candidate by writing `cleanup_candidate: true` (and an optional `cleanup_reason`) into its frontmatter — a lightweight earmark that `hygiene` surfaces so stale/consolidatable tracks don't get lost. --clear removes both keys. Gates on public repos — prints {needs_confirm, token} and exits cleanly; re-run with --confirm=<token>.",
     "When you notice a track is stale, superseded, or ready to retire but aren't closing it yet — mark it so the next hygiene pass reminds you.",
     "/work-plan mark-cleanup old-experiment --reason='superseded by v2'"),
    ("archive-track", "<track | track@repo> [--repo=<key>] [--confirm=<token>]",
     "Set a track aside REVERSIBLY: move its .md into archive/parked/ so it drops out of the active views but is kept for reference (distinct from `close`, which is terminal). Git-aware — a shared track archives as a staged `git mv` (commit & push to share), a private one as a filesystem move. Never touches GitHub. Gates on public repos. Restore with unarchive-track.",
     "When a track is dormant but you don't want to close it — park it out of the active rotation.",
     "/work-plan archive-track spike-idea"),
    ("unarchive-track", "<track | track@repo> [--repo=<key>] [--confirm=<token>]",
     "Restore an archived track (parked/shipped/abandoned) back into the active set — the inverse of archive-track and of `close`'s move. Git-aware staged/local move; never touches GitHub. Gates on public repos.",
     "When an archived track becomes relevant again — pull it back into the active views.",
     "/work-plan unarchive-track spike-idea"),
    ("delete-track", "<track | track@repo> [--repo=<key>] [--confirm=<token>]",
     "DESTRUCTIVE: remove a track's local .md file. NEVER touches GitHub — the issues it referenced outlive the track. Private tier: the deletion is an undoable notes-vcs commit. Shared tier: a staged `git rm` you commit & push (recoverable from git history until then). Gates on public repos (the VS Code viewer adds a hard modal + type-to-confirm for shared tracks). Prefer archive-track for a reversible set-aside.",
     "When a track is genuinely dead and you want it gone (not just archived) — its GitHub issues are unaffected.",
     "/work-plan delete-track abandoned-spike"),
    ("plan-status", "[--repo=<key>] [--json] [--stamp [--draft]] [--llm [--apply]] [--archive | --issues] [--draft] [--since-days=N] [--type=plan|spec]",
     "Reach a verdict on every plan/spec doc in a repo by correlating each plan's declared file-manifest (Create/Modify/Test paths) against the filesystem + git — not the unreliable checkboxes. Read-only: reports ✅ shipped / 🟡 partial / 💀 dead / 👻 manifest-less. --json for machine output. Add --stamp to write each verdict into its doc as an idempotent status header (--draft previews without writing). Add --llm for a two-step AI pass that judges prose/ambiguous docs (writes a prompt; you save JSON to the cache; re-run with --llm --apply). --archive moves dead plans to archive/abandoned/ (gated); --issues opens a GitHub issue per partial plan listing its unsatisfied files (gated). Both honor --draft.",
     "When you point at a repo and need to know what's actually done vs. half-done vs. dead among accumulated plans. Run from inside the repo, or use --repo=<key> for a configured one.",
     "/work-plan plan-status --repo=myproject"),
    ("plan-confirm", "--repo=<key> --verdict=shipped|partial|dead [--clear] [--confirm=<token>] -- <rel>",
     "Affirm a human verdict on ONE plan/spec doc by writing `verdict_override` into its YAML frontmatter — FRONTMATTER-ONLY (never the body, manifest, checkboxes, or status banner) (#286). plan-status then pins that verdict over the mechanical one and silences the 'shipped but boxes unchecked' lie-gap. Use when a plan genuinely shipped but its phase checkboxes were never ticked, so the red lie-gap X is a false alarm. `<rel>` is the repo-relative doc path from `plan-status --json`. On a PUBLIC repo it prints a confirm heads-up + token and exits (re-run with --confirm=<token>) — the VS Code viewer surfaces this as a modal. --clear removes the override.",
     "When the Plans view flags a genuinely-done plan with a lie-gap (red X) only because nobody ticked its checkboxes — confirm it instead of hand-ticking 24 boxes.",
     "/work-plan plan-confirm --repo=myproject --verdict=shipped -- docs/superpowers/plans/2026-03-16-project-summary-ui.md"),
    ("plan-archive", "--repo=<key> [--draft] [--yes] [--json] -- <rel>",
     "Archive ONE plan/spec doc whose effective verdict is shipped: history-preserving `git mv` into archive/shipped/. Refuses non-shipped docs; skips (never overwrites) a name collision. --draft previews; --yes skips the prompt for non-interactive callers (the VS Code viewer); --json emits a single {action,rel,outcome,dest} object. `<rel>` is the repo-relative doc path from `plan-status --json`.",
     "When a shipped plan clutters the active plans view and you want to move it to archive/shipped/ in one step — with full git history preserved.",
     "/work-plan plan-archive --repo=myproject -- docs/superpowers/plans/2026-03-16-project-summary-ui.md"),
    ("plan-unarchive", "--repo=<key> [--draft] [--yes] [--json] -- <rel>",
     "Restore ONE archived plan/spec doc back OUT of archive/<kind>/ to its live location — the inverse of plan-archive (#388). Refuses (never overwrites) a collision with a live doc of the same name. Git-aware staged/local move. --draft previews; --yes / --json for non-interactive callers. `<rel>` is the archived doc's repo-relative path (from `plan-status --json --include-archived`).",
     "When a plan was archived by mistake, or a shipped plan needs more work — pull it back into the live plans set without a hand-run git mv.",
     "/work-plan plan-unarchive --repo=myproject -- docs/superpowers/plans/archive/shipped/2026-03-16-project-summary-ui.md"),
    ("plan-ack", "--repo=<key> [--clear] [--confirm=<token>] -- <rel>",
     "Persist an acknowledgment into ONE plan/spec doc's YAML **frontmatter only** (`acknowledged: true`) — never the body/manifest/checkboxes/banner (#286). Unlike the VS Code viewer's default ack (per-machine, ephemeral `workspaceState`), this is durable + shared: it's committed with the repo, and `plan-status` reads it back to demote the doc. `<rel>` is the repo-relative doc path. Public-repo gated (prints `needs_confirm` + token; re-run with `--confirm=<token>`). `--clear` removes it.",
     "When you want a 'stop flagging this plan' that sticks across machines and teammates, not just on your laptop.",
     "/work-plan plan-ack --repo=myproject -- docs/superpowers/plans/2026-03-16-project-summary-ui.md"),
    ("plan-baseline", "--repo=<key> [--clear] [--confirm=<token>] -- <rel>",
     "Stamp the CURRENT computed verdict into ONE plan/spec doc's YAML **frontmatter only** as a drift baseline (`verdict_baseline`) (#286). Distinct from `plan-confirm` (a human pin) and the body banner. `plan-status` then flags **drift** when the live verdict diverges from the baseline — catching a once-shipped plan that silently regressed (its declared files were deleted/moved). The baseline value is computed authoritatively here. A plan that lists no files, or mostly files outside the repo, is refused: there is nothing to watch. So is a plan with a confirmed verdict, which silences drift. Public-repo gated; `--clear` removes it. `verdict_override`, if present, suppresses drift.",
     "When you want a tripwire on a plan you believe is done: stamp its baseline, and get alerted if it later regresses.",
     "/work-plan plan-baseline --repo=myproject -- docs/superpowers/plans/2026-03-16-project-summary-ui.md"),
    ("close-issue", "--repo=<key|slug> [--reason=completed|not_planned] [--comment=<text>] [--verify \"<cmd>\"] [--confirm=<token>] -- <number>",
     "⚠️ A GitHub-mutating command (others: `in-progress`, `plan-status --issues`) — closes a GitHub issue via `gh issue close` (most of the toolkit is read-only on GitHub). PRs merged to `dev` don't auto-close issues (GitHub auto-closes only from the default branch), so done-but-OPEN issues pile up; this closes one. `--reason` maps to GitHub's completed/not-planned; `--comment` posts a closing note. `--verify \"<cmd>\"` runs the command in the repo's local clone, without a shell and with a 5-minute limit, and closes only on exit 0. `--repo` takes a config key or an org/repo slug. The VS Code viewer gates this behind a mandatory 'Close on GitHub?' modal on every close.",
     "When an issue is actually done but stayed open because its PR merged to dev, not main — close it without leaving the editor.",
     "/work-plan close-issue --repo=stylusnexus/work-plan-toolkit --reason=completed --comment='Closed via dev merge' -- 287"),
    ("in-progress", "<n> [--clear] [--repo=<key|slug>] [--confirm=<token>]",
     "Mark a tracked GitHub issue as in-progress by adding the `work-plan:in-progress` label (or remove it with --clear). Repo-scoped: resolves <n> to the one tracked repo that lists it, or pass --repo to disambiguate. The label is auto-created. Writes into a PUBLIC repo only with a confirm token (prints {needs_confirm, token} otherwise — the VS Code viewer surfaces it as a modal). brief/orient/the viewer also derive in-progress for free from a hot feat/<n>- or fix/<n>- branch.",
     "When you start actively working an issue that has no hot branch yet (a hot branch is detected automatically), or to clear the flag when you stop.",
     "/work-plan in-progress 271"),
    ("set-notes-root", "<path>",
     "Update notes_root in ~/.claude/work-plan/config.yml to an absolute path. Creates the target directory if absent. Prints a WARN if existing frontmatter'd tracks live at the old location (they won't be moved — manual migration required). Non-interactive: safe to call from a GUI or script.",
     "VS Code viewer cold-start: user has picked a folder for their private track notes and the extension invokes this to persist the choice. Also useful on the CLI to relocate notes without hand-editing config.yml.",
     "/work-plan set-notes-root ~/Documents/work-plan-notes"),
    ("notes-vcs", "<init|enable|disable|status|undo> [<sha>] [--no-enable] [--json]",
     "Opt-in LOCAL version control for the private notes_root tier — history/undo for tracks you keep on your machine, never pushed. `init` git-inits notes_root as a personal repo (initial commit of existing tracks) and turns on auto-commit; with --no-enable it inits without enabling. For safety it REFUSES a notes_root that already has a git remote or is a repo work-plan didn't create, and only ever commits the files a command changed — private notes stay un-pushable and your unrelated edits are never swept in. `enable`/`disable` toggle auto-commit (history is kept either way). `status` reports whether notes_root is a repo, whether auto-commit is on, and the last commit (add --json for the machine-readable shape the VS Code viewer polls). `undo [<sha>]` reverts a commit (default HEAD) — the last edit, by default. When auto-commit is on, every track-mutating command (slot/group/handoff/close/set/…) writes an undoable commit; the shared tier is unaffected (it's versioned by its own repo).",
     "ONE-TIME setup when you want a git safety net for private tracks — so a bulk slot or a bad edit is reversible by default instead of needing a manual /tmp backup. `undo` reverses the last edit.",
     "/work-plan notes-vcs init"),
    ("plan-branch", "<init|status|sync|push> <repo> [--branch=<name>] [--confirm=<token>] [--dry-run] [--json]",
     "Set up and share a repo's canonical SHARED-tier plan branch (#260). The shared `.work-plan/` tier is pinned to ONE per-repo `plan_branch`, read/written through a dedicated git worktree, so planning never diverges across code branches or pollutes PR / deploy diffs. `init <repo>` creates that branch + a `.work-plan/` skeleton (default an ORPHAN `work-plan/plan`, zero shared history with code like gh-pages; override with --branch) and records `plan_branch` in config — or CONNECTS to a teammate's already-published branch if one exists. init is LOCAL ONLY (no push). `status <repo>` reports whether the branch exists, is published to origin, and how many commits are unpushed (--json for the machine shape). `sync <repo>` fetches origin and fast-forwards the local plan worktree so a teammate's pushed changes show up (#426); it only moves a behind-only branch, leaves a dirty or diverged worktree alone and says what to do, and `--dry-run` reports without moving it (--json for the machine shape). `push <repo>` shares it: on a PUBLIC repo it prints a confirm heads-up + token and exits (re-run with --confirm=<token>); --dry-run previews the commits that would push. Requires a repo registered via init-repo with a local clone path.",
     "ONE-TIME per repo when you want the shared plan to live on its own branch (off dev/main) so planning churn never lands in feature PRs or the deploy diff — yet the CLI + VS Code viewer always show the canonical plan from any checkout. `push` is the deliberate step that shares it with teammates.",
     "/work-plan plan-branch init work-plan-toolkit"),
    ("push-track", "<track | track@repo> [--repo=<key>] [--no-push] [--confirm=<token>]",
     "Promote a PRIVATE track (local-only, in notes_root) to the repo's SHARED tier and publish it (#306). Moves the track's `.md` into the repo's `.work-plan/` (on its `plan_branch`, via a worktree), removes the private copy so it isn't duplicated, commits to the plan branch, and pushes — unless `--no-push` (keeps it local). The tier is derived from location, so this is a file move, not a frontmatter edit. Requires the repo to have a local clone + a `plan_branch` (if the plan is in the normal checkout, it says how to share the file by hand; with no shared plan, it suggests `plan-branch init`). Pushing to a PUBLIC repo makes the track world-visible, so the push is confirm-token gated (prints `needs_confirm` + token; re-run with `--confirm=<token>`).",
     "When a private track is ready to share with teammates — promote it to the shared plan branch in one step instead of hand-moving the file.",
     "/work-plan push-track my-feature --repo=myproject"),
    ("unshare-track", "<track | track@repo> [--repo=<key>] [--no-push] | --all --repo=<key> [--no-push]",
     "Take a SHARED track back to the PRIVATE tier — the inverse of `push-track` (#349). Moves the track's `.md` from the repo's `.work-plan/` into `notes_root/<repo>/`, commits the removal to the `plan_branch`, and pushes — unless `--no-push`. `--all --repo=<key>` demotes every shared track in that repo in one commit. No content is deleted (the plan survives locally). This hides the track from the plan branch going forward; it does NOT unpublish it — the old copy stays in the branch's git history and teammates who already pulled keep theirs. On a public repo, treat any sensitive text as already exposed (clearing it needs a history rewrite). The CLI does not gate this; the confirm lives in the VS Code UI. A track already private is a no-op; a private track with the same name aborts that track.",
     "When a repo got over-shared, or you want a plan out of the team branch — pull one track (or a whole repo's tracks) back to local-only.",
     "/work-plan unshare-track --all --repo=myproject"),
    ("which-repo", "[--json]",
     "Resolve the current directory to one configured repo — by local clone path first, then the git `origin` remote. Prints the matched config key + GitHub slug, or reports no match. Read-only. Underlies `brief` cwd auto-scope and the VS Code viewer's repo auto-focus.",
     "Rarely run by hand — it's the shared resolver the viewer and `brief` call. Useful to confirm which repo a checkout maps to.",
     "/work-plan which-repo --json"),
    ("resume-hook", "<enable|disable|status>",
     "Opt in to a Claude Code SessionStart hook that adds a short resume note for this folder's track after a new session, /clear or a compact. Off by default. enable shows the settings change and asks first.",
     "You keep forgetting to run orient after a new session.",
     "/work-plan resume-hook enable"),
    ("doctor", "[--json] [--fix]",
     "Detect drift between config.yml, local git clones, GitHub, and notes_root track "
     "frontmatter — a renamed local folder or GitHub repo that config.yml no longer "
     "matches, a non-git local path, duplicate entries, an invalid/missing notes_root, "
     "an orphaned notes folder, or a stale per-track github.repo. --fix corrects only "
     "the two mechanically-safe cases (a GitHub-confirmed rename, a stale track slug) "
     "and always re-scans afterward before deciding success. Also runs a read-only preflight first: Python 3.9+, git, gh and its sign-in, mikefarah/yq, config loading and notes_root access; text mode exits 0 healthy, 1 warning, 2 blocking, and --json adds status + checks.",
     "Run right after renaming a project's local folder or its GitHub repo — this is "
     "exactly the class of bug that silently breaks the VS Code viewer's Auto Focus "
     "Repo setting with zero visible signal.",
     "/work-plan doctor --fix"),
]


def _print_help() -> int:
    print("work_plan.py — track-aware daily work planning\n")
    print("Two ways to invoke:")
    print("  In Claude Code:  /work-plan <subcommand> [args...]   (preferred)")
    print("  In a terminal:   python3 ~/.claude/skills/work-plan/work_plan.py <subcommand> [args...]\n")
    print("=" * 80)
    print("SUBCOMMANDS\n")
    for name, args, what, when, example in DESCRIPTIONS:
        print(f"  {name} {args}".rstrip())
        print(f"    What:    {what}")
        print(f"    When:    {when}")
        print(f"    Example: {example}")
        print()
    print("=" * 80)
    print("DAILY RHYTHM (suggested)\n")
    print("  Starting a session    →  /work-plan --brief")
    print("  Re-orient on a track  →  /work-plan --orient <track>")
    print("  Ending a work block   →  /work-plan --handoff <track>")
    print("  New issue filed       →  /work-plan slot <#>")
    print("  Track shipped/done    →  /work-plan close <track>")
    print()
    print("  Need to remember? You only need 5 flags: --brief · --handoff · --orient · --reconcile · --hygiene")
    print("  (Subcommand form also works: brief, handoff, orient, reconcile, hygiene)")
    print()
    print("WEEKLY HYGIENE\n")
    print("  All-in-one (recommended)  →  /work-plan --hygiene")
    print("  Scope to one repo         →  /work-plan hygiene --repo=<key>")
    print("  Or individually:")
    print("    Sync issue states       →  /work-plan refresh-md --all  (or --repo=<key>)")
    print("    Check label drift       →  /work-plan reconcile --all   (or --repo=<key>)")
    print("    Find duplicate issues   →  /work-plan duplicates")
    print()
    print("FOCUS ON ONE PROJECT\n")
    print("  Daily snapshot, one repo  →  /work-plan brief --repo=<key>")
    print("  Weekly cleanup, one repo  →  /work-plan hygiene --repo=<key>")
    print("  (<key> is the folder name under notes_root, e.g. 'myproject'.)")
    print()
    print("ONE-TIME SETUP\n")
    print("  Bulk-cluster milestone →  /work-plan group --milestone='v1.0.0 — Public Launch'")
    print("  Backfill priorities    →  /work-plan suggest-priorities --repo=myproject")
    print()
    print("=" * 80)
    print("Config: ~/.claude/work-plan/config.yml  (or ~/.agents/work-plan/config.yml on Codex)")
    print("Docs:   See the toolkit README for full setup, requirements, and platform-specific install.")
    print("Meta:   --help / -h · --version / -v")
    return 0


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        return _print_help() or 2
    sub = argv[1]
    if sub in ("--help", "-h", "help"):
        return _print_help()
    if sub in ("--version", "-v"):
        print(f"work-plan {VERSION}")
        return 0
    if sub not in SUBCOMMANDS:
        print(f"unknown subcommand '{sub}'", file=sys.stderr)
        print("Run 'python3 work_plan.py --help' for usage.", file=sys.stderr)
        return 2
    if _private_flag_unsupported(sub, argv[2:]):
        print(f"ERROR: --private is only supported by: {', '.join(sorted(_PRIVATE_COMMANDS))}. "
              f"'{sub.lstrip('-')}' would silently ignore it.", file=sys.stderr)
        return 2
    try:
        module = __import__(SUBCOMMANDS[sub], fromlist=["run"])
    except ImportError as e:
        print(f"subcommand '{sub}' not implemented yet ({e})", file=sys.stderr)
        return 1
    # Snapshot notes_root's dirty set BEFORE the command so we can commit only
    # what this command changes (and never fold in pre-existing edits, #244-vcs).
    pre = _notes_precommit_state(sub)
    # Same discipline for each plan_branch repo's shared tier (#260): snapshot
    # the dirty .work-plan/ paths per worktree BEFORE the run, commit only the
    # delta AFTER — so an unrelated subcommand never sweeps in pre-existing edits.
    shared_pre = _shared_precommit_state(sub)
    from lib import github_state
    known = set(github_state._VIS_CACHE)
    rc = module.run(argv[2:])
    _save_visibility(known)
    if rc == 0:
        if pre is not None:
            _commit_changed_notes(pre, argv[1:])
        if shared_pre:
            _commit_shared_writes(shared_pre, argv[1:])
    return rc


def _save_visibility(already: set) -> None:
    """Keep what this run learned about repo visibility for the resume note."""
    from lib import github_state, visibility_cache
    visibility_cache.remember({k: v for k, v in github_state._VIS_CACHE.items()
                               if k not in already})


# `--private` routes a NEW track to notes_root, so only the commands that create
# tracks implement it (#434). Any other command would parse it as a stray
# positional and carry on as if it had been honoured.
_PRIVATE_COMMANDS = frozenset({"group", "new-track"})


def _private_flag_unsupported(sub: str, args: list[str]) -> bool:
    if sub.lstrip("-") in _PRIVATE_COMMANDS:
        return False
    # A bare `--` ends option parsing; anything after it is a positional value.
    opts = args[:args.index("--")] if "--" in args else args
    return "--private" in opts


# Read-only commands never write notes_root — skip the snapshot/commit entirely.
# (Flag aliases like --brief/--plan-status normalise by stripping leading dashes.)
_READONLY_SUBCOMMANDS = frozenset({
    "brief", "orient", "where-was-i", "list", "coverage", "duplicates",
    "plan-status", "export", "list-open-issues", "list-prs", "auth-status", "notes-vcs",
    # plan-branch manages its OWN commits on the plan branch (init seeds +
    # commits the skeleton itself); the auto-commit hooks must not also fire.
    "plan-branch",
    # doctor writes config.yml (unversioned, outside any repo) and private
    # notes_root/ frontmatter under --fix, but never a repo's shared
    # .work-plan/ tier — so it's read-only from the dispatcher's perspective
    # too, sidestepping _shared_precommit_state's plan_worktree.ensure_worktree
    # side effect. doctor --fix manages its own notes-vcs commit directly
    # (see commands/doctor.py's dirty-file policy), same self-managed-commit
    # precedent as plan-branch.
    "doctor",
    "resume-hook",
})


def _notes_precommit_state(sub: str):
    """Snapshot notes_root's dirty paths BEFORE a command, when opt-in VCS is on
    and the command may mutate notes_root. Returns (notes_root, before_paths) or
    None. Best-effort; never raises — VCS must never change the command's flow.

    `notes-vcs` manages the repo itself; read-only verbs change nothing — both
    skip. We only ever commit a repo work-plan OWNS that has NO remote, so a
    pre-existing or remote-backed repo the user pointed notes_root at is left
    alone (private notes stay un-pushable).
    """
    if sub.lstrip("-") in _READONLY_SUBCOMMANDS:
        return None
    try:
        from lib.config import load_config, notes_vcs_auto_commit
        from lib import notes_vcs
        from pathlib import Path

        cfg = load_config()
        if not notes_vcs_auto_commit(cfg):
            return None
        notes_root = Path(cfg["notes_root"]).expanduser()
        if not notes_vcs.is_git_root(notes_root):
            if not notes_vcs.is_under_git(notes_root):
                print("ℹ auto-commit is on but notes_root isn't a git repo — "
                      "run `work-plan notes-vcs init` to enable local history.",
                      file=sys.stderr)
            return None
        if not notes_vcs.is_owned(notes_root) or notes_vcs.has_remotes(notes_root):
            return None
        return (notes_root, notes_vcs.dirty_paths(notes_root))
    except Exception:
        return None


def _commit_changed_notes(pre, parts: list[str]) -> None:
    """Commit ONLY the paths a command newly changed (after − before), leaving
    any pre-existing dirty files untouched. Best-effort; never raises and never
    changes the command's exit code.
    """
    notes_root, before = pre
    try:
        from lib import notes_vcs

        changed = sorted(notes_vcs.dirty_paths(notes_root) - before)
        if not changed:
            return
        message = "work-plan " + " ".join(parts)
        sha = notes_vcs.auto_commit(notes_root, message, paths=changed)
        if sha:
            print(f"⏺ notes_root committed {sha} ({len(changed)} file(s)) — "
                  f"undo with: git -C {notes_root} revert {sha}", file=sys.stderr)
    except Exception:
        # VCS is a safety net, never a failure mode for the command itself.
        return


def _shared_precommit_state(sub: str):
    """Snapshot each `plan_branch` repo's dirty `.work-plan/` paths BEFORE a
    command, so we can later commit only what the command changed. Returns a
    list of (key, branch, worktree, before_paths) — one per plan_branch repo
    whose worktree could be ensured — or None. Best-effort; never raises.

    Read-only verbs and legacy (no-plan_branch) repos are skipped — the latter's
    shared tier is the working tree and is never auto-committed.
    """
    if sub.lstrip("-") in _READONLY_SUBCOMMANDS:
        return None
    try:
        from lib.config import load_config
        from lib import plan_worktree
        from pathlib import Path

        cfg = load_config()
        states = []
        for key, entry in (cfg.get("repos") or {}).items():
            if not entry or not entry.get("plan_branch") or not entry.get("local"):
                continue
            branch = entry["plan_branch"]
            worktree = plan_worktree.ensure_worktree(
                Path(entry["local"]).expanduser(), branch
            )
            if worktree is None:
                continue
            before = plan_worktree.dirty_work_plan_paths(worktree)
            states.append((key, branch, worktree, set(before)))
        return states or None
    except Exception:
        return None


def _commit_shared_writes(pre_states, parts: list[str]) -> None:
    """Commit ONLY the `.work-plan/` paths each command newly changed (after −
    before) per plan_branch repo, on that repo's plan_branch via its worktree
    (#260). Leaves pre-existing dirty plan files untouched. Best-effort; never
    raises and never changes the command's exit code. Local commit only (pushing
    is a deliberate follow-up step).
    """
    try:
        from lib import plan_worktree
    except Exception:
        return
    message = "work-plan " + " ".join(parts)
    for key, branch, worktree, before in (pre_states or []):
        # Per-repo isolation: one repo's git failure must not skip the others.
        try:
            changed = sorted(set(plan_worktree.dirty_work_plan_paths(worktree)) - before)
            if not changed:
                continue
            sha = plan_worktree.commit_shared_tier(worktree, message, changed)
            if sha:
                print(f"⏺ shared plan committed {sha} on {branch} ({key}) — "
                      f"not yet pushed", file=sys.stderr)
            else:
                print(f"⚠ shared plan changes in {key} ({branch}) were NOT "
                      f"committed (git refused) — review the worktree.",
                      file=sys.stderr)
        except Exception:
            continue


if __name__ == "__main__":
    sys.exit(main(sys.argv))
