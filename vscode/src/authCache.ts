import type { Export } from "./model.ts";
import { sanitizeNextUp } from "./cli.ts";

// ---------------------------------------------------------------------------
// Last-good tree persistence (#485)
// ---------------------------------------------------------------------------
//
// `gh auth status` makes a live token-validation call, so a momentary network
// failure — waking from sleep, a reconnecting VPN — reports a healthy session as
// signed out. tree.ts already keeps the last-good tree through an untrustworthy
// probe, but only while a tree exists in memory: after a window reload the cache
// is null, so the blip wipes the view and shows a sign-in banner to someone who
// never signed out. That's the "annoying every time I come back" case.
//
// Persisting the last-good export closes it. The snapshot is only ever consulted
// as a fallback — the very next successful refresh overwrites it — so the worst
// case is briefly showing tracks that are a few minutes stale, which is exactly
// what the load-error indicator is for.

/** Bump when the persisted shape changes. A mismatch is dropped, not migrated —
 *  the cost is one refresh, and a mis-read snapshot would corrupt the tree. */
export const SNAPSHOT_VERSION = 1;

/** Past this, a snapshot is misinformation rather than a cache. A week covers a
 *  long weekend offline without resurrecting a tree from a previous sprint. */
export const SNAPSHOT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** A real multi-repo export runs to hundreds of KB, so persisting on EVERY
 *  refresh would push that much through globalState each time — and with
 *  `workPlan.autoRefreshInterval` on, on a timer. The snapshot only has to be
 *  fresh enough to survive a reload, so once a minute is ample. */
export const SNAPSHOT_MIN_WRITE_INTERVAL_MS = 60_000;

/** Refuse to persist beyond this. globalState is a shared per-user store, not a
 *  place to park an unbounded blob; a workspace this large gives up cross-reload
 *  caching rather than degrading the whole editor's state file. */
export const SNAPSHOT_MAX_BYTES = 4 * 1024 * 1024;

export type Snapshot = {
  version: number;
  /** Epoch ms when this was written. */
  savedAt: number;
  export: Export;
  /** Whether the probe that produced this export said we were signed in. Only
   *  ever true for an authoritative success — a negative state is never
   *  resurrected, since we restore the signed-in context key optimistically. */
  wasAuthenticated: boolean;
};

/** The slice of `vscode.Memento` we need, narrowed so this module stays testable
 *  without the vscode runtime. */
export interface SnapshotStore {
  get(): Snapshot | undefined;
  set(value: Snapshot | undefined): void;
}

/** The globalState key. Exported so extension.ts and any future migration agree
 *  on one spelling. */
export const SNAPSHOT_KEY = "workPlan.lastGoodSnapshot";

export function makeSnapshot(
  exp: Export,
  auth: { authenticated: boolean } | null,
  now: number,
): Snapshot {
  return {
    version: SNAPSHOT_VERSION,
    savedAt: now,
    export: exp,
    wasAuthenticated: auth?.authenticated === true,
  };
}

/**
 * Throttle gate for persistence. `lastWrittenAt` is null before the first write
 * of a session, which always goes through so a reload right after startup is
 * still protected. A `now` earlier than `lastWrittenAt` means the clock moved
 * backwards; allow the write rather than wedging the throttle shut.
 */
export function shouldPersist(lastWrittenAt: number | null, now: number): boolean {
  if (lastWrittenAt === null) return true;
  const since = now - lastWrittenAt;
  return since < 0 || since >= SNAPSHOT_MIN_WRITE_INTERVAL_MS;
}

/** Whether a snapshot is small enough to persist. Also the serialisability
 *  check — a value that can't be stringified can't be stored either. */
export function fitsSizeCap(snap: Snapshot): boolean {
  try {
    return JSON.stringify(snap).length <= SNAPSHOT_MAX_BYTES;
  } catch {
    return false;
  }
}

/**
 * Returns the persisted snapshot when it's still trustworthy, else null. Never
 * throws: the store holds whatever a previous version (or a corrupted profile
 * sync) left behind, and a bad snapshot must degrade to "no cache", never to a
 * broken activation.
 */
export function readSnapshot(store: SnapshotStore, now: number): Snapshot | null {
  let raw: unknown;
  try {
    raw = store.get();
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;

  const snap = raw as Partial<Snapshot>;
  if (snap.version !== SNAPSHOT_VERSION) return null;
  if (typeof snap.savedAt !== "number" || !Number.isFinite(snap.savedAt)) return null;
  // Future-stamped means the clock moved backwards; the age check can't bound it.
  const age = now - snap.savedAt;
  if (age < 0 || age > SNAPSHOT_MAX_AGE_MS) return null;
  if (typeof snap.export !== "object" || snap.export === null || Array.isArray(snap.export)) {
    return null;
  }
  if (!Array.isArray((snap.export as Export).tracks)) return null;

  // A snapshot saved by an older build skipped the next_up check that
  // exportJson now applies, so apply it here too before the tree uses it.
  const exp = snap.export as Export;
  const tracks = exp.tracks.map(t =>
    typeof t === "object" && t !== null ? { ...t, next_up: sanitizeNextUp(t.next_up) } : t);

  return {
    version: SNAPSHOT_VERSION,
    savedAt: snap.savedAt,
    export: { ...exp, tracks },
    wasAuthenticated: snap.wasAuthenticated === true,
  };
}
