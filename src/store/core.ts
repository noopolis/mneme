/** Browser-safe store surface: ports, JSONL, causal ledger, in-memory index. */
export { ledgerFromHome, createMemoryLedger, LedgerExistsError } from "./ledger.js";
export type { LedgerBackend, LedgerFile } from "./ledger.js";
export { PortJsonlMemoryStore } from "./jsonlStore.js";
export type { MemoryStore, MemoryStoreQuery } from "./jsonlStore.js";
export { CausalEventStore } from "./causalStore.js";
export {
  appendMemoryRecalledEvent,
  appendMemoryWrittenEvent,
  appendToolOutcomeEvent,
  appendToolRequestEvent
} from "./causalStore.js";
export { InMemoryMemoryIndex, createInMemoryIndex } from "./memoryIndex.js";
export type { MemoryIndex, MemoryIndexQuery, MemoryIndexSearchResult } from "./memoryIndex.js";
export { projectLifecycle, selectDirtyScopes } from "./lifecycle.js";
export type { MemoryEmbeddingProvider } from "./embedding.js";
