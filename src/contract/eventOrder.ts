import type { MemoryEvent } from "./types.js";

const compareText = (left: string, right: string): number => (left < right ? -1 : left > right ? 1 : 0);

/**
 * Newest first. Appends that share a clock tick have equal `createdAt`, so the
 * ledger sequence decides next: that is the order a finer clock would give.
 * Event ids are random and only settle events that come from different ledgers.
 */
export const newestFirst = (left: MemoryEvent, right: MemoryEvent): number =>
  Date.parse(right.createdAt) - Date.parse(left.createdAt)
  || right.seq - left.seq
  || compareText(left.scope, right.scope)
  || compareText(left.id, right.id)
  || compareText(left.checksum, right.checksum);
