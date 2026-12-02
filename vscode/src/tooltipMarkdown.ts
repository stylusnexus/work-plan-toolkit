/**
 * Tooltip markdown builders for the tree views.
 *
 * Tooltips are `MarkdownString`s (with `supportThemeIcons`, never `isTrusted`),
 * but most of what they show comes from outside the extension: issue titles,
 * track names and statuses, cleanup reasons, suggestion rationales, plan
 * checklist text and declared paths. Every such value goes through `mdText`
 * (or `mdCode` where it sits in a code span) so it renders as literal text and
 * can never become a link, an image, HTML, a theme icon or formatting. The
 * extension's own formatting is written here as fixed strings.
 *
 * Theme icons need extra care: VS Code draws `$(name)` AFTER the markdown
 * parser runs, on the parser's HTML output, and skips a match only when a
 * backslash sits directly before it in that output. A plain markdown escape
 * (`\$\(`) is consumed by the parser, so it would still draw the icon.
 *
 * Pure (no `vscode` import) so the escaping is unit-testable.
 */

/**
 * VS Code's theme-icon syntax: `$(name)` or `$(name~modifier)`. Mirrors
 * `iconNameExpression` / `iconModifierExpression` in the workbench.
 */
const ICON_START = /\$\((?=[A-Za-z0-9-]+(?:~[A-Za-z]+)?\))/;
const ICON_OR_PUNCT = new RegExp(`${ICON_START.source}|[!-/:-@[-\`{-~]`, "g");

/**
 * Escape a value so markdown shows it as plain text. CommonMark lets any ASCII
 * punctuation be backslash-escaped, so escaping all of it neutralises links,
 * images, emphasis, code spans, raw HTML, entities, autolinks (`https\:`) and
 * block markers in one rule. A `$(` that would start a theme icon becomes
 * `\\\$\(`: the parser turns that into `\$(`, which VS Code treats as an
 * escaped icon and shows literally. Line breaks collapse to a space so a
 * value can't start a new block.
 */
export function mdText(value: unknown): string {
  return String(value ?? "")
    .replace(/\r\n?|\n/g, " ")
    .replace(ICON_OR_PUNCT, (m) => (m.length === 2 ? "\\\\\\$\\(" : `\\${m}`));
}

/**
 * Wrap a value in a code span. Backslash escapes don't work inside code spans,
 * so the fence is one backtick longer than the longest backtick run in the
 * value. Markdown and HTML inside a code span stay literal, but VS Code still
 * draws theme icons in it and nothing there can escape them, so a value that
 * contains `$(name)` is shown as escaped plain text instead.
 */
export function mdCode(value: unknown): string {
  const text = String(value ?? "").replace(/\r\n?|\n/g, " ");
  if (ICON_START.test(text)) return mdText(text);
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((r) => r.length));
  const fence = "`".repeat(longest + 1);
  const pad = text.startsWith("`") || text.endsWith("`") || text.startsWith(" ") ? " " : "";
  return `${fence}${pad}${text}${pad}${fence}`;
}

export interface TrackTooltipInput {
  name: string;
  status: string;
  open: number;
  referenceOpen: number;
  referenceTotal: number;
  /** Trusted: built by `visibilityTierBadge` from fixed strings. */
  badgeMarkdown: string;
  cleanupCandidate: boolean;
  cleanupReason?: string | null;
  activity: string | null;
  stale: boolean;
  nextUp: readonly (number | string)[];
}

export function trackTooltipMarkdown(t: TrackTooltipInput): string {
  let md = `**${mdText(t.name)}** — ${mdText(t.status)} · ${mdText(t.open)} owned open\n\n`;
  if (t.referenceTotal > 0) {
    md += `${mdText(t.referenceOpen)} of ${mdText(t.referenceTotal)} referenced issues are open — owned by other tracks and excluded from this track’s status and progress.\n\n`;
  }
  md += t.badgeMarkdown;
  if (t.cleanupCandidate) {
    md += `\n\n🧹 Cleanup candidate${t.cleanupReason ? ` — ${mdText(t.cleanupReason)}` : ""}`;
  }
  if (t.activity) {
    const activity = `${t.activity.charAt(0).toUpperCase()}${t.activity.slice(1)}`;
    md += `\n\n🕒 ${mdText(activity)}${t.stale ? " — stale" : ""}`;
  }
  if (t.nextUp.length) {
    md += `\n\n📍 Next up: ${t.nextUp.map((n) => `#${mdText(n)}`).join(", ")}`;
  }
  md += `\n\n_Left-click: open panel · Right-click: actions & refresh_`;
  return md;
}

export interface SuggestedIssueTooltipInput {
  number: number;
  title: string;
  suggestedTrack: string;
  runnerUp?: string;
  confidencePct: number;
  margin: "clear" | "narrow";
  rationale: string;
}

export function suggestedIssueTooltipMarkdown(s: SuggestedIssueTooltipInput): string {
  let md = `**#${mdText(s.number)}** ${mdText(s.title)}\n\n`;
  md += `$(lightbulb) Suggested track: **${mdText(s.suggestedTrack)}**\n\n`;
  if (s.runnerUp) md += `Runner-up: ${mdText(s.runnerUp)}\n\n`;
  md += `Confidence: ${mdText(s.confidencePct)}% · margin: ${s.margin === "clear" ? "clear" : "narrow (needs review)"}\n\n`;
  if (s.rationale) md += `_${mdText(s.rationale)}_`;
  return md;
}

export interface TierDupTooltipInput {
  count: number;
  safeCount: number;
  /** The CLI command to show; contains the repo folder name. */
  cmd: string;
}

export function tierDupTooltipMarkdown(t: TierDupTooltipInput): string {
  const diverged = t.count - t.safeCount;
  return (
    `$(warning) **${mdText(t.count)} track${t.count === 1 ? "" : "s"} ` +
    `exist in both the shared and private tier.**\n\n` +
    `Private copies left behind after a track was promoted to the shared ` +
    `\`.work-plan/\` tier. The CLI uses the shared copy; the private orphan is ignored.\n\n` +
    `- ${mdText(t.safeCount)} safe to remove automatically (private issues ⊆ shared)\n` +
    `- ${mdText(diverged)} diverged — need manual review\n\n` +
    `Resolve from a terminal:\n\n${mdCode(`/work-plan ${t.cmd}`)}\n\n` +
    `(dry-run report; add \`--apply\` to remove the safe ones)`
  );
}

export function unregisteredRepoTooltipMarkdown(slug: string): string {
  return (
    `${mdCode(slug)} has tracks but **no registered local clone**, so the Plans ` +
    `view can't scan its plans. Click to **Add Repo** — register a checkout path ` +
    `and it becomes a scannable repo here.`
  );
}

export interface PlanDocTooltipInput {
  rel: string;
  /** Trusted: from BUCKET_META. */
  icon: string;
  /** Trusted: from BUCKET_META. */
  label: string;
  verdict: string;
  rationale: string;
  checkboxesDone: number;
  checkboxesTotal: number;
  filesPresent: number;
  filesDeclared: number;
  uncheckedItems: readonly string[];
  offtreePaths?: readonly string[];
}

export function planDocTooltipMarkdown(d: PlanDocTooltipInput): string {
  let md = `${mdCode(d.rel)}\n\n`;
  md += `$(${d.icon}) **${d.label}** · _${mdText(d.verdict)}_ — ${mdText(d.rationale)}\n\n`;
  md +=
    `Phases ${mdText(d.checkboxesDone)}/${mdText(d.checkboxesTotal)} · ` +
    `Files ${mdText(d.filesPresent)}/${mdText(d.filesDeclared)}`;
  if (d.uncheckedItems.length > 0) {
    md += `\n\n**Unchecked:**\n`;
    for (const u of d.uncheckedItems) md += `- ${mdText(u)}\n`;
  }
  if (d.offtreePaths && d.offtreePaths.length > 0) {
    md += `\n\n**⚠ Off-tree declared paths** (resolve outside this repo):\n`;
    for (const p of d.offtreePaths) md += `- ${mdCode(p)}\n`;
  }
  return md;
}
