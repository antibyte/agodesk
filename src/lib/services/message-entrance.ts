export interface MessageEntrance {
  animate: boolean;
  delayMs: number;
}

export interface MessageEntranceInput {
  /** Index of the message in the rendered list. */
  index: number;
  /** List length before the update that added this message. */
  batchStart: number;
  /** Number of messages that update added. */
  batchSize: number;
  /** True for messages the user already saw before the list re-mounted. */
  suppress: boolean;
  /** True when either reduce-motion switch is on. */
  reducedMotion: boolean;
}

export const ENTRANCE_STAGGER_MS = 40;
export const ENTRANCE_MAX_DELAY_MS = 320;

export function messageEntrance(input: MessageEntranceInput): MessageEntrance {
  if (input.suppress) return { animate: false, delayMs: 0 };
  if (input.reducedMotion || input.batchSize <= 1) return { animate: true, delayMs: 0 };
  const offset = Math.max(0, input.index - input.batchStart);
  return {
    animate: true,
    delayMs: Math.min(offset * ENTRANCE_STAGGER_MS, ENTRANCE_MAX_DELAY_MS),
  };
}

export interface EntranceTracker {
  /**
   * Entrance for the bubble at `index`, given the current list length.
   *
   * Contract: evaluate it exactly once per newly created bubble, in creation order.
   * The tracker infers batches from that sequence (see `observe`). MessageBubble reads
   * its `entrance` prop once, inside `untrack`, and Svelte creates new each-rows
   * synchronously in ascending index order. Do not read the prop reactively.
   */
  entranceFor(index: number, length: number, reducedMotion: boolean): MessageEntrance;
}

// The message list unmounts while the settings view is open. Only its first
// mount in an app session may animate the messages it starts with.
let listMountedBefore = false;

export function createEntranceTracker(initialLength: number): EntranceTracker {
  let suppressUpTo = listMountedBefore ? initialLength : 0;
  listMountedBefore = true;
  let batchStart = 0;
  let batchSize = initialLength;
  let lastLength = initialLength;
  let lastIndex = -1;

  function observe(index: number, length: number): void {
    if (index <= lastIndex) {
      // An index at or before the previous bubble's index means the list was
      // replaced, trimmed, or shifted (for example a deletion followed by an append,
      // or the oldest message dropped at the cap), so a new batch starts there.
      batchStart = index;
      batchSize = length - index;
      suppressUpTo = Math.min(suppressUpTo, index);
    } else if (length > lastLength) {
      batchStart = lastLength;
      batchSize = length - lastLength;
    } else if (length < lastLength) {
      // The list was replaced or trimmed: what is left is a fresh batch.
      batchStart = 0;
      batchSize = length;
      suppressUpTo = 0;
    }
    lastLength = length;
    lastIndex = index;
  }

  return {
    entranceFor(index, length, reducedMotion) {
      observe(index, length);
      return messageEntrance({
        index,
        batchStart,
        batchSize,
        suppress: index < suppressUpTo,
        reducedMotion,
      });
    },
  };
}

export function resetEntranceTrackingForTests(): void {
  listMountedBefore = false;
}
