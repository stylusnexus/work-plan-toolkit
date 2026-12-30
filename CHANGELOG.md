# Changelog

Production deploys, newest first. Entries below the marker are written
automatically by `.github/workflows/version-bump.yml` when a deploy PR merges
to `main` — from that PR's title and body. Don't hand-edit below the marker.

<!-- new entries inserted below -->

## 2026.12.30+d78da70 — 2026-12-30 (#721)

feat: start agents from a track, verified close

Releases extension 0.30.0 and the npm CLI.

- **Start in Agent:** right-click a track and open it in Claude CLI, Claude Code App, Codex CLI or Codex App, with its summary ready and not sent.
- **Resume note:** `resume-hook enable` adds a short note about where you left off when a Claude Code session starts. Off by default.
- **Close with a check:** `close-issue --verify` closes an issue only if your command passes.
- The store listing, README and website pages are broken up for easier reading.

Ships #594
Ships #595
Ships #715
Ships #718

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011jjas3Ky9AtnzYZCnZ5eBr

## 2026.12.30+bc8b667 — 2026-12-30 (#714)

chore(deps): bump minimatch from 11.0.13 to 11.0.31 in /vscode

Bumps [minimatch](https://github.com/isaacs/minimatch) from 11.0.13 to 11.0.31.
<details>
<summary>Commits</summary>
<ul>
<li><a href="https://github.com/isaacs/minimatch/commit/cdcd3ab3aefed6df9b4b510b26ddf3313c7071ab"><code>cdcd3ab</code></a> 11.0.31</li>
<li><a href="https://github.com/isaacs/minimatch/commit/27fca454c2693a9710c665d03307509e5f91ca02"><code>27fca45</code></a> Do not scan again for an end that is not there</li>
<li><a href="https://github.com/isaacs/minimatch/commit/30fd4df98c85380266d648306438587ab7e77ead"><code>30fd4df</code></a> test: set the platform in the literal backslash test</li>
<li><a href="https://github.com/isaacs/minimatch/commit/391ff8d8743d941d05ea76eaca8dfc827b8e87a9"><code>391ff8d</code></a> 11.0.30</li>
<li><a href="https://github.com/isaacs/minimatch/commit/9a2309cd4ee2b36c1d338bb67404945f34654645"><code>9a2309c</code></a> update <code>@​isaacs/nonrecursive-glob-match</code></li>
<li><a href="https://github.com/isaacs/minimatch/commit/1c5e671a43f6e85e0052b013f37c4a035695cfb4"><code>1c5e671</code></a> update devDeps</li>
<li><a href="https://github.com/isaacs/minimatch/commit/6ba1c76b964da73c42795eac54ebcce585204e85"><code>6ba1c76</code></a> 11.0.29</li>
<li><a href="https://github.com/isaacs/minimatch/commit/7775ecd3df90146fc6b2d8663335c3e357c489ed"><code>7775ecd</code></a> fix: do not rule out a folder with partial and matchBase (<a href="https://redirect.github.com/isaacs/minimatch/issues/368">#368</a>)</li>
<li><a href="https://github.com/isaacs/minimatch/commit/750187f380ebb528e038ad65f421447faf9c42ac"><code>750187f</code></a> 11.0.28</li>
<li><a href="https://github.com/isaacs/minimatch/commit/a1d644dbe55feee087623d9260feca13b15b0618"><code>a1d644d</code></a> ci: update actions in the release workflow to v7</li>
<li>Additional commits viewable in <a href="https://github.com/isaacs/minimatch/compare/v11.0.13...v11.0.31">compare view</a></li>
</ul>
</details>
<details>
<summary>Install script changes</summary>
<p>This version modifies <code>prepare</code> script that runs during installation. Review the package contents before updating.</p>
</details>
<br />


[![Dependabot compatibility score](https://dependabot-badges.githubapp.com/badges/compatibility_score?dependency-name=minimatch&package-manager=npm_and_yarn&previous-version=11.0.13&new-version=11.0.31)](https://docs.github.com/en/github/managing-security-vulnerabilities/about-dependabot-security-updates#about-compatibility-scores)

Dependabot will resolve any conflicts with this PR as long as you don't alter it yourself. You can also trigger a rebase manually by commenting `@dependabot rebase`.

[//]: # (dependabot-automerge-start)
[//]: # (dependabot-automerge-end)

---

<details>
<summary>Dependabot commands and options</summary>
<br />

You can trigger Dependabot actions by commenting on this PR:
- `@dependabot rebase` will rebase this PR
- `@dependabot recreate` will recreate this PR, overwriting any edits that have been made to it
- `@dependabot show <dependency name> ignore conditions` will show all of the ignore conditions of the specified dependency
- `@dependabot ignore this major version` will close this PR and stop Dependabot creating any more for this major version (unless you reopen the PR or upgrade to it yourself)
- `@dependabot ignore this minor version` will close this PR and stop Dependabot creating any more for this minor version (unless you reopen the PR or upgrade to it yourself)
- `@dependabot ignore this dependency` will close this PR and stop Dependabot creating any more for this dependency (unless you reopen the PR or upgrade to it yourself)
You can disable automated security fix PRs for this repo from the [Security Alerts page](https://github.com/stylusnexus/work-plan-toolkit/network/alerts).

</details>

## 2026.12.30+f69362c — 2026-12-30 (#713)

feat: filter pull requests and fix issue moves

- **Filter the Pull Requests view.** Hide bot pull requests or drafts, show only yours and those waiting for your review, or include pull requests closed or merged in the last 14 days. The view keeps your choice.
- **Move issues reliably.** `slot --move` and `batch-slot --move` now remove an issue from its old track even when it is already in the target.
- **Faster large batches.** `batch-slot` looks up milestones several at a time.
- The `/work-plan` skill tells agents to slot or move many issues in one command.
- `list-prs --include-closed` returns recently closed pull requests.
- VS Code extension 0.29.0.

Ships #706
Ships #708

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011jjas3Ky9AtnzYZCnZ5eBr

## 2026.12.27+687d8ee — 2026-12-27 (#707)

fix: stop offering plan sync without a plan branch

- **Sync Shared Plan** and **Take Tracks Local-Only** now appear only when a repo's shared plan is on its own branch. A plan kept in the normal checkout is updated with `git pull`.
- **Publish to Team** on such a repo now says how to share the track by hand and changes nothing.
- `sync`, `push`, `status` and `push-track` no longer suggest `plan-branch init` when the plan is in the checkout.
- VS Code extension 0.28.1.
- New and refreshed screenshots: the Plans view, the right-click menus, the dependency graph and the overflow menu.
- READMEs and help text cover sharing without a plan branch.

Ships #703

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011jjarz74RQzsu6HxoXecnV

## 2026.12.26+42e7007 — 2026-12-26 (#702)

feat(vscode): act on several plans at once

## Work Plan Viewer 0.28.0

- Confirm Verdict works on several selected plans. The repos are scanned
  first, and plans that already have a confirmed verdict do not change.
- Clear Confirmation, Clear Baseline, Clear Saved Acknowledgment,
  Un-acknowledge and Restore to Live work on a selection.
- Refresh Plans on a repo's right-click menu scans that repo only.
- Clear Confirmation, Clear Saved Acknowledgment and Un-acknowledge appear
  on shipped plans.

## CLI

- `plan-baseline` refuses plans that a baseline cannot watch: plans that
  list no files in the repo and plans with a confirmed verdict.

Refs #691, #692, #695, #697, #699

## 2026.12.24+32d9e80 — 2026-12-24 (#690)

chore(deps): bump es-toolkit from 1.47.0 to 1.54.0 in /vscode

Bumps [es-toolkit](https://github.com/toss/es-toolkit) from 1.47.0 to 1.54.0.
<details>
<summary>Release notes</summary>
<p><em>Sourced from <a href="https://github.com/toss/es-toolkit/releases">es-toolkit's releases</a>.</em></p>
<blockquote>
<h2>v1.54.0</h2>
<p>Released on December 11th, 2026.</p>
<ul>
<li>Fixed <code>retry</code> to stop waiting for the delay when the signal is aborted. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2223">#2223</a>, <a href="https://redirect.github.com/toss/es-toolkit/pull/2256">#2256</a>)</li>
<li>Fixed <code>isJSONValue</code> to return <code>false</code> for <code>NaN</code> and <code>Infinity</code>. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2241">#2241</a>)</li>
<li>Fixed <code>reduce</code> in <code>es-toolkit/map</code> and <code>es-toolkit/set</code> to treat a <code>null</code> or <code>undefined</code> initial value as a real accumulator. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2196">#2196</a>)</li>
<li>Improved the performance of <code>camelCase</code>, <code>kebabCase</code>, <code>snakeCase</code>, and <code>merge</code>. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2233">#2233</a>, <a href="https://redirect.github.com/toss/es-toolkit/pull/2197">#2197</a>)</li>
</ul>
<p>The following change results that v1.53.2 produced, so review them if you relied on the previous behavior.</p>
<ul>
<li><code>throttle</code> now runs once at the end of each window during continuous calls, instead of running late or dropping calls. <code>flush</code> now opens a new window from that point. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2247">#2247</a>)</li>
<li><code>round</code> now rounds a number as the decimal it is written as, so <code>round(1.005, 2)</code> returns <code>1.01</code> instead of <code>1</code>. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2248">#2248</a>)</li>
<li><code>before</code>, <code>after</code>, <code>negate</code>, <code>curry</code>, and <code>curryRight</code> now call the function with the caller's <code>this</code>. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2246">#2246</a>, <a href="https://redirect.github.com/toss/es-toolkit/pull/2251">#2251</a>, <a href="https://redirect.github.com/toss/es-toolkit/pull/2253">#2253</a>)</li>
</ul>
<p>The following bring <code>es-toolkit/compat</code> closer to Lodash. Behavior for the affected edge cases now matches Lodash, so results may differ if you relied on the previous output.</p>
<ul>
<li>
<p>Fixed <code>compat/debounce</code> and <code>compat/throttle</code> to match Lodash's timing for <code>maxWait</code>, <code>flush</code>, and trailing calls. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2201">#2201</a>, <a href="https://redirect.github.com/toss/es-toolkit/pull/2247">#2247</a>, <a href="https://redirect.github.com/toss/es-toolkit/pull/2257">#2257</a>)</p>
</li>
<li>
<p>Fixed <code>compat/bind</code>, <code>compat/bindKey</code>, <code>compat/curry</code>, and <code>compat/curryRight</code> to accept <code>_</code> as the placeholder. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2230">#2230</a>, <a href="https://redirect.github.com/toss/es-toolkit/pull/2254">#2254</a>)</p>
</li>
<li>
<p>Fixed <code>compat/capitalize</code> to lowercase the string before capitalizing it. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2199">#2199</a>)</p>
</li>
<li>
<p>Fixed <code>compat/truncate</code> to treat an explicit <code>undefined</code> length as <code>0</code>. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2205">#2205</a>)</p>
</li>
<li>
<p>Fixed <code>compat/keysIn</code> and <code>compat/defaults</code> to handle inherited keys like Lodash. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2203">#2203</a>)</p>
</li>
<li>
<p>Fixed <code>compat/rest</code> to treat a negative or <code>NaN</code> start as <code>0</code>. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2200">#2200</a>)</p>
</li>
<li>
<p>Fixed <code>compat/invoke</code> to return <code>undefined</code> when an intermediate path is missing. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2217">#2217</a>)</p>
</li>
<li>
<p>Fixed <code>compat/matchesProperty</code> to not match <code>undefined</code> against a defined value. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2220">#2220</a>)</p>
</li>
<li>
<p>Exported the <code>MemoizedFunction</code>, <code>MapCache</code>, and <code>MapCacheConstructor</code> types from <code>es-toolkit/compat</code>. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2194">#2194</a>)</p>
</li>
<li>
<p>Added timing diagrams to the <code>debounce</code> and <code>throttle</code> documentation. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2250">#2250</a>)</p>
</li>
<li>
<p>Aligned the reference documentation across the four languages, and added a lint that checks translations against the English pages. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2235">#2235</a>, <a href="https://redirect.github.com/toss/es-toolkit/pull/2240">#2240</a>, <a href="https://redirect.github.com/toss/es-toolkit/pull/2245">#2245</a>)</p>
</li>
<li>
<p>Switched benchmarks to run with mitata on plain Node.js. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2202">#2202</a>, <a href="https://redirect.github.com/toss/es-toolkit/pull/2204">#2204</a>)</p>
</li>
</ul>
<p>We sincerely thank <a href="https://github.com/arba-octo"><code>@​arba-octo</code></a>, <a href="https://github.com/Archibald1948"><code>@​Archibald1948</code></a>, <a href="https://github.com/D-Sketon"><code>@​D-Sketon</code></a>, <a href="https://github.com/dayongkr"><code>@​dayongkr</code></a>, <a href="https://github.com/g4lb"><code>@​g4lb</code></a>, <a href="https://github.com/h00ns"><code>@​h00ns</code></a>, <a href="https://github.com/itisrmk"><code>@​itisrmk</code></a>, <a href="https://github.com/KooYS"><code>@​KooYS</code></a>, <a href="https://github.com/ljjunh"><code>@​ljjunh</code></a>, <a href="https://github.com/raon0211"><code>@​raon0211</code></a>, and <a href="https://github.com/taham8875"><code>@​taham8875</code></a> for their contributions. We appreciate your great efforts!</p>
<h2>v1.53.2</h2>
<p>Released on November 6th, 2026.</p>
<ul>
<li>Added support for per-function imports like <code>es-toolkit/array/chunk</code>. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2173">#2173</a>)</li>
<li>Fixed <code>reduceAsync</code> to preserve explicitly provided <code>null</code> and <code>undefined</code> initial values. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2176">#2176</a>)</li>
<li>Fixed circular dependency warnings in bundlers when importing <code>orderBy</code> or <code>sortBy</code>. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2187">#2187</a>)</li>
<li>Fixed <code>truncate</code> in <code>es-toolkit/compat</code> to preserve separator boundaries, matching Lodash's behavior. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2180">#2180</a>)</li>
<li>Fixed <code>isError</code> in <code>es-toolkit/compat</code> to return <code>true</code> for <code>DOMException</code> and error-like objects, matching Lodash's behavior. (<a href="https://redirect.github.com/toss/es-toolkit/pull/2188">#2188</a>)</li>
</ul>
<!-- raw HTML omitted -->
</blockquote>
<p>... (truncated)</p>
</details>
<details>
<summary>Changelog</summary>
<p><em>Sourced from <a href="https://github.com/toss/es-toolkit/blob/main/CHANGELOG.md">es-toolkit's changelog</a>.</em></p>
<blockquote>
<h2>Version v1.54.0</h2>
<p>Released on December 11th, 2026.</p>
<ul>
<li>Fixed <code>retry</code> to stop waiting for the delay when the signal is aborted. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2223">#2223</a>,
<a href="https://redirect.github.com/toss/es-toolkit/issues/2256">#2256</a>)</li>
<li>Fixed <code>isJSONValue</code> to return <code>false</code> for <code>NaN</code> and <code>Infinity</code>. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2241">#2241</a>)</li>
<li>Fixed <code>reduce</code> in <code>es-toolkit/map</code> and <code>es-toolkit/set</code> to treat a <code>null</code> or
<code>undefined</code> initial value as a real accumulator. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2196">#2196</a>)</li>
<li>Improved the performance of <code>camelCase</code>, <code>kebabCase</code>, <code>snakeCase</code>, and <code>merge</code>.
(<a href="https://redirect.github.com/toss/es-toolkit/issues/2233">#2233</a>, <a href="https://redirect.github.com/toss/es-toolkit/issues/2197">#2197</a>)</li>
</ul>
<p>The following change results that v1.53.2 produced, so review them if you relied on
the previous behavior.</p>
<ul>
<li><code>throttle</code> now runs once at the end of each window during continuous calls, instead
of running late or dropping calls. <code>flush</code> now opens a new window from that point.
(<a href="https://redirect.github.com/toss/es-toolkit/issues/2247">#2247</a>)</li>
<li><code>round</code> now rounds a number as the decimal it is written as, so <code>round(1.005, 2)</code>
returns <code>1.01</code> instead of <code>1</code>. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2248">#2248</a>)</li>
<li><code>before</code>, <code>after</code>, <code>negate</code>, <code>curry</code>, and <code>curryRight</code> now call the function with
the caller's <code>this</code>. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2246">#2246</a>, <a href="https://redirect.github.com/toss/es-toolkit/issues/2251">#2251</a>, <a href="https://redirect.github.com/toss/es-toolkit/issues/2253">#2253</a>)</li>
</ul>
<p>The following bring <code>es-toolkit/compat</code> closer to Lodash. Behavior for the affected
edge cases now matches Lodash, so results may differ if you relied on the previous output.</p>
<ul>
<li>
<p>Fixed <code>compat/debounce</code> and <code>compat/throttle</code> to match Lodash's timing for
<code>maxWait</code>, <code>flush</code>, and trailing calls. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2201">#2201</a>, <a href="https://redirect.github.com/toss/es-toolkit/issues/2247">#2247</a>, <a href="https://redirect.github.com/toss/es-toolkit/issues/2257">#2257</a>)</p>
</li>
<li>
<p>Fixed <code>compat/bind</code>, <code>compat/bindKey</code>, <code>compat/curry</code>, and <code>compat/curryRight</code> to
accept <code>_</code> as the placeholder. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2230">#2230</a>, <a href="https://redirect.github.com/toss/es-toolkit/issues/2254">#2254</a>)</p>
</li>
<li>
<p>Fixed <code>compat/capitalize</code> to lowercase the string before capitalizing it. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2199">#2199</a>)</p>
</li>
<li>
<p>Fixed <code>compat/truncate</code> to treat an explicit <code>undefined</code> length as <code>0</code>. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2205">#2205</a>)</p>
</li>
<li>
<p>Fixed <code>compat/keysIn</code> and <code>compat/defaults</code> to handle inherited keys like Lodash.
(<a href="https://redirect.github.com/toss/es-toolkit/issues/2203">#2203</a>)</p>
</li>
<li>
<p>Fixed <code>compat/rest</code> to treat a negative or <code>NaN</code> start as <code>0</code>. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2200">#2200</a>)</p>
</li>
<li>
<p>Fixed <code>compat/invoke</code> to return <code>undefined</code> when an intermediate path is missing.
(<a href="https://redirect.github.com/toss/es-toolkit/issues/2217">#2217</a>)</p>
</li>
<li>
<p>Fixed <code>compat/matchesProperty</code> to not match <code>undefined</code> against a defined value.
(<a href="https://redirect.github.com/toss/es-toolkit/issues/2220">#2220</a>)</p>
</li>
<li>
<p>Exported the <code>MemoizedFunction</code>, <code>MapCache</code>, and <code>MapCacheConstructor</code> types from
<code>es-toolkit/compat</code>. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2194">#2194</a>)</p>
</li>
<li>
<p>Added timing diagrams to the <code>debounce</code> and <code>throttle</code> documentation. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2250">#2250</a>)</p>
</li>
<li>
<p>Aligned the reference documentation across the four languages, and added a lint
that checks translations against the English pages. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2235">#2235</a>, <a href="https://redirect.github.com/toss/es-toolkit/issues/2240">#2240</a>, <a href="https://redirect.github.com/toss/es-toolkit/issues/2245">#2245</a>)</p>
</li>
<li>
<p>Switched benchmarks to run with mitata on plain Node.js. (<a href="https://redirect.github.com/toss/es-toolkit/issues/2202">#2202</a>, <a href="https://redirect.github.com/toss/es-toolkit/issues/2204">#2204</a>)</p>
</li>
</ul>
<p>We sincerely thank <a href="https://github.com/arba-octo"><code>@​arba-octo</code></a>, <a href="https://github.com/Archibald1948"><code>@​Archibald1948</code></a>, <a href="https://github.com/D-Sketon"><code>@​D-Sketon</code></a>, <a href="https://github.com/dayongkr"><code>@​dayongkr</code></a>, <a href="https://github.com/g4lb"><code>@​g4lb</code></a>, <a href="https://github.com/h00ns"><code>@​h00ns</code></a>,
<a href="https://github.com/itisrmk"><code>@​itisrmk</code></a>, <a href="https://github.com/KooYS"><code>@​KooYS</code></a>, <a href="https://github.com/ljjunh"><code>@​ljjunh</code></a>, <a href="https://github.com/raon0211"><code>@​raon0211</code></a>, and <a href="https://github.com/taham8875"><code>@​taham8875</code></a> for their contributions. We
appreciate your great efforts!</p>
<!-- raw HTML omitted -->
</blockquote>
<p>... (truncated)</p>
</details>
<details>
<summary>Commits</summary>
<ul>
<li><a href="https://github.com/toss/es-toolkit/commit/7a60c332e2f5a69667d8d03661136350f3ed746f"><code>7a60c33</code></a> v1.54.0</li>
<li><a href="https://github.com/toss/es-toolkit/commit/a5611b0b617b462afad64ef0eef4515c5b56ccdc"><code>a5611b0</code></a> test[compat/debounce]: widen timing margins to fix flaky tests (<a href="https://redirect.github.com/toss/es-toolkit/issues/2257">#2257</a>)</li>
<li><a href="https://github.com/toss/es-toolkit/commit/0c2a18579dc6a0410a05c2192d6b17331a5d237c"><code>0c2a185</code></a> chore[retry]: flatten the nested try/catch (<a href="https://redirect.github.com/toss/es-toolkit/issues/2256">#2256</a>)</li>
<li><a href="https://github.com/toss/es-toolkit/commit/5d0c9e30bbed5868ef3a0bddbf9c651d518e6e46"><code>5d0c9e3</code></a> fix[retry]: stop waiting for the delay when the signal is aborted (<a href="https://redirect.github.com/toss/es-toolkit/issues/2223">#2223</a>)</li>
<li><a href="https://github.com/toss/es-toolkit/commit/f54c00804ee0dbf4c2565bbc50d139edf0f1084f"><code>f54c008</code></a> test: update bundle size snapshots (<a href="https://redirect.github.com/toss/es-toolkit/issues/2255">#2255</a>)</li>
<li><a href="https://github.com/toss/es-toolkit/commit/c2b0ee66362d40759ecc5847a57b646bf7d03004"><code>c2b0ee6</code></a> fix[bind, bindKey, curry, curryRight]: type placeholders to accept <code>_</code> (<a href="https://redirect.github.com/toss/es-toolkit/issues/2254">#2254</a>)</li>
<li><a href="https://github.com/toss/es-toolkit/commit/6b053cf54796b40b0d18525738c6d3e72857e3fa"><code>6b053cf</code></a> fix[curry, curryRight]: preserve this context (<a href="https://redirect.github.com/toss/es-toolkit/issues/2253">#2253</a>)</li>
<li><a href="https://github.com/toss/es-toolkit/commit/799fff4eb9f80268affc816264eaddbb543acfda"><code>799fff4</code></a> fix[bind, bindKey, curry, curryRight]: accept <code>_</code> as the placeholder like lod...</li>
<li><a href="https://github.com/toss/es-toolkit/commit/294f94fc88714001b3a3fc5966a89ec317b75886"><code>294f94f</code></a> fix(compat/truncate): treat explicit undefined length as 0 (<a href="https://redirect.github.com/toss/es-toolkit/issues/2205">#2205</a>)</li>
<li><a href="https://github.com/toss/es-toolkit/commit/f85cb30c3a3b249b39afcb5343a15a1f3151f87a"><code>f85cb30</code></a> fix[negate]: preserve this context (<a href="https://redirect.github.com/toss/es-toolkit/issues/2251">#2251</a>)</li>
<li>Additional commits viewable in <a href="https://github.com/toss/es-toolkit/compare/v1.47.0...v1.54.0">compare view</a></li>
</ul>
</details>
<br />


[![Dependabot compatibility score](https://dependabot-badges.githubapp.com/badges/compatibility_score?dependency-name=es-toolkit&package-manager=npm_and_yarn&previous-version=1.47.0&new-version=1.54.0)](https://docs.github.com/en/github/managing-security-vulnerabilities/about-dependabot-security-updates#about-compatibility-scores)

Dependabot will resolve any conflicts with this PR as long as you don't alter it yourself. You can also trigger a rebase manually by commenting `@dependabot rebase`.

[//]: # (dependabot-automerge-start)
[//]: # (dependabot-automerge-end)

---

<details>
<summary>Dependabot commands and options</summary>
<br />

You can trigger Dependabot actions by commenting on this PR:
- `@dependabot rebase` will rebase this PR
- `@dependabot recreate` will recreate this PR, overwriting any edits that have been made to it
- `@dependabot show <dependency name> ignore conditions` will show all of the ignore conditions of the specified dependency
- `@dependabot ignore this major version` will close this PR and stop Dependabot creating any more for this major version (unless you reopen the PR or upgrade to it yourself)
- `@dependabot ignore this minor version` will close this PR and stop Dependabot creating any more for this minor version (unless you reopen the PR or upgrade to it yourself)
- `@dependabot ignore this dependency` will close this PR and stop Dependabot creating any more for this dependency (unless you reopen the PR or upgrade to it yourself)
You can disable automated security fix PRs for this repo from the [Security Alerts page](https://github.com/stylusnexus/work-plan-toolkit/network/alerts).

</details>

## 2026.12.20+1c9d156 — 2026-12-20 (#688)

fix(vscode): wait for a project before loading

## Work Plan Viewer 0.27.1

- Empty editor windows show an open-folder prompt and make no Work Plan
  CLI calls until a project folder opens.
- Tracks waits for the initial repo-focus lookup before showing repo
  rows in a new workspace. Setup prompts wait for the config result.
- The feature docs include Full Map, Critical Path and Pull Requests
  screenshots, all three issue-trace copy formats, and CLI setup guidance.
  Architecture diagrams show the viewer-to-CLI handoff.

The npm package refresh includes the updated root README. The CLI code
is unchanged since the current npm release.

Refs #686

## 2026.12.16+68bbfe8 — 2026-12-16 (#685)

feat(vscode): refresh one repo's PRs, focus fixes

### VS Code extension 0.27.0

- Right-click a repo under Pull Requests and choose **Refresh PRs** to reload that repo only (#677)
- A pull request's hover text starts with its number and full title
- With a repo focus on, both views show only that repo straight away, except on the first start in a workspace (#681)
- Updated DOMPurify, minimatch and semver; the graph's Mermaid file is built from the installed packages (#679)

The command line tool is unchanged.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011jjas1vPnBNEVgkWHMsYRN

## 2026.12.16+07a6442 — 2026-12-16 (#675)

perf(vscode): release faster repo focus

### Changed

- **Faster repo focus (VS Code 0.26.1).** While one repo is focused, the viewer loads that repo only. "Display all repos" still loads everything.
- `export --json` accepts `--repo=<owner/name>` and marks the result with `scope`.

### Docs

- Extension README, changelog, site pages, architecture docs and the refresh diagram.

### Verification

- 1798 Python tests and 1351 extension tests pass.
- Live VS Code window: a focused load, then a full load after "Display all repos".

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011jjarzkgLtQ2sH5QDHLD9J

## 2026.12.16+7424a30 — 2026-12-16 (#670)

feat: pull request view and timed shared-plan pull

### Pull Requests view
- The VS Code extension lists open pull requests by repo, between Tracks and Plans (#665).
- Each row starts with one status word, including check results (#667). Read-only.
- It uses your existing `gh` sign-in and follows the repo focus.
- New CLI command: `list-prs --repo=<key> [--json]`.

### Timed pull of the shared plan
- New setting `workPlan.sharedPlanSyncInterval`, off by default (#664).
- It fast-forwards the plan branch only, never your code branch.
- It runs without password prompts.

### Also
- Mermaid 12.4.1 and extension dependency bumps (#661).
- Updated architecture docs and diagrams, VS Code extension 0.26.0 (#669).

## 2026.12.03+56fc07e — 2026-12-03 (#650)

chore(deploy): vscode extension 0.25.2

### Fixed

- **Pick lists show issue and track text as written (#647).** Issue titles, track names and milestones in pick lists can no longer draw a theme icon.

### Release

- VS Code extension 0.25.2. CLI unchanged, so npm is not republished.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011jjarz9EdrW1ev6BxvnAAQ

## 2026.12.02+4a3da7f — 2026-12-02 (#642)

fix(viewer): harden displayed data and actions

### Fixed

- **Safer handling of issue, track and plan data in the viewer (#641).** Text and numbers shown in hovers and views are escaped or checked before display, Next Up entries must be valid issue numbers at export and when the viewer reads them, and the viewer ignores actions from a view that has been replaced.

### Changed

- **Architecture docs refreshed (#639).** New diagrams for the system, components, refresh flow and write/push flow, plus updated usage examples.

### Release

- VS Code extension 0.25.1. The matching CLI patch publishes to npm separately.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011jjarz9EdrW1ev6BxvnAAQ

## 2026.12.02+34ae98a — 2026-12-02 (#637)

feat: cheaper GitHub refreshes and safer track files

### Faster, cheaper GitHub refreshes
- A full refresh now costs about 50 GitHub requests instead of 500–1,000, with no per-issue fallback bursts (#631).
- Background refreshes merge instead of piling up (#628).
- Refreshes pause when the GitHub budget drops below 250 and the viewer keeps the issue data it has (#630).

### Safer track files and pushes
- Closing, renaming and archiving refuse symlinked paths and never overwrite an existing archive file (#623, #624).
- Pushing a track to a public repo needs approval bound to the exact destination, and pushes that would include other pending commits need explicit approval (#625, #626).

### Release
- VS Code extension 0.25.0, npm CLI, and the agent-plugins repin follow.

Refs #635

## 2026.11.26+2a3369f — 2026-11-26 (#613)

fix(vscode): name every item in the issue chain

### Fixed

- **VS Code extension 0.24.2:** in Critical path, the issue chain shows names instead of internal codes such as `k_0`, on screen and in all three copy formats. This covers linked tracks, issues from outside the tracks, the "done that blocked this" item and the hidden-issues box. Long names wrap.

The command-line tool is unchanged.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011jjas1baS4ETnUAskmfcHk

## 2026.11.26+c9793df — 2026-11-26 (#607)

fix(deps): update mermaid for security

Work Plan Viewer 0.24.1. VS Code extension only; the CLI is unchanged.

### Security

- **Updated the graph library (Mermaid 12.3.0).** It includes a newer version of the library it uses to clean unsafe content, which addresses GHSA-55q2-fjhq-7xh7 (medium) and GHSA-6688-9rhm-gjv2 (low). We have not determined whether the viewer was exposed to either.

### Maintenance

- Updated the extension publishing tool (vsce 4.1.1).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011jjas3X96Z3QWJCiEKLnik

## 2026.11.26+a5998d8 — 2026-11-26 (#603)

feat: filter issues, sort tables, lock graph

Work Plan Viewer 0.24.0. VS Code extension only; the CLI is unchanged.

### Added

- **Choose which issue states you see (#598).** New Issue state checkboxes apply to Focus on track, Full map, Critical path and the issue tables. They replace "Show closed" and the "Done" status choice.
- **Sort and filter the issue table from its headings (#598).** Every column sorts within each milestone group. Title, State and Assignee also filter, and your choices stay through a refresh.
- **Lock the graph (#597).** A padlock button stops the mouse wheel and dragging from moving or zooming the graph. A locked graph keeps its zoom and position through a refresh.

### Changed

- **Only open issues show to start.** Check Closed to see closed issues.

### Fixed

- Milestone groups no longer look empty in tracks with more than 50 issues.
- The graph header wraps in a narrow panel instead of overlapping or running off the edge.

### Known issues

- If the issue table's script fails, later milestone groups cannot be opened and closed issues show.
- VoiceOver, high contrast themes, 200% zoom and a full keyboard-only pass have not been tested.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011jjas3X96Z3QWJCiEKLnik

## 2026.11.14+107ec7b — 2026-11-14 (#592)

fix(viewer): refresh when track files change

### Fixed
- The VS Code viewer now watches track files, so a `work-plan slot` (or any track edit) run from a terminal refreshes the tree within a couple of seconds. Slotted issues no longer stay in Untracked (Refs #589, #590).

### Release
- VS Code extension 0.23.1 (#591). CLI unchanged; npm not republished.

Source: e629e8e7a5ffc66f41da52d63682e1f4920feb41

## 2026.11.12+53bd96f — 2026-11-12 (#587)

feat(plan): take tracks local-only, badge per repo

### Added
- **Take Tracks Local-Only (#349, #582).** New `unshare-track` CLI (one track, or `--all --repo=<key>`) and a repo right-click **Take Tracks Local-Only…** in the VS Code tree. It moves shared tracks back to the private tier and pushes the removal from the plan branch. The confirm warns that earlier versions stay in git history (louder for public repos).

### Fixed
- **Activity-bar badge follows the focused repo (#580, #581).** With one repo focused, the badge counts only that repo.
- **`push-track` keeps frontmatter comments and fails on a lost commit (#583, #584).** It copies the file byte for byte, and exits 1 without pushing when the promote commit did not land.

### Release
- VS Code extension 0.23.0 (#585, #586). Source: 8cf514a7dbaf0f12b227d11baf9cc84a403596b8

## 2026.11.11+27e1306 — 2026-11-11 (#578)

feat: owner, status, roll-up, plan sync

Promotes `dev` at 4c49b93 to `main`. Extension 0.22.0.

### Added

- **Owner, status and milestone in the critical-path view** (#554, #555, #556). Each issue shows its owner, where it is (not started, in progress, in review, done) and its milestone, with a filter for each: Owner (with Unassigned), Status (with "Not started and startable") and Milestone (with No milestone). A milestone filter keeps the open issues upstream that still gate it. "In review" means an open, non-draft pull request in the same repo that says Fixes, Closes or Resolves for the issue, or one linked by hand. The export gains an `in_review` field.
- **Progress summary per track and milestone** (#557). A collapsible section at the top of the critical-path panel: closed of total with a bar, ready / in progress / waiting / stuck counts, what to pick up next, and the biggest blockers. Reviewed by UX, dashboard and accessibility reviewers.
- **`plan-branch sync`** (#426) and **Sync Shared Plan** in VS Code. Fetches origin and fast-forwards the shared plan worktree to a teammate's pushed changes. Never touches uncommitted or diverged work; `--dry-run` and `--json` supported.

### Fixed

- **`slot` keeps issue order and comments** (#568). Slot, move and demote no longer re-sort `github.issues`, which scrambled hand-ordered lists and their comments.
- **Roll-up headers wrap at spaces** (#573).
- **Older CLI** (#575). With a CLI that cannot report pull requests, the In review filter is greyed out with a note instead of silently showing nothing.

### Verification

- Python 1670 tests and extension 1113 tests pass on the frozen commit; typecheck clean; site check passes.
- Export on a 1,820-issue repo: about +3s (15s to 18s) from the pull-request lookup.
- Needs a CLI from this release for "in review" and Sync Shared Plan. `MIN_CLI_VERSION` is unchanged; older CLIs degrade with a message.

Refs #575

## 2026.11.10+fc506de — 2026-11-10 (#565)

fix(auto-triage): send full batch in AI prompt

### Fixed

- **Suggest Tracks (with AI) sends the agent the whole batch (#563).** The prompt from `auto-triage --json` held only the instructions, so the agent replied that the batch id, existing tracks and untracked issues were missing. The prompt now includes all three. Needs this CLI release; the terminal flow is unchanged.

### Security

- Cleared the four open Dependabot alerts: bundled dompurify 3.4.16 → 3.4.17 (one critical, one high, one low) and @azure/msal-node 6.0.1 → 7.2.1.
- Cleared the remaining `npm audit` warnings: qs 6.17.1, and minimatch overridden to ^11.0.5. `npm audit` now reports 0.

### Release

- VS Code extension 0.21.1 (Marketplace + Open VSX) and the npm CLI.

Source: 4970993c880f598c1a883008546ef6d0262596ca · Refs #563

## 2026.10.21+91a8a0b — 2026-10-21 (#558)

feat(vscode): critical-path graph view

### Added

- **Critical-path view in the VS Code dependency graph (#445).** A third graph button, "Show critical path", lays open issues out left to right by how many steps each is from startable, using GitHub blocked-by/blocking links and track `depends_on`. Loops get their own column, unlinked issues collapse into one node, and a track filter, focus-on-issue and show-closed narrow the view.
- **Blocked and waiting marks.** Issues 2+ steps from startable (or in a loop) are red with ⛔; issues 1 step out are amber with ⏳. The track colour stays on the border.
- **Click an issue to trace its chain.** Everything outside what it waits on and what it unblocks fades. The chain is also printed as text above the graph, with converging branches tagged.
- **Copy the flow.** A format dropdown and Copy button put the chain on the clipboard as numbers-only paths with an order line, a markdown task list, or a numbered work order.

### Changed

- Bump `@vscode` dependencies (#548).

### Docs

- `vscode/README.md`, `vscode/CHANGELOG.md` (0.21.0), the root README and the site pages describe the new view, with a screenshot and the three copy formats.

### Verification

- Extension 0.21.0: typecheck clean, 1073 tests pass, build and package succeed. CLI unchanged.
- Follow-ups filed: #554 owner, #555 status, #556 milestone, #557 roll-up view.

Refs #445

## 2026.10.20+24b316a — 2026-10-20 (#552)

fix: block unsafe same-day CLI refresh build

Block the known unsafe same-day CLI build before Refresh Track runs.

The version guard also accepts deployment-stamped builds for the fixed CLI, whose build hash changes during the release workflow. Ships extension v0.20.3 with README and changelog updates.

## 2026.10.20+0264309 — 2026-10-20 (#550)

fix: accept deployed CLI build for track refresh

Keep Refresh Track available with the deployment-stamped build of the CLI fix.

The extension accepts both verified safe same-day builds and continues to block older same-day builds. Updates the extension to v0.20.3 and keeps the README and changelog requirements aligned.

## 2026.10.20+a4a89f5 — 2026-10-20 (#547)

fix: protect track titles in VS Code refresh

Protect track titles from refresh behavior in older CLI builds.

The extension now blocks Refresh Track unless the CLI includes the title-preservation fix. Updates extension v0.20.2 and documents the CLI requirement across the README and site.

## 2026.10.20+b1b122f — 2026-10-20 (#545)

fix(refresh-md): protect table titles

Release source: ad862d62603f (merged into dev via PR #544).
Previous production source: 6a42422485cc8744b7836ab425781d8410780486.

refresh-md now separates adjacent Markdown tables and refuses to write status values into rows whose column count disagrees with the header. It reports malformed rows and exits nonzero, preserving issue titles. Added regression coverage and updated the README and site command guide.

References #540. For the second npm publish on 2026-10-20, publish with version_suffix=-1 per the release runbook.

## 2026.10.20+6477802 — 2026-10-20 (#543)

fix(reconcile,priorities): validate membership

### Shipped changes
- Reconcile fetches complete label membership up to a guarded 10,000-result cap and reports incomplete scans clearly.
- `suggest-priorities --apply` limits writes to integer issue numbers in the prepared batch.
- Also includes the merged `@types/node` update and npm same-day suffix fix from #536 and #535.

Source candidate: `30e9e14363c0c1c2c6023f360f7fa94119288104`
Previous deployed source: `a4969fcc789a29eb718dda4ce44572f2c7183d4b`

Refs #538, #537.

## 2026.10.06+4ae1fe1 — 2026-10-06 (#534)

feat: pages site, faster export, quieter refresh, config fixes

### Fixed
- `config.yml`: a null, list or scalar `repos:` now gives a clear error instead of a traceback (#432). `init-repo --update` and `doctor --fix` migrate scalar-shorthand entries (`foo: org/foo`) to `github:` form, keeping comments, instead of crashing (#440).

### Performance
- VS Code: auto-refresh skips a poll that comes due mid-refresh, and the dependency graph redraws only when its content changed (#423).
- `export` reuses already-parsed tracks for tier-duplicate detection, roughly halving `yq` launches (#425).

### Changed
- VS Code extension 0.20.1: Mermaid 12, `@vscode/vsce` 4, `ovsx` 1.2, test files are now typechecked (#530).
- CI: the Python 3.9 job runs on `ubuntu-24.04` ahead of `ubuntu-latest` moving to 26.04; Actions bumped to checkout 7, setup-node 7, setup-python 7.

### Added
- GitHub Pages landing site with `llms.txt`, structured data and a sitemap (`site/`, deployed from `main`).
- README: CI, npm, Marketplace and Open VSX badges; about 45 stale facts corrected; the AI data-handling note now lists everything `auto-triage` and `plan-status --llm` send.
- `SECURITY.md`: covers AI-prompt input, `doctor --fix`, `notes-vcs`, `plan-branch push` and the extension's terminal spawn. Secret scanning and push protection are enabled.

## 2026.10.06+6e60f8e — 2026-10-06 (#522)

ci(npm): publish with trusted publishing (workflow renamed to npm-publish.yaml)

CI-only release: moves npm publishing to trusted publishing so the CLI can be published again. No runtime or extension changes.

### Changed
- **npm publishing uses trusted publishing (OIDC)** instead of `NPM_TOKEN`. The org token was rejected by npm (a publish `PUT` returned `404`), and npm is restricting 2FA-bypass tokens for direct publishing, so a fresh token would fail the same way. The workflow gets `id-token: write` and npm >= 11.5.1 (#519).
- `setup-node` no longer injects a placeholder `NODE_AUTH_TOKEN` that npm would use instead of the OIDC login (#520).
- The workflow file is renamed `npm-publish.yml` → `npm-publish.yaml` to match the trusted publisher registered on npmjs.com, which cannot be edited; the release runbook in `AGENTS.md` says so (#521).

### Why a release
GitHub only lets a workflow be run by name once its file is on the default branch, so the renamed workflow must reach `main` before `@stylusnexus/work-plan` can be published. This publishes nothing by itself.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.10.06+d7edb01 — 2026-10-06 (#509)

feat: dependency preflight, stale-track lens, label search, frontmatter comment preservation (ext 0.20.0)

Production deploy of `dev` (14 changes since the last release). Extension **0.20.0**; CLI version is stamped by the release workflow.

### Added
- **Dependency preflight.** `doctor` now checks that the machine can run work-plan: Python 3.9+, `git`, `gh` and its sign-in, mikefarah `yq` (a missing and a wrong `yq` are separate checks), config, `notes_root` and plan-branch worktrees. Each failure names its fix. Both installers now reject Python older than 3.9. VS Code gets **Work Plan: Run Diagnostics** (#427, #506).
- **Stale tracks.** A Stale tracks lens, a Least recently touched sort and `workPlan.trackStaleDays` find active tracks that went quiet; `export --json` carries `last_touched` / `last_handoff` (#428, #505).
- **Label search.** Search Issues matches GitHub labels with a `label:` prefix (`label:security`, `label:priority/%`); issues in the export carry their label names (#429, #507).
- **`milestone-drift`** audits `next_up` against GitHub state and milestones, and runs inside `hygiene` (#489, #490).
- **CI:** a lockfile integrity gate for `vscode/package-lock.json` (#500) and a Dependabot config that targets `dev` (#498).

### Fixed
- **Frontmatter comments survive writes.** Every write used to delete all YAML comments in a track; unchanged frontmatter is now kept byte-for-byte and changed keys are edited in place. Also adds `lift-rationale` and a warning when comments cannot be preserved (#491, #492, #497).
- **`coverage` and `reconcile`:** a `github.labels` override no longer hides a track's own `track/<slug>` label, and `coverage` splits untracked issues into already-labelled and genuinely unassigned (#493, #504).
- **`notes-vcs`:** an auto-commit no longer sweeps in files you had already staged (#441, #503).
- **`--private`** is rejected by every command that does not implement it, and the `hygiene` docs list all five steps (#434, #501).
- **`brief`** reads each branch once instead of once per track, and no longer crashes on a track with an empty `last_handoff` (#421, #502).
- **VS Code:** Suggest Tracks (with AI) hands the prompt to Claude Code or the clipboard instead of doing nothing visible (#496).

### Changed
- **Behaviour change:** `doctor` in text mode now exits **0** healthy, **1** warning, **2** blocking; a config that cannot load exits 2 (was 1). `--json` still exits 0 and gains `status` and `checks`.
- Vscode security dependency bumps: js-yaml, fast-uri, dompurify, mermaid, undici, linkify-it, brace-expansion (#499).
- **Docs and process:** `AGENTS.md` is now the canonical agent instructions (`CLAUDE.md` points to it); the extension changelog is backfilled for 0.19.5 to 0.19.10 and a test now fails CI when it drifts from `package.json` (#508).

### Verification
Full local gate on the release candidate: Python suite 1622, installer suites, Python 3.9 lint, extension typecheck + 933 tests + production build, lockfile gate. Not verified: label search against live GitHub data (GitHub was rate-limiting at the time; it was verified in a real VS Code extension host against a stand-in CLI).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011bt49AikR55CYFGboCkzzJ

## 2026.08.09+a68a27e — 2026-08-09 (#487)

fix(auth): a transient gh probe failure no longer looks like being signed out (ext 0.19.10)

Returning to a sleeping laptop could greet you with a **"Not signed in to GitHub"** banner and an empty tree while `gh` was perfectly authenticated. Fixes that at the root, in both the CLI and the viewer.

### The bug

`gh auth status` validates your token over the **network**, so a reconnecting VPN or a waking machine makes it exit non-zero — and `gh` reports the cause as `The token in keyring is invalid.`, which is untrue. The CLI read any non-zero exit as a logout, and the viewer marked that verdict authoritative, wiping the tree and prompting a sign-in nobody needed. The viewer's existing "transient probe error → keep the tree" guard could never fire, because the most common real-world failure was misfiled as a definitive logout.

The same defect meant a multi-account `gh` setup broke: `gh` exits non-zero if **any** configured account fails validation, so one stale account read as a logout of the healthy active one.

### CLI

- `auth-status --json` gains a **`probe_ok` trust flag**. Only two verdicts are authoritative: a clean exit 0, and the explicit "not logged into any GitHub hosts" message. Validation failures, timeouts, and unrecognised exits are indeterminate — *unverified*, not *signed out*.
- New exit code **`3`** for an indeterminate probe (`0`/`1`/`2` unchanged, so `rc == 0` remains the usability gate).
- Terminal output for that case no longer tells a signed-in user to run `gh auth login`; it relays gh's own diagnosis instead.

### VS Code extension (0.19.10)

- Honours `probe_ok` and stops discarding the CLI's error reason. When the field is absent it recognises gh's validation-failure wording directly, so **the fix works against an already-installed CLI** — `MIN_CLI_VERSION` deliberately stays at `2026.07.15`.
- **The last-good tree now persists across window reloads** (globalState, version-stamped, 7-day age cap, throttled to one write per minute, 4 MB size cap). Without this, a cold window had no cache to protect — which is why the banner returned every single time.
- The "couldn't verify" banner and toasts lead with **"you have not been signed out"** instead of blaming missing CLI dependencies.
- A genuine `gh auth logout` still shows the real sign-in banner.

### Verification

Exercised against real `gh` (network blocked via an unreachable proxy; genuine logout via an isolated `GH_CONFIG_DIR`) through the extension's real `checkAuth`:

| scenario | authenticated | probeOk | banner | tree |
|---|---|---|---|---|
| network up | true | true | none | shown |
| network blip | false | **false** | couldn't-verify | **kept** |
| real logout | false | true | not-signed-in | cleared |

858 extension tests, 1449 + 21 Python tests, `tsc --noEmit` and production build clean.

Closes #485. Ships ext **0.19.10** + an npm CLI publish (CLI changed).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01R7g4UeZgVFkKymkM4Q7Zn6

## 2026.07.23+e8b226f — 2026-07-23 (#476)

feat(vscode): clarify and reorganize the track right-click menu (ext 0.19.9)

Reorganizes the VS Code track context menu by how often each action is used, and renames the misleading labels. Extension-only — the CLI is unchanged (no npm publish).

### Clearer labels (intent over mechanism)
- **Sync Issue States from GitHub → Refresh Track from GitHub** — users hunt for "refresh"; the old name hid the action.
- **Mark for Cleanup → Mark as Stale 🧹** — it writes a reversible flag and deletes nothing; moved out of the destructive group where it read as a delete.
- **Set Next-Up Order → Change Next-Up Ranking** — it's ranking *config*, not a next-up list edit; the old name collided with the two list-setting actions.
- The two next-up methods are now a matched pair: **Set Next-Up (pick manually)** / **Set Next-Up (auto-suggest)**.
- **Add Issue to Track (owned)** vs **Reference Issue from Another Track** now state ownership explicitly.

### Reorganized by frequency (YAGNI)
- Daily verbs surfaced at the top; the eight rarely-touched/config actions tucked behind a **More Actions ▸** submenu.
- **Delete Track (Permanent)** is now the only item in the fenced danger zone; **Close** and **Archive** (reversible/archived, not deletions) move to a lifecycle group.

### New help & orientation affordances
- **What Do These Actions Do?** menu entry opens the track-actions reference in a browser.
- The track hover tooltip gains a `📍 Next up: …` glance and a `Left-click: open panel · Right-click: actions & refresh` hint — context-menu items can't carry tooltips, so this is the only hover surface.

### Docs
- `vscode/README.md` track-actions section rewritten to cover all 20 actions, including the "when do I use it?" answers for label-drift, ranking, and owned-vs-reference.

### Verification
- `npm run typecheck` clean · **827/827 tests pass** · production build succeeds · rendered menu structure matches the design.

VS Code extension bumped 0.19.8 → 0.19.9 (Marketplace + Open VSX both at 0.19.8).

## 2026.07.20+b7fed72 — 2026-07-20 (#473)

fix(handoff): treat github.references as tracked scope on convergence tracks

Convergence tracks (`github.issues: []` + cross-track `github.references`) were invisible to `handoff`, which read only owned issues. This deploy makes referenced issues legitimate tracked scope in the handoff paths, without ever promoting them to owned issues.

### Fixed
- **`handoff` now surfaces referenced open work.** A convergence track no longer reports *"WHAT'S STILL OPEN: (no open items — track may be ready to close)"* — `handoff` fetches live GitHub state for the full scope (owned `github.issues` + `github.references`) and rolls it up, so cross-track release scope shows correctly.
- **`handoff --set-next` is usable non-interactively on a convergence track.** Referenced issues are no longer flagged as duplicate-membership collisions just because they are `next_up` on their owning specialist track, so `--set-next` no longer prompts *"Apply anyway? [y/N]"* and skips in a non-interactive shell. Ordinary duplicate protection for genuinely non-referenced numbers is unchanged.

### Guarantees preserved
- Ownership is never rewritten: references stay in `github.references`, never copied into `github.issues` or the canonical body table (`sync_missing_rows` remains owned-scoped).
- `orient` and the export/viewer read model already handled references (separate `reference_rollup`); regression tests now lock that behavior alongside the handoff fix.

### Internal
- New `reference_numbers` / `scope_issue_numbers` helpers in `lib/tracks.py` (owned wins on dedup, mirroring the export path).
- Focused regression tests for handoff, orient, export, and the scope helpers. Full suite: 1442 passing.

## 2026.07.19+10ab480 — 2026-07-19 (#471)

chore(vscode): bump to 0.19.8 for track-counts wording fix

### Changed
- vscode: bump to 0.19.8 and update the Marketplace Status section, carrying the track-counts wording fix (#468) onto `main`.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>

## 2026.07.19+2afdfb8 — 2026-07-19 (#469)

fix(vscode): disambiguate owned vs. referenced open counts in track row

### Fixed
- vscode: track tree rows for convergence tracks reworded their counts label from `N open · X references (Y open)` to `N owned · Y of X referenced still open`, fixing a wording collision where "open" was used for two different scopes (issues the track owns vs. issues it references elsewhere) and read as self-contradictory.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>

## 2026.07.19+8d14b70 — 2026-07-19 (#467)

fix(vscode): surface reference open count on zero-owned convergence tracks

### Summary
- Fixes the VS Code sidebar tree row for a track with zero owned issues but open cross-track references — was `0 open · 34 references`, now `0 open · 34 references (17 open)`.
- Extracted counts formatting into a new pure, tested `trackCountsLabel()` in `treeModel.ts`.
- Tooltip updated to state the open/total split.
- Extension bumped to 0.19.7.

Found live while dogfooding #462's `demote-to-reference` migration — VS Code-only, no CLI changes.

Closes #465

https://github.com/stylusnexus/work-plan-toolkit/pull/466

## 2026.07.19+5f8b6a2 — 2026-07-19 (#464)

feat: add demote-to-reference migration for over-owned convergence-track issues

### Summary
- Adds `work-plan demote-to-reference <issue-num>... <track> [--repo=<key>]` — migrates issues a track lists in `github.issues` purely for count-surfacing into `github.references`, once a specialist track already owns them (cleanup step after #458's cross-track references).
- All-or-nothing preflight: refuses (no changes) if any requested issue isn't currently owned by the target, or has no other active owning track in the same repo — never creates an orphan. Already-referenced issues are skipped (idempotent), not refused.
- CAS-guarded, single-write migration primitive (`guarded_demote_write`/`demote_fingerprint`), reusing the existing confirm-token / shared-tier-rebase guard patterns.
- No VS Code extension changes — this is a CLI-only feature.

Closes #462

https://github.com/stylusnexus/work-plan-toolkit/pull/463

## 2026.07.19+708eb40 — 2026-07-19 (#461)

feat: model cross-track issue references without transferring ownership

### Added
- **Cross-track issue references** (#458): a track can now point at an issue owned by *another* track for coordination visibility via `github.references`, without transferring ownership — `github.issues` stays the sole ownership list used by slot/move/reconcile.
- New CLI: `batch-slot <issue>... <track> --reference` (mutually exclusive with `--move`).
- New VS Code command **Add Cross-Track Reference**, a **· N references** sidebar badge, and a **Referenced issues** table in the detail panel (capped and collapsible like the owned-issues table).
- VS Code extension bumped to v0.19.6.

### Fixed
- `dedupe-tiers --apply` could permanently delete a private track whose only content was cross-track references — `issue_refs()` now accounts for `github.references`.
- Reference writes had no compare-and-swap staleness guard, unlike ownership writes — added `references_fingerprint` + `--expect` support.
- `batch-slot --reference` could add an issue to `references` even when the track already owned it via `issues`, leaving a duplicate entry on disk.
- A cross-track reference's closed state could silently remove an unrelated entry from a track's own `next_up` list.
- References dropped `in_progress` / `blocked_by` / `blocking` on export, unlike owned issues.
- The VS Code detail view's referenced-issues table silently capped at 50 rows with no way to see the rest.
- The milestone-mismatch advisory was unintentionally skipped for `--reference` adds.

## 2026.07.18+657ad04 — 2026-07-18 (#457)

chore(vscode): bump to 0.19.5

### Changed

- `vscode/package.json` and the `vscode/README.md` Status line bumped to 0.19.5, ahead of publishing the GitHub-fetch-error-propagation fix (#454/#455) to the VS Code Marketplace and Open VSX.

PR: #456

## 2026.07.18+a345203 — 2026-07-18 (#455)

fix: surface GitHub fetch failures instead of false-empty results

### Fixed

- `fetch_open_issues()` no longer converts a failed GitHub fetch (bad repo, timeout, non-zero `gh` exit, malformed JSON, rate-limiting) into an indistinguishable empty list. `coverage`, `auto-triage`, `list-open-issues`, and `export` now report the failure explicitly instead of silently claiming "no open issues" / "full coverage."
- `export --json` gains an additive `github_fetch_errors` field; the VS Code extension retains a repo's last-known Untracked bucket and shows a "⚠ GitHub fetch failed" warning instead of implying zero untracked issues, and Suggest Tracks warns distinctly on a fetch failure rather than claiming full coverage.

PR: #454

## 2026.07.16+bcb403e — 2026-07-16 (#453)

chore(vscode): bump to v0.19.4 for the changelog tab

### Changed

- VS Code extension bumped to 0.19.4 — republish only, no extension code change. Bundles the new `vscode/CHANGELOG.md` (added in the previous deploy, #450) so the Marketplace listing's Changelog tab actually reflects it — the tab only refreshes on a new publish, and 0.19.3 was packaged before that file existed. Paired with the CLI release already on `main` (yq capability check #433, `brief`/`export` batching #420/#424/#422).

## 2026.07.16+015434c — 2026-07-16 (#451)

fix(installer): yq capability check + brief/export perf batching

### Fixed

- Both installers only checked that a command named `yq` exists — an incompatible implementation (e.g. kislyuk/yq, the Python jq wrapper) passed that check and then failed at the first config/frontmatter read. Both installers now run a trivial JSON/YAML round-trip probe before any install writes, rejecting incompatible `yq` shims with a clear remediation message. (#433)
- `export --json`'s `untracked` array ordering was silently nondeterministic (a set iteration order that varies with Python's hash randomization) — fixed to a first-seen-order list. Found and fixed alongside #424.

### Changed

- `brief` now groups active tracks by repo and fetches issue state + recent issues once per repo instead of once per track — a 10-track, one-repo brief made 20 GitHub operations where 2 repo-level fetches suffice. (#420)
- `export --json` now fetches per-repo visibility and open-issue state concurrently (bounded thread pool) instead of serially — measured 20.0s → 9.8s on 6 real repos. (#424)
- `export --json` now batches linked plan-badge git history per local clone (reusing plan-status's existing #391 batching machinery) instead of one git spawn per declared path per doc. (#422)

### Added

- `vscode/CHANGELOG.md`, so the Marketplace listing shows a Changelog tab (previously only Details/Features/Dependencies) — seeded with the last 3 published versions.

All four functional changes verified against real GitHub/git data (not just mocks) with before/after output diffs showing zero behavior change; full test suite green (1364 CLI tests + 21 installer/root tests); each PR passed an independent code review pass with no unresolved findings.

## 2026.07.16+e76ad81 — 2026-07-16 (#444)

chore: post-merge follow-ups for doctor release (#439)

### Summary
- Bump VS Code `MIN_CLI_VERSION` to `2026.07.15` to match the CLI's `doctor` subcommand release
- Bump `vscode/package.json` to `0.19.3` and update `vscode/README.md` Status section for the config-drift-detection feature

Follow-up commits to the already-merged #442 (doctor config-drift detection, #439), required before the VS Code Marketplace publish step of this release.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.07.15+cc41310 — 2026-07-15 (#443)

feat: doctor subcommand — config-drift detection + VS Code status-bar hook

### Added
- `work-plan doctor [--json] [--fix]` — detects drift between `config.yml`, local git clones, GitHub, and `notes_root/` track frontmatter (a renamed local folder or GitHub repo config.yml no longer matches, a non-git local path, duplicate entries, an invalid/missing notes_root, an orphaned notes folder, or a stale per-track `github.repo`). `--fix` corrects the two mechanically-safe cases (a GitHub-confirmed rename, a stale track slug) and always re-scans afterward.
- VS Code: a quiet status-bar indicator runs the same scan at activation and shows nothing when config is clean; click it to see the report in the "Work Plan" output channel.

### Fixed
- The exact failure mode that silently broke Auto Focus Repo for a renamed project earlier this session (`musical-family-trees` → `soundstellation-trees` locally and on GitHub, with `config.yml` never updated) — `doctor` catches and can auto-correct this class of drift.

Closes #439

## 2026.07.13+6341563 — 2026-07-13 (#438)

fix: harden plan paths, repo identity, and installers

## Security and correctness

- contain plan/spec discovery, stamping, exported plan links, and shared-track creation within their configured repository roots; atomic stamp replacement prevents hard-link write-through (#195)
- preserve repository-qualified track and issue identity throughout the VS Code graph, detail selection, and write actions (#430)
- preserve unmanaged or user-modified launchers using content-verified ownership markers, abort incomplete installs, and add native Windows installer coverage (#431)

## Distribution updates

- document the new guarantees in the npm-facing root README
- bump the VS Code extension to v0.19.2 and update its Marketplace README
- publish the CLI to npm, publish v0.19.2 to VS Code Marketplace/Open VSX, then repin and refresh the agent-plugins catalog README after tagging

## Verification

- Python unit suite: 1,260 passed
- VS Code: typecheck, 797 tests, production build, and VSIX package passed
- native installer regressions: Unix passed locally; Windows passed in CI
- npm package dry run and Python 3.9 syntax lint passed
- compromised-package catalog scan and npm audit reported zero findings

## 2026.07.10+92f8eef — 2026-07-10 (#419)

fix: brief no longer crashes on mixed next_up; least-privilege allowed-tools scoping (#415, #417)

Release covering three merged PRs since v0.19.0.

## Fixes
- **`brief` crash on mixed `next_up` (#417).** `brief` / `brief --repo=<key>` raised `TypeError: '<' not supported between 'str' and 'int'` for any track whose `next_up` frontmatter mixed issue numbers with a non-issue token (e.g. an epic name like `golden-path-v2`). A new `_numeric_refs()` helper unions the ref lists, keeps only int issue numbers (string tokens aren't fetchable issues), and sorts. Regression test added; full suite 1246 green.

## Hardening
- **Least-privilege `allowed-tools` scoping (#415).** `work-plan` and `repo-activity-summary` now declare `allowed-tools` frontmatter, so Claude Code grants a scoped allowlist (`Bash(work-plan:*), Bash(python3:*), Write` and `Bash(gh:*)`) instead of unrestricted Bash. Documented in README, SECURITY.md, and the architecture security sections.

## VS Code extension
- **v0.19.1** — republished for version parity; extension code unchanged (this release is the CLI `brief` fix + the scoping). Status/changelog updated in `vscode/README.md`.

## Chore
- Slot design-issue #386 into the `cli-viewer-cross` track.

Ships via: version-bump (main) → npm CLI publish → VS Code Marketplace/Open VSX (v0.19.1) → agent-plugins catalog repin.

## 2026.07.03+7d98e1e — 2026-07-03 (#414)

feat: track lifecycle (mark/archive/delete) + plan restore + yq auth fix

VS Code extension **0.19.0** + CLI. Ships three merged pieces.

### Added
- **Track lifecycle — mark / archive / delete** (#329, #328, #330). `mark-cleanup` (reversible 🧹 frontmatter flag + hygiene callout); `archive-track`/`unarchive-track` (reversible set-aside into `archive/parked/`, git-aware, with a viewer **Show Archived Tracks** toggle); `delete-track` (removes the `.md` only — **never touches GitHub issues** — behind a hard modal, type-to-confirm on shared tracks, honest permanent-vs-recoverable messaging). New shared `restore_from_archive` + `git_rm` primitives.
- **Un-archive (restore) a plan** (#388) — `plan-unarchive` + viewer **Restore to Live** on the 📦 Archived folder; the inverse of plan-archive, reusing the restore primitive.

### Fixed
- **A missing `yq` no longer masquerades as "Not signed in to GitHub"** (#410/#411) — the launcher preflight no longer gates `auth-status` behind `yq`, and the viewer distinguishes a failed auth probe from a real sign-out (builds on the #398 `probeOk` work).

### Verification
1242 Python + 759 VS Code tests, tsc + production build clean. The track cluster was code-reviewed (PR #412) — a borderline-critical false-recoverability promise on delete was caught + fixed (message now keys on whether the deletion was actually git-staged).

Genuinely-new since #409: #412 (track lifecycle), #413 (plan-unarchive), plus the #410/#411 yq fix already on dev.

## 2026.06.24+b047035 — 2026-06-24 (#409)

feat(viewer): Plans-view batch + onboarding states + archive correctness

VS Code extension **0.18.0** + CLI. A Plans-view, onboarding, and archive-correctness batch.

### Added
- **Batch Acknowledge / Save-to-Doc / Stamp Baseline** (#396) — multi-select stalled/dead (or any) plans in the Plans view and apply behind one confirm, one refresh per repo, mirroring the multi-select archive. Confirm Verdict stays single-only.

### Fixed
- **Onboarding no longer shows for configured users** (#398) — the auth probe was a hard gate (any `gh` blip wiped the tree to "Connect to GitHub") and "No repos yet" keyed on track count. Now a last-good cache survives a transient probe/load error, and empty-states partition into truly-new (onboarding) / configured-but-no-tracks ("No tracks yet") / load-error ("Couldn't load — Retry"). Preserves the `no-cli` banner from #402.
- **Archive: tracked-staged + gitignored plans handled honestly** (#399, P1) — a tracked plan archives as a staged `git mv` ("commit & push to share"); a gitignored/untracked plan as a plain filesystem move (`archived_local`) instead of a silent "git mv failed". The viewer toast + CLI wording say which.

### Docs
- Freshness pass (#395): README/SKILL/vscode-README cover archive staged-vs-local, batch ack/baseline, and the onboarding states.
- Changelog readability: vscode/README Status restructured into a per-version bulleted list; CHANGELOG sub-heading hierarchy fixed.

### Verification
1202 Python + 758 VS Code tests, tsc + production build clean. Each issue PR-reviewed; the #396 stampBaseline predicate bug was caught + fixed in review.

Commits since last deploy: `1920bf8` (#399), `29caada` (#398), `73af276` (#396), `d270f0d` (#395), plus release/changelog prep.

## 2026.06.23+6dce5e4 — 2026-06-23 (#404)

fix(vscode): distinguish missing CLI from "not signed in" (#402)

VS Code extension **0.17.2**. CLI unchanged (npm publish skipped).

### Fixed
- **Misleading "Not signed in to GitHub" banner (#402).** In a Remote-WSL window (`code .` from WSL), the extension host runs inside WSL and spawns the `work-plan` CLI there. A CLI installed only on Windows ENOENTs, and `checkAuth` was swallowing that into a false "not signed in" state even though `gh` was authenticated. The viewer now distinguishes three causes — **missing CLI** (new "work-plan CLI not found — install it" banner, calling out the WSL/remote "install it where the host runs" gotcha), **gh not installed**, and **not signed in** — each with its own banner + activation toast + Retry message.

### Docs
- README + vscode/README: WSL / Remote-SSH / dev-container install guidance — the CLI (and `gh auth`) must live in the same environment as the extension host.

### Internals
- `CliError.notFound` flag (set on the ENOENT branch only); `AuthState.cliPresent`; a 4th `workPlanGitHubAuthed` context state `"no-cli"` (checked before gh).

### Verification
751 tests pass, tsc clean, production build clean. Code-reviewed (PR #403) — 0 critical/important findings; the 4-state banner machine partitions cleanly (exactly one banner per state).

Commits since last deploy: `4f506e3` (#402 fix, via #403), `d2e8cad` (release prep).

## 2026.06.22+f62c4cc — 2026-06-22 (#401)

fix: free-text track blockers (graph bomb + brief relay)

Ships the free-text-blocker fix to production (VS Code extension **0.17.1** + CLI).

A `blockers:` frontmatter entry can be a free-text note, not just an issue number. `Track.blockers` was typed `number[]`, so consumers spliced the raw string into numeric positions.

### Fixed
- **VS Code dependency graph** — a prose blocker was spliced into a Mermaid node id (`i_<prose>`) → "Syntax error in text" across the whole graph pane. Free-text blockers now drop from graph edges (the track still shows ⛔ blocked); pure-`#N`/numeric blockers still draw edges.
- **Detail panel** — free-text blockers render as an escaped chip (was an unescaped `#<sentence>`, an HTML-injection hole); a string-form ref like `"#5548"` now dedupes correctly against its same-repo blocked-by edge (was double-rendering).
- **Sidebar badge** — shows `⛔ blocked` for a free-text-only blocker instead of the whole sentence.
- **`brief` / `orient` relay (CLI)** — print a free-text blocker as prose, not `#<sentence>`; the next-up gate now excludes string-form refs correctly.

### How
`Blocker = number | string` + a shared `blockerIssue()` (TS) / `lib/blockers.py` (Python) normalizer. A bare number / `"5550"` / `"#5550"` resolves to an issue ref; any other string is free-text (an embedded `#5550` in prose is deliberately NOT parsed — it's often an active next_up item). Leading-zero and overflow digit strings are rejected.

### Verification
VS Code 750 tests + tsc + production build clean; CLI 1200 Python tests. PR #400 (the dev merge) passed the full matrix.

### Docs
`vscode/package.json` → 0.17.1, `vscode/README.md` Status line, root README blockers note. agent-plugins catalog repin follows post-tag.

## 2026.06.21+1d0cb70 — 2026-06-21 (#397)

perf(plan-status)+feat(viewer): batch git calls + multi-select archive

Combined deploy: a perf hotfix for the Plans-view hang + multi-select batch archive.

### Changes
- **perf(plan-status): batch per-doc/per-path git calls (#391/#392)** — `plan-status` spawned ~1,800 `git` subprocesses on a large repo (one per doc + one per `Modify:` path) ≈ 40s, hanging the VS Code Plans view. Now one chunked `git log --name-only` walk (`paths_last_commit_dates`) serves the doc date, `committed_since`, and the staleness clock. **~40s → ~14s.** Verdicts unchanged; off-tree pathspecs filtered; back-compat fallback for direct callers.
- **feat(viewer): multi-select batch archive (#393/#394)** — `canSelectMany` on the Plans tree; right-click a multi-selection → **Archive Plan…** archives every archivable (shipped/unverified) doc behind one confirm, one refresh per repo, summary toast. Single-select unchanged. New `archivableSelection()` helper.

### Versions
- VS Code extension: 0.16.0 → **0.17.0**.
- npm: derives `2026.6.21` (already published today) → publish with `version_suffix=-1`.
- MIN_CLI_VERSION unchanged (`2026.06.15`).

### Tests
- CLI 1,193 (9 new); viewer 732 (3 new); typecheck + production build clean.
- Multi-select archive manually verified in a VSIX install.

### Follow-ups filed
- #395 (docs freshness — done), #396 (batch Acknowledge/Baseline for non-shipped plans), #388 (un-archive), #386 (manifest).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.21+4cab67a — 2026-06-21 (#390)

feat(plan-archive): archive a shipped plan — CLI + VS Code viewer

Ships #387 — archive a plan/spec doc scored ✅ shipped into `archive/shipped/`, from the CLI and the VS Code viewer.

### Changes
- **CLI:** new `plan-archive --repo=<key> [--draft] [--yes] [--json] -- <rel>` (per-doc, history-preserving `git mv`; refuses non-shipped; skips collisions, never overwrites); `plan-status --archive-shipped [--include-lie-gap]` batch sweep; `plan-status --include-archived` read (tags archived docs in `--json`); new `lib/archive.py` move primitive; `reconcile_actions.archive_dest(kind=)` + `shipped_rows`; discovery `include_archived` pass; footer hint.
- **VS Code viewer (extension 0.16.0):** right-click **Archive Plan…** (gated on a new `archivable` contextValue token so lie-gap + override-confirmed shipped docs qualify); repo **Archive shipped plans…** bulk action; collapsed **Archived (N)** folder per repo; repo "· N shipped" count; post-archive toast with **Show**; palette suppression.
- **Docs:** README (both command tables + Plans view), SKILL.md, vscode/README.

### Provenance
Spec → UX review → Codex spec-review → 13-task TDD build → defect-scan (clean) → code review (fixed a `--yes` no-op). CLI 1184 tests, viewer 729 tests, typecheck + build clean.

### Notes
- `MIN_CLI_VERSION` unchanged (`2026.06.15`); archive degrades gracefully on older CLIs.
- ⚠️ Manual VS Code F5 E2E not run pre-deploy (shipped on explicit authorization).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.19+9cf7cdc — 2026-06-19 (#385)

fix(viewer): repo focus no longer hides other repos; repo-scope toggle + deps security (VS Code 0.15.0)

Production deploy. VS Code extension **0.15.0**; npm CLI republished from the stamped VERSION.

### Viewer: repo-focus regression fixed (#383)
A repo lens (including the #357 auto-focus, previously on by default) filtered the track list but forwarded the full configured-repos list, so every *other* repo was seeded with zero tracks and rendered as **"No tracks yet — add one"** — indistinguishable from a deleted repo. Opening one repo's folder made every other repo's tracks look gone.

- `applyLens` now scopes the forwarded repos to the active lens; the tree's empty-state renders only for a repo genuinely empty in the raw export.
- **`workPlan.autoFocusRepo` now defaults to OFF** — the Tracks view shows every repo on open.
- `autoFocusRepo` reacts to the setting toggling at runtime (no reload needed).
- The per-repo `Repo: X` lens enumeration is replaced by a single state-aware **Select View** toggle — **Focus current repo** ↔ **Display all repos** — which also writes `workPlan.autoFocusRepo` so the default scope follows your last choice.
- The "fetch open issues" toast now says "untracked open issues" (it excludes already-tracked issues, so "no open issues" was false).

### Dependency security (#384)
Transitive bumps clearing 5 Dependabot alerts: `undici` 7.27.2→7.28.0 and `form-data` 4.0.5→4.0.6 (both build-time, via `@vscode/vsce`), `dompurify` 3.4.8→3.4.11 (bundled via mermaid into the shipped webview).

### Verification
- 721 viewer tests pass; `tsc --noEmit` clean; production build + VSIX package succeed.
- Independent code-review pass on the full deploy diff: **SHIP, no blockers** (verified lens/source re-entrancy, `scopeReposToLens` correctness, empty-state guard).
- `npm audit` → 0 vulnerabilities.

### Deploy notes
- VS Code: `vscode/package.json` → 0.15.0, README Status line updated.
- CLI floor unchanged.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.19+ae4eff6 — 2026-06-19 (#382)

fix(vscode): label AI Suggest-Tracks command '(with AI)' to match the offline toast (0.14.2)

VS Code-only label fix. The offline-match toast hints *try Suggest Tracks (with AI)*, but the AI command was titled "Suggest Tracks for Untracked Issues…" with no "with AI" — the hint pointed at a label that didn't exist. Renamed to **"Suggest Tracks for Untracked Issues (with AI)…"** to mirror the **(offline, no AI)** variant.

Ships VS Code extension **0.14.2**. CLI unchanged → no npm republish. CLI floor `2026.06.15`.

## 2026.06.18+d4980a1 — 2026-06-18 (#380)

fix: auto-slot UX hotfix — JSON early-exits, remove enable gate, drop 'heuristic' jargon (0.14.1)

Hotfix for the v0.14.0 auto-slot feature shipped earlier today. One issue surfaced three UX problems; all fixed.

### fix(auto-triage): --json early-exits emit JSON, not human text
**Suggest Tracks** crashed with `could not parse auto-triage JSON` on a repo with **no active tracks** — the CLI's `--json` scan took the "No active tracks found … run group first" early-exit, which printed a bare human line and returned 0, so the viewer's `JSON.parse(stdout)` threw. The "no untracked — full coverage" exit had the same hazard. Both now emit a parseable `{note: "no_active_tracks" | "full_coverage"}` in `--json` mode (human text kept for the terminal), and the viewer shows a "create a track first" / "full coverage" message instead of an error.

### fix(vscode): remove the auto-slot enable gate
`workPlan.autoSlotSuggestions` (default off) hid the Suggested bucket — so running Suggest Tracks produced suggestions the setting then hid, and the command looked like it did nothing. Removed: nothing generates suggestions in the background, so running the command IS the opt-in. Buckets render whenever a scan has produced them. (Kept `autoSlotConfidenceThreshold`.)

### fix(vscode): drop "heuristic" jargon
The offline command is now **"Suggest Tracks for Untracked Issues (offline, no AI)…"**, the tree badge reads "· offline", and the offline toast reports the **real match count** — saying plainly when nothing matched ("all left untracked; try the AI variant") instead of pointing at an empty bucket.

### Ships
- VS Code extension **0.14.1**.
- npm `@stylusnexus/work-plan` (CLI auto-triage `--json` early-exit fix) — same-day republish, needs `version_suffix`.
- CLI floor unchanged (`2026.06.15`).

Tests: CLI 1162 · VS Code 715 · tsc clean.

## 2026.06.18+64ae461 — 2026-06-18 (#376)

feat: proactive auto-slot offer + collision guard, offline heuristic, webview-handler fix

Deploy of the auto-slot feature set plus a critical webview regression fix. Three issues.

### feat: proactive auto-slot offer + collision guard (#241)
Offer to slot untracked GitHub issues into existing tracks, with an AI-suggested destination per issue, and the hard collision-prevention the issue requires. Built in 4 phases:
- **CAS collision guard** — `slot`/`batch-slot` take `--expect=<fp>` (sha256 of the track's issue list); the write re-reads + merges onto fresh frontmatter and aborts `{stale}` instead of clobbering. Preserves concurrent body/other-field edits.
- **Shared-tier rebase guard** — for a track on a `plan_branch`, fetch + `rebase --autostash` onto origin before writing; `{needs_rebase}` abort on un-rebasable divergence. `/security-review`'d.
- **Suggestion engine** — `auto-triage --json` scan + `batch_id` + a v2 abstain-first answers schema (legacy v1 still applies).
- **Viewer** (opt-in `workPlan.autoSlotSuggestions`) — Suggested (one-click Accept) / Needs-review sub-buckets under Untracked; Accept slots through the guard + public-repo modal, branching on stale/needsRebase. 5 commands, fs.watch, dismiss state.

### feat: offline heuristic suggestion mode (#373)
`auto-triage --heuristic` scores untracked issues against candidate tracks on local signals (milestone / track-label / title-scope keyword overlap), abstain-first, and writes the v2 answers file itself (`source: "heuristic"`) — so the Suggested bucket works with no Claude session (lower-trust, offline). New viewer command **Suggest Tracks (offline heuristic)**; heuristic suggestions are flagged lower-trust.

### fix(vscode): webview handlers dead since 0.9.0 (#374)
Escaped quotes in an inline-script template literal collapsed to a `SyntaxError`, killing the entire messaging IIFE — every webview click handler (track select, focus toggle, the 0.12.0 graph zoom/pan/export controls) was silently dead from 0.9.0 onward. Fixed; added a parse-guard test that `new Function()`-checks every inline script so this class fails CI.

### Ships
- VS Code extension **0.14.0** (Marketplace + Open VSX) — 0.13.0 already shipped 2026-06-16.
- npm `@stylusnexus/work-plan` (CLI: the guard, `auto-triage --json/--heuristic`, v2 answers).
- CLI floor unchanged (`2026.06.15`).

Tests: CLI 1159 · VS Code 715 · tsc clean. Cross-language CAS fingerprint verified.

## 2026.06.16+ebd6045 — 2026-06-16 (#370)

feat: repo-scoping (brief auto-scope + viewer auto-focus), reconcile one-click apply, dedupe-tiers

Deploy of the cwd-aware repo-scoping feature pair plus several CLI/viewer improvements bundled since the last release.

### Highlights

**Repo scoping (cwd-aware) — #358 / #357**
- `which-repo` resolver maps a directory to a configured repo (local clone path first, then git remote) — the shared substrate both surfaces use.
- **CLI:** `brief` auto-scopes to the repo of the cwd when `--repo` is omitted (one-line banner; `--repo=all` for the full view; `brief_auto_scope: false` opt-out). Archived-reopen callouts are scoped to the same repo.
- **Viewer:** the Tracks lens auto-focuses on the open workspace folder's repo (by GitHub slug), with a sticky manual override, re-arm on folder change, and a `workPlan.autoFocusRepo` opt-out.

**Reconcile one-click apply — #221**
- The viewer's Check Label Drift preview now offers an **Apply reconcile** action that performs the write through the public-repo leak guard, instead of sending you to a terminal.

**dedupe-tiers — #359 / #361**
- New `dedupe-tiers` CLI command removes private track copies a shared `.work-plan/` twin supersedes (refuses any whose private copy holds issue refs the shared one lacks). The viewer surfaces a read-only ⚠ tier-duplicate advisory naming the command.

**CI — #5**
- `install.sh` is now smoke-tested on Linux in CI (help, real install, `--target` override, `work_plan.py --help`).

**Chore**
- Removed a dead variable in drift detection and pinned the intentional CLOSED-broad / OPEN-narrow asymmetry with tests.

### Surfaces published this deploy
- **npm** `@stylusnexus/work-plan` (CLI changed).
- **VS Code** `stylusnexus.work-plan-viewer` **0.13.0** (Marketplace + Open VSX).
- agent-plugins catalog repinned to the new tag.

CLI floor for the viewer unchanged (≥ `2026.06.15`); all new viewer features degrade gracefully on an older CLI.

## 2026.06.15+488753b — 2026-06-15 (#356)

feat: graph zoom/export, Plans auto-update, native auto-next picker, verdict legend, settings gear

VS Code extension **v0.12.0** + CLI. Five features (each reviewed, CI-green, merged to `dev` individually).

### Features

- **Dependency graph: zoom / pan / fit-to-width + Export SVG/PNG (#216).** The graph is now a pan/zoom viewport — scroll-wheel zoom, drag-to-pan, header buttons (zoom ±, Fit, Reset), and Export as SVG or PNG. Vanilla JS, no new dependency, CSP-clean. Dense maps stay navigable.
- **Plans view auto-updates on git activity (#287).** Committing a stalled plan's declared files clears its "stalled" verdict without a manual Refresh — a per-repo `.git`-refs watcher debounce-rescans only that repo; time-relative staleness re-evaluates on focus. New `workPlan.plansAutoRefresh` setting (default on).
- **Native auto-next picker for Handoff (#274).** Brings the CLI's `--auto-next` to the viewer (its `[Y/n/edit]` TTY prompt can't run under VS Code's non-TTY stdin). New read-only `handoff --suggest-next` JSON feed → a pre-checked multi-select QuickPick → writes via the audited `handoff --set-next` path (public-repo confirm + session log).
- **Plan verdict-icon legend + plain labels (#348).** An ℹ️ title-bar button opens a self-demonstrating QuickPick decoding each Plans icon; the tooltip leads with a plain label (lie-gap→"Unverified", etc.); two sharpened shapes (stalled→clock, drift→issue-reopened). The #208 distinct-shape a11y invariant is now test-enforced.
- **Settings gear (#352).** A `$(gear)` button (last nav icon in the Tracks title bar) opens the Settings UI scoped to this extension; also "Work Plan: Open Settings" in the palette.

### CLI

- `handoff --suggest-next` — read-only JSON suggestion feed for the native auto-next picker (no prompt, no write). Shares `_compute_auto_next` with the interactive `--auto-next`.

### Compatibility

- VS Code extension `0.11.1` → `0.12.0`. `MIN_CLI_VERSION` → `2026.06.15` (the native auto-next picker needs `handoff --suggest-next`).

### Verification

All merged with green CI (Tests matrix 3.9–3.12 × ubuntu/macos/windows + typecheck/build/lint). 1080 CLI tests + 661 vscode tests pass. Each feature reviewed by the code-reviewer agent; #216 and #287 had one Important finding each, both fixed before merge.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.15+e3f3cdf — 2026-06-15 (#346)

feat(vscode,export): consistent Edit Fields affordances, untracked-issue fix, npm-12 posture

Deploy of five changes accumulated on `dev`.

### feat
- **vscode**: Edit Track Fields now uses consistent affordances for `launch_priority` (P0–P3 QuickPick) and `milestone_alignment` (suggests existing milestones + type-new/clear escape hatches), matching New Track. (#213 / #345) — ships as extension **v0.11.1**.

### fix
- **export**: a repo whose only track has `issues: []` no longer hides its open issues — `export --json` now computes untracked for every repo that has any track, not just repos with tracked issues. An empty track previously made a repo's open issues vanish entirely (not in the track, not in untracked, and the viewer's trackless fallback shuts off once a track exists). (#342 / #343)

### chore
- **npm**: dropped the redundant `postinstall` script (`scripts/npm-check-deps.js`) so the package is zero-lifecycle-script ahead of npm 12's install-time default-deny; the runtime preflight in `bin/work-plan` already covers the same check. (#280 / #344)
- **deps-dev**: bumped esbuild 0.25 → 0.28.1 in /vscode, resolving the high-severity Dependabot alert (build-time bundler; not shipped). (#294 / #347)
- **vscode**: extension version bump 0.11.0 → 0.11.1.

Commits:
fbf239c chore(deps-dev): bump esbuild 0.25 → 0.28.1 in /vscode (#347)
64857a0 chore(vscode): bump extension to 0.11.1 (#213 Edit Fields affordances)
8c70dda feat(vscode): consistent priority/milestone affordances in Edit Fields (#345)
8dec257 chore(npm): drop redundant postinstall script for npm 12 default-deny compatibility (#344)
73aa009 fix(export): surface untracked issues for repos whose only track is empty (#343)

## 2026.06.15+c80ece1 — 2026-06-15 (#341)

feat: toggle auto next-up per track (#338) — CLI --auto + viewer (0.11.0)

Production deploy: completes #338 — turn auto next-up on/off per track.

### #338
- **CLI:** `set-next-up --auto=on|off` toggles a track's `next_up_auto` flag (standalone or combined with a preset; public-repo confirm-gated). `export --json` `next_up_auto` field reflects the setting.
- **VS Code (0.11.0):** an "Auto next-up: ON/OFF" toggle folded into the "Set Next-Up Order…" QuickPick (✓ current state), and the detail panel's "Next-up order:" row shows `flow · auto` when active.

### Publishes (post-merge)
- CLI changed → **npm** republish (same-day → `2026.6.15-2`).
- VS Code **0.11.0** → Marketplace + Open VSX.
- `MIN_CLI_VERSION` unchanged (`2026.06.14` ≤ deploy VERSION; degrades gracefully).
- Tag + repin the agent-plugins catalog.

### Test plan
- [x] dev CI green; full Python suite 1075 OK; VS Code typecheck + 639 tests + build clean.

## 2026.06.15+a627bc9 — 2026-06-15 (#337)

fix(export): auto-derive next-up so the viewer surfaces the ranking (#326)

CLI-only deploy: closes the #326 viewer gap.

`build_export` now computes the auto next-up via `suggest_next_up` when a track has `next_up_auto: true` (mirroring `brief`/`orient`), so the VS Code viewer — which reads `next_up` straight from `export --json` — finally surfaces the ranked picks instead of just the preset name. Emits a `next_up_auto` flag per track.

### Publishes
- CLI changed → **npm** republish (same-day → `2026.6.15-1`).
- **VS Code NOT republished** (no extension change — the viewer already renders `next_up`).
- Tag + repin the agent-plugins catalog.

### Test plan
- [x] Full Python suite 1064 OK; brief-parity + raw-issues verified in review.
- [x] Live: the track exports `next_up: [1099, 4185, 4228], next_up_auto: true`.

## 2026.06.15+cf5a38f — 2026-06-15 (#335)

feat(vscode): Set Next-Up button in detail panel (0.10.1) + README refresh

VS Code-only deploy.

### What
- **Set Next-Up button** in the track detail panel (#334) — sets next-up from where you're looking, reusing the `workPlan.setNext` command (no picker fallback; resolves the open track). Extension **0.10.0 → 0.10.1**.
- **Docs:** root README VS Code section refreshed to note the viewer's next-up controls (Set Next-Up + the Set Next-Up Order… preset picker), the per-issue in-progress badge, and the blocked-by/blocking dependency surfacing.

### Publishes (post-merge)
- **VS Code 0.10.1** → Marketplace + Open VSX.
- **npm skipped** — the CLI is unchanged since the last deploy (delta is VS Code + docs only).
- `MIN_CLI_VERSION` unchanged (`2026.06.14` ≤ deploy VERSION; the button needs no new CLI surface).
- Tag the deploy + repin the agent-plugins catalog to the new tag.

### Test plan
- [x] dev CI green; VS Code typecheck + 629 tests + build clean.
- [x] No `skills/` changes in the delta (CLI untouched) → npm correctly skipped.

## 2026.06.15+d52d670 — 2026-06-15 (#333)

feat: configurable per-track next-up ordering (#326) + issue-link fix (0.10.0)

Production deploy: the configurable auto next-up feature (#326, all 3 phases) plus the detail-panel issue-link fix.

### #326 — configurable per-track next-up ordering
Replaces the hardcoded next-up ranking with a dependency-aware default + per-track presets.
- **New default ranking:** in-progress-first → milestone → (blocked-by excluded, in-progress exempt) → unblocking fan-out → priority → recency → issue#. Uses #257's `blocked_by`/`blocking` edges (blocked = gate, fan-out = boost) and the in-progress signal.
- **Presets** (`lib/next_up.py`): `flow` (default), `priority-driven`, `backlog` — per-track via `next_up_order: {preset}` frontmatter, with a global `next_up_default` in config.
- **New CLI command** `set-next-up <track> --preset=<p>` (guarded, public-repo confirm-gated). `export --json` emits `next_up_preset` per track.
- **VS Code (0.10.0):** a "Set Next-Up Order…" track-menu QuickPick (writes via the CLI confirm flow) + a detail-panel preset indicator (`workPlan.showNextUpPreset` setting). Degrades gracefully on older CLIs.

### Issue-link fix (was 0.9.2 on dev, ships in 0.10.0)
Detail-panel + search issue-number links now carry a real `https://github.com/<repo>/issues/<n>` href, so clicking opens GitHub even if the webview script is blocked/stale (previously such a click silently scrolled to the top). Adds the missing `font-src` CSP directive.

### Versions / publishes (post-merge)
- CLI changed → **npm** republish (same-day → `2026.6.14-2`).
- VS Code extension **0.9.1 → 0.10.0** (Marketplace + Open VSX).
- `MIN_CLI_VERSION` stays `2026.06.14` (≤ deploy VERSION; the preset feature degrades gracefully).
- Tag the deploy + **repin the agent-plugins catalog** (Codex + Claude indexes) to the new tag.

### Test plan
- [x] dev CI green; full Python suite + VS Code typecheck/test/build all pass (1062 Python, 619 VS Code).
- [x] Pre-deploy check: MIN_CLI_VERSION ≤ VERSION; export perf 9.9s at real scale (no regression); `next_up_preset` emitted.

## 2026.06.14+6579bf7 — 2026-06-14 (#323)

fix(git_state): batch hot-branch detection — fixes multi-minute VS Code reload hang (#271)

Emergency perf hotfix. The 2026.06.14 deploy's #271 hot-branch detection made `hot_issue_numbers` O(branches) in git subprocesses, called once per track. On a large clone (hundreds of feat/fix branches, many tracks sharing it) `export --json` took ~16 minutes — hanging every VS Code reload (the viewer runs export on activation).

Fix: one `git for-each-ref` (tip commit times) + in-memory recency filter, plus a per-clone process memo. **39.7s → 0.33s** per call; **full export 2–3 min → 12s**. Same results.

CLI change → **npm republish** (`2026.6.14` already taken today → `version_suffix=-1`). VS Code extension unchanged → no Marketplace republish.

### Test plan
- [x] dev CI green on the fix merge; full suite 1016 OK
- [x] Verified live against a clone with hundreds of branches

## 2026.06.14+ce7d3fc — 2026-06-14 (#321)

fix(vscode): hotfix MIN_CLI_VERSION gate — 0.9.1 (false CLI-incompatible warning)

Emergency hotfix deploy. v0.9.0 (deployed earlier today) gated `MIN_CLI_VERSION = "2026.06.15"` while the CLI shipped as `2026.06.14`, so every user who updated the extension saw a false **"CLI version may be incompatible"** warning that "Update" could not resolve.

### #257 follow-up
- `MIN_CLI_VERSION` → `2026.06.14` (the deploy that actually added the gated export fields).
- Guard test: the gate can never be set ahead of the repo's own CLI `VERSION`.
- VS Code extension **0.9.0 → 0.9.1**. CLI unchanged → **VS Code-only republish; npm skipped** (CLI `2026.6.14` already published and identical).

### Test plan
- [x] dev CI green on the fix merge
- [x] VS Code typecheck + 603 tests + production build clean

## 2026.06.14+ef58902 — 2026-06-14 (#319)

feat: GitHub-native blocked-by/blocking edges (read-only) + issue-level in-progress (#257, #271)

Production deploy bundling two features that have landed on `dev` since the `2026.06.13` release (main/Marketplace were at CLI `2026.06.13` / VS Code `0.7.1`).

### #257 — surface GitHub-native blocked-by / blocking (read-only)
Reads GitHub's native issue `blockedBy`/`blocking` edges **live** (never cached) and surfaces them read-only — no ordering or status change.
- **CLI:** Issue-only GraphQL fragment (`blockedBy`/`blocking` with connection `totalCount` for truncation), OPEN-filtered into `{number, repo, title}` edges, threaded onto issues; `brief`/`orient` annotate next-up / next-pick / behind-it rows with `⊘ blocked by #N` (cross-repo → `owner/repo#N`), repo-scoped dedupe against manual blockers.
- **VS Code (0.9.0):** `IssueDep` type + `[]`-normalize at the export boundary + `MIN_CLI_VERSION` → `2026.06.15`; same-repo `--x` blocked-by edge in the focused dependency graph; `⛓` disclosure on detail-panel issue rows expanding to `⊘ blocked-by` / `⇒ blocking` chips.
- Read-only: the GitHub-mutation inventory is unchanged. Live authenticated GraphQL gate passed (Issue arm resolves, PR arm doesn't reject, end-to-end parse verified, dependency torn down).

### #271 — issue-level in-progress (the 0.8.0 work, not yet on main)
- **CLI:** `in-progress <n> [--clear]` adds/removes the `work-plan:in-progress` label (public-repo gated); `brief`/`orient` also derive in-progress from a hot `feat/<n>-`/`fix/<n>-` branch.
- **VS Code:** per-issue in-progress badge + Mark/Clear toggle in the detail panel; plus the 0.7.1→0.8.0 follow-up fixes (Close-on-GitHub button render, open-plan webview guard).

### Versions / publishes (post-merge)
- VS Code extension `0.7.1` → **0.9.0** (`vscode/package.json` + `vscode/README` Status already bumped on dev).
- CLI npm: first `2026.6.14` publish (no same-day collision with `2026.6.13`).
- `VERSION` / plugin manifests stamped automatically by `version-bump.yml` on merge.

### Test plan
- [x] dev CI green on the merge commit (Tests + VS Code Extension matrices)
- [x] Python `1014 OK`; VS Code typecheck clean + `602 pass` + esbuild production build clean
- [x] Phase A authenticated GraphQL gate recorded in #318

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.13+22f59a8 — 2026-06-13 (#316)

fix+feat: dark-mode a11y contrast, progress bar (#220) + activity badge (#215), Untracked/close-button fixes

Accessibility + polish follow-up to the 0.7.0 release. VS Code extension **0.7.0 → 0.7.1**.

### Accessibility (dark-mode contrast)
The reported "hard to see in dark mode" traced to `charts.*` ThemeColors (built for chart fills, muted on dark, missing WCAG 1.4.3 3:1 for icons). Swapped the tree's status/verdict icon colors to theme-tuned, list-semantic tokens — blocked/lie-gap → `list.errorForeground`, stalled/drift → `list.warningForeground`, shipped → `charts.green`, parked/dead/ack'd → `descriptionForeground`, plan "active" unified on `charts.blue`. Distinct icon **shapes** still carry the meaning, so nothing is colour-only. Webview: dropped compounding `opacity` on muted text, raised the detail-panel Move/Close action icons to legible-at-rest, extended the forced-colors override, bumped search closed-state weight.

### Features
- **#220** — a labelled open/closed progress bar in the per-track detail card + a `N open · C/T` count in the tree description.
- **#215** — an activity-bar badge: blocked-track count (fallback total open), host-themed.

### Fixes (v0.7.0 regressions)
- **#303** — Fetch Open Issues now excludes already-tracked issues (a tracked issue no longer surfaces under Untracked), and the on-demand fetch cache no longer overrides a tracked repo's live untracked list.
- **#305** — the detail-panel Close-on-GitHub button rendered as a gray box (font-fragile glyph + unstyled); now styled + a reliable glyph.

### Docs
README + vscode/README document the new surfaces; the agent-plugins catalog README was brought current to the 0.7.0 surface in a companion commit.

CI green across the 3.9–3.12 × {ubuntu,macos,windows} matrix + lint + vscode build. CLI 959 tests, viewer 527.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.13+bb0dbea — 2026-06-13 (#314)

feat: Plans-view plan-writes, GitHub issue-close + auth fast-fail, track↔plan link & push-track

A large feature batch (9 PRs) making the VS Code Plans view *act* instead of only report, plus GitHub-path hardening and track-sharing.

### Plan frontmatter writes (#286 — all confirm-gated, frontmatter-only)
- **Confirm Verdict** (`plan-confirm`) — pin a human `verdict_override` to silence a false "shipped but boxes unchecked" lie-gap.
- **Acknowledge & Save to Doc** (`plan-ack`) — a durable, shared `acknowledged` ack (vs the per-machine default).
- **Stamp Baseline — Watch for Drift** (`plan-baseline`) — records the verdict; `plan-status` then flags **drift** when a once-shipped plan silently regresses (declared files deleted/moved).
- Read-only **off-tree manifest** flag — surfaces declared paths that resolve outside the repo.
- Shared, escape-guarded + public-repo-gated frontmatter writer (`lib/plan_fm`).

### Track ↔ plan link (#285)
- A track declares its plan via `plan:` frontmatter; `export` resolves an execution badge; the detail panel offers one-click **Plan** navigation. No fuzzy matching.

### GitHub path
- **Close Issue on GitHub** (`close-issue`, #305) — close an issue (optional comment) from the untracked-issue right-click or a detail-panel row, gated by a mandatory "cannot be undone" modal. Joins `plan-status --issues` (create) as the toolkit's second opt-in, gated GitHub write.
- **Fast-fail auth** (`auth-status`, #307) — a "Not signed in to GitHub" / "GitHub CLI not found" banner + Sign-in path replaces the silently-empty tree.
- **Fetch Open Issues** (#303) — pull a trackless registered repo's open issues on demand into its Untracked bucket.

### Track sharing (#306)
- **Push to Shared Tier** (`push-track`) — promote a private track into the repo's shared `.work-plan/` plan branch and push (public-repo exposure gated).

### Docs/security
- READMEs reframe the GitHub-write posture (two opt-in gated writes: create + close) and SECURITY.md documents the new write surfaces (frontmatter writers, close-issue, push-track).

CI green across the 3.9–3.12 × {ubuntu,macos,windows} matrix + lint + vscode build on every PR; the full dev→main diff was code-reviewed clean (no blockers/highs). CLI 959 tests, viewer 516.

VS Code extension bumped 0.6.3 → **0.7.0**.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.13+d35a663 — 2026-06-13 (#300)

feat(vscode): track-only repos show as a greyed "not registered" row in Plans (ext 0.6.3)

### Summary

Closes the other half of the Tracks/Plans asymmetry (companion to 0.6.2). A repo with **tracks but no `repos:` config entry** can't be scanned by the Plans view — it resolves a local clone by config *folder key*, which a track-only repo lacks — so it was silently absent from Plans while appearing in Tracks.

Plans now lists such repos as a **greyed, non-expandable "not registered" leaf** after the real repo nodes: `circle-slash` icon, "not registered" description, a tooltip explaining why, and a click that launches **Add Repo** prefilled with the slug (and a key derived from it).

### How

- `unregisteredTrackRepos(export)` — a pure, vscode-free helper: distinct, sorted GitHub slugs that tracks reference but `exp.repos` doesn't contain (null/empty excluded).
- New `PlanNode` variant `{ kind: "unregistered"; slug }`; roots render registered repos first, then unregistered leaves.
- Sourced from the **raw** export and kept **separate from the scan list**, so Scan All / the stalled roll-up never try to scan a repo with no registered clone.
- `workPlan.addRepo` gains an optional `{ github, key }` seed, guarded with `typeof seed?.github === "string"` so a menu/palette context can't masquerade as a prefill.

### Tests (plain English)

New `unregisteredTrackRepos` suite: slug absent from repos → returned; slug present → excluded; duplicate track slugs → once; null/empty repo → excluded; missing `repos` field → all returned; all-registered → empty; result sorted.

### Verification

- `npm test` → 477 pass (+7 new)
- `npm run typecheck` → clean
- `vsce package` → clean (1.26 MB)
- code-reviewer pass (scan-path isolation + seed guard confirmed; a README changelog dup it flagged is fixed)

### Scope

VS Code-only — Python CLI unchanged, so **npm publish is skipped**. Bumps extension to **0.6.3**; Marketplace + Open VSX publish via the GitHub Release after merge.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.13+571c7a6 — 2026-06-13 (#298)

fix(vscode): zero-track registered repos now show in the Tracks view (ext 0.6.2)

### Summary

A registered repo with **no tracks yet** (e.g. a just-added `agent-armor`) appeared in the **Plans** view but was missing from **Tracks**. Root cause: the Tracks view renders from the lens-filtered export, and `applyLens` rebuilt the `Export` forwarding only `tracks`/`untracked` — silently dropping the configured `repos` list (#288). So `buildTree`'s empty-repo seeding loop iterated `[]` and zero-track repos vanished under every lens, including "All". The Plans view reads the raw export, so it kept showing them. Same class of bug as the `#99` untracked-forwarding fix, one field over.

### Changes

- `applyLens` now forwards `repos` unchanged (alongside `untracked`).
- Regression test block in `lenses.test.ts` (`#288`): forwards under `all`, forwards under a `repo` lens, undefined when absent.
- VS Code extension bumped **0.6.1 → 0.6.2**; README `## Status` line updated.

### Scope

VS Code-only — the Python CLI is unchanged, so **npm publish is skipped** (same as the 0.5.1 precedent). Marketplace + Open VSX publish via the GitHub Release after merge.

### Verification

- `npm test` → 470 pass (incl. 3 new)
- `npm run typecheck` → clean
- `vsce package` → packages cleanly (1.26 MB)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.13+30f6244 — 2026-06-13 (#296)

fix(vscode): Plans view papercuts (ext 0.6.1)

Extension-only patch (no CLI change; `MIN_CLI_VERSION` unchanged). VS Code extension **0.6.1**.

Post-0.6.0 UX fixes to the new Plans view, from live use:
- **Plans section collapsed by default** so Tracks stays the hot path.
- The **"Scan all repos for stalled plans…" empty-state is clickable** — runs the scan directly (the title-bar icon alone was undiscoverable).
- **Scan All uses a `$(telescope)` icon** instead of `$(search)` (the magnifying glass read as the Tracks Search and was ambiguous).
- **Trimmed the Plans title bar** — Toggle Show Acknowledged moved to the `…` overflow, leaving Scan All + Refresh.

npm publish skipped (CLI unchanged); VS Code Marketplace + Open VSX publish via the release.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.13+627d944 — 2026-06-13 (#293)

feat: Plans view, registered-repo management, list-pickers, Open Track File

Deploy of the 2026.06.13 release. Extension **0.6.0**; CLI floor **2026.06.13**.

### Highlights

#### Plans view (#164)
A new read-only **"Plans"** tree in the VS Code extension surfacing plan/spec docs and their `plan-status` health, loud on the two states that matter to spec-driven work:
- **stalled** — a `partial` plan whose *declared manifest files* have gone cold (no commit within the threshold) = "started executing, drifted off". Keyed off manifest-file git activity, not the (gitignored) plan doc's own date.
- **lie-gap** — scored shipped but its own phase checkboxes aren't ticked.
Lazy per-repo scanning, a cross-repo **"Scan All"** stalled roll-up (bounded-concurrent + streaming), click-to-open, **acknowledge/dismiss** (local, demote-not-hide), and a `workPlan.stallDays` threshold ("Match CLI" / 14/30/45/60/90). CLI side: `plan-status --json` gains `manifest_last_touched`/`stalled`/`lie_gap`/`unchecked_items`/`stall_days` + `--stall-days` flag and config.

### Registered repos are first-class (#288, #290)
`export --json` emits a top-level `repos[]` of every configured repo. A registered repo now appears in the sidebar **even with no tracks** (right-click → **New Track** to start) and in the Plans view if it has a local clone. Full repo management: **Add Repo** (honest feedback, re-add to set local), **Remove Repo**, **Clear Local Path** — destructive actions behind clear blocking modals that itemize what is/isn't deleted.

### Quality-of-life
- **Open Track File** (#211) — open a track's underlying `.md` from the tree or detail panel.
- **List-pickers** (#212, #282) — Move, Set Next-Up, and Add Issue to Track now pick from the known issue list (filterable) instead of retyping numbers.

### CLI data-integrity fixes (#255, #256)
- `reconcile --all` now keys state by `(repo, path)` — no more cross-repo membership bleed on duplicate slugs.
- `refresh-md` skips a track on an incomplete GitHub fetch instead of overwriting valid rows with `(not fetched)`.

### Notes
- `MIN_CLI_VERSION` → 2026.06.13 (the Plans view + repos[] listing need the new export/plan-status fields; older CLI shows a compat warning).
- Deferred follow-ups: #285 (track↔plan nav), #286 (V2 plan writes), #287 (reactive staleness).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.11+cbd3f57 — 2026-06-11 (#278)

fix(vscode): Daily Brief icon + re-entrancy guard (0.5.1)

Small VS Code extension fix — **0.5.1**.

- **fix(vscode): clearer Daily Brief icon + re-entrancy guard** — swap the Daily Brief title-bar `$(list-unordered)` (VS Code's hamburger/list glyph) for `$(checklist)`, and guard re-entrancy so repeat-clicks no longer spawn concurrent `brief` runs + stacked progress toasts.

### Versions
- VS Code extension hand-bumped **0.5.0 → 0.5.1** (`vscode/package.json` + `## Status`).
- **CLI/npm is unchanged** (Python skill untouched) — no npm republish this deploy; only the VS Code extension publishes.

### Verification
- vscode: typecheck clean, 416 tests pass, build OK.

## 2026.06.11+60c2651 — 2026-06-11 (#276)

feat: VS Code extension 0.5.0 — issue search, daily-driver commands, lens/sort indicator

VS Code extension **0.5.0** — a daily-driver + discoverability release. Bundles four feature PRs plus a screenshot refresh.

### Highlights

- **feat(vscode): keyword issue search (#272)** — new **Search Issues…** command (title-bar `$(search)` + palette) matches issue titles across every track and the Untracked bucket with a `%wildcard%` grammar: `%depends%` (contains), `fix%` (starts-with), `%audit` (ends-with), bare word = contains; case-insensitive. Matching is client-side. Results open in a dedicated, reusable **Issue Search** tab (grouped by repo, open issues first) — click a row to open on GitHub, or use the per-row reveal button to jump to the owning track in the tree. Strict-CSP, accessible, theme-adaptive; an "as of `<generated_at>`" line + Refresh & re-run.

- **feat(vscode): daily-driver relay commands (#210)** — **Daily Brief**, **Re-orient (Where was I)**, and **Wrap Up Session (Handoff)** are now runnable from the title bar / track right-click menu / palette, relaying the CLI's verbatim output to the Work Plan output channel. Handoff routes through the public-write confirm flow.

- **feat(vscode): active lens + sort indicator (#209)** — the active filter/sort is surfaced inline under the Tracks view title (e.g. `milestone: v2.0.0 · blocked-first`), clearing when you return to All tracks + default sort.

- **fix(vscode): numeric-aware milestone sort (#268)** — milestone entries in the Select View filter now sort numerically (`v0.5.0` before `v0.10.0`) instead of issue-iteration order.

- **docs(vscode): refresh dependency-graph screenshot (#223)** — community contribution (@Hritik-Kumar-dev): neutral demo-data screenshot showing current 0.4.x/0.5.0 features.

### Versions
- VS Code extension hand-bumped **0.4.2 → 0.5.0** (`vscode/package.json`); `## Status` line + root README updated.
- CLI VERSION (CalVer) + npm version are stamped automatically on this merge.

### Verification
- vscode: typecheck clean, **416** tests pass, production build OK.
- Full Python + vscode CI matrix green on dev.

## 2026.06.11+51bbb9a — 2026-06-11 (#267)

fix(vscode): render visibility×tier badge as Unicode glyphs in the tree

Ships the VS Code extension **v0.4.2**.

### Fixed
- **Visibility × tier badge rendered raw codicon tokens.** The per-track badge emitted `$(globe)` / `$(lock)` / `$(cloud)` / `$(warning)` as literal text in the tree, because `TreeItem.description` is plain text and never resolves `$(icon)` syntax. The badge now uses Unicode glyphs (🌐 / 🔒 / ☁️, ⚠️ for the exposed state) so it renders as intended. The hover tooltip was already correct (themed `MarkdownString`) and is unchanged.

No CLI changes this deploy — viewer-only fix. Extension bumped 0.4.1 → 0.4.2; `vscode/README.md` Status line updated.

## 2026.06.11+b34452d — 2026-06-11 (#265)

feat: canonical plan branch for the shared tier + visibility×tier badge (extension 0.4.1)

Production deploy. Extension bumped to **0.4.1**. Ships the #260 canonical-plan-branch feature (CLI) and the #259 visibility × tier badge (VS Code viewer).

### CLI — shared-tier planning on one canonical branch (#260)

The shared (`.work-plan/`) tier can now be pinned to **one canonical `plan_branch`** per repo, read and written through a dedicated git worktree — so planning lives off your code branches and never pollutes feature PRs or the `dev → main` deploy diff, yet the CLI and viewer always show the canonical plan from any checkout.

- **`plan-branch <init|status|push> <repo>`** — the bootstrap + share command. `init` creates an **orphan** branch (default `work-plan/plan`, like `gh-pages`; `--branch` overrides) with a `.work-plan/` skeleton, or **connects** to a teammate's already-published branch — **local only**. `status` reports exists / published / unpushed. `push` shares it, gated by a confirm token on **public** repos (with `--dry-run` to preview the exposure first).
- Discovery, shared-track creation (`group`/`new-track`), and the dispatcher's auto-commit all route through the plan-branch worktree when one is configured; repos without a `plan_branch` keep the legacy working-tree `.work-plan/` behaviour unchanged.
- Hardened to the notes-vcs data-safety bar across multiple adversarial review rounds: scoped commits (only the paths a command changed, NUL-delimited porcelain so spaced/non-ASCII filenames are safe), branch-verified worktree reuse, the public-repo exposure gate fails closed, and the whole path honours the never-raise contract.

### VS Code viewer — visibility × tier badge (#259), extension 0.4.1

Every tree item now carries a **visibility × tier badge** (🔒 private / 🌐 public repo, ☁ shared tier) that flags the one **exposed** state — a plan committed to a *public* repo's shared tier is world-visible. Theme-adaptive, with a MarkdownString tooltip explaining the state.

### Docs
README gains a "Canonical plan branch" section (with the CI-exclude tip) and a `plan-branch` command-table row; the extension README documents the badge and the 0.4.1 status.

Closes #259, #260.

## 2026.06.11+8c21445 — 2026-06-11 (#258)

feat: viewer UX + accessibility overhaul, notes-vcs safety, CLI clarity (extension 0.4.0)

Production deploy. Extension bumped to **0.4.0** (feature-heavy, non-breaking).

### VS Code viewer — UX
- **De-noised command palette**: commands moved the `Work Plan:` prefix into the `category` field, so titles are clean, searchable verbs; argument-only commands gated out of the palette.
- **Clearer command names**: *Refresh Track Body → Sync Issue States from GitHub*, *Reconcile (preview) → Check Label Drift (preview)*, *Slot Issue into Track → Add Issue to Track*, *Set Next-Up → Set Next-Up & Log Session* (it runs `handoff --set-next`, which also logs a session). CLI `--help` aligned.
- **Frequency-grouped track context menu** with separators fencing the destructive actions, plus **confirmation modals** before *abandon* (Close) and *Rename*.
- **Per-milestone filter**: an explicit *filter* control on each milestone band re-scopes the whole view; the result is clearable straight from its toast.
- **Progress feedback** on every write command.

### VS Code viewer — theming & accessibility
- **Editor-theme-adaptive** webview: Mermaid graph + detail-card colours follow light / dark / high-contrast (via `--vscode-charts-*` tokens + a forced-colors fallback), re-rendering on theme change.
- **Accessibility sweep**: distinct *shapes* for track status (not colour alone), keyboard-operable disclosures and depends-on chips with `aria-expanded`/labels, focus-visible move button, table `scope`/caption semantics, a graph text alternative, and a non-colour `⛔` marker on blocked graph nodes.

### Local history (notes-vcs) — opt-in, hardened
- Opt-in personal version control for the private `notes_root` tier with one-click Undo in the viewer, now with **safety boundaries**: refuses a `notes_root` that has a git remote or is a repo work-plan didn't create; commits **only the files a command changed** (pre-existing edits preserved); Undo/revert is gated on repo ownership + no-remote and on the new commit sitting directly on the previously-seen HEAD.

### CLI & housekeeping
- Clarified `refresh-md` / `reconcile` / `set` vs `handoff --set-next` help text.
- Stopped tracking agent scratch state (`.claude/agent-memory`, worktrees) in this public repo.

Closes #103, #207, #208, #214, #217, #218, #219, #224, #227, #228, #229, #230, #231, #232, #233, #238, #244, #248, #249, #250.

## 2026.06.10+a3d10bf — 2026-06-10 (#222)

feat: rename-track + milestone-ordered tracks (CLI & viewer)

Production deploy. Highlights since the last release:

### `rename-track` (#174)
New `rename-track <old-slug | old@repo> <new-slug>` CLI verb — renames a track's slug: moves the `.md` file (write-new-then-unlink-old, so a failed write leaves the original intact), updates the frontmatter `track` field + `last_touched`, and reuses the public-repo confirm-token gate. Shared tracks get an opt-in `--commit`; `--fix-refs` rewrites sibling tracks' `depends_on`. Surfaced in the VS Code viewer as a **Rename Track** right-click action.

### Milestone ordering within tracks (#101)
A track that mixes near-term and far-future issues now keeps "what's next" above "someday", everywhere it renders:
- **Viewer:** per-track milestone bands are ordered active-milestone-first (the track's `milestone_alignment` band first), not alphabetically.
- **CLI:** the canonical issue table is a single milestone-ordered table with a `Milestone` column (active milestone first, groups divided by a blank row). `refresh-md` re-derives it each run, so it self-heals instead of decaying. Replaces the old multi-section rendering that didn't round-trip.
- No-drift by construction: the markdown table and the viewer both derive order from the one `milestone_sort_key`; the canonicalize → refresh-md round-trip is byte-identical.

### VS Code extension → v0.3.6
Adds the Rename Track action and active-milestone-first band ordering. Marketplace + Open VSX.

### Docs
- CLAUDE.md: cross-project **model-routing** guidance; a deploy note to keep the `vscode/README.md` Status line in lockstep with the extension version.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.10+9dce675 — 2026-06-10 (#203)

fix(security): CLI + VS Code extension hardening (injection fixes, extension RCE)

Security release from a full review of the CLI and the VS Code extension, plus CI and public-repo hygiene. VS Code extension → 0.3.5; npm CLI republished.

### Security fixes
- **yq expression injection** in `set-notes-root` — a path containing `"` could rewrite arbitrary `config.yml` keys. Values now pass to `yq` via `strenv()`/`env()` (#191).
- **git option injection** via dash-led `github.branches` frontmatter → arbitrary file overwrite (`git log --output=`). Dash-led revs are now rejected (#192).
- **VS Code extension RCE** — `workPlan.cliPath` was workspace-overridable and spawned on activation. Now machine-scoped + `untrustedWorkspaces: { supported: false }` (#193).
- **Argument injection** via `--`-prefixed track names — CLI now honours a `--` end-of-options separator and rejects dash-led track filenames; the extension passes positionals after `--` (#194).
- **Hardening**: path-write containment + symlink-write guard (#195); `gh`/`git` subprocess timeouts, repo-slug validation, answers int-coercion (#196); webview confirm-modal consistency, Mermaid label newline handling, CSP/escaper nits (#197).

### Also in this release
- **CI**: GitHub Actions bumped to Node-24 majors (checkout v6, setup-node v6, upload-artifact v7, download-artifact v8) (#190).
- **Public-repo readiness**: CLAUDE.md now tracked for contributors; internal project references + a leaked maintainer path scrubbed repo-wide; SECURITY.md advisory history updated; issue templates + agent-doc cross-links added (#200, #201).

### Versions
- VS Code extension → **0.3.5**
- npm CLI republished (same-day CalVer, `-1` suffix)

Full suite green (Python 657 + lint matrix; vscode typecheck + 335 tests).

## 2026.06.10+a6052bf — 2026-06-10 (#189)

feat: reconcile auto-move + non-TTY hang fix, list --sort, viewer status lens

Production deploy. Ships four issues plus docs and the VS Code extension bump to 0.3.4.

### Fixes
- **#183 — `fix(prompts)`: non-TTY prompt hang.** `hygiene`/`reconcile` launched from the VS Code extension could block forever on a prompt (stdin is an open pipe that never delivers a line and never EOFs). All prompt helpers now fall back to their default when stdin is not a TTY. Adds `reconcile --yes` (auto-apply, local-write only) and `hygiene` forwards it.

### Features
- **#163 — `feat(reconcile)`: label-driven auto-move.** In an `--all`/`--repo` sweep, an issue relabeled from one track to another in the same repo is moved (removed from the old, added to the new) instead of dangling as a FLAG + duplicate ADD. Ambiguous targets stay FLAGs. PUBLIC-repo destinations are skipped under `--yes`.
- **#181 — `feat(list)`: `--sort`.** `list --sort=recent` (by `last_touched`) and `--sort=priority` (P0→P3, recency tiebreak); default keeps discovery order.
- **#180 — `feat(viewer)`: status filter lens.** New Active / Shipped / Parked lens in the VS Code viewer's Select View.

### Chore / docs
- VS Code extension bumped `0.3.3 → 0.3.4` for the status-lens Marketplace + Open VSX release.
- README + vscode/README updated for the new flags and lens.

Full suite green (644 tests).

## 2026.06.09+f25e6e1 — 2026-06-09 (#178)

docs: update READMEs for v0.3.2 features

README updates for the v0.3.2 feature set: move subcommand, depends_on chips, repo-scoped full map.

## 2026.06.09+03c8f5e — 2026-06-09 (#177)

Deploy: repo-scoped full map (v0.3.2)

### Change
The 'Show full map' graph now only shows tracks in the **same repo** as the selected track. Cross-repo tracks share no edges, so showing them together produced noise without value.

- Focus mode: unchanged (neighbourhood of selected track)
- Full map: scoped to selected track's repo

### Version
VSCode extension → 0.3.2

## 2026.06.09+a00489a — 2026-06-09 (#176)

Deploy: Mermaid fix + move subcommand + depends_on surface (#172, #162, #102)

### Changes in this deploy

#### #172 — Mermaid label escaping fix
- Replaced HTML entities with safe literal characters in `mermaidLabel`
- Mermaid 11.x's `entityDecode` was silently undoing all entity escaping, allowing `"]` sequences to break the parser
- Fix: `"` → `'`, `[{` → `(`, `]}` → `)`, backtick → `'`

#### #173 — `move` subcommand + VSCode right-click
- CLI `move` subcommand (source-first: `work-plan move <issue> <from> <to>`)
- VSCode context menu "Move Issue from Track" with QuickPick destination
- Added to `WriteAction` type with full public-repo confirm gate
- 13 CLI tests + 1 VSCode test

#### #175 — Surface `depends_on` in detail panel + README
- New "Depends on:" section in VSCode detail panel with clickable amber chips
- README documentation for cross-track dependencies
- 2 new detail panel tests

### Verification
- 620 Python tests pass
- 308 VSCode tests pass

## 2026.06.09+f86ff30 — 2026-06-09

**Features:**
- **orient**: `--repo=<key>` and `track@repo` disambiguation (#166, closes #129)
- **perf**: batched GraphQL issue fetching — ~9× speedup (#167, closes #106)
- **group/auto-triage**: `--limit=N` flag, default 100 (#168, closes #165)
- **viewer**: detail panel 50-row cap with collapsible overflow (#170, closes #169)
- **docs**: architecture.md + updated READMEs (#171, agent-plugins#2)

**Carried from dev:**
- `depends_on` replaces `related_tracks` for cross-track edges
- `move` subcommand + VS Code Move to track (#162)
- Milestone sections + ordering in canonicalize (#101)

## 2026.06.09+c8a85a8 — 2026-06-09 (#159)

chore(vscode): bump extension to 0.2.1 for batch-slot publish

### Deploy to production

**Commits in this deploy:**
- 736bc40 chore(vscode): bump to 0.2.1 for batch-slot publish

**Files changed:** 1 file, +1 / -1 (`vscode/package.json` version 0.2.0 → 0.2.1)

Lands the version bump that was needed to publish the VS Code extension with batch-slot support. The actual feature code shipped in #158; this aligns main with the published 0.2.1 extension.

## 2026.06.09+530f7e8 — 2026-06-09 (#158)

feat(batch-slot,tracks,vscode): batch-slot command + archived-track dedup

### Deploy to production

**Commits in this deploy:**
- e2a14dd feat(batch-slot,tracks): batch-slot command + archived-track dedup (#131, #140) (#157)

**Files changed:** 8 files, +657 / -8

- `skills/work-plan/commands/batch_slot.py` — new `batch-slot` subcommand (slot multiple issues at once)
- `skills/work-plan/lib/tracks.py` — archived-track dedup logic
- `skills/work-plan/tests/test_batch_slot.py` — 291-line test suite for batch-slot
- `skills/work-plan/tests/test_tracks.py` — archived-track dedup tests
- `skills/work-plan/work_plan.py` — subcommand registration
- `vscode/package.json` + `vscode/src/extension.ts` + `vscode/src/write.ts` — VS Code extension support

**CI:** 587 tests pass · vscode typecheck clean

## 2026.06.09+a6f1298 — 2026-06-09 (#156)

chore(npm): add version_suffix input for same-day republish

### Summary

- Adds optional `version_suffix` input to `npm-publish.yml` (e.g. `"-1"` → publishes `2026.6.9-1`)
- Allows same-day npm republish when the CalVer semver is already taken, without changing the VERSION file
- Used immediately after creation to publish `@stylusnexus/work-plan@2026.6.9-1` (CLI improvements from #151/#152 that landed after today's first npm publish)

### Migrations

None.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.09+f7e5ff5 — 2026-06-09 (#155)

feat(reconcile,hygiene): parallel gh fetches, per-call timeouts, progress indicators

### Summary

- **#151** `perf(reconcile,hygiene)`: parallel `gh` fetches in `reconcile --all` via `ThreadPoolExecutor` (4 workers); per-call 15s timeout per track; `--timeout=N` flag forwarded to `duplicates`; per-step timing in `hygiene`
- **#152** `feat(hygiene,reconcile,refresh-md)`: `[N/total]` progress indicator during `--all` sweeps in all three subcommands; also fixes latent `NameError` in `hygiene.py` step-2 timing (referenced `t2` before assignment)
- New test module: `test_reconcile_readonly.py` — timeout/skip behaviour for single-track and multi-track parallel paths

### Commits

```
8e8a29f feat(hygiene,reconcile): per-track progress indicator during --all sweep (#152) (#154)
2332c49 perf(reconcile,hygiene): parallel gh fetches + per-call timeout (#151) (#153)
```

### Migrations

None.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.09+ac8a3d7 — 2026-06-09 (#150)

docs(readme,skill): clarify refresh-md and hygiene, add read-only callout, vscode README v0.2.0

### Summary

- **SKILL.md + README.md**: rewrote `refresh-md` guidance — removed "you usually don't need this" framing; it's the right tool to run after closing issues. Expanded `hygiene` description to enumerate all three steps (refresh-md + reconcile + duplicates).
- **README.md + vscode/README.md**: added explicit GitHub read-only callout — the toolkit never writes to GitHub; all writes are local markdown files only.
- **vscode/README.md**: added `workPlan.autoRefreshInterval` to the configuration table; bumped Status line from v0.1.0 → v0.2.0 with feature summary.

### Commits

- docs: clarify refresh-md vs hygiene, add read-only callout, vscode README v0.2.0 (#149)

### Test plan
- [ ] README.md hygiene row enumerates all 3 steps
- [ ] SKILL.md refresh-md row says "run after closing issues"
- [ ] vscode/README.md config table includes autoRefreshInterval
- [ ] Read-only GitHub note present in both READMEs
- [ ] Status line in vscode/README.md reads v0.2.0

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.09+5d07d27 — 2026-06-09 (#148)

feat(viewer): auto-refresh, shared-track tier badge, welcome fix + README settings table

### Summary
- **#134 `workPlan.autoRefreshInterval`** — silent background poll on a user-configured interval (0=off, 30s/1m/5m/15m dropdown); timer restarts on config change
- **#137 Tier badge** — shared tracks show `shared N open` in the tree description; tooltip clarifies shared vs private
- **#118 Welcome state fix** — `viewsWelcome` now gated on `workPlanHasRepos` context key (driven from unfiltered data) so a lens that hides all tracks doesn't show "No repos yet"
- **Docs** — VS Code settings table in README; agent-plugins description updated for shared tracks + coverage/auto-triage

Bumps VS Code extension to **v0.2.0**.

### Commits
- feat(viewer): auto-refresh interval setting (#134) (#145)
- feat(viewer): tier badge on shared tracks + welcome state fix (#137, #118) (#146)
- docs: VS Code settings table + tier badge note in README (#147)
- test: fix Windows path separator in test_group_apply + test_init_repo

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.09+21c63ea — 2026-06-09 (#144)

feat(shared-notes,coverage,auto-triage): two-tier tracks, coverage report, AI triage, next_up fix

### What's shipping

#### Major: shared-notes (two-tier track storage)
Track files can now live inside a repo clone (`.work-plan/<slug>.md`, git-synced) alongside the existing private `notes_root` tier. Register a local clone with `init-repo --local=<path>`; tracks route there automatically. Teammates share planning state via `git pull`/`git push`. `--private` opts out per-command.

Phases A–D:
- Phase A: `discover_tracks` unions shared + private; `AmbiguousTrackError` for same-slug-different-repo
- Phase B: `--repo=<key>` / `<track>@<repo>` disambiguation on all write verbs
- Phase C: write-surface routing (`group`, `new-track`, `close`, `init`)
- Phase D: `init-repo` detects existing `.work-plan/` tracks; `new-track --commit`; `export` tier field

#### New: `coverage` command
`/work-plan coverage [--repo=<key>] [--list]` — reports how many open issues are outside the track model. 42% orphan rate measured on a real production repo.

#### New: `auto-triage` command
`/work-plan auto-triage [--repo=<key>] [--apply]` — two-step AI assignment of untracked issues to existing tracks. Complements `group` (which creates new tracks).

#### Fix: closed issues filtered from `next_up` in export
The VS Code viewer was showing closed issues as actionable next-up nodes. Export now cross-references `next_up` against the fetched issue states and removes confirmed-closed entries.

#### Docs
README, SKILL.md, npm description, and VS Code extension description updated with shared-notes setup, group/auto-triage callouts, and `@repo` disambiguation syntax.

---

PRs: #129 (shared-notes phases A–D via #132 #133 #135 #138), #139 (next_up fix), #141 (coverage), #142 (auto-triage), #143 (docs)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.09+f3bc861 — 2026-06-09 (#128)

feat: npm CLI distribution + launcher PATH fix + extension v0.1.1 (screenshots, docs)

Production deploy bundling the post-launch polish: npm distribution for the CLI, the GUI-PATH launcher fix, expanded docs, and the assets/version bump for the extension's `0.1.1` listing refresh.

### CLI — npm distribution
- **`@stylusnexus/work-plan` npm package** (root `package.json` + `scripts/npm-check-deps.js`): ships the Python CLI + launcher so `npm install -g @stylusnexus/work-plan` works (no repo clone). `files`-whitelisted (488 kB, no leaks); pure Python still, no build step. Plus `.github/workflows/npm-publish.yml` (CalVer→semver, `--access public`, `NPM_TOKEN`).
- **Launcher GUI-PATH fix** (`bin/work-plan`): GUI editors (VS Code from Finder/Dock) inherit a stripped PATH without Homebrew, so the CLI's `yq`/`gh` lookups failed and the viewer showed an empty tree. The launcher now prepends `/opt/homebrew/bin:/usr/local/bin`, and resolves symlinks (so the npm global-bin symlink finds its Python). Verified under a simulated minimal PATH.

### Extension — v0.1.1 listing refresh
- **Six listing screenshots** (sidebar, dependency graph, public-repo modal, Untracked bucket, onboarding, command menu) + the README `Screenshots` section.
- **Expanded docs**: a real **Commands & controls** section explaining every command plus **filtering** (Select View lenses) and **sorting**; an **Install** section; status → published.
- **Independent per-registry publish jobs + `--skip-duplicate`** (the resilient `vscode-publish.yml`).
- Version bumped to **0.1.1**.

### Top-level README
- `npm install -g` path in Quick install + the per-platform table; a **VS Code extension** section (Marketplace/Open VSX + cliPath); an **Updating** table; a hero screenshot.

After merge: run **npm-publish** (first `@stylusnexus/work-plan` release) and **vscode-publish** (extension `0.1.1`, now with screenshots).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.09+8c10fe0 — 2026-06-09 (#124)

ci(vscode): Node CI job + Marketplace/Open VSX publish scaffolding (#87 Phase 4)

Promotes the **#87 Phase 4** CI + packaging plumbing to production so the extension's publish pipeline is live on `main`.

- **`vscode.yml`** — the extension's own Node CI (typecheck · `node --test` · esbuild · `vsce package` → VSIX artifact), scoped to `vscode/**`. The Python/Node boundary.
- **`vscode-publish.yml`** — publish job (VS Code Marketplace + Open VSX), **dormant** until a Release is cut or it's dispatched manually; uses the `VSCE_PAT` / `OVSX_TOKEN` repo secrets.
- **`vscode/package.json`** — Marketplace fields (repository, icon, keywords, …) + `package`/`publish:*` scripts + `@vscode/vsce` + `ovsx` devDeps.
- **`vscode/media/icon.png`** (real raster icon) + **`vscode/LICENSE`** (packaged into the VSIX) + the AGENTS.md Python/Node boundary note.

No CLI behavior change; the viewer's runtime is unchanged from the previous deploy. Tests green (Python matrix + the new `vscode.yml` job). After this lands, a `v0.1.0` Release publishes the extension.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.07+e972a11 — 2026-06-07 (#122)

feat: ship the VS Code viewer (Phases 1–3) — see, write, and onboard work-plan tracks (#87)

First production ship of the **`work-plan` VS Code viewer** — the human face of the CLI. Everything below was merged to `dev` incrementally (each PR reviewed + tested); this deploy promotes the whole viewer (Phases 1–3) plus its CLI seam to `main`.

### The viewer (`vscode/`)
**See** — a sidebar tree (repos → tracks: status dot, open count, blocked/next hints, ⚠ badge on public repos), a Mermaid dependency graph + per-track detail panel (focus toggle), **lenses** (filter by repo / milestone / blocked), **sort** (default / blocked / most-open / name), and an **Untracked bucket** per repo (open GitHub issues that no track references — click to open, right-click to slot).

**Act** — edit fields, set-next, slot, close, refresh, reconcile (draft preview), hygiene, and new-track — every action shells to the CLI. A **public-repo confirm modal** ("Write anyway / Keep private") fires before any write into a public (or unknown-visibility) repo and re-invokes with a confirm token; private repos write straight through.

**Onboard** — a cold-start a new user can drive without the CLI: an empty-state welcome with **Add a repo** and **Set notes location** buttons. Config is auto-seeded by the CLI on first run; a loading bar shows during fetches and concurrent refreshes are coalesced (single-flight).

### The CLI seam (`skills/work-plan/`)
- **`export --json`** (schema 1) — the viewer's read surface: every frontmatter'd track + an additive `untracked` list of open-issues-in-no-track per repo; batched GraphQL issue fetch for speed.
- Generic **`set <track> field=value`**, and a **non-interactive + confirm-token mode** for `slot` / `close` / `init` / `init-repo` (explicit flags instead of `input()` prompts), plus new one-shot **`new-track`** and **`set-notes-root`** commands — so the extension drives every write headlessly.
- **`lib/write_guard`** confirm-token gate; `assume_private_when_unknown` config opt-out for all-private teams (public repos always prompt).

### Notable fixes this cycle
- **#112** repo row read "private ⚠ public" (tier + visibility conflated) → fixed.
- **#95** tree loading indicator + single-flight refresh.
- **#99** Untracked bucket (CLI + viewer).
- **#113** opt out of the confirm gate on *unknown* visibility (PUBLIC never suppressed).
- An `applyLens` fix so additive export fields (like `untracked`) survive lens filtering.

### Tests
**448** offline Python (`unittest`) + **275** TS (`node --test`) green; build clean. The Python CI matrix (3.9–3.12 × ubuntu/macos/windows) runs on this PR. A dedicated `vscode/` CI job + Marketplace / Open VSX publishing are **Phase 4** (next).

Issues shipped: #87 (Phases 1–3), #92, #93, #94, #95, #96, #99, #104, #105, #107, #108, #110, #112, #113.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.07+9f049ec — 2026-06-07 (#91)

docs+chore: public-repo doc refresh + broaden .gitignore

Docs/chore deploy (no code):
- **Broaden `.gitignore`** for a public repo: `.vscode/`, `.idea/`, `*.code-workspace`, secrets (`.env*`, `*.pem`), build/deps (`node_modules/`, `dist/`, `out/`, `*.vsix` — for the incoming `vscode/` extension), python envs, logs. Nothing tracked matched (purely preventive).
- **Architecture docs** refreshed for the plugin era (one-engine-two-faces, plugin packaging, plan-status subsystem, corrected install flows, updated counts).
- **CONTRIBUTING.md**: PRs target `dev`; CI is configured; ~250 tests; git-native sharing in-scope.
- **notes/README.md**: corrected stale default-`notes_root` premise.
- **shims**: add `plan-status`; plugin-first framing.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.07+4777cca — 2026-06-07 (#90)

chore: untrack internal planning docs from public repo + plugin-first README

Production deploy. Two things:

- **Remove `docs/superpowers/` from the public repo.** Internal planning (specs/plans/mockups) is kept local going forward — `.gitignore` now excludes `docs/superpowers/`, `docs/specs/`, `docs/plans/`. This untracks the previously-committed files from `main` (local copies retained on disk; they remain in git history, not purged).
- **Plugin-first README** — badges, quick-install (Claude/Codex plugin + script), namespacing note (`/work-plan X` → `/work-plan:X`), marketplace link.

No code changes; full offline suite green (250 + bin test). `version-bump.yml` will bump CalVer + sync the manifests on merge.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.07+46f9db9 — 2026-06-07 (#89)

feat(plugin): Codex plugin manifest + install-paths docs/CI

Production deploy carrying Phase 2 + Phase 3 leftovers.

- **Codex plugin manifest (#86):** `.codex-plugin/plugin.json` (with `"skills": "./skills/"`), so Codex users get a native manifest. Verified: `codex plugin add` installs it (enabled) with both skills in the cache.
- **Install docs + CI (#88):** README three-install-paths section (Claude plugin / Codex plugin / install.sh); `tests/test_bin_wrapper.py` wired into CI (Linux/macOS).

`version-bump.yml` will bump VERSION and sync **both** manifests (`.claude-plugin` + `.codex-plugin`) on merge. After this, the next tag + marketplace `ref` bump publishes the Codex manifest to installed users.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.07+80c7f8c — 2026-06-07 (#85)

feat(plugin): Claude Code plugin packaging (Phase 1) + org-sharing specs

Production deploy of the org-sharing work. Ships:

- **Phase 1 plugin packaging (#83):** `bin/work-plan` launcher, `.claude-plugin/plugin.json` (CalVer), namespaced command suite (`/work-plan:brief` …), self-seeding config, dispatcher-only `install.sh`/`install.ps1` (lockstep), Windows `.cmd` launcher.
- **version-bump manifest sync (#84):** deploys now write CalVer into the plugin manifest(s) alongside VERSION.
- **Org-sharing specs + plans + repo-local `AGENTS.md`** (docs already on dev).

Verified: 250 unit tests + bin test green; real local `marketplace add → install → details` confirmed the namespaced suite with no name collision; CalVer passes `claude plugin validate`.

Post-merge: `version-bump.yml` will bump VERSION + sync the manifest; then this work becomes taggable for the `stylusnexus/agent-plugins` marketplace.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.06+7909ca5 — 2026-06-06 (#82)

feat(status-table): sync missing canonical rows and slot them in frontmatter order (#77, #79)

Production deploy: dev → main. Ships two stacked changes to the canonical issue-table sync.

### What's shipping

- **#77 (#78)** — `refresh-md` and `handoff` now diff frontmatter `github.issues` against the status table and append a row for every newly-slotted issue (previously they only rewrote status cells of existing rows, so the body table drifted from frontmatter silently). Adds `render_issue_row`, `append_rows`, `sync_missing_rows`; live assignee fetch.
- **#79 (#81)** — `sync_missing_rows` now slots each missing row into its frontmatter-order position instead of tacking it onto the end, so the rendered table matches frontmatter ordering (Option A). Existing rows are re-emitted verbatim (minimal diff).

### Files (8)

`commands/canonicalize.py`, `commands/handoff.py`, `commands/refresh_md.py`, `lib/github_state.py`, `lib/status_table.py`, `tests/test_handoff_append_rows.py`, `tests/test_refresh_md.py`, `tests/test_status_table.py`

(The `main..dev` first-parent list shows ~40 commits — phantom diff from prior squash-merges. The genuine deploy is the 8 files above = #77 ∪ #79.)

### Tests

Full suite green (245). `cd skills/work-plan && python3 -m unittest discover tests`

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.04+38a551f — 2026-06-04 (#76)

fix(ci): deploy automation — version-bump on PR-merge, auto-CHANGELOG, docs refresh

### Deploy — fix the version-bump trigger + add auto-CHANGELOG

- **CI fix:** `version-bump.yml` now fires on `pull_request: closed (merged)` (a `gh --admin` merge doesn't emit a `push` event, which is why VERSION stalled at 2026.04.30 since deploys #65/#67/#74) + a `workflow_dispatch` manual fallback.
- **CHANGELOG:** the workflow now prepends an entry from each deploy PR's title/body; `CHANGELOG.md` seeded with the full 34-deploy backfilled history.
- **Docs:** README/SECURITY refreshed for the full plan-status surface (`--llm`, `--archive`, `--issues`, 🧳 foreign), test count 202 → 234.

Once this lands on `main`, the new trigger governs future deploys (auto VERSION bump + CHANGELOG). A manual `workflow_dispatch` will stamp today's VERSION immediately after merge.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## 2026.06.04 — 2026-06-04 (#74)

feat(plan-status): doc/plan liveness tracking (report, stamp, LLM, reconcile, foreign)

Shipped the complete `work-plan plan-status` capability: a read-only liveness report (✅ shipped / 🟡 partial / 💀 dead / 👻 manifest-less / 🧳 foreign), idempotent status-header stamping (`--stamp`), two-step LLM verdicts for prose/ambiguous docs (`--llm`), and gated reconcile actions (`--archive`, `--issues`). Phases #68, #70, #71, #72, #73.

---

### Backfilled history

_Pre-#74 deploys, reconstructed from merged PR titles._

- **2026-05-22** (#67) — fix(handoff): filter closed next_up entries from Suggested first action
- **2026-05-22** (#65) — fix(handoff): attribute commits via body issue refs, not just subject
- **2026-05-19** (#63) — feat(slot): detect prior ownership and prompt to move (#62)
- **2026-05-09** (#61) — fix(reconcile,hygiene): include PRs in label query; graceful multi-repo dupes
- **2026-05-03** (#60) — feat(brief,handoff,orient): surface milestone alongside priority (#58)
- **2026-05-03** (#59) — fix(brief,orient): surface stale closed next_up entries (#57)
- **2026-05-02** (#56) — feat(brief): scope brief and hygiene to one repo via --repo=<key>
- **2026-05-02** (#55) — docs: clarify when refresh-md is actually needed
- **2026-05-01** (#54) — feat(handoff): auto-next skips sibling-claimed issues silently
- **2026-05-01** (#52) — feat(handoff): warn on cross-track next_up collisions
- **2026-05-01** (#49) — ci: add workflow_dispatch to Tests workflow
- **2026-05-01** (#47) — feat(reconcile): clarify vs refresh-md and hint when track looks hand-curated
- **2026-05-01** (#46) — feat(handoff): attribute commits via github.paths globs + soft signal when 0 attributed
- **2026-04-30** (#45) — docs(readme): update for today's surface changes
- **2026-04-30** (#43) — feat(handoff,brief): auto-suggest next_up via --auto-next + next_up_auto
- **2026-04-30** (#40) — feat(reconcile): add --draft for non-interactive preview
- **2026-04-30** (#38) — docs(skill): add reconcile to argument-hint, bump 4→5 essentials
- **2026-04-30** (#36) — chore(reconcile,ci): lock read-only contract + Python 3.9 lint guard
- **2026-04-30** (#33) — feat(reconcile): per-track github.labels override + --reconcile short flag
- **2026-04-30** (#31) — chore(release): wire VERSION constant to a file with auto-bump on main
- **2026-04-30** (#29) — test: assert --version writes only to stdout (not stderr)
- **2026-04-30** (#27) — ci: add windows-latest runner and concurrency cancellation to Tests workflow
- **2026-04-30** (#21) — feat(work-plan): add --version/-v flag
- **2026-04-29** (#20) — docs: add SECURITY.md with reporting policy, threat model, and advisories
- **2026-04-29** (#19) — fix(security): move two-step AI subcommand state out of /tmp (#18)
- **2026-04-29** (#16) — ci: add macos-latest runner to Tests workflow
- **2026-04-29** (#12) — ci: pin mikefarah/yq to v4.53.2 in test workflow and README
- **2026-04-29** (#13) — fix(tests): use future annotations in test_where_was_i for Python 3.9
- **2026-04-29** (#10) — ci: add work-plan unittest workflow
- **2026-04-29** (#9) — docs: honest cross-LLM compatibility matrix + Cursor/Copilot shims
- **2026-04-29** (#8) — docs: add CODE_OF_CONDUCT.md (Contributor Covenant 2.1) (closes #7)
- **2026-04-29** (#2) — docs: add 'How it works' Mermaid diagram + daily rhythm
- **2026-04-29** (#1) — docs: add PR template

