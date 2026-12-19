// Repo auto-focus decision logic (#357) — pure, no vscode, so it's unit-tested.
// The tree provider and extension activation are thin glue over these.
import type { CliRunner } from "./cli.ts";
import { whichRepo } from "./cli.ts";

/** Who set the active lens. A user choice is sticky; an auto choice is not. */
export type LensSource = "auto" | "user";

/**
 * Whether an incoming lens should replace the current one, given who set the
 * current lens. The only blocked case is an *auto* attempt over a lens the
 * *user* explicitly chose — auto-focus must never fight a human. Everything
 * else applies (user always wins; auto applies over a prior auto).
 */
export function lensShouldApply(current: LensSource, incoming: LensSource): boolean {
  return !(incoming === "auto" && current === "user");
}

/** workspaceState key: the repo auto-focus last resolved for this workspace. */
export const FOCUSED_REPO_KEY = "workPlan.focusedRepo";

/** The slug to focus before the folder lookup answers, so startup never draws
 *  every repo first (#681). Null when auto-focus is off or nothing is stored. */
export function startupFocus(enabled: boolean, remembered: unknown): string | null {
  return enabled && typeof remembered === "string" && remembered ? remembered : null;
}

/** Whether to draw no repos until the folder lookup answers: auto-focus is on,
 *  this workspace has a folder, and no repo is remembered yet. The saved tree is
 *  shared by every workspace, so drawing it now would list every repo (#686). */
export function shouldHoldForFocus(
  enabled: boolean,
  remembered: unknown,
  hasFolders: boolean,
): boolean {
  return enabled && hasFolders && startupFocus(enabled, remembered) === null;
}

/**
 * Resolve the GitHub slug to auto-focus from a list of workspace folder paths:
 * the first folder that maps to a configured repo *with* a github slug wins.
 * Returns null when no folder matches (or every match is slug-less). Folders are
 * probed in order, so a multi-root workspace focuses its first known repo.
 */
export async function pickAutoFocusSlug(
  run: CliRunner,
  folderPaths: string[],
): Promise<string | null> {
  for (const path of folderPaths) {
    const resolved = await whichRepo(run, path);
    if (resolved && resolved.github) return resolved.github;
  }
  return null;
}
