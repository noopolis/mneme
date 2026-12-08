import type { MemoryRuntime } from "../contract/index.js";
import { createInMemoryIndex } from "../store/core.js";
import { JsonlMemoryRuntime, type JsonlMemoryRuntimeConfig } from "./engine.js";

/** Runtime bound to a caller-supplied ledger. The in-memory index is the default. */
export const createPortMemoryRuntime = (options: JsonlMemoryRuntimeConfig): MemoryRuntime =>
  new JsonlMemoryRuntime({
    ...options,
    index: options.index ?? createInMemoryIndex()
  });
