/**
 * Pure HTML detail-panel renderer for a single work-plan Track.
 *
 * No vscode imports. All user-supplied text is HTML-escaped.
 */

import type { Track, Issue, TrackPlan, IssueDep } from "../model.ts";
import { blockerIssue, trackKeyFromParts, trackRepoQualifier } from "../model.ts";
import { describeActivity, lastActivityRaw } from "../recency.ts";
import { safeInt } from "./safeInt.ts";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/** Maximum issues to show in the detail panel before collapsing the rest. */
export const DETAIL_ISSUE_CAP = 50;

// ---------------------------------------------------------------------------
// Public surface
// ---------------------------------------------------------------------------

/**
 * Renders the inner HTML for the track detail panel.
 *
 * When the track's issues span multiple distinct milestone groups the table
 * includes milestone band rows between groups.  The first group (active
 * milestone) is expanded by default; future-milestone and no-milestone
 * groups start collapsed.  A single-group track renders flat — no bands,
 * same behaviour as before #101.
 *
 * @param track - The track to render.
 * @param opts  - Optional rendering flags.
 * @param opts.showNextUpPreset - When true (and `track.next_up_preset` is set),
 *   render a "Next-up order:" meta row below the next-up steps (#326).
 * @returns     HTML string (safe to set as innerHTML — all text is escaped).
 */
export function renderDetail(track: Track, opts?: { showNextUpPreset?: boolean; now?: number }): string {
  const parts: string[] = [];

  // -------------------------------------------------------------------------
  // Rollup line
  // -------------------------------------------------------------------------

  parts.push(
    `<p class="rollup"><b>Owned issues:</b> ${safeInt(track.rollup.open)} open · ${safeInt(track.rollup.closed)} closed</p>`,
  );
  const referenceRollup = track.reference_rollup;
  const referenceTotal = (referenceRollup?.open ?? 0) + (referenceRollup?.closed ?? 0);
  if (referenceTotal > 0) {
    parts.push(
      `<p class="rollup"><b>Referenced scope:</b> ${safeInt(referenceRollup!.open)} open · ${safeInt(referenceRollup!.closed)} closed</p>`,
    );
  }

  // Last activity (#428), when the track carries a usable timestamp. The age is
  // computed here from `opts.now` (the caller's clock), never baked into the export.
  const activity = describeActivity(track, opts?.now ?? Date.now());
  if (activity) {
    const detail = lastActivityRaw(track) ?? "";
    parts.push(
      `<p class="rollup"><b>Activity:</b> ${esc(activity)}` +
      `${detail ? ` (${esc(detail)})` : ""}</p>`,
    );
  }

  // Closed/total progress bar (#220) — a redundant visual of the rollup text
  // above (which is the WCAG 1.4.1 label), with role=progressbar for AT. Tokens
  // are theme-guaranteed to contrast (a11y audit). Omitted for an empty track.
  const ptotal = track.rollup.open + track.rollup.closed;
  if (ptotal > 0) {
    const pct = Math.round((track.rollup.closed / ptotal) * 100);
    parts.push(
      `<div class="progress" role="progressbar" aria-valuemin="0" ` +
      `aria-valuemax="${safeInt(ptotal)}" aria-valuenow="${safeInt(track.rollup.closed)}" ` +
      `aria-label="${safeInt(track.rollup.closed)} of ${safeInt(ptotal)} owned issues closed (${safeInt(pct)}%)">` +
      `<div class="progress-fill" style="width:${safeInt(pct)}%"></div></div>`,
    );
  }

  // -------------------------------------------------------------------------
  // Issues table (with milestone bands when multiple groups exist)
  // -------------------------------------------------------------------------

  const groups = groupByMilestone(track.issues, track.milestone_alignment);

  // Filtering, sorting and the row limit run in the page (#598), so every row is
  // rendered here, inside its own group.
  parts.push(
    '<div id="work-plan-table-summary"><span id="work-plan-summary-text"></span> ' +
    '<button type="button" id="work-plan-clear-filters" class="open-file-btn" hidden>Clear filters</button></div>' +
    '<div id="work-plan-table-status" class="sr-only" role="status"></div>',
  );
  parts.push('<div class="table-scroll" tabindex="0" role="region" aria-label="Owned issues">');
  parts.push('<table class="issues" id="work-plan-issues">');
  parts.push(`<caption class="sr-only">Owned issues in ${esc(track.name)}</caption>`);
  parts.push(
    '<thead><tr>' +
      renderHeading("num", "Num", false) +
      renderHeading("title", "Title", true) +
      renderHeading("state", "State", true) +
      renderHeading("assignee", "Assignee", true) +
      '<th scope="col"><span class="sr-only">Actions</span></th>' +
      '</tr></thead>',
  );

  if (groups.length <= 1) {
    // Flat table — single milestone group (or all null).
    parts.push('<tbody data-group="0">');
    for (const issue of track.issues) parts.push(renderIssueRow(track, issue));
    parts.push("</tbody>");
  } else {
    // Milestone bands.
    groups.forEach(([label, issues], index) => {
      const heading = label ? esc(label) : "No milestone";
      const count = String(issues.length);
      const collapsedClass = index === 0 ? "" : " collapsed";
      const expanded = index === 0 ? "true" : "false";
      // The caret + name + count is ONE collapse button (the dominant "click a
      // section header to collapse" expectation, #248). Filtering the whole view
      // by this milestone is a separate, explicit control to its right — only for
      // real milestones (the "No milestone" group has no lens). Both are real
      // <button>s (keyboard-operable, #244). The toggle is named by its content,
      // so the count is read out (#598).
      const filterBtn = label
        ? ` <button class="milestone-filter-btn" data-milestone="${esc(label)}"` +
          ` title="Filter the view to ${heading}" aria-label="Filter the view to ${heading}">filter</button>`
        : "";
      parts.push(`<tbody class="milestone-band${collapsedClass}" data-group="${index}">`);
      parts.push(
        `<tr class="milestone-band-header"><th colspan="5" scope="colgroup">` +
          `<button class="milestone-toggle-btn" aria-expanded="${expanded}">` +
          `<span class="milestone-toggle" aria-hidden="true">▸</span> <b>${heading}</b> <span class="milestone-count">(${count})</span>` +
          `</button>` +
          filterBtn +
          `</th></tr>`,
      );
      for (const issue of issues) parts.push(renderIssueRow(track, issue));
      parts.push("</tbody>");
    });
  }
  parts.push(renderCapToggle(5));

  parts.push("</table>");
  parts.push("</div>");
  const noIssues = track.issues.length === 0;
  parts.push(
    `<div id="work-plan-table-empty"${noIssues ? "" : " hidden"}>` +
    `<span id="work-plan-empty-text">${noIssues ? "No owned issues" : ""}</span> ` +
    '<button type="button" id="work-plan-both-states" class="open-file-btn" hidden>Show both states</button></div>',
  );

  if (referenceTotal > 0) {
    const allReferences = track.references ?? [];
    parts.push(`<h3>Referenced issues (${safeInt(referenceTotal)})</h3>`);
    parts.push('<p>Owned by other tracks; shown for coordination and excluded from this track’s status and progress.</p>');
    parts.push('<div id="work-plan-refs-note" class="rollup" hidden></div>');
    parts.push('<table class="issues" id="work-plan-refs">');
    parts.push(`<caption class="sr-only">Referenced issues in ${esc(track.name)}</caption>`);
    parts.push('<thead><tr><th scope="col">Num</th><th scope="col">Title</th><th scope="col">State</th><th scope="col">Assignee</th></tr></thead>');
    parts.push('<tbody data-group="0">');
    for (const issue of allReferences) parts.push(renderReferenceRow(track, issue));
    parts.push("</tbody>");
    // References table has 4 columns (no Actions column), so the toggle's
    // colspan must match (#458).
    parts.push(renderCapToggle(4));
    parts.push('</table>');
  }

  // -------------------------------------------------------------------------
  // Blocker chips
  // -------------------------------------------------------------------------

  parts.push('<div class="blockers"><b>Blockers:</b> ');

  if (track.blockers.length === 0) {
    parts.push("None.");
  } else {
    const chips = track.blockers.map(b => {
      const num = blockerIssue(b);
      if (num === null) {
        // Free-text blocker — render the prose, escaped (it was previously
        // spliced in raw as `#${b}`, garbling the chip and injecting HTML).
        return `<span class="chip">⛔ ${esc(String(b))}</span>`;
      }
      const title = lookupTitle(track, num);
      const label = title !== "" ? `#${safeInt(num)} ${esc(title)}` : `#${safeInt(num)}`;
      return `<span class="chip">⛔ ${label}</span>`;
    });
    parts.push(chips.join(" "));
  }

  parts.push("</div>");

  // -------------------------------------------------------------------------
  // Depends on (cross-track dependencies, #102)
  // -------------------------------------------------------------------------

  parts.push('<div class="depends-on"><b>Depends on:</b> ');

  if (track.depends_on.length === 0) {
    parts.push("None.");
  } else {
    const qualifier = trackRepoQualifier(track);
    const depChips = track.depends_on.map(name => {
      // A hand-crafted/legacy payload can still have no repo despite the schema
      // type. Keep its unique-name navigation alive instead of throwing while
      // canonical exports always take the qualified path.
      if (!qualifier) {
        return `<button type="button" class="depends-chip" data-track="${esc(name)}">${esc(name)}</button>`;
      }
      const key = trackKeyFromParts(qualifier, name);
      return `<button type="button" class="depends-chip" data-track-key="${esc(key)}">${esc(name)}</button>`;
    });
    parts.push(depChips.join(" "));
  }

  parts.push("</div>");

  // -------------------------------------------------------------------------
  // Plan link + execution badge (#285)
  // -------------------------------------------------------------------------

  parts.push(renderPlanSection(track.plan));

  // -------------------------------------------------------------------------
  // Next-up steps
  // -------------------------------------------------------------------------

  parts.push(
    '<div class="next-up"><b>Next up:</b> ' +
    `<button id="work-plan-set-next" class="open-file-btn" ` +
    `title="Set which issues are next up for this track" ` +
    `aria-label="Set which issues are next up for this track">Set Next-Up</button>`,
  );

  if (track.next_up.length === 0) {
    parts.push("empty");
  } else {
    const steps = track.next_up.map(n => {
      const title = lookupTitle(track, n);
      const num = esc(String(n));
      const label = title !== "" ? `#${num} ${esc(title)}` : `#${num}`;
      return `<span class="step">${label}</span>`;
    });
    parts.push(steps.join(" → "));
  }

  parts.push("</div>");

  // -------------------------------------------------------------------------
  // Next-up ordering preset (#326)
  // -------------------------------------------------------------------------

  if (opts?.showNextUpPreset && track.next_up_preset) {
    const autoSuffix = track.next_up_auto ? " · auto" : "";
    parts.push(
      `<div class="next-up-preset"><b>Next-up order:</b> ${esc(track.next_up_preset)}${autoSuffix}</div>`,
    );
  }

  return parts.join("\n");
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Renders the "Plan:" row from the track's declared plan link (#285).
 *
 * - No link → "None linked."
 * - Declared but unresolved → the path + a quiet "not found" note (no open
 *   affordance — there's nothing to open).
 * - Resolved → a clickable button (posts `openPlan`) carrying the execution
 *   badge: glyph + verdict + files/phases, with lie-gap / ✋ confirmed markers.
 *
 * Exported for direct unit testing.
 */
export function renderPlanSection(plan: Track["plan"]): string {
  if (!plan) {
    return '<div class="plan"><b>Plan:</b> None linked.</div>';
  }
  const file = plan.rel.split("/").pop() ?? plan.rel;
  if (!plan.resolved) {
    return (
      '<div class="plan"><b>Plan:</b> ' +
      `<span class="plan-unresolved" title="${esc(plan.rel)}">${esc(file)} ` +
      "— not found (no local clone or file missing)</span></div>"
    );
  }
  return (
    '<div class="plan"><b>Plan:</b> ' +
    `<button type="button" class="plan-open" title="Open ${esc(plan.rel)}">` +
    `${planBadgeLabel(plan)} — ${esc(file)}</button></div>`
  );
}

/** Compact badge label for a resolved plan: "✅ shipped · 9/9 files · 0/24 phases". */
function planBadgeLabel(plan: TrackPlan): string {
  const glyph = plan.glyph ? `${esc(plan.glyph)} ` : "";
  const bits = [`${glyph}${esc(plan.verdict ?? "")}`.trim()];
  if (typeof plan.files_present === "number" && typeof plan.files_declared === "number") {
    bits.push(`${safeInt(plan.files_present)}/${safeInt(plan.files_declared)} files`);
  }
  if (typeof plan.checkboxes_done === "number" && typeof plan.checkboxes_total === "number") {
    bits.push(`${safeInt(plan.checkboxes_done)}/${safeInt(plan.checkboxes_total)} phases`);
  }
  if (plan.override) bits.push("✋ confirmed");
  else if (plan.lie_gap) bits.push("⚠ lie-gap");
  if (plan.stalled) bits.push("stalled");
  return bits.join(" · ");
}

/** Renders a single <tr> for an issue, with a Move button, and an optional
 *  sibling dep-detail-row for blocked_by/blocking edges (#257 B3). */
function renderIssueRow(track: Track, issue: Issue): string {
  const numCell = track.repo
    ? `<td class="num"><a href="https://github.com/${esc(track.repo)}/issues/${safeInt(issue.number)}" data-repo="${esc(track.repo)}" data-issue="${safeInt(issue.number)}">#${safeInt(issue.number)}</a></td>`
    : `<td class="num">#${safeInt(issue.number)}</td>`;
  // Move + Close-on-GitHub + in-progress toggle actions (#305, #271). Close and
  // toggle show only for tracked issues in a repo'd track. Close additionally
  // requires the issue to be open (nothing to close on a closed issue).
  const closeBtn = track.repo && issue.state === "open"
    ? ` <button class="close-issue-btn" data-close="${safeInt(issue.number)}" title="Close #${safeInt(issue.number)} on GitHub" aria-label="Close issue #${safeInt(issue.number)} on GitHub">✕</button>`
    : "";
  // Toggle is shown for any tracked issue in a repo'd track (open or closed),
  // since a closed issue can still carry the in-progress label. data-clear drives
  // which direction the CLI call takes: "1" removes the label, "0" adds it.
  // NOTE: the toggle controls the LABEL, so it uses in_progress_label (label
  // presence only) — NOT in_progress (the union of hot-branch OR label). An
  // issue hot-branch-only (no label) correctly shows "Mark", not "Clear".
  const inProgBtn = track.repo
    ? ` <button class="inprogress-btn" data-inprogress="${safeInt(issue.number)}" data-clear="${issue.in_progress_label ? "1" : "0"}" title="${issue.in_progress_label ? "Clear" : "Mark"} in-progress" aria-label="${issue.in_progress_label ? "Clear" : "Mark"} issue #${safeInt(issue.number)} in-progress">▶</button>`
    : "";
  const moveBtn = track.repo
    ? `<td class="move-col"><button class="move-btn" data-move="${safeInt(issue.number)}" title="Move to another track" aria-label="Move issue #${safeInt(issue.number)} to another track">↗</button>${closeBtn}${inProgBtn}</td>`
    : `<td class="move-col"></td>`;
  const inProgressPill = issue.in_progress
    ? ` <span class="pill in-progress" title="In progress (hot branch or work-plan:in-progress label)">in-progress</span>`
    : "";

  // Dep disclosure button (#257 B3): deduped blocked_by + all blocking.
  // Same-repo blocked_by numbers already in track.blockers are skipped — the
  // manual ⛔ chip already owns them. Cross-repo deps with the same number keep.
  // Resolve blockers to issue numbers first: a string-form ref ("#5548") would
  // never `===` the numeric dep.number, so a raw `.includes` would double-render.
  const blockerNums = new Set(
    track.blockers.map(blockerIssue).filter((n): n is number => n !== null),
  );
  const dedupedBlockedBy = (issue.blocked_by ?? []).filter(dep =>
    !(dep.repo === track.repo && blockerNums.has(dep.number)),
  );
  const blockingDeps = issue.blocking ?? [];
  const hasDepEdges = dedupedBlockedBy.length > 0 || blockingDeps.length > 0;

  const depToggleBtn = hasDepEdges
    ? ` <button class="dep-toggle-btn" data-depissue="${safeInt(issue.number)}" aria-expanded="false"` +
      ` aria-label="Show issue dependencies for #${safeInt(issue.number)}">⛓</button>`
    : "";

  const depDetailRow = hasDepEdges
    ? renderDepDetailRow(track, issue.number, dedupedBlockedBy, blockingDeps)
    : "";

  return (
    `<tr ${rowData(issue)}>` +
    numCell +
    `<td>${esc(issue.title)}${depToggleBtn}</td>` +
    `<td><span class="pill ${esc(issue.state)}">${esc(issue.state)}</span>${inProgressPill}</td>` +
    `<td class="who">${esc(issue.assignee)}</td>` +
    moveBtn +
    `</tr>` +
    depDetailRow
  );
}

/** Read-only row for an issue owned by a different track. */
function renderReferenceRow(track: Track, issue: Issue): string {
  const numCell = track.repo
    ? `<td class="num"><a href="https://github.com/${esc(track.repo)}/issues/${safeInt(issue.number)}" data-repo="${esc(track.repo)}" data-issue="${safeInt(issue.number)}">#${safeInt(issue.number)}</a></td>`
    : `<td class="num">#${safeInt(issue.number)}</td>`;
  return `<tr ${rowData(issue)}>${numCell}<td>${esc(issue.title)}</td><td><span class="pill ${esc(issue.state)}">${esc(issue.state)}</span></td><td class="who">${esc(issue.assignee)}</td></tr>`;
}

/** Renders the hidden dep-detail sub-row carrying the dep chips (#257 B3). */
function renderDepDetailRow(
  track: Track,
  issueNumber: number,
  blockedBy: IssueDep[],
  blocking: IssueDep[],
): string {
  const chips: string[] = [];

  if (blockedBy.length > 0) {
    const links = blockedBy.map(dep => renderDepLink(track, dep)).join(" ");
    chips.push(
      `<span class="dep-chip dep-chip--blockedby">` +
      `<span aria-hidden="true">⊘</span>` +
      `<span class="sr-only">blocked by </span>` +
      links +
      `</span>`,
    );
  }

  if (blocking.length > 0) {
    const links = blocking.map(dep => renderDepLink(track, dep)).join(" ");
    chips.push(
      `<span class="dep-chip dep-chip--blocking">` +
      `<span aria-hidden="true">⇒</span>` +
      `<span class="sr-only">blocking </span>` +
      links +
      `</span>`,
    );
  }

  return (
    `<tr class="dep-detail-row" data-depissue="${safeInt(issueNumber)}" hidden>` +
    `<td colspan="5">${chips.join(" ")}</td>` +
    `</tr>`
  );
}

/** Renders a single dep link: same-repo → "#N title"; cross-repo → "owner/repo#N". */
function renderDepLink(track: Track, dep: IssueDep): string {
  const label = dep.repo === track.repo
    ? `#${safeInt(dep.number)}${dep.title ? " " + esc(dep.title) : ""}`
    : `${esc(dep.repo)}#${safeInt(dep.number)}`;
  return `<a href="https://github.com/${esc(dep.repo)}/issues/${safeInt(dep.number)}" data-repo="${esc(dep.repo)}" data-issue="${safeInt(dep.number)}">${label}</a>`;
}

/**
 * The table's single "Show all" disclosure (#169, #598). Hidden until the page
 * script finds more matching rows than the limit; the script writes its label.
 */
function renderCapToggle(colspan: number): string {
  return (
    `<tbody class="issue-cap-band" hidden>` +
    `<tr class="issue-cap-row"><td colspan="${colspan}">` +
    `<button type="button" class="issue-cap-toggle" aria-expanded="false">` +
    `<span class="issue-cap-marker" aria-hidden="true">▸</span> <span class="issue-cap-label">Show all</span>` +
    `</button></td></tr></tbody>`
  );
}

/** A column heading with its sort button and, when filterable, its filter button (#598). */
function renderHeading(col: string, label: string, filterable: boolean): string {
  const filter = filterable
    ? `<button type="button" class="th-filter" data-col="${col}" aria-label="Filter by ${label}" aria-haspopup="dialog" aria-expanded="false"><span class="th-glyph" aria-hidden="true">▾</span></button>`
    : "";
  return `<th scope="col"><button type="button" class="th-sort" data-col="${col}" aria-label="Sort by ${label}">${label} <span class="th-arrow" aria-hidden="true">↕</span></button>${filter}</th>`;
}

/** The values the page script filters and sorts on. */
function rowData(issue: Issue): string {
  const logins = issue.assignee === "—" ? "" : issue.assignee.split(",").map(a => a.trim()).filter(Boolean).join(" ");
  return `class="issue-row" data-num="${safeInt(issue.number)}" data-title="${esc(issue.title)}" data-state="${esc(issue.state)}"` +
    ` data-wip="${issue.in_progress ? "1" : "0"}" data-assignees="${esc(logins)}"`;
}

/**
 * Escapes HTML special characters in a string.
 * Handles & < > " ' — sufficient for attribute values and text nodes.
 */
function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Looks up an issue title from the track's issues[] by number.
 * Returns empty string if not found.
 */
function lookupTitle(track: Track, num: number): string {
  const issue = track.issues.find(i => i.number === num);
  return issue !== undefined ? issue.title : "";
}

/**
 * Groups issues by milestone in the canonical sort order.
 *
 * Returns [(label, [Issue, ...]), ...] where label is the compact milestone
 * string (as from short_milestone) or null for the no-milestone group.
 *
 * Mirrors the Python `milestone_sort_key` (lib/export_model.py): the track's
 * active milestone (`milestone_alignment`) comes first, then other non-null
 * milestones grouped by label, then the no-milestone group last; ties broken
 * by issue number. This is THE shared ordering — both surfaces derive from the
 * same rule so they cannot drift. The input issues array is NOT mutated.
 *
 * Graceful fallback: if all issues share the same milestone (or all lack
 * one), returns a single-group result — callers can use this to skip
 * rendering section headings.
 */
function groupByMilestone(
  issues: Issue[],
  milestoneAlignment: string | null = null,
): [string | null, Issue[]][] {
  if (issues.length === 0) return [];

  // Tier mirrors milestone_sort_key: 0 = active milestone, 1 = other non-null
  // milestone, 2 = no milestone. Lower tier sorts first.
  const tier = (ms: string | null): number => {
    if (ms === null || ms === "") return 2;
    if (ms === milestoneAlignment) return 0;
    return 1;
  };

  const sorted = [...issues].sort((a, b) => {
    const msA = a.milestone ?? null;
    const msB = b.milestone ?? null;
    const tierA = tier(msA);
    const tierB = tier(msB);
    if (tierA !== tierB) return tierA - tierB;
    // Same tier: within tier 1, order distinct labels lexicographically so
    // groups are stable; within any tier, ties break by issue number.
    if (tierA === 1 && msA !== msB) {
      return (msA as string).localeCompare(msB as string);
    }
    return a.number - b.number;
  });

  const groups: [string | null, Issue[]][] = [];
  let currentLabel: string | null = undefined as unknown as null;
  let currentGroup: Issue[] = [];
  for (const issue of sorted) {
    const label = issue.milestone ?? null;
    if (label !== currentLabel) {
      if (currentGroup.length > 0) {
        groups.push([currentLabel, currentGroup]);
      }
      currentLabel = label;
      currentGroup = [issue];
    } else {
      currentGroup.push(issue);
    }
  }
  if (currentGroup.length > 0) {
    groups.push([currentLabel, currentGroup]);
  }
  return groups;
}
