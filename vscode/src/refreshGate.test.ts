import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  BackgroundRefreshGate,
  BACKGROUND_MIN_GAP_MS,
  WRITE_MERGE_WINDOW_MS,
} from "./refreshGate.ts";

function makeGate(start = 1_000_000) {
  const clock = { t: start };
  const gate = new BackgroundRefreshGate(() => clock.t);
  return { clock, gate };
}

describe("BackgroundRefreshGate.decide", () => {
  test("skips every background source while GitHub's rate limit is paused (#630)", () => {
    const { clock, gate } = makeGate();
    const until = clock.t + 60_000;
    for (const src of ["timer", "watcher", "catchup"] as const) {
      assert.deepEqual(gate.decide(src, true, null, until), { action: "skip-rate-limited" });
    }
  });

  test("runs again once the reset time passes (#630)", () => {
    const { clock, gate } = makeGate();
    const until = clock.t + 60_000;
    clock.t = until;
    assert.deepEqual(gate.decide("timer", true, null, until), { action: "run" });
  });

  test("runs when nothing recent happened", () => {
    const { gate } = makeGate();
    assert.deepEqual(gate.decide("timer", true, null), { action: "run" });
    assert.deepEqual(gate.decide("watcher", true, null), { action: "run" });
  });

  test("defers a background refresh inside the min gap, with the remaining wait", () => {
    const { clock, gate } = makeGate();
    const finished = clock.t - 4_000;
    assert.deepEqual(gate.decide("watcher", true, finished), {
      action: "defer",
      retryInMs: BACKGROUND_MIN_GAP_MS - 4_000,
    });
    assert.equal(gate.decide("timer", true, finished).action, "defer");
  });

  test("runs once the gap has elapsed", () => {
    const { clock, gate } = makeGate();
    const finished = clock.t - BACKGROUND_MIN_GAP_MS;
    assert.deepEqual(gate.decide("watcher", true, finished), { action: "run" });
  });

  test("a watcher event inside the write window is dropped", () => {
    const { clock, gate } = makeGate();
    gate.noteWrite();
    clock.t += WRITE_MERGE_WINDOW_MS - 1;
    assert.deepEqual(gate.decide("watcher", true, null), { action: "drop-write" });
  });

  test("a watcher event outside the write window runs", () => {
    const { clock, gate } = makeGate();
    gate.noteWrite();
    clock.t += WRITE_MERGE_WINDOW_MS;
    assert.deepEqual(gate.decide("watcher", true, null), { action: "run" });
  });

  test("the write window does not drop timer or catch-up refreshes", () => {
    const { gate } = makeGate();
    gate.noteWrite();
    assert.equal(gate.decide("timer", true, null).action, "run");
    assert.equal(gate.decide("catchup", true, null).action, "run");
  });

  test("a later write extends the window (noteWrite at refresh end)", () => {
    const { clock, gate } = makeGate();
    gate.noteWrite();
    clock.t += 8_000; // slow export
    gate.noteWrite();
    clock.t += WRITE_MERGE_WINDOW_MS - 1;
    assert.equal(gate.decide("watcher", true, null).action, "drop-write");
  });
});

describe("BackgroundRefreshGate focus gating", () => {
  test("inactive skips and sets the catch-up flag", () => {
    const { gate } = makeGate();
    assert.deepEqual(gate.decide("timer", false, null), { action: "skip-inactive" });
    assert.equal(gate.catchUpPending, true);
  });

  test("returning to active reports exactly one catch-up", () => {
    const { gate } = makeGate();
    gate.decide("watcher", false, null);
    gate.decide("timer", false, null);
    assert.equal(gate.takeCatchUp(true), true);
    assert.equal(gate.takeCatchUp(true), false);
  });

  test("no catch-up when nothing was skipped, or while still inactive", () => {
    const { gate } = makeGate();
    assert.equal(gate.takeCatchUp(true), false);
    gate.decide("timer", false, null);
    assert.equal(gate.takeCatchUp(false), false);
    assert.equal(gate.catchUpPending, true);
    assert.equal(gate.takeCatchUp(true), true);
  });

  test("a dropped write-echo never sets the catch-up flag", () => {
    const { gate } = makeGate();
    gate.noteWrite();
    gate.decide("watcher", true, null);
    assert.equal(gate.catchUpPending, false);
  });
});
