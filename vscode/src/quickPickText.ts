/**
 * Escape text for a QuickPick `label`, `description` or `detail`.
 *
 * QuickPick draws `$(name)` as a theme icon. Issue titles, track names and
 * milestones come from outside the extension, so one containing `$(name)`
 * could show a fake icon. VS Code skips a match with a backslash directly
 * before it and drops that backslash, so the text shows as written.
 *
 * Pure (no `vscode` import) so it is unit-testable.
 */
const ICON_START = /\$\((?=[A-Za-z0-9-]+(?:~[A-Za-z]+)?\))/g;

export function pickText(value: unknown): string {
  return String(value ?? "").replace(ICON_START, "\\$(");
}
