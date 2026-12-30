import * as vscode from "vscode";
import { NO_PR_FILTERS, prRepos, prRows, prRowText, prStatus, prTooltip, STATUS_META } from "./prModel.ts";
import type { PrFilters, PrRepo, PrRow, PrStore } from "./prModel.ts";
import type { Export } from "./model.ts";

export type PrNode =
  | ({ kind: "repo" } & PrRepo)
  | (PrRow & { slug: string; repoKey?: string });

/** The Pull Requests view (#663): repos, then their open pull requests. */
export class PrProvider implements vscode.TreeDataProvider<PrNode> {
  private _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(
    private readonly store: PrStore,
    private readonly rawExport: () => Export | null,
    private readonly focusedRepo: () => string | undefined,
    // A load can report a rate-limit pause; the view message follows it.
    private readonly onLoaded: () => void,
    private readonly filters: () => PrFilters = () => NO_PR_FILTERS,
  ) {}

  rerender(): void {
    this._onDidChangeTreeData.fire();
  }

  refresh(repoKey?: string): void {
    this.store.refresh(repoKey);
    this.rerender();
  }

  async getChildren(element?: PrNode): Promise<PrNode[]> {
    if (!element) {
      const exp = this.rawExport();
      const repos = prRepos(exp?.repos ?? [], this.focusedRepo());
      if (repos.length === 0) {
        const text = exp ? "No configured GitHub repos to show." : "Waiting for Work Plan to load.";
        return [{ kind: "message", text, icon: "info", slug: "" }];
      }
      return repos.map((r): PrNode => ({ kind: "repo", ...r }));
    }
    if (element.kind !== "repo") return [];
    // VS Code keeps the old list on screen while getChildren waits, so answer at
    // once and redraw when the fetch returns (#681).
    const { entry, due } = this.store.peek(element.repoKey);
    if (due) {
      void vscode.window
        .withProgress({ location: { viewId: "workPlan.prs" } }, () => this.store.load(element.repoKey))
        .then(() => this.rerender());
    }
    this.onLoaded();
    const rows: PrRow[] = due && !entry
      ? [{ kind: "message", text: "Loading pull requests…", icon: "loading~spin" }]
      : prRows(entry, this.store.pausedUntil(), this.filters());
    return rows.map((row) => ({ ...row, slug: element.slug, repoKey: element.repoKey }));
  }

  getTreeItem(node: PrNode): vscode.TreeItem {
    if (node.kind === "repo") {
      const item = new vscode.TreeItem(
        node.slug,
        node.expanded
          ? vscode.TreeItemCollapsibleState.Expanded
          : vscode.TreeItemCollapsibleState.Collapsed,
      );
      // VS Code remembers expansion per id; a new id applies the focus expansion.
      item.id = `${node.repoKey}:${node.expanded}`;
      item.iconPath = new vscode.ThemeIcon("repo");
      item.contextValue = "workPlanPrRepo";
      return item;
    }

    if (node.kind === "message") {
      const item = new vscode.TreeItem(node.text, vscode.TreeItemCollapsibleState.None);
      item.iconPath = new vscode.ThemeIcon(node.icon);
      item.tooltip = node.text;
      if (node.action) {
        item.command = { command: "workPlan.prs.follow", title: node.text, arguments: [node] };
      }
      return item;
    }

    const status = prStatus(node.pr);
    const text = prRowText(status, node.pr.title, node.pr.number);
    const item = new vscode.TreeItem(text.label, vscode.TreeItemCollapsibleState.None);
    // Two config keys can share one GitHub slug; the key keeps row ids unique.
    item.id = `${node.repoKey}:${node.slug}#${node.pr.number}`;
    item.description = text.description;
    item.iconPath = new vscode.ThemeIcon(STATUS_META[status].icon);
    item.tooltip = prTooltip(node.slug, node.pr);
    item.contextValue = "workPlanPr";
    item.command = { command: "workPlan.prs.open", title: "Open", arguments: [node] };
    return item;
  }
}
