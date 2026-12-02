# Security Policy

For user-facing data-handling guarantees (no credentials stored, no telemetry, what AI subcommands send to Claude, etc.), see the **[Security & data handling](./README.md#security--data-handling)** section in the README. This document covers vulnerability reporting, threat model, and advisory history for security researchers and contributors.

## Reporting a vulnerability

If you discover a security issue, please **open a [private security advisory](https://github.com/stylusnexus/work-plan-toolkit/security/advisories/new)** via the repo's Security tab. Do not file a public issue with exploit details.

Include in the report:
- Affected file(s) and line numbers, or a minimal reproduction.
- Impact (what an attacker gains, who the attacker has to be, what they have to control).
- Suggested fix, if you have one.

There is no bug bounty. Reports will be acknowledged within ~7 days; fixes typically ship within ~14 days for HIGH-severity findings.

## Threat model

The toolkit is a local CLI for a single user on a single workstation. The trust boundary is the user's UID.

**In scope:**
- Subprocess argument injection / shell injection in calls to `gh`, `git`, `yq`.
- Path traversal in user-supplied or batch-file-supplied paths under `notes_root/` and `~/.claude/work-plan/`.
- `plan-status` reads, and with its action flags writes, plan/spec docs **inside the repo it is pointed at** (`--repo=<key>` resolved from config, or cwd). All writes are confined to docs discovered under that repo root and are opt-in:
  - `--stamp` rewrites an idempotent status block in discovered plan docs.
  - `--archive` `git mv`s dead plans within the repo; source/dest are repo-relative (`discover_docs` + a pure path join), so a declared path cannot redirect a move outside the tree.
  - `--issues` opens GitHub issues via list-form `gh issue create` (no shell); the repo slug is config-sourced and titles/bodies are positional args, so plan content cannot inject `gh` flags or shell commands.
  - `--llm` is a two-step pass mirroring `suggest-priorities`: batch + answers live in `~/.claude/work-plan/cache/` (mode 0700), and `--apply` validates provenance — it rejects a batch whose `repo_root` differs from the current repo and any answer whose `rel` was not in the prepared batch, so an attacker-planted answers file cannot inject a write path.
  - File paths declared inside a plan flow to `git log` only after a `--` pathspec separator and via list-form `subprocess`, so a hostile path in a plan doc cannot inject `git` flags or shell commands.
- **Viewer-driven frontmatter writes** (`plan-confirm`/`plan-ack`/`plan-baseline`, #286) write exactly one key (`verdict_override`/`acknowledged`/`verdict_baseline`) into a plan doc's YAML frontmatter — never the body/checkboxes/manifest — through the shared `lib/plan_fm` path. The target `rel` is resolved by `resolve_doc_path`, which requires a real file resolving **under the repo root** (an absolute path, a `../`-escape, or an in-repo symlink whose target is outside is rejected), and a write to a public repo is held behind the `needs_confirm` token (fails CLOSED on unknown visibility). `frontmatter.write_file` additionally refuses to write through a symlink.
- **`close-issue`** (#305) is a GitHub-mutating call (`gh issue close`). The issue number is coerced via `str(int(...))`, the repo is validated `owner/name` before any `gh` call, the close reason is whitelisted to `{completed, not_planned}`, and args are list-form (no shell) — so neither a hostile number, repo, nor comment can inject `gh` flags or shell commands. The VS Code viewer gates every close behind a mandatory confirm modal.
- **`push-track`** (#306) writes a track file into the repo's shared `.work-plan/` worktree and `git push`es the plan branch. The destination is a repo-relative path inside the ensured worktree (no traversal); the private copy is removed only **after** the shared copy is written (no data-loss window); and the push is held behind the `needs_confirm` token on a public repo (the world-visible exposure), firing before any mutation. The check is bound to the verified push destination (`origin`'s push URL, not the configured slug); a destination that cannot be verified as the configured repo, or other unpushed commits on the plan branch, require explicit approval of that exact destination and commit list, and only the command's own commit is pushed. `unshare-track` follows the same rules.
- Cross-UID attacks: another local user (or a same-UID malicious process) planting state files the toolkit reads back. The cache directory at `~/.claude/work-plan/cache/` is mode 0700, and batch state files have validated provenance fields.
- YAML / markdown frontmatter parsing edge cases routed through `yq`. Config-write expressions pass user values to `yq` as opaque `strenv()`/`env()` data, never interpolated into the expression, so a value containing `"` or yq operators cannot break out.
- Frontmatter-supplied git revisions (`github.branches`) are rejected if dash-led and passed to `git` only in list form, so a hostile branch name cannot inject a `git` option (e.g. `--output=`).
- **The VS Code extension** (`vscode/`) spawns the CLI as a subprocess. `workPlan.cliPath` is **machine-scoped** — a workspace `.vscode/settings.json` cannot redirect the spawned executable — the extension declares `untrustedWorkspaces: { supported: false }` and does not spawn in an untrusted workspace, and GitHub-derived positionals are passed after a `--` end-of-options separator.
- **Least-privilege agent tool access** (#415). The `work-plan` and `repo-activity-summary` skills declare `allowed-tools` frontmatter, so Claude Code grants each a scoped allowlist — `work-plan`: `Bash(work-plan:*)`, `Bash(python3:*)`, `Write`; `repo-activity-summary`: `Bash(gh:*)` — instead of unrestricted Bash. This narrows the blast radius of a prompt-injection or a misfiring agent step to the toolkit's own entrypoints, defense-in-depth atop the list-argv discipline above.
- **Untrusted issue text in AI prompts.** `group`, `suggest-priorities`, `auto-triage` and the extension's *Suggest Tracks* build prompts from GitHub issue titles, labels and milestones, which anyone who can open an issue controls. Nothing runs from them directly: the CLI only prints the prompt, the extension pre-fills Claude Code (or copies it to the clipboard) and waits for you to review and send it, and each two-step `--apply` treats the answers file as untrusted. All three require the batch's repo to be one in your config. `auto-triage` also flags a batch-id mismatch, skips track slugs that match no existing track, writes only issue numbers that were in the prepared batch, integer-coerces numbers and skips malformed entries. `group` sanitises each track slug to `[a-z0-9-]` before building a file path. `suggest-priorities --apply` accepts only `P0`-`P3` and integer issue numbers, rejects boolean and fractional answer numbers, and skips answers whose numbers are not in the prepared batch. A hostile title can therefore at worst steer a suggestion you still have to apply, not write to disk or call `gh` on its own. `plan-status --llm` sends the first 1,500 characters of plan docs the same way. See the README's data-handling section for exactly what each command sends.
- **`doctor --fix` and config rewrites** go through `lib/config.write_repo_field`, which passes values to `yq` as `env()` data. The repo key is the one part interpolated into the expression, so it is accepted only if it matches `^[a-z][a-z0-9-]*$`; `doctor` marks any other key unfixable and `init-repo` rejects it. A scalar-shorthand entry (`key: org/repo`) is migrated to mapping form in the same call.
- **`notes-vcs`** makes `notes_root` a local git repo and auto-commits track edits so they are undoable (`notes-vcs undo`). It only ever commits into a repo it created (a marker file), never adopts an arbitrary existing repo, and refuses to enable on one that has a git remote, so the private tier is never pushable. **`plan-branch push`** is the one command that publishes track files: it pushes the shared plan branch, and on a public repo (or one whose visibility is unknown, which fails closed) it is held behind the `needs_confirm` token before any mutation. The visibility check and token are bound to the verified push destination, and a destination that cannot be verified as the configured repo needs explicit approval of that exact URL.
- **VS Code extension process spawns.** Besides the CLI, the extension opens one terminal and sends it the fixed string `gh auth login` (the *GitHub Sign-in* action); no repo, issue or settings value is ever interpolated into a terminal command.

**Out of scope:**
- Attackers who already control the user's shell, install path, or `gh` auth token. The toolkit is downstream of those trust roots.
- Network-level attacks against `gh` itself (it has its own threat model).
- Supply-chain attacks against Python, `gh`, `git`, or `yq` binaries.
- Denial of service / resource exhaustion (the toolkit runs interactively under user control). As hardening, every `gh`/`git` subprocess is bounded by a timeout, so a hung network call or pathological repo can't stall the CLI — or the VS Code extension that spawns it — indefinitely.

## Supported versions

`main` is the only supported branch. There is no LTS series. Fixes ship to `main` and re-installing via `./install.sh` or `.\install.ps1` picks them up.

## Past advisories

| Date | Severity | Summary | Fix |
|---|---|---|---|
| 2026-04-29 | HIGH | Path traversal in `group._apply()` via attacker-planted batch file | [#19](https://github.com/stylusnexus/work-plan-toolkit/pull/19) (closed [#18](https://github.com/stylusnexus/work-plan-toolkit/issues/18)) |
| 2026-04-29 | MEDIUM | `/tmp/` symlink-following allowed cross-UID file overwrite | [#19](https://github.com/stylusnexus/work-plan-toolkit/pull/19) |
| 2026-04-29 | MEDIUM | Unvalidated `repo` from batch file flowed to `gh issue edit` | [#19](https://github.com/stylusnexus/work-plan-toolkit/pull/19) |
| 2026-06-10 | HIGH | yq expression injection in `set-notes-root`: a path containing `"` broke out of the yq string and rewrote arbitrary `config.yml` keys | [#199](https://github.com/stylusnexus/work-plan-toolkit/pull/199) (closed [#191](https://github.com/stylusnexus/work-plan-toolkit/issues/191)) |
| 2026-06-10 | HIGH | git option injection via dash-led `github.branches` frontmatter → arbitrary file overwrite (`git log --output=`) | [#199](https://github.com/stylusnexus/work-plan-toolkit/pull/199) (closed [#192](https://github.com/stylusnexus/work-plan-toolkit/issues/192)) |
| 2026-06-10 | HIGH | VS Code extension: workspace-overridable `workPlan.cliPath` spawned on activation + no Workspace Trust declaration → code execution on opening a malicious workspace | [#198](https://github.com/stylusnexus/work-plan-toolkit/pull/198) (closed [#193](https://github.com/stylusnexus/work-plan-toolkit/issues/193)) |
| 2026-06-10 | MEDIUM | Argument injection via `--`-prefixed track names (no `--` end-of-options separator before positionals) | [#198](https://github.com/stylusnexus/work-plan-toolkit/pull/198) / [#199](https://github.com/stylusnexus/work-plan-toolkit/pull/199) (closed [#194](https://github.com/stylusnexus/work-plan-toolkit/issues/194)) |
| 2026-06-10 | LOW | Filesystem hardening: `init` write-containment, `new-track` folder validation, symlink-write guard | [#199](https://github.com/stylusnexus/work-plan-toolkit/pull/199) (closed [#195](https://github.com/stylusnexus/work-plan-toolkit/issues/195)) |
| 2026-06-10 | LOW | Subprocess hardening: `gh`/`git` timeouts, centralized repo-slug validation, yq `strenv()`/`env()`, answers int-coercion | [#199](https://github.com/stylusnexus/work-plan-toolkit/pull/199) (closed [#196](https://github.com/stylusnexus/work-plan-toolkit/issues/196)) |
| 2026-06-10 | LOW | VS Code webview/extension hardening: move handler routed through the confirm modal, Mermaid label newline neutralization, escaper/CSP nits | [#198](https://github.com/stylusnexus/work-plan-toolkit/pull/198) (closed [#197](https://github.com/stylusnexus/work-plan-toolkit/issues/197)) |

All three 2026-04-29 findings shared a common root cause (predictable `/tmp/` paths used as inter-invocation state for the two-step AI subcommands). The fix moved state to `~/.claude/work-plan/cache/` (mode 0700) and added validation on user-controlled fields read back from the batch.

The 2026-06-10 batch came from a full security review of the CLI and the VS Code extension. The two HIGH injection findings (#191, #192) were reproduced end-to-end before fixing; the extension RCE (#193) was a configuration-hardening fix (machine-scoped `cliPath` + Workspace Trust). The list-argv discipline throughout the CLI meant no classic shell-injection existed — the real classes were yq-expression injection, git-option injection, and the extension's process-spawn trust boundary.
