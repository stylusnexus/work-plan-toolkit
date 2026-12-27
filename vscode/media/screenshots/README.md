# Screenshots — drop your PNGs here with these EXACT names

These power the README / Marketplace / Open VSX listing. Save each as a PNG with
the exact filename below (case-sensitive). Recommended: **~1200–1600 px wide**,
your dark theme is great, crop tight to the relevant UI.

| Filename | What to capture |
|---|---|
| `sidebar-tree.png` | The **Work Plan sidebar** — repos → tracks, status dots, open counts, the ⚠ badge on the public repo. Use example data, never real private repo names. |
| `dependency-graph.png` | The **Mermaid dependency/flow graph + detail panel** — click a track so it's highlighted, with the issue table/blockers/next-up visible. Example data (`example-org/sample-app`): tracks `project-dashboard`, `project-data`, `release-checklist`. The site copy and `site/assets/og-image.png` show the same view. |
| `full-map.png` | The selected repository's Full Map and issue table, using example tracks and issues. |
| `critical-path-copy.png` | An issue selected in Critical Path, with its trace and the Format and Copy controls. |
| `critical-path-formats.png` | The Format dropdown showing the three clipboard formats. |
| `critical-path.png` | The **Show critical path** view with an issue clicked: columns by steps from startable, the text flow with Copy, red ⛔ / amber ⏳ marks. Captured from example data (`your-org/myapp`), not a real repo. |
| `write-confirm-modal.png` | The **public-repo confirm modal** — right-click `work-plan-viewer` → Edit Track Fields → change status, capture the "Write anyway / Keep private" dialog. |
| `untracked-bucket.png` | A repo's **⊘ Untracked (N)** node expanded, showing open issues in no track (right-click → Slot into a track). |
| `no-project.png` | The Tracks prompt in an empty RSCode window, cropped to the Work Plan pane. |
| `pull-requests.png` | The Pull Requests view with check, review and draft statuses, captured with example data. |
| `onboarding.png` | The **empty-state welcome** — "No work-plan repos yet" with the **Add a repo** / **Set notes location** buttons. (Point `cliPath` at a fresh config to reproduce, or you already have it.) |
| `command-menu.png` | The view-title **`⋯` overflow menu** open — New Track / Add Repo / Set Notes Location / Run Hygiene. |

The Marketplace and Open VSX READMEs update on the next extension release.

The README references these by absolute `raw.githubusercontent.com/.../main/...`
URLs (the Marketplace doesn't resolve relative image paths), so they render on
the listing once committed to `main`. Delete any README reference you don't have
a shot for, so there are no broken images.
