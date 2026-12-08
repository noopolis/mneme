import { createMemoryIndex } from "../store/index.js";
import { JsonlMemoryKernel as PortMemoryKernel, type MemoryKernelConfig } from "./kernelCore.js";

export type { MemoryKernelConfig } from "./kernelCore.js";

/** Node kernel. A path home uses the SQLite index; an injected ledger uses the given index or memory. */
export class JsonlMemoryKernel extends PortMemoryKernel {
  constructor(config: MemoryKernelConfig) {
    super({
      ...config,
      openIndex: config.index || config.ledger || !config.runtimeHomePath
        ? undefined
        : () => createMemoryIndex({ runtimeHomePath: config.runtimeHomePath! })
    });
  }
}

export const createMemoryKernel = (config: MemoryKernelConfig): JsonlMemoryKernel => new JsonlMemoryKernel(config);
