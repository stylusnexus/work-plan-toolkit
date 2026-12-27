# Usage Examples

End-to-end scenarios showing the core commands in real workflow contexts. Sample output is representative: the shape is real, the names and numbers are made up. Run `python3 ~/.claude/skills/work-plan/work_plan.py --help` (or `work-plan --help` under a plugin) for the full command list and flags.

Contents: [brief](#scenario-1-morning-brief--multi-track-overview) · [handoff](#scenario-2-end-of-work-block--handoff) · [orient](#scenario-3-fresh-session--orient) · [hygiene](#scenario-4-friday-cleanup--hygiene) · [slotting](#slotting-new-issues) · [triage](#finding-and-slotting-untracked-issues) · [next-up presets](#choosing-how-next-up-is-ranked) · [sharing tracks](#sharing-tracks-with-a-team-plan-branch) · [plan liveness](#are-my-plans-still-live-plan-status) · [checks and history](#checks-diagnostics-and-undo) · [closing a track](#closing-a-track)

## Scenario 1: Morning brief — multi-track overview

You wake up. You have three active tracks across two repos. You want to know what's worth opening first.

```bash
/work-plan brief
```

Output (representative):

```
DAILY BRIEF — 2026-04-28 08:15 (gap: 14h)

<one line of time-aware framing>

▸ ux-redesign (P0 · v1.0.0 · last touched 4h ago, last handoff 14h ago)
    Up next:    #4167 feat(library): Armory Slice 3 (P1, OPEN, v1.0.0)
                #4149 fix(dashboard): Studio tier shows 'Unlimited' (P1, OPEN, ⊘ blocked by #4150)
    Active:     feat/4148-creditspill-fix (ahead 3)

▸ api-overhaul (P1 · v1.0.0 · last touched 2d ago, last handoff 2d ago)
    Up next:    #4201 refactor(api): split auth middleware (P2, OPEN)

2 active tracks. 1 in-progress. 0 closure-ready. 0 with drift. 3 new issues to slot.
```

The brief sorts in-progress tracks first, then by priority and recency, shows each track's next picks and active branches, flags blocked issues (`⊘ blocked by #N`, from GitHub's own dependency links), and counts new issues that nobody has slotted yet.

Inside a configured repo's checkout, `brief` scopes itself to that repo and says so. To pick a scope yourself:

```bash
/work-plan brief --repo=myproject   # one repo
/work-plan brief --repo=all         # everything, even inside a checkout
```

`brief` reads GitHub once per repo (not once per track), so it stays cheap on large track sets.

## Scenario 2: End of work block — handoff

You spent two hours on `ux-redesign` and shipped a fix. Time to wrap up so a future session (or you tomorrow) can pick up cleanly.

```bash
/work-plan handoff ux-redesign
```

The handoff:

1. Derives what you touched (commits attributed via issue numbers in messages, in-flight branch state)
2. Writes a `### Session — <ts>` entry to the track body
3. Has Claude pick `next_up` based on track priority + open items + project memory (e.g., "this issue gates a held deploy")
4. Persists the pick via `--set-next` so `orient` will surface it later (or use `--auto-next` for a no-LLM, priority-sorted suggestion; see [next-up presets](#choosing-how-next-up-is-ranked))

Output (representative):

```
======================================================================
HANDOFF — ux-redesign
======================================================================
Last handoff: 2026-04-28T18:42  (just now)

WHERE YOU LEFT OFF:
  - Touched: #4148 fix(dashboard): CreditsPill super admin shows '0 generations left'
  - Closed since last handoff: #4148 (merged)

WHAT'S STILL OPEN:
  (31 item(s), source: GitHub)
    🔲 #4149 fix(dashboard): Studio tier should show 'Unlimited'
    🔲 #4150 fix(error): /contact 404 — replace with form
    ... and 29 more

WHAT'S NEXT:
  → #4167  feat(library): Armory Slice 3 — ArmoryCard + data-source cutover

✓ Session log appended.
✓ next_up set to: [4167, 4149, 4150]
```

## Scenario 3: Fresh session — orient

You open a brand-new Claude Code terminal to work on `ux-redesign`. You need full context fast.

```bash
/work-plan orient ux-redesign
```

Output:

```
─── ux-redesign ─────────────────────────────────────────
Priority: P0  ·  Milestone: v1.0.0  ·  Repo: your-org/myproject
Track:  /your/notes_root/myproject/ux-redesign.md
Local:  /path/to/local/checkout

Last session (2026-04-28 18:42):
  Touched: #4148 (merged) — CreditsPill super admin fix

Next pick: #4167  feat(library): Armory Slice 3 — ArmoryCard + data-source cutover

Behind it:
  #4149  fix(dashboard): Studio tier should show 'Unlimited'
  #4150  fix(error): /contact 404 — replace with form

Local: on feat/4148-creditspill-fix (3 ahead of dev, 0 uncommitted)
─────────────────────────────────────────────────────────
```

~15 lines. Copy-paste into the new session's first prompt and it has everything: where you were, what's next, what's behind it, your git state. No hunting through 100 issue lines for the actionable signal.

## Scenario 4: Friday cleanup — hygiene

Friday afternoon. You haven't touched two of your tracks in a week. Some issues you've worked on closed without being marked, some new issues piled up that should be slotted, and you suspect a couple of duplicate issues snuck in.

```bash
/work-plan hygiene
```

This runs five things in sequence:

1. **`refresh-md --all`** — Walks every active track, syncs canonical-table status icons (🔲 → ✅) for issues that closed since last refresh.
2. **`reconcile --all`** — Cross-checks `track/<slug>` GitHub labels against each track's `github.issues` frontmatter list. Adds labeled-but-missing issues, flags listed-but-unlabeled.
3. **`dedupe-tiers`** (report only) — Finds private track copies that a shared twin already replaces.
4. **`milestone-drift`** (report only) — Flags `next_up` entries that are already closed or ranked against their milestone.
5. **`duplicates`** — Title-similarity scan (stdlib `difflib`) across open issues. Prints suggested `gh issue close ... --reason "duplicate of #X"` consolidation commands. With more than one repo configured it is skipped unless you scope the run.

```bash
/work-plan hygiene --repo=myproject --yes   # one repo, apply refresh/reconcile without prompting
```

Run on Fridays before you log off.

## Slotting new issues

You filed a new issue mid-day and want to make sure it's tracked.

```bash
/work-plan slot 4258                  # lists active tracks, you pick one
/work-plan slot 4258 ux-redesign      # skips the prompt
```

The issue is added to that track's `github.issues` list. If it already sits in another active track of the same repo, you are asked whether to move it instead of duplicating it.

Several at once, or cross-track scope that does not change ownership:

```bash
/work-plan batch-slot 4301 4302 4303 api-overhaul --move       # take ownership from wherever they sit
/work-plan batch-slot 4310 4311 ux-redesign --reference        # list them as cross-track scope only
/work-plan move 4258 ux-redesign api-overhaul                  # one issue, source track first
```

`--reference` puts the issues under `github.references`: they show in the track (and the viewer) but do not count toward its status, and the issue stays owned by its real track.

New track for a new body of work:

```bash
/work-plan new-track myproject payments --priority=P1 --milestone=v1.1.0
/work-plan new-track myproject scratch-ideas --private     # force the private notes_root tier
```

## Finding and slotting untracked issues

How much of the backlog is not in any track?

```bash
/work-plan coverage --repo=myproject --list
```

Let the agent propose homes for those issues. This is a two-step flow: the CLI prints a prompt and a batch file, the agent writes its answers, then you apply them.

```bash
/work-plan auto-triage --repo=myproject            # step 1: batch + prompt for the agent
/work-plan auto-triage --repo=myproject --apply    # step 2: slot the accepted answers
/work-plan auto-triage --repo=myproject --heuristic   # no LLM: offline suggestions from milestone, labels, title words
```

The VS Code viewer shows the same answers in a **Suggested** bucket (clear, confident matches) and a **Needs review** bucket, and accepting one passes a fingerprint check, so a track that changed in the meantime is not overwritten. Only issue titles go to the agent, never bodies or code.

Also two-step: `group` (cluster issues into new tracks) and `suggest-priorities` (propose `priority/PN` labels).

## Choosing how next-up is ranked

`handoff --auto-next` and tracks with `next_up_auto: true` rank open, unblocked issues with a preset:

```bash
/work-plan handoff ux-redesign --auto-next                         # suggest top 3, then apply / edit / skip
/work-plan set-next-up ux-redesign --preset=priority-driven        # priority first, ignore milestone bias
/work-plan set-next-up ux-redesign --preset=backlog                # oldest-updated first, then priority
/work-plan set-next-up ux-redesign --order=dependency,priority     # your own criterion list
/work-plan set-next-up ux-redesign --auto=on                       # brief derives the queue live
/work-plan set-next-up ux-redesign --clear                         # back to the global default
```

The default preset is `flow`: milestone, then dependency, then priority, then recency. An issue that is already in progress always floats to the top, and an issue with an open blocker is left out.

Is a hand-kept `next_up` list rotting?

```bash
/work-plan milestone-drift --repo=myproject
```

## Sharing tracks with a team (plan branch)

By default tracks are private. To share them through the repo without touching code branches:

```bash
/work-plan init-repo myproject --github=org/myproject --local=/path/to/clone   # register the clone
/work-plan plan-branch init myproject      # create the plan branch (local only, nothing pushed)
/work-plan push-track ux-redesign          # move a private track to the shared tier and push it
/work-plan plan-branch status myproject    # exists? published? unpushed commits?
/work-plan plan-branch sync myproject      # pick up a teammate's pushed plan (fast-forward only)
```

A push can stop and ask first. On a public repo, or when `origin` does not clearly point at the configured repo, or when the push would also publish other unpushed commits, the command prints JSON like this and changes nothing:

```json
{"needs_confirm": true, "reason": "…", "token": "…", "destination": "org/myproject", "commit_count": 2, "commits": ["…"]}
```

Read the reason, then re-run the same command with `--confirm=<token>`. The token only works for that exact destination, command, track, branch and commit list. To keep a promotion local for now, add `--no-push`; `plan-branch push myproject --dry-run` previews what a push would send.

**Without a plan branch:** if the repo keeps its shared tracks in `.work-plan/` in the normal checkout, move the track's `.md` file into that folder, then commit and push it like any other file. Teammates get it with `git pull`. `push-track` and `plan-branch sync`/`push` need a plan branch.

Taking a track back: `/work-plan unshare-track ux-redesign` (moves it to the private tier; earlier versions stay in the plan branch's history).

## Are my plans still live? (plan-status)

```bash
/work-plan plan-status --repo=myproject
```

Reads every plan/spec doc in the repo and compares the files it promises (`Create:` / `Modify:` / `Test:` lines) with git and the filesystem. Each doc gets a verdict: shipped, partial, dead, manifest-less or foreign. It changes nothing unless you add a flag such as `--stamp`. To link a plan to a track so the viewer shows its badge:

```bash
/work-plan set ux-redesign plan=docs/plans/ux-redesign.md
```

## Checks, diagnostics and undo

```bash
/work-plan doctor              # can this machine run work-plan? is config in step with folders and GitHub?
/work-plan doctor --fix        # repairs only the two safe cases (a confirmed GitHub rename, a stale track slug)
/work-plan auth-status         # is gh installed and signed in?
/work-plan which-repo          # which configured repo is this directory?
```

History and undo for private tracks, kept in a local git repo that is never pushed:

```bash
/work-plan notes-vcs init      # make notes_root its own repo and turn on auto-commit
/work-plan notes-vcs status
/work-plan notes-vcs undo      # revert the last tracked edit
```

What the viewer reads, and GitHub's budget: `export --json` includes a `github_rate_limit` block. If GitHub's GraphQL budget is nearly used up (under 250 left), the export skips every GitHub read and says so, instead of burning the rest of the budget:

```bash
work-plan export --json | jq '.github_rate_limit, .github_fetch_errors'
```

```json
{"remaining": 4120, "limit": 5000, "reset_epoch": 1796000000, "reset_iso": "2026-11-30T00:53:20Z", "skipped": false}
[]
```

`github_fetch_errors` lists repos whose issues could not be fully read (a rate limit, or too many missing numbers). The VS Code viewer reacts to the same fields: it pauses background refreshes until the reset time and keeps the last good issue data on screen.

## Closing a track

Track is done.

```bash
/work-plan close ux-redesign --state=shipped      # or parked / abandoned (--state is required)
/work-plan close ux-redesign --state=parked --note="waiting on the API team"
/work-plan archive-track ux-redesign              # set aside, reversible (unarchive-track brings it back)
```

Shipped and abandoned move the file under `archive/<state>/`. Parked stays in place with `status: parked` in frontmatter so you can resume. `archive-track` is the gentler option: it moves the file into `archive/parked/` and `unarchive-track` restores it.
