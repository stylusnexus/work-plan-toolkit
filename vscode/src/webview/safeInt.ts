/**
 * Writes a number that came from the export into page or graph text.
 *
 * Export numbers (issue numbers, counts) are typed as numbers but arrive as
 * parsed JSON, so a hostile export can put a string there. Only a safe integer
 * is written as itself; anything else becomes "?", so it can never add markup,
 * break out of an attribute, or change which issue an action names.
 */
export function safeInt(v: unknown): string {
  return Number.isSafeInteger(v) ? String(v) : "?";
}
