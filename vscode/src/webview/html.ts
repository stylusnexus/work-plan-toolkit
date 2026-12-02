/**
 * Pure HTML/CSP builder for the Work Plan webview.
 *
 * NO vscode imports — this module is 100% testable offline.
 * All content embedding relies on caller-supplied escaped strings:
 *   - graphDef is entity-safe (from toMermaid)
 *   - detailHtml is HTML-escaped (from renderDetail)
 */

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

import type { GraphMode } from "./messages.ts";
import { buildFlowText } from "./flowCopy.ts";
import { NO_MILESTONE, UNASSIGNED } from "./criticalPathRender.ts";
import type { IssueStates } from "./stateFilter.ts";
import { DETAIL_ISSUE_CAP } from "./detail.ts";
import { computeTableView } from "./tableView.ts";
import { setupIssueTable } from "./tableController.ts";
import type { Rollup, RollupRow } from "./rollup.ts";
import { safeInt } from "./safeInt.ts";

/** Critical-path view state and pre-built (unescaped) strings from the host. */
export interface CriticalViewOptions {
  trackFilter: string | null;
  focusIssueLabel: string | null;
  /** Startable issues with no links are drawn (true) or collapsed into one node. */
  showUnlinked: boolean;
  /** How many such issues the current filter has. */
  unlinkedCount: number;
  banner: string | null;
  legend: { label: string; color: string }[];
  tooLargeMessage: string | null;
  autoFilterNote: string | null;
  emptyMessage: string | null;
  trackOptions: { key: string; label: string }[];
  /** Selected owner ("@login", the unassigned sentinel) or null for everyone. */
  owner: string | null;
  milestone: string | null;
  status: string | null;
  /** "@login" values present in the repo's issues. */
  ownerOptions: string[];
  milestoneOptions: string[];
  /** What is left before the filtered milestone can close. */
  filterNote: string | null;
  /** False when the CLI is too old to report in-review pull requests (#555); absent reads as true. */
  reviewSupported?: boolean;
  /** Per-track and per-milestone summary (#557); omitted when there is nothing to show. */
  rollup?: Rollup;
  /** Mermaid node id -> full hover text (#N, untruncated title, track, state). */
  nodeTitles?: Record<string, string>;
  /** Drawn links as [from, to] Mermaid node ids; lets a click trace one issue's chain. */
  nodeLinks?: [string, string][];
  /** Mermaid node id -> "blocked" | "waiting" for the text flow rows. */
  nodeStatus?: Record<string, "blocked" | "waiting">;
}

export interface WebviewHtmlOptions {
  /** webview.cspSource — the VS Code webview origin, e.g. "vscode-resource:" */
  cspSource: string;
  /** Caller-generated random nonce (A-Za-z0-9, length 32). */
  nonce: string;
  /** asWebviewUri(...).toString() for the local mermaid UMD bundle. */
  mermaidUri: string;
  /** Mermaid graph definition (output of toMermaid — already entity-safe). */
  graphDef: string;
  /** Inner HTML for the detail card (output of renderDetail — already escaped). */
  detailHtml: string;
  /** Selected track name for the heading (will be HTML-escaped here). */
  trackName: string;
  /**
   * Whether the selected track has a resolvable .md path in the export (#211).
   * true  → the header's "Open file" button is enabled (posts openTrackFile).
   * false → the button renders disabled with an explanatory tooltip, so the
   *         affordance stays visible on a path-less / stale export rather than
   *         vanishing. The webview never sees the path itself — resolution and
   *         opening happen host-side in panel.ts / the command handler.
   */
  hasTrackFile: boolean;
  /**
   * true  → mermaid bundle is ESM → <script type="module" nonce>
   * false → mermaid bundle is UMD → <script nonce> (global `mermaid`)
   *
   * We ship mermaid.min.js (UMD), so this is always false in practice.
   * The flag is kept for forward-compatibility and test coverage.
   */
  isModule: boolean;
  /** Which issue states the graphs and tables show (#598). */
  issueStates: IssueStates;
  /** Canonical key of the shown track; title and assignee filters reset when it changes. */
  trackKey: string;
  /** Plain text under the graph header, e.g. how many issues the state setting hides. */
  graphNote: string | null;
  /** Current graph mode; the matching toolbar button is aria-pressed. */
  mode: GraphMode;
  /** Critical-path controls; rendered only when mode is "critical". */
  critical?: CriticalViewOptions;
  /**
   * Whether the editor is on a dark (or high-contrast-dark) colour theme.
   * Drives the Mermaid theme so the graph follows the editor instead of being
   * hardcoded dark (#207). Detail-card colours adapt via --vscode-* tokens and
   * don't need this flag.
   */
  isDark: boolean;
  /**
   * Render generation of this document. The page tags every message with it
   * so the host can drop actions from a document it has since replaced.
   * Not part of the change key (see buildHtmlIfChanged).
   */
  generation?: number;
}

// ---------------------------------------------------------------------------
// buildHtml
// ---------------------------------------------------------------------------

/**
 * Assembles the complete HTML document for the Work Plan webview panel.
 *
 * Security guarantees:
 *  - CSP forbids all network sources; only local resources and nonce'd scripts.
 *  - Every <script> element carries nonce="${nonce}".
 *  - mermaid is loaded exclusively from the caller-supplied local URI.
 *  - graphDef and detailHtml are embedded verbatim (callers are responsible
 *    for pre-escaping, per the contract above).
 *  - trackName is escaped here at the call-site boundary.
 */
export function buildHtml(o: WebviewHtmlOptions): string {
  const { cspSource, nonce, mermaidUri, graphDef, detailHtml, isModule, mode, isDark, hasTrackFile } = o;
  const trackNameEsc = esc(o.trackName);
  // Nothing to draw (too large, empty, no repo): an empty <pre class="mermaid">
  // makes Mermaid paint its "Syntax error" picture, so emit no graph at all.
  const hasGraph = graphDef.trim() !== "";

  // Header "Open file" button. Text label (not a $(codicon) — the codicon font
  // isn't loaded in this webview; the package.json command keeps the icon for
  // the native tree menu). Disabled state stays visible per the UX review.
  const openFileButton = hasTrackFile
    ? `<button id="work-plan-open-file" class="open-file-btn" title="Open this track's markdown file in an editor">Open file</button>`
    : `<button class="open-file-btn" disabled aria-disabled="true" title="Track file path not available — try refreshing the view">Open file</button>`;
  // Mermaid can't read CSS vars inside its own SVG, so pick its built-in theme
  // from the editor's light/dark kind instead of hardcoding "dark" (#207).
  const mermaidTheme = isDark ? "dark" : "default";

  // CSP: no network; scripts only via nonce or from cspSource; wasm for mermaid.
  const csp = [
    `default-src 'none'`,
    `img-src ${cspSource} data:`,
    `style-src ${cspSource} 'unsafe-inline'`,
    `font-src ${cspSource} data:`,
    `script-src 'nonce-${nonce}' ${cspSource} 'wasm-unsafe-eval'`,
  ].join("; ");

  // Script tag attributes differ for ESM vs UMD.
  const scriptOpenTag = isModule
    ? `<script type="module" nonce="${nonce}">`
    : `<script nonce="${nonce}">`;

  // Loader script: load mermaid bundle then initialize + run.
  // UMD path: <script nonce> loads the bundle (exposes global `mermaid`), then
  // a second nonce'd inline script initialises it.
  // ESM path: import + initialize in a single module script.
  let loaderScript = "";
  // After Mermaid renders the SVG, signal the controller (#216) so it can wire
  // pan/zoom/export to the final <svg>. The flag is set first so a controller
  // that attaches its listener late still knows the render is done.
  // Promise.resolve() guards a mermaid build whose run() is synchronous; a
  // render failure still must not throw.
  const afterRun = `function workplanGraphRendered() { window.__workplanGraphRendered = true; document.dispatchEvent(new Event("workplan:graph-rendered")); }
Promise.resolve(mermaid.run()).then(workplanGraphRendered, workplanGraphRendered);`;
  if (!hasGraph) {
    // No Mermaid load or run; the zoom/export buttons render disabled below.
  } else if (isModule) {
    loaderScript = `${scriptOpenTag}
import mermaid from "${mermaidUri}";
mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "${mermaidTheme}" });
${afterRun}
</script>`;
  } else {
    loaderScript = `<script nonce="${nonce}" src="${mermaidUri}"></script>
<script nonce="${nonce}">
mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "${mermaidTheme}" });
${afterRun}
</script>`;
  }

  const modeButtons = MODE_BUTTONS.map((b) =>
    `<button type="button" id="work-plan-mode-${b.mode}" class="focus-toggle work-plan-mode-btn" data-mode="${b.mode}" aria-pressed="${b.mode === mode}">${b.label}</button>`,
  ).join("\n    ");
  const criticalScript = mode === "critical" && o.critical ? `
  // Critical-path controls (present only in critical mode).
  var critTrack = document.getElementById('work-plan-critical-track');
  if (critTrack) {
    critTrack.addEventListener('change', function () {
      post({ type: 'setCriticalTrackFilter', key: critTrack.value === '' ? null : critTrack.value });
    });
  }
  var focusIssueBtn = document.getElementById('work-plan-focus-issue');
  if (focusIssueBtn) {
    focusIssueBtn.addEventListener('click', function () { post({ type: 'pickFocusIssue' }); });
  }
  var clearFocusBtn = document.getElementById('work-plan-clear-focus');
  if (clearFocusBtn) {
    clearFocusBtn.addEventListener('click', function () { post({ type: 'clearFocusIssue' }); });
  }
  [['work-plan-critical-owner', 'setCriticalOwnerFilter', 'owner'],
   ['work-plan-critical-milestone', 'setCriticalMilestoneFilter', 'milestone'],
   ['work-plan-critical-status', 'setCriticalStatusFilter', 'status']].forEach(function (c) {
    var el = document.getElementById(c[0]);
    if (!el) { return; }
    el.addEventListener('change', function () {
      var msg = { type: c[1] };
      msg[c[2]] = el.value === '' ? null : el.value;
      post(msg);
    });
  });
  var showUnlinkedBox = document.getElementById('work-plan-show-unlinked');
  if (showUnlinkedBox) {
    showUnlinkedBox.addEventListener('change', function () {
      post({ type: 'setShowUnlinked', show: showUnlinkedBox.checked });
    });
  }
` : "";
  // Tooltip text reaches the script as JSON; scriptJson keeps it from closing
  // the <script> element. Critical mode only.
  const titlesJson = scriptJson(mode === "critical" && o.critical?.nodeTitles ? o.critical.nodeTitles : null);
  const linksJson = scriptJson(mode === "critical" && o.critical?.nodeLinks ? o.critical.nodeLinks : null);
  const statusJson = scriptJson(mode === "critical" && o.critical?.nodeStatus ? o.critical.nodeStatus : null);
  const criticalPanel = mode === "critical" && o.critical
    ? renderCriticalPanel(hasGraph ? o.critical : { ...o.critical, legend: [] }, !o.issueStates.open)
    : "";
  // Zoom/export act on the drawn SVG; with no graph they are disabled so they
  // can never post an export with empty data.
  const ctlOff = hasGraph ? "" : ` disabled aria-disabled="true"`;

  // Message-passing script: click handlers → postMessage to extension host.
  // acquireVsCodeApi() must be called EXACTLY ONCE per document, so the graph
  // mode buttons and critical-path controls are wired here alongside the
  // track/issue handlers.
  const messagingScript = `<script nonce="${nonce}">
(function () {
  var vscode = typeof acquireVsCodeApi === "function" ? acquireVsCodeApi() : null;

  var GEN = ${Number.isSafeInteger(o.generation) ? o.generation : 0};
  function post(msg) {
    msg.gen = GEN;
    if (vscode) { vscode.postMessage(msg); }
  }

  // Graph mode buttons: one generic handler; the mode comes from data-mode.
  function onModeClick(ev) {
    post({ type: 'setGraphMode', mode: ev.currentTarget.getAttribute('data-mode') });
  }
  Array.prototype.forEach.call(document.querySelectorAll('.work-plan-mode-btn'), function (b) {
    b.addEventListener('click', onModeClick);
  });

${criticalScript}
  // Issue state checkboxes (#598): the extension owns the setting.
  var stateOpenBox = document.getElementById('work-plan-state-open');
  var stateClosedBox = document.getElementById('work-plan-state-closed');
  if (stateOpenBox && stateClosedBox) {
    [stateOpenBox, stateClosedBox].forEach(function (b) {
      b.addEventListener('change', function () {
        post({ type: 'setIssueStates', open: stateOpenBox.checked, closed: stateClosedBox.checked });
      });
    });
  }

  // Open-file button (absent when disabled — no id, so no handler binds).
  var openFileBtn = document.getElementById("work-plan-open-file");
  if (openFileBtn) {
    openFileBtn.addEventListener("click", function () {
      post({ type: "openTrackFile" });
    });
  }

  // Set Next-Up button in the detail panel next-up section.
  var setNextBtn = document.getElementById("work-plan-set-next");
  if (setNextBtn) {
    setNextBtn.addEventListener("click", function () {
      post({ type: "setNextUp" });
    });
  }

  // Track selector buttons
  document.addEventListener("click", function (e) {
    var target = e.target;
    if (!target) { return; }

    // Milestone filter button → apply that milestone's lens to the whole view
    var msFilter = target.closest(".milestone-filter-btn");
    if (msFilter) {
      post({ type: "filterMilestone", milestone: msFilter.getAttribute("data-milestone") });
      return;
    }

    // Move button
    var moveBtn = target.closest(".move-btn");
    if (moveBtn) {
      var issueNum = parseInt(moveBtn.getAttribute("data-move"), 10);
      if (issueNum) { post({ type: "moveIssue", number: issueNum }); }
      return;
    }

    // Plan-open button → open the track's linked plan doc (#285)
    var planBtn = target.closest(".plan-open");
    if (planBtn) {
      post({ type: "openPlan" });
      return;
    }

    // Close-on-GitHub button → close the issue (#305)
    var closeBtn = target.closest(".close-issue-btn");
    if (closeBtn) {
      var closeNum = parseInt(closeBtn.getAttribute("data-close"), 10);
      if (closeNum) { post({ type: "closeIssue", number: closeNum }); }
      return;
    }

    // In-progress toggle button → mark or clear the in-progress label (#271 B4)
    var ipBtn = target.closest("[data-inprogress]");
    if (ipBtn) {
      var ipNum = parseInt(ipBtn.getAttribute("data-inprogress"), 10);
      var ipClear = ipBtn.getAttribute("data-clear") === "1";
      if (ipNum) { post({ type: "toggleInProgress", number: ipNum, clear: ipClear }); }
      return;
    }

    // Dep disclosure toggle (#257 B3) — pure DOM, no postMessage.
    // Finds the dep-toggle-btn by data-depissue, then the sibling dep-detail-row.
    var depToggle = target.closest(".dep-toggle-btn");
    if (depToggle) {
      var depIssue = depToggle.getAttribute("data-depissue");
      var depRow = document.querySelector('.dep-detail-row[data-depissue="' + depIssue + '"]');
      if (depRow) {
        var depHidden = depRow.hasAttribute("hidden");
        if (depHidden) { depRow.removeAttribute("hidden"); } else { depRow.setAttribute("hidden", ""); }
        depToggle.setAttribute("aria-expanded", depHidden ? "true" : "false");
      }
      return;
    }

    // Repo-qualified dependency / graph selection (#430).
    var keyedTrackBtn = target.closest("[data-track-key]");
    if (keyedTrackBtn) {
      post({ type: "selectTrack", key: keyedTrackBtn.getAttribute("data-track-key") });
      return;
    }

    // Legacy name-only graph markup remains operable when the name is unique.
    var trackBtn = target.closest("[data-track]");
    if (trackBtn) {
      post({ type: "selectTrack", name: trackBtn.getAttribute("data-track") });
      return;
    }

    // data-repo + data-issue → openIssue
    var issueLink = target.closest("[data-repo][data-issue]");
    if (issueLink) {
      e.preventDefault();
      post({
        type: "openIssue",
        repo: issueLink.getAttribute("data-repo"),
        number: parseInt(issueLink.getAttribute("data-issue"), 10)
      });
    }
  });

  // -------------------------------------------------------------------------
  // Dependency-graph pan / zoom / fit / export (#216). Vanilla — no extra dep,
  // CSP-clean (this script already carries the nonce). Wired after Mermaid
  // finishes rendering (the loader dispatches "workplan:graph-rendered").
  // -------------------------------------------------------------------------
  // Full-text hover tooltips for critical-graph nodes (their labels are
  // shortened). Mermaid node group ids end in "-flowchart-<nodeId>-<n>".
  var nodeTitles = ${titlesJson};
  function applyNodeTitles(svg) {
    if (!nodeTitles) { return; }
    Array.prototype.forEach.call(svg.querySelectorAll("g.node"), function (g) {
      var m = /(?:^|-)flowchart-(.+)-[0-9]+$/.exec(g.id || "");
      if (!m || !Object.prototype.hasOwnProperty.call(nodeTitles, m[1])) { return; }
      var t = document.createElementNS(svg.namespaceURI, "title");
      t.setAttribute("class", "wp-tip");
      t.textContent = nodeTitles[m[1]];
      g.insertBefore(t, g.firstChild);
    });
  }

  var nodeLinks = ${linksJson};
  var nodeStatus = ${statusJson};
  function critNodeId(g) {
    var m = /(?:^|-)flowchart-(.+)-[0-9]+$/.exec(g.id || "");
    return m ? m[1] : null;
  }
  // Everything reachable from start along links, forwards (dir true) or backwards.
  function reach(start, dir) {
    var seen = {}; seen[start] = true;
    var queue = [start];
    while (queue.length) {
      var n = queue.pop();
      nodeLinks.forEach(function (l) {
        var a = dir ? l[0] : l[1], b = dir ? l[1] : l[0];
        if (a === n && !seen[b]) { seen[b] = true; queue.push(b); }
      });
    }
    return seen;
  }
  // The picked issue's flow as a tree: what it waits on above it, what it
  // unblocks below. A node reached by several branches is drawn once; later
  // arrivals are short "joins" rows and the node is tagged as a convergence.
  var onFlowPick = null;
  function neighbours(n, dir) {
    var out = [];
    nodeLinks.forEach(function (l) {
      var a = dir ? l[0] : l[1], b = dir ? l[1] : l[0];
      if (a === n && out.indexOf(b) < 0) { out.push(b); }
    });
    return out;
  }
  function flowParts(id) {
    var full = nodeTitles && nodeTitles[id] ? String(nodeTitles[id]) : id;
    var first = full.split(String.fromCharCode(10))[0];
    var sp = first.charAt(0) === '#' ? first.indexOf(' ') : -1;
    return { num: sp > 0 ? first.slice(0, sp) : first, title: sp > 0 ? first.slice(sp + 1) : '', full: full };
  }
  // Owner, milestone and work status, from the hover text's Owner / Milestone / Work lines.
  function flowMeta(full) {
    var out = [];
    full.split(String.fromCharCode(10)).forEach(function (line) {
      if (line.indexOf('Owner: ') === 0 && line !== 'Owner: ' + String.fromCharCode(8212)) { out.push(line.slice(7)); }
      if (line.indexOf('Milestone: ') === 0 && line !== 'Milestone: none') { out.push(line.slice(11)); }
      if (line === 'Work: in progress' || line === 'Work: in review') { out.push(line.slice(6)); }
    });
    return out.join(' · ');
  }
  function flowTag(text) {
    var t = document.createElement('span');
    t.className = 'flow-tag';
    t.textContent = text;
    return t;
  }
  function flowStep(id, cls) {
    var p = flowParts(id);
    var row = document.createElement('div');
    row.className = 'flow-step' + (cls ? ' ' + cls : '');
    row.setAttribute('title', p.full);
    if (cls === 'flow-pick') { row.setAttribute('aria-current', 'step'); }
    var st = nodeStatus && Object.prototype.hasOwnProperty.call(nodeStatus, id) ? nodeStatus[id] : null;
    if (st) { row.className += ' flow-' + st; }
    var num = document.createElement('button');
    num.type = 'button';
    num.className = p.title ? 'flow-num' : 'flow-num flow-name';
    num.textContent = p.num;
    num.setAttribute('aria-label', 'Trace ' + p.num);
    num.addEventListener('click', function () { if (onFlowPick) { onFlowPick(id); } });
    var title = document.createElement('span');
    title.className = 'flow-title';
    title.textContent = p.title;
    if (st) {
      var glyph = document.createElement('span');
      glyph.className = 'flow-glyph';
      glyph.textContent = st === 'blocked' ? '⛔' : '⏳';
      glyph.setAttribute('title', st === 'blocked' ? 'Blocked' : 'Waiting');
      row.appendChild(glyph);
    }
    row.appendChild(num);
    row.appendChild(title);
    var meta = flowMeta(p.full);
    if (meta) { row.appendChild(flowTag(meta)); }
    return row;
  }
  function flowBranch(n, dir, trail, ctx) {
    var out = [];
    neighbours(n, dir).forEach(function (b) {
      if (trail.indexOf(b) >= 0) { return; }
      ctx.arrivals[b] = (ctx.arrivals[b] || 0) + 1;
      if (ctx.seen[b]) { out.push({ id: b, join: true, kids: [] }); return; }
      if (ctx.left <= 0) { ctx.skipped++; return; }
      ctx.left--;
      ctx.seen[b] = true;
      out.push({ id: b, join: false, kids: flowBranch(b, dir, trail.concat([b]), ctx) });
    });
    return out;
  }
  function flowNodes(list, dir, ctx) {
    var wrap = document.createElement('div');
    wrap.className = 'flow-tree';
    list.forEach(function (k) {
      var node = document.createElement('div');
      node.className = 'flow-node';
      var row = flowStep(k.id, k.join ? 'flow-join' : '');
      if (k.join) { row.appendChild(flowTag('also in another branch')); }
      else if (ctx.arrivals[k.id] > 1) { row.appendChild(flowTag(ctx.arrivals[k.id] + ' branches converge')); }
      var kids = k.kids.length ? flowNodes(k.kids, dir, ctx) : null;
      if (dir) { node.appendChild(row); if (kids) { node.appendChild(kids); } }
      else { if (kids) { node.appendChild(kids); } node.appendChild(row); }
      wrap.appendChild(node);
    });
    return wrap;
  }
  function flowDiv(cls, text) {
    var d = document.createElement('div');
    d.className = cls;
    d.textContent = text;
    return d;
  }
  var buildFlowText = ${buildFlowText.toString()};
  var flowFocus = null;
  function flowFormat() {
    var sel = document.getElementById('flow-format');
    return sel ? sel.value : 'paths';
  }
  function flowCopyState(id) {
    flowFocus = id;
    var btn = document.getElementById('flow-copy');
    var count = document.getElementById('flow-count');
    if (!btn) { return; }
    btn.disabled = id === null || !nodeLinks;
    btn.setAttribute('aria-disabled', btn.disabled ? 'true' : 'false');
    if (count) {
      count.textContent = '';
      if (id === null) { count.textContent = 'Pick an issue to copy its flow.'; }
    }
  }
  function setupFlowCopy() {
    var sel = document.getElementById('flow-format');
    var btn = document.getElementById('flow-copy');
    if (!sel || !btn) { return; }
    var saved = vscode && vscode.getState ? vscode.getState() : null;
    if (saved && saved.flowFormat) { sel.value = saved.flowFormat; }
    sel.addEventListener('change', function () {
      if (vscode) { vscode.setState(Object.assign({}, vscode.getState(), { flowFormat: sel.value })); }
    });
    var timer = null;
    btn.addEventListener('click', function () {
      if (flowFocus === null || !nodeLinks) { return; }
      var text = buildFlowText(nodeLinks, nodeTitles || {}, flowFocus, sel.value);
      if (!text) { return; }
      post({ type: 'copyText', text: text });
      var status = document.getElementById('flow-status');
      if (status) { status.textContent = 'Copied flow as ' + sel.options[sel.selectedIndex].text; }
      btn.textContent = 'Copied ✓';
      if (timer) { clearTimeout(timer); }
      timer = setTimeout(function () { btn.textContent = 'Copy'; }, 2000);
    });
    flowCopyState(null);
  }
  setupFlowCopy();
  function showFlow(id) {
    flowCopyState(id);
    var box = document.getElementById('crit-flow');
    if (!box) { return; }
    box.textContent = '';
    if (id === null) { box.textContent = 'Click an issue in the graph to see its flow as text.'; return; }
    var upCtx = { seen: {}, left: 25, skipped: 0, arrivals: {} };
    var dnCtx = { seen: {}, left: 25, skipped: 0, arrivals: {} };
    upCtx.seen[id] = true;
    dnCtx.seen[id] = true;
    var ups = flowBranch(id, false, [id], upCtx);
    var downs = flowBranch(id, true, [id], dnCtx);
    var num = flowParts(id).num;
    if (!ups.length && !downs.length) { box.textContent = num + ' has no links to other drawn issues.'; return; }
    box.appendChild(flowDiv('flow-head', 'Flow through ' + num));
    if (ups.length) {
      box.appendChild(flowDiv('flow-label', 'Waits on (do these first)'));
      box.appendChild(flowNodes(ups, false, upCtx));
    }
    var pick = document.createElement('div');
    pick.className = 'flow-tree';
    var pickRow = flowStep(id, 'flow-pick');
    var fanIn = neighbours(id, false).length;
    if (fanIn > 1) { pickRow.appendChild(flowTag(fanIn + ' branches converge here')); }
    pick.appendChild(pickRow);
    box.appendChild(pick);
    if (downs.length) {
      box.appendChild(flowDiv('flow-label', 'Unblocks (comes after)'));
      box.appendChild(flowNodes(downs, true, dnCtx));
    }
    var skipped = upCtx.skipped + dnCtx.skipped;
    if (skipped > 0) { box.appendChild(flowDiv('flow-more', '+ ' + skipped + ' more not shown')); }
  }
  // Fade everything outside one issue's chain (what it waits on + what it
  // unblocks); null clears. No redraw: only classes change on the live svg.
  function traceIssue(svg, id) {
    var nodes = svg.querySelectorAll("g.node");
    var edges = svg.querySelectorAll("path.flowchart-link");
    Array.prototype.forEach.call(svg.querySelectorAll(".wp-faded, .wp-picked"), function (el) {
      el.classList.remove("wp-faded"); el.classList.remove("wp-picked");
    });
    showFlow(id);
    if (id === null) { return; }
    var up = reach(id, false), down = reach(id, true);
    Array.prototype.forEach.call(nodes, function (g) {
      var nid = critNodeId(g);
      if (nid === id) { g.classList.add("wp-picked"); }
      else if (!(nid && (up[nid] || down[nid]))) { g.classList.add("wp-faded"); }
    });
    // Mermaid names each link path "L_<from>_<to>_<n>" (data-id); keep the links on the chain.
    var keep = {};
    nodeLinks.forEach(function (l) {
      if ((up[l[0]] && up[l[1]]) || (down[l[0]] && down[l[1]])) { keep["L_" + l[0] + "_" + l[1]] = true; }
    });
    Array.prototype.forEach.call(edges, function (p) {
      var key = (p.getAttribute("data-id") || "").replace(/_[0-9]+$/, "");
      if (!keep[key]) { p.classList.add("wp-faded"); }
    });
  }

  var graphBound = false;
  function setupGraphControls() {
    var figure = document.querySelector(".graph-figure");
    var svg = figure ? (figure.querySelector(".mermaid > svg") || figure.querySelector("svg")) : null;
    // Only the final, connected svg: Mermaid's temporary render svg is discarded.
    if (!figure || !svg || !svg.isConnected) { return; }
    graphBound = true;

    // Scale 1 = natural size: size the svg to its viewBox in CSS px (Mermaid
    // sizes it to the container width), so 100% and Fit share one base.
    var vb0 = svg.viewBox && svg.viewBox.baseVal;
    if (vb0 && vb0.width > 0 && vb0.height > 0) {
      svg.setAttribute("width", String(vb0.width));
      svg.setAttribute("height", String(vb0.height));
      svg.style.maxWidth = "none";
      svg.style.width = vb0.width + "px";
      svg.style.height = vb0.height + "px";
    }

    var state = { scale: 1, tx: 0, ty: 0 };
    function clamp(s) { return Math.min(8, Math.max(0.1, s)); }
    function apply() {
      svg.style.transform = "translate(" + state.tx + "px," + state.ty + "px) scale(" + state.scale + ")";
    }
    function zoomAt(factor, cx, cy) {
      var ns = clamp(state.scale * factor);
      var r = ns / state.scale;
      state.tx = cx - r * (cx - state.tx);
      state.ty = cy - r * (cy - state.ty);
      state.scale = ns;
      apply();
    }
    // Intrinsic graph size from the SVG viewBox (Mermaid always emits one);
    // fall back to the rendered box divided by the current scale.
    function graphSize() {
      var vb = svg.viewBox && svg.viewBox.baseVal;
      if (vb && vb.width > 0 && vb.height > 0) { return { w: vb.width, h: vb.height }; }
      var r = svg.getBoundingClientRect();
      return { w: r.width / state.scale, h: r.height / state.scale };
    }
    function fit() {
      var box = figure.getBoundingClientRect();
      var g = graphSize();
      var pad = 24;
      // Never enlarge past natural size; only shrink a graph larger than the view.
      var s = clamp(Math.min(1, (box.width - pad) / g.w, (box.height - pad) / g.h));
      state.scale = s;
      state.tx = Math.max(pad / 2, (box.width - g.w * s) / 2);
      state.ty = pad / 2;
      apply();
    }
    function reset() { state.scale = 1; state.tx = 0; state.ty = 0; apply(); }

    // Lock (#597): the wheel scrolls the page and dragging does not pan. Zoom
    // buttons and click-to-trace still work. Remembered while the panel is open.
    var savedView = vscode && vscode.getState ? vscode.getState() : null;
    var locked = !!savedView && savedView.graphLocked === true;
    var lockButton = document.getElementById("graph-lock");
    function showLock() {
      figure.classList.toggle("locked", locked);
      if (lockButton) {
        lockButton.setAttribute("aria-pressed", locked ? "true" : "false");
      }
    }
    showLock();
    // A locked graph keeps its zoom and position when the page is rebuilt. The
    // view belongs to one graph (mode and track), so no other graph gets it.
    var viewKey = ${scriptJson(`${o.mode} ${o.trackKey}`)};
    function saveLock() {
      if (!vscode) { return; }
      var patch = { graphLocked: locked };
      if (locked) { patch.graphView = { key: viewKey, scale: state.scale, tx: state.tx, ty: state.ty }; }
      vscode.setState(Object.assign({}, vscode.getState(), patch));
    }
    function keepView() { if (locked) { saveLock(); } }
    function restoreView() {
      var v = savedView ? savedView.graphView : null;
      if (!locked || !v || v.key !== viewKey) { return; }
      if (![v.scale, v.tx, v.ty].every(function (n) { return typeof n === "number" && isFinite(n); })) { return; }
      state.scale = clamp(v.scale); state.tx = v.tx; state.ty = v.ty;
      apply();
    }
    if (lockButton) {
      lockButton.addEventListener("click", function () {
        locked = !locked;
        showLock();
        saveLock();
      });
    }

    figure.addEventListener("wheel", function (e) {
      if (locked) { return; }
      e.preventDefault();
      var r = figure.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.12 : 0.89, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    var dragging = false, lastX = 0, lastY = 0, startX = 0, startY = 0, picked = null;
    onFlowPick = function (id) { picked = id; traceIssue(svg, id); };
    figure.addEventListener("pointerdown", function (e) {
      startX = e.clientX; startY = e.clientY;
      if (locked) { return; }
      dragging = true; lastX = startX; lastY = startY;
      figure.classList.add("grabbing");
      try { figure.setPointerCapture(e.pointerId); } catch (err) {}
    });
    figure.addEventListener("pointermove", function (e) {
      if (!dragging) { return; }
      state.tx += e.clientX - lastX; state.ty += e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY; apply();
    });
    function endDrag() { dragging = false; figure.classList.remove("grabbing"); }
    // A press that barely moved is a click: trace the issue under it, or clear.
    // Pointer capture retargets events to the figure, so look the node up by point.
    function pickAt(e) {
      if (!nodeLinks) { return; }
      var hit = document.elementFromPoint(e.clientX, e.clientY);
      var g = hit && hit.closest ? hit.closest("g.node") : null;
      var id = g ? critNodeId(g) : null;
      picked = id !== null && id !== picked ? id : null;
      traceIssue(svg, picked);
    }
    figure.addEventListener("pointerup", function (e) {
      var moved = Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY) > 4;
      endDrag();
      if (!moved) { pickAt(e); }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && picked !== null) { picked = null; traceIssue(svg, null); }
    });
    figure.addEventListener("pointercancel", endDrag);

    function on(id, fn) {
      var el = document.getElementById(id);
      if (el) { el.addEventListener("click", fn); }
    }
    function center() { var r = figure.getBoundingClientRect(); return [r.width / 2, r.height / 2]; }
    on("graph-zoom-in", function () { var c = center(); zoomAt(1.2, c[0], c[1]); keepView(); });
    on("graph-zoom-out", function () { var c = center(); zoomAt(0.8, c[0], c[1]); keepView(); });
    on("graph-fit", function () { fit(); keepView(); });
    on("graph-reset", function () { reset(); keepView(); });

    // Export: clone the SVG, strip our live transform, serialize. PNG rasterizes
    // the cloned SVG onto a canvas (self-contained SVG → canvas isn't tainted).
    function cleanSvg() {
      var clone = svg.cloneNode(true);
      Array.prototype.forEach.call(clone.querySelectorAll("title.wp-tip"), function (t) { t.parentNode.removeChild(t); });
      clone.style.transform = "";
      clone.removeAttribute("style");
      var g = graphSize();
      clone.setAttribute("width", g.w);
      clone.setAttribute("height", g.h);
      // Mermaid's SVG already carries the xmlns namespace; cloneNode preserves
      // it, so we don't re-add the literal (keeping the doc free of network URLs).
      return new XMLSerializer().serializeToString(clone);
    }
    on("graph-export-svg", function () {
      post({ type: "exportGraph", format: "svg", data: cleanSvg() });
    });
    on("graph-export-png", function () {
      var g = graphSize();
      var scale = 2; // 2x for a crisp raster
      var svgStr = cleanSvg();
      var url = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgStr)));
      var img = new Image();
      img.onload = function () {
        var canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(g.w * scale));
        canvas.height = Math.max(1, Math.round(g.h * scale));
        var ctx = canvas.getContext("2d");
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        post({ type: "exportGraph", format: "png", data: canvas.toDataURL("image/png") });
      };
      img.onerror = function () { post({ type: "exportGraph", format: "svg", data: svgStr }); };
      img.src = url;
    });

    fit(); // initial fit of the whole graph so a dense map is navigable from the start
    restoreView();
    // Last, so a tooltip failure cannot leave the zoom/pan controls unbound.
    applyNodeTitles(svg);
  }

  // An svg being present is no proof the render finished: mermaid.run() inserts
  // a temporary svg and later replaces it. So bind on the loader's signal only.
  // The listener covers a render that finishes after this script runs; the flag
  // (set by the loader before it dispatches) covers one that finished earlier.
  // graphBound keeps setup to exactly one run.
  function onGraphRendered() {
    if (!graphBound) { setupGraphControls(); }
  }
  document.addEventListener("workplan:graph-rendered", onGraphRendered);
  if (window.__workplanGraphRendered) { onGraphRendered(); }

  // Issue table sort and filter menus (#598). Last, and guarded.
  try {
    var computeTableView = ${computeTableView.toString()};
    var setupIssueTable = ${setupIssueTable.toString()};
    setupIssueTable({
      document: document, vscode: vscode, post: post, window: window,
      states: ${scriptJson(o.issueStates)}, trackKey: ${scriptJson(o.trackKey)}, cap: ${DETAIL_ISSUE_CAP}
    }, computeTableView);
  } catch (err) {
    console.error(err);
  }
}());
</script>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Work Plan — ${trackNameEsc}</title>
  <style>
    :root {
      --bg: var(--vscode-editor-background, #1e1e1e);
      --fg: var(--vscode-foreground, #d4d4d4);
      --border: var(--vscode-panel-border, #333);
      --card-bg: var(--vscode-sideBar-background, #252526);
      /* Semantic colours follow the editor theme via --vscode-charts-* tokens;
         backgrounds are a faint tint of the same token so they read on both
         light and dark themes (#207). Hex fallbacks keep it sane if a theme
         omits a chart token. The text label (open/closed, #num) carries the
         meaning too, so colour is never the sole signal. */
      --pill-open-fg: var(--vscode-charts-blue, #4fa3ff);
      --pill-open-bg: color-mix(in srgb, var(--pill-open-fg) 18%, transparent);
      --pill-closed-fg: var(--vscode-charts-green, #3fa45e);
      --pill-closed-bg: color-mix(in srgb, var(--pill-closed-fg) 18%, transparent);
      --chip-fg: var(--vscode-charts-red, #e05252);
      --chip-bg: color-mix(in srgb, var(--chip-fg) 18%, transparent);
      --step-fg: var(--vscode-charts-blue, #4fa3ff);
      --step-bg: color-mix(in srgb, var(--step-fg) 18%, transparent);
      --depends-fg: var(--vscode-charts-yellow, #d6a012);
      --depends-bg: color-mix(in srgb, var(--depends-fg) 18%, transparent);
      --dep-blocking-fg: var(--vscode-charts-purple, #b267e6);
      --dep-blocking-bg: color-mix(in srgb, var(--dep-blocking-fg) 18%, transparent);
      --link: var(--vscode-textLink-foreground, #4fc1ff);
      --status-blocked: var(--chip-fg);
      --status-waiting: var(--depends-fg);
    }
    * { box-sizing: border-box; }
    body {
      background: var(--bg);
      color: var(--fg);
      font-family: var(--vscode-font-family, "Segoe UI", sans-serif);
      font-size: var(--vscode-font-size, 13px);
      margin: 0;
      padding: 12px 16px;
    }
    h1 { font-size: 1.1em; margin: 0 0 12px 0; }
    .track-header { display: flex; align-items: center; gap: 10px; margin: 0 0 12px 0; }
    .track-header h1 { margin: 0; }
    .open-file-btn {
      font-size: 0.8em;
      padding: 2px 8px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--card-bg);
      color: var(--link);
      cursor: pointer;
      flex-shrink: 0;
    }
    .open-file-btn[disabled] { opacity: 0.5; cursor: default; color: var(--fg); }
    h2 { font-size: 1em; margin: 16px 0 8px 0; border-bottom: 1px solid var(--border); padding-bottom: 4px; }
    .graph-header {
      flex-wrap: wrap;
      display: flex;
      align-items: baseline;
      gap: 10px;
      margin: 16px 0 8px 0;
      border-bottom: 1px solid var(--border);
      padding-bottom: 4px;
    }
    .graph-header h2 { margin: 0; border: none; padding: 0; }
    .mode-group { display: flex; gap: 4px; flex-wrap: wrap; }
    .table-scroll { overflow-x: auto; }
    .table-scroll:focus-visible { outline: 2px solid var(--vscode-focusBorder, var(--link)); outline-offset: 1px; }
    table.issues .issue-row td:nth-child(2) { overflow-wrap: anywhere; min-width: 12em; }
    table.issues thead th { white-space: nowrap; }
    .th-sort, .th-filter {
      background: none; border: 1px solid transparent; color: inherit; font: inherit; cursor: pointer;
      min-width: 24px; min-height: 24px; padding: 0 4px; border-radius: 3px;
    }
    .th-sort:hover, .th-filter:hover { background: var(--card-bg); }
    .th-sort:focus-visible, .th-filter:focus-visible { outline: 2px solid var(--vscode-focusBorder, var(--link)); outline-offset: 1px; }
    .th-filter.active { border-color: currentColor; }
    .filter-pop {
      position: absolute; z-index: 10; display: flex; flex-direction: column; gap: 6px;
      box-sizing: border-box; width: 232px; max-height: 18em; overflow: auto; padding: 8px;
      background: var(--vscode-editorWidget-background, var(--bg));
      border: 1px solid var(--vscode-focusBorder, var(--border)); border-radius: 4px;
    }
    .filter-pop label { display: block; overflow-wrap: anywhere; }
    .filter-pop input[type="text"] {
      display: block; box-sizing: border-box; width: 100%; margin-top: 4px;
      background: var(--vscode-input-background, var(--bg)); color: var(--vscode-input-foreground, inherit);
      border: 1px solid var(--vscode-input-border, var(--border));
    }
    #work-plan-table-summary, #work-plan-table-empty { font-size: 0.9em; margin: 6px 0; }
    @media (forced-colors: active) {
      .th-sort, .th-filter { forced-color-adjust: auto; }
      .th-filter.active { border: 1px solid CanvasText; }
      .filter-pop { background: Canvas; border: 1px solid CanvasText; }
    }
    .state-group { display: flex; align-items: center; gap: 8px; border: 0; margin: 0; padding: 0; font-size: 0.85em; flex-shrink: 0; white-space: nowrap; }
    .state-group legend { float: left; padding: 0; margin-right: 8px; }
    .focus-toggle[aria-pressed="true"] { background: var(--link); color: var(--bg); border-color: var(--link); }
    .crit-panel { display: flex; flex-direction: column; gap: 6px; margin: 4px 0 8px 0; font-size: 0.85em; }
    .crit-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .crit-banner { padding: 4px 8px; border: 1px solid var(--border); border-radius: 6px; background: var(--card-bg); }
    .crit-warn { color: var(--fg); border-left: 3px solid var(--link); padding-left: 8px; }
    .crit-rollup { margin: 8px 0; }
    .crit-rollup summary { cursor: pointer; font-weight: bold; padding: 4px 0; min-height: 24px; }
    .crit-rollup summary:focus-visible { outline: 2px solid var(--vscode-focusBorder, var(--link)); outline-offset: 2px; }
    .crit-rollup-scroll { overflow-x: auto; margin: 6px 0; }
    .crit-rollup-scroll:focus-visible { outline: 2px solid var(--vscode-focusBorder, var(--link)); outline-offset: 1px; }
    .crit-rollup-table { border-collapse: collapse; width: 100%; font-size: 0.9em; }
    .crit-rollup-table caption { text-align: left; font-weight: bold; padding: 4px 0; }
    .crit-rollup-table th, .crit-rollup-table td { border-bottom: 1px solid var(--vscode-contrastBorder, var(--border)); padding: 3px 8px; text-align: left; vertical-align: top; }
    /* Headers and counts wrap at spaces only; long issue titles may break anywhere. */
    .crit-rollup-table thead th { font-weight: bold; background: var(--card-bg); min-width: 5.5em; }
    .crit-rollup-table th[scope="row"], .crit-rollup-table td:nth-child(7), .crit-rollup-table td:nth-child(8) { overflow-wrap: anywhere; }
    .crit-rollup-table th[scope="row"] { min-width: 8em; }
    .crit-rollup-table td:nth-child(2) { min-width: 9em; }
    .crit-rollup-table td:nth-child(7), .crit-rollup-table td:nth-child(8) { min-width: 12em; }
    /* The same div bar the detail panel uses: the browser's native progress element would not take the theme colour in a webview. */
    .crit-rollup-table .progress { width: 5em; margin: 0 0 2px 0; }
    .crit-rollup-table td > span { display: block; }
    .crit-rollup-table .crit-num { text-align: right; font-variant-numeric: tabular-nums; }
    .crit-rollup-table .crit-zero { opacity: 0.55; }
    .crit-rollup-table .crit-waiting, .crit-rollup-table .crit-stuck { font-weight: 600; }
    .crit-rollup-table .crit-waiting { color: var(--status-waiting); }
    .crit-rollup-table .crit-stuck { color: var(--status-blocked); }
    .crit-rollup-list { list-style: none; margin: 0; padding: 0; }
    @media (forced-colors: active) {
      .crit-rollup-table th, .crit-rollup-table td { border-bottom: 1px solid CanvasText; }
      .crit-rollup-table .crit-waiting, .crit-rollup-table .crit-stuck { color: CanvasText; }
    }
    .crit-flowbar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 6px; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    .crit-flow { margin: 6px 0; max-height: 15em; overflow: auto; }
    .crit-flow .flow-head { font-weight: bold; margin-bottom: 2px; }
    .crit-flow .flow-label { opacity: 0.7; font-size: 0.9em; margin: 4px 0 2px; }
    .crit-flow .flow-tree .flow-tree { margin-left: 14px; padding-left: 8px; border-left: 2px solid var(--border); }
    .crit-flow .flow-step { display: flex; gap: 8px; align-items: baseline; padding: 1px 6px; border-radius: 4px; min-width: 0; }
    .crit-flow .flow-num { flex: none; background: none; border: 0; padding: 0; cursor: pointer; color: var(--link); font-family: var(--vscode-editor-font-family, monospace); font-size: inherit; }
    .crit-flow .flow-num:hover { text-decoration: underline; }
    .crit-flow .flow-name { flex: 0 1 auto; min-width: 0; text-align: left; overflow-wrap: anywhere; }
    .crit-flow .flow-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; opacity: 0.85; }
    .crit-flow .flow-tag { flex: none; font-size: 0.85em; padding: 0 6px; border-radius: 8px; background: var(--step-bg); color: var(--step-fg); }
    .crit-flow .flow-join { opacity: 0.7; font-style: italic; }
    .crit-flow .flow-pick { background: var(--card-bg); font-weight: bold; box-shadow: inset 3px 0 0 var(--link); }
    .crit-flow .flow-pick .flow-title { opacity: 1; }
    .crit-flow .flow-blocked { border-left: 3px solid var(--status-blocked); background: color-mix(in srgb, var(--status-blocked) 14%, transparent); }
    .crit-flow .flow-waiting { border-left: 3px dashed var(--status-waiting); background: color-mix(in srgb, var(--status-waiting) 14%, transparent); }
    .crit-flow .flow-glyph { flex: none; }
    .crit-flow .flow-more { opacity: 0.7; }
    .crit-legend { display: flex; gap: 12px; flex-wrap: wrap; list-style: none; margin: 0; padding: 0; }
    .crit-legend li { display: inline-flex; gap: 4px; align-items: center; }
    .crit-status { display: flex; gap: 12px; flex-wrap: wrap; list-style: none; margin: 4px 0 0; padding: 0; }
    .crit-status li { display: inline-flex; gap: 4px; align-items: center; }
    .sw-blocked { background: color-mix(in srgb, var(--status-blocked) 35%, transparent); }
    .sw-waiting { background: color-mix(in srgb, var(--status-waiting) 35%, transparent); }
    .legend-swatch { display: inline-block; width: 12px; height: 12px; border-radius: 3px; border: 1px solid var(--border); }
    .focus-toggle {
      font-size: 0.8em;
      padding: 2px 8px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--card-bg);
      color: var(--link);
      cursor: pointer;
      flex-shrink: 0;
    }
    /* Zoom / fit / export controls (#216). margin-left:auto pushes the group to
       the right edge of the header; each button is small + keyboard-focusable. */
    .graph-controls { display: flex; gap: 4px; margin-left: auto; flex-shrink: 0; }
    .graph-ctl {
      font-size: 0.8em;
      min-width: 28px;
      padding: 2px 8px;
      border-radius: 6px;
      border: 1px solid var(--border);
      background: var(--card-bg);
      color: var(--fg);
      cursor: pointer;
    }
    .graph-ctl:hover { color: var(--link); border-color: var(--link); }
    .graph-ctl[disabled] { opacity: 0.5; cursor: default; color: var(--fg); border-color: var(--border); }
    .graph-ctl:focus-visible { outline: 2px solid var(--link); outline-offset: 1px; }
    /* The graph-figure is the pan/zoom VIEWPORT (#216): fixed-height, clipped,
       grab cursor. The card chrome moved here from .mermaid so the SVG can be
       transformed freely inside without fighting padding/scrollbars. */
    .graph-figure {
      position: relative;
      height: 60vh;
      min-height: 280px;
      overflow: hidden;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 4px;
      cursor: grab;
      touch-action: none;
    }
    .graph-figure.grabbing { cursor: grabbing; }
    .graph-figure.locked { cursor: default; touch-action: auto; }
    #graph-lock svg { vertical-align: middle; }
    #graph-lock .lock-closed, #graph-lock[aria-pressed="true"] .lock-open { display: none; }
    #graph-lock[aria-pressed="true"] .lock-closed { display: inline; }
    #graph-lock[aria-pressed="true"] { background: var(--link); color: var(--bg); border-color: var(--link); }
    @media (forced-colors: active) {
      #graph-lock[aria-pressed="true"] { background: Highlight; color: HighlightText; border-color: Highlight; forced-color-adjust: none; }
      #graph-lock[aria-pressed="true"]:focus-visible { outline-color: CanvasText; }
    }
    .mermaid {
      /* svg is positioned + transformed by the pan/zoom controller; origin at
         top-left so button/wheel zoom math is simple. No padding or margin:
         fit() supplies the gap, and any offset here pushed a fitted graph's
         bottom edge out of the viewport. */
      padding: 0;
      margin: 0;
    }
    .mermaid svg g.node, .mermaid svg path.flowchart-link { transition: opacity 0.15s; }
    .mermaid svg .wp-faded { opacity: 0.1; }
    .mermaid svg g.wp-picked rect, .mermaid svg g.wp-picked polygon { stroke-width: 3px; }
    .mermaid svg { transform-origin: 0 0; max-width: none; will-change: transform; }
    .detail-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 12px;
      margin-top: 12px;
    }
    .rollup { margin: 0 0 4px 0; }
    /* Closed/total progress bar (#220). Filled = the canonical progress token
       (vivid in every theme); track = a faint foreground tint with a panel
       border so its extent stays visible even when the tint washes out. The
       numeric meaning lives in the rollup text + aria-label, not the colour. */
    .progress {
      height: 4px;
      margin: 0 0 10px 0;
      border-radius: 2px;
      overflow: hidden;
      background: color-mix(in srgb, var(--vscode-foreground) 12%, transparent);
      border: 1px solid var(--vscode-panel-border, var(--border));
    }
    .progress-fill {
      height: 100%;
      background: var(--vscode-progressBar-background, #0e70c0);
    }
    @media (forced-colors: active) {
      .progress { background: Canvas; border: 1px solid CanvasText; }
      .progress-fill { background: Highlight; }
    }
    table.issues {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.95em;
    }
    table.issues th, table.issues td {
      text-align: left;
      padding: 4px 6px;
      border-bottom: 1px solid var(--border);
    }
    /* Use the theme-tuned de-emphasized token directly rather than opacity —
       opacity compounds on an already-reduced foreground and can dip below
       4.5:1 in dark themes (a11y pass). */
    table.issues th { color: var(--vscode-descriptionForeground); font-weight: 600; }
    .num { white-space: nowrap; }
    .who { white-space: nowrap; color: var(--vscode-descriptionForeground); }
    .pill {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 10px;
      font-size: 0.85em;
      font-weight: 600;
    }
    .pill.open        { background: var(--pill-open-bg);   color: var(--pill-open-fg); }
    .pill.closed      { background: var(--pill-closed-bg); color: var(--pill-closed-fg); }
    .pill.in-progress { background: var(--vscode-charts-orange, #d18616); color: var(--vscode-editor-background); }
    .blockers { margin-top: 8px; }
    .chip {
      display: inline-block;
      background: var(--chip-bg);
      color: var(--chip-fg);
      padding: 2px 8px;
      border-radius: 12px;
      margin: 2px;
      font-size: 0.9em;
    }
    .depends-on { margin-top: 8px; }
    /* A real <button> (keyboard-operable, #244) styled as the old chip. */
    .depends-chip {
      display: inline-block;
      background: var(--depends-bg);
      color: var(--depends-fg);
      border: none;
      padding: 2px 8px;
      border-radius: 12px;
      margin: 2px;
      font: inherit;
      font-size: 0.9em;
      cursor: pointer;
      text-decoration: underline;
    }
    .depends-chip:hover { opacity: 0.8; }
    .next-up { margin-top: 8px; }
    .step {
      display: inline-block;
      background: var(--step-bg);
      color: var(--step-fg);
      padding: 2px 8px;
      border-radius: 12px;
      margin: 2px;
      font-size: 0.9em;
    }
    .milestone-band-header th, .milestone-band-header td {
      background: var(--bg);
      border-bottom: 1px solid var(--border);
      padding: 6px 6px;
      user-select: none;
    }
    /* Both band-header controls are real <button>s (keyboard-operable); strip
       the native chrome so they read as the old inline header. */
    /* The whole caret+name+count is the collapse button — left-aligned, no chrome. */
    .milestone-toggle-btn {
      background: none;
      border: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
      padding: 0;
      text-align: left;
    }
    /* The filter control reads as a distinct, explicit affordance (a small pill),
       not a second click target hiding in the header text (#248). */
    .milestone-filter-btn {
      background: none;
      border: 1px solid var(--border);
      border-radius: 10px;
      color: var(--link);
      cursor: pointer;
      font: inherit;
      font-size: 0.8em;
      margin-left: 8px;
      padding: 0 7px;
      vertical-align: 1px;
    }
    .milestone-filter-btn:hover { background: var(--card-bg); }
    .milestone-toggle {
      display: inline-block;
      transition: transform 0.15s;
      font-size: 0.85em;
      margin-right: 2px;
    }
    .milestone-band:not(.collapsed) .milestone-toggle { transform: rotate(90deg); }
    .milestone-count {
      color: var(--vscode-descriptionForeground);
      font-weight: normal;
      margin-left: 4px;
    }
    .milestone-band.collapsed tr:not(.milestone-band-header) { display: none; }
    .move-col { width: 56px; text-align: center; white-space: nowrap; }
    .move-btn, .close-issue-btn, .inprogress-btn {
      background: none;
      border: 1px solid var(--border);
      border-radius: 4px;
      color: var(--link);
      cursor: pointer;
      font-size: 0.85em;
      padding: 0 4px;
      /* Legible at rest (was 0.65 → too faint for low-vision users on dark, the
         reported issue); hover/focus still bumps to full as an emphasis cue. */
      opacity: 0.9;
      transition: opacity 0.1s;
    }
    /* Reveal on row-hover AND on keyboard focus — never opacity:0, or the
       button is invisible to keyboard/touch/AT users (#214). */
    tr:hover .move-btn, tr:hover .close-issue-btn, tr:hover .inprogress-btn,
    .move-btn:focus, .move-btn:focus-visible,
    .close-issue-btn:focus, .close-issue-btn:focus-visible,
    .inprogress-btn:focus, .inprogress-btn:focus-visible { opacity: 1; }
    .move-btn:hover, .close-issue-btn:hover, .inprogress-btn:hover { background: var(--card-bg); }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    .issue-cap-band.collapsed tr:not(.issue-cap-row) { display: none; }
    .issue-cap-row td {
      background: var(--bg);
      border-bottom: 1px solid var(--border);
      padding: 6px;
    }
    .issue-cap-toggle {
      background: none;
      border: none;
      color: var(--link);
      cursor: pointer;
      font: inherit;
      padding: 0;
      text-align: left;
    }
    .issue-cap-toggle:hover { text-decoration: underline; }
    .issue-cap-marker {
      display: inline-block;
      transition: transform 0.15s;
      font-size: 0.85em;
      margin-right: 2px;
    }
    .issue-cap-band:not(.collapsed) .issue-cap-marker { transform: rotate(90deg); }
    /* Dep disclosure button (#257 B3): inline in the title cell, chrome-free like
       the other inline action buttons; keyboard-operable as a real <button>. */
    .dep-toggle-btn {
      background: none;
      border: 1px solid var(--border);
      border-radius: 4px;
      color: var(--link);
      cursor: pointer;
      font-size: 0.85em;
      padding: 0 4px;
      opacity: 0.9;
      margin-left: 4px;
      transition: opacity 0.1s;
    }
    .dep-toggle-btn:hover, .dep-toggle-btn:focus, .dep-toggle-btn:focus-visible { opacity: 1; background: var(--card-bg); }
    /* Dep detail sub-row — hidden by default; revealed when dep-toggle-btn is clicked. */
    .dep-detail-row td { padding: 4px 6px 6px 24px; background: var(--bg); border-bottom: 1px solid var(--border); }
    /* Dep chips: blocked-by reuses chip (red) tokens; blocking uses purple dep tokens. */
    .dep-chip {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 12px;
      margin: 2px;
      font-size: 0.9em;
      background: var(--chip-bg);
      color: var(--chip-fg);
    }
    .dep-chip--blocking {
      background: var(--dep-blocking-bg);
      color: var(--dep-blocking-fg);
    }
    .dep-chip a { color: inherit; }
    /* Windows High Contrast / forced-colors: the charts-token tints are ignored
       by the forced palette and read as faint washes, so drop them and let the
       system colours + a CanvasText border carry the chip boundary (#207). The
       text label already carries the meaning. */
    @media (forced-colors: active) {
      .pill, .chip, .step, .depends-chip, .dep-chip {
        background: transparent;
        border: 1px solid CanvasText;
      }
      .move-btn, .close-issue-btn, .inprogress-btn { opacity: 1; }
    }

  </style>
</head>
<body>
  <div class="track-header">
  <h1>Track: ${trackNameEsc}</h1>
  ${openFileButton}
  </div>

  <div class="graph-header">
    <h2>Dependency graph</h2>
    <div class="mode-group" role="group" aria-label="Graph mode">
    ${modeButtons}
    </div>
    <fieldset class="state-group">
      <legend>Issue state</legend>
      <label><input type="checkbox" id="work-plan-state-open"${o.issueStates.open ? " checked" : ""}> Open</label>
      <label><input type="checkbox" id="work-plan-state-closed"${o.issueStates.closed ? " checked" : ""}> Closed</label>
    </fieldset>
    <div class="graph-controls" role="group" aria-label="Graph zoom and export controls">
      <button type="button" class="graph-ctl" id="graph-lock"${ctlOff} title="Lock graph" aria-label="Lock graph" aria-pressed="false">
        <svg class="lock-open" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false"><rect x="3" y="7" width="10" height="7" rx="1" fill="currentColor"/><path d="M5.5 7V4.5a2.5 2.5 0 0 1 5 0" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
        <svg class="lock-closed" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false"><rect x="3" y="7" width="10" height="7" rx="1" fill="currentColor"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
      </button>
      <button type="button" class="graph-ctl" id="graph-zoom-out"${ctlOff} title="Zoom out" aria-label="Zoom out">&minus;</button>
      <button type="button" class="graph-ctl" id="graph-zoom-in"${ctlOff} title="Zoom in" aria-label="Zoom in">+</button>
      <button type="button" class="graph-ctl" id="graph-fit"${ctlOff} title="Fit graph to width" aria-label="Fit graph to width">Fit</button>
      <button type="button" class="graph-ctl" id="graph-reset"${ctlOff} title="Reset to 100%" aria-label="Reset zoom to 100 percent">100%</button>
      <button type="button" class="graph-ctl" id="graph-export-svg"${ctlOff} title="Export graph as SVG" aria-label="Export graph as SVG">SVG</button>
      <button type="button" class="graph-ctl" id="graph-export-png"${ctlOff} title="Export graph as PNG" aria-label="Export graph as PNG">PNG</button>
    </div>
  </div>
  ${o.graphNote ? `<div class="crit-note">${esc(o.graphNote)}</div>` : ""}
  ${criticalPanel}
  ${hasGraph ? `<div class="graph-figure" role="img" aria-label="Dependency graph for ${trackNameEsc}">
    <pre class="mermaid">${graphDef}</pre>
  </div>` : ""}

  <h2>Detail</h2>
  <div class="detail-card">
    ${detailHtml}
  </div>

  ${loaderScript}
  ${messagingScript}
</body>
</html>`;
}

const MODE_BUTTONS: { mode: GraphMode; label: string }[] = [
  { mode: "focus", label: "Focus on track" },
  { mode: "full", label: "Show full map" },
  { mode: "critical", label: "Show critical path" },
];

/**
 * JSON for embedding in an inline <script>: `<`, `>`, `&` and the two JS line
 * separators become \u escapes, so no data string can close the element.
 */
function scriptJson(v: unknown): string {
  return JSON.stringify(v)
    .replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

/** Colours reach a style attribute, so accept only a hex or a plain keyword. */
function safeColor(c: string): string | null {
  return /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20})$/.test(c) ? c : null;
}

/** Longest issue title shown in a roll-up cell; the full title is on hover. */
const ROLLUP_TITLE = 40;

/**
 * Progress summary tables (#557, reviewed by the design team). Every string came
 * from data, so it goes through esc(). Column words match the graph's legend.
 */
function renderRollup(r: Rollup | undefined): string {
  if (!r) return "";
  const short = (t: string): string => {
    const chars = [...t];
    return chars.length > ROLLUP_TITLE ? chars.slice(0, ROLLUP_TITLE).join("") + "…" : t;
  };
  const issues = (list: { number: number; title: string; blocks?: number }[], none: string): string =>
    list.length === 0 ? none : `<ul class="crit-rollup-list" role="list">${list.map((i) =>
      `<li>#${safeInt(i.number)} <span title="${esc(i.title)}">${esc(short(i.title))}</span>${
        i.blocks === undefined ? "" : `, blocks ${safeInt(i.blocks)} ${i.blocks === 1 ? "issue" : "issues"}`}</li>`).join("")}</ul>`;
  // A count: muted at zero, bold with its glyph otherwise (the glyph, not the colour, carries meaning).
  const num = (n: number, cls: string, glyph = ""): string =>
    `<td class="crit-num ${n === 0 ? "crit-zero" : cls}">${n === 0 || !glyph ? "" : `${glyph} `}${safeInt(n)}</td>`;
  const table = (id: string, title: string, rows: RollupRow[]): string => {
    if (rows.length === 0) return "";
    const body = rows.map((row) => {
      const total = row.open + row.closed;
      const pct = total === 0 ? 0 : Math.round((row.closed / total) * 100);
      const next = row.open === 0 ? "All done"
        : issues(row.next, row.startable === 0 && row.inProgress > 0 ? "Nothing to start; all in progress" : "None");
      return `<tr>
        <th scope="row">${esc(row.label)}</th>
        <td><div class="progress" aria-hidden="true"><div class="progress-fill" style="width:${safeInt(pct)}%"></div></div>
          <span>${safeInt(row.closed)} of ${safeInt(total)} done (${safeInt(pct)}%)</span></td>
        ${num(row.startable, "")}${num(row.inProgress, "")}${num(row.waiting, "crit-waiting", "⏳")}${num(row.blocked, "crit-stuck", "⛔")}
        <td>${next}</td><td>${issues(row.gating, "None")}</td>
      </tr>`;
    }).join("");
    return `<div class="crit-rollup-scroll" role="region" aria-labelledby="${id}" tabindex="0">
      <table class="crit-rollup-table"><caption id="${id}">${esc(title)}</caption>
      <thead><tr><th scope="col">Name</th><th scope="col">Progress</th><th scope="col">Ready to start</th>
      <th scope="col">In progress</th><th scope="col">⏳ Waiting (1 step)</th><th scope="col">⛔ Stuck (2+ steps)</th>
      <th scope="col">Pick up next</th><th scope="col">Biggest blockers</th></tr></thead><tbody>${body}</tbody></table></div>`;
  };
  const rows = r.tracks.length > 0 ? r.tracks : r.milestones;
  if (rows.length === 0) {
    return `<details class="crit-rollup"><summary>Progress by track and milestone</summary>
      <p class="crit-note">Nothing to summarise yet: no issues in view.</p></details>`;
  }
  const sum = (f: (x: RollupRow) => number): number => rows.reduce((n, x) => n + f(x), 0);
  const done = sum((x) => x.closed), total = done + sum((x) => x.open);
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  const headline = `${safeInt(done)} of ${safeInt(total)} done (${safeInt(pct)}%), ${safeInt(sum((x) => x.startable))} ready, ` +
    `${safeInt(sum((x) => x.waiting))} waiting, ${safeInt(sum((x) => x.blocked))} stuck`;
  return `<details class="crit-rollup"${r.tracks.length + r.milestones.length > 2 ? " open" : ""}>
    <summary>Progress by track and milestone: ${esc(headline)}</summary>
    ${table("rollup-by-track", "By track", r.tracks)}${table("rollup-by-milestone", "By milestone", r.milestones)}
    <p class="crit-note">Counts every issue in the repo (the sidebar track filter applies); the Track, Owner, Milestone and Status filters above change only the graph.
    Ready to start: not begun and nothing in the way. Waiting: one step from startable. Stuck: two or more steps away, or in a dependency loop.</p>
  </details>`;
}

/** Every string here came from data, so every one goes through esc(). */
function renderCriticalPanel(c: CriticalViewOptions, statusDisabled: boolean): string {
  const options = [
    `<option value=""${c.trackFilter === null ? " selected" : ""}>All tracks</option>`,
    ...c.trackOptions.map((t) =>
      `<option value="${esc(t.key)}"${t.key === c.trackFilter ? " selected" : ""}>${esc(t.label)}</option>`),
  ].join("");
  const select = (id: string, label: string, all: string, current: string | null, items: [string, string, boolean?][], disabled = false) =>
    `<label for="${id}">${label}</label>
      <select id="${id}" class="graph-ctl"${disabled ? " disabled" : ""}><option value=""${current === null ? " selected" : ""}>${all}</option>${
        items.map(([v, t, off]) => `<option value="${esc(v)}"${v === current ? " selected" : ""}${off ? " disabled" : ""}>${esc(t)}</option>`).join("")
      }</select>`;
  const ownerSelect = select("work-plan-critical-owner", "Owner", "Everyone", c.owner,
    [[UNASSIGNED, "Unassigned"], ...c.ownerOptions.map((o): [string, string] => [o, o])]);
  const milestoneSelect = select("work-plan-critical-milestone", "Milestone", "All milestones", c.milestone,
    [[NO_MILESTONE, "No milestone"], ...c.milestoneOptions.map((m): [string, string] => [m, m])]);
  const statusSelect = select("work-plan-critical-status", "Status", "Any status", c.status, [
    ["not-started", "Not started"], ["startable-not-started", "Not started and startable"],
    ["in-progress", "In progress"],
    c.reviewSupported === false ? ["in-review", "In review (needs a newer CLI)", true] : ["in-review", "In review"],
  ], statusDisabled);
  const reviewNote = c.reviewSupported === false
    ? "Your work-plan CLI is too old to report pull requests, so \"In review\" is unavailable and those issues show as not started. Update the CLI to turn it on."
    : null;
  const legendItems = c.legend.map((l) => {
    const color = safeColor(l.color);
    const style = color ? ` style="background:${esc(color)}"` : "";
    return `<li><span class="legend-swatch"${style}></span> ${esc(l.label)}</li>`;
  }).join("");
  const note = (cls: string, s: string | null) => (s ? `<div class="${cls}">${esc(s)}</div>` : "");
  return `<div class="crit-panel">
    ${renderRollup(c.rollup)}
    <div class="crit-row">
      <label for="work-plan-critical-track">Track</label>
      <select id="work-plan-critical-track" class="graph-ctl">${options}</select>
      ${ownerSelect}
      ${milestoneSelect}
      ${statusSelect}
      <button type="button" id="work-plan-focus-issue" class="graph-ctl">Focus on an issue…</button>
      <button type="button" id="work-plan-clear-focus" class="graph-ctl">Clear focus</button>
      ${c.focusIssueLabel ? `<span class="crit-focus-label">Focused: ${esc(c.focusIssueLabel)}</span>` : ""}
      <label><input type="checkbox" id="work-plan-show-unlinked"${c.showUnlinked ? " checked" : ""}> Show unlinked issues (${safeInt(c.unlinkedCount)})</label>
    </div>
    <div class="crit-note">Numbers = steps from startable, not priority.</div>
    ${note("crit-banner", c.banner)}
    ${note("crit-warn", c.tooLargeMessage)}
    ${note("crit-note", c.autoFilterNote)}
    ${note("crit-note", c.filterNote)}
    ${note("crit-note", reviewNote)}
    ${note("crit-note", c.emptyMessage)}
    <div class="crit-flowbar" role="group" aria-label="Copy flow">
      <label for="flow-format">Format</label>
      <select id="flow-format">
        <option value="paths">Path (#1 → #2)</option>
        <option value="tasks">Task list (markdown)</option>
        <option value="order">Work order</option>
      </select>
      <button type="button" class="graph-ctl" id="flow-copy" disabled aria-disabled="true">Copy</button>
      <span id="flow-count" class="crit-note"></span>
      <span id="flow-status" class="sr-only" aria-live="polite"></span>
    </div>
    <div class="crit-flow" id="crit-flow" aria-live="polite">Click an issue in the graph to see its flow as text.</div>
    ${legendItems ? `<ul class="crit-status" aria-label="Status"><li><span class="legend-swatch sw-blocked"></span> ⛔ Blocked: 2+ steps from startable, or in a loop</li><li><span class="legend-swatch sw-waiting"></span> ⏳ Waiting: 1 step from startable</li></ul>` : ""}
    ${legendItems ? `<ul class="crit-legend" aria-label="Legend">${legendItems}</ul>` : ""}
  </div>`;
}

/**
 * Change-aware wrapper around buildHtml (#423). Every render input except the
 * per-render nonce forms the key, so an export whose rendered content is
 * unchanged (e.g. a background poll where only generated_at moved) yields the
 * same key and returns null: the caller keeps the current document instead of
 * replacing webview.html and reloading Mermaid. Any change to the graph,
 * detail card, selected track, graph mode, critical-path filters or theme changes
 * the key.
 */
export function buildHtmlIfChanged(
  prevKey: string | null,
  o: WebviewHtmlOptions,
): { key: string; html: string } | null {
  const { nonce: _nonce, generation: _generation, ...content } = o;
  const key = JSON.stringify(content);
  if (key === prevKey) return null;
  return { key, html: buildHtml(o) };
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/**
 * Escapes the five HTML special characters (`& < > " '`) for safe embedding in
 * text nodes and attribute values. Exported so every webview sink uses the same
 * full 5-char escaper rather than ad-hoc 3-char variants.
 */
export function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
