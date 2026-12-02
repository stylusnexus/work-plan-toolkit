// ---------------------------------------------------------------------------
// BackgroundRefreshGate — decides whether a background-triggered refresh
// (timer / track-file watcher / focus catch-up) should run an export (#628).
// Pure: no vscode import, injectable clock. Manual and post-write refreshes
// never consult it.
// ---------------------------------------------------------------------------

/** Minimum time between the end of one export and a background-triggered next. */
export const BACKGROUND_MIN_GAP_MS = 10_000;

/** A watcher event this soon after a write we made ourselves is that write's echo. */
export const WRITE_MERGE_WINDOW_MS = 3_000;

export type BackgroundSource = "timer" | "watcher" | "catchup";

export type BackgroundDecision =
  | { action: "run" }
  | { action: "defer"; retryInMs: number }
  | { action: "drop-write" }
  | { action: "skip-inactive" }
  | { action: "skip-rate-limited" };

export class BackgroundRefreshGate {
  private _lastWriteAt = -Infinity;
  private _catchUp = false;

  private readonly _now: () => number;

  constructor(now: () => number = Date.now) {
    this._now = now;
  }

  /** True while a skipped refresh is waiting for the window to become active. */
  get catchUpPending(): boolean {
    return this._catchUp;
  }

  /** Record that the extension itself just wrote (call at write-refresh start and end). */
  noteWrite(): void {
    this._lastWriteAt = this._now();
  }

  /**
   * @param active whether the window is focused and a Work Plan view is visible
   * @param lastExportDoneAt epoch ms the last export finished, or null
   * @param pausedUntil epoch ms GitHub's rate limit resets, or null (#630)
   */
  decide(
    source: BackgroundSource,
    active: boolean,
    lastExportDoneAt: number | null,
    pausedUntil: number | null = null,
  ): BackgroundDecision {
    // Low GitHub budget (#630): no background export until the reset passes.
    // Manual refreshes never consult the gate. The resume timer in extension.ts
    // fires a catch-up once the reset passes.
    if (pausedUntil !== null && this._now() < pausedUntil) {
      return { action: "skip-rate-limited" };
    }
    if (!active) {
      this._catchUp = true;
      return { action: "skip-inactive" };
    }
    const now = this._now();
    if (source === "watcher" && now - this._lastWriteAt < WRITE_MERGE_WINDOW_MS) {
      return { action: "drop-write" };
    }
    if (lastExportDoneAt !== null) {
      const since = now - lastExportDoneAt;
      if (since < BACKGROUND_MIN_GAP_MS) {
        return { action: "defer", retryInMs: BACKGROUND_MIN_GAP_MS - since };
      }
    }
    return { action: "run" };
  }

  /** When the window becomes active: true exactly once if a refresh was skipped. */
  takeCatchUp(active: boolean): boolean {
    if (!active || !this._catchUp) return false;
    this._catchUp = false;
    return true;
  }
}
