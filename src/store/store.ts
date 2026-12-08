import type { MemoryClockOptions } from "../contract/index.js";
import { PortJsonlMemoryStore } from "./jsonlStore.js";
import { createNodeFsLedger } from "./node/fsLedger.js";

export type { MemoryStore, MemoryStoreQuery } from "./jsonlStore.js";
export { PortJsonlMemoryStore } from "./jsonlStore.js";

/** JSONL ledger at `<runtimeHome>/memory/events.jsonl`, backed by the Node fs port. */
export class JsonlMemoryStore extends PortJsonlMemoryStore {
  constructor(runtimeHomePath: string, options?: MemoryClockOptions) {
    super(createNodeFsLedger(runtimeHomePath), "memory/events.jsonl", options);
  }
}
