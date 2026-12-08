import path from "node:path";

import { memoryRuntimeId } from "../identity/index.js";
import { createMemoryIndex } from "../store/index.js";
import { JsonlMemoryRuntime, type JsonlMemoryRuntimeConfig } from "./engine.js";
import type { MemoryRuntime } from "../contract/index.js";

export { JsonlMemoryRuntime, type JsonlMemoryRuntimeConfig } from "./engine.js";

export const memoryAuthorityRuntimeId = (runtimeHomePath: string): string =>
  memoryRuntimeId(path.resolve(runtimeHomePath));

export interface NodeMemoryRuntimeConfig extends Omit<JsonlMemoryRuntimeConfig, "namespace"> {
  runtimeHomePath?: string;
  namespace?: string;
}

/** Node entry. Resolves a home path for the runtime id and uses SQLite unless a ledger is injected. */
export const createMemoryRuntime = (options: NodeMemoryRuntimeConfig): MemoryRuntime => {
  if (!options.runtimeHomePath && !options.ledger) {
    throw new Error("memory runtime needs a home path or a ledger");
  }
  const namespace = options.namespace ?? (options.runtimeHomePath ? path.resolve(options.runtimeHomePath) : undefined);
  if (!namespace) {
    throw new Error("memory runtime needs a namespace");
  }
  return new JsonlMemoryRuntime({
    ...options,
    namespace,
    openIndex: options.index || options.ledger || !options.runtimeHomePath
      ? undefined
      : () => createMemoryIndex({ runtimeHomePath: options.runtimeHomePath! })
  });
};
