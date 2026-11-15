import test from "node:test";
import assert from "node:assert/strict";
import {
  createEntranceTracker,
  messageEntrance,
  resetEntranceTrackingForTests,
} from "./message-entrance";

test("a single arriving message animates immediately", () => {
  resetEntranceTrackingForTests();
  const tracker = createEntranceTracker(0);
  assert.deepEqual(tracker.entranceFor(0, 1, false), { animate: true, delayMs: 0 });
  assert.deepEqual(tracker.entranceFor(1, 2, false), { animate: true, delayMs: 0 });
});

test("a bulk load staggers from the start of the batch and caps the delay", () => {
  resetEntranceTrackingForTests();
  const tracker = createEntranceTracker(0);
  assert.deepEqual(tracker.entranceFor(0, 12, false), { animate: true, delayMs: 0 });
  assert.deepEqual(tracker.entranceFor(3, 12, false), { animate: true, delayMs: 120 });
  assert.deepEqual(tracker.entranceFor(11, 12, false), { animate: true, delayMs: 320 });
});

test("a reply after a long history is not delayed", () => {
  resetEntranceTrackingForTests();
  const tracker = createEntranceTracker(0);
  tracker.entranceFor(0, 30, false);
  assert.deepEqual(tracker.entranceFor(30, 31, false), { animate: true, delayMs: 0 });
});

test("the first mount staggers messages that are already there", () => {
  resetEntranceTrackingForTests();
  const tracker = createEntranceTracker(5);
  assert.deepEqual(tracker.entranceFor(2, 5, false), { animate: true, delayMs: 80 });
});

test("a remount does not replay messages that were already there", () => {
  resetEntranceTrackingForTests();
  createEntranceTracker(0);
  const tracker = createEntranceTracker(5);
  assert.deepEqual(tracker.entranceFor(2, 5, false), { animate: false, delayMs: 0 });
  assert.deepEqual(tracker.entranceFor(5, 6, false), { animate: true, delayMs: 0 });
});

test("replacing the list lifts the remount suppression", () => {
  resetEntranceTrackingForTests();
  createEntranceTracker(0);
  const tracker = createEntranceTracker(5);
  assert.deepEqual(tracker.entranceFor(2, 3, false), { animate: true, delayMs: 80 });
});

test("reduced motion never delays", () => {
  assert.deepEqual(
    messageEntrance({
      index: 9,
      batchStart: 0,
      batchSize: 12,
      suppress: false,
      reducedMotion: true,
    }),
    { animate: true, delayMs: 0 },
  );
});

test("an append at the store cap is not delayed by the bulk load that filled it", () => {
  resetEntranceTrackingForTests();
  const tracker = createEntranceTracker(0);
  tracker.entranceFor(0, 12, false);
  assert.deepEqual(tracker.entranceFor(11, 12, false), { animate: true, delayMs: 320 });
  // The store drops its oldest message to make room: the length stays 12 and the
  // new bubble is created at the last index again.
  assert.deepEqual(tracker.entranceFor(11, 12, false), { animate: true, delayMs: 0 });
  assert.deepEqual(tracker.entranceFor(11, 12, false), { animate: true, delayMs: 0 });
});

test("a replaced list staggers from its first bubble, also after a remount", () => {
  resetEntranceTrackingForTests();
  createEntranceTracker(0);
  const tracker = createEntranceTracker(3);
  tracker.entranceFor(0, 3, false);
  tracker.entranceFor(2, 3, false);
  // Another conversation is loaded: ten new bubbles, created from index 0 again.
  assert.deepEqual(tracker.entranceFor(0, 10, false), { animate: true, delayMs: 0 });
  assert.deepEqual(tracker.entranceFor(5, 10, false), { animate: true, delayMs: 200 });
});
